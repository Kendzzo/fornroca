const allowed: Record<string,{store:string,email:string}> = {
  montilivi:{store:'Montilivi',email:'montilivi@comandas.fornroca.com'},
  cangibert:{store:'Cangibert',email:'cangibert@comandas.fornroca.com'},
  'pl-barco':{store:'Pl.Barco',email:'plbarco@comandas.fornroca.com'},
  font:{store:'Font Pólvora',email:'fontpolvora@comandas.fornroca.com'},
};
export function sharedAccount(slug:string){return Object.prototype.hasOwnProperty.call(allowed,slug)?allowed[slug]:null;}
export function matchesSharedAccount(slug:string,user:{email?:string;app_metadata?:Record<string,unknown>},access:{role:string;store:string|null}|null){const account=sharedAccount(slug);return !!account&&user.email?.toLowerCase()===account.email&&user.app_metadata?.comandas_managed===true&&access?.role==='store'&&access.store===account.store;}
