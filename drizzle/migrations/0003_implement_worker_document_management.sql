CREATE TABLE public.corporate_settings (
  id text PRIMARY KEY DEFAULT 'fornroca',
  company_name text NOT NULL DEFAULT 'FornRoca',
  tax_id text NOT NULL DEFAULT '40366886T',
  representative_name text NOT NULL DEFAULT 'Raúl Oya Cornejo',
  address text NOT NULL DEFAULT 'Server, 18, Palol d’Onyar, Girona',
  territory text NOT NULL DEFAULT 'Municipio de Girona',
  medical_cycle_month smallint NOT NULL DEFAULT 1,
  medical_cycle_day smallint NOT NULL DEFAULT 1,
  reminder_interval_days integer NOT NULL DEFAULT 7,
  certificate_max_mb integer NOT NULL DEFAULT 20,
  document_retention_years integer,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  CONSTRAINT corporate_settings_single CHECK (id = 'fornroca'),
  CONSTRAINT corporate_settings_medical_month CHECK (medical_cycle_month BETWEEN 1 AND 12),
  CONSTRAINT corporate_settings_medical_day CHECK (medical_cycle_day BETWEEN 1 AND 31),
  CONSTRAINT corporate_settings_reminder CHECK (reminder_interval_days BETWEEN 1 AND 90),
  CONSTRAINT corporate_settings_file_limit CHECK (certificate_max_mb BETWEEN 1 AND 50),
  CONSTRAINT corporate_settings_retention CHECK (document_retention_years IS NULL OR document_retention_years BETWEEN 1 AND 50)
);
GRANT SELECT, UPDATE ON public.corporate_settings TO authenticated;
GRANT ALL ON public.corporate_settings TO service_role;
ALTER TABLE public.corporate_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin reads corporate settings" ON public.corporate_settings FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admin updates corporate settings" ON public.corporate_settings FOR UPDATE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin'))) WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
INSERT INTO public.corporate_settings (id) VALUES ('fornroca') ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.workers ADD COLUMN establishment text;
ALTER TABLE public.workers ADD COLUMN requires_food_certificate boolean NOT NULL DEFAULT true;
ALTER TABLE public.workers ADD COLUMN medical_surveillance_mandatory boolean NOT NULL DEFAULT false;

CREATE TABLE public.document_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doc_type text NOT NULL,
  version integer NOT NULL,
  file_path text,
  file_name text,
  sha256 text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  CONSTRAINT document_templates_type CHECK (doc_type IN ('cameras','rotation','medical')),
  CONSTRAINT document_templates_version UNIQUE (doc_type, version)
);
GRANT SELECT ON public.document_templates TO authenticated;
GRANT ALL ON public.document_templates TO service_role;
ALTER TABLE public.document_templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin reads document templates" ON public.document_templates FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));
CREATE UNIQUE INDEX document_templates_one_active ON public.document_templates (doc_type) WHERE is_active;
INSERT INTO public.document_templates (doc_type, version, file_path, file_name, sha256) VALUES
  ('cameras', 1, 'templates/cameras/v1.pdf', 'FornRoca_Videovigilancia_Revision.pdf', '97ebc3569240c14569d87fa4b1373a702ef7e0e2a12458b5da0bb68d041e10be'),
  ('rotation', 1, 'templates/rotation/v1.pdf', 'FornRoca_Movilidad_Entre_Tiendas.pdf', '5d0d7158a6daa885d94baab883061821a38d479972189d439a63e192a25d2e99'),
  ('medical', 1, NULL, 'Declaración anual bilingüe generada por FornRoca', encode(sha256('FornRoca medical CA/ES template v1'::bytea), 'hex'));

