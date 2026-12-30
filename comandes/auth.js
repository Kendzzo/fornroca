import { createClient } from '@supabase/supabase-js';
import { createAccessStorage, SESSION_KEY } from './session-storage.js';

function browserStorage(name){try{return window[name];}catch{return null;}}
export const accessStorage=createAccessStorage(browserStorage('localStorage'),browserStorage('sessionStorage'));

// Browser key is public; no credential is embedded here. Use the existing Forn Roca build configuration.
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const client = url && key && !key.startsWith('sb_secret_') ? createClient(url, key, {
  auth: { storageKey: SESSION_KEY, storage: accessStorage.storage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  global: { fetch: (input, init) => {
    const headers = new Headers(input instanceof Request ? input.headers : undefined);
    new Headers(init?.headers).forEach((value,k) => headers.set(k,value));
    if (key.startsWith('sb_publishable_') && headers.get('Authorization') === `Bearer ${key}`) headers.delete('Authorization');
    headers.set('apikey',key);
    return fetch(input,{...init,headers});
  } }
}) : null;
