-- Disposable DB only.
\set ON_ERROR_STOP on
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN;
CREATE SCHEMA auth;
CREATE TABLE auth.users(id uuid PRIMARY KEY);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
GRANT USAGE ON SCHEMA public,auth TO anon,authenticated,service_role;
CREATE TABLE public.workers(id uuid PRIMARY KEY,user_id uuid UNIQUE,active boolean NOT NULL,full_name text,establishment text);
CREATE TABLE public.user_roles(user_id uuid,role text);
CREATE FUNCTION public.has_role(u uuid,r text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=u AND role=r) $$;
INSERT INTO auth.users VALUES ('10000000-0000-0000-0000-000000000001'),('10000000-0000-0000-0000-000000000002'),('10000000-0000-0000-0000-000000000003'),('10000000-0000-0000-0000-000000000004');
INSERT INTO public.workers VALUES ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001',true,'Synthetic A','Store A'),('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002',true,'Synthetic B','Store B'),('20000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000003',true,'Synthetic Admin','Office'),('20000000-0000-0000-0000-000000000004','10000000-0000-0000-0000-000000000004',false,'Synthetic Inactive','Office');
INSERT INTO public.user_roles VALUES ('10000000-0000-0000-0000-000000000003','admin');
\ir ../docs/vacations/schema.sql
-- Deterministic clock only in disposable tests.
CREATE OR REPLACE FUNCTION public.vacation_today() RETURNS date LANGUAGE sql STABLE SET search_path=public AS $$ SELECT COALESCE(nullif(current_setting('fixture.today',true),'')::date,'2027-02-28'::date) $$;
SET ROLE anon;
DO $$ BEGIN IF has_function_privilege('public.vacation_calendar(int)','EXECUTE') OR has_table_privilege('public.vacation_requests','SELECT') THEN RAISE EXCEPTION 'ANON_ACCESS'; END IF; END $$;
RESET ROLE;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',false);
DO $$ BEGIN IF (public.vacation_calendar(2027)->>'active')::boolean THEN RAISE EXCEPTION 'PREMATURE_ACTIVATION'; END IF; END $$;
RESET ROLE;
UPDATE public.vacation_settings SET enabled=true,overlap_mode='choice_only',manager_worker_id='20000000-0000-0000-0000-000000000002';
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000003',false);
SELECT public.vacation_command('{"action":"assign_company","year":2027,"worker_id":"20000000-0000-0000-0000-000000000001","start":"2027-09-01"}');
SELECT public.vacation_command('{"action":"block","year":2027,"start":"2027-04-01","end":"2027-04-05"}');
SELECT set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',false);
DO $$ BEGIN
 IF (public.vacation_calendar(2027)->>'canManageVacations')::boolean THEN RAISE EXCEPTION 'UNAUTHORIZED_MANAGER_FLAG'; END IF;
 IF has_table_privilege('public.vacation_requests','INSERT') OR has_table_privilege('public.vacation_settings','UPDATE') THEN RAISE EXCEPTION 'DIRECT_WRITE'; END IF;
 BEGIN PERFORM public.vacation_admin_calendar(2027); RAISE EXCEPTION 'ADMIN_LEAK'; EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE 'VAC:%' THEN RAISE; END IF; END;
 BEGIN PERFORM public.vacation_command('{"action":"submit","year":2027,"start":"2027-12-18","version":0}'); RAISE EXCEPTION 'CROSS_YEAR'; EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE 'VAC:%' THEN RAISE; END IF; END;
 BEGIN PERFORM public.vacation_command('{"action":"submit","year":2027,"start":"2027-08-25","version":0}'); RAISE EXCEPTION 'COMPANY_OVERLAP'; EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE 'VAC:%' THEN RAISE; END IF; END;
 BEGIN PERFORM public.vacation_command('{"action":"submit","year":2027,"start":"2027-03-22","version":0}'); RAISE EXCEPTION 'BLOCKED_RANGE'; EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE 'VAC:%' THEN RAISE; END IF; END;
 PERFORM public.vacation_command('{"action":"submit","year":2027,"start":"2027-06-01","version":0}');
 IF public.vacation_calendar(2027)->'mine'->>'status'<>'pending' THEN RAISE EXCEPTION 'AUTO_APPROVED'; END IF;
 BEGIN PERFORM public.vacation_command('{"action":"approve","year":2027,"worker_id":"20000000-0000-0000-0000-000000000001","version":1}'); RAISE EXCEPTION 'WORKER_APPROVES'; EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE 'VAC:%' THEN RAISE; END IF; END;
