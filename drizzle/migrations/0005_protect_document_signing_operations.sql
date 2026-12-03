CREATE TABLE public.document_operations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), request_id uuid NOT NULL REFERENCES public.document_requests(id), worker_id uuid NOT NULL REFERENCES public.workers(id), template_id uuid NOT NULL REFERENCES public.document_templates(id), choice text, worker_snapshot jsonb NOT NULL, corporate_snapshot jsonb NOT NULL, presented_hash text NOT NULL, preview_path text NOT NULL, previous_signature_id uuid, status text NOT NULL DEFAULT 'preview', confirmed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL DEFAULT (now()+interval '2 hours'), signature_hash text, error_code text
);
GRANT ALL ON public.document_operations TO service_role;
ALTER TABLE public.document_operations ENABLE ROW LEVEL SECURITY;
CREATE INDEX document_operations_request_idx ON public.document_operations(request_id,created_at DESC);
CREATE INDEX document_operations_worker_idx ON public.document_operations(worker_id);
CREATE INDEX document_operations_template_idx ON public.document_operations(template_id);
CREATE OR REPLACE FUNCTION public.claim_document_operation(p_id uuid,p_worker_id uuid,p_signature_hash text) RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o public.document_operations%rowtype; r public.document_requests%rowtype; latest uuid;
BEGIN
 SELECT * INTO o FROM public.document_operations WHERE id=p_id AND worker_id=p_worker_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'OPERATION_NOT_FOUND'; END IF;
 SELECT * INTO r FROM public.document_requests WHERE id=o.request_id FOR UPDATE;
 SELECT * INTO o FROM public.document_operations WHERE id=p_id FOR UPDATE;
 IF o.status='success' THEN RETURN o.confirmed_at; END IF;
 IF o.expires_at<now() AND o.confirmed_at IS NULL THEN RAISE EXCEPTION 'PREVIEW_EXPIRED'; END IF;
 IF o.signature_hash IS NOT NULL AND o.signature_hash<>p_signature_hash THEN RAISE EXCEPTION 'SIGNATURE_CHANGED'; END IF;
 IF EXISTS(SELECT 1 FROM public.document_operations WHERE request_id=r.id AND id<>o.id AND status='processing') THEN RAISE EXCEPTION 'SIGNING_IN_PROGRESS'; END IF;
 SELECT id INTO latest FROM public.signatures WHERE request_id=r.id ORDER BY signed_at DESC LIMIT 1;
 IF latest IS DISTINCT FROM o.previous_signature_id THEN RAISE EXCEPTION 'DOCUMENT_ALREADY_CHANGED'; END IF;
 IF r.doc_type<>'medical' AND r.status='signed' THEN RAISE EXCEPTION 'DOCUMENT_ALREADY_SIGNED'; END IF;
 UPDATE public.document_operations SET status='processing',confirmed_at=COALESCE(confirmed_at,now()),signature_hash=p_signature_hash WHERE id=o.id RETURNING confirmed_at INTO o.confirmed_at;
 RETURN o.confirmed_at;
