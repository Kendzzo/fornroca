-- Candidate only. Install in isolated environment and use the registered migration workflow.
-- Keep legacy calendar authoritative until a verified migration and approved cutover.
BEGIN;
CREATE TABLE public.vacation_settings (
 id boolean PRIMARY KEY DEFAULT true CHECK (id),
 enabled boolean NOT NULL DEFAULT false,
 manager_worker_id uuid REFERENCES public.workers(id) ON DELETE SET NULL,
 overlap_mode text CHECK (overlap_mode IN ('choice_only','all_vacations'))
);
INSERT INTO public.vacation_settings(id,enabled,overlap_mode) VALUES(true,false,NULL);
CREATE TABLE public.vacation_requests (
 worker_id uuid NOT NULL REFERENCES public.workers(id),
 year int NOT NULL CHECK(year BETWEEN 2020 AND 2100),
 start_date date NOT NULL,
 end_date date GENERATED ALWAYS AS (start_date+14) STORED,
 status text NOT NULL CHECK(status IN ('pending','approved','rejected','cancelled')),
 version int NOT NULL DEFAULT 1 CHECK(version>0),
 note text CHECK(length(note)<=300),
 updated_at timestamptz NOT NULL DEFAULT now(),
 updated_by uuid REFERENCES auth.users(id),
 PRIMARY KEY(worker_id,year),
 CHECK(extract(year from start_date)=year AND extract(year from start_date+14)=year)
);
ALTER TABLE public.vacation_requests ADD CONSTRAINT vacation_no_overlapping_choices
 EXCLUDE USING gist (daterange(start_date,end_date+1,'[)') WITH &&) WHERE (status IN ('pending','approved'));
CREATE TABLE public.vacation_company (
 worker_id uuid NOT NULL REFERENCES public.workers(id),
 year int NOT NULL CHECK(year BETWEEN 2020 AND 2100),
 start_date date NOT NULL,
 end_date date GENERATED ALWAYS AS (start_date+15) STORED,
 PRIMARY KEY(worker_id,year),
 CHECK(extract(year from start_date)=year AND extract(year from start_date+15)=year)
);
CREATE TABLE public.vacation_blocks (
 day date PRIMARY KEY
);
CREATE TABLE public.vacation_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 year int NOT NULL,
 worker_id uuid REFERENCES public.workers(id),
 action text NOT NULL,
 previous jsonb,
 next jsonb,
 actor_id uuid REFERENCES auth.users(id),
 at timestamptz NOT NULL DEFAULT now()
);
-- Browser roles have no direct read/write access. Security-definer functions return only appropriate fields.
ALTER TABLE public.vacation_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vacation_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vacation_company ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vacation_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vacation_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vacation_settings,public.vacation_requests,public.vacation_company,public.vacation_blocks,public.vacation_audit FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.vacation_settings,public.vacation_requests,public.vacation_company,public.vacation_blocks,public.vacation_audit TO service_role;
CREATE FUNCTION public.vacation_worker_id() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public
AS $$ SELECT CASE WHEN count(*)=1 THEN min(id::text)::uuid END FROM public.workers WHERE user_id=auth.uid() AND active $$;
-- The single delegated manager is selected by a verified worker UUID in private settings.
-- Never use a display name, a browser flag or the global administrator role for this delegation.
CREATE FUNCTION public.vacation_is_manager() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public
AS $$ SELECT EXISTS(SELECT 1 FROM public.vacation_settings WHERE id AND manager_worker_id=public.vacation_worker_id()) $$;
CREATE FUNCTION public.vacation_can_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public
AS $$ SELECT public.vacation_worker_id() IS NOT NULL AND (public.vacation_is_manager() OR COALESCE(public.has_role(auth.uid(),'admin'),false)) $$;
CREATE FUNCTION public.vacation_today() RETURNS date LANGUAGE sql STABLE SET search_path=public
AS $$ SELECT (now() AT TIME ZONE 'Europe/Madrid')::date $$;

