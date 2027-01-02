import {describe,it,expect} from 'vitest';
import {contractMinutes,normalizeShifts,type EditShift} from '@/portal/work-schedule';
const s:EditShift={day:1,store:'montilivi',start:'08:00',end:'14:00',next_day:false,break:'30'};
describe('weekly work schedules',()=>{
 it('fractional contracted hours convert exactly to minutes',()=>{expect(contractMinutes('32,5')).toBe(1950);expect(contractMinutes('')).toBeNull();expect(contractMinutes('32.51')).toBeUndefined()});
 it('counts planned minutes net of pauses and permits split shifts',()=>{expect(normalizeShifts([s,{...s,start:'16:00',end:'20:00',break:'0'}]).total).toBe(570)});
 it('allows overnight only if explicitly marked',()=>{expect(normalizeShifts([{...s,start:'22:00',end:'07:00',next_day:true,break:'0'}]).total).toBe(540);expect(normalizeShifts([{...s,start:'22:00',end:'07:00'}]).error).toBeTruthy()});
 it('rejects same-day and wraparound overlaps',()=>{expect(normalizeShifts([s,{...s,start:'13:00',end:'17:00'}]).error).toBeTruthy();expect(normalizeShifts([{...s,day:7,start:'22:00',end:'09:00',next_day:true},s]).error).toBeTruthy()});
 it('does not make incomplete or missing schedules look valid',()=>{expect(normalizeShifts([{...s,store:''}]).shifts[0].store).toBeNull();expect(normalizeShifts([]).total).toBe(0)});
});
