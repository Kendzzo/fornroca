BEGIN;
ALTER TABLE public.order_roles ADD COLUMN IF NOT EXISTS auth_source text NOT NULL DEFAULT 'legacy' CHECK(auth_source IN ('legacy','comandas'));
-- Separate linkage from the legacy PIN path. The current store role must remain assigned.
CREATE OR REPLACE FUNCTION public.order_shared_store_matches(p_user uuid,p_shop uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,auth AS $$
 SELECT EXISTS(SELECT 1 FROM public.order_shops s JOIN public.comandas_access a ON a.user_id=p_user JOIN auth.users u ON u.id=p_user
 WHERE s.id=p_shop AND s.active AND a.role='store' AND
 ((s.slug='montilivi' AND a.store='Montilivi' AND lower(u.email)='montilivi@comandas.fornroca.com') OR
 (s.slug='cangibert' AND a.store='Cangibert' AND lower(u.email)='cangibert@comandas.fornroca.com') OR
 (s.slug='pl-barco' AND a.store='Pl.Barco' AND lower(u.email)='plbarco@comandas.fornroca.com') OR
 (s.slug='font' AND a.store='Font Pólvora' AND lower(u.email)='fontpolvora@comandas.fornroca.com')) AND (u.raw_app_meta_data->>'comandas_managed')='true')
$$;
REVOKE ALL ON FUNCTION public.order_shared_store_matches(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.order_shared_store_matches(uuid,uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.order_register_comandas_device(p_user uuid,p_shop uuid,p_session uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s public.order_shops%ROWTYPE; r public.order_roles%ROWTYPE;
BEGIN
 SELECT * INTO s FROM public.order_shops WHERE id=p_shop FOR UPDATE;
 IF NOT FOUND OR NOT public.order_shared_store_matches(p_user,p_shop) THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
 INSERT INTO public.order_roles(user_id,role,shop_id,auth_source) VALUES(p_user,'shop',p_shop,'comandas') ON CONFLICT(user_id) DO NOTHING;
 SELECT * INTO r FROM public.order_roles WHERE user_id=p_user;
 IF r.role<>'shop' OR r.shop_id<>p_shop OR r.auth_source<>'comandas' THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
 INSERT INTO public.order_devices(session_id,user_id,shop_id,pin_version) VALUES(p_session,p_user,p_shop,s.pin_version) ON CONFLICT(session_id) DO NOTHING;
 IF NOT EXISTS(SELECT 1 FROM public.order_devices WHERE session_id=p_session AND user_id=p_user AND shop_id=p_shop AND pin_version=s.pin_version AND revoked_at IS NULL AND expires_at>now()) THEN RAISE EXCEPTION 'SESSION_REVOKED'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.order_register_comandas_device(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.order_register_comandas_device(uuid,uuid,uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.order_current_shop() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT r.shop_id FROM public.order_roles r JOIN public.order_shops s ON s.id=r.shop_id JOIN public.order_devices d ON d.shop_id=s.id AND d.user_id=r.user_id
 WHERE r.user_id=(select auth.uid()) AND r.role='shop' AND s.active AND d.session_id=nullif(auth.jwt()->>'session_id','')::uuid AND d.pin_version=s.pin_version AND d.revoked_at IS NULL AND d.expires_at>now()
 AND (r.auth_source='legacy' OR public.order_shared_store_matches(r.user_id,r.shop_id)) LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.order_current_shop() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.order_current_shop() TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.order_shared_login_ready() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT count(*)=4 FROM public.order_shops s WHERE s.slug IN ('montilivi','cangibert','pl-barco','font') AND s.active AND EXISTS(SELECT 1 FROM public.comandas_access a WHERE public.order_shared_store_matches(a.user_id,s.id))
$$;
REVOKE ALL ON FUNCTION public.order_shared_login_ready() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.order_shared_login_ready() TO service_role;
COMMIT;
