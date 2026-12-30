import {describe,it,expect} from 'vitest';
import {addDays,availableStarts,canWorkerEdit,cutoff,distinctDays,period,validateStart,type VacationCalendar} from '@/portal/vacation-plan';
const cal:VacationCalendar={year:2027,today:'2027-01-08',active:true,editable:true,mine:null,company:[period('2027-09-01',16)],occupied:[period('2027-06-05',15)],blocked:[{start:'2027-04-01',end:'2027-04-05'}]};
describe('Vacation rules',()=>{
 it('uses 15 and 16 calendar days including weekends and leap day',()=>{expect(period('2028-02-20',15)).toEqual({start:'2028-02-20',end:'2028-03-05'});expect(period('2027-09-01',16).end).toBe('2027-09-16');});
 it('last day of February, including leap years',()=>{expect(cutoff(2028)).toBe('2028-02-29');expect(canWorkerEdit('2027-02-28',2027)).toBe(true);expect(canWorkerEdit('2027-03-01',2027)).toBe(false);expect(canWorkerEdit('2028-02-29',2028)).toBe(true);expect(canWorkerEdit('2026-12-31',2027)).toBe(false);});
 it('disallows company overlap but allows adjacent dates',()=>{expect(validateStart('2027-09-02',cal)).toContain('empresa');expect(validateStart('2027-08-17',cal)).toBeNull();expect(validateStart('2027-09-17',cal)).toBeNull();});
 it('rejects any occupied or blocked day within the range, not just the first day',()=>{expect(validateStart('2027-03-22',cal)).toContain('bloqueados');expect(validateStart('2027-05-25',cal)).toContain('otro trabajador');});
 it('does not cross into next year, limits last valid start to 17 Dec',()=>{const c={...cal,blocked:[]};expect(validateStart('2027-12-17',c)).toBeNull();expect(validateStart('2027-12-18',c)).toContain('mismo año');});
 it('rejects past and invalid dates, never rolls malformed date forward',()=>{expect(validateStart('2027-01-07',cal)).toContain('pasado');expect(validateStart('2027-02-30',cal)).toContain('válida');expect(()=>addDays('2027-02-30',1)).toThrow();});
 it('returns only valid starts and counts unique days',()=>{const allowed=availableStarts(cal,5);expect(allowed).not.toContain('2027-06-04');expect(allowed).toContain('2027-06-20');expect(distinctDays([period('2027-06-01',2),period('2027-06-02',2)])).toBe(3);});
});
