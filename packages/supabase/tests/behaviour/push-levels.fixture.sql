-- Fixture for push-levels: push_rings() reads Prime parcels only.
CREATE TABLE public.prime_shipments (order_id uuid NOT NULL, shipment_status text);
INSERT INTO public.prime_shipments (order_id) VALUES ('30000000-0000-4000-8000-0000000000a1');
INSERT INTO public.prime_shipments VALUES ('30000000-0000-4000-8000-0000000000a2', 'PART_DELIVERED');
