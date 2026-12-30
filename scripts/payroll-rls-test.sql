-- Disposable PostgreSQL only. No real employee, payroll or production credential.
\set ON_ERROR_STOP on
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN;
CREATE SCHEMA auth;
CREATE TABLE auth.users(id uuid PRIMARY KEY);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT jsonb_build_object('aal',nullif(current_setting('request.jwt.claim.aal',true),'')) $$;
CREATE TABLE auth.mfa_factors(id uuid PRIMARY KEY,user_id uuid NOT NULL,status text NOT NULL);
CREATE SCHEMA storage;
CREATE TABLE storage.buckets(id text PRIMARY KEY,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
CREATE TABLE storage.objects(id uuid DEFAULT gen_random_uuid() PRIMARY KEY,bucket_id text NOT NULL,name text NOT NULL,UNIQUE(bucket_id,name));
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
GRANT USAGE ON SCHEMA public,auth,storage TO anon,authenticated,service_role;
GRANT SELECT,INSERT,UPDATE,DELETE ON storage.objects TO authenticated;
CREATE TABLE public.workers(id uuid PRIMARY KEY,user_id uuid UNIQUE,active boolean NOT NULL);
CREATE TABLE public.user_roles(user_id uuid,role text);
CREATE FUNCTION public.has_role(u uuid,r text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=u AND role=r) $$;
CREATE FUNCTION public.current_worker_id() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT id FROM public.workers WHERE user_id=auth.uid() AND active $$;
INSERT INTO auth.users VALUES ('10000000-0000-0000-0000-000000000001'),('10000000-0000-0000-0000-000000000002'),('10000000-0000-0000-0000-000000000003'),('10000000-0000-0000-0000-000000000004');
INSERT INTO public.workers VALUES ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001',true),('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002',true),('20000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000003',true),('20000000-0000-0000-0000-000000000004','10000000-0000-0000-0000-000000000004',false);
INSERT INTO public.user_roles VALUES ('10000000-0000-0000-0000-000000000003','admin'),('10000000-0000-0000-0000-000000000004','admin');
\ir ../docs/payroll/schema.sql
DO $$ BEGIN IF (SELECT public FROM storage.buckets WHERE id='worker-payrolls') IS DISTINCT FROM false THEN RAISE EXCEPTION 'BUCKET_NOT_PRIVATE'; END IF; END $$;
SET ROLE anon;
DO $$ BEGIN
 IF has_table_privilege('public.worker_payrolls','SELECT') OR has_function_privilege('public.publish_payroll_batch(text,date,integer,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'ANON_ACCESS'; END IF;
END $$;
RESET ROLE;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000003',false);
SELECT set_config('request.jwt.claim.aal','aal2',false);
DO $$ BEGIN IF public.can_access_payrolls() OR public.can_manage_payrolls() THEN RAISE EXCEPTION 'UNVERIFIED_ADMIN'; END IF; END $$;
RESET ROLE;
INSERT INTO auth.mfa_factors VALUES
 ('30000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','verified'),
 ('30000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002','verified'),
 ('30000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000003','verified'),
 ('30000000-0000-0000-0000-000000000004','10000000-0000-0000-0000-000000000004','verified');
INSERT INTO public.payroll_verified_access(user_id,worker_id,factor_id,manage_payrolls) SELECT f.user_id,w.id,f.id,EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=f.user_id AND r.role='admin') FROM auth.mfa_factors f JOIN public.workers w ON w.user_id=f.user_id;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.aal','aal1',false);
DO $$ BEGIN IF public.can_access_payrolls() OR public.can_manage_payrolls() THEN RAISE EXCEPTION 'WEAK_SESSION'; END IF; END $$;
SELECT set_config('request.jwt.claim.aal','aal2',false);
SELECT set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',false);
DO $$ BEGIN
 IF public.can_manage_payrolls() THEN RAISE EXCEPTION 'WORKER_ADMIN'; END IF;
 BEGIN INSERT INTO storage.objects(bucket_id,name) VALUES ('worker-payrolls','worker-own.pdf'); RAISE EXCEPTION 'WORKER_UPLOAD'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.publish_payroll_batch(repeat('a',64),'2026-12-01',1,'[]'); RAISE EXCEPTION 'WORKER_PUBLISH'; EXCEPTION WHEN OTHERS THEN IF SQLERRM <> 'FORBIDDEN' THEN RAISE; END IF; END;
END $$;
SELECT set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000004',false);
DO $$ BEGIN IF public.can_manage_payrolls() THEN RAISE EXCEPTION 'INACTIVE_ADMIN'; END IF; END $$;
SELECT set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000003',false);
INSERT INTO storage.objects(bucket_id,name) VALUES
 ('worker-payrolls','20000000-0000-0000-0000-000000000001/'||repeat('a',64)||'/'||repeat('b',64)||'.pdf'),
 ('worker-payrolls','20000000-0000-0000-0000-000000000002/'||repeat('a',64)||'/'||repeat('c',64)||'.pdf');
SELECT set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',false);
DO $$ BEGIN IF (SELECT count(*) FROM storage.objects)<>0 OR (SELECT count(*) FROM public.worker_payrolls)<>0 THEN RAISE EXCEPTION 'PREMATURE_VISIBILITY'; END IF; END $$;
SELECT set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000003',false);
DO $$ DECLARE items jsonb; BEGIN
 items:=jsonb_build_array(jsonb_build_object('worker_id','20000000-0000-0000-0000-000000000001','file_sha256',repeat('b',64),'pages',jsonb_build_array(1,2)),jsonb_build_object('worker_id','20000000-0000-0000-0000-000000000002','file_sha256',repeat('c',64),'pages',jsonb_build_array(2)));
 BEGIN PERFORM public.publish_payroll_batch(repeat('a',64),'2026-12-01',3,items);RAISE EXCEPTION 'DUPLICATE_PAGE_ACCEPTED';EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'INCOMPLETE_OR_DUPLICATED_PAGES' THEN RAISE; END IF; END;
 IF (SELECT count(*) FROM public.worker_payrolls)<>0 OR (SELECT count(*) FROM public.payroll_import_batches)<>0 THEN RAISE EXCEPTION 'FAILED_BATCH_PARTIAL'; END IF;
 items:=jsonb_set(items,'{1,pages}',jsonb_build_array(3));
 IF public.publish_payroll_batch(repeat('a',64),'2026-12-01',3,items)<>2 THEN RAISE EXCEPTION 'VALID_BATCH_FAILED'; END IF;
 BEGIN PERFORM public.publish_payroll_batch(repeat('a',64),'2026-12-01',3,items); RAISE EXCEPTION 'DUPLICATE_BATCH'; EXCEPTION WHEN unique_violation THEN NULL; END;
 IF (SELECT count(*) FROM public.worker_payrolls)<>2 THEN RAISE EXCEPTION 'INVALID_COUNT'; END IF;
END $$;
SELECT set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',false);
DO $$ BEGIN
 IF (SELECT count(*) FROM public.worker_payrolls)<>1 OR (SELECT count(*) FROM storage.objects)<>1 OR EXISTS(SELECT 1 FROM public.worker_payrolls WHERE worker_id<>'20000000-0000-0000-0000-000000000001') THEN RAISE EXCEPTION 'CROSS_WORKER_LEAK'; END IF;
 IF (SELECT count(*) FROM public.payroll_import_batches)<>0 THEN RAISE EXCEPTION 'WORKER_SEES_BATCH'; END IF;
END $$;
SELECT set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',false);
DO $$ BEGIN IF (SELECT count(*) FROM public.worker_payrolls)<>1 OR (SELECT count(*) FROM storage.objects)<>1 OR EXISTS(SELECT 1 FROM public.worker_payrolls WHERE worker_id<>'20000000-0000-0000-0000-000000000002') THEN RAISE EXCEPTION 'CROSS_WORKER_LEAK'; END IF; END $$;
RESET ROLE;
UPDATE public.workers SET active=false WHERE id='20000000-0000-0000-0000-000000000001';
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',false);
DO $$ BEGIN IF (SELECT count(*) FROM public.worker_payrolls)<>0 OR (SELECT count(*) FROM storage.objects)<>0 THEN RAISE EXCEPTION 'INACTIVE_WORKER_ACCESS'; END IF; END $$;
RESET ROLE;
UPDATE public.payroll_verified_access SET manage_payrolls=false WHERE user_id='10000000-0000-0000-0000-000000000003';
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000003',false);
DO $$ BEGIN IF public.can_manage_payrolls() THEN RAISE EXCEPTION 'UNVERIFIED_MANAGEMENT'; END IF; END $$;
RESET ROLE;
INSERT INTO auth.mfa_factors VALUES ('30000000-0000-0000-0000-000000000009','10000000-0000-0000-0000-000000000002','verified');
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',false);
DO $$ BEGIN IF public.can_access_payrolls() OR (SELECT count(*) FROM public.worker_payrolls)<>0 OR (SELECT count(*) FROM storage.objects)<>0 THEN RAISE EXCEPTION 'UNVERIFIED_ADDITIONAL_FACTOR'; END IF; END $$;
RESET ROLE;
SELECT 'PASS: private payroll scope, atomic publication, duplicate rejection and inactive user denial' AS result;

-- Owner-authorized existing-login mode, still isolated.
\ir ../docs/payroll/activate-existing-login.sql
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.aal','aal1',false);
SELECT set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',false);
DO $$ BEGIN
 IF NOT public.can_access_payrolls() OR public.can_manage_payrolls() THEN RAISE EXCEPTION 'SAME_LOGIN_WORKER'; END IF;
 IF (SELECT count(*) FROM public.worker_payrolls)<>1 OR (SELECT count(*) FROM storage.objects)<>1 THEN RAISE EXCEPTION 'SAME_LOGIN_ISOLATION'; END IF;
END $$;
SELECT set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',false);
DO $$ BEGIN IF public.can_access_payrolls() OR (SELECT count(*) FROM public.worker_payrolls)<>0 THEN RAISE EXCEPTION 'SAME_LOGIN_INACTIVE'; END IF; END $$;
SELECT set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000003',false);
DO $$ BEGIN IF NOT public.can_manage_payrolls() OR (SELECT count(*) FROM public.worker_payrolls)<>2 THEN RAISE EXCEPTION 'SAME_LOGIN_ADMIN'; END IF; END $$;
RESET ROLE;
SELECT 'PASS: existing login retains worker isolation and active admin restriction' AS result;
