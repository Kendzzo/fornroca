CREATE TABLE public.portal_documents (
  doc_key TEXT PRIMARY KEY,
  file_name TEXT NOT NULL,
  file_path TEXT NOT NULL UNIQUE,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by UUID
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.portal_documents TO authenticated;
GRANT ALL ON public.portal_documents TO service_role;

ALTER TABLE public.portal_documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Workers and admins can read shared documents"
ON public.portal_documents FOR SELECT TO authenticated
USING (
  public.current_worker_id() IS NOT NULL
  OR public.has_role((select auth.uid()), 'admin')
);

CREATE POLICY "Admins can add shared documents"
ON public.portal_documents FOR INSERT TO authenticated
WITH CHECK (public.has_role((select auth.uid()), 'admin'));

CREATE POLICY "Admins can replace shared documents"
ON public.portal_documents FOR UPDATE TO authenticated
USING (public.has_role((select auth.uid()), 'admin'))
WITH CHECK (public.has_role((select auth.uid()), 'admin'));

CREATE POLICY "Admins can remove shared documents"
ON public.portal_documents FOR DELETE TO authenticated
USING (public.has_role((select auth.uid()), 'admin'));

CREATE POLICY "Workers and admins can read shared document files"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'portal-documents'
  AND (
    public.current_worker_id() IS NOT NULL
    OR public.has_role((select auth.uid()), 'admin')
  )
);

CREATE POLICY "Admins can upload shared document files"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'portal-documents'
  AND public.has_role((select auth.uid()), 'admin')
);

CREATE POLICY "Admins can replace shared document files"
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'portal-documents'
  AND public.has_role((select auth.uid()), 'admin')
)
WITH CHECK (
  bucket_id = 'portal-documents'
  AND public.has_role((select auth.uid()), 'admin')
);

CREATE POLICY "Admins can remove shared document files"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'portal-documents'
  AND public.has_role((select auth.uid()), 'admin')
);