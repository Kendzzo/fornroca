import {describe,it,expect} from 'vitest';
import {sharedStoreAccess,canUseSharedStoreLogin} from '@/orders/shared-access';
import {matchesSharedAccount} from '../../supabase/functions/_shared/order-comandas-access';
const user={email:'montilivi@comandas.fornroca.com',app_metadata:{comandas_managed:true}};
describe('Shared store credentials',()=>{
 it('keeps PIN on old API and offers shared login only on explicit capability',()=>{expect(canUseSharedStoreLogin({slug:'montilivi'})).toBe(false);expect(canUseSharedStoreLogin({slug:'montilivi',shared_login:false})).toBe(false);expect(canUseSharedStoreLogin({slug:'montilivi',shared_login:true})).toBe(true);expect(canUseSharedStoreLogin({slug:'obrador',shared_login:true})).toBe(false)});
 it('maps only four official shop slugs and never administration',()=>{expect(['montilivi','font','cangibert','pl-barco'].map(s=>sharedStoreAccess(s)?.store)).toEqual(['Montilivi','Font Pólvora','Cangibert','Pl.Barco']);for(const s of ['admin','obrador','constructor','other'])expect(sharedStoreAccess(s)).toBeNull()});
 it('requires both the managed auth account and the exact store assignment',()=>{expect(matchesSharedAccount('montilivi',user,{role:'store',store:'Montilivi'})).toBe(true);expect(matchesSharedAccount('font',user,{role:'store',store:'Montilivi'})).toBe(false);expect(matchesSharedAccount('montilivi',user,{role:'admin',store:null})).toBe(false);expect(matchesSharedAccount('montilivi',{...user,app_metadata:{}},{role:'store',store:'Montilivi'})).toBe(false);expect(matchesSharedAccount('montilivi',user,null)).toBe(false);});
});
