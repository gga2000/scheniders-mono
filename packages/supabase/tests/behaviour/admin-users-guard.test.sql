-- Behaviour test for "the console always keeps one active super admin", run
-- against the migration in packages/supabase/migrations (see run.sh). Every
-- check raises on a wrong result, so psql -v ON_ERROR_STOP=1 fails.
--
-- Rules under test:
--   removing, demoting or switching off the last active super admin is refused;
--   with two super admins, one can go;
--   support staff come and go freely;
--   a switched-off super admin does not count;
--   one statement that removes every super admin at once is refused.
--   deactivated_at (20261129190700, audit E-02): stamped when a login is
--   switched off, cleared when it is switched back on (an upsert too), a
--   leave date the statement gives is kept, a later edit of a switched-off
--   row leaves it, and an active login never holds one.

\set ON_ERROR_STOP 1

INSERT INTO public.admin_users (user_id, admin_role, is_active) VALUES
  ('60000000-0000-4000-8000-00000000000a', 'super_admin', true),
  ('60000000-0000-4000-8000-00000000000b', 'super_admin', true),
  ('60000000-0000-4000-8000-00000000000c', 'super_admin', false),
  ('60000000-0000-4000-8000-00000000000d', 'support_staff', true);

DO $t$
DECLARE
    a constant uuid := '60000000-0000-4000-8000-00000000000a';
    b constant uuid := '60000000-0000-4000-8000-00000000000b';
    off_one constant uuid := '60000000-0000-4000-8000-00000000000c';
    support constant uuid := '60000000-0000-4000-8000-00000000000d';
    left_over integer;
BEGIN
    -- Every super admin in one statement: refused, nothing changes.
    BEGIN
        DELETE FROM public.admin_users WHERE admin_role = 'super_admin';
        RAISE EXCEPTION 'removed every super admin in one statement';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    SELECT count(*) INTO left_over FROM public.admin_users;
    IF left_over <> 4 THEN RAISE EXCEPTION 'a refused delete left % rows', left_over; END IF;

    -- Support staff: demote, promote back, remove. All fine.
    UPDATE public.admin_users SET admin_role = 'super_admin' WHERE user_id = support;
    UPDATE public.admin_users SET admin_role = 'support_staff' WHERE user_id = support;
    DELETE FROM public.admin_users WHERE user_id = support;

    -- Two active super admins: one can be demoted.
    UPDATE public.admin_users SET admin_role = 'support_staff' WHERE user_id = b;

    -- Now a is the last active one (c is switched off and does not count).
    BEGIN
        DELETE FROM public.admin_users WHERE user_id = a;
        RAISE EXCEPTION 'removed the last active super admin';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    BEGIN
        UPDATE public.admin_users SET admin_role = 'support_staff' WHERE user_id = a;
        RAISE EXCEPTION 'demoted the last active super admin';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    BEGIN
        UPDATE public.admin_users SET is_active = false WHERE user_id = a;
        RAISE EXCEPTION 'switched off the last active super admin';
    EXCEPTION WHEN check_violation THEN NULL;
    END;

    -- Switching the other one back on makes room again.
    UPDATE public.admin_users SET is_active = true WHERE user_id = off_one;
    DELETE FROM public.admin_users WHERE user_id = a;
    IF NOT EXISTS (SELECT 1 FROM public.admin_users WHERE admin_role = 'super_admin' AND is_active) THEN
        RAISE EXCEPTION 'no active super admin left';
    END IF;
END;
$t$;

-- No browser role may run the guard function itself.
DO $g$
BEGIN
    IF has_function_privilege('anon', 'public.admin_users_keep_a_super_admin()', 'EXECUTE')
       OR has_function_privilege('authenticated', 'public.admin_users_keep_a_super_admin()', 'EXECUTE') THEN
        RAISE EXCEPTION 'a browser role can execute the guard function';
    END IF;
END;
$g$;

-- When a login was switched off: kept on every path that switches it.
DO $d$
DECLARE
    leaver constant uuid := '60000000-0000-4000-8000-0000000000e1';
    returner constant uuid := '60000000-0000-4000-8000-0000000000e2';
    dated constant uuid := '60000000-0000-4000-8000-0000000000e3';
    stamped timestamptz;
