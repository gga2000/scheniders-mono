-- Database rules audit, 24 Dec 2026. Nothing here lets a shop see less of its own data.

-- Give up rather than queue shops' writes behind the two trigger locks below.
SET LOCAL lock_timeout = '3s';

-- 1. A person removed from a shop (or switched off) keeps their chat_members
--    rows. These three functions looked only at those rows, so the creator of a
--    team chat could still delete it after leaving the shop. chat_is_member also
--    asks for a live place in the shop, like every other chat function.
CREATE OR REPLACE FUNCTION public.chat_mark_read(p_conversation_id uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
    UPDATE public.chat_members SET last_read_at = now()
    WHERE conversation_id = p_conversation_id AND user_id = auth.uid()
      AND public.chat_is_member(p_conversation_id);
$function$;

CREATE OR REPLACE FUNCTION public.chat_leave_conversation(p_conversation_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE v_kind text; v_role text; v_owner_count int;
BEGIN
    SELECT kind INTO v_kind FROM public.chat_conversations WHERE id = p_conversation_id;
    IF v_kind IS NULL THEN RAISE EXCEPTION 'conversation not found' USING ERRCODE = '42501'; END IF;
    IF v_kind = 'dm' THEN RAISE EXCEPTION 'cannot leave a direct message' USING ERRCODE = '42501'; END IF;
    SELECT role INTO v_role FROM public.chat_members WHERE conversation_id = p_conversation_id AND user_id = auth.uid();
    IF v_role IS NULL THEN RETURN; END IF;   -- not a member: no-op
    IF NOT public.chat_is_member(p_conversation_id) THEN
        RAISE EXCEPTION 'not a member of this conversation' USING ERRCODE = '42501';
    END IF;
    IF v_role = 'owner' THEN
        SELECT count(*) INTO v_owner_count FROM public.chat_members WHERE conversation_id = p_conversation_id AND role = 'owner';
        IF v_owner_count <= 1 THEN
            RAISE EXCEPTION 'last owner cannot leave; delete the conversation or assign another owner' USING ERRCODE = '42501';
        END IF;
    END IF;
    DELETE FROM public.chat_members WHERE conversation_id = p_conversation_id AND user_id = auth.uid();
END; $function$;

CREATE OR REPLACE FUNCTION public.chat_delete_conversation(p_conversation_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE v_kind text;
BEGIN
    SELECT kind INTO v_kind FROM public.chat_conversations WHERE id = p_conversation_id;
    IF v_kind IS NULL THEN RAISE EXCEPTION 'conversation not found' USING ERRCODE = '42501'; END IF;
    IF v_kind IN ('dm', 'order') THEN RAISE EXCEPTION 'cannot delete this conversation' USING ERRCODE = '42501'; END IF;
    IF NOT public.chat_is_member(p_conversation_id) THEN
        RAISE EXCEPTION 'not a member of this conversation' USING ERRCODE = '42501';
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM public.chat_members WHERE conversation_id = p_conversation_id AND user_id = auth.uid() AND role = 'owner'
    ) THEN
        RAISE EXCEPTION 'only an owner can delete' USING ERRCODE = '42501';
    END IF;
    DELETE FROM public.chat_conversations WHERE id = p_conversation_id;  -- cascades members + messages
END; $function$;

-- 2. Removing a person keeps their tenant_members row as 'suspended'. An admin
--    of that former shop could still switch the person's whole login off.
CREATE OR REPLACE FUNCTION public.set_team_member_active(p_user_id uuid, p_is_active boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_uid uuid := auth.uid();
    v_tenant uuid;
    v_limit integer;
    v_used integer;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
    END IF;
    IF p_user_id IS NULL OR p_is_active IS NULL THEN
        RAISE EXCEPTION 'user id and status are required' USING ERRCODE = '22023';
    END IF;
    IF p_user_id = v_uid THEN
        RAISE EXCEPTION 'you cannot change your own active status' USING ERRCODE = '42501';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.tenant_members tm
         WHERE tm.user_id = p_user_id
           AND public.is_tenant_admin(tm.tenant_id)
           AND tm.status = 'active'
    ) THEN
        RAISE EXCEPTION 'forbidden: not an admin of this user''s tenant' USING ERRCODE = '42501';
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.tenant_members tm
         WHERE tm.user_id = p_user_id
           AND NOT public.is_tenant_admin(tm.tenant_id)
    ) THEN
        RAISE EXCEPTION 'forbidden: this user also belongs to a tenant you do not administer'
            USING ERRCODE = '42501';
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.user_profiles up
         WHERE up.id = p_user_id AND up.role = 'super_admin'
    ) THEN
        RAISE EXCEPTION 'forbidden: platform administrators cannot be deactivated here'
            USING ERRCODE = '42501';
    END IF;

    -- A paused person holds no seat (team_seats_used): bringing one back
    -- needs a free seat on every team they are on.
    IF p_is_active AND EXISTS (
        SELECT 1 FROM public.user_profiles up
         WHERE up.id = p_user_id AND NOT coalesce(up.is_active, true)
    ) THEN
        FOR v_tenant IN
            SELECT tm.tenant_id FROM public.tenant_members tm
             WHERE tm.user_id = p_user_id AND tm.status = 'active'
             ORDER BY tm.tenant_id
        LOOP
            v_limit := public.team_seat_limit(v_tenant);
            CONTINUE WHEN v_limit IS NULL;
            PERFORM pg_advisory_xact_lock(hashtext('team_seats:' || v_tenant::text));
            v_used := public.team_seats_used(v_tenant, p_user_id);
            IF v_used >= v_limit THEN
                RAISE EXCEPTION 'team is full: % of % seats used', v_used, v_limit
                    USING ERRCODE = 'PT402', HINT = 'TEAM_LIMIT';
            END IF;
        END LOOP;
    END IF;

    UPDATE public.user_profiles
       SET is_active = p_is_active,
           updated_at = now()
     WHERE id = p_user_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'user profile not found' USING ERRCODE = 'P0002';
    END IF;
