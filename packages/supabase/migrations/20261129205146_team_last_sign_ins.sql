-- Team: when each member last signed in, for every way of signing in
-- (new-merchant test C9, 29 Nov).
--
-- /team and Settings › Team showed the owner's last login as «أبداً» (never).
-- They read user_profiles.last_login_at, which only the browser writes, when
-- it sees a SIGNED_IN event; a magic link, a passkey or a QR sign-in finishes
-- on the server and the browser starts from INITIAL_SESSION, so nothing was
-- written. Auth stamps auth.users.last_sign_in_at on every new session,
-- whatever the method. This reads both and returns the later one, without
-- changing any stored row.
--
-- The store's admins only (the two screens are admin-only, as is
-- team_leaderboard), for the store's active members; a store the caller does
-- not administer is refused. It returns ids and times, nothing else of
-- auth.users.
-- Rollback: DROP FUNCTION public.team_last_sign_ins(uuid);

CREATE OR REPLACE FUNCTION public.team_last_sign_ins(p_tenant_id uuid)
RETURNS TABLE (user_id uuid, last_sign_in_at timestamptz)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
    END IF;
    IF p_tenant_id IS NULL OR NOT coalesce(public.is_tenant_admin(p_tenant_id), false) THEN
        RAISE EXCEPTION 'admins only' USING ERRCODE = '42501';
    END IF;

    RETURN QUERY
    -- greatest() skips a NULL, so either time alone is enough.
    SELECT tm.user_id, greatest(up.last_login_at, au.last_sign_in_at)
      FROM public.tenant_members tm
      LEFT JOIN public.user_profiles up ON up.id = tm.user_id
      LEFT JOIN auth.users au ON au.id = tm.user_id
     WHERE tm.tenant_id = p_tenant_id
       AND tm.status = 'active';
END;
$function$;

COMMENT ON FUNCTION public.team_last_sign_ins(uuid) IS
    'When each active member of the store last signed in: the later of user_profiles.last_login_at and auth.users.last_sign_in_at (every sign-in method). Store admins only.';

REVOKE ALL ON FUNCTION public.team_last_sign_ins(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.team_last_sign_ins(uuid) TO authenticated;
