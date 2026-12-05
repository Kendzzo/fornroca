import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { z } from 'npm:zod@3.25.76'
import { generateMedicalPdf, personalizeCorporatePdf, signCorporatePdf, sha256Hex, inspectCorporateTemplate } from '../_shared/document-pdf.ts'
import type { DocumentType, WorkerIdentity, CorporateIdentity, MedicalChoice } from '../_shared/document-pdf.ts'
import { inspectFile, decodeSignature } from '../_shared/document-validation.ts'

const uuid = z.string().uuid()
const schema = z.discriminatedUnion('action', [
 z.object({action:z.literal('sync')}),
 z.object({action:z.literal('preview'),request_id:uuid,choice:z.enum(['accept','decline']).optional(),change:z.boolean().optional()}),
 z.object({action:z.literal('sign'),operation_id:uuid,signature:z.string().max(1500000),confirmed:z.literal(true)}),
 z.object({action:z.literal('download'),signature_id:uuid.optional(),file_id:uuid.optional(),template_id:uuid.optional()}),
 z.object({action:z.literal('upload_certificate'),request_id:uuid,upload_id:uuid}),
 z.object({action:z.literal('review'),file_id:uuid,decision:z.enum(['validated','rejected']),reason:z.string().max(1000).optional()}),
 z.object({action:z.literal('publish_template'),doc_type:z.enum(['cameras','rotation'])}),
])
const declarations:Record<string,string> = {
 cameras:'Declaro haber leído y comprendido el documento y haber recibido la información que contiene. Firmo electrónicamente como acreditación de su recepción y conocimiento.',
 rotation:'Declaro haber leído y comprendido íntegramente el documento y manifiesto mi conformidad con las condiciones recogidas en él, dentro de los límites legalmente establecidos.',
 medical:'Declaro haber leído y comprendido la información facilitada y confirmo expresamente la opción seleccionada respecto al reconocimiento médico laboral.',
}
const messages:Record<string,string> = {
 EMPTY_SIGNATURE:'Dibuja una firma completa antes de confirmar.', INVALID_SIGNATURE:'La firma no es válida. Bórrala y vuelve a dibujarla.',
 FILE_SIZE:'El archivo está vacío o supera el tamaño permitido.', UNSUPPORTED_FORMAT:'Solo se permiten PDF, JPG y PNG. Convierte HEIC a JPG antes de subirlo.',
 PDF_ACTIVE_CONTENT:'El PDF contiene contenido activo y no se puede aceptar.', IMAGE_RESOLUTION:'La imagen es demasiado pequeña. Aporta una copia más nítida.',
 PREVIEW_EXPIRED:'La vista previa ha caducado. Vuelve a abrir el documento.', SIGNING_IN_PROGRESS:'Hay una firma en curso. Espera y vuelve a consultar.',
 DOCUMENT_ALREADY_CHANGED:'El documento ya se ha firmado o modificado. Vuelve a la lista.', DOCUMENT_ALREADY_SIGNED:'Este documento ya está firmado.',
 IDENTITY_MISSING:'Falta tu nombre completo o DNI/NIE. Contacta con la empresa antes de firmar.', FORBIDDEN:'No tienes permiso para esta operación.',
}
const json = (value: unknown,status=200) => new Response(JSON.stringify(value),{status,headers:{...corsHeaders,'Content-Type':'application/json','Cache-Control':'no-store'}})

Deno.serve(async(req)=> {
 if(req.method==='OPTIONS') return new Response('ok',{headers:corsHeaders})
 if(req.method!=='POST') return json({error:'Método no permitido.'},405)
 const url=Deno.env.get('SUPABASE_URL'),key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
 if(!url||!key) return json({error:'Servicio no disponible.'},503)
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}})
 let claimedId:string|undefined
 try {
  const token=req.headers.get('Authorization')?.match(/^Bearer (.+)$/)?.[1]
  if(!token) return json({error:'Entra en tu espacio para continuar.'},401)
  const {data:auth,error:authError}=await db.auth.getUser(token)
  if(authError||!auth.user) return json({error:'Tu sesión ha caducado. Vuelve a entrar.'},401)
  const user=auth.user
  const [{data:worker},{data:role}] = await Promise.all([
   db.from('workers').select('*').eq('user_id',user.id).eq('active',true).maybeSingle(),
   db.from('user_roles').select('id').eq('user_id',user.id).eq('role','admin').maybeSingle(),
  ])
  const isAdmin=!!role
  const {data:medicalAuthorization}=await db.from('medical_authorizations').select('user_id').eq('user_id',user.id).maybeSingle()
  const canManageMedical=isAdmin&&!!medicalAuthorization
  if(!worker&&!isAdmin) throw new Error('FORBIDDEN')
  let raw:unknown,file:File|undefined
  if(req.headers.get('Content-Type')?.includes('multipart/form-data')) {
   const form=await req.formData()
   raw=Object.fromEntries([...form.entries()].filter(([,v])=>typeof v==='string'))
   const f=form.get('file'); if(f instanceof File) file=f
  } else raw=await req.json()
  const parsed=schema.safeParse(raw)
  if(!parsed.success) return json({error:'Datos incompletos o no válidos.'},400)
  const body=parsed.data
  const {data:cfg,error:cfgError}=await db.from('corporate_settings').select('*').eq('id','fornroca').single()
  if(cfgError||!cfg) throw new Error('SETTINGS_MISSING')
  const canRead=(id:string)=>isAdmin||worker?.id===id
  const read=async(bucket:string,path:string)=>{
   const {data,error}=await db.storage.from(bucket).download(path)
   if(error||!data) throw new Error('FILE_NOT_FOUND')
   return new Uint8Array(await data.arrayBuffer())
  }
  const put=async(path:string,bytes:Uint8Array,mime:string)=> {
   const bucket=db.storage.from('worker-files')
   const {error}=await bucket.upload(path,bytes,{contentType:mime,upsert:false})
   if(error) {
    const stored=await read('worker-files',path)
    if(await sha256Hex(stored)!==await sha256Hex(bytes)) throw new Error('IMMUTABLE_FILE_CONFLICT')
   }
  }
  const signedUrl=async(bucket:string,path:string)=>{
   const {data,error}=await db.storage.from(bucket).createSignedUrl(path,300)
   if(error||!data) throw new Error('DOWNLOAD_FAILED')
   return data.signedUrl
  }
  const ownedRequest=async(id:string)=>{
   const {data:r,error}=await db.from('document_requests').select('*').eq('id',id).single()
   if(error||!r||r.worker_id!==worker?.id) throw new Error('FORBIDDEN')
   return r
  }
  if(body.action==='sync') {
   if(worker) {const {error}=await db.rpc('ensure_worker_documents',{p_worker_id:worker.id});if(error) throw error}
   return json({ok:true,certificate_max_mb:cfg.certificate_max_mb})
  }
  if(body.action==='download') {
   let path:string|undefined,bucket='worker-files',expected:string|undefined
   if(body.signature_id) {
    const {data:s}=await db.from('signatures').select('*').eq('id',body.signature_id).single()
    if(!s||!canRead(s.worker_id)||(s.doc_key==='medical'&&s.worker_id!==worker?.id&&!canManageMedical)) throw new Error('FORBIDDEN')
    path=s.signed_pdf_path||s.signature_path;expected=s.signed_pdf_hash||undefined
   } else if(body.file_id) {
    const {data:f}=await db.from('worker_files').select('*').eq('id',body.file_id).single()
    if(!f||!canRead(f.worker_id)) throw new Error('FORBIDDEN')
    path=f.path;expected=f.sha256||undefined
   } else if(body.template_id&&isAdmin) {
    const {data:t}=await db.from('document_templates').select('*').eq('id',body.template_id).single()
    if(!t?.file_path) throw new Error('FILE_NOT_FOUND')
    path=t.file_path;bucket='portal-documents';expected=t.sha256
   }
   if(!path) throw new Error('FORBIDDEN')
   if(expected&&await sha256Hex(await read(bucket,path))!==expected) throw new Error('INTEGRITY_FAILURE')
   return json({ok:true,url:await signedUrl(bucket,path),integrity_verified:!!expected})
  }
  if(body.action==='preview') {
   const r=await ownedRequest(body.request_id)
   if(r.doc_type==='carnet') throw new Error('FORBIDDEN')
   if(!worker?.full_name?.trim()||!worker.dni?.trim()) throw new Error('IDENTITY_MISSING')
   if(r.doc_type==='medical'&&!body.choice) return json({error:'Selecciona una de las dos opciones.'},400)
   if(['signed','responded'].includes(r.status)&&!(r.doc_type==='medical'&&body.change)) throw new Error('DOCUMENT_ALREADY_SIGNED')
   const {data:t}=await db.from('document_templates').select('*').eq('id',r.template_id).single()
   if(!t) throw new Error('TEMPLATE_NOT_FOUND')
   const identity:WorkerIdentity={id:worker.id,full_name:worker.full_name,dni:worker.dni}
   const corporate:CorporateIdentity={company_name:cfg.company_name,tax_id:cfg.tax_id,representative_name:cfg.representative_name,address:cfg.address,territory:cfg.territory}
   let bytes:Uint8Array
   if(r.doc_type==='medical') bytes=await generateMedicalPdf({worker:identity,corporate,exerciseYear:r.exercise_year,choice:body.choice as MedicalChoice,templateVersion:t.version,logoPng:await read('corporate-assets','v2/fornroca-logo.png'),corporateSignaturePng:await read('corporate-assets','v2/authorized-signature.png'),legallyMandatory:r.is_legally_mandatory})
   else {
    const source=await read('portal-documents',t.file_path)
    if(await sha256Hex(source)!==t.sha256) throw new Error('INTEGRITY_FAILURE')
    bytes=await personalizeCorporatePdf({bytes:source,worker:identity})
   }
   const id=crypto.randomUUID(),path=`${worker.id}/vault/previews/${id}.pdf`
   await put(path,bytes,'application/pdf')
   const {data:previous}=await db.from('signatures').select('id').eq('request_id',r.id).order('signed_at',{ascending:false}).limit(1).maybeSingle()
   const {error}=await db.from('document_operations').insert({id,request_id:r.id,worker_id:worker.id,template_id:t.id,choice:body.choice||null,worker_snapshot:identity,corporate_snapshot:corporate,presented_hash:await sha256Hex(bytes),preview_path:path,previous_signature_id:previous?.id||null})
   if(error) throw error
   return json({ok:true,operation_id:id,url:await signedUrl('worker-files',path),declaration:declarations[r.doc_type],template_version:t.version})
  }
  if(body.action==='sign') {
   const {data:o}=await db.from('document_operations').select('*').eq('id',body.operation_id).single()
   if(!o||o.worker_id!==worker?.id) throw new Error('FORBIDDEN')
   const {data:existing}=await db.from('signatures').select('id').eq('operation_id',o.id).maybeSingle()
   if(existing) return json({ok:true,signature_id:existing.id,replayed:true})
   const signature=decodeSignature(body.signature)
   const {data:confirmedAt,error:claimError}=await db.rpc('claim_document_operation',{p_id:o.id,p_worker_id:worker.id,p_signature_hash:await sha256Hex(signature)})
   if(claimError) throw claimError
   claimedId=o.id
   const r=await ownedRequest(o.request_id)
   const {data:t}=await db.from('document_templates').select('*').eq('id',o.template_id).single()
   if(!t) throw new Error('TEMPLATE_NOT_FOUND')
   if(worker.full_name!==o.worker_snapshot.full_name||worker.dni!==o.worker_snapshot.dni) throw new Error('IDENTITY_CHANGED')
   if(await sha256Hex(await read('worker-files',o.preview_path))!==o.presented_hash) throw new Error('INTEGRITY_FAILURE')
   let final:Uint8Array
   if(r.doc_type==='medical') final=await generateMedicalPdf({worker:o.worker_snapshot,corporate:o.corporate_snapshot,exerciseYear:r.exercise_year,choice:o.choice,templateVersion:t.version,logoPng:await read('corporate-assets','v2/fornroca-logo.png'),corporateSignaturePng:await read('corporate-assets','v2/authorized-signature.png'),legallyMandatory:r.is_legally_mandatory,signedAt:new Date(confirmedAt),signaturePng:signature})
   else {
    const source=await read('portal-documents',t.file_path)
    if(await sha256Hex(source)!==t.sha256) throw new Error('INTEGRITY_FAILURE')
    final=await signCorporatePdf(r.doc_type as Exclude<DocumentType,'medical'>,{bytes:source,worker:o.worker_snapshot,signedAt:new Date(confirmedAt),signaturePng:signature})
   }
   const pdfPath=`${worker.id}/vault/signed/${o.id}.pdf`,sigPath=`${worker.id}/vault/ink/${o.id}.png`
   await put(pdfPath,final,'application/pdf');await put(sigPath,signature,'image/png')
   const {data:id,error}=await db.rpc('finalize_document_signature',{p_payload:{operation_id:o.id,doc_version:String(t.version),signature_path:sigPath,signed_pdf_path:pdfPath,signed_pdf_hash:await sha256Hex(final),template_hash:t.sha256,declaration_text:declarations[r.doc_type],user_agent:req.headers.get('User-Agent')||''}})
   if(error) throw error
   claimedId=undefined
   return json({ok:true,signature_id:id,signed_at:confirmedAt})
  }
  if(body.action==='upload_certificate') {
   const r=await ownedRequest(body.request_id)
   if(r.doc_type!=='carnet'||!file) throw new Error('FORBIDDEN')
   const bytes=new Uint8Array(await file.arrayBuffer()),info=await inspectFile(bytes,cfg.certificate_max_mb)
   const path=`${worker.id}/vault/certificates/${body.upload_id}.${info.extension}`
   await put(path,bytes,info.mime)
   const {data:id,error}=await db.rpc('register_worker_certificate',{p_request_id:r.id,p_worker_id:worker.id,p_path:path,p_file_name:file.name.slice(0,200),p_file_size:bytes.length,p_detected_mime:info.mime,p_sha256:await sha256Hex(bytes)})
   if(error) throw error
   return json({ok:true,file_id:id})
  }
  if(body.action==='review') {
   if(!isAdmin) throw new Error('FORBIDDEN')
   if(body.decision==='rejected'&&(!body.reason||body.reason.trim().length<3)) return json({error:'Indica un motivo de rechazo.'},400)
   const {error}=await db.rpc('review_worker_certificate',{p_file_id:body.file_id,p_decision:body.decision,p_reason:body.reason||'',p_reviewed_by:user.id})
   if(error) throw error
   return json({ok:true})
  }
  if(body.action==='publish_template') {
   if(!isAdmin||!file) throw new Error('FORBIDDEN')
   const bytes=new Uint8Array(await file.arrayBuffer())
   await inspectFile(bytes,20,true);const fields=await inspectCorporateTemplate(bytes)
   const hash=await sha256Hex(bytes),path=`templates/${body.doc_type}/${crypto.randomUUID()}.pdf`
   const {error:up}=await db.storage.from('portal-documents').upload(path,bytes,{contentType:'application/pdf',upsert:false});if(up) throw up
   const {data:id,error}=await db.rpc('publish_document_template',{p_doc_type:body.doc_type,p_file_path:path,p_file_name:file.name,p_sha256:hash,p_created_by:user.id});if(error) throw error
   return json({ok:true,template_id:id,fields})
  }
  throw new Error('FORBIDDEN')
 } catch(e) {
  const rawCode=e instanceof Error?e.message:String((e as {message?:string})?.message||'SERVER_ERROR')
  const code=Object.keys(messages).find(k=>rawCode.includes(k))||rawCode
  if(claimedId) await db.from('document_operations').update({status:'retry',error_code:'SIGNING_RETRY_REQUIRED'}).eq('id',claimedId).neq('status','success')
  // Never log identities, signature data, document content or credentials.
  return json({error:messages[code]||'No se pudo completar la operación. Vuelve a intentarlo.',code:messages[code]?code:'OPERATION_FAILED'},code==='FORBIDDEN'?403:400)
 }
})
