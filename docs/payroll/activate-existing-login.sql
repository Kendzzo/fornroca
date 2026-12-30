-- Owner decision 30/12/2026: same login as existing restricted employee PDFs.
-- Only change two access predicates; leave the private bucket and all RLS policies intact.
-- Apply through the project's authorized migration/SQL workflow, not an automatic migration.
BEGIN;
CREATE OR REPLACE FUNCTION public.can_access_payrolls() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public
AS $$ SELECT auth.uid() IS NOT NULL AND EXISTS (SELECT 1 FROM public.workers WHERE user_id=auth.uid() AND active) $$;
CREATE OR REPLACE FUNCTION public.can_manage_payrolls() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public
AS $$ SELECT public.can_access_payrolls() AND COALESCE(public.has_role(auth.uid(),'admin'),false) $$;
REVOKE ALL ON FUNCTION public.can_access_payrolls(),public.can_manage_payrolls() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.can_access_payrolls(),public.can_manage_payrolls() TO authenticated,service_role;
COMMIT;