END $$;
REVOKE ALL ON FUNCTION public.claim_document_operation(uuid,uuid,text) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_document_operation(uuid,uuid,text) TO service_role;
CREATE OR REPLACE FUNCTION public.finalize_document_signature(p_payload jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o public.document_operations%rowtype; v_signature_id uuid; r public.document_requests%rowtype;
BEGIN
 SELECT * INTO o FROM public.document_operations WHERE id=(p_payload->>'operation_id')::uuid FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'OPERATION_NOT_FOUND'; END IF;
 SELECT s.id INTO v_signature_id FROM public.signatures s WHERE s.operation_id=o.id;
 IF v_signature_id IS NOT NULL THEN RETURN v_signature_id; END IF;
 IF o.status<>'processing' OR o.confirmed_at IS NULL THEN RAISE EXCEPTION 'OPERATION_NOT_CONFIRMED'; END IF;
 SELECT * INTO r FROM public.document_requests WHERE id=o.request_id FOR UPDATE;
 IF r.worker_id<>o.worker_id OR r.template_id<>o.template_id THEN RAISE EXCEPTION 'REQUEST_MISMATCH'; END IF;
 INSERT INTO public.signatures(operation_id,request_id,worker_id,doc_key,doc_version,choice,signer_name,signature_path,signed_pdf_path,signed_pdf_hash,content_hash,template_hash,presented_hash,declaration_text,auth_method,signed_at,user_agent,worker_snapshot,corporate_snapshot,result)
 VALUES(o.id,o.request_id,o.worker_id,r.doc_type,p_payload->>'doc_version',o.choice,o.worker_snapshot->>'full_name',p_payload->>'signature_path',p_payload->>'signed_pdf_path',p_payload->>'signed_pdf_hash',p_payload->>'signed_pdf_hash',p_payload->>'template_hash',o.presented_hash,p_payload->>'declaration_text','DNI + fecha de nacimiento / sesión autenticada',o.confirmed_at,left(p_payload->>'user_agent',500),o.worker_snapshot,o.corporate_snapshot,'success') RETURNING id INTO v_signature_id;
 UPDATE public.document_requests SET status=CASE WHEN doc_type='medical' THEN 'responded' ELSE 'signed' END,signed_at=o.confirmed_at,choice=o.choice,signed_document_path=p_payload->>'signed_pdf_path',signed_document_hash=p_payload->>'signed_pdf_hash' WHERE id=o.request_id;
 INSERT INTO public.signature_audit(operation_id,request_id,worker_id,doc_type,template_version,template_hash,presented_hash,declaration_text,choice,auth_method,server_at,signed_pdf_hash,file_path,result)
 VALUES(o.id,o.request_id,o.worker_id,r.doc_type,(p_payload->>'doc_version')::integer,p_payload->>'template_hash',o.presented_hash,p_payload->>'declaration_text',o.choice,'DNI + fecha de nacimiento / sesión autenticada',o.confirmed_at,p_payload->>'signed_pdf_hash',p_payload->>'signed_pdf_path','success');
 UPDATE public.document_operations SET status='success',error_code=NULL WHERE id=o.id;
 RETURN v_signature_id;
END $$;
REVOKE ALL ON FUNCTION public.finalize_document_signature(jsonb) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_document_signature(jsonb) TO service_role;
CREATE OR REPLACE FUNCTION public.prevent_signed_record_mutation() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN RAISE EXCEPTION 'SIGNED_RECORD_IMMUTABLE'; END $$;
CREATE TRIGGER signatures_immutable BEFORE UPDATE OR DELETE ON public.signatures FOR EACH ROW EXECUTE FUNCTION public.prevent_signed_record_mutation();
CREATE TRIGGER signature_audit_immutable BEFORE UPDATE OR DELETE ON public.signature_audit FOR EACH ROW EXECUTE FUNCTION public.prevent_signed_record_mutation();
REVOKE ALL ON FUNCTION public.prevent_signed_record_mutation() FROM public,anon,authenticated;
GRANT INSERT ON public.worker_files TO authenticated;
CREATE POLICY "Admin adds consultation files" ON public.worker_files FOR INSERT TO authenticated WITH CHECK(kind='document' AND (select public.has_role((select auth.uid()),'admin')));
ALTER POLICY "Worker uploads own folder" ON storage.objects WITH CHECK(bucket_id='worker-files' AND (storage.foldername(name))[1]=(select public.current_worker_id())::text AND (storage.foldername(name))[2] NOT IN ('vault','signatures','carnet'));
ALTER POLICY "Worker reads own folder" ON storage.objects USING(bucket_id='worker-files' AND (storage.foldername(name))[1]=(select public.current_worker_id())::text AND (storage.foldername(name))[2]<>'vault');
ALTER POLICY "Admin all worker files" ON storage.objects USING(bucket_id='worker-files' AND (storage.foldername(name))[2]<>'vault' AND (select public.has_role((select auth.uid()),'admin'))) WITH CHECK(bucket_id='worker-files' AND (storage.foldername(name))[2]<>'vault' AND (select public.has_role((select auth.uid()),'admin')));
ALTER POLICY "Admins can replace shared document files" ON storage.objects USING(bucket_id='portal-documents' AND (storage.foldername(name))[1]<>'templates' AND (select public.has_role((select auth.uid()),'admin'))) WITH CHECK(bucket_id='portal-documents' AND (storage.foldername(name))[1]<>'templates' AND (select public.has_role((select auth.uid()),'admin')));
ALTER POLICY "Admins can remove shared document files" ON storage.objects USING(bucket_id='portal-documents' AND (storage.foldername(name))[1]<>'templates' AND (select public.has_role((select auth.uid()),'admin')));
