-- Security week (29 Nov), B-03: one form of the service-role check everywhere.
--
-- 48 functions refused a caller with
--     coalesce(auth.role(), 'service_role') <> 'service_role'
-- A session with no JWT at all has no role (auth.role() is NULL), and the
-- coalesce turned that NULL into 'service_role', so such a session passed as
-- our server. PostgREST always sets a role, so this was not reachable through
-- the API, but a direct database connection by any other login role passed.
-- The newer functions use auth.role() IS DISTINCT FROM 'service_role', which
-- refuses it. Now every function does.
--
-- Checked live (29 Nov) before the change: no pg_cron job and no trigger
-- reaches any of these 48 functions, so nothing that runs without a JWT
-- depended on the old form. Two are trigger functions:
--   activity_logs_stamp_time  a row written with no JWT now gets the server
--                             time too (as every API write already did);
--   tenants_is_demo_guard     a session with no JWT can no longer mark the
--                             demo store (the console does it as the service
--                             role).
-- get_abandoned_cart_recovery also had the same gap the other way round
-- (coalesce(...) = 'service_role' to show money): it now needs the service
-- role too.
--
-- Not changed here:
--   create_storefront_order, link_prime_request  other security-week
--       packages change these functions; they carry the same fix there.
--   create_order_atomic, mask_order_margin  use "= 'service_role'" to mean
--       "our server", and the promote-abandoned-carts pg_cron job (no JWT)
--       relies on it. Changing them needs that job to run as the service role
--       first (see the security-week report).
--
-- Each body is the live one with that one condition replaced. The patch
-- refuses to run when the condition is not found exactly once, so a function
-- changed since is never overwritten blind. CREATE OR REPLACE keeps every
-- grant, owner and comment.

CREATE OR REPLACE FUNCTION pg_temp.patch_fn(_sig text, _edits text[][])
RETURNS void LANGUAGE plpgsql AS $patch$
DECLARE _def text; _i int; _n int;
BEGIN
  _def := pg_get_functiondef(_sig::regprocedure);
  FOR _i IN 1 .. array_length(_edits, 1) LOOP
    _n := (length(_def) - length(replace(_def, _edits[_i][1], ''))) / length(_edits[_i][1]);
    IF _n <> _edits[_i][3]::int THEN
      RAISE EXCEPTION 'patch %: anchor % found % times, expected %', _sig, _i, _n, _edits[_i][3];
    END IF;
    _def := replace(_def, _edits[_i][1], _edits[_i][2]);
  END LOOP;
  EXECUTE _def;
END;
$patch$;

CREATE OR REPLACE FUNCTION pg_temp.strict_service_check(_sig text)
RETURNS void LANGUAGE plpgsql AS $patch$
BEGIN
  PERFORM pg_temp.patch_fn(_sig, ARRAY[ARRAY[
    'coalesce(auth.role(), ''service_role'') <> ''service_role''',
    'auth.role() IS DISTINCT FROM ''service_role''',
    '1']]);
END;
$patch$;

