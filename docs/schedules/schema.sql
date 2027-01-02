-- Schedules only. No time punches, no employment or payroll changes.
BEGIN;
CREATE TABLE public.work_schedule_versions (
 worker_id uuid NOT NULL REFERENCES public.workers(id),
 revision int NOT NULL CHECK(revision>0),
 effective_from date NOT NULL,
 contract_minutes int CHECK(contract_minutes BETWEEN 1 AND 10080),
 contract_basis text CHECK(length(contract_basis)<=240),
 home_store text CHECK(home_store IN ('montilivi','font_polvora','cangibert','placa_barco','obrador')),
 shifts jsonb NOT NULL DEFAULT '[]'::jsonb CHECK(jsonb_typeof(shifts)='array'),
 planned_minutes int NOT NULL CHECK(planned_minutes BETWEEN 0 AND 10080),
 state text NOT NULL CHECK(state IN ('draft','confirmed')),
 created_at timestamptz NOT NULL DEFAULT now(),
 created_by uuid NOT NULL REFERENCES auth.users(id),
 PRIMARY KEY(worker_id,revision),
 CHECK(state='draft' OR (contract_minutes IS NOT NULL AND planned_minutes=contract_minutes AND planned_minutes>0))
);
ALTER TABLE public.work_schedule_versions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.work_schedule_versions FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON public.work_schedule_versions TO service_role;
CREATE FUNCTION public.work_schedule_can_manage() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT auth.uid() IS NOT NULL AND EXISTS(SELECT 1 FROM public.workers w WHERE w.user_id=auth.uid() AND w.active AND w.is_master) AND COALESCE(public.has_role(auth.uid(),'admin'),false)
$$;
CREATE FUNCTION public.work_schedule_total(p_shifts jsonb) RETURNS int LANGUAGE plpgsql IMMUTABLE SET search_path=public,pg_temp AS $$
DECLARE s jsonb; d int; a int; b int; pause int; dur int; total int:=0; nextday boolean; intervals int4range[]:=ARRAY[]::int4range[]; current_range int4range; other int4range;
BEGIN
 IF p_shifts IS NULL OR jsonb_typeof(p_shifts)<>'array' OR jsonb_array_length(p_shifts)>42 THEN RAISE EXCEPTION 'HOR:Lista de turnos inválida.'; END IF;
 FOR s IN SELECT value FROM jsonb_array_elements(p_shifts) LOOP
  IF jsonb_typeof(s)<>'object' OR jsonb_typeof(s->'day') IS DISTINCT FROM 'number' OR jsonb_typeof(s->'start') IS DISTINCT FROM 'number' OR jsonb_typeof(s->'end') IS DISTINCT FROM 'number' OR jsonb_typeof(s->'break') IS DISTINCT FROM 'number' OR jsonb_typeof(s->'next_day') IS DISTINCT FROM 'boolean' OR (s->>'store' IS NOT NULL AND s->>'store' NOT IN ('montilivi','font_polvora','cangibert','placa_barco','obrador')) THEN RAISE EXCEPTION 'HOR:Completa día, tienda y horas de cada turno.'; END IF;
  IF (s->>'day') !~ '^[0-9]+$' OR (s->>'start') !~ '^[0-9]+$' OR (s->>'end') !~ '^[0-9]+$' OR (s->>'break') !~ '^[0-9]+$' THEN RAISE EXCEPTION 'HOR:Las horas deben expresarse en minutos enteros.'; END IF;
  d:=(s->>'day')::int; a:=(s->>'start')::int; b:=(s->>'end')::int; pause:=(s->>'break')::int; nextday:=(s->>'next_day')::boolean;
  dur:=b-a+CASE WHEN nextday THEN 1440 ELSE 0 END;
  IF d NOT BETWEEN 1 AND 7 OR a NOT BETWEEN 0 AND 1439 OR b NOT BETWEEN 0 AND 1439 OR dur<=0 OR dur>=1440 OR pause<0 OR pause>=dur OR (nextday AND b>=a) OR (NOT nextday AND b<=a) THEN RAISE EXCEPTION 'HOR:Revisa inicio, fin y pausa del turno.'; END IF;
  current_range:=int4range((d-1)*1440+a,(d-1)*1440+a+dur,'[)');
  FOREACH other IN ARRAY intervals LOOP
   IF current_range && other OR current_range && int4range(lower(other)+10080,upper(other)+10080,'[)') OR current_range && int4range(lower(other)-10080,upper(other)-10080,'[)') THEN RAISE EXCEPTION 'HOR:Hay turnos que se solapan para esta persona.'; END IF;
  END LOOP;
  intervals:=array_append(intervals,current_range); total:=total+dur-pause;
 END LOOP;
 IF total>10080 THEN RAISE EXCEPTION 'HOR:Total semanal inválido.'; END IF;
 RETURN total;
END $$;
CREATE FUNCTION public.work_schedule_admin_list() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF NOT public.work_schedule_can_manage() THEN RAISE EXCEPTION 'HOR:Acceso reservado a Administración.'; END IF;
 RETURN COALESCE((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.worker_id) FROM (SELECT DISTINCT ON (v.worker_id) v.worker_id,v.revision,v.effective_from,v.contract_minutes,v.contract_basis,v.home_store,v.shifts,v.planned_minutes,v.state,v.created_at FROM public.work_schedule_versions v JOIN public.workers w ON w.id=v.worker_id WHERE w.active AND NOT w.is_master ORDER BY v.worker_id,v.revision DESC) x),'[]'::jsonb);
END $$;
CREATE FUNCTION public.work_schedule_save(p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE w uuid:=NULLIF(p->>'worker_id','')::uuid; prev int:=COALESCE((p->>'expected_revision')::int,0); latest int; start_date date:=(p->>'effective_from')::date; cm int:=NULLIF(p->>'contract_minutes','')::int; basis text:=NULLIF(btrim(COALESCE(p->>'contract_basis','')),''); store text:=NULLIF(p->>'home_store',''); sh jsonb:=p->'shifts'; total int; st text:=p->>'state'; saved public.work_schedule_versions%ROWTYPE;
BEGIN
 IF NOT public.work_schedule_can_manage() THEN RAISE EXCEPTION 'HOR:Acceso reservado a Administración.'; END IF;
 IF w IS NULL OR NOT EXISTS(SELECT 1 FROM public.workers WHERE id=w AND active AND NOT is_master) THEN RAISE EXCEPTION 'HOR:Trabajador no disponible.'; END IF;
 IF st IS NULL OR st NOT IN ('draft','confirmed') OR start_date IS NULL OR start_date NOT BETWEEN date '2020-01-01' AND date '2100-12-31' OR (cm IS NOT NULL AND (cm<1 OR cm>10080 OR basis IS NULL)) OR length(basis)>240 OR (store IS NOT NULL AND store NOT IN ('montilivi','font_polvora','cangibert','placa_barco','obrador')) THEN RAISE EXCEPTION 'HOR:Revisa los datos del horario.'; END IF;
 total:=public.work_schedule_total(sh);
 IF st='confirmed' AND (start_date<(now() AT TIME ZONE 'Europe/Madrid')::date OR cm IS NULL OR total<>cm OR total=0 OR EXISTS(SELECT 1 FROM jsonb_array_elements(sh) x WHERE x->>'store' IS NULL)) THEN RAISE EXCEPTION 'HOR:Para confirmar, la fecha no puede ser pasada y las horas planificadas deben coincidir con las contratadas y cada turno debe tener tienda.'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(w::text,713890));
 SELECT COALESCE(max(revision),0) INTO latest FROM public.work_schedule_versions WHERE worker_id=w;
 IF latest<>prev THEN RAISE EXCEPTION 'HOR:El horario ha cambiado. Actualiza antes de guardar.'; END IF;
 INSERT INTO public.work_schedule_versions(worker_id,revision,effective_from,contract_minutes,contract_basis,home_store,shifts,planned_minutes,state,created_by) VALUES(w,latest+1,start_date,cm,basis,store,sh,total,st,auth.uid()) RETURNING * INTO saved;
 RETURN jsonb_build_object('worker_id',saved.worker_id,'revision',saved.revision,'effective_from',saved.effective_from,'state',saved.state,'planned_minutes',saved.planned_minutes);
END $$;
REVOKE ALL ON FUNCTION public.work_schedule_can_manage(),public.work_schedule_total(jsonb),public.work_schedule_admin_list(),public.work_schedule_save(jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.work_schedule_admin_list(),public.work_schedule_save(jsonb) TO authenticated;
COMMIT;