CREATE FUNCTION public.vacation_calendar(p_year int) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE w uuid:=public.vacation_worker_id(); cfg public.vacation_settings%ROWTYPE; t date:=public.vacation_today();
BEGIN
 IF w IS NULL OR p_year NOT BETWEEN 2020 AND 2100 THEN RAISE EXCEPTION 'VAC:No tienes acceso a este calendario.'; END IF;
 SELECT * INTO cfg FROM public.vacation_settings WHERE id;
 IF NOT COALESCE(cfg.enabled AND cfg.overlap_mode IS NOT NULL,false) THEN
 RETURN jsonb_build_object('year',p_year,'today',t,'active',false,'canManageVacations',false,'editable',false,'mine',NULL,'company','[]'::jsonb,'occupied','[]'::jsonb,'blocked','[]'::jsonb);
 END IF;
 RETURN jsonb_build_object('year',p_year,'today',t,'active',true,'canManageVacations',public.vacation_is_manager(),'editable',t BETWEEN make_date(p_year,1,1) AND make_date(p_year,3,1)-1,
 'mine',(SELECT jsonb_build_object('start',start_date,'end',end_date,'status',status,'version',version,'note',note) FROM public.vacation_requests WHERE worker_id=w AND year=p_year),
 'company',COALESCE((SELECT jsonb_agg(jsonb_build_object('start',start_date,'end',end_date)) FROM public.vacation_company WHERE worker_id=w AND year=p_year),'[]'::jsonb),
 'occupied',COALESCE((SELECT jsonb_agg(jsonb_build_object('start',s,'end',e)) FROM (
 SELECT start_date s,end_date e FROM public.vacation_requests WHERE worker_id<>w AND year=p_year AND status IN ('pending','approved')
 UNION SELECT start_date,end_date FROM public.vacation_company WHERE worker_id<>w AND year=p_year AND cfg.overlap_mode='all_vacations'
 ) dates),'[]'::jsonb),
 'blocked',COALESCE((SELECT jsonb_agg(jsonb_build_object('start',day,'end',day)) FROM public.vacation_blocks WHERE extract(year from day)=p_year),'[]'::jsonb));
END $$;

CREATE FUNCTION public.vacation_admin_calendar(p_year int) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE cfg public.vacation_settings%ROWTYPE;
BEGIN
 IF NOT public.vacation_can_admin() OR p_year NOT BETWEEN 2020 AND 2100 THEN RAISE EXCEPTION 'VAC:Acceso reservado a Administración.'; END IF;
 SELECT * INTO cfg FROM public.vacation_settings WHERE id;
 IF NOT COALESCE(cfg.enabled AND cfg.overlap_mode IS NOT NULL,false) THEN RETURN jsonb_build_object('year',p_year,'today',public.vacation_today(),'active',false,'workers','[]'::jsonb,'blocked','[]'::jsonb); END IF;
 RETURN jsonb_build_object('year',p_year,'today',public.vacation_today(),'active',true,'workers',COALESCE((SELECT jsonb_agg(jsonb_build_object(
 'id',w.id,'name',w.full_name,'establishment',w.establishment,'active',w.active,
 'request',(SELECT jsonb_build_object('start',start_date,'end',end_date,'status',status,'version',version,'note',note) FROM public.vacation_requests WHERE worker_id=w.id AND year=p_year),
 'company',COALESCE((SELECT jsonb_agg(jsonb_build_object('start',start_date,'end',end_date)) FROM public.vacation_company WHERE worker_id=w.id AND year=p_year),'[]'::jsonb)
 ) ORDER BY w.full_name) FROM public.workers w WHERE w.active OR EXISTS(SELECT 1 FROM public.vacation_requests WHERE worker_id=w.id AND year=p_year) OR EXISTS(SELECT 1 FROM public.vacation_company WHERE worker_id=w.id AND year=p_year)),'[]'::jsonb),
 'blocked',COALESCE((SELECT jsonb_agg(jsonb_build_object('start',day,'end',day) ORDER BY day) FROM public.vacation_blocks WHERE extract(year from day)=p_year),'[]'::jsonb));
END $$;

