-- «اطلبوا سوا»: one basket several people fill, each from their own phone
-- (<store>/g/<code>). One delivery, and one person pays at the door.
--
-- What a person adds is their own phone's cart: the store saves it here every
-- time it changes (apps/storefront/lib/group-basket.ts). No price is saved:
-- the page and the order both read the catalogue.
--
-- The basket lives 3 days from its last change and makes one order at most.
-- That order carries the key «group:<basket>:<person>:<version>», and the
-- trigger on orders ties the two in the order's own transaction. When the
-- basket was ordered already, or changed since whoever orders it saw it, the
-- whole order is stopped: nothing is ordered twice, and nothing that somebody
-- added in the last second is left out.

CREATE TABLE public.group_baskets (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id   uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    -- The page's only secret: 10 characters of 31, without the look-alikes.
    code        text NOT NULL UNIQUE CHECK (code ~ '^[2-9a-hjkmnp-z]{10}$'),
    -- Whose basket it is called, also after they left it.
    owner_name  text NOT NULL CHECK (char_length(owner_name) BETWEEN 1 AND 40),
    -- One more with every change to who is in it and what they added.
    version     integer NOT NULL DEFAULT 0,
    created_at  timestamptz NOT NULL DEFAULT now(),
    expires_at  timestamptz NOT NULL DEFAULT now() + interval '3 days',
    order_id    uuid REFERENCES public.orders(id) ON DELETE SET NULL,
    ordered_at  timestamptz,
    -- Which of its people ordered it.
    ordered_by  uuid
);

CREATE TABLE public.group_basket_people (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    basket_id   uuid NOT NULL REFERENCES public.group_baskets(id) ON DELETE CASCADE,
    -- SHA-256 of the secret in that phone's cookie: whoever holds it changes this part.
    key_hash    text NOT NULL CHECK (key_hash ~ '^[0-9a-f]{64}$'),
    name        text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 40),
    items       jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(items) = 'array' AND pg_column_size(items) <= 32768),
    -- When that cart changed, counted by the phone: an older cart that arrives late is not saved.
    items_at    bigint NOT NULL DEFAULT 0,
    joined_at   timestamptz NOT NULL DEFAULT now(),
    UNIQUE (basket_id, key_hash)
);

COMMENT ON TABLE public.group_baskets IS
    'Baskets several shoppers fill together through one link. Only the store''s server reads and writes. Deleted 30 days after their time is over.';
COMMENT ON TABLE public.group_basket_people IS
    'Who is in a group basket and what each one added (their phone''s cart). Only the store''s server reads and writes.';

CREATE INDEX group_baskets_tenant_idx ON public.group_baskets (tenant_id);
CREATE INDEX group_baskets_expires_idx ON public.group_baskets (expires_at);
CREATE INDEX group_baskets_order_idx ON public.group_baskets (order_id) WHERE order_id IS NOT NULL;

ALTER TABLE public.group_baskets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_basket_people ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.group_baskets, public.group_basket_people FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.group_baskets, public.group_basket_people TO service_role;

-- Every change to its people counts up the basket, gives it 3 more days, and
-- is refused once the basket was ordered or its time is over. The update locks
-- the basket, so two changes, or a change and the order, never miss each other.
CREATE FUNCTION public.group_basket_people_changed()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _basket uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD.basket_id ELSE NEW.basket_id END;
BEGIN
    UPDATE public.group_baskets
       SET version = version + 1, expires_at = now() + interval '3 days'
     WHERE id = _basket AND ordered_at IS NULL AND expires_at > now();
    IF NOT FOUND THEN
        -- A basket that is deleted takes its people along.
        IF TG_OP = 'DELETE' AND NOT EXISTS (SELECT 1 FROM public.group_baskets WHERE id = _basket) THEN
            RETURN NULL;
        END IF;
        RAISE EXCEPTION 'group basket % was ordered or its time is over', _basket USING HINT = 'GROUP_BASKET_CLOSED';
    END IF;
    IF TG_OP = 'INSERT' AND (SELECT count(*) FROM public.group_basket_people WHERE basket_id = _basket) > 12 THEN
        RAISE EXCEPTION 'group basket % is full', _basket USING HINT = 'GROUP_BASKET_FULL';
    END IF;
    RETURN NULL;
END;
$function$;

REVOKE ALL ON FUNCTION public.group_basket_people_changed() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER group_basket_people_come_and_go
    AFTER INSERT OR DELETE ON public.group_basket_people
    FOR EACH ROW
    EXECUTE FUNCTION public.group_basket_people_changed();

-- The same cart sent again is no change.
CREATE TRIGGER group_basket_people_add
    AFTER UPDATE ON public.group_basket_people
    FOR EACH ROW
    WHEN ((NEW.name, NEW.items) IS DISTINCT FROM (OLD.name, OLD.items))
    EXECUTE FUNCTION public.group_basket_people_changed();

-- Ties the order to the basket it was made from, or stops it.
CREATE FUNCTION public.orders_close_group_basket()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _key text[] := string_to_array(NEW.idempotency_key, ':');
BEGIN
    UPDATE public.group_baskets
       SET order_id = NEW.id, ordered_at = now(), ordered_by = _key[3]::uuid
     WHERE id = _key[2]::uuid
       AND tenant_id = NEW.tenant_id
       AND version = _key[4]::integer
       AND ordered_at IS NULL;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'group basket % was ordered, or changed since it was shown', _key[2] USING HINT = 'GROUP_BASKET_CLOSED';
    END IF;
    RETURN NULL;
END;
$function$;

REVOKE ALL ON FUNCTION public.orders_close_group_basket() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER orders_close_group_basket
    AFTER INSERT ON public.orders
    FOR EACH ROW
    WHEN (NEW.idempotency_key ~ '^group(:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}){2}:[0-9]{1,9}$')
    EXECUTE FUNCTION public.orders_close_group_basket();

-- First names and tastes are not kept for ever.
SELECT cron.schedule(
    'prune-group-baskets',
    '56 3 * * *',
    $$DELETE FROM public.group_baskets WHERE expires_at < now() - interval '30 days'$$
);
