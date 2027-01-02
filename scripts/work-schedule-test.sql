\set ON_ERROR_STOP on
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN;
CREATE SCHEMA auth;
CREATE TABLE auth.users(id uuid PRIMARY KEY);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
GRANT USAGE ON SCHEMA public,auth TO anon,authenticated,service_role;
CREATE TABLE public.workers(id uuid PRIMARY KEY,user_id uuid UNIQUE,active boolean NOT NULL,is_master boolean NOT NULL);
CREATE TABLE public.user_roles(user_id uuid,role text);
CREATE FUNCTION public.has_role(u uuid,r text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=u AND role=r) $$;
INSERT INTO auth.users VALUES ('10000000-0000-0000-0000-000000000001'),('10000000-0000-0000-0000-000000000002'),('10000000-0000-0000-0000-000000000003');
INSERT INTO public.workers VALUES ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001',true,false),('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002',true,true),('20000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000003',true,false);
INSERT INTO public.user_roles VALUES ('10000000-0000-0000-0000-000000000002','admin'),('10000000-0000-0000-0000-000000000003','admin');
\ir ../docs/schedules/schema.sql
DO $$ BEGIN IF has_function_privilege('anon','public.work_schedule_admin_list()','EXECUTE') OR has_table_privilege('authenticated','public.work_schedule_versions','INSERT') THEN RAISE EXCEPTION 'SCHEDULE_ACCESS_LEAK'; END IF; END $$;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',false);
DO $$ BEGIN BEGIN PERFORM public.work_schedule_admin_list(); RAISE EXCEPTION 'WORKER_ADMIN_LEAK'; EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE 'HOR:%' THEN RAISE; END IF; END; END $$;
SELECT set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000003',false);
DO $$ BEGIN BEGIN PERFORM public.work_schedule_admin_list(); RAISE EXCEPTION 'OTHER_ADMIN_LEAK'; EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE 'HOR:%' THEN RAISE; END IF; END; END $$;
SELECT set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',false);
SELECT public.work_schedule_save('{"worker_id":"20000000-0000-0000-0000-000000000001","expected_revision":0,"effective_from":"2090-01-01","contract_minutes":240,"contract_basis":"Contrato ficticio","home_store":null,"shifts":[],"state":"draft"}');
DO $$ BEGIN IF public.work_schedule_admin_list()->0->>'state'<>'draft' THEN RAISE EXCEPTION 'DRAFT_NOT_RETAINED'; END IF; END $$;
SELECT public.work_schedule_save('{"worker_id":"20000000-0000-0000-0000-000000000001","expected_revision":1,"effective_from":"2090-01-01","contract_minutes":240,"contract_basis":"Contrato ficticio","home_store":"font_polvora","shifts":[{"day":1,"store":"font_polvora","start":960,"end":1200,"next_day":false,"break":0}],"state":"confirmed"}');
DO $$ BEGIN
 BEGIN PERFORM public.work_schedule_save('{"worker_id":"20000000-0000-0000-0000-000000000001","expected_revision":2,"effective_from":"2090-01-01","contract_minutes":240,"contract_basis":"Contrato ficticio","shifts":[{"day":1,"store":null,"start":960,"end":1200,"next_day":false,"break":0}],"state":"confirmed"}'); RAISE EXCEPTION 'UNASSIGNED_STORE'; EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE 'HOR:%' THEN RAISE; END IF; END;
 IF public.work_schedule_admin_list()->0->>'state'<>'confirmed' OR public.work_schedule_admin_list()->0->>'planned_minutes'<>'240' THEN RAISE EXCEPTION 'CONFIRM_WRONG'; END IF;
 BEGIN PERFORM public.work_schedule_save('{"worker_id":"20000000-0000-0000-0000-000000000001","expected_revision":1,"effective_from":"2090-01-01","contract_minutes":240,"contract_basis":"Contrato ficticio","shifts":[],"state":"draft"}'); RAISE EXCEPTION 'STALE_EDIT'; EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE 'HOR:%' THEN RAISE; END IF; END;
 BEGIN PERFORM public.work_schedule_save('{"worker_id":"20000000-0000-0000-0000-000000000001","expected_revision":2,"effective_from":"2090-01-01","contract_minutes":240,"contract_basis":"Contrato ficticio","shifts":[{"day":7,"store":"obrador","start":1320,"end":540,"next_day":true,"break":0},{"day":1,"store":"font_polvora","start":480,"end":600,"next_day":false,"break":0}],"state":"draft"}'); RAISE EXCEPTION 'OVERLAP'; EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE 'HOR:%' THEN RAISE; END IF; END;
END $$;
RESET ROLE;
DO $$ BEGIN IF (SELECT count(*) FROM public.work_schedule_versions)<>2 THEN RAISE EXCEPTION 'LOST_HISTORY'; END IF; END $$;
SELECT 'PASS: owner-only status, draft and confirmed revisions, overlap and optimistic locking' AS result;