CREATE FUNCTION public.vacation_command(p_command jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE action text:=p_command->>'action'; y int:=(p_command->>'year')::int; self_id uuid:=public.vacation_worker_id(); w uuid; admin boolean:=public.vacation_can_admin(); cfg public.vacation_settings%ROWTYPE;
 t date:=public.vacation_today(); s date; e date; v int:=COALESCE((p_command->>'version')::int,0); msg text:=NULLIF(btrim(COALESCE(p_command->>'note','')),''); old public.vacation_requests%ROWTYPE; old_c public.vacation_company%ROWTYPE; prior jsonb; after_row jsonb;
BEGIN
 IF self_id IS NULL OR y IS NULL OR y NOT BETWEEN 2020 AND 2100 THEN RAISE EXCEPTION 'VAC:Acceso no disponible.'; END IF;
 IF action IS NULL OR action NOT IN ('submit','cancel','approve','reject','admin_change','assign_company','clear_company','block','unblock') OR length(msg)>300 THEN RAISE EXCEPTION 'VAC:Operación no válida.'; END IF;
 IF NOT admin AND action NOT IN ('submit','cancel') THEN RAISE EXCEPTION 'VAC:Operación reservada a Administración.'; END IF;
 -- Serialize *all* changes to this year's availability before checking conflicts, including approval and blocked dates.
 PERFORM pg_advisory_xact_lock(273601,y);
 SELECT * INTO cfg FROM public.vacation_settings WHERE id FOR SHARE;
 IF NOT COALESCE(cfg.enabled AND cfg.overlap_mode IS NOT NULL,false) THEN RAISE EXCEPTION 'VAC:El calendario nuevo todavía no está habilitado.'; END IF;
 IF action IN ('submit','cancel') THEN
   IF t NOT BETWEEN make_date(y,1,1) AND make_date(y,3,1)-1 THEN RAISE EXCEPTION 'VAC:El plazo termina el último día de febrero. Habla con Administración.'; END IF;
   w:=self_id; msg:=NULL;
 ELSE
   w:=NULLIF(p_command->>'worker_id','')::uuid;
 END IF;
 IF action NOT IN ('block','unblock') AND (w IS NULL OR NOT EXISTS(SELECT 1 FROM public.workers WHERE id=w AND (active OR action IN ('reject','clear_company')))) THEN RAISE EXCEPTION 'VAC:No hay trabajador activo para esa operación.'; END IF;
 IF action IN ('submit','cancel','approve','reject','admin_change') THEN
   SELECT * INTO old FROM public.vacation_requests WHERE worker_id=w AND year=y;
   IF COALESCE(old.version,0)<>v THEN RAISE EXCEPTION 'VAC:La solicitud cambió. Actualiza el calendario antes de continuar.'; END IF;
   prior:=CASE WHEN old.version IS NOT NULL THEN to_jsonb(old) END;
 END IF;
 IF action IN ('submit','admin_change','assign_company','block','unblock') THEN
   s:=(p_command->>'start')::date;
   e:=CASE WHEN action='assign_company' THEN s+15 WHEN action IN ('block','unblock') THEN (p_command->>'end')::date ELSE s+14 END;
   IF s IS NULL OR e IS NULL OR e<s OR extract(year from s)<>y OR extract(year from e)<>y THEN RAISE EXCEPTION 'VAC:Las fechas tienen que quedar en el mismo año.'; END IF;
   IF action='submit' AND s<t THEN RAISE EXCEPTION 'VAC:No puedes elegir una fecha que ya ha pasado.'; END IF;
 END IF;
 IF action IN ('submit','admin_change') THEN
   IF EXISTS(SELECT 1 FROM public.vacation_blocks WHERE day BETWEEN s AND e) THEN RAISE EXCEPTION 'VAC:Hay días bloqueados por la empresa.'; END IF;
   IF EXISTS(SELECT 1 FROM public.vacation_requests WHERE worker_id<>w AND year=y AND status IN ('pending','approved') AND start_date<=e AND end_date>=s) THEN RAISE EXCEPTION 'VAC:Las fechas están ocupadas por otro trabajador.'; END IF;
   IF EXISTS(SELECT 1 FROM public.vacation_company WHERE year=y AND (worker_id=w OR cfg.overlap_mode='all_vacations') AND start_date<=e AND end_date>=s) THEN RAISE EXCEPTION 'VAC:Coincide con días asignados por la empresa.'; END IF;
   INSERT INTO public.vacation_requests(worker_id,year,start_date,status,version,note,updated_by)
   VALUES(w,y,s,CASE WHEN action='submit' THEN 'pending' ELSE 'approved' END,1,msg,auth.uid())
   ON CONFLICT(worker_id,year) DO UPDATE SET start_date=EXCLUDED.start_date,status=EXCLUDED.status,version=vacation_requests.version+1,note=EXCLUDED.note,updated_at=now(),updated_by=auth.uid();
 ELSIF action='approve' THEN
   IF old.status IS DISTINCT FROM 'pending' THEN RAISE EXCEPTION 'VAC:Solo se aprueban solicitudes pendientes.'; END IF;
   UPDATE public.vacation_requests SET status='approved',version=version+1,updated_at=now(),updated_by=auth.uid() WHERE worker_id=w AND year=y;
 ELSIF action IN ('cancel','reject') THEN
   IF old.status IS NULL OR old.status NOT IN ('pending','approved') THEN RAISE EXCEPTION 'VAC:No hay reserva vigente.'; END IF;
   UPDATE public.vacation_requests SET status=CASE WHEN action='cancel' THEN 'cancelled' ELSE 'rejected' END,version=version+1,note=CASE WHEN action='reject' THEN msg ELSE NULL END,updated_at=now(),updated_by=auth.uid() WHERE worker_id=w AND year=y;
 ELSIF action='assign_company' THEN
   SELECT * INTO old_c FROM public.vacation_company WHERE worker_id=w AND year=y;
   prior:=CASE WHEN old_c.worker_id IS NOT NULL THEN to_jsonb(old_c) END;
   IF EXISTS(SELECT 1 FROM public.vacation_requests WHERE year=y AND status IN ('pending','approved') AND (worker_id=w OR cfg.overlap_mode='all_vacations') AND start_date<=e AND end_date>=s) THEN RAISE EXCEPTION 'VAC:Coincide con vacaciones elegidas. Primero resuelve la reserva.'; END IF;
   IF cfg.overlap_mode='all_vacations' AND EXISTS(SELECT 1 FROM public.vacation_company WHERE year=y AND worker_id<>w AND start_date<=e AND end_date>=s) THEN RAISE EXCEPTION 'VAC:Coincide con días de empresa de otro trabajador.'; END IF;
   INSERT INTO public.vacation_company(worker_id,year,start_date) VALUES(w,y,s) ON CONFLICT(worker_id,year) DO UPDATE SET start_date=EXCLUDED.start_date;
 ELSIF action='clear_company' THEN
   SELECT * INTO old_c FROM public.vacation_company WHERE worker_id=w AND year=y;
   prior:=CASE WHEN old_c.worker_id IS NOT NULL THEN to_jsonb(old_c) END;
   DELETE FROM public.vacation_company WHERE worker_id=w AND year=y;
 ELSIF action='block' THEN
   IF EXISTS(SELECT 1 FROM public.vacation_requests WHERE year=y AND status IN ('pending','approved') AND start_date<=e AND end_date>=s) THEN RAISE EXCEPTION 'VAC:Ese rango contiene solicitudes o reservas vigentes.'; END IF;
   prior:=COALESCE((SELECT jsonb_agg(day) FROM public.vacation_blocks WHERE day BETWEEN s AND e),'[]'::jsonb);
   INSERT INTO public.vacation_blocks(day) SELECT s+i FROM generate_series(0,e-s) g(i) ON CONFLICT DO NOTHING;
 ELSIF action='unblock' THEN
   prior:=COALESCE((SELECT jsonb_agg(day) FROM public.vacation_blocks WHERE day BETWEEN s AND e),'[]'::jsonb);
   DELETE FROM public.vacation_blocks WHERE day BETWEEN s AND e;
 END IF;
 IF action IN ('submit','cancel','approve','reject','admin_change') THEN SELECT to_jsonb(r) INTO after_row FROM public.vacation_requests r WHERE worker_id=w AND year=y;
 ELSIF action IN ('assign_company','clear_company') THEN SELECT to_jsonb(r) INTO after_row FROM public.vacation_company r WHERE worker_id=w AND year=y;
 ELSE after_row:=COALESCE((SELECT jsonb_agg(day) FROM public.vacation_blocks WHERE day BETWEEN s AND e),'[]'::jsonb); END IF;
 INSERT INTO public.vacation_audit(year,worker_id,action,previous,next,actor_id) VALUES(y,w,action,prior,after_row,auth.uid());
 RETURN jsonb_build_object('ok',true);
END $$;
REVOKE ALL ON FUNCTION public.vacation_worker_id(), public.vacation_is_manager(), public.vacation_can_admin(), public.vacation_today(),public.vacation_calendar(int),public.vacation_admin_calendar(int),public.vacation_command(jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.vacation_calendar(int),public.vacation_admin_calendar(int),public.vacation_command(jsonb) TO authenticated;
COMMIT;
