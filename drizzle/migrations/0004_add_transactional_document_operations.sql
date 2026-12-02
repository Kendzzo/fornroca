CREATE UNIQUE INDEX worker_files_path_unique ON public.worker_files (path);

CREATE OR REPLACE FUNCTION public.finalize_document_signature(p_payload jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  signature_id uuid;
  request_type text;
  request_id uuid := (p_payload->>'request_id')::uuid;
  worker_id uuid := (p_payload->>'worker_id')::uuid;
  operation_id uuid := (p_payload->>'operation_id')::uuid;
  signed_at timestamptz := (p_payload->>'signed_at')::timestamptz;
BEGIN
  SELECT id INTO signature_id FROM public.signatures WHERE operation_id = operation_id;
  IF signature_id IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.signatures WHERE id = signature_id AND request_id = request_id AND worker_id = worker_id) THEN
      RAISE EXCEPTION 'OPERATION_CONFLICT';
    END IF;
    RETURN signature_id;
  END IF;

  SELECT doc_type INTO request_type FROM public.document_requests WHERE id = request_id AND worker_id = worker_id;
  IF request_type IS NULL OR request_type <> p_payload->>'doc_key' THEN RAISE EXCEPTION 'REQUEST_MISMATCH'; END IF;

  BEGIN
    INSERT INTO public.signatures (
      operation_id, request_id, worker_id, doc_key, doc_version, choice, signer_name,
      signature_path, signed_pdf_path, signed_pdf_hash, content_hash, template_hash,
      presented_hash, declaration_text, auth_method, signed_at, user_agent,
      worker_snapshot, corporate_snapshot, result
    ) VALUES (
      operation_id, request_id, worker_id, p_payload->>'doc_key', p_payload->>'doc_version', p_payload->>'choice', p_payload->>'signer_name',
      p_payload->>'signature_path', p_payload->>'signed_pdf_path', p_payload->>'signed_pdf_hash', p_payload->>'signed_pdf_hash', p_payload->>'template_hash',
      p_payload->>'presented_hash', p_payload->>'declaration_text', p_payload->>'auth_method', signed_at, p_payload->>'user_agent',
      p_payload->'worker_snapshot', p_payload->'corporate_snapshot', 'success'
    ) RETURNING id INTO signature_id;
  EXCEPTION WHEN unique_violation THEN
    SELECT id INTO signature_id FROM public.signatures WHERE operation_id = operation_id;
    RETURN signature_id;
  END;

  UPDATE public.document_requests
  SET status = CASE WHEN doc_type = 'medical' THEN 'responded' ELSE 'signed' END,
      signed_at = signed_at,
      choice = p_payload->>'choice',
      signed_document_path = p_payload->>'signed_pdf_path',
      signed_document_hash = p_payload->>'signed_pdf_hash'
  WHERE id = request_id AND worker_id = worker_id;

  INSERT INTO public.signature_audit (
    operation_id, request_id, worker_id, doc_type, template_version, template_hash,
    presented_hash, declaration_text, choice, auth_method, server_at,
    signed_pdf_hash, file_path, result
  ) VALUES (
    operation_id, request_id, worker_id, p_payload->>'doc_key', (p_payload->>'doc_version')::integer, p_payload->>'template_hash',
    p_payload->>'presented_hash', p_payload->>'declaration_text', p_payload->>'choice', p_payload->>'auth_method', signed_at,
    p_payload->>'signed_pdf_hash', p_payload->>'signed_pdf_path', 'success'
  );
  RETURN signature_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.finalize_document_signature(jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_document_signature(jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.publish_document_template(
  p_doc_type text,
  p_file_path text,
  p_file_name text,
  p_sha256 text,
  p_created_by uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  next_version integer;
  template_id uuid;
  worker_record record;
BEGIN
  IF p_doc_type NOT IN ('cameras','rotation') THEN RAISE EXCEPTION 'INVALID_TEMPLATE_TYPE'; END IF;
  SELECT COALESCE(MAX(version), 0) + 1 INTO next_version FROM public.document_templates WHERE doc_type = p_doc_type;
  UPDATE public.document_templates SET is_active = false WHERE doc_type = p_doc_type AND is_active;
  INSERT INTO public.document_templates (doc_type, version, file_path, file_name, sha256, is_active, created_by)
  VALUES (p_doc_type, next_version, p_file_path, p_file_name, p_sha256, true, p_created_by)
  RETURNING id INTO template_id;
  FOR worker_record IN SELECT id FROM public.workers WHERE active LOOP
    PERFORM public.ensure_worker_documents(worker_record.id);
  END LOOP;
  RETURN template_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.publish_document_template(text,text,text,text,uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.publish_document_template(text,text,text,text,uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.register_worker_certificate(
  p_request_id uuid,
  p_worker_id uuid,
  p_path text,
  p_file_name text,
  p_file_size bigint,
  p_detected_mime text,
  p_sha256 text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  file_id uuid;
BEGIN
  SELECT id INTO file_id FROM public.worker_files WHERE path = p_path;
  IF file_id IS NOT NULL THEN RETURN file_id; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.document_requests WHERE id = p_request_id AND worker_id = p_worker_id AND doc_type = 'carnet') THEN
    RAISE EXCEPTION 'REQUEST_MISMATCH';
  END IF;
  INSERT INTO public.worker_files (worker_id, kind, path, file_name, validation_status, file_size, detected_mime, sha256)
  VALUES (p_worker_id, 'carnet', p_path, p_file_name, 'pending_review', p_file_size, p_detected_mime, p_sha256)
  RETURNING id INTO file_id;
  UPDATE public.document_requests SET status = 'pending_review', signed_at = now() WHERE id = p_request_id;
  INSERT INTO public.portal_notifications (worker_id, request_id, kind, title, body, dedupe_key)
  VALUES (p_worker_id, p_request_id, 'certificate_received', 'Certificado recibido', 'La empresa revisará el documento. Te avisaremos cuando esté validado o si necesita otra copia.', 'submitted:' || file_id::text)
  ON CONFLICT (dedupe_key) DO NOTHING;
  RETURN file_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.register_worker_certificate(uuid,uuid,text,text,bigint,text,text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.register_worker_certificate(uuid,uuid,text,text,bigint,text,text) TO service_role;

CREATE OR REPLACE FUNCTION public.review_worker_certificate(
  p_file_id uuid,
  p_decision text,
  p_reason text,
  p_reviewed_by uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  file_record public.worker_files%rowtype;
  request_id uuid;
BEGIN
  IF p_decision NOT IN ('validated','rejected') THEN RAISE EXCEPTION 'INVALID_DECISION'; END IF;
  IF p_decision = 'rejected' AND length(trim(COALESCE(p_reason, ''))) < 3 THEN RAISE EXCEPTION 'REJECTION_REASON_REQUIRED'; END IF;
  SELECT * INTO file_record FROM public.worker_files WHERE id = p_file_id AND kind = 'carnet';
  IF NOT FOUND THEN RAISE EXCEPTION 'CERTIFICATE_NOT_FOUND'; END IF;
  SELECT id INTO request_id FROM public.document_requests WHERE worker_id = file_record.worker_id AND doc_type = 'carnet';
  IF p_decision = 'validated' THEN
    UPDATE public.worker_files SET validation_status = 'superseded', replaced_by = p_file_id
    WHERE worker_id = file_record.worker_id AND kind = 'carnet' AND id <> p_file_id AND validation_status = 'validated';
  END IF;
  UPDATE public.worker_files
  SET validation_status = p_decision,
      rejection_reason = CASE WHEN p_decision = 'rejected' THEN trim(p_reason) ELSE NULL END,
      reviewed_at = now(), reviewed_by = p_reviewed_by
  WHERE id = p_file_id;
  UPDATE public.document_requests SET status = p_decision WHERE id = request_id;
  INSERT INTO public.portal_notifications (worker_id, request_id, kind, title, body, dedupe_key)
  VALUES (
    file_record.worker_id, request_id, 'certificate_reviewed',
    CASE WHEN p_decision = 'validated' THEN 'Certificado validado' ELSE 'Debes aportar otra copia del certificado' END,
    CASE WHEN p_decision = 'validated' THEN 'La empresa ha revisado y validado tu certificado.' ELSE 'Revisa el motivo indicado en Tus Documentos y sube una nueva copia completa y legible.' END,
    'reviewed:' || p_file_id::text || ':' || p_decision
  ) ON CONFLICT (dedupe_key) DO NOTHING;
  RETURN request_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.review_worker_certificate(uuid,text,text,uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.review_worker_certificate(uuid,text,text,uuid) TO service_role;
