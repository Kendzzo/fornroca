-- Run ONLY against a disposable PostgreSQL service, never Lovable Cloud.
\set ON_ERROR_STOP on
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE SCHEMA auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
GRANT USAGE ON SCHEMA public,auth TO anon,authenticated;
GRANT EXECUTE ON FUNCTION auth.uid() TO anon,authenticated;
INSERT INTO auth.users VALUES ('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002'),('00000000-0000-0000-0000-000000000003'),('00000000-0000-0000-0000-000000000004'),('00000000-0000-0000-0000-000000000005');
\ir ../docs/comandes/schema.sql
-- Repeat to check idempotence; test data inserted afterwards.
\ir ../docs/comandes/schema.sql
INSERT INTO public.comandas_access(user_id,role,store) VALUES
 ('00000000-0000-0000-0000-000000000001','store','Montilivi'),
 ('00000000-0000-0000-0000-000000000002','store','Cangibert'),
 ('00000000-0000-0000-0000-000000000003','obrador',NULL),
 ('00000000-0000-0000-0000-000000000004','admin',NULL);
INSERT INTO public.comandas_kv(key,value) VALUES ('catalog','[]'),('config','{}'),('order:Montilivi:2027-01','{}'),('order:Cangibert:2027-01','{}'),('standing:Montilivi','[]'),('returns:Cangibert:2027-01','{}'),('archive:2027-01','{}');
SET ROLE anon;
DO $$ BEGIN
 IF has_table_privilege('public.comandas_kv','SELECT') OR has_table_privilege('public.comandas_kv','INSERT') OR has_table_privilege('public.comandas_access','SELECT') THEN RAISE EXCEPTION 'anonymous privilege'; END IF;
END $$;
RESET ROLE;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000005',false);
DO $$ BEGIN
 IF (SELECT count(*) FROM public.comandas_kv) <> 0 OR (SELECT count(*) FROM public.comandas_access) <> 0 THEN RAISE EXCEPTION 'unassigned user can read'; END IF;
 BEGIN INSERT INTO public.comandas_kv(key,value) VALUES ('order:Font Pólvora:2027-01','{}'); RAISE EXCEPTION 'unassigned insert allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
DO $$ DECLARE n int; BEGIN
 IF (SELECT count(*) FROM public.comandas_kv) <> 4 OR (SELECT count(*) FROM public.comandas_access) <> 1 THEN RAISE EXCEPTION 'store visibility incorrect'; END IF;
 UPDATE public.comandas_kv SET value='{"edited":1}' WHERE key='order:Montilivi:2027-01'; GET DIAGNOSTICS n=ROW_COUNT; IF n<>1 THEN RAISE EXCEPTION 'own write denied'; END IF;
 UPDATE public.comandas_kv SET value='{"edited":1}' WHERE key='order:Cangibert:2027-01'; GET DIAGNOSTICS n=ROW_COUNT; IF n<>0 THEN RAISE EXCEPTION 'cross store write allowed'; END IF;
 UPDATE public.comandas_kv SET value='[]' WHERE key='catalog'; GET DIAGNOSTICS n=ROW_COUNT; IF n<>0 THEN RAISE EXCEPTION 'store can edit catalog'; END IF;
 BEGIN INSERT INTO public.comandas_kv(key,value) VALUES ('returns:Cangibert:2027-02','{}'); RAISE EXCEPTION 'cross store insertion allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN UPDATE public.comandas_access SET role='admin' WHERE user_id=auth.uid(); RAISE EXCEPTION 'self elevation allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN UPDATE public.comandas_kv SET key='order:Montilivi:2027-02' WHERE key='order:Montilivi:2027-01'; RAISE EXCEPTION 'key mutation allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
DO $$ DECLARE n int; BEGIN
 IF (SELECT count(*) FROM public.comandas_kv) <> 5 THEN RAISE EXCEPTION 'obrador visibility incorrect'; END IF;
 UPDATE public.comandas_kv SET value='{}' WHERE key='order:Montilivi:2027-01'; GET DIAGNOSTICS n=ROW_COUNT; IF n<>0 THEN RAISE EXCEPTION 'obrador can write'; END IF;
END $$;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
DO $$ DECLARE n int; BEGIN
 IF (SELECT count(*) FROM public.comandas_kv) <> 7 THEN RAISE EXCEPTION 'admin visibility incorrect'; END IF;
 UPDATE public.comandas_kv SET value='[]' WHERE key='catalog'; GET DIAGNOSTICS n=ROW_COUNT; IF n<>1 THEN RAISE EXCEPTION 'admin catalog write denied'; END IF;
 IF has_table_privilege('public.comandas_kv','DELETE') THEN RAISE EXCEPTION 'DELETE granted'; END IF;
END $$;
RESET ROLE;
SELECT 'PASS: RLS en PostgreSQL desechable y esquema idempotente' AS result;
