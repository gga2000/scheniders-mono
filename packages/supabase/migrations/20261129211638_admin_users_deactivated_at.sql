-- Security week 29 Nov 2026, E-02: the staff bonus keeps people who left in
-- the months they worked.
--
-- The staff bonus counted only the support staff whose login is on now, so
-- switching a login off took that person out of every past month, an unpaid
-- one too, and that month's total dropped. admin_users had no leave date.
--
-- deactivated_at is the moment a login was switched off. No console route
-- switches a login off today: that is done in SQL (the dashboard or a
-- migration), and the console's Add staff (POST /api/admin-users, an upsert
-- with is_active true) switches one back on. The trigger keeps the column on
-- every such path: stamped when is_active goes from true to false, cleared
-- when it goes back to true. Remove access (DELETE /api/admin-users) deletes
-- the row instead, so a person removed that way is in no month. A time the
-- switching statement gives itself is kept, so a known leave date can be
-- written with the switch.
-- Logins switched off before this migration keep NULL: when they left is not
-- known, so the bonus leaves them out of every month, as before. A known date
-- can be set by hand later (UPDATE ... SET deactivated_at = ...), and the
-- trigger keeps it.
--
-- Additive: a nullable column, a check every current row passes (all NULL),
-- and a trigger. The deployed code never reads or writes the column.

ALTER TABLE public.admin_users
    ADD COLUMN IF NOT EXISTS deactivated_at timestamptz;

COMMENT ON COLUMN public.admin_users.deactivated_at IS
    'When this login was switched off (is_active false); NULL while it is on, or when it was switched off before 29 Nov 2026 and the moment is not known. Kept by admin_users_stamp_deactivated_at.';

ALTER TABLE public.admin_users
    DROP CONSTRAINT IF EXISTS admin_users_deactivated_only_when_off;
ALTER TABLE public.admin_users
    ADD CONSTRAINT admin_users_deactivated_only_when_off
    CHECK (deactivated_at IS NULL OR NOT is_active);

CREATE OR REPLACE FUNCTION public.admin_users_stamp_deactivated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $fn$
BEGIN
    IF NEW.is_active THEN
        NEW.deactivated_at := NULL;
    ELSIF TG_OP = 'UPDATE' AND OLD.is_active THEN
        NEW.deactivated_at := coalesce(NEW.deactivated_at, now());
    END IF;
    RETURN NEW;
END;
$fn$;

REVOKE ALL ON FUNCTION public.admin_users_stamp_deactivated_at() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS admin_users_stamp_deactivated_at ON public.admin_users;
CREATE TRIGGER admin_users_stamp_deactivated_at
    BEFORE INSERT OR UPDATE ON public.admin_users
    FOR EACH ROW
    EXECUTE FUNCTION public.admin_users_stamp_deactivated_at();
