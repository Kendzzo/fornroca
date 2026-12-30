import {describe,it,expect} from 'vitest';
import {matchPayrollPages,makePayrollPlan,monthLabel,type PayrollWorker} from '@/portal/payroll-plan';
const employees:PayrollWorker[]=[{id:'one',dni:'11111111X',full_name:'Ficticio A',active:true},{id:'two',dni:'X2222222Y',full_name:'Ficticio B',active:false}];
describe('payroll separation and review',()=>{
 it('locates complete DNI and NIE with common spaces, dots and hyphens',()=>{
  const pages=matchPayrollPages(['TRABAJADOR: 11.111.111-X','NIE: X-2222222 Y'],employees);
  expect(pages.map(p=>p.workerId)).toEqual(['one','two']);
  expect(pages.every(p=>!p.checked)).toBe(true);
 });
 it('does not use a partial or embedded identifier',()=>expect(matchPayrollPages(['ABC11111111X77'],employees)[0].workerId).toBeNull());
 it('does not use approximate numbers, names or an unknown worker',()=>expect(matchPayrollPages(['Ficticio A 11111110X'],employees)[0].workerId).toBeNull());
 it('does not infer the owner of pages without text or identifier',()=>expect(matchPayrollPages(['','continuación'],employees).map(p=>p.workerId)).toEqual([null,null]));
 it('blocks pages containing multiple known worker IDs',()=>{
  const [page]=matchPayrollPages(['11111111X X2222222Y'],employees);
  expect(page.blocked).toBe(true);
  expect(()=>makePayrollPlan([{...page,workerId:'one',checked:true}],employees,1)).toThrow('varios trabajadores');
 });
 it('blocks duplicated identity in the roster',()=>expect(matchPayrollPages(['11111111X'],[...employees,{...employees[0],id:'duplicate'}])[0].blocked).toBe(true));
 it('does not publish unreviewed automatic matches',()=>expect(()=>makePayrollPlan(matchPayrollPages(['11111111X'],employees),employees,1)).toThrow('Revisa'));
 it('rejects a manual assignment contradicting the exact identified ID',()=>{
  const [page]=matchPayrollPages(['11111111X'],employees);
  expect(()=>makePayrollPlan([{...page,workerId:'two',checked:true}],employees,1)).toThrow('contradice');
 });
 it('requires explicit assignment and review for unreadable pages',()=>{
  const [page]=matchPayrollPages([''],employees);
  expect(()=>makePayrollPlan([{...page,workerId:'one'}],employees,1)).toThrow();
  expect(makePayrollPlan([{...page,workerId:'one',checked:true}],employees,1)).toEqual([{workerId:'one',pages:[1]}]);
 });
 it('groups only reviewed pages for each worker, preserving order',()=>{
  const pages=matchPayrollPages(['11111111X','X2222222Y','11111111X'],employees).map(p=>({...p,checked:true}));
  expect(makePayrollPlan(pages,employees,3)).toEqual([{workerId:'one',pages:[1,3]},{workerId:'two',pages:[2]}]);
 });
 it('rejects duplicate or missing page numbers',()=>{
  const pages=matchPayrollPages(['11111111X','11111111X'],employees).map(p=>({...p,checked:true}));
  expect(()=>makePayrollPlan([pages[0],pages[0]],employees,2)).toThrow();
  expect(()=>makePayrollPlan(pages.slice(0,1),employees,2)).toThrow();
 });
 it('rejects stale worker identifiers no longer in the worker roster',()=>{
  const pages=matchPayrollPages(['11111111X'],employees).map(p=>({...p,checked:true}));
  expect(()=>makePayrollPlan(pages,employees.slice(1),1)).toThrow();
 });
 it('displays the exact month, not timezone-shifted dates',()=>expect(monthLabel('2026-01-01')).toBe('enero de 2026'));
});
