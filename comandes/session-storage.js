// Store Supabase sessions, never passwords. All keys are isolated to Comandas.
export const SESSION_KEY = 'fornroca-comandes-auth';
const SESSION_KEYS = [SESSION_KEY, SESSION_KEY+'-user', SESSION_KEY+'-code-verifier'];

function read(storage,key){try{return storage?.getItem(key)??null;}catch{return null;}}
function remove(storage,key){try{storage?.removeItem(key);}catch{}}
function writable(storage){
  if(!storage)return false;
  const probe=SESSION_KEY+'-probe';
  try{storage.setItem(probe,'1');storage.removeItem(probe);return true;}catch{return false;}
}

export function createAccessStorage(persistent,temporary){
  const canRemember=writable(persistent), canUseTab=writable(temporary);
  const memory=new Map();
  // Preserve a previously valid session. A tab-specific session takes priority
  // over the remembered one; a newly opened tab can restore only the latter.
  let remembered=canRemember&&!read(temporary,SESSION_KEY)&&!!read(persistent,SESSION_KEY);
  const active=()=>remembered?persistent:canUseTab?temporary:null;
  function clear(){
    for(const key of SESSION_KEYS){remove(persistent,key);remove(temporary,key);memory.delete(key);}
    remembered=false;
  }
  return {
    canRemember,
    choose(remember){
      // Called only on the login screen, before issuing a new sign-in.
      clear();
      remembered=Boolean(remember&&canRemember);
    },
    clear,
    savedForNextVisit:()=>remembered&&!!read(persistent,SESSION_KEY),
    storage:{
      getItem(key){
        return memory.has(key)?memory.get(key):read(active(),key);
      },
      setItem(key,value){
        try{
          const target=active();
          if(!target)throw new Error('Storage unavailable');
          target.setItem(key,value);memory.delete(key);
        }catch{
          // The session remains usable in this tab even if browser storage fails.
          remove(active(),key);memory.set(key,value);
        }
      },
      removeItem(key){remove(active(),key);memory.delete(key);}
    }
  };
}
