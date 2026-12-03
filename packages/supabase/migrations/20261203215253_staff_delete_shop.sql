-- Staff console: a super admin deletes a shop for good (thread "Let staff
-- fully delete a merchant", 3 Dec 2026; Ali picked option A).
--
--   * The shop page's More menu opens a dialog that reads
--     admin_shop_delete_preview: what goes (orders, products, customers,
--     logins, files, wallet), and whether the shop moved real money.
--   * admin_delete_shop deletes in one transaction: every row the shop owns,
--     the shop, and the logins that belong to no other shop and are not
--     staff. Super admins only (admin_users, never the caller's word), with a
--     reason, the shop number typed back, and for a shop that moved real money
--     one more tick (_force).
--   * Never deleted: the demo store, the internal plan (Fermi's own shop) and
--     the shops in staff_shop_delete_blocks (the test-login shop). The
--     block table's foreign key is RESTRICT, so even a hand-written DELETE
--     of such a shop fails.
--   * Kept: one staff log row (delete_shop) and one staff_deleted_shops row
--     with the shop's name, number, owner contact and money totals.
--   * Files: storage refuses deletes from SQL (storage.protect_delete), so
--     the shop's files are queued in staff_shop_delete_files in the same
--     transaction; the console route removes them through the Storage API
--     and the hourly job retries any left.
--
-- Every new table is staff_*: demo_store_sweep_tables() leaves staff_* out,
-- and no new table has a tenant_id column, so neither the demo reset nor the
-- "no row left" check below ever reads them as the shop's rows.

-- ── 1. Tables ──────────────────────────────────────────────────────────────

CREATE TABLE public.staff_shop_delete_blocks (
    tenant_id uuid PRIMARY KEY REFERENCES public.tenants (id) ON DELETE RESTRICT,
    why text NOT NULL CHECK (char_length(btrim(why)) BETWEEN 3 AND 200),
    created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.staff_shop_delete_blocks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.staff_shop_delete_blocks FROM PUBLIC, anon, authenticated;
COMMENT ON TABLE public.staff_shop_delete_blocks IS
    'Shops the staff console can never delete, besides the demo store and the internal plan (shop_delete_block). RESTRICT: a raw DELETE of such a shop fails too.';

CREATE TABLE public.staff_deleted_shops (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    deleted_tenant_id uuid NOT NULL UNIQUE,
    shop_number bigint,
    shop_name text NOT NULL,
    slug text,
    owner_email text,
    owner_phone text,
    plan text,
    status text,
    shop_created_at timestamptz,
    deleted_at timestamptz NOT NULL DEFAULT now(),
    deleted_by uuid NOT NULL,
    deleted_by_email text,
    reason text NOT NULL,
    forced boolean NOT NULL,
    counts jsonb NOT NULL,
    money jsonb NOT NULL
);
ALTER TABLE public.staff_deleted_shops ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.staff_deleted_shops FROM PUBLIC, anon, authenticated;
COMMENT ON TABLE public.staff_deleted_shops IS
    'One row per shop a super admin deleted (admin_delete_shop): who the shop was, its money totals, who deleted it and why. Service role only.';

CREATE TABLE public.staff_shop_delete_files (
    bucket_id text NOT NULL,
    name text NOT NULL,
    deleted_tenant_id uuid NOT NULL,
    queued_at timestamptz NOT NULL DEFAULT now(),
    tries integer NOT NULL DEFAULT 0,
    last_error text,
    PRIMARY KEY (bucket_id, name)
);
CREATE INDEX staff_shop_delete_files_shop ON public.staff_shop_delete_files (deleted_tenant_id);
ALTER TABLE public.staff_shop_delete_files ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.staff_shop_delete_files FROM PUBLIC, anon, authenticated;
COMMENT ON TABLE public.staff_shop_delete_files IS
    'Storage files of deleted shops still to remove through the Storage API (SQL cannot delete storage objects). The console route drains a shop''s rows; the hourly job retries leftovers.';

-- The test-login shop (#100095): the production login checks and audits sign
-- in to it. Fermi's own shop is on the internal plan, which shop_delete_block
-- refuses by rule.
INSERT INTO public.staff_shop_delete_blocks (tenant_id, why)
SELECT t.id, 'Test-login shop: production checks and audits sign in to it'
  FROM public.tenants t
 WHERE t.display_id = 100095
ON CONFLICT (tenant_id) DO NOTHING;

-- ── 2. Why a shop can never be deleted ─────────────────────────────────────

CREATE OR REPLACE FUNCTION public.shop_delete_block(_tenant_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO public, pg_temp
AS $function$
    SELECT CASE
               WHEN t.is_demo THEN 'demo'
               WHEN t.plan = 'internal' THEN 'internal'
               WHEN EXISTS (SELECT 1 FROM public.staff_shop_delete_blocks b WHERE b.tenant_id = t.id) THEN 'kept'
           END
      FROM public.tenants t
     WHERE t.id = _tenant_id;
$function$;
REVOKE ALL ON FUNCTION public.shop_delete_block(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.shop_delete_block(uuid) TO service_role;
COMMENT ON FUNCTION public.shop_delete_block(uuid) IS
    'demo | internal | kept when the shop can never be deleted, else NULL (also NULL for an unknown shop). The shop page hides Delete by it; admin_delete_shop refuses by it.';

-- ── 3. The shop's files ────────────────────────────────────────────────────
-- Paths as the apps write them: every bucket keys files by the shop's id
-- (`<tenant>/...`), except product pictures (`gallery/<product>/...`,
-- `products/<product>-...`), payslips (`<payroll record>.pdf`) and a
-- person's own picture (`avatars/<user>/...`, for logins that go with it).

CREATE OR REPLACE FUNCTION public.shop_delete_files(_tenant_id uuid, _users uuid[])
RETURNS TABLE (bucket_id text, name text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO public, pg_temp
AS $function$
    SELECT o.bucket_id, o.name
      FROM storage.objects o
     WHERE starts_with(o.name, _tenant_id::text || '/')
    UNION
    SELECT o.bucket_id, o.name
      FROM public.products p
      JOIN storage.objects o
        ON o.bucket_id = 'product-images'
       AND (starts_with(o.name, 'gallery/' || p.id::text || '/') OR starts_with(o.name, 'products/' || p.id::text || '-'))
     WHERE p.tenant_id = _tenant_id
    UNION
    SELECT o.bucket_id, o.name
      FROM public.payroll_records r
      JOIN storage.objects o ON o.bucket_id = 'payroll-pdfs' AND o.name = r.pdf_url
     WHERE r.tenant_id = _tenant_id
    UNION
    SELECT o.bucket_id, o.name
      FROM unnest(coalesce(_users, '{}'::uuid[])) AS u(id)
      JOIN storage.objects o ON o.bucket_id = 'avatars' AND starts_with(o.name, u.id::text || '/');
$function$;
REVOKE ALL ON FUNCTION public.shop_delete_files(uuid, uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.shop_delete_files(uuid, uuid[]) TO service_role;

-- ── 4. What goes, and whether the shop moved real money ────────────────────

CREATE OR REPLACE FUNCTION public.shop_delete_facts(_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO public, pg_temp
AS $function$
DECLARE
    v_shop public.tenants%ROWTYPE;
    v_going uuid[];
    v_staying int;
    v_team int;
    v_owner_email text;
    v_paid_in numeric;
    v_fees numeric;
    v_wallet numeric;
    v_receipts int;
    v_cards int;
BEGIN
    SELECT * INTO v_shop FROM public.tenants WHERE id = _tenant_id;
    IF NOT FOUND THEN
        RETURN NULL;
    END IF;

    -- A login goes with the shop only when no other shop has it and it is not
    -- a staff or look-as-the-merchant login.
    SELECT coalesce(array_agg(m.user_id ORDER BY m.user_id) FILTER (WHERE m.goes), '{}'),
           count(*) FILTER (WHERE NOT m.goes),
           count(*)
      INTO v_going, v_staying, v_team
      FROM (
          SELECT DISTINCT tm.user_id,
                 NOT EXISTS (SELECT 1 FROM public.tenant_members o WHERE o.user_id = tm.user_id AND o.tenant_id <> _tenant_id)
                 AND NOT EXISTS (SELECT 1 FROM public.admin_users a WHERE a.user_id = tm.user_id)
                 AND NOT EXISTS (SELECT 1 FROM public.support_viewer_users v WHERE v.user_id = tm.user_id) AS goes
            FROM public.tenant_members tm
           WHERE tm.tenant_id = _tenant_id
      ) m;

    SELECT u.email INTO v_owner_email
      FROM public.tenant_members tm
      JOIN auth.users u ON u.id = tm.user_id
     WHERE tm.tenant_id = _tenant_id AND tm.role = 'owner'
     ORDER BY tm.joined_at NULLS LAST
     LIMIT 1;

    SELECT coalesce(sum(x.amount_iqd) FILTER (WHERE x.amount_iqd > 0), 0),
           coalesce(-sum(x.amount_iqd) FILTER (WHERE x.amount_iqd < 0), 0)
      INTO v_paid_in, v_fees
      FROM public.wallet_transactions x
     WHERE x.tenant_id = _tenant_id;
    SELECT coalesce(w.balance_iqd, 0) INTO v_wallet FROM public.wallet w WHERE w.tenant_id = _tenant_id;
    v_wallet := coalesce(v_wallet, 0);
    SELECT count(*) INTO v_receipts FROM public.wallet_topup_requests r
     WHERE r.tenant_id = _tenant_id AND r.outcome = 'approved';
    SELECT count(*) INTO v_cards FROM public.qi_payments q
     WHERE q.tenant_id = _tenant_id AND q.status = 'success';

    RETURN jsonb_build_object(
        'shop', jsonb_build_object(
            'id', v_shop.id,
            'number', v_shop.display_id,
            'name', v_shop.business_name,
            'slug', v_shop.slug,
            'plan', v_shop.plan,
            'status', v_shop.status,
            'created_at', v_shop.created_at,
            'owner_email', v_owner_email,
            'owner_phone', v_shop.contact_phone
        ),
        'block', public.shop_delete_block(_tenant_id),
        'counts', jsonb_build_object(
            'orders', (SELECT count(*) FROM public.orders o WHERE o.tenant_id = _tenant_id),
            'products', (SELECT count(*) FROM public.products p WHERE p.tenant_id = _tenant_id),
            'customers', (SELECT count(DISTINCT o.phone) FROM public.orders o WHERE o.tenant_id = _tenant_id AND o.phone IS NOT NULL),
            'team', v_team,
            'logins_go', cardinality(v_going),
            'logins_stay', v_staying,
            'files', (SELECT count(*) FROM public.shop_delete_files(_tenant_id, v_going))
        ),
        'money', jsonb_build_object(
            'paid_in_iqd', v_paid_in,
            'fees_iqd', v_fees,
            'wallet_iqd', v_wallet,
            'receipts_approved', v_receipts,
            'card_payments', v_cards
        ),
        -- Any of these: deleting it changes Fermi's money history.
        'money_moved', v_paid_in > 0 OR v_fees > 0 OR v_wallet <> 0 OR v_receipts > 0 OR v_cards > 0,
        'logins_going', to_jsonb(v_going)
    );
END;
$function$;
REVOKE ALL ON FUNCTION public.shop_delete_facts(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.shop_delete_facts(uuid) TO service_role;

-- ── 5. The dialog's read ───────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.admin_shop_delete_preview(_tenant_id uuid, _admin_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO public, pg_temp
AS $function$
DECLARE
    v_facts jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_shop_delete_preview is service-role only' USING ERRCODE = '42501';
    END IF;
    PERFORM public.staff_actor_email(_admin_user_id, ARRAY['super_admin']);
    v_facts := public.shop_delete_facts(_tenant_id);
    IF v_facts IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_found');
    END IF;
    -- Which logins go is the delete's business; the dialog shows how many.
    RETURN jsonb_build_object('success', true) || (v_facts - 'logins_going');
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_shop_delete_preview(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_shop_delete_preview(uuid, uuid) TO service_role;

-- ── 6. No bell or push for a shop while it is deleted ──────────────────────
-- Deleting the orders puts stock back, and a stock change writes a bell row
-- (log_inventory_notifications) that would push to the owner's phone in the
-- middle of the delete. admin_delete_shop names the shop for its own
-- transaction; the demo reset's rule stays as it was.

CREATE OR REPLACE FUNCTION public.notifications_skip_demo_seed()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO public, pg_temp
AS $function$
BEGIN
    IF current_setting('fermi.demo_seed', true) = 'on' AND public.tenant_is_demo(NEW.tenant_id) THEN
        RETURN NULL;
    END IF;
    IF current_setting('fermi.deleting_shop', true) = NEW.tenant_id::text THEN
        RETURN NULL;
    END IF;
    RETURN NEW;
END;
$function$;

-- ── 7. The delete ──────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.admin_delete_shop(
    _tenant_id uuid,
    _confirm_number bigint,
    _reason text,
    _force boolean,
    _admin_user_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO public, pg_temp
-- A shop with thousands of orders takes longer than the API's 8 s.
SET statement_timeout TO '120s'
AS $function$
DECLARE
    v_email text;
    v_why text;
    v_shop public.tenants%ROWTYPE;
    v_done public.staff_deleted_shops%ROWTYPE;
    v_facts jsonb;
    v_counts jsonb;
    v_going uuid[];
    v_user uuid;
    v_gone int := 0;
    v_kept jsonb := '[]'::jsonb;
    v_files int;
    v_tables regclass[];
    v_tbl regclass;
    v_left boolean;
    v_ref record;
    v_named_by text;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_delete_shop is service-role only' USING ERRCODE = '42501';
    END IF;
    -- Who deletes comes from admin_users, never from the caller.
    v_email := public.staff_actor_email(_admin_user_id, ARRAY['super_admin']);
    v_why := public.admin_billing_reason(_reason);
    IF _tenant_id IS NULL OR _confirm_number IS NULL OR _force IS NULL THEN
        RAISE EXCEPTION 'tenant id, shop number and force are required' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_shop FROM public.tenants WHERE id = _tenant_id FOR UPDATE;
    IF NOT FOUND THEN
        -- Deleted already: an answer that got lost, or a second tab. The
        -- record says what went, so the second press gets the first answer.
        SELECT * INTO v_done FROM public.staff_deleted_shops d WHERE d.deleted_tenant_id = _tenant_id;
        IF FOUND THEN
            RETURN jsonb_build_object(
                'success', true, 'repeat', true,
                'shop_number', v_done.shop_number, 'shop_name', v_done.shop_name,
                'counts', v_done.counts, 'forced', v_done.forced
            );
        END IF;
        RETURN jsonb_build_object('success', false, 'error', 'not_found');
    END IF;

    IF v_shop.display_id IS DISTINCT FROM _confirm_number THEN
        RETURN jsonb_build_object('success', false, 'error', 'wrong_number');
    END IF;

    v_facts := public.shop_delete_facts(_tenant_id);
    IF v_facts ->> 'block' IS NOT NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'blocked', 'block', v_facts ->> 'block');
    END IF;
    IF (v_facts ->> 'money_moved')::boolean AND NOT _force THEN
        RETURN jsonb_build_object('success', false, 'error', 'needs_force', 'money', v_facts -> 'money');
    END IF;

    SELECT coalesce(array_agg(j::uuid), '{}') INTO v_going
      FROM jsonb_array_elements_text(v_facts -> 'logins_going') AS j;

    -- For this transaction only: notifications_skip_demo_seed reads it.
    PERFORM set_config('fermi.deleting_shop', _tenant_id::text, true);

    -- ── Files: queued here, removed through the Storage API by the caller.
    INSERT INTO public.staff_shop_delete_files (bucket_id, name, deleted_tenant_id)
    SELECT f.bucket_id, f.name, _tenant_id
      FROM public.shop_delete_files(_tenant_id, v_going) f
    ON CONFLICT (bucket_id, name) DO NOTHING;
    GET DIAGNOSTICS v_files = ROW_COUNT;

    -- ── People who stay (other shops, staff) stop pointing at this shop.
    UPDATE public.user_profiles p
       SET current_tenant_id = (
               SELECT m.tenant_id
                 FROM public.tenant_members m
                WHERE m.user_id = p.id AND m.tenant_id <> _tenant_id AND m.status = 'active'
                ORDER BY m.joined_at NULLS LAST, m.tenant_id
                LIMIT 1)
     WHERE p.current_tenant_id = _tenant_id;

    -- ── The shop's rows. The same sweep the demo reset runs (children
    -- first; it leaves the shop, its members and the staff's record), then
    -- the shop itself, whose foreign keys take the rest: members,
    -- permissions, the staff's notes and watch list. The staff log keeps
    -- its rows with no shop (SET NULL).
    v_tables := public.demo_store_sweep_tables();
    -- Orders first: deleting them puts stock back and rewrites Trust and
    -- Shield rows, which the sweep then clears with everything else.
    DELETE FROM public.orders WHERE tenant_id = _tenant_id;
    FOREACH v_tbl IN ARRAY v_tables LOOP
        EXECUTE format('DELETE FROM %s WHERE tenant_id = $1', v_tbl) USING _tenant_id;
    END LOOP;
    DELETE FROM public.tenants WHERE id = _tenant_id;

    -- Nothing of the shop is left in any table that names a shop.
    FOR v_tbl IN
        SELECT c.oid::regclass
          FROM pg_class c
          JOIN pg_namespace n ON n.oid = c.relnamespace
          JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = 'tenant_id' AND NOT a.attisdropped
         WHERE c.relkind IN ('r', 'p') AND n.nspname IN ('public', 'shield')
    LOOP
        EXECUTE format('SELECT EXISTS (SELECT 1 FROM %s WHERE tenant_id = $1)', v_tbl) INTO v_left USING _tenant_id;
        IF v_left THEN
            RAISE EXCEPTION 'admin_delete_shop: % still has rows of shop % after deleting it', v_tbl, _tenant_id;
        END IF;
    END LOOP;

    -- ── Logins that belonged only to this shop. This shop's rows are gone,
    -- so a row that still names the login in a shop's table is another
    -- shop's (a shop it left). Deleting the login would delete that row
    -- (CASCADE) or fail (NO ACTION), so the login is kept, and the answer
    -- and the staff log say why. A key that only clears the name (SET NULL)
    -- loses nothing of the other shop's.
    FOREACH v_user IN ARRAY v_going LOOP
        v_named_by := NULL;
        FOR v_ref IN
            SELECT k.conrelid::regclass AS tbl, a.attname AS col
              FROM pg_constraint k
              JOIN pg_class c ON c.oid = k.conrelid
              JOIN pg_namespace n ON n.oid = c.relnamespace
              JOIN pg_attribute a ON a.attrelid = k.conrelid AND a.attnum = k.conkey[1]
             WHERE k.contype = 'f' AND k.confrelid = 'auth.users'::regclass
               AND k.confdeltype IN ('a', 'r', 'c')
               AND n.nspname IN ('public', 'shield')
               AND EXISTS (SELECT 1 FROM pg_attribute t
                            WHERE t.attrelid = k.conrelid AND t.attname = 'tenant_id' AND NOT t.attisdropped)
        LOOP
            EXECUTE format('SELECT EXISTS (SELECT 1 FROM %s WHERE %I = $1)', v_ref.tbl, v_ref.col)
               INTO v_left USING v_user;
            IF v_left THEN
                v_named_by := v_ref.tbl::text;
                EXIT;
            END IF;
        END LOOP;
        IF v_named_by IS NOT NULL THEN
            v_kept := v_kept || jsonb_build_object('user_id', v_user, 'why', 'another shop''s ' || v_named_by || ' names it');
            CONTINUE;
        END IF;
        -- A key outside the shops' tables (a staff row that names who added
        -- it) refuses too: keep the login and say so.
        BEGIN
            DELETE FROM auth.users WHERE id = v_user;
            v_gone := v_gone + 1;
        EXCEPTION WHEN foreign_key_violation THEN
            v_kept := v_kept || jsonb_build_object('user_id', v_user, 'why', SQLERRM);
        END;
    END LOOP;

    v_counts := (v_facts -> 'counts')
             || jsonb_build_object('logins_removed', v_gone, 'logins_kept', jsonb_array_length(v_kept), 'files', v_files);

    INSERT INTO public.staff_deleted_shops (
        deleted_tenant_id, shop_number, shop_name, slug, owner_email, owner_phone, plan, status,
        shop_created_at, deleted_by, deleted_by_email, reason, forced, counts, money)
    VALUES (
        _tenant_id, v_shop.display_id, v_shop.business_name, v_shop.slug,
        v_facts #>> '{shop,owner_email}', v_shop.contact_phone, v_shop.plan::text, v_shop.status::text,
        v_shop.created_at, _admin_user_id, v_email, v_why, _force, v_counts, v_facts -> 'money');

    INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, tenant_id, action, details)
    VALUES (
        _admin_user_id, v_email, NULL, 'delete_shop',
        jsonb_build_object(
            'shop_id', _tenant_id,
            'shop_number', v_shop.display_id,
            'shop_name', v_shop.business_name,
            'reason', v_why,
            'forced', _force,
            'counts', v_counts,
            'money', v_facts -> 'money',
            'logins_kept', v_kept));

    RETURN jsonb_build_object(
        'success', true, 'repeat', false,
        'shop_number', v_shop.display_id, 'shop_name', v_shop.business_name,
        'counts', v_counts, 'forced', _force, 'logins_kept', v_kept);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_delete_shop(uuid, bigint, text, boolean, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_shop(uuid, bigint, text, boolean, uuid) TO service_role;
COMMENT ON FUNCTION public.admin_delete_shop(uuid, bigint, text, boolean, uuid) IS
    'Staff console: delete a shop for good (super admins). Refuses the demo store, the internal plan and staff_shop_delete_blocks; a shop that moved real money needs _force. Queues its files in staff_shop_delete_files; keeps staff_deleted_shops + a delete_shop staff log row.';