END $$;
SELECT set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',false);
DO $$ BEGIN
 IF public.vacation_calendar(2027)->'mine'<>'null'::jsonb OR public.vacation_calendar(2027)::text LIKE '%Synthetic A%' THEN RAISE EXCEPTION 'OTHER_WORKER_LEAK'; END IF;
 BEGIN PERFORM public.vacation_command('{"action":"submit","year":2027,"start":"2027-06-10","version":0}'); RAISE EXCEPTION 'PENDING_OVERLAP'; EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE 'VAC:%' THEN RAISE; END IF; END;
 IF NOT (public.vacation_calendar(2027)->>'canManageVacations')::boolean THEN RAISE EXCEPTION 'MISSING_MANAGER_FLAG'; END IF;
 IF public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'GLOBAL_ADMIN_LEAK'; END IF;
 IF has_table_privilege('public.vacation_settings','UPDATE') THEN RAISE EXCEPTION 'SELF_GRANT'; END IF;
 IF public.vacation_admin_calendar(2027)->'workers' IS NULL THEN RAISE EXCEPTION 'MANAGER_CANNOT_LIST'; END IF;
 PERFORM public.vacation_command('{"action":"submit","year":2027,"start":"2027-07-01","version":0}');
 IF public.vacation_calendar(2027)->'mine'->>'status'<>'pending' THEN RAISE EXCEPTION 'MANAGER_SELF_AUTO_APPROVE'; END IF;
END $$;
-- Delegate approves another worker; no global role granted.
SELECT set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',false);
SELECT public.vacation_command('{"action":"approve","year":2027,"worker_id":"20000000-0000-0000-0000-000000000001","version":1}');
DO $$ BEGIN
 BEGIN PERFORM public.vacation_command('{"action":"admin_change","year":2027,"worker_id":"20000000-0000-0000-0000-000000000001","start":"2027-07-05","version":2}');RAISE EXCEPTION 'CONFLICT_CHANGE';EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE 'VAC:%' THEN RAISE; END IF; END;
 BEGIN PERFORM public.vacation_command('{"action":"approve","year":2027,"worker_id":"20000000-0000-0000-0000-000000000001","version":1}');RAISE EXCEPTION 'STALE_APPROVE';EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE 'VAC:%' THEN RAISE; END IF; END;
END $$;
SELECT set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',false);
DO $$ BEGIN
 IF public.vacation_calendar(2027)->'mine'->>'status'<>'approved' OR public.vacation_calendar(2027)->'mine'->>'start'<>'2027-06-01' THEN RAISE EXCEPTION 'LOST_EXISTING_RESERVATION'; END IF;
END $$;
SELECT set_config('fixture.today','2027-03-01',false);
DO $$ BEGIN
 IF (public.vacation_calendar(2027)->>'editable')::boolean THEN RAISE EXCEPTION 'PAST_DEADLINE'; END IF;
 BEGIN PERFORM public.vacation_command('{"action":"cancel","year":2027,"version":2}');RAISE EXCEPTION 'AFTER_CUTOFF';EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE 'VAC:%' THEN RAISE; END IF; END;
END $$;
SELECT set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000004',false);
DO $$ BEGIN
 BEGIN PERFORM public.vacation_calendar(2027);RAISE EXCEPTION 'INACTIVE_READ';EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE 'VAC:%' THEN RAISE; END IF; END;
END $$;
RESET ROLE;
UPDATE public.vacation_settings SET overlap_mode='all_vacations';
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000003',false);
DO $$ BEGIN
 BEGIN PERFORM public.vacation_command('{"action":"assign_company","year":2027,"worker_id":"20000000-0000-0000-0000-000000000002","start":"2027-09-10"}');RAISE EXCEPTION 'CROSS_COMPANY_OVERLAP';EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE 'VAC:%' THEN RAISE; END IF; END;
END $$;
RESET ROLE;
UPDATE public.vacation_settings SET manager_worker_id=NULL;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',false);
DO $$ BEGIN
 IF (public.vacation_calendar(2027)->>'canManageVacations')::boolean THEN RAISE EXCEPTION 'STALE_MANAGER_FLAG'; END IF;
 BEGIN PERFORM public.vacation_admin_calendar(2027); RAISE EXCEPTION 'REVOKED_MANAGER_READ'; EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE 'VAC:%' THEN RAISE; END IF; END;
 BEGIN PERFORM public.vacation_command('{"action":"block","year":2027,"start":"2027-10-01","end":"2027-10-01"}'); RAISE EXCEPTION 'REVOKED_MANAGER_WRITE'; EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE 'VAC:%' THEN RAISE; END IF; END;
END $$;
RESET ROLE;
SELECT 'PASS: locked activation, privacy, pending reservation, approval, blocked periods, rollback, version, cutoff, company modes and worker authorization' AS result;