END;
$function$;

-- 3. Two links a shop can write that did not check the other side's shop.
CREATE OR REPLACE TRIGGER same_tenant_bookings_staff_id_fkey
  BEFORE INSERT OR UPDATE OF staff_id, tenant_id ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.enforce_parent_same_tenant('staff_id', 'booking_staff', 'id', 'uuid');

CREATE OR REPLACE TRIGGER same_tenant_products_box_category_id_fkey
  BEFORE INSERT OR UPDATE OF box_category_id, tenant_id ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.enforce_parent_same_tenant('box_category_id', 'categories', 'id', 'uuid');

-- 4. Default privileges hand every new public table to anon and authenticated,
--    so row level security is the only lock. Turn it on for every new table, so
--    a migration that forgets it leaves the table closed instead of open to all.
CREATE OR REPLACE FUNCTION public.enable_rls_on_new_tables()
 RETURNS event_trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT DISTINCT c.oid
    FROM pg_event_trigger_ddl_commands() e
    JOIN pg_class c ON c.oid = e.objid
    WHERE e.classid = 'pg_class'::regclass
      AND c.relkind IN ('r', 'p')
      AND c.relnamespace = 'public'::regnamespace
      AND NOT c.relrowsecurity
  LOOP
    EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', r.oid::regclass);
  END LOOP;
END;
$function$;

REVOKE ALL ON FUNCTION public.enable_rls_on_new_tables() FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_event_trigger WHERE evtname = 'enable_rls_on_new_tables') THEN
    CREATE EVENT TRIGGER enable_rls_on_new_tables
      ON ddl_command_end
      WHEN TAG IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      EXECUTE FUNCTION public.enable_rls_on_new_tables();
  END IF;
END $$;
