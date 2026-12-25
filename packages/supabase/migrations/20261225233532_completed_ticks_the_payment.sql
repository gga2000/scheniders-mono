-- «مكتمل» also means the money came (Ali, 2026-12-25).
--
-- In a shop with its own driver the owner presses «مكتمل» when the cash is in
-- hand, yet the order stayed on the "payment not checked" list until a second
-- press. The order now takes the payment tick as it becomes completed, whoever
-- or whatever completes it (one order, many at once, the till, the assistant).
--
-- A Prime shop keeps the separate tick: there completed says nothing about
-- the courier's payment file. Prime = a linked shop, one that picked Prime for
-- its runs, or the demo store, whose Prime is played for it. Refunds and stock
-- taken out carry no customer's money, so they are left alone.
--
-- A tick that came with the completion leaves with it, so undo puts the order
-- back as it was; one put by hand before it stays.
--
-- SECURITY DEFINER because staff cannot read prime_connections. Orders completed
-- before today are not touched. The body is live's of today plus the two parts
-- marked "completed".

CREATE OR REPLACE FUNCTION public.orders_stamp_payment_checked()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_was_completed boolean := TG_OP = 'UPDATE' AND OLD.status IS NOT DISTINCT FROM 'completed';
  v_completed     boolean := NEW.status IS NOT DISTINCT FROM 'completed';
BEGIN
  -- completed: only when the caller says nothing about the tick itself.
  IF v_completed IS DISTINCT FROM v_was_completed
     AND (TG_OP = 'INSERT' OR NEW.is_reviewed IS NOT DISTINCT FROM OLD.is_reviewed)
     AND coalesce(NEW.is_reviewed, false) IS DISTINCT FROM v_completed
     AND NOT coalesce(NEW.is_return, false)
     AND NEW.take_kind IS NULL
     AND NOT EXISTS (SELECT 1 FROM public.prime_connections p WHERE p.tenant_id = NEW.tenant_id AND p.is_active)
     AND NOT EXISTS (SELECT 1 FROM public.app_settings s WHERE s.tenant_id = NEW.tenant_id AND s.key = 'dispatch' AND s.value ->> 'courier' = 'prime')
     AND NOT EXISTS (SELECT 1 FROM public.tenants t WHERE t.id = NEW.tenant_id AND t.is_demo)
  THEN
    IF v_completed THEN
      NEW.is_reviewed := true;
    -- completed, left again: the tick came with it or after it.
    ELSIF OLD.reviewed_at >= OLD.completed_at THEN
      NEW.is_reviewed := false;
    END IF;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF coalesce(NEW.is_reviewed, false) THEN
      NEW.reviewed_at := now();
      NEW.reviewed_by := auth.uid();
    ELSE
      NEW.reviewed_at := NULL;
      NEW.reviewed_by := NULL;
    END IF;
  ELSIF NEW.is_reviewed IS DISTINCT FROM OLD.is_reviewed THEN
    NEW.reviewed_at := CASE WHEN NEW.is_reviewed THEN now() END;
    NEW.reviewed_by := CASE WHEN NEW.is_reviewed THEN auth.uid() END;
  ELSE
    NEW.reviewed_at := OLD.reviewed_at;
    NEW.reviewed_by := OLD.reviewed_by;
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.orders_stamp_payment_checked() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.orders_stamp_payment_checked() TO service_role;
