-- =====================================================================
-- Team notifications: nobody "joins" the shop they just made, and the
-- line names the right people
-- =====================================================================
-- Fermi C15. A new shop's bell said «انضم lm إلى الفريق» on its first day.
-- Sign-up writes the owner's membership, and log_team_notification
-- (20260912100000) posted that insert as a teammate joining, under the
-- owner's display name at that moment: sign-up stores the shop's name there
-- until the owner sets their own, so the line named the shop, frozen into
-- the row. Live on 29 Nov 2026: 5 of the 8 "joined" rows are a shop's own
-- founder, all 5 under the shop's name.
--
-- From here:
--   * a shop's first member is the one who made it (sign-up, a demo store):
--     their membership posts nothing. Every member after them still does;
--   * the actor is the signed-in person, else the admin who added the member:
--     create-user writes with the service role, where auth.uid() is empty,
--     so the row said "Automation" although an admin added them
--     (tenant_members.invited_by names that admin);
--   * a member with no name gets no English placeholder ('A teammate') in
--     the row: entity_label stays empty, and the feed and the phone push say
--     it in the reader's language.
-- The sentences themselves are built by the readers in Iraqi Arabic or
-- English (components/layout/notification-feed-list.tsx and
-- supabase/functions/send-order-push), so the trigger keeps writing
-- structured columns only.
--
-- Rows already posted are left as they are.
-- =====================================================================

CREATE OR REPLACE FUNCTION public.log_team_notification()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
    v_member TEXT;
    v_actor  TEXT;
    v_uid    UUID;
BEGIN
    IF NEW.tenant_id IS NULL THEN RETURN NEW; END IF;

    IF TG_OP = 'INSERT' THEN
        IF NEW.status IS DISTINCT FROM 'active' THEN RETURN NEW; END IF;
        -- The shop's first member made the shop: nobody joined a team.
        IF NOT EXISTS (
            SELECT 1 FROM public.tenant_members m
            WHERE m.tenant_id = NEW.tenant_id AND m.user_id <> NEW.user_id
        ) THEN
            RETURN NEW;
        END IF;
    ELSIF OLD.role IS NOT DISTINCT FROM NEW.role THEN
        RETURN NEW;
    END IF;

    SELECT NULLIF(btrim(display_name), '') INTO v_member
    FROM public.user_profiles WHERE id = NEW.user_id;

    v_uid := auth.uid();
    IF v_uid IS NOT NULL THEN
        SELECT NULLIF(btrim(display_name), '') INTO v_actor
        FROM public.user_profiles WHERE id = v_uid;
    END IF;
    IF v_actor IS NULL AND TG_OP = 'INSERT' AND NEW.invited_by IS NOT NULL THEN
        SELECT NULLIF(btrim(display_name), '') INTO v_actor
        FROM public.user_profiles WHERE id = NEW.invited_by;
    END IF;
    -- The feed and the push show this one in the reader's language.
    v_actor := COALESCE(v_actor, 'Automation');

    IF TG_OP = 'INSERT' THEN
        INSERT INTO public.notifications (
            tenant_id, type, category, audience, actor_name,
            entity_type, entity_id, entity_label, payload, group_key
        ) VALUES (
            NEW.tenant_id, 'team.member_joined', 'team', 'tenant', v_actor,
            'user', NEW.user_id, v_member,
            jsonb_build_object('role', NEW.role),
            'member:' || NEW.user_id::text
        );
    ELSE
        INSERT INTO public.notifications (
            tenant_id, type, category, audience, actor_name,
            entity_type, entity_id, entity_label, payload, priority, group_key
        ) VALUES (
            NEW.tenant_id, 'team.role_changed', 'team', 'tenant', v_actor,
            'user', NEW.user_id, v_member,
            jsonb_build_object('old_role', OLD.role, 'new_role', NEW.role),
            'high', 'member:' || NEW.user_id::text
        );
    END IF;

    RETURN NEW;
END;
$$;

-- trg_log_team_notification (AFTER INSERT OR UPDATE ON tenant_members) already
-- calls this function; it is left as it is.
REVOKE ALL ON FUNCTION public.log_team_notification() FROM PUBLIC, anon, authenticated;
