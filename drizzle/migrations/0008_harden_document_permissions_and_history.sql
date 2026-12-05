CREATE UNIQUE INDEX document_requests_medical_year_unique ON public.document_requests(worker_id,exercise_year) WHERE doc_type='medical';
CREATE INDEX signatures_worker_signed_idx ON public.signatures(worker_id,signed_at DESC);
CREATE INDEX worker_files_replaced_by_idx ON public.worker_files(replaced_by);
REVOKE EXECUTE ON FUNCTION public.current_worker_id() FROM public,anon;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid,public.app_role) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.current_worker_id() TO authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.has_role(uuid,public.app_role) TO authenticated,service_role;
CREATE FUNCTION public.guard_medical_worker_settings() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NEW.medical_surveillance_mandatory IS DISTINCT FROM OLD.medical_surveillance_mandatory AND current_user IN ('authenticated','anon') AND NOT public.can_manage_medical() THEN RAISE EXCEPTION 'MEDICAL_AUTHORIZATION_REQUIRED'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER worker_medical_settings_authorization BEFORE UPDATE OF medical_surveillance_mandatory ON public.workers FOR EACH ROW EXECUTE FUNCTION public.guard_medical_worker_settings();
REVOKE ALL ON FUNCTION public.guard_medical_worker_settings() FROM public,anon,authenticated;
CREATE OR REPLACE FUNCTION public.review_worker_certificate(p_file_id uuid,p_decision text,p_reason text,p_reviewed_by uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE f public.worker_files%rowtype; v_request_id uuid; latest uuid;
BEGIN
 IF p_decision NOT IN ('validated','rejected') THEN RAISE EXCEPTION 'INVALID_DECISION'; END IF;
 IF p_decision='rejected' AND length(trim(COALESCE(p_reason,'')))<3 THEN RAISE EXCEPTION 'REJECTION_REASON_REQUIRED'; END IF;
 SELECT * INTO f FROM public.worker_files WHERE id=p_file_id AND kind='carnet' FOR UPDATE;
 IF NOT FOUND OR f.validation_status<>'pending_review' THEN RAISE EXCEPTION 'CERTIFICATE_NOT_PENDING'; END IF;
 SELECT id INTO v_request_id FROM public.document_requests WHERE worker_id=f.worker_id AND doc_type='carnet' FOR UPDATE;
 SELECT id INTO latest FROM public.worker_files WHERE worker_id=f.worker_id AND kind='carnet' ORDER BY created_at DESC,id DESC LIMIT 1;
 IF latest<>f.id THEN RAISE EXCEPTION 'NEWER_CERTIFICATE_EXISTS'; END IF;
 UPDATE public.worker_files SET validation_status='superseded',replaced_by=f.id WHERE worker_id=f.worker_id AND kind='carnet' AND id<>f.id AND validation_status IN ('validated','rejected','pending_review');
 UPDATE public.worker_files SET validation_status=p_decision,rejection_reason=CASE WHEN p_decision='rejected' THEN trim(p_reason) ELSE NULL END,reviewed_at=now(),reviewed_by=p_reviewed_by WHERE id=f.id;
 UPDATE public.document_requests SET status=p_decision WHERE id=v_request_id;
 INSERT INTO public.portal_notifications(worker_id,request_id,kind,title,body,dedupe_key) VALUES(f.worker_id,v_request_id,'certificate_reviewed',CASE WHEN p_decision='validated' THEN 'Certificado validado' ELSE 'Debes aportar otra copia del certificado' END,CASE WHEN p_decision='validated' THEN 'La empresa ha revisado y validado tu certificado.' ELSE 'Revisa el motivo indicado en Tus Documentos y sube una nueva copia completa y legible.' END,'reviewed:'||f.id::text||':'||p_decision) ON CONFLICT DO NOTHING;
 RETURN v_request_id;
END $$;
REVOKE ALL ON FUNCTION public.review_worker_certificate(uuid,text,text,uuid) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.review_worker_certificate(uuid,text,text,uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.register_worker_certificate(p_request_id uuid,p_worker_id uuid,p_path text,p_file_name text,p_file_size bigint,p_detected_mime text,p_sha256 text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_file_id uuid;
BEGIN
 PERFORM 1 FROM public.document_requests WHERE id=p_request_id AND worker_id=p_worker_id AND doc_type='carnet' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'REQUEST_MISMATCH'; END IF;
 SELECT id INTO v_file_id FROM public.worker_files WHERE path=p_path AND worker_id=p_worker_id;
 IF v_file_id IS NOT NULL THEN RETURN v_file_id; END IF;
 INSERT INTO public.worker_files(worker_id,kind,path,file_name,validation_status,file_size,detected_mime,sha256) VALUES(p_worker_id,'carnet',p_path,p_file_name,'pending_review',p_file_size,p_detected_mime,p_sha256) RETURNING id INTO v_file_id;
 UPDATE public.worker_files SET validation_status='superseded',replaced_by=v_file_id WHERE worker_id=p_worker_id AND kind='carnet' AND id<>v_file_id AND validation_status IN ('pending_review','rejected');
 UPDATE public.document_requests SET status='pending_review',signed_at=now() WHERE id=p_request_id;
 INSERT INTO public.portal_notifications(worker_id,request_id,kind,title,body,dedupe_key) VALUES(p_worker_id,p_request_id,'certificate_received','Certificado recibido','La empresa revisará el documento. Te avisaremos cuando esté validado o si necesita otra copia.','submitted:'||v_file_id::text) ON CONFLICT DO NOTHING;
 RETURN v_file_id;
END $$;
REVOKE ALL ON FUNCTION public.register_worker_certificate(uuid,uuid,text,text,bigint,text,text) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.register_worker_certificate(uuid,uuid,text,text,bigint,text,text) TO service_role;