CREATE TABLE public.document_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  worker_id uuid NOT NULL REFERENCES public.workers(id) ON DELETE CASCADE,
  doc_type text NOT NULL,
  template_id uuid REFERENCES public.document_templates(id),
  exercise_year integer,
  status text NOT NULL,
  is_legally_mandatory boolean NOT NULL DEFAULT false,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  signed_at timestamptz,
  choice text,
  signed_document_path text,
  signed_document_hash text,
  last_reminder_at timestamptz,
  reminder_count integer NOT NULL DEFAULT 0,
  CONSTRAINT document_requests_type CHECK (doc_type IN ('cameras','rotation','medical','carnet')),
  CONSTRAINT document_requests_status CHECK (status IN ('pending_signature','signed','pending_response','responded','pending_upload','pending_review','validated','rejected','superseded')),
  CONSTRAINT document_requests_choice CHECK (choice IS NULL OR choice IN ('accept','decline')),
  CONSTRAINT document_requests_year CHECK (exercise_year IS NULL OR exercise_year BETWEEN 2020 AND 2200)
);
GRANT SELECT ON public.document_requests TO authenticated;
GRANT ALL ON public.document_requests TO service_role;
ALTER TABLE public.document_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Worker reads own document requests" ON public.document_requests FOR SELECT TO authenticated USING (worker_id = (select public.current_worker_id()));
CREATE POLICY "Admin reads document requests" ON public.document_requests FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));
CREATE INDEX document_requests_worker_status_idx ON public.document_requests (worker_id, status);
CREATE INDEX document_requests_worker_assigned_idx ON public.document_requests (worker_id, assigned_at DESC);
CREATE INDEX document_requests_template_idx ON public.document_requests (template_id);
CREATE UNIQUE INDEX document_requests_no_duplicates ON public.document_requests (worker_id, doc_type, COALESCE(template_id, '00000000-0000-0000-0000-000000000000'::uuid), COALESCE(exercise_year, 0));

CREATE TABLE public.portal_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  worker_id uuid NOT NULL REFERENCES public.workers(id) ON DELETE CASCADE,
  request_id uuid REFERENCES public.document_requests(id) ON DELETE CASCADE,
  kind text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  dedupe_key text NOT NULL UNIQUE,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.portal_notifications TO authenticated;
GRANT UPDATE (read_at) ON public.portal_notifications TO authenticated;
GRANT ALL ON public.portal_notifications TO service_role;
ALTER TABLE public.portal_notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Worker reads own notifications" ON public.portal_notifications FOR SELECT TO authenticated USING (worker_id = (select public.current_worker_id()));
CREATE POLICY "Worker marks own notifications read" ON public.portal_notifications FOR UPDATE TO authenticated USING (worker_id = (select public.current_worker_id())) WITH CHECK (worker_id = (select public.current_worker_id()));
CREATE POLICY "Admin reads notifications" ON public.portal_notifications FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));
CREATE INDEX portal_notifications_worker_idx ON public.portal_notifications (worker_id, created_at DESC);
CREATE INDEX portal_notifications_request_idx ON public.portal_notifications (request_id);

ALTER TABLE public.worker_files ADD COLUMN validation_status text;
ALTER TABLE public.worker_files ADD COLUMN rejection_reason text;
ALTER TABLE public.worker_files ADD COLUMN reviewed_at timestamptz;
ALTER TABLE public.worker_files ADD COLUMN reviewed_by uuid;
ALTER TABLE public.worker_files ADD COLUMN replaced_by uuid REFERENCES public.worker_files(id);
ALTER TABLE public.worker_files ADD COLUMN file_size bigint;
ALTER TABLE public.worker_files ADD COLUMN detected_mime text;
ALTER TABLE public.worker_files ADD COLUMN sha256 text;
ALTER TABLE public.worker_files ADD CONSTRAINT worker_files_validation CHECK (validation_status IS NULL OR validation_status IN ('pending_review','validated','rejected','superseded'));
ALTER TABLE public.worker_files ADD CONSTRAINT worker_files_rejection_reason CHECK (validation_status <> 'rejected' OR length(trim(COALESCE(rejection_reason,''))) >= 3);
CREATE INDEX worker_files_worker_kind_idx ON public.worker_files (worker_id, kind, created_at DESC);
UPDATE public.worker_files SET validation_status = 'pending_review' WHERE kind = 'carnet' AND validation_status IS NULL;
REVOKE INSERT, UPDATE ON public.worker_files FROM authenticated;
GRANT SELECT ON public.worker_files TO authenticated;
DROP POLICY IF EXISTS "Worker adds own files" ON public.worker_files;
DROP POLICY IF EXISTS "Admin manages files" ON public.worker_files;
CREATE POLICY "Admin reads worker files" ON public.worker_files FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));

ALTER TABLE public.signatures ADD COLUMN request_id uuid REFERENCES public.document_requests(id);
ALTER TABLE public.signatures ADD COLUMN operation_id uuid;
ALTER TABLE public.signatures ADD COLUMN signed_pdf_path text;
ALTER TABLE public.signatures ADD COLUMN signed_pdf_hash text;
ALTER TABLE public.signatures ADD COLUMN template_hash text;
ALTER TABLE public.signatures ADD COLUMN presented_hash text;
ALTER TABLE public.signatures ADD COLUMN declaration_text text;
ALTER TABLE public.signatures ADD COLUMN auth_method text;
ALTER TABLE public.signatures ADD COLUMN worker_snapshot jsonb;
ALTER TABLE public.signatures ADD COLUMN corporate_snapshot jsonb;
ALTER TABLE public.signatures ADD COLUMN result text NOT NULL DEFAULT 'success';
CREATE UNIQUE INDEX signatures_operation_unique ON public.signatures (operation_id) WHERE operation_id IS NOT NULL;
CREATE INDEX signatures_request_idx ON public.signatures (request_id, signed_at DESC);
REVOKE INSERT, UPDATE, DELETE ON public.signatures FROM authenticated;
GRANT SELECT ON public.signatures TO authenticated;
DROP POLICY IF EXISTS "Worker signs own" ON public.signatures;

CREATE TABLE public.signature_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  operation_id uuid NOT NULL,
  request_id uuid REFERENCES public.document_requests(id),
  worker_id uuid REFERENCES public.workers(id),
  doc_type text,
  template_version integer,
  template_hash text,
  presented_hash text,
  declaration_text text,
  choice text,
  auth_method text,
  server_at timestamptz NOT NULL DEFAULT now(),
  signed_pdf_hash text,
  file_path text,
  result text NOT NULL,
  error_code text
);
GRANT SELECT ON public.signature_audit TO authenticated;
GRANT ALL ON public.signature_audit TO service_role;
ALTER TABLE public.signature_audit ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin reads signature audit" ON public.signature_audit FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));
CREATE INDEX signature_audit_worker_idx ON public.signature_audit (worker_id, server_at DESC);
CREATE INDEX signature_audit_request_idx ON public.signature_audit (request_id, server_at DESC);

CREATE POLICY "Admin reads corporate assets" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'corporate-assets' AND (select public.has_role((select auth.uid()), 'admin')));

