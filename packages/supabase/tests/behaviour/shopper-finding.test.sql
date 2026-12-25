-- Shoppers read only answered, shown questions and never a phone number; a
-- shop reads and changes only its own; every message rings the bell once.
DO $$
DECLARE
    v_shop  uuid := '00000000-0000-4000-8000-00000000000a';
    v_other uuid := '00000000-0000-4000-8000-00000000000b';
    v_mine  uuid := '00000000-0000-4000-8000-0000000000d1';
    v_their uuid := '00000000-0000-4000-8000-0000000000d2';
    v_n     int;
    v_sql   text;
BEGIN
    INSERT INTO tenants VALUES (v_shop, 'active'), (v_other, 'active');
    INSERT INTO products VALUES (v_mine, v_shop, 'Watch'), (v_their, v_other, 'Ring');

    -- Another shop's product is refused.
    FOREACH v_sql IN ARRAY ARRAY[
        format('INSERT INTO product_questions (tenant_id, product_id, question) VALUES (%L, %L, ''hi there'')', v_shop, v_their),
        format('INSERT INTO store_ad_products (tenant_id, product_id, position) VALUES (%L, %L, 0)', v_shop, v_their)
    ] LOOP
        BEGIN
            EXECUTE v_sql;
            RAISE EXCEPTION 'took another shop''s product: %', v_sql;
        EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    END LOOP;

    INSERT INTO product_questions (tenant_id, product_id, question, phone, answer, is_public) VALUES
        (v_shop, v_mine, 'Is it waterproof', '07701234567', NULL, false),
        (v_shop, v_mine, 'Does it glow', '07701234567', 'Yes', true),
        (v_shop, v_mine, 'Private one', '07701234567', 'Yes', false),
        (v_other, v_their, 'Is it gold', NULL, 'Yes', true);
    INSERT INTO product_wishes (tenant_id, wanted, phone) VALUES (v_shop, 'red watch', '07701234567'), (v_other, 'ring', NULL);
    INSERT INTO store_ad_products (tenant_id, product_id, position) VALUES (v_shop, v_mine, 0), (v_other, v_their, 0);

    SELECT count(*) INTO v_n FROM notifications
        WHERE tenant_id = v_shop AND type = 'customer.question_asked' AND entity_id = v_mine AND entity_label = 'Watch';
    ASSERT v_n = 3, 'one bell line for each question';
    ASSERT (SELECT payload ->> 'preview' = 'red watch' FROM notifications WHERE tenant_id = v_shop AND type = 'customer.wish_left'),
        'a wish rings the bell';
    ASSERT NOT EXISTS (SELECT 1 FROM notifications WHERE payload::text LIKE '%0770%'), 'no phone in a bell line';

    BEGIN
        UPDATE product_questions SET is_public = true WHERE answer IS NULL;
        RAISE EXCEPTION 'an unanswered question was shown';
    EXCEPTION WHEN check_violation THEN NULL; END;

    -- A shopper.
    SET LOCAL ROLE anon;
    ASSERT (SELECT count(*) = 2 AND bool_and(is_public) FROM (SELECT is_public FROM product_questions) q), 'shoppers see shown answers only';
    FOREACH v_sql IN ARRAY ARRAY[
        'SELECT phone FROM product_questions',
        'SELECT wanted FROM product_wishes',
        format('INSERT INTO product_wishes (tenant_id, wanted) VALUES (%L, ''spam'')', v_shop),
        format('INSERT INTO product_questions (tenant_id, product_id, question) VALUES (%L, %L, ''spam'')', v_shop, v_mine),
        format('INSERT INTO store_ad_products (tenant_id, product_id, position) VALUES (%L, %L, 1)', v_shop, v_mine),
        'UPDATE product_questions SET answer = ''x''',
        'DELETE FROM product_questions'
    ] LOOP
        BEGIN
            EXECUTE v_sql;
            RAISE EXCEPTION 'a shopper could: %', v_sql;
        EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    END LOOP;
    ASSERT (SELECT count(*) = 2 FROM store_ad_products), 'shoppers read the ads shelf';
    RESET ROLE;

    -- A closed shop shows nothing.
    UPDATE tenants SET status = 'suspended' WHERE id = v_other;
    SET LOCAL ROLE anon;
    ASSERT (SELECT count(*) = 1 FROM store_ad_products) AND (SELECT count(id) = 1 FROM product_questions), 'a shop on hold shows nothing';
    RESET ROLE;

    -- Staff without the products right: read their own shop, change nothing.
    PERFORM set_config('test.shop', v_shop::text, true), set_config('test.right', 'orders.view', true);
    SET LOCAL ROLE authenticated;
    ASSERT (SELECT count(*) = 3 AND bool_and(tenant_id = v_shop) FROM product_questions), 'staff read only their shop';
    ASSERT (SELECT count(*) = 1 FROM product_wishes), 'staff read only their requests';
    UPDATE product_questions SET answer = 'x';
    GET DIAGNOSTICS v_n = ROW_COUNT;
    ASSERT v_n = 0, 'no products right, no answer';
    DELETE FROM product_wishes;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    ASSERT v_n = 0, 'no products right, no delete';

    -- With the right: their own shop only, and never the shopper's words.
    PERFORM set_config('test.right', 'products.edit', true);
    UPDATE product_questions SET answer = 'No', is_public = true, answered_at = now();
    GET DIAGNOSTICS v_n = ROW_COUNT;
    ASSERT v_n = 3, 'an editor answers their shop''s questions';
    UPDATE product_wishes SET handled_at = now();
    GET DIAGNOSTICS v_n = ROW_COUNT;
    ASSERT v_n = 1, 'an editor closes their shop''s requests';
    BEGIN
        UPDATE product_questions SET question = 'changed';
        RAISE EXCEPTION 'an editor rewrote a shopper''s question';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    DELETE FROM product_questions;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    ASSERT v_n = 3, 'an editor deletes only their shop''s';
    RESET ROLE;
    ASSERT (SELECT count(*) = 1 FROM product_questions), 'the other shop kept its question';
END $$;
