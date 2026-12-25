-- A shopper reads the options (and the colours the merchant picked) of what is
-- on sale in an open shop, and nothing else; members still read only their own.
DO $$
DECLARE
  _seen integer[];
BEGIN
  SET LOCAL ROLE anon;
  SELECT array_agg(product_id ORDER BY product_id) INTO _seen FROM public.product_options;
  ASSERT _seen = ARRAY[1, 2], format('on sale in an open shop only, saw %s', _seen);
  ASSERT (SELECT values_metadata -> 0 ->> 'hex' FROM public.product_options WHERE product_id = 1) = '#efe2c6', 'with the colour the merchant picked';

  BEGIN
    INSERT INTO public.product_options VALUES (1, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'x', NULL);
    RAISE EXCEPTION 'a shopper wrote an option';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  UPDATE public.product_options SET name = 'x';
  ASSERT NOT FOUND, 'a shopper changes nothing';
  DELETE FROM public.product_options;
  ASSERT NOT FOUND, 'a shopper deletes nothing';

  SET LOCAL ROLE authenticated;
  ASSERT (SELECT bool_and(tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') AND count(*) = 4 FROM public.product_options), 'a member reads their own shop, hidden products too';
  RESET ROLE;
END $$;