SELECT pg_temp.strict_service_check('public.accept_team_invite(uuid,uuid,text,text)');
SELECT pg_temp.strict_service_check('public.activity_logs_stamp_time()');
SELECT pg_temp.strict_service_check('public.admin_add_lock_orders(uuid,integer,text,uuid,text,boolean)');
SELECT pg_temp.strict_service_check('public.admin_add_lock_orders_once(uuid,uuid,integer,text,uuid,text,boolean)');
SELECT pg_temp.strict_service_check('public.admin_build_prospect_store(uuid,text,text,jsonb,uuid,text,text,text,uuid,text)');
SELECT pg_temp.strict_service_check('public.admin_change_leads(uuid[],lead_status,boolean,uuid,boolean,uuid,text,boolean)');
SELECT pg_temp.strict_service_check('public.admin_convert_trial(uuid,integer,text,uuid,text)');
SELECT pg_temp.strict_service_check('public.admin_convert_trial_once(uuid,uuid,integer,text,uuid,text)');
SELECT pg_temp.strict_service_check('public.admin_custom_whatsapp_template_step(uuid,text,uuid,text,text)');
SELECT pg_temp.strict_service_check('public.admin_edit_lead(uuid,jsonb,uuid,text,jsonb)');
SELECT pg_temp.strict_service_check('public.admin_extend_subscription(uuid,integer,text,uuid,text)');
SELECT pg_temp.strict_service_check('public.admin_extend_subscription_once(uuid,uuid,integer,text,uuid,text)');
SELECT pg_temp.strict_service_check('public.admin_extend_trial(uuid,integer,text,uuid,text,text)');
SELECT pg_temp.strict_service_check('public.admin_extend_trial_once(uuid,uuid,integer,text,uuid,text,text)');
SELECT pg_temp.strict_service_check('public.admin_force_unlock(uuid,integer,text,uuid,text)');
SELECT pg_temp.strict_service_check('public.admin_force_unlock_once(uuid,uuid,integer,text,uuid,text)');
SELECT pg_temp.strict_service_check('public.admin_money_check(timestamp with time zone)');
SELECT pg_temp.strict_service_check('public.admin_save_lead(uuid,lead_status,boolean,uuid,jsonb,jsonb,uuid,text)');
SELECT pg_temp.strict_service_check('public.admin_topup_queue()');
SELECT pg_temp.strict_service_check('public.admin_topup_wallet(uuid,numeric,text,uuid,text,text)');
SELECT pg_temp.strict_service_check('public.admin_trial_check_decide(uuid,text,text,integer,uuid,text)');
SELECT pg_temp.strict_service_check('public.admin_trial_check_decide_once(uuid,uuid,text,text,integer,uuid,text,timestamp with time zone)');
SELECT pg_temp.strict_service_check('public.admin_whatsapp_pause(uuid,boolean,uuid)');
SELECT pg_temp.strict_service_check('public.admin_whatsapp_report(date)');
SELECT pg_temp.strict_service_check('public.charge_wallet_atomic(uuid,numeric,text,text)');
SELECT pg_temp.strict_service_check('public.close_unopened_qi_payment(uuid,text)');
SELECT pg_temp.strict_service_check('public.create_after_sale_order(uuid,uuid,text,jsonb,jsonb,integer,boolean,text,text,text,uuid)');
SELECT pg_temp.strict_service_check('public.decide_wallet_topup_request(uuid,boolean,uuid,integer,text,boolean)');
SELECT pg_temp.strict_service_check('public.get_customer_order_counts(uuid,text[])');
SELECT pg_temp.strict_service_check('public.get_order_duplicate_flags(uuid,uuid[])');
SELECT pg_temp.strict_service_check('public.get_orders_aggregates(uuid,date,date,text,text,text,text,boolean,text)');
SELECT pg_temp.strict_service_check('public.merge_orders_atomic(uuid,uuid,uuid,text)');
SELECT pg_temp.strict_service_check('public.process_return(uuid,uuid,text,text,text,jsonb)');
SELECT pg_temp.strict_service_check('public.receive_after_sale_item(uuid,uuid,text,text,text)');
SELECT pg_temp.strict_service_check('public.renew_subscription_atomic(uuid,timestamp with time zone)');
SELECT pg_temp.strict_service_check('public.search_orders_v2(uuid,text,integer)');
SELECT pg_temp.strict_service_check('public.send_renewal_reminders()');
SELECT pg_temp.strict_service_check('public.settle_qi_payment(uuid,text,text,numeric,numeric,boolean,text,jsonb)');
SELECT pg_temp.strict_service_check('public.split_order_atomic(uuid,jsonb,jsonb,uuid)');
SELECT pg_temp.strict_service_check('public.start_qi_auto_refill(uuid)');
SELECT pg_temp.strict_service_check('public.team_seats(uuid)');
SELECT pg_temp.strict_service_check('public.tenants_is_demo_guard()');
SELECT pg_temp.strict_service_check('public.undo_return(uuid,uuid)');
SELECT pg_temp.strict_service_check('public.unmerge_orders_atomic(uuid,uuid)');
SELECT pg_temp.strict_service_check('public.unsplit_order_atomic(uuid,uuid)');
SELECT pg_temp.strict_service_check('public.whatsapp_send_check(uuid,boolean)');
SELECT pg_temp.strict_service_check('public.whatsapp_watch()');

-- Both forms in one body: the caller check, and who may see money.
SELECT pg_temp.patch_fn('public.get_abandoned_cart_recovery(uuid,integer)', ARRAY[
  ARRAY['coalesce(auth.role(), ''service_role'') <> ''service_role''',
        'auth.role() IS DISTINCT FROM ''service_role''', '1'],
  ARRAY['coalesce(auth.role(), ''service_role'') = ''service_role''',
        'auth.role() IS NOT DISTINCT FROM ''service_role''', '1']
]);

-- Nothing in public or shield is left on the old form, except the two
-- functions other packages change.
DO $check$
DECLARE _left text;
BEGIN
  SELECT string_agg(p.oid::regprocedure::text, ', ' ORDER BY p.oid::regprocedure::text) INTO _left
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname IN ('public', 'shield')
     AND p.prosrc LIKE '%coalesce(auth.role(), ''service_role'') <> ''service_role''%'
     AND p.proname NOT IN ('create_storefront_order', 'link_prime_request');
  IF _left IS NOT NULL THEN
    RAISE EXCEPTION 'still on coalesce(auth.role(), ''service_role''): %', _left;
  END IF;
END;
$check$;
