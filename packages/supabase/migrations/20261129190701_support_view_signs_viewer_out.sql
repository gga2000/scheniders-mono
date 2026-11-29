-- Security week 29 Nov 2026, F-02: a support look belongs to the sign-in its
-- link opened, and signs the viewer out of every older one.
--
-- Each staff member has one viewer sign-in on the merchant app, reused for
-- every look, and a look was tied to the viewer (viewer_user_id = auth.uid()),
-- not to the sign-in its link opened. A viewer session still held from an
-- earlier look (another browser, another device) read every new look that
-- staff member started, for 30 minutes each, and neither start nor end
-- signed it out.
--
-- support_view_start now ends every session of the viewer before the new
-- look: their refresh tokens go with them (ON DELETE CASCADE), so an older
-- session cannot refresh into the new look. The route makes the look's
-- one-time link before this runs, and the link opens its own session after
-- it, so the look still signs in. support_view_end signs the staff member's
-- viewer out too, so the look's own window ends with the look. Both delete
-- only the sessions of an account flagged support_viewer in its app_metadata
-- (set by the console with the service role), tied to this staff member by
-- support_viewer_users, in the same transaction as the look: a refused start
-- signs nobody out.
--
-- support_view_tenant (what get_user_tenant_ids gives a viewer) now also
-- needs the token's own sign-in to still exist: an access token issued to a
-- session that was ended stays valid until it expires (the auth server's
-- signature is checked locally, auth.sessions is never asked), so without
-- this it went on reading the look. The sign-in lookup is tied to the look
-- row (a.user_id = s.viewer_user_id), so it runs only for a caller with a
-- live look: a merchant, a token with no session_id (the service role) and
-- everyone without a look get what they got before.
--
-- Built on the live bodies (pg_get_functiondef, 29 Nov 2026). Same signatures
-- and answers; REVOKE and GRANT re-stated as live.

CREATE OR REPLACE FUNCTION public.support_view_start(
    p_admin_id uuid,
    p_viewer_user_id uuid,
    p_tenant_id uuid,
    p_actor_email text DEFAULT NULL::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_now timestamptz := clock_timestamp();
    v_session public.support_view_sessions;
BEGIN
    IF cardinality(public.support_view_unguarded_tables()) > 0 THEN
        RAISE EXCEPTION 'support_view_unguarded' USING errcode = 'P0001';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.support_viewer_users v
                   WHERE v.user_id = p_viewer_user_id AND v.admin_id = p_admin_id) THEN
        RAISE EXCEPTION 'support_view_not_your_viewer' USING errcode = 'P0001';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.tenants t WHERE t.id = p_tenant_id) THEN
        RAISE EXCEPTION 'support_shop_not_found' USING errcode = 'P0001';
    END IF;

    -- A look that already ran out ends at its own end, as support_view_end
    -- closes it; only a look still running ends now.
    UPDATE public.support_view_sessions s SET ended_at = LEAST(s.expires_at, v_now)
    WHERE s.admin_id = p_admin_id AND s.ended_at IS NULL;

    -- Every sign-in the viewer holds now is from before this look: none of
    -- them may read it. The look's own link signs in after this. Only an
    -- account the console made as a viewer is ever signed out here.
    DELETE FROM auth.sessions a
    USING auth.users u
    WHERE a.user_id = p_viewer_user_id
      AND u.id = a.user_id
      AND u.raw_app_meta_data ->> 'support_viewer' = 'true';

    INSERT INTO public.support_view_sessions (admin_id, viewer_user_id, tenant_id, started_at, expires_at)
    VALUES (p_admin_id, p_viewer_user_id, p_tenant_id, v_now, v_now + interval '30 minutes')
    RETURNING * INTO v_session;

    UPDATE public.user_profiles p SET current_tenant_id = p_tenant_id, updated_at = v_now
    WHERE p.id = p_viewer_user_id;

    INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, tenant_id, action, details)
    VALUES (p_admin_id, p_actor_email, p_tenant_id, 'support_view',
            jsonb_build_object('session_id', v_session.id));

    RETURN jsonb_build_object('session_id', v_session.id, 'expires_at', v_session.expires_at);
END;
$function$;

REVOKE ALL ON FUNCTION public.support_view_start(uuid, uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.support_view_start(uuid, uuid, uuid, text) TO service_role;

CREATE OR REPLACE FUNCTION public.support_view_end(p_admin_id uuid, p_actor_email text DEFAULT NULL::text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_now timestamptz := clock_timestamp();
    v_ended integer;
BEGIN
    -- Run out on their own: closed at their end, by nobody.
    UPDATE public.support_view_sessions s SET ended_at = s.expires_at
    WHERE s.admin_id = p_admin_id AND s.ended_at IS NULL AND s.expires_at <= v_now;

    WITH ended AS (
        UPDATE public.support_view_sessions s SET ended_at = v_now
        WHERE s.admin_id = p_admin_id AND s.ended_at IS NULL AND s.expires_at > v_now
        RETURNING 1
    )
    SELECT count(*)::integer INTO v_ended FROM ended;

    -- The look's window signs out with the look, whether it was still running
    -- or had run out: no look is open for this viewer after this.
    DELETE FROM auth.sessions a
    USING public.support_viewer_users v, auth.users u
    WHERE v.admin_id = p_admin_id
      AND a.user_id = v.user_id
      AND u.id = v.user_id
      AND u.raw_app_meta_data ->> 'support_viewer' = 'true';

    IF v_ended > 0 THEN
        INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, action, details)
        VALUES (p_admin_id, p_actor_email, 'support_view_end', jsonb_build_object('ended', v_ended));
    END IF;

    RETURN v_ended;
END;
$function$;

REVOKE ALL ON FUNCTION public.support_view_end(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.support_view_end(uuid, text) TO service_role;

CREATE OR REPLACE FUNCTION public.support_view_tenant()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
    SELECT s.tenant_id
    FROM public.support_view_sessions s
    WHERE s.viewer_user_id = auth.uid()
      AND s.ended_at IS NULL
      AND now() < s.expires_at
      -- The token's own sign-in, still there: one that start or end ended
      -- reads no look, even while its token has not expired. Tied to the
      -- look row, so it is looked up only when there is one.
      AND EXISTS (
          SELECT 1
          FROM auth.sessions a
          WHERE a.id = nullif(auth.jwt() ->> 'session_id', '')::uuid
            AND a.user_id = s.viewer_user_id
      )
    ORDER BY s.started_at DESC
    LIMIT 1;
$function$;

REVOKE ALL ON FUNCTION public.support_view_tenant() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.support_view_tenant() TO authenticated, service_role;