BEGIN
    INSERT INTO public.admin_users (user_id, admin_role, is_active) VALUES
      (leaver, 'support_staff', true),
      (returner, 'support_staff', true),
      (dated, 'support_staff', true);
    IF EXISTS (SELECT 1 FROM public.admin_users WHERE deactivated_at IS NOT NULL) THEN
        RAISE EXCEPTION 'an active login holds a leave date';
    END IF;

    -- Switched off: stamped with the moment.
    UPDATE public.admin_users SET is_active = false WHERE user_id = leaver;
    SELECT deactivated_at INTO stamped FROM public.admin_users WHERE user_id = leaver;
    IF stamped IS DISTINCT FROM now() THEN
        RAISE EXCEPTION 'switching off stamped %, not now', stamped;
    END IF;

    -- Another edit of the switched-off row leaves the stamp alone.
    UPDATE public.admin_users SET display_name = 'Left', is_active = false WHERE user_id = leaver;
    IF (SELECT deactivated_at FROM public.admin_users WHERE user_id = leaver) IS DISTINCT FROM stamped THEN
        RAISE EXCEPTION 'an edit of a switched-off login moved its leave date';
    END IF;

    -- A known leave date given with the switch is kept; one set later on a switched-off row is too.
    UPDATE public.admin_users SET is_active = false, deactivated_at = '2026-11-20T09:00:00Z' WHERE user_id = dated;
    IF (SELECT deactivated_at FROM public.admin_users WHERE user_id = dated) <> '2026-11-20T09:00:00Z'::timestamptz THEN
        RAISE EXCEPTION 'the given leave date was not kept';
    END IF;
    UPDATE public.admin_users SET deactivated_at = '2026-11-21T09:00:00Z' WHERE user_id = dated;
    IF (SELECT deactivated_at FROM public.admin_users WHERE user_id = dated) <> '2026-11-21T09:00:00Z'::timestamptz THEN
        RAISE EXCEPTION 'a leave date set later on a switched-off login was not kept';
    END IF;

    -- Switched back on: the leave date goes, by an update and by the console's upsert.
    UPDATE public.admin_users SET is_active = false WHERE user_id = returner;
    UPDATE public.admin_users SET is_active = true WHERE user_id = returner;
    IF (SELECT deactivated_at FROM public.admin_users WHERE user_id = returner) IS NOT NULL THEN
        RAISE EXCEPTION 'switching back on kept the leave date';
    END IF;
    INSERT INTO public.admin_users (user_id, admin_role, is_active) VALUES (dated, 'support_staff', true)
    ON CONFLICT (user_id) DO UPDATE SET is_active = excluded.is_active, admin_role = excluded.admin_role;
    IF (SELECT deactivated_at FROM public.admin_users WHERE user_id = dated) IS NOT NULL THEN
        RAISE EXCEPTION 'adding a switched-off person again kept the leave date';
    END IF;

    -- An active login cannot be given a leave date.
    UPDATE public.admin_users SET deactivated_at = now() WHERE user_id = returner;
    IF (SELECT deactivated_at FROM public.admin_users WHERE user_id = returner) IS NOT NULL THEN
        RAISE EXCEPTION 'an active login took a leave date';
    END IF;
    BEGIN
        ALTER TABLE public.admin_users DISABLE TRIGGER admin_users_stamp_deactivated_at;
        UPDATE public.admin_users SET deactivated_at = now() WHERE user_id = returner;
        RAISE EXCEPTION 'the table took a leave date on an active login';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    ALTER TABLE public.admin_users ENABLE TRIGGER admin_users_stamp_deactivated_at;

    IF has_function_privilege('anon', 'public.admin_users_stamp_deactivated_at()', 'EXECUTE')
       OR has_function_privilege('authenticated', 'public.admin_users_stamp_deactivated_at()', 'EXECUTE') THEN
        RAISE EXCEPTION 'a browser role can execute the stamp function';
    END IF;
END;
$d$;
