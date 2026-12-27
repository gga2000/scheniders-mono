-- «دزها سلة للزبون»: a New order the shop's team sends the customer as a link
-- (<store>/b/<code>). The basket is filled in the New order window; the page
-- shows its photos and total, the customer writes the address and orders.
-- The team sees whether it was opened and ordered in the window's «السلال»
-- list.
--
-- `basket` is what the customer is offered and what the order is made of,
-- built and checked by the merchant app's server (packages/shared/src/
-- basket-link.ts). `draft` is the window's own form snapshot, so the team can
-- open the basket again and send it changed: the link stays the same.
--
-- The link lives 3 days from the last time it was sent. One basket makes at
-- most one order: every order made from it, by the customer or by the team,
-- carries the key «basket:<id>» (unique per shop), and the trigger below ties
-- the order to its basket in the same transaction.

CREATE TABLE public.basket_links (
    -- Made by the browser with the form, so sending the same form twice (a
    -- retry, a lost answer, a change) updates one row and keeps its link.
    id              uuid PRIMARY KEY,
    tenant_id       uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    -- The page's only secret: 10 characters of 31, without the look-alikes.
    code            text NOT NULL UNIQUE CHECK (code ~ '^[2-9a-hjkmnp-z]{10}$'),
    -- Whoever sent it first: the order counts as theirs.
    created_by      uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    customer_name   text CHECK (char_length(customer_name) <= 200),
    phone           text CHECK (char_length(phone) <= 20),
    -- What the customer was told in the chat, for the list; the page prices again.
    total           integer NOT NULL CHECK (total >= 0),
    basket          jsonb NOT NULL CHECK (jsonb_typeof(basket) = 'object' AND pg_column_size(basket) <= 65536),
    draft           jsonb NOT NULL CHECK (jsonb_typeof(draft) = 'object' AND pg_column_size(draft) <= 65536),
    created_at      timestamptz NOT NULL DEFAULT now(),
    sent_at         timestamptz NOT NULL DEFAULT now(),
    expires_at      timestamptz NOT NULL,
    opened_at       timestamptz,
    last_opened_at  timestamptz,
    order_id        uuid REFERENCES public.orders(id) ON DELETE SET NULL,
    ordered_at      timestamptz
);

COMMENT ON TABLE public.basket_links IS
    'Baskets the shop''s team sent customers as a link (New order window). Staff with orders.create read them; only the two apps'' servers write. Deleted 30 days after the last send.';

CREATE INDEX basket_links_tenant_sent_idx ON public.basket_links (tenant_id, sent_at DESC);
CREATE INDEX basket_links_order_idx ON public.basket_links (order_id) WHERE order_id IS NOT NULL;
CREATE INDEX basket_links_created_by_idx ON public.basket_links (created_by);

ALTER TABLE public.basket_links ENABLE ROW LEVEL SECURITY;

-- A basket is an order on its way in: the people who may add orders to this
-- shop see its baskets, nobody else. Nobody writes one from a browser.
CREATE POLICY "basket_links_select" ON public.basket_links
    FOR SELECT TO authenticated
    USING (public.has_tenant_permission(tenant_id, 'orders.create'));

REVOKE ALL ON public.basket_links FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.basket_links TO authenticated;
GRANT ALL ON public.basket_links TO service_role;

-- Ties a new order to the basket it was made from, whoever made it: the
-- customer on the link, or the team pressing Create on the opened basket.
CREATE FUNCTION public.orders_close_basket()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    UPDATE public.basket_links
       SET order_id = NEW.id, ordered_at = now()
     WHERE id = substr(NEW.idempotency_key, 8)::uuid
       AND tenant_id = NEW.tenant_id
       AND ordered_at IS NULL;
    RETURN NULL;
END;
$function$;

REVOKE ALL ON FUNCTION public.orders_close_basket() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER orders_close_basket
    AFTER INSERT ON public.orders
    FOR EACH ROW
    WHEN (NEW.idempotency_key ~ '^basket:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$')
    EXECUTE FUNCTION public.orders_close_basket();

-- The first and the latest time the customer opened the link.
CREATE FUNCTION public.basket_link_opened(p_tenant_id uuid, p_code text)
 RETURNS void
 LANGUAGE sql
 SET search_path TO 'public', 'pg_temp'
AS $function$
    UPDATE public.basket_links
       SET opened_at = coalesce(opened_at, now()), last_opened_at = now()
     WHERE code = p_code AND tenant_id = p_tenant_id AND expires_at > now();
$function$;

REVOKE ALL ON FUNCTION public.basket_link_opened(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.basket_link_opened(uuid, text) TO service_role;

-- Names and phones of baskets nobody ordered are not kept for ever.
SELECT cron.schedule(
    'prune-basket-links',
    '52 3 * * *',
    $$DELETE FROM public.basket_links WHERE sent_at < now() - interval '30 days'$$
);
