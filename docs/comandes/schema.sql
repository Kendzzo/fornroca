-- REVIEW ONLY. Apply manually in the Forn Roca Lovable Cloud project after approval.
-- New isolated tables; no changes to worker portal, procurement, or existing kv.
BEGIN;
CREATE TABLE IF NOT EXISTS public.comandas_access (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id),
  role text NOT NULL CHECK (role IN ('store','obrador','admin')),
  store text,
  CHECK ((role = 'store' AND store IS NOT NULL AND store IN ('Montilivi','Cangibert','Pl.Barco','Font Pólvora')) OR (role <> 'store' AND store IS NULL))
);
CREATE TABLE IF NOT EXISTS public.comandas_kv (
  key text PRIMARY KEY CHECK (key IN ('catalog','config') OR key ~ '^standing:(Montilivi|Cangibert|Pl[.]Barco|Font Pólvora)$' OR key ~ '^(order|returns):(Montilivi|Cangibert|Pl[.]Barco|Font Pólvora):[0-9]{4}-(0[1-9]|1[0-2])$' OR key ~ '^archive:[0-9]{4}-(0[1-9]|1[0-2])$'),
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.comandas_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comandas_kv ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.comandas_access, public.comandas_kv FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.comandas_access TO authenticated;
GRANT SELECT, INSERT ON public.comandas_kv TO authenticated;
GRANT UPDATE (value, updated_at) ON public.comandas_kv TO authenticated;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='comandas_access' AND policyname='comandas_own_access') THEN
    CREATE POLICY comandas_own_access ON public.comandas_access FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='comandas_kv' AND policyname='comandas_read') THEN
    CREATE POLICY comandas_read ON public.comandas_kv FOR SELECT TO authenticated USING (EXISTS (
      SELECT 1 FROM public.comandas_access a WHERE a.user_id = (SELECT auth.uid()) AND (
        a.role = 'admin' OR key IN ('catalog','config') OR
        (a.role = 'obrador' AND split_part(key,':',1) IN ('order','standing')) OR
        (a.role = 'store' AND split_part(key,':',1) IN ('order','returns','standing') AND split_part(key,':',2) = a.store)
      )
    ));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='comandas_kv' AND policyname='comandas_insert') THEN
    CREATE POLICY comandas_insert ON public.comandas_kv FOR INSERT TO authenticated WITH CHECK (EXISTS (
      SELECT 1 FROM public.comandas_access a WHERE a.user_id = (SELECT auth.uid()) AND (a.role = 'admin' OR (a.role = 'store' AND split_part(key,':',1) IN ('order','returns','standing') AND split_part(key,':',2) = a.store))
    ));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='comandas_kv' AND policyname='comandas_update') THEN
    CREATE POLICY comandas_update ON public.comandas_kv FOR UPDATE TO authenticated USING (EXISTS (
      SELECT 1 FROM public.comandas_access a WHERE a.user_id = (SELECT auth.uid()) AND (a.role = 'admin' OR (a.role = 'store' AND split_part(key,':',1) IN ('order','returns','standing') AND split_part(key,':',2) = a.store))
    )) WITH CHECK (EXISTS (
      SELECT 1 FROM public.comandas_access a WHERE a.user_id = (SELECT auth.uid()) AND (a.role = 'admin' OR (a.role = 'store' AND split_part(key,':',1) IN ('order','returns','standing') AND split_part(key,':',2) = a.store))
    ));
  END IF;
END $$;
COMMIT;
