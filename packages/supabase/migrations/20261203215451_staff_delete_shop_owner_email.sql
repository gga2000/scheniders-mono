-- Staff delete shop (20261203215253_staff_delete_shop.sql), fix found by the
-- rollback test before the console used it: shop members are 'admin' or
-- 'employee', never 'owner', so the kept record's owner_email was always
-- empty. The owner is the first admin to join; the shop's own email when no
-- admin has a login email.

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

    -- The owner: members are 'admin' or 'employee', so the first admin to
    -- join (the person who signed the shop up); the shop's own email when no
    -- admin has a login email.
    SELECT u.email INTO v_owner_email
      FROM public.tenant_members tm
      JOIN auth.users u ON u.id = tm.user_id
     WHERE tm.tenant_id = _tenant_id AND tm.role = 'admin' AND nullif(btrim(u.email), '') IS NOT NULL
     ORDER BY tm.joined_at NULLS LAST, tm.invited_at NULLS LAST, tm.user_id
     LIMIT 1;
    v_owner_email := coalesce(v_owner_email, nullif(btrim(v_shop.contact_email), ''));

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