CREATE OR REPLACE FUNCTION public.ensure_worker_documents(p_worker_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  w public.workers%rowtype;
  cfg public.corporate_settings%rowtype;
  t public.document_templates%rowtype;
  request_id uuid;
  local_day date;
  current_exercise integer;
BEGIN
  SELECT * INTO w FROM public.workers WHERE id = p_worker_id;
  IF NOT FOUND OR NOT w.active THEN RETURN; END IF;
  SELECT * INTO cfg FROM public.corporate_settings WHERE id = 'fornroca';

  FOR t IN SELECT * FROM public.document_templates WHERE is_active AND doc_type IN ('cameras','rotation') LOOP
    request_id := NULL;
    INSERT INTO public.document_requests (worker_id, doc_type, template_id, status)
    VALUES (w.id, t.doc_type, t.id, 'pending_signature')
    ON CONFLICT DO NOTHING
    RETURNING id INTO request_id;
    IF request_id IS NOT NULL THEN
      INSERT INTO public.portal_notifications (worker_id, request_id, kind, title, body, dedupe_key)
      VALUES (w.id, request_id, 'assigned', 'Nuevo documento pendiente de firma', 'Entra en Tus Documentos para leerlo y firmarlo.', 'assigned:' || request_id::text)
      ON CONFLICT (dedupe_key) DO NOTHING;
    END IF;
  END LOOP;

  local_day := (now() AT TIME ZONE 'Europe/Madrid')::date;
  current_exercise := EXTRACT(YEAR FROM local_day)::integer;
  IF EXTRACT(MONTH FROM local_day) < cfg.medical_cycle_month OR
     (EXTRACT(MONTH FROM local_day) = cfg.medical_cycle_month AND EXTRACT(DAY FROM local_day) < cfg.medical_cycle_day) THEN
    current_exercise := current_exercise - 1;
  END IF;
  SELECT * INTO t FROM public.document_templates WHERE is_active AND doc_type = 'medical' LIMIT 1;
  IF t.id IS NOT NULL THEN
    request_id := NULL;
    INSERT INTO public.document_requests (worker_id, doc_type, template_id, exercise_year, status, is_legally_mandatory)
    VALUES (w.id, 'medical', t.id, current_exercise, 'pending_response', w.medical_surveillance_mandatory)
    ON CONFLICT DO NOTHING
    RETURNING id INTO request_id;
    IF request_id IS NOT NULL THEN
      INSERT INTO public.portal_notifications (worker_id, request_id, kind, title, body, dedupe_key)
      VALUES (w.id, request_id, 'assigned', 'Declaración anual pendiente', 'Entra en Tus Documentos para responder y firmar la declaración de este ejercicio.', 'assigned:' || request_id::text)
      ON CONFLICT (dedupe_key) DO NOTHING;
    END IF;
    UPDATE public.document_requests
    SET is_legally_mandatory = w.medical_surveillance_mandatory
    WHERE worker_id = w.id AND doc_type = 'medical' AND exercise_year = current_exercise AND status = 'pending_response';
  END IF;

  IF w.requires_food_certificate THEN
    request_id := NULL;
    INSERT INTO public.document_requests (worker_id, doc_type, status)
    VALUES (w.id, 'carnet', 'pending_upload')
    ON CONFLICT DO NOTHING
    RETURNING id INTO request_id;
    IF request_id IS NOT NULL THEN
      INSERT INTO public.portal_notifications (worker_id, request_id, kind, title, body, dedupe_key)
      VALUES (w.id, request_id, 'assigned', 'Certificado de manipulación de alimentos pendiente', 'Sube tu certificado completo y legible desde Tus Documentos.', 'assigned:' || request_id::text)
      ON CONFLICT (dedupe_key) DO NOTHING;
    END IF;
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.ensure_worker_documents(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ensure_worker_documents(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.worker_documents_assignment_trigger()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.active THEN PERFORM public.ensure_worker_documents(NEW.id); END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.worker_documents_assignment_trigger() FROM public, anon, authenticated;
CREATE TRIGGER workers_assign_documents
AFTER INSERT OR UPDATE OF active, requires_food_certificate ON public.workers
FOR EACH ROW EXECUTE FUNCTION public.worker_documents_assignment_trigger();

SELECT public.ensure_worker_documents(id) FROM public.workers WHERE active;

UPDATE public.document_requests r
SET status = CASE WHEN r.doc_type = 'medical' THEN 'responded' ELSE 'signed' END,
    signed_at = s.signed_at,
    choice = s.choice,
    signed_document_hash = s.content_hash
FROM (
  SELECT DISTINCT ON (worker_id, doc_key) worker_id, doc_key, signed_at, choice, content_hash
  FROM public.signatures
  WHERE doc_key IN ('cameras','rotation','medical')
  ORDER BY worker_id, doc_key, signed_at DESC
) s
WHERE r.worker_id = s.worker_id AND r.doc_type = s.doc_key
  AND (r.doc_type <> 'medical' OR EXTRACT(YEAR FROM s.signed_at AT TIME ZONE 'Europe/Madrid') = r.exercise_year);

UPDATE public.document_requests r
SET status = COALESCE(f.validation_status, 'pending_review')
FROM (
  SELECT DISTINCT ON (worker_id) worker_id, validation_status
  FROM public.worker_files
  WHERE kind = 'carnet'
  ORDER BY worker_id, created_at DESC
) f
WHERE r.worker_id = f.worker_id AND r.doc_type = 'carnet' AND r.status = 'pending_upload';
