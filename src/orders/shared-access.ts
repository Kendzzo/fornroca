// One canonical account map is shared by the browser and the server.
import {sharedAccount} from '../../supabase/functions/_shared/order-comandas-access';
export {sharedAccount as sharedStoreAccess};

// An old/degraded API never announces shared login. In that case the existing PIN remains valid.
export const canUseSharedStoreLogin=(shop:{slug:string;shared_login?:boolean}|null|undefined)=>!!shop&&shop.shared_login===true&&!!sharedAccount(shop.slug);
