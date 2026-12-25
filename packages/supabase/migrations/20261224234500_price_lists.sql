-- The price list a shop sends to people who ask «شكد أسعاركم؟»: ticked
-- products in the shop's own order, one link and one picture. A shop has two:
-- retail (the store's prices, never kept here, so the link always shows
-- today's) and wholesale (its own price and least pieces, kept here).
--
-- The link's code is the only way in. The wholesale one is a secret the shop
-- hands out, so it can be changed; both are read by the store's server only.
--
-- Rollback: DROP the functions below, then the four tables.

SET LOCAL lock_timeout = '3s';

CREATE TABLE public.price_lists (
    tenant_id  uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    kind       text NOT NULL CHECK (kind IN ('retail', 'wholesale')),
    look       text NOT NULL CHECK (look IN ('shanasheel', 'menu', 'poster')),
    -- 48 random bits (the first 12 hex digits of a v4 uuid are all random).
    link_code  text NOT NULL UNIQUE DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, kind)
);

CREATE TABLE public.price_list_items (
    tenant_id  uuid NOT NULL,
    kind       text NOT NULL,
    product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    place      integer NOT NULL,
    price_iqd  integer CHECK (price_iqd BETWEEN 1 AND 100000000),
    min_pieces integer CHECK (min_pieces BETWEEN 1 AND 10000),
    PRIMARY KEY (tenant_id, kind, product_id),
    FOREIGN KEY (tenant_id, kind) REFERENCES public.price_lists(tenant_id, kind) ON DELETE CASCADE,
    -- A retail price is never kept: the page reads the store's own.
    CHECK ((kind = 'wholesale') = (price_iqd IS NOT NULL) AND (kind = 'wholesale') = (min_pieces IS NOT NULL))
);
CREATE INDEX price_list_items_product_idx ON public.price_list_items (product_id);

-- Times the link was opened, by Baghdad day. A phone counts once a day.
CREATE TABLE public.price_list_opens (
    tenant_id uuid NOT NULL,
    kind      text NOT NULL,
    day       date NOT NULL,
    opens     integer NOT NULL DEFAULT 1,
    PRIMARY KEY (tenant_id, kind, day),
    FOREIGN KEY (tenant_id, kind) REFERENCES public.price_lists(tenant_id, kind) ON DELETE CASCADE
);

-- Store orders placed by someone who came through the link.
CREATE TABLE public.price_list_orders (
    order_id   uuid PRIMARY KEY REFERENCES public.orders(id) ON DELETE CASCADE,
    tenant_id  uuid NOT NULL,
    kind       text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (tenant_id, kind) REFERENCES public.price_lists(tenant_id, kind) ON DELETE CASCADE
);
CREATE INDEX price_list_orders_list_idx ON public.price_list_orders (tenant_id, kind, created_at DESC);

ALTER TABLE public.price_lists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.price_list_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.price_list_opens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.price_list_orders ENABLE ROW LEVEL SECURITY;

-- Everything goes through the functions below.
REVOKE ALL ON public.price_lists, public.price_list_items, public.price_list_opens, public.price_list_orders
  FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.price_lists, public.price_list_items, public.price_list_opens, public.price_list_orders
  TO service_role;

