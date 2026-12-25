-- Throwaway Postgres 16 database shaped like the live objects the discount
-- code use limits touch (security week #7, migration
-- 20261129211435_coupon_use_limits): tenants and orders (only the columns
-- create_storefront_order, coupon_order_counts and the merge functions read),
-- order_status_history for order_was_delivered, and order_merge_log. Columns
-- copied from the live project (information_schema, 2026-11-29).
-- create_order_atomic, take_lock_order_slot, get_user_tenant_ids,
-- mask_order_margin and auth are stubs. merge_orders_atomic is the LIVE body
-- (pg_get_functiondef, 2026-11-29): the repo's newest copy predates the merge
-- log it writes. normalize_phone, loyalty_phone_key, order_was_delivered,
-- unmerge_orders_atomic and referral_check are the migrations' own
-- definitions (coupons.functions).
-- NEVER run this against Supabase: it creates roles and an auth stub.

DO $roles$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END;
$roles$;

CREATE SCHEMA auth;
-- The caller is set per test with set_config('test.role' / 'test.uid').
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
    SELECT coalesce(nullif(current_setting('test.role', true), ''), 'service_role')
$$;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.uid', true), '')::uuid
$$;

CREATE TABLE public.tenants (
    id uuid PRIMARY KEY,
    name text
);

CREATE TABLE public.orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants(id),
    order_id text,
    status text NOT NULL DEFAULT 'new',
    phone text,
    items jsonb DEFAULT '[]'::jsonb,
    idempotency_key text,
    deleted_at timestamptz,
    is_test boolean DEFAULT false,
    delivered_at timestamptz,
    rejection_reason text,
    is_archived boolean DEFAULT false,
    notes text,
    price numeric,
    discount_amount numeric DEFAULT 0,
    delivery_fee numeric DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    -- Test only: the _order_data create_order_atomic was handed.
    received jsonb
);

-- Referral codes (live shape, migration 20260909230753_referrals): what
-- referral_check reads, which create_storefront_order asks again under the
-- order lock (round 3, G#7 referral race).
CREATE TABLE public.referral_codes (
    tenant_id  uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    phone      text NOT NULL,
    code       text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, phone),
    UNIQUE (tenant_id, code)
);

