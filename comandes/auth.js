import { createClient } from '@supabase/supabase-js';

// Browser key is public; no credential is embedded here. Use the existing Forn Roca build configuration.
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const client = url && key && !key.startsWith('sb_secret_') ? createClient(url, key, {
  auth: { storageKey: 'fornroca-comandes-auth', persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  global: { fetch: (input, init) => {
    const headers = new Headers(input instanceof Request ? input.headers : undefined);
    new Headers(init?.headers).forEach((value,k) => headers.set(k,value));
    if (key.startsWith('sb_publishable_') && headers.get('Authorization') === `Bearer ${key}`) headers.delete('Authorization');
    headers.set('apikey',key);
    return fetch(input,{...init,headers});
  } }
}) : null;
