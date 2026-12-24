-- Throwaway Postgres database for what a product sold (money audit round 1):
-- orders and products with the columns get_product_sales and the dashboard's
-- best sellers read, and get_dashboard_metrics cut down to its order set, top
-- cities and best sellers, those parts word for word as
-- 20261116145903 and 20261116151306 left them.
-- NEVER run this against Supabase.

CREATE TABLE public.products (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    name text NOT NULL
);

CREATE TABLE public.orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    order_id text,
    city text,
    items jsonb,
    price numeric,
    status text NOT NULL,
    scheduled_date date,
    created_at timestamptz NOT NULL DEFAULT now(),
    delivered_at timestamptz,
    completed_at timestamptz,
    refunded_at timestamptz,
    refund_paid_at timestamptz,
    refund_status text,
    is_return boolean DEFAULT false,
    is_replacement boolean DEFAULT false,
    is_test boolean DEFAULT false,
    is_archived boolean NOT NULL DEFAULT false,
    take_kind text,
    deleted_at timestamptz
);

CREATE FUNCTION public.get_user_tenant_ids() RETURNS SETOF uuid
LANGUAGE sql STABLE AS $$ SELECT '00000000-0000-4000-8000-00000000000a'::uuid $$;

CREATE FUNCTION public.get_product_sales(p_tenant_id uuid)
RETURNS TABLE (product_id uuid, units_sold bigint, revenue bigint, order_count bigint, units_sold_30d bigint, revenue_30d bigint)
LANGUAGE sql STABLE AS $$ SELECT NULL::uuid, 0::bigint, 0::bigint, 0::bigint, 0::bigint, 0::bigint WHERE false $$;

CREATE FUNCTION public.get_dashboard_metrics(p_range text, p_tenant_id uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $dash$
  WITH ws AS (
    SELECT o.id, o.order_id, o.city, o.items, o.price, o.status, o.scheduled_date, o.delivered_at, o.refund_status, o.is_replacement, (o.created_at AT TIME ZONE 'Asia/Baghdad') AS c_local
    FROM public.orders o
    WHERE o.tenant_id = p_tenant_id AND o.is_archived = false
      AND o.deleted_at IS NULL
      AND o.status <> 'pending_checkout'
  ),
  lb_src AS (SELECT * FROM ws WHERE status NOT IN ('cancelled','rejected')),
  lb_city AS (SELECT city, count(*)::numeric AS cnt FROM lb_src WHERE city IS NOT NULL AND city <> '' GROUP BY city),
  prod_lines_weighted AS (
    -- Each line's share of what the customer paid. An order's only line takes
    -- the whole price. With more lines, a line's share is its gross over the
    -- order's gross (else an even split); only those orders add up their gross.
    SELECT e.name, e.qty,
      CASE WHEN jsonb_array_length(l.items) = 1 THEN l.price
           WHEN tot.lines_total > 0
           THEN l.price * (e.line_gross / tot.lines_total)
           ELSE l.price / NULLIF(jsonb_array_length(l.items), 0)
      END AS rev_share
    FROM lb_src l
    CROSS JOIN LATERAL (
      SELECT elem->>'name' AS name,
        COALESCE((elem->>'quantity')::numeric, 1) AS qty,
        COALESCE((elem->>'price')::numeric, 0) * COALESCE((elem->>'quantity')::numeric, 1) AS line_gross
      FROM jsonb_array_elements(l.items) elem
    ) e
    CROSS JOIN LATERAL (
      SELECT sum(COALESCE((x->>'price')::numeric, 0) * COALESCE((x->>'quantity')::numeric, 1)) AS lines_total
      FROM jsonb_array_elements(l.items) x
      WHERE jsonb_array_length(l.items) > 1
    ) tot
    WHERE jsonb_typeof(l.items) = 'array'
  ),
  prod_stats AS (SELECT name, sum(qty) AS cnt, COALESCE(sum(rev_share), 0) AS revenue FROM prod_lines_weighted GROUP BY name)
  SELECT jsonb_build_object(
    'cities', (SELECT jsonb_object_agg(city, cnt) FROM lb_city),
    'products', (SELECT jsonb_object_agg(name, jsonb_build_array(cnt, round(revenue))) FROM prod_stats))
$dash$;
