-- «مكتمل» ticks the payment outside Prime (Ali, 25 Dec 2026).
-- The triggers, named as live names them: they run in name order.
CREATE TRIGGER trg_order_completed_at BEFORE INSERT OR UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.set_order_completed_at();
CREATE TRIGGER trg_orders_stamp_payment_checked BEFORE INSERT OR UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.orders_stamp_payment_checked();

INSERT INTO public.tenants VALUES
    ('00000000-0000-0000-0000-000000000001', false), -- its own driver
    ('00000000-0000-0000-0000-000000000002', false), -- Prime linked
    ('00000000-0000-0000-0000-000000000003', false), -- picked Prime, not linked
    ('00000000-0000-0000-0000-000000000004', true),  -- the demo store
    ('00000000-0000-0000-0000-000000000005', false); -- unlinked Prime, own driver now
INSERT INTO public.prime_connections VALUES ('00000000-0000-0000-0000-000000000002', true), ('00000000-0000-0000-0000-000000000005', false);
INSERT INTO public.app_settings VALUES
    ('00000000-0000-0000-0000-000000000003', 'dispatch', '{"courier": "prime"}'),
    ('00000000-0000-0000-0000-000000000005', 'dispatch', '{"courier": "other"}');

CREATE FUNCTION public.ticked(_id text) RETURNS boolean LANGUAGE sql AS $$ SELECT coalesce(is_reviewed, false) AND reviewed_at IS NOT NULL FROM public.orders WHERE id = _id $$;

INSERT INTO public.orders (id, tenant_id, status) SELECT 's' || n, ('00000000-0000-0000-0000-00000000000' || n)::uuid, 'delivered' FROM generate_series(1, 5) n;

-- 1. Staff complete an order: own driver ticks, Prime does not, and who pressed is kept.
DO $$
BEGIN
    ASSERT NOT public.ticked('s1'), 'delivered alone says nothing of the money';
    PERFORM set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000aa', true);
    SET LOCAL ROLE authenticated;
    UPDATE public.orders SET status = 'completed';
    RESET ROLE;
    ASSERT public.ticked('s1'), 'own driver: completed ticks the payment';
    ASSERT (SELECT reviewed_by FROM public.orders WHERE id = 's1') = '00000000-0000-0000-0000-0000000000aa', 'who completed it is who checked it';
    ASSERT NOT public.ticked('s2'), 'a linked Prime keeps the separate tick';
    ASSERT NOT public.ticked('s3'), 'so does a shop that ships with Prime';
    ASSERT NOT public.ticked('s4'), 'so does the demo store';
    ASSERT public.ticked('s5'), 'a Prime link that was taken off is no Prime';
END $$;

-- 2. Undo takes the tick back; completing again puts it back.
DO $$
BEGIN
    UPDATE public.orders SET status = 'delivered' WHERE id = 's1';
    ASSERT NOT public.ticked('s1') AND (SELECT reviewed_by IS NULL FROM public.orders WHERE id = 's1'), 'the tick leaves with the completion';
    UPDATE public.orders SET status = 'completed' WHERE id = 's1';
    ASSERT public.ticked('s1'), 'and comes back with it';
END $$;

-- 3. A tick put by hand before the completion outlives it.
INSERT INTO public.orders (id, tenant_id, status) VALUES ('hand', '00000000-0000-0000-0000-000000000001', 'delivered');
UPDATE public.orders SET is_reviewed = true WHERE id = 'hand';
UPDATE public.orders SET status = 'completed' WHERE id = 'hand';
UPDATE public.orders SET status = 'delivered' WHERE id = 'hand';
DO $$ BEGIN ASSERT public.ticked('hand'), 'a hand tick stays'; END $$;

-- 4. Taken off by hand it stays off, while the order is saved again too.
UPDATE public.orders SET is_reviewed = false WHERE id = 's1';
UPDATE public.orders SET status = 'completed' WHERE id = 's1';
DO $$ BEGIN ASSERT NOT public.ticked('s1'), 'only becoming completed ticks it'; END $$;

-- 5. A Prime shop's hand tick is never taken by a status change.
UPDATE public.orders SET is_reviewed = true WHERE id = 's2';
UPDATE public.orders SET status = 'delivered' WHERE id = 's2';
DO $$ BEGIN ASSERT public.ticked('s2'), 'Prime: the tick is the staff''s alone'; END $$;

-- 6. Made completed (a sale in the shop); refunds and stock taken out are left alone.
--    By the server, whose calls carry no person.
DO $$
BEGIN
    SET LOCAL ROLE service_role;
    INSERT INTO public.orders (id, tenant_id, status, is_return, take_kind) VALUES
        ('sale',   '00000000-0000-0000-0000-000000000001', 'completed', false, NULL),
        ('refund', '00000000-0000-0000-0000-000000000001', 'completed', true,  NULL),
        ('take',   '00000000-0000-0000-0000-000000000001', 'completed', false, 'free'),
        ('prime',  '00000000-0000-0000-0000-000000000002', 'completed', false, NULL);
    RESET ROLE;
    ASSERT public.ticked('sale'), 'a sale made completed is paid';
    ASSERT NOT public.ticked('refund') AND NOT public.ticked('take') AND NOT public.ticked('prime'), 'nothing else is';
END $$;

-- 7. Nobody but the server can call it.
DO $$
BEGIN
    ASSERT NOT has_function_privilege('authenticated', 'public.orders_stamp_payment_checked()', 'EXECUTE');
    ASSERT NOT has_function_privilege('anon', 'public.orders_stamp_payment_checked()', 'EXECUTE');
END $$;
