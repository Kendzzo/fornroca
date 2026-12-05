#!/usr/bin/env bash
set -euo pipefail
ROOT="$(dirname "$(dirname "$(realpath "$0")")")"
PG_BIN="$(dirname "$(readlink -f "$(command -v postgres)")")"
TMP="$(mktemp -d /tmp/fornroca-tests-XXXXXX)"
RUN=()
if [ "$(id -u)" = 0 ]; then chown nobody:nogroup "$TMP"; RUN=(runuser -u nobody --); fi
cleanup() { "${RUN[@]}" "$PG_BIN/pg_ctl" -D "$TMP/data" stop -m immediate >/dev/null 2>&1 || true; rm -rf "$TMP"; }
trap cleanup EXIT
"${RUN[@]}" "$PG_BIN/initdb" -D "$TMP/data" -A trust -U local_test > "$TMP/init.log"
mkdir "$TMP/socket"; if [ "$(id -u)" = 0 ]; then chown nobody:nogroup "$TMP/socket"; fi
"${RUN[@]}" "$PG_BIN/pg_ctl" -D "$TMP/data" -l "$TMP/server.log" -o "-k $TMP/socket -p 55432 -h ''" start > "$TMP/start.log"
PSQL=(psql -h "$TMP/socket" -p 55432 -U local_test -d postgres -v ON_ERROR_STOP=1)
"${PSQL[@]}" > "$TMP/bootstrap.log" <<'SQL'
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth;
CREATE TABLE auth.users(id uuid PRIMARY KEY);
CREATE TABLE auth.mfa_factors(user_id uuid,status text);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT COALESCE(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb) $$;
GRANT USAGE ON SCHEMA auth,public TO authenticated,anon,service_role;
GRANT EXECUTE ON FUNCTION auth.uid(),auth.jwt() TO authenticated,anon,service_role;
CREATE SCHEMA extensions;
CREATE EXTENSION pgcrypto WITH SCHEMA extensions;
CREATE SCHEMA storage;
CREATE TABLE storage.objects(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),bucket_id text,name text);
CREATE FUNCTION storage.foldername(text) RETURNS text[] LANGUAGE sql IMMUTABLE AS $$ SELECT (string_to_array($1,'/'))[1:array_length(string_to_array($1,'/'),1)-1] $$;
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
GRANT USAGE ON SCHEMA storage TO authenticated,service_role;
GRANT ALL ON storage.objects TO authenticated,service_role;
CREATE SCHEMA realtime;
CREATE TABLE realtime.messages(id uuid DEFAULT gen_random_uuid());
ALTER TABLE realtime.messages ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION realtime.topic() RETURNS text LANGUAGE sql STABLE AS $$ SELECT current_setting('realtime.topic',true) $$;
CREATE FUNCTION realtime.send(jsonb,text,text,boolean) RETURNS void LANGUAGE sql AS $$ SELECT $$;
SQL
for migration in "$ROOT"/drizzle/migrations/*.sql; do
 case "$migration" in *0007_enable_document_calendar_scheduler.sql) continue;; esac
 "${PSQL[@]}" -f "$migration" >> "$TMP/migrations.log"
done
FORNROCA_LOCAL_TEST_SOCKET="$TMP/socket" bunx vitest run --maxWorkers=2