-- Both lists as the shop's own page shows them, with this week's numbers.
-- A list the shop never made is not in the answer.
CREATE OR REPLACE FUNCTION public.my_price_lists(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_from date := (now() AT TIME ZONE 'Asia/Baghdad')::date - 6;
BEGIN
    IF p_tenant_id IS NULL OR p_tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
        RAISE EXCEPTION 'not a member of this shop' USING ERRCODE = '42501';
    END IF;
    RETURN coalesce((
        SELECT jsonb_object_agg(l.kind, jsonb_build_object(
            'look', l.look,
            'link_code', l.link_code,
            'saved_at', l.updated_at,
            'items', coalesce((
                SELECT jsonb_agg(jsonb_build_object('product_id', i.product_id, 'price_iqd', i.price_iqd, 'min_pieces', i.min_pieces) ORDER BY i.place)
                  FROM public.price_list_items i
                 WHERE i.tenant_id = l.tenant_id AND i.kind = l.kind), '[]'::jsonb),
            'opens_week', coalesce((
                SELECT sum(o.opens) FROM public.price_list_opens o
                 WHERE o.tenant_id = l.tenant_id AND o.kind = l.kind AND o.day >= v_from), 0),
            'orders_week', (
                SELECT count(*) FROM public.price_list_orders o
                  JOIN public.orders x ON x.id = o.order_id AND x.deleted_at IS NULL
                 WHERE o.tenant_id = l.tenant_id AND o.kind = l.kind
                   AND o.created_at >= v_from::timestamp AT TIME ZONE 'Asia/Baghdad')
        ))
          FROM public.price_lists l
         WHERE l.tenant_id = p_tenant_id
    ), '{}'::jsonb);
END;
$function$;

-- Saves one whole list: its look and its products, in the order given.
-- `p_seen` is the `saved_at` of the list the change was made on, null when
-- there was none. A list saved since then from another device is not written
-- over: its wholesale prices are kept nowhere else (PT409).
-- Answers the link's code, the same one every time, and the new `saved_at`.
CREATE OR REPLACE FUNCTION public.save_price_list(p_tenant_id uuid, p_kind text, p_look text, p_items jsonb, p_seen timestamptz)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_code     text;
    v_saved_at timestamptz;
BEGIN
    IF p_tenant_id IS NULL OR NOT public.has_tenant_permission(p_tenant_id, 'products.edit') THEN
        RAISE EXCEPTION 'your role cannot change the price list' USING ERRCODE = '42501';
    END IF;
    IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' OR jsonb_array_length(p_items) > 200 THEN
        RAISE EXCEPTION 'a list holds up to 200 products' USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.price_lists AS l (tenant_id, kind, look)
    VALUES (p_tenant_id, p_kind, p_look)
    ON CONFLICT (tenant_id, kind) DO UPDATE SET look = EXCLUDED.look, updated_at = now()
     WHERE l.updated_at = p_seen
    RETURNING l.link_code, l.updated_at INTO v_code, v_saved_at;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'the list was saved from another device since' USING ERRCODE = 'PT409';
    END IF;

    -- The row lock above makes two saves of one list wait for each other.
    DELETE FROM public.price_list_items i WHERE i.tenant_id = p_tenant_id AND i.kind = p_kind;
    -- A product deleted meanwhile, or another shop's, is left out.
    INSERT INTO public.price_list_items (tenant_id, kind, product_id, place, price_iqd, min_pieces)
    SELECT DISTINCT ON (p.id) p_tenant_id, p_kind, p.id, e.place::integer,
           CASE WHEN p_kind = 'wholesale' THEN (e.item->>'price_iqd')::integer END,
           CASE WHEN p_kind = 'wholesale' THEN (e.item->>'min_pieces')::integer END
      FROM jsonb_array_elements(p_items) WITH ORDINALITY AS e(item, place)
      JOIN public.products p ON p.id = (e.item->>'product_id')::uuid AND p.tenant_id = p_tenant_id
     ORDER BY p.id, e.place;
    RETURN jsonb_build_object('link_code', v_code, 'saved_at', v_saved_at);
END;
$function$;

-- Ends the old link at once: whoever holds it sees nothing more.
CREATE OR REPLACE FUNCTION public.change_price_list_link(p_tenant_id uuid, p_kind text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_code text;
BEGIN
    IF p_tenant_id IS NULL OR NOT public.has_tenant_permission(p_tenant_id, 'products.edit') THEN
        RAISE EXCEPTION 'your role cannot change the price list' USING ERRCODE = '42501';
    END IF;
    UPDATE public.price_lists l
       SET link_code = substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)
     WHERE l.tenant_id = p_tenant_id AND l.kind = p_kind
    RETURNING link_code INTO v_code;
    RETURN v_code;
END;
$function$;

-- The list behind a link, for the store's page. Server only.
CREATE OR REPLACE FUNCTION public.price_list_by_link(_tenant_id uuid, _code text)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $function$
    SELECT jsonb_build_object(
        'kind', l.kind,
        'look', l.look,
        'items', coalesce((
            SELECT jsonb_agg(jsonb_build_object('product_id', i.product_id, 'price_iqd', i.price_iqd, 'min_pieces', i.min_pieces) ORDER BY i.place)
              FROM public.price_list_items i
             WHERE i.tenant_id = l.tenant_id AND i.kind = l.kind), '[]'::jsonb))
      FROM public.price_lists l
     WHERE l.tenant_id = _tenant_id AND l.link_code = _code;
$function$;

-- One phone opened the link today. Server only.
CREATE OR REPLACE FUNCTION public.count_price_list_open(_tenant_id uuid, _code text)
RETURNS void
LANGUAGE sql
SET search_path = public, pg_temp
AS $function$
    INSERT INTO public.price_list_opens (tenant_id, kind, day)
    SELECT l.tenant_id, l.kind, (now() AT TIME ZONE 'Asia/Baghdad')::date
      FROM public.price_lists l
     WHERE l.tenant_id = _tenant_id AND l.link_code = _code
    ON CONFLICT (tenant_id, kind, day) DO UPDATE SET opens = price_list_opens.opens + 1;
$function$;

-- A store order by someone who came through the link. Server only.
CREATE OR REPLACE FUNCTION public.count_price_list_order(_tenant_id uuid, _code text, _order_id uuid)
RETURNS void
LANGUAGE sql
SET search_path = public, pg_temp
AS $function$
    INSERT INTO public.price_list_orders (order_id, tenant_id, kind)
    SELECT o.id, l.tenant_id, l.kind
      FROM public.price_lists l
      JOIN public.orders o ON o.id = _order_id AND o.tenant_id = l.tenant_id
     WHERE l.tenant_id = _tenant_id AND l.link_code = _code
    ON CONFLICT (order_id) DO NOTHING;
$function$;

REVOKE ALL ON FUNCTION
    public.my_price_lists(uuid),
    public.save_price_list(uuid, text, text, jsonb, timestamptz),
    public.change_price_list_link(uuid, text),
    public.price_list_by_link(uuid, text),
    public.count_price_list_open(uuid, text),
    public.count_price_list_order(uuid, text, uuid)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
    public.price_list_by_link(uuid, text),
    public.count_price_list_open(uuid, text),
    public.count_price_list_order(uuid, text, uuid)
TO service_role;

GRANT EXECUTE ON FUNCTION
    public.my_price_lists(uuid),
    public.save_price_list(uuid, text, text, jsonb, timestamptz),
    public.change_price_list_link(uuid, text)
TO authenticated, service_role;
