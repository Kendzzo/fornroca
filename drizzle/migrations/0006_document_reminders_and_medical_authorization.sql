CREATE TABLE public.medical_authorizations(user_id uuid PRIMARY KEY, authorized_by uuid, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.medical_authorizations TO authenticated;
GRANT ALL ON public.medical_authorizations TO service_role;
ALTER TABLE public.medical_authorizations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own medical authorization" ON public.medical_authorizations FOR SELECT TO authenticated USING(user_id=(select auth.uid()));
INSERT INTO public.medical_authorizations(user_id) SELECT w.user_id FROM public.workers w JOIN public.user_roles r ON r.user_id=w.user_id AND r.role='admin' WHERE w.is_master AND w.user_id IS NOT NULL ON CONFLICT DO NOTHING;
CREATE FUNCTION public.can_manage_medical() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT public.has_role((select auth.uid()),'admin') AND EXISTS(SELECT 1 FROM public.medical_authorizations WHERE user_id=(select auth.uid())) $$;
REVOKE ALL ON FUNCTION public.can_manage_medical() FROM public,anon;
GRANT EXECUTE ON FUNCTION public.can_manage_medical() TO authenticated,service_role;
ALTER POLICY "Admin reads document requests" ON public.document_requests USING((select public.has_role((select auth.uid()),'admin')) AND (doc_type<>'medical' OR (select public.can_manage_medical())));
ALTER POLICY "Admin reads signatures" ON public.signatures USING((select public.has_role((select auth.uid()),'admin')) AND (doc_key<>'medical' OR (select public.can_manage_medical())));
ALTER POLICY "Admin reads signature audit" ON public.signature_audit USING((select public.has_role((select auth.uid()),'admin')) AND (doc_type<>'medical' OR (select public.can_manage_medical())));
CREATE FUNCTION public.process_document_calendar() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE w record; r record; cfg public.corporate_settings%rowtype; v_now timestamptz:=now();
BEGIN
 SELECT * INTO cfg FROM public.corporate_settings WHERE id='fornroca';
 FOR w IN SELECT id FROM public.workers WHERE active LOOP PERFORM public.ensure_worker_documents(w.id); END LOOP;
 FOR r IN SELECT d.* FROM public.document_requests d JOIN public.workers w ON w.id=d.worker_id WHERE w.active AND d.status IN ('pending_signature','pending_response','pending_upload','rejected') AND COALESCE(d.last_reminder_at,d.assigned_at) <= v_now-make_interval(days=>cfg.reminder_interval_days) AND (d.doc_type<>'medical' OR d.exercise_year=(extract(year FROM v_now AT TIME ZONE 'Europe/Madrid'))::integer) LOOP
 INSERT INTO public.portal_notifications(worker_id,request_id,kind,title,body,dedupe_key) VALUES(r.worker_id,r.id,'reminder','Documentación pendiente','Tienes documentación pendiente en tu espacio privado. Entra en Tus Documentos para consultarla.','reminder:'||r.id::text||':'||(r.reminder_count+1)::text) ON CONFLICT DO NOTHING;
 UPDATE public.document_requests SET last_reminder_at=v_now,reminder_count=reminder_count+1 WHERE id=r.id;
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.process_document_calendar() FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.process_document_calendar() TO service_role;