CREATE TABLE public.order_status_history (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id uuid NOT NULL,
    tenant_id uuid,
    from_status text,
    to_status text,
    changed_by text,
    notes text,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.order_merge_log (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    keep_order_id uuid NOT NULL,
    archive_order_id uuid NOT NULL,
    keep_before jsonb NOT NULL,
    archive_before jsonb NOT NULL,
    merged_by text,
    merged_at timestamptz NOT NULL DEFAULT now(),
    undone_at timestamptz
);

CREATE FUNCTION public.mask_order_margin(_row jsonb, _tenant_id uuid) RETURNS jsonb LANGUAGE sql STABLE AS $$
    SELECT _row
$$;

-- The live body, verbatim (see the header).
CREATE OR REPLACE FUNCTION public.merge_orders_atomic(_keep_order_id uuid, _archive_order_id uuid, _tenant_id uuid DEFAULT NULL::uuid, _changed_by text DEFAULT 'System'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    _keep record;
    _archive record;
    _combined_items jsonb;
    _combined_price numeric;
    _combined_discount numeric;
    _combined_delivery numeric;
    _combined_notes text;
    _result jsonb;
    _merge_log_id uuid;
BEGIN
    IF coalesce(auth.role(), 'service_role') <> 'service_role' THEN
        IF _tenant_id IS NULL THEN
            RAISE EXCEPTION 'tenant_id required' USING ERRCODE = '22023';
        END IF;
        IF _tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
            RAISE EXCEPTION 'Unauthorized: not a member of tenant %', _tenant_id USING ERRCODE = '42501';
        END IF;
    END IF;

    IF _keep_order_id = _archive_order_id THEN
        RAISE EXCEPTION 'Cannot merge an order into itself' USING ERRCODE = '22023';
    END IF;

    PERFORM 1 FROM public.orders
     WHERE id IN (_keep_order_id, _archive_order_id)
       AND (_tenant_id IS NULL OR tenant_id = _tenant_id)
     ORDER BY id
       FOR UPDATE;

    SELECT * INTO _keep FROM public.orders
     WHERE id = _keep_order_id AND (_tenant_id IS NULL OR tenant_id = _tenant_id);
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Kept order not found in this tenant';
    END IF;

    SELECT * INTO _archive FROM public.orders
     WHERE id = _archive_order_id AND (_tenant_id IS NULL OR tenant_id = _tenant_id);
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Duplicate order not found in this tenant';
    END IF;

    IF _archive.is_archived THEN
        RAISE EXCEPTION 'Duplicate order is already archived' USING ERRCODE = '22023';
    END IF;

    IF _keep.is_archived THEN
        RAISE EXCEPTION 'Kept order is archived - cannot merge into it' USING ERRCODE = '22023';
    END IF;

    WITH src AS (
        SELECT i.value AS item, 0 AS side, i.ordinality AS pos
          FROM jsonb_array_elements(
                 CASE WHEN jsonb_typeof(_keep.items) = 'array' THEN _keep.items ELSE '[]'::jsonb END
               ) WITH ORDINALITY AS i(value, ordinality)
        UNION ALL
        SELECT i.value, 1, i.ordinality
          FROM jsonb_array_elements(
                 CASE WHEN jsonb_typeof(_archive.items) = 'array' THEN _archive.items ELSE '[]'::jsonb END
               ) WITH ORDINALITY AS i(value, ordinality)
    ), keyed AS (
        SELECT coalesce(item->>'product_id', item->>'sku', item->>'name') AS merge_key,
               item, side, pos,
               coalesce(NULLIF(item->>'quantity','')::numeric, 1) AS qty
          FROM src
    ), agg AS (
        SELECT merge_key,
               min(side * 100000 + pos) AS sort_key,
               sum(qty) AS total_qty,
               (array_agg(item ORDER BY side, pos))[1] AS base_item
          FROM keyed
         GROUP BY merge_key
    )
    SELECT coalesce(
             jsonb_agg(jsonb_set(base_item, '{quantity}', to_jsonb(total_qty)) ORDER BY sort_key),
             '[]'::jsonb)
      INTO _combined_items
      FROM agg;

    _combined_price    := coalesce(_keep.price, 0) + coalesce(_archive.price, 0);
    _combined_discount := coalesce(_keep.discount_amount, 0) + coalesce(_archive.discount_amount, 0);
    _combined_delivery := greatest(coalesce(_keep.delivery_fee, 0), coalesce(_archive.delivery_fee, 0));

    _combined_notes := NULLIF(
        concat_ws(' | ', NULLIF(_keep.notes, ''), NULLIF(_archive.notes, '')), '');

    -- WF-2: capture exactly what the two UPDATEs below are about to overwrite,
    -- in the same transaction, so the merge can be reversed.
    INSERT INTO public.order_merge_log
        (tenant_id, keep_order_id, archive_order_id, keep_before, archive_before, merged_by)
    VALUES (
        coalesce(_tenant_id, _keep.tenant_id),
        _keep_order_id,
        _archive_order_id,
        jsonb_build_object(
            'items', _keep.items,
            'price', _keep.price,
            'discount_amount', _keep.discount_amount,
            'delivery_fee', _keep.delivery_fee,
            'notes', _keep.notes
        ),
        jsonb_build_object(
            'is_archived', _archive.is_archived,
            'status', _archive.status,
            'rejection_reason', _archive.rejection_reason,
            'notes', _archive.notes
        ),
        _changed_by
    )
    RETURNING id INTO _merge_log_id;

    UPDATE public.orders
       SET items           = _combined_items,
           price           = _combined_price,
           discount_amount = _combined_discount,
           delivery_fee    = _combined_delivery,
           notes           = coalesce(_combined_notes, _keep.notes)
     WHERE id = _keep_order_id;

    UPDATE public.orders
       SET is_archived      = true,
           status           = 'rejected',
           rejection_reason = 'duplicate_merged',
           notes            = trim(concat('[مدمج مع #', _keep.order_id, '] ', coalesce(_archive.notes, '')))
     WHERE id = _archive_order_id;

    INSERT INTO public.order_status_history
        (order_id, changed_by, from_status, to_status, notes, tenant_id)
    VALUES
        (_keep_order_id, _changed_by, _keep.status, _keep.status,
         concat('Merged with #', _archive.order_id), _keep.tenant_id),
        (_archive_order_id, _changed_by, _archive.status, 'rejected',
         concat('Merged into #', _keep.order_id), _archive.tenant_id);

    SELECT public.mask_order_margin(to_jsonb(o.*), o.tenant_id) || jsonb_build_object('merge_log_id', _merge_log_id)
      INTO _result FROM public.orders o WHERE o.id = _keep_order_id;
    RETURN _result;
END;
$function$;

-- Inserts the order (a same-key resend returns the first one, as live).
CREATE FUNCTION public.create_order_atomic(_order_data jsonb, _tenant_id uuid) RETURNS jsonb
LANGUAGE plpgsql AS $$
DECLARE
    _row public.orders%ROWTYPE;
BEGIN
    SELECT * INTO _row FROM public.orders
     WHERE tenant_id = _tenant_id AND idempotency_key = nullif(_order_data->>'idempotency_key', '');
    IF FOUND THEN
        RETURN to_jsonb(_row) || jsonb_build_object('idempotent_replay', true);
    END IF;
    INSERT INTO public.orders (tenant_id, order_id, status, phone, items, idempotency_key, received)
    VALUES (_tenant_id, _order_data->>'order_id', coalesce(_order_data->>'status', 'new'),
            _order_data->>'phone', coalesce(_order_data->'items', '[]'::jsonb),
            nullif(_order_data->>'idempotency_key', ''), _order_data)
    RETURNING * INTO _row;
    RETURN to_jsonb(_row);
END;
$$;

-- A store is paused for billing while test.paused names it.
CREATE FUNCTION public.take_lock_order_slot(_tenant_id uuid) RETURNS boolean LANGUAGE sql AS $$
    SELECT _tenant_id IS DISTINCT FROM nullif(current_setting('test.paused', true), '')::uuid
$$;

CREATE FUNCTION public.get_user_tenant_ids() RETURNS SETOF uuid LANGUAGE sql STABLE AS $$
    -- No membership is no row, as on live: a NULL row would pass every NOT IN check.
    SELECT m::uuid FROM (SELECT current_setting('test.member_of', true)) v (m) WHERE m <> ''
$$;
