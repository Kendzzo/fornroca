\set ON_ERROR_STOP on
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth;
CREATE TABLE auth.users(id uuid PRIMARY KEY,email text, raw_app_meta_data jsonb DEFAULT '{}'::jsonb);
CREATE TABLE auth.mfa_factors(user_id uuid,status text);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$SELECT coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb)$$;
GRANT USAGE ON SCHEMA public,auth TO authenticated,anon,service_role;
GRANT EXECUTE ON FUNCTION auth.uid(),auth.jwt() TO authenticated,anon,service_role;
CREATE SCHEMA extensions; CREATE EXTENSION pgcrypto WITH SCHEMA extensions;
\ir ../drizzle/migrations/0009_create_isolated_procurement_system.sql
\ir ../docs/comandes/schema.sql
\ir ../docs/orders/shared-access.sql
INSERT INTO auth.users VALUES ('10000000-0000-0000-0000-000000000001','montilivi@comandas.fornroca.com','{"comandas_managed":true}'),('10000000-0000-0000-0000-000000000002','fontpolvora@comandas.fornroca.com','{"comandas_managed":true}'),('10000000-0000-0000-0000-000000000003','admin@comandas.fornroca.com','{"comandas_managed":true}'),('10000000-0000-0000-0000-000000000004','legacy@demo.invalid','{}');
INSERT INTO comandas_access VALUES ('10000000-0000-0000-0000-000000000001','store','Montilivi'),('10000000-0000-0000-0000-000000000002','store','Font Pólvora'),('10000000-0000-0000-0000-000000000003','admin',null);
DO $$BEGIN IF order_shared_login_ready() THEN RAISE EXCEPTION 'INCOMPLETE SHARED LOGIN ADVERTISED';END IF;END$$;
INSERT INTO auth.users VALUES ('10000000-0000-0000-0000-000000000005','cangibert@comandas.fornroca.com','{"comandas_managed":true}'),('10000000-0000-0000-0000-000000000006','plbarco@comandas.fornroca.com','{"comandas_managed":true}');
INSERT INTO comandas_access VALUES ('10000000-0000-0000-0000-000000000005','store','Cangibert'),('10000000-0000-0000-0000-000000000006','store','Pl.Barco');
DO $$BEGIN IF NOT order_shared_login_ready() THEN RAISE EXCEPTION 'COMPLETE SHARED LOGIN NOT ADVERTISED';END IF;END$$;
SELECT order_register_comandas_device('10000000-0000-0000-0000-000000000001',(SELECT id FROM order_shops WHERE slug='montilivi'),'20000000-0000-0000-0000-000000000001');
SELECT order_register_comandas_device('10000000-0000-0000-0000-000000000001',(SELECT id FROM order_shops WHERE slug='montilivi'),'20000000-0000-0000-0000-000000000001');
DO $$BEGIN
 IF (SELECT count(*) FROM order_devices WHERE user_id='10000000-0000-0000-0000-000000000001')<>1 THEN RAISE EXCEPTION 'DUPLICATE DEVICE'; END IF;
 BEGIN PERFORM order_register_comandas_device('10000000-0000-0000-0000-000000000001',(SELECT id FROM order_shops WHERE slug='font'),'20000000-0000-0000-0000-000000000002'); RAISE EXCEPTION 'WRONG STORE ALLOWED'; EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'FORBIDDEN' THEN RAISE; END IF; END;
 BEGIN PERFORM order_register_comandas_device('10000000-0000-0000-0000-000000000003',(SELECT id FROM order_shops WHERE slug='font'),'20000000-0000-0000-0000-000000000003'); RAISE EXCEPTION 'ADMIN ELEVATED'; EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'FORBIDDEN' THEN RAISE; END IF; END;
 IF has_function_privilege('authenticated','public.order_register_comandas_device(uuid,uuid,uuid)','EXECUTE') THEN RAISE EXCEPTION 'PUBLIC REGISTRATION'; END IF;
END$$;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',false);
SELECT set_config('request.jwt.claims','{"session_id":"20000000-0000-0000-0000-000000000001"}',false);
DO $$BEGIN IF (SELECT slug FROM order_shops) IS DISTINCT FROM 'montilivi' THEN RAISE EXCEPTION 'WRONG RLS SCOPE';END IF; IF order_is_master() THEN RAISE EXCEPTION 'MASTER ELEVATION';END IF;END$$;
RESET ROLE;
DELETE FROM comandas_access WHERE user_id='10000000-0000-0000-0000-000000000001';
SET ROLE authenticated;
DO $$BEGIN IF order_current_shop() IS NOT NULL OR (SELECT count(*) FROM order_shops)<>0 THEN RAISE EXCEPTION 'REMOVED STORE ACCESS STILL ACTIVE';END IF;END$$;
RESET ROLE;
INSERT INTO comandas_access VALUES ('10000000-0000-0000-0000-000000000001','store','Montilivi');
UPDATE order_devices SET revoked_at=now() WHERE session_id='20000000-0000-0000-0000-000000000001';
DO $$BEGIN BEGIN PERFORM order_register_comandas_device('10000000-0000-0000-0000-000000000001',(SELECT id FROM order_shops WHERE slug='montilivi'),'20000000-0000-0000-0000-000000000001');RAISE EXCEPTION 'REVOKED SESSION RESTORED';EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'SESSION_REVOKED' THEN RAISE;END IF;END;END$$;
INSERT INTO order_roles(user_id,role,shop_id) SELECT '10000000-0000-0000-0000-000000000004','shop',id FROM order_shops WHERE slug='font';
INSERT INTO order_devices(session_id,user_id,shop_id,pin_version) SELECT '20000000-0000-0000-0000-000000000004','10000000-0000-0000-0000-000000000004',id,pin_version FROM order_shops WHERE slug='font';
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000004',false);
SELECT set_config('request.jwt.claims','{"session_id":"20000000-0000-0000-0000-000000000004"}',false);
DO $$BEGIN IF (SELECT slug FROM order_shops) IS DISTINCT FROM 'font' THEN RAISE EXCEPTION 'LEGACY REGRESSION';END IF;END$$;
RESET ROLE;
\echo SHARED ACCESS PASS
