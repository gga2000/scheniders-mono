-- Bring back people who leave Fermi's own sign-up (Ali, 31 Dec 2026: "Build
-- it, ask WhatsApp earlier"). The sign-up page saves the shop's name and the
-- owner's WhatsApp number when they press Next on that question. When no shop
-- comes of it, the admin app lists them on Trials, a person sends one
-- WhatsApp message by hand, and its link opens the sign-up filled in.
--
-- signup_starts holds one row per visit that gave a number (id: made by the
-- page, unguessable, and the only key to the link). No email and no password.
-- Only the server reads or writes it: RLS is on with no policies, and anon and
-- authenticated have no grants. A row is deleted 90 days after it was last
-- touched.
--
-- Functions, all service role only:
--   signup_start_save        the sign-up page's save; never touches a visit
--                            that already ended in a shop
--   admin_signup_starts      the list: one line per number, 30 days
--   admin_signup_start_mark  messaged, dismissed or restored, with a log line

CREATE TABLE IF NOT EXISTS public.signup_starts (
    id uuid PRIMARY KEY,
    phone text NOT NULL CHECK (phone ~ '^07[0-9]{9}$'),
    shop_name text NOT NULL DEFAULT '' CHECK (char_length(shop_name) <= 120),
    slug text CHECK (char_length(slug) <= 64),
    sells text[] NOT NULL DEFAULT '{}' CHECK (cardinality(sells) <= 30),
    city text CHECK (char_length(city) <= 60),
    started_at timestamptz NOT NULL DEFAULT now(),
    last_seen_at timestamptz NOT NULL DEFAULT now(),
    finished_at timestamptz,
    tenant_id uuid REFERENCES public.tenants(id) ON DELETE SET NULL,
    messaged_at timestamptz,
    messaged_by uuid,
    messaged_by_email text,
    dismissed_at timestamptz
);

CREATE INDEX IF NOT EXISTS signup_starts_phone_idx ON public.signup_starts (phone, last_seen_at DESC);
CREATE INDEX IF NOT EXISTS signup_starts_last_seen_idx ON public.signup_starts (last_seen_at);
CREATE INDEX IF NOT EXISTS signup_starts_tenant_idx ON public.signup_starts (tenant_id) WHERE tenant_id IS NOT NULL;

ALTER TABLE public.signup_starts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.signup_starts FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.signup_starts TO service_role;

COMMENT ON TABLE public.signup_starts IS
    'People who gave their WhatsApp number on Fermi''s sign-up page, so that staff can message those who left before the shop was made. Server only; kept 90 days.';

