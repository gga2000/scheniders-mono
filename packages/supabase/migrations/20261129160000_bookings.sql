-- Bookings (T10, the Booking store template): for stores whose product is a
-- time slot (salons, barbers, clinics, studios). Apply BEFORE deploying the
-- storefront and platform that read these tables.
--
-- What changes:
--   1. booking_staff: who can be booked, which services they do (empty =
--      every service) and their own week (null = the store's hours). A store
--      with no rows is a shop of one. Rows are deactivated, never deleted, so
--      a booking never loses the person it was with.
--   2. bookings: one row per appointment. The customer is the phone, like an
--      order (customers are read from orders and bookings by phone). Items
--      are the services as booked: id, name, minutes and price at booking.
--   3. The double-booking guard: an exclusion constraint so one staff member
--      (or the shop of one) can never hold two overlapping 'booked' rows,
--      whoever writes them (storefront or the merchant's dashboard).
--   4. book_slot(): the storefront's one way in. Under a per-store lock it
--      re-checks the time against every booked row (with the store's buffer,
--      and a staff-less booking blocking everyone), tries each staff member
--      the server found able in turn, and inserts. Two shoppers tapping the
--      same time at once: one gets it, the other gets null and is shown the
--      next free times. Service role only.
--
-- Opening hours and the booking rules live in tenants.store_config_v2
-- (commerce.booking), read by packages/shared/src/booking.ts.

CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA extensions;

CREATE TABLE IF NOT EXISTS public.booking_staff (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
    name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 80),
    service_ids uuid[] NOT NULL DEFAULT '{}',
    hours jsonb CHECK (hours IS NULL OR jsonb_typeof(hours) = 'object'),
    active boolean NOT NULL DEFAULT true,
    display_order integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.booking_staff IS
    'Who can be booked in a Booking store (T10). service_ids empty = every service; hours null = the store''s hours. Deactivated, never deleted.';
CREATE INDEX IF NOT EXISTS booking_staff_tenant_order ON public.booking_staff (tenant_id, display_order);

CREATE TABLE IF NOT EXISTS public.bookings (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
    -- Staff are deactivated, never deleted, so the person stays on the row.
    staff_id uuid REFERENCES public.booking_staff (id) ON DELETE RESTRICT,
    customer_name text NOT NULL CHECK (char_length(btrim(customer_name)) BETWEEN 1 AND 200),
    -- The canonical Iraqi mobile (07XXXXXXXXX), as orders store it.
    phone text NOT NULL CHECK (phone ~ '^07[0-9]{9}$'),
    starts_at timestamptz NOT NULL,
    ends_at timestamptz NOT NULL,
    status text NOT NULL DEFAULT 'booked' CHECK (status IN ('booked', 'done', 'cancelled', 'no_show')),
    -- [{ "product_id", "name", "minutes", "price" }] as booked.
    items jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(items) = 'array'),
    -- What the shopper pays at the venue, IQD.
    total integer NOT NULL DEFAULT 0 CHECK (total >= 0),
    notes text CHECK (notes IS NULL OR char_length(notes) <= 500),
    created_via text NOT NULL DEFAULT 'storefront' CHECK (created_via IN ('storefront', 'dashboard')),
    reminder_opt_in boolean NOT NULL DEFAULT true,
    -- A storefront retry of the same tap books once.
    idempotency_key text CHECK (idempotency_key IS NULL OR char_length(idempotency_key) BETWEEN 8 AND 100),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT bookings_time_order CHECK (ends_at > starts_at AND ends_at <= starts_at + interval '12 hours'),
    -- One staff member (or the shop of one: null) never holds two booked
    -- rows that overlap. The storefront also keeps the store's buffer and
    -- treats a staff-less row as blocking everyone (book_slot below); this
    -- is the guard no writer can get past.
    CONSTRAINT bookings_no_overlap EXCLUDE USING gist (
        tenant_id WITH =,
        (coalesce(staff_id, '00000000-0000-0000-0000-000000000000'::uuid)) WITH =,
        tstzrange(starts_at, ends_at, '[)') WITH &&
    ) WHERE (status = 'booked')
);
COMMENT ON TABLE public.bookings IS
    'Appointments in a Booking store (T10). Paid at the venue. The customer is the phone, as on orders. Storefront rows come only through book_slot().';
CREATE INDEX IF NOT EXISTS bookings_tenant_starts ON public.bookings (tenant_id, starts_at);
CREATE INDEX IF NOT EXISTS bookings_tenant_phone ON public.bookings (tenant_id, phone);
CREATE INDEX IF NOT EXISTS bookings_staff ON public.bookings (staff_id) WHERE staff_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS bookings_idempotency
    ON public.bookings (tenant_id, idempotency_key) WHERE idempotency_key IS NOT NULL;

CREATE OR REPLACE FUNCTION public.bookings_touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS booking_staff_touch ON public.booking_staff;
CREATE TRIGGER booking_staff_touch BEFORE UPDATE ON public.booking_staff
    FOR EACH ROW EXECUTE FUNCTION public.bookings_touch_updated_at();
DROP TRIGGER IF EXISTS bookings_touch ON public.bookings;
CREATE TRIGGER bookings_touch BEFORE UPDATE ON public.bookings
    FOR EACH ROW EXECUTE FUNCTION public.bookings_touch_updated_at();

-- ── RLS: the store's own team, by the order permissions ────────────────
ALTER TABLE public.booking_staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.booking_staff FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.bookings FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON TABLE public.booking_staff TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.bookings TO authenticated;

DROP POLICY IF EXISTS booking_staff_select ON public.booking_staff;
CREATE POLICY booking_staff_select ON public.booking_staff FOR SELECT TO authenticated
    USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
DROP POLICY IF EXISTS booking_staff_insert ON public.booking_staff;
CREATE POLICY booking_staff_insert ON public.booking_staff FOR INSERT TO authenticated
    WITH CHECK (public.has_tenant_permission(tenant_id, 'orders.edit'));
DROP POLICY IF EXISTS booking_staff_update ON public.booking_staff;
CREATE POLICY booking_staff_update ON public.booking_staff FOR UPDATE TO authenticated
    USING (public.has_tenant_permission(tenant_id, 'orders.edit'))
    WITH CHECK (public.has_tenant_permission(tenant_id, 'orders.edit'));

DROP POLICY IF EXISTS bookings_select ON public.bookings;
-- Read like orders: every member of the store (orders.view is gone, see
-- 20261111131639_drop_inert_permissions); writes need the order permissions.
CREATE POLICY bookings_select ON public.bookings FOR SELECT TO authenticated
    USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
DROP POLICY IF EXISTS bookings_insert ON public.bookings;
CREATE POLICY bookings_insert ON public.bookings FOR INSERT TO authenticated
    WITH CHECK (public.has_tenant_permission(tenant_id, 'orders.create') AND created_via = 'dashboard');
DROP POLICY IF EXISTS bookings_update ON public.bookings;
CREATE POLICY bookings_update ON public.bookings FOR UPDATE TO authenticated
    USING (public.has_tenant_permission(tenant_id, 'orders.edit'))
    WITH CHECK (public.has_tenant_permission(tenant_id, 'orders.edit'));

-- ── book_slot: the storefront's booking, re-checked under a lock ────────
-- _staff_ids: who the server found able to take the time, in the order to
-- try them; empty for a shop of one. Returns the booking (new, or the one an
-- earlier call with the same idempotency key made) or null when the time is
-- no longer free for any of them.
CREATE OR REPLACE FUNCTION public.book_slot(
    _tenant_id uuid,
    _staff_ids uuid[],
    _starts_at timestamptz,
    _ends_at timestamptz,
    _buffer_minutes integer,
    _booking jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _key text := nullif(_booking->>'idempotency_key', '');
    _buffer interval := make_interval(mins => greatest(coalesce(_buffer_minutes, 0), 0));
    _candidates uuid[] := CASE WHEN coalesce(cardinality(_staff_ids), 0) = 0
                               THEN ARRAY[NULL::uuid] ELSE _staff_ids END;
    _staff uuid;
    _row public.bookings%ROWTYPE;
BEGIN
    IF _tenant_id IS NULL OR _starts_at IS NULL OR _ends_at IS NULL OR _ends_at <= _starts_at THEN
        RAISE EXCEPTION 'book_slot: a tenant and a start before the end are required' USING ERRCODE = '22023';
    END IF;

    -- One booking at a time per store, so the check and the insert see the
    -- same calendar. Held to the end of the transaction.
    PERFORM pg_advisory_xact_lock(hashtextextended('book_slot:' || _tenant_id::text, 0));

    IF _key IS NOT NULL THEN
        SELECT * INTO _row FROM public.bookings WHERE tenant_id = _tenant_id AND idempotency_key = _key;
        IF FOUND THEN
            RETURN jsonb_build_object('id', _row.id, 'staff_id', _row.staff_id, 'replayed', true);
        END IF;
    END IF;

    FOREACH _staff IN ARRAY _candidates LOOP
        IF _staff IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.booking_staff s
             WHERE s.id = _staff AND s.tenant_id = _tenant_id AND s.active
        ) THEN
            CONTINUE;
        END IF;
        IF EXISTS (
            SELECT 1 FROM public.bookings b
             WHERE b.tenant_id = _tenant_id
               AND b.status = 'booked'
               AND (_staff IS NULL OR b.staff_id IS NULL OR b.staff_id = _staff)
               AND b.starts_at < _ends_at + _buffer
               AND _starts_at < b.ends_at + _buffer
        ) THEN
            CONTINUE;
        END IF;
        INSERT INTO public.bookings (
            tenant_id, staff_id, customer_name, phone, starts_at, ends_at, status,
            items, total, notes, created_via, reminder_opt_in, idempotency_key
        ) VALUES (
            _tenant_id, _staff, _booking->>'customer_name', _booking->>'phone', _starts_at, _ends_at, 'booked',
            coalesce(_booking->'items', '[]'::jsonb), coalesce((_booking->>'total')::integer, 0),
            nullif(_booking->>'notes', ''), 'storefront',
            coalesce((_booking->>'reminder_opt_in')::boolean, true), _key
        )
        RETURNING * INTO _row;
        RETURN jsonb_build_object('id', _row.id, 'staff_id', _row.staff_id, 'replayed', false);
    END LOOP;

    RETURN NULL;
END;
$function$;
REVOKE ALL ON FUNCTION public.book_slot(uuid, uuid[], timestamptz, timestamptz, integer, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.book_slot(uuid, uuid[], timestamptz, timestamptz, integer, jsonb) TO service_role;
