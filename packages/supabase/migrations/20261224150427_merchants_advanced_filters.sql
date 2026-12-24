-- Merchants, Advanced filters: the numbers the button filters by, one function
-- a shop, as staff_wallet_balance is, so the API filters every shop before the
-- list is cut into pages (24 Dec 2026). They match admin_merchant_list_stats.
--
-- No table, wallet, plan or switch changes.

-- Real orders of the 30 Baghdad days that end today, as the list shows them.
CREATE OR REPLACE FUNCTION public.staff_orders_30d(shop public.tenants)
RETURNS bigint
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
  SELECT count(*) FROM public.admin_order_facts f
   WHERE f.tenant_id = shop.id
     AND f.created_at >= (((now() AT TIME ZONE 'Asia/Baghdad')::date - 29)::timestamp AT TIME ZONE 'Asia/Baghdad')
     AND f.created_at < (((now() AT TIME ZONE 'Asia/Baghdad')::date + 1)::timestamp AT TIME ZONE 'Asia/Baghdad');
$function$;
REVOKE ALL ON FUNCTION public.staff_orders_30d(public.tenants) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.staff_orders_30d(public.tenants) TO service_role;

-- Our fees over the same 30 days.
CREATE OR REPLACE FUNCTION public.staff_fees_30d(shop public.tenants)
RETURNS numeric
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
  SELECT coalesce(sum(f.amount_iqd), 0) FROM public.admin_income_facts f
   WHERE f.tenant_id = shop.id
     AND f.kind <> 'other'
     AND f.created_at >= (((now() AT TIME ZONE 'Asia/Baghdad')::date - 29)::timestamp AT TIME ZONE 'Asia/Baghdad')
     AND f.created_at < (((now() AT TIME ZONE 'Asia/Baghdad')::date + 1)::timestamp AT TIME ZONE 'Asia/Baghdad');
$function$;
REVOKE ALL ON FUNCTION public.staff_fees_30d(public.tenants) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.staff_fees_30d(public.tenants) TO service_role;

-- The later of the last real order and the last wallet line; null when neither.
CREATE OR REPLACE FUNCTION public.staff_last_active(shop public.tenants)
RETURNS timestamptz
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
  SELECT greatest(
           (SELECT max(f.created_at) FROM public.admin_order_facts f WHERE f.tenant_id = shop.id),
           (SELECT max(w.created_at) FROM public.wallet_transactions w WHERE w.tenant_id = shop.id AND w.type <> 'gift'));
$function$;
REVOKE ALL ON FUNCTION public.staff_last_active(public.tenants) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.staff_last_active(public.tenants) TO service_role;

-- The tags staff put on the shop; none is an empty list.
CREATE OR REPLACE FUNCTION public.staff_tags(shop public.tenants)
RETURNS text[]
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
  SELECT coalesce((SELECT s.tags FROM public.staff_shop_tags s WHERE s.tenant_id = shop.id), '{}'::text[]);
$function$;
REVOKE ALL ON FUNCTION public.staff_tags(public.tenants) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.staff_tags(public.tenants) TO service_role;
