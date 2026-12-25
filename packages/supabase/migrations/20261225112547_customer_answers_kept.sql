-- Order path round 4: customers' answers that went missing.
--
-- D7. A cancel or confirm the customer pressed comes off once the order moves
--     to where it no longer matters, so moving back does not revive it.
-- D4. An address a customer sends back through their link marks the order and
--     rings the shop once.

-- 1 ---------------------------------------------------------------------------
-- "The customer wrote" is done once staff move the order (the bot's own moves
-- keep it: nobody has read it yet). A pressed cancel or confirm is done once
-- the order stands where it says nothing new (lib/orders/customer-reply-flags).
CREATE OR REPLACE FUNCTION public.orders_drop_read_reply()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  _kept text[] := NEW.attention_reasons;
BEGIN
  IF current_user = 'authenticated' THEN
    _kept := array_remove(_kept, 'reply_wrote');
  END IF;
  IF NEW.status NOT IN ('confirmed', 'in_transit', 'no_response', 'suspended') THEN
    _kept := array_remove(_kept, 'reply_wants_cancel');
  END IF;
  IF NEW.status NOT IN ('no_response', 'cancelled', 'suspended') THEN
    _kept := array_remove(_kept, 'reply_wants_confirm');
  END IF;
  IF _kept IS DISTINCT FROM NEW.attention_reasons THEN
    NEW.attention_reasons := _kept;
    NEW.needs_attention := COALESCE(cardinality(_kept), 0) > 0;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER trg_orders_drop_read_reply ON public.orders;
CREATE TRIGGER trg_orders_drop_read_reply
    BEFORE UPDATE OF status ON public.orders
    FOR EACH ROW
    WHEN (OLD.status IS DISTINCT FROM NEW.status
          AND NEW.attention_reasons && ARRAY['reply_wrote', 'reply_wants_cancel', 'reply_wants_confirm'])
    EXECUTE FUNCTION public.orders_drop_read_reply();

-- 2 ---------------------------------------------------------------------------
CREATE FUNCTION public.order_address_answered()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  _order record;
BEGIN
  UPDATE public.orders o
     SET needs_attention = true,
         attention_reasons = array_append(coalesce(o.attention_reasons, '{}'::text[]), 'reply_new_address')
   WHERE o.id = NEW.order_id
     AND o.tenant_id = NEW.tenant_id
     AND o.deleted_at IS NULL
     AND o.status IN ('confirmed', 'in_transit', 'return_pending')
     AND NOT ('reply_new_address' = ANY (coalesce(o.attention_reasons, '{}'::text[])))
  RETURNING o.id, o.order_id, o.customer_name, o.city INTO _order;
  -- Already marked: the customer only fixed what they wrote.
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  INSERT INTO public.notifications (
      tenant_id, type, category, audience, actor_name,
      entity_type, entity_id, entity_label, payload, priority, group_key
  ) VALUES (
      NEW.tenant_id, 'order.customer_reply', 'orders', 'tenant', 'Automation',
      'order', _order.id, '#' || _order.order_id,
      jsonb_build_object('customer', _order.customer_name, 'city', _order.city, 'reason', 'reply_new_address'),
      'high', 'order.customer_reply:reply_new_address:' || _order.id::text
  );
  RETURN NULL;
END;
$function$;
REVOKE ALL ON FUNCTION public.order_address_answered() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_order_address_answered
    AFTER UPDATE OF answered_at ON public.order_address_requests
    FOR EACH ROW
    WHEN (NEW.answered_at IS NOT NULL AND NEW.answered_at IS DISTINCT FROM OLD.answered_at)
    EXECUTE FUNCTION public.order_address_answered();
