import { describe,it,expect } from 'vitest';
import seed from '@/orders/catalog-seed.json';
import { normalizeSearch,validQuantity,applyOperations } from '@/orders/model';
import { buildDrinksMessage } from '../../supabase/functions/_shared/order-message';
describe('Procurement business rules',()=>{
 it('has exactly 50 Gros Mercat and 40 drinks references',()=>{expect(seed.filter(p=>p.provider==='market')).toHaveLength(50);expect(seed.filter(p=>p.provider==='drinks')).toHaveLength(40);});
 it('keeps Nestea maracuyá independent from the normal reference',()=>{expect(seed.filter(p=>p.name==='Nestea lata')).toHaveLength(1);expect(seed.filter(p=>p.name==='Nestea maracuyá lata')).toHaveLength(1);});
 it('deduplicates kitchen paper and preserves the unconfirmed water format',()=>{expect(seed.filter(p=>p.name.startsWith('Rollo papel cocina'))).toHaveLength(1);expect(seed.some(p=>p.name==='Agua Viladrau 0,50 cl')).toBe(true);});
 it('uses two 10+2 notes without converting ordered quantities',()=>{expect(seed.filter(p=>p.promotion==='Oferta 10+2').map(p=>p.name).sort()).toEqual(['Agua Viladrau 1,5 L','Coca-Cola int. lata']);const result=applyOperations([],[{action:'quantity',operation_id:'o',shop_id:'s',product_id:'p',value:10}]);expect(result[0].quantity).toBe(10);});
 it('accepts integer quantities, not negatives or decimals',()=>{expect(validQuantity('0')).toBe(true);expect(validQuantity('12')).toBe(true);expect(validQuantity('-1')).toBe(false);expect(validQuantity('1.5')).toBe(false);});
 it('makes search accent-insensitive and case-insensitive',()=>{expect(normalizeSearch('CAFÉ')).toBe(normalizeSearch('cafe'));});
 it('keeps offline decrements above the purchased floor',()=>{const result=applyOperations([{shop_id:'s',product_id:'p',quantity:5,purchased:5,revision:1,out_of_stock:false,updated_at:''}],[{action:'quantity',operation_id:'o',shop_id:'s',product_id:'p',delta:-1}]);expect(result[0].quantity).toBe(5);});
 it('builds the copied message from the server snapshot, excluding zeros',()=>{const text=buildDrinksMessage('MONTILIVI',[{id:'p',name:'Nestea maracuyá lata',format:'',category_id:'c'},{id:'z',name:'Coca-Cola Zero lata',format:'',category_id:'c'}],[{id:'c',name:'Latas'}],[{product_id:'p',quantity:2},{product_id:'z',quantity:0}],new Date('2026-12-02T12:00:00Z'));expect(text).toContain('MONTILIVI');expect(text).toContain('02/12/2026');expect(text).toContain('Nestea maracuyá lata: 2');expect(text).not.toContain('Coca-Cola Zero');});
});