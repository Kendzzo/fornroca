import {describe,it,expect} from 'vitest';
import {activationBirthCode,hasPendingBirth,pendingWorker} from '@/portal/pending-worker';
describe('pending employee workspace',()=>{
 it('creates a disabled identity without a numeric login code or auth user',()=>{
  const record=pendingWorker('Persona ficticia','12.345.678-Z');
  expect(record).toEqual({full_name:'Persona ficticia',dni:'12345678Z',birth_code:'PENDING',active:false,is_master:false,user_id:null});
  expect(hasPendingBirth(record!.birth_code)).toBe(true);
  expect(/^\d{6}$/.test(record!.birth_code)).toBe(false);
 });
 it('rejects invalid ID and missing name',()=>{
  expect(pendingWorker('Persona ficticia','12345678A')).toBeNull();expect(pendingWorker('','12345678Z')).toBeNull();
 });
 it('activates only on a full verified calendar date',()=>{
  const now=new Date('2027-01-01T12:00:00Z');
  expect(activationBirthCode('29','2','1988',now)).toBe('290288');
  for(const [d,m,y] of [['31','2','1990'],['29','2','1991'],['0','1','1990'],['1','13','1990'],['1','1','90'],['2','1','2027']])expect(activationBirthCode(d,m,y,now)).toBeNull();
 });
});
