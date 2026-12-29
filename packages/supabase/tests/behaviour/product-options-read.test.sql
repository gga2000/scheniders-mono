-- A shopper reads the options of a product they can open, and of no other;
-- they change nothing. A member still sees their own hidden product's options.
DO $$
DECLARE
    v_shop   uuid := '00000000-0000-4000-8000-00000000000a';
    v_closed uuid := '00000000-0000-4000-8000-00000000000b';
    v_n      int;
BEGIN
    INSERT INTO tenants VALUES (v_shop, 'active'), (v_closed, 'suspended');
    INSERT INTO products (id, tenant_id, name, is_visible, is_archived, is_supply) VALUES
        ('00000000-0000-4000-8000-0000000000d1', v_shop, 'Fridge', true, false, false),
        ('00000000-0000-4000-8000-0000000000d2', v_shop, 'Hidden', false, false, false),
        ('00000000-0000-4000-8000-0000000000d3', v_shop, 'Old', true, true, false),
        ('00000000-0000-4000-8000-0000000000d4', v_shop, 'Tape', true, false, true),
        ('00000000-0000-4000-8000-0000000000d5', v_closed, 'Closed shop', true, false, false);
    INSERT INTO product_options (tenant_id, product_id, name, option_type, "values")
        SELECT tenant_id, id, name, 'size', '["380 L"]' FROM products;
    -- A row that names another shop's product is nobody's.
    INSERT INTO product_options (tenant_id, product_id, name) VALUES (v_closed, '00000000-0000-4000-8000-0000000000d1', 'Stray');

    SET LOCAL ROLE anon;
    ASSERT (SELECT array_agg(name) = ARRAY['Fridge'] FROM product_options), 'shoppers read the options of a product they can open, and no other';
    UPDATE product_options SET name = 'x';
    GET DIAGNOSTICS v_n = ROW_COUNT;
    ASSERT v_n = 0, 'a shopper changed an option';
    BEGIN
        INSERT INTO product_options (tenant_id, product_id, name) VALUES (v_shop, '00000000-0000-4000-8000-0000000000d1', 'spam');
        RAISE EXCEPTION 'a shopper added an option';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    RESET ROLE;

    PERFORM set_config('test.shop', v_shop::text, true);
    SET LOCAL ROLE authenticated;
    ASSERT (SELECT count(*) = 4 FROM product_options), 'a member reads all of their own shop''s options';
    RESET ROLE;
END $$;
