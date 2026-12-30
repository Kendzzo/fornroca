-- Deploy only after isolated tests. Starts locked: no verified payroll enrolments.
-- No changes to existing worker documents, login, purchases or Comandas.
BEGIN;
-- A weak portal login must never suffice for payroll. Only independently verified
-- enrolments for a particular verified authenticator can be activated by a trusted administrator.
-- No browser role may insert, read, or modify enrolments.
CREATE TABLE public.payroll_verified_access (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  worker_id uuid NOT NULL UNIQUE REFERENCES public.workers(id),
  factor_id uuid NOT NULL UNIQUE,
  manage_payrolls boolean NOT NULL DEFAULT false,
  verified_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.payroll_verified_access ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.payroll_verified_access FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.payroll_verified_access TO service_role;
CREATE FUNCTION public.can_access_payrolls() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public
AS $$ SELECT COALESCE(auth.jwt()->>'aal'='aal2',false)
 AND EXISTS (SELECT 1 FROM public.workers WHERE user_id=auth.uid() AND active)
 AND EXISTS (SELECT 1 FROM public.payroll_verified_access v JOIN auth.mfa_factors f ON f.id=v.factor_id
   WHERE v.user_id=auth.uid() AND v.worker_id=(SELECT id FROM public.workers WHERE user_id=auth.uid() AND active)
   AND f.user_id=v.user_id AND f.status::text='verified'
   AND (SELECT count(*) FROM auth.mfa_factors m WHERE m.user_id=v.user_id AND m.status::text='verified')=1) $$;
REVOKE ALL ON FUNCTION public.can_access_payrolls() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.can_access_payrolls() TO authenticated,service_role;

CREATE FUNCTION public.can_manage_payrolls() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public
AS $$ SELECT public.can_access_payrolls() AND COALESCE(public.has_role(auth.uid(),'admin'),false)
 AND EXISTS(SELECT 1 FROM public.payroll_verified_access WHERE user_id=auth.uid() AND manage_payrolls) $$;
REVOKE ALL ON FUNCTION public.can_manage_payrolls() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_manage_payrolls() TO authenticated, service_role;

CREATE TABLE public.payroll_import_batches (
  source_sha256 text PRIMARY KEY CHECK(source_sha256 ~ '^[0-9a-f]{64}$'),
  period date NOT NULL CHECK(extract(day from period)=1),
  page_count integer NOT NULL CHECK(page_count BETWEEN 1 AND 300),
  created_by uuid NOT NULL REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.worker_payrolls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  worker_id uuid NOT NULL REFERENCES public.workers(id),
  period date NOT NULL CHECK(extract(day from period)=1),
  source_sha256 text NOT NULL REFERENCES public.payroll_import_batches(source_sha256),
  file_sha256 text NOT NULL CHECK(file_sha256 ~ '^[0-9a-f]{64}$'),
  storage_path text NOT NULL UNIQUE,
  pages integer[] NOT NULL CHECK(cardinality(pages)>0),
  published_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(worker_id,period,file_sha256),
  CHECK(storage_path = worker_id::text || '/' || source_sha256 || '/' || file_sha256 || '.pdf')
);
ALTER TABLE public.payroll_import_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.worker_payrolls ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.payroll_import_batches,public.worker_payrolls FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.payroll_import_batches,public.worker_payrolls TO authenticated;
GRANT ALL ON public.payroll_import_batches,public.worker_payrolls TO service_role;
CREATE POLICY "Payroll batch admin only" ON public.payroll_import_batches FOR SELECT TO authenticated USING ((select public.can_manage_payrolls()));
CREATE POLICY "Payroll metadata private by worker" ON public.worker_payrolls FOR SELECT TO authenticated
USING ((select public.can_access_payrolls()) AND (worker_id=(select public.current_worker_id()) OR (select public.can_manage_payrolls())));

-- Fail if the bucket already exists; investigate its configuration before changing it.
INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
VALUES ('worker-payrolls','worker-payrolls',false,52428800,ARRAY['application/pdf']);
CREATE POLICY "Payroll assurance gate" ON storage.objects AS RESTRICTIVE FOR ALL TO authenticated
USING (bucket_id<>'worker-payrolls' OR (select public.can_access_payrolls()))
WITH CHECK (bucket_id<>'worker-payrolls' OR (select public.can_access_payrolls()));
CREATE POLICY "Payroll files admin read" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id='worker-payrolls' AND (select public.can_manage_payrolls()));
CREATE POLICY "Payroll files visible only after publication to owner" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id='worker-payrolls' AND (select public.can_access_payrolls()) AND EXISTS (
  SELECT 1 FROM public.worker_payrolls p WHERE p.storage_path=storage.objects.name AND p.worker_id=(select public.current_worker_id())
));
CREATE POLICY "Payroll files admin insert only" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id='worker-payrolls' AND (select public.can_manage_payrolls()) AND
 name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{64}/[0-9a-f]{64}\.pdf$');
