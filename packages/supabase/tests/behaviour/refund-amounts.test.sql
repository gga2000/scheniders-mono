-- Behaviour test for public.orders_after_sale_amount_guard (security audit,
-- 24 Dec 2026): the courier pays the customer whatever price + delivery_fee is
-- below zero, so a signed-in browser can never make that amount up.
\set ON_ERROR_STOP 1
CREATE TRIGGER guard BEFORE INSERT OR UPDATE OF price, delivery_fee, is_return, is_replacement, original_order_id ON public.orders
    FOR EACH ROW EXECUTE FUNCTION public.orders_after_sale_amount_guard();

CREATE FUNCTION pg_temp.refused(p_sql text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE p_sql;
  EXCEPTION WHEN insufficient_privilege OR invalid_parameter_value THEN RETURN;
  END;
  RAISE EXCEPTION 'FAIL went through: %', p_sql;
END $$;

-- The server makes a sale of 50,000 and its refund.
INSERT INTO public.orders VALUES (1, 1, 50000, 5000);
INSERT INTO public.orders VALUES (2, 1, -20000, 0, true, false, 1), (3, 1, 0, 0, false, true, 1);
INSERT INTO public.after_sale_items VALUES (2, 1, 'back', 30000);

SELECT set_config('test.role', 'authenticated', false);
SELECT pg_temp.refused('INSERT INTO public.orders VALUES (10, 1, -5000000, 0, true)');
SELECT pg_temp.refused('INSERT INTO public.orders VALUES (10, 1, 0, 0, false, true)');
SELECT pg_temp.refused('INSERT INTO public.orders VALUES (10, 1, -1)');
SELECT pg_temp.refused('INSERT INTO public.orders VALUES (10, 1, 1000, -9000)');
SELECT pg_temp.refused('UPDATE public.orders SET delivery_fee = -9000000 WHERE id = 2');
SELECT pg_temp.refused('UPDATE public.orders SET delivery_fee = 20001 WHERE id = 2');
SELECT pg_temp.refused('UPDATE public.orders SET price = -30001 WHERE id = 2');
SELECT pg_temp.refused('UPDATE public.orders SET price = -50001 WHERE id = 3');
SELECT pg_temp.refused('UPDATE public.orders SET is_return = true WHERE id = 1');
SELECT pg_temp.refused('UPDATE public.orders SET original_order_id = 3 WHERE id = 2');
SELECT pg_temp.refused('UPDATE public.orders SET price = -1 WHERE id = 1');

-- Everyday work still goes through.
INSERT INTO public.orders VALUES (11, 1, 25000, 5000);
UPDATE public.orders SET price = 24000, delivery_fee = 0 WHERE id = 11;
UPDATE public.orders SET price = -30000, delivery_fee = 5000 WHERE id = 2;
UPDATE public.orders SET price = -40000 WHERE id = 3;
