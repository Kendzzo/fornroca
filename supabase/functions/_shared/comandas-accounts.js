// Fixed private login identifiers, not email inboxes or secrets.
export const ACCOUNTS=Object.freeze([
  {id:'montilivi',label:'Montilivi',role:'store',store:'Montilivi'},
  {id:'cangibert',label:'Cangibert',role:'store',store:'Cangibert'},
  {id:'plbarco',label:'Pl.Barco',role:'store',store:'Pl.Barco'},
  {id:'fontpolvora',label:'Font Pólvora',role:'store',store:'Font Pólvora'},
  {id:'obrador',label:'Obrador',role:'obrador',store:null},
  {id:'admin',label:'Administración',role:'admin',store:null}
].map(x=>Object.freeze({...x,email:x.id+'@comandas.fornroca.com'})));
export const accountForRoute=r=>ACCOUNTS.find(a=>r&&(r.type===a.role)&&(a.role!=='store'||a.store===r.name));
export const managedAccounts=ACCOUNTS.filter(a=>a.role!=='admin');
export const validPassword=p=>typeof p==='string' && p.length>=12 && p.length<=72 && new TextEncoder().encode(p).length<=72 && p.trim()===p && /[A-Za-z]/.test(p)&&/[0-9]/.test(p);