-- No UPDATE or DELETE grants/policies for payroll objects or metadata.
-- Atomic visibility: files staged privately; all rows inserted together only after review.
CREATE FUNCTION public.publish_payroll_batch(p_source_sha256 text,p_period date,p_page_count integer,p_items jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE item jsonb; w uuid; f text; obj text; page_ids integer[]; all_pages integer[]:=ARRAY[]::integer[]; seen_workers uuid[]:=ARRAY[]::uuid[]; n integer:=0;
BEGIN
 IF NOT public.can_manage_payrolls() THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
 IF p_source_sha256 IS NULL OR p_source_sha256 !~ '^[0-9a-f]{64}$' OR p_period IS NULL OR extract(day from p_period)<>1 OR p_page_count IS NULL OR p_page_count NOT BETWEEN 1 AND 300
 OR p_items IS NULL OR jsonb_typeof(p_items)<>'array' OR jsonb_array_length(p_items) NOT BETWEEN 1 AND 300 THEN RAISE EXCEPTION 'INVALID_BATCH'; END IF;
 -- Source hash is global, not just per month; a duplicate can never silently overwrite existing records.
 INSERT INTO public.payroll_import_batches(source_sha256,period,page_count,created_by) VALUES(p_source_sha256,p_period,p_page_count,auth.uid());
 FOR item IN SELECT value FROM jsonb_array_elements(p_items) LOOP
  w:=(item->>'worker_id')::uuid; f:=item->>'file_sha256'; obj:=w::text||'/'||p_source_sha256||'/'||f||'.pdf';
  IF w IS NULL OR f IS NULL OR f !~ '^[0-9a-f]{64}$' OR w=ANY(seen_workers) OR NOT EXISTS(SELECT 1 FROM public.workers WHERE id=w) THEN RAISE EXCEPTION 'INVALID_WORKER_OR_FILE'; END IF;
  IF NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='worker-payrolls' AND name=obj) THEN RAISE EXCEPTION 'MISSING_STAGED_FILE'; END IF;
  SELECT array_agg(value::integer ORDER BY ordinality) INTO page_ids FROM jsonb_array_elements_text(item->'pages') WITH ORDINALITY AS p(value,ordinality);
  IF page_ids IS NULL OR cardinality(page_ids)=0 OR EXISTS(SELECT 1 FROM unnest(page_ids) p WHERE p IS NULL OR p<1 OR p>p_page_count) THEN RAISE EXCEPTION 'INVALID_PAGES'; END IF;
  all_pages:=all_pages||page_ids; seen_workers:=array_append(seen_workers,w); n:=n+1;
  INSERT INTO public.worker_payrolls(worker_id,period,source_sha256,file_sha256,storage_path,pages)
  VALUES(w,p_period,p_source_sha256,f,obj,page_ids);
 END LOOP;
 IF cardinality(all_pages)<>p_page_count OR (SELECT count(DISTINCT p) FROM unnest(all_pages) p)<>p_page_count THEN RAISE EXCEPTION 'INCOMPLETE_OR_DUPLICATED_PAGES'; END IF;
 RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.publish_payroll_batch(text,date,integer,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.publish_payroll_batch(text,date,integer,jsonb) TO authenticated;
COMMIT;