-- ---------------------------------------------------------------------------
-- 1. The sign-up page's save
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.signup_start_save(
    _id uuid, _phone text, _shop_name text, _slug text, _sells text[], _city text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'signup_start_save is service-role only' USING ERRCODE = '42501';
    END IF;

    INSERT INTO public.signup_starts AS s (id, phone, shop_name, slug, sells, city)
    VALUES (_id, _phone, coalesce(_shop_name, ''), nullif(_slug, ''), coalesce(_sells, '{}'), nullif(_city, ''))
    ON CONFLICT (id) DO UPDATE
        SET phone = excluded.phone, shop_name = excluded.shop_name, slug = excluded.slug,
            sells = excluded.sells, city = coalesce(excluded.city, s.city), last_seen_at = now()
        WHERE s.finished_at IS NULL;

    DELETE FROM public.signup_starts WHERE last_seen_at < now() - interval '90 days';
END;
$$;
REVOKE ALL ON FUNCTION public.signup_start_save(uuid, text, text, text, text[], text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.signup_start_save(uuid, text, text, text, text[], text) TO service_role;

-- ---------------------------------------------------------------------------
-- 2. The admin app's list
-- ---------------------------------------------------------------------------

-- One line per number, from its newest visit in the last 30 days. Left out:
-- anyone touched in the last 10 minutes (still filling it in), anyone staff
-- took off the list since that visit, and any number that has a shop, unless
-- the shop came after staff messaged them: that one shows as come back.
CREATE OR REPLACE FUNCTION public.admin_signup_starts()
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_signup_starts is service-role only' USING ERRCODE = '42501';
    END IF;

    RETURN coalesce((
        WITH newest AS (
            SELECT DISTINCT ON (s.phone) s.*
              FROM public.signup_starts s
             WHERE s.last_seen_at > now() - interval '30 days'
             ORDER BY s.phone, s.last_seen_at DESC
        ),
        people AS (
            SELECT n.id, n.phone, n.shop_name, n.sells, n.last_seen_at, n.dismissed_at, n.finished_at,
                   m.messaged_at, m.messaged_by_email, shop.id AS tenant_id, shop.created_at AS shop_at
              FROM newest n
              LEFT JOIN LATERAL (
                    SELECT o.messaged_at, o.messaged_by_email
                      FROM public.signup_starts o
                     WHERE o.phone = n.phone AND o.messaged_at IS NOT NULL
                     ORDER BY o.messaged_at DESC
                     LIMIT 1) m ON true
              LEFT JOIN LATERAL (
                    SELECT t.id, t.created_at
                      FROM public.tenants t
                     WHERE NOT t.is_demo AND NOT t.is_prospect
                       AND (t.id IN (SELECT o.tenant_id FROM public.signup_starts o WHERE o.phone = n.phone)
                            OR right(regexp_replace(t.contact_phone, '\D', '', 'g'), 10) = right(n.phone, 10))
                     ORDER BY t.created_at DESC
                     LIMIT 1) shop ON true
        ),
        listed AS (
            SELECT p.*, p.tenant_id IS NOT NULL AS came_back
              FROM people p
             WHERE CASE WHEN p.tenant_id IS NOT NULL THEN p.shop_at > p.messaged_at
                        ELSE p.finished_at IS NULL AND p.dismissed_at IS NULL
                             AND p.last_seen_at < now() - interval '10 minutes' END
             ORDER BY p.last_seen_at DESC
             LIMIT 200
        )
        SELECT jsonb_agg(jsonb_build_object(
                   'id', l.id, 'phone', l.phone, 'shop_name', l.shop_name, 'sells', to_jsonb(l.sells),
                   'last_seen_at', l.last_seen_at, 'messaged_at', l.messaged_at,
                   'messaged_by_email', l.messaged_by_email,
                   'came_back', l.came_back, 'tenant_id', l.tenant_id)
                   ORDER BY l.came_back, l.messaged_at IS NOT NULL, l.last_seen_at DESC)
          FROM listed l), '[]'::jsonb);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_signup_starts() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_signup_starts() TO service_role;

-- ---------------------------------------------------------------------------
-- 3. What staff did about one person
-- ---------------------------------------------------------------------------

-- Every visit of that number is marked, so an older one does not bring the
-- person back on the list. The log line has no phone number in it.
CREATE OR REPLACE FUNCTION public.admin_signup_start_mark(_id uuid, _mark text, _admin_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
    _email text;
    _phone text;
    _name text;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_signup_start_mark is service-role only' USING ERRCODE = '42501';
    END IF;
    _email := public.staff_actor_email(_admin_user_id, ARRAY['super_admin', 'support_staff']);
    IF _mark IS NULL OR _mark NOT IN ('messaged', 'dismissed', 'restored') THEN
        RAISE EXCEPTION 'unknown mark' USING ERRCODE = '22023';
    END IF;

    SELECT s.phone, s.shop_name INTO _phone, _name FROM public.signup_starts s WHERE s.id = _id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_found');
    END IF;

    UPDATE public.signup_starts s
       SET messaged_at = CASE WHEN _mark = 'messaged' THEN now() ELSE s.messaged_at END,
           messaged_by = CASE WHEN _mark = 'messaged' THEN _admin_user_id ELSE s.messaged_by END,
           messaged_by_email = CASE WHEN _mark = 'messaged' THEN _email ELSE s.messaged_by_email END,
           dismissed_at = CASE _mark WHEN 'dismissed' THEN now() WHEN 'restored' THEN NULL ELSE s.dismissed_at END
     WHERE s.phone = _phone;

    INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, action, details)
    VALUES (_admin_user_id, _email, 'signup_start_' || _mark, jsonb_build_object('shop_name', _name));

    RETURN jsonb_build_object('success', true);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_signup_start_mark(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_signup_start_mark(uuid, text, uuid) TO service_role;
