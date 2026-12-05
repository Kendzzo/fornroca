export function buildDrinksMessage(shopName:string,products:{id:string;name:string;format:string;category_id:string}[],categories:{id:string;name:string}[],lines:{product_id:string;quantity:number}[],now=new Date()){
 const day=new Intl.DateTimeFormat('es-ES',{timeZone:'Europe/Madrid',day:'2-digit',month:'2-digit',year:'numeric'}).format(now);
 const groups=categories.flatMap(c=>{const entries=products.filter(p=>p.category_id===c.id).flatMap(p=>{const q=lines.find(l=>l.product_id===p.id)?.quantity??0;return q>0?[`• ${p.name}${p.format?' — '+p.format:''}: ${q}`]:[];});return entries.length?[c.name.toUpperCase(),...entries,'']:[];});
 return [`FORN ROCA — ${shopName}`,'Pedido de bebidas',`Fecha: ${day}`,'',...groups,'Gracias.'].join('\n');
}