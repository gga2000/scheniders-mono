-- A person removed from a shop, or switched off, can no longer touch its team
-- chats; two links refuse another shop's rows; a new table is never open.
DO $$
DECLARE
    v_shop  uuid := '00000000-0000-4000-8000-00000000000a';
    v_other uuid := '00000000-0000-4000-8000-00000000000b';
    v_owner uuid := '00000000-0000-4000-8000-0000000000a1';
    v_conv  uuid := '00000000-0000-4000-8000-0000000000c1';
    v_mine  uuid := '00000000-0000-4000-8000-0000000000d1';
    v_their uuid := '00000000-0000-4000-8000-0000000000d2';
    v_way   text;
BEGIN
    INSERT INTO user_profiles VALUES (v_owner);
    INSERT INTO tenant_members VALUES (v_shop, v_owner);
    INSERT INTO chat_conversations VALUES (v_conv, v_shop, 'group');
    INSERT INTO chat_members VALUES (v_conv, v_owner, 'owner', NULL), (v_conv, gen_random_uuid(), 'owner', NULL);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner)::text, true);

    FOREACH v_way IN ARRAY ARRAY['removed', 'switched off'] LOOP
        IF v_way = 'removed' THEN UPDATE tenant_members SET status = 'suspended';
        ELSE UPDATE tenant_members SET status = 'active'; UPDATE user_profiles SET is_active = false; END IF;

        BEGIN
            PERFORM chat_delete_conversation(v_conv);
            RAISE EXCEPTION '% owner deleted the chat', v_way;
        EXCEPTION WHEN insufficient_privilege THEN NULL; END;
        BEGIN
            PERFORM chat_leave_conversation(v_conv);
            RAISE EXCEPTION '% owner changed the chat', v_way;
        EXCEPTION WHEN insufficient_privilege THEN NULL; END;
        PERFORM chat_mark_read(v_conv);
        ASSERT (SELECT count(*) = 2 AND count(last_read_at) = 0 FROM chat_members), v_way || ': chat rows changed';
    END LOOP;

    UPDATE user_profiles SET is_active = true;
    PERFORM chat_mark_read(v_conv);
    ASSERT (SELECT count(last_read_at) = 1 FROM chat_members), 'a current member marks read';
    PERFORM chat_leave_conversation(v_conv);
    ASSERT (SELECT count(*) = 1 FROM chat_members), 'a current member leaves';
    INSERT INTO chat_members VALUES (v_conv, v_owner, 'owner', NULL);
    PERFORM chat_delete_conversation(v_conv);
    ASSERT NOT EXISTS (SELECT 1 FROM chat_conversations), 'a current owner deletes';

    INSERT INTO categories VALUES (v_mine, v_shop), (v_their, v_other);
    INSERT INTO booking_staff VALUES (v_mine, v_shop), (v_their, v_other);
    INSERT INTO products VALUES (v_mine, v_shop, v_mine);
    INSERT INTO bookings VALUES (v_mine, v_shop, v_mine);
    BEGIN
        UPDATE products SET box_category_id = v_their;
        RAISE EXCEPTION 'box took another shop''s category';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    BEGIN
        UPDATE bookings SET staff_id = v_their;
        RAISE EXCEPTION 'booking took another shop''s staff';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;

    CREATE TABLE public.forgot_rls (id int);
    CREATE TABLE public.forgot_rls_copy AS SELECT 1 AS id;
    ASSERT (SELECT bool_and(relrowsecurity) FROM pg_class WHERE relname IN ('forgot_rls', 'forgot_rls_copy')),
        'a new table is closed even when its migration forgets';
END $$;

-- With no signed-in person behind the call, the service role changes nothing.
BEGIN;
INSERT INTO chat_conversations VALUES ('00000000-0000-4000-8000-0000000000c2', '00000000-0000-4000-8000-00000000000a', 'group');
INSERT INTO chat_members VALUES ('00000000-0000-4000-8000-0000000000c2', '00000000-0000-4000-8000-0000000000a1', 'owner', NULL);
GRANT USAGE ON SCHEMA auth TO service_role;
SELECT set_config('request.jwt.claims', '{"role":"service_role"}', true);
SET LOCAL ROLE service_role;
DO $$
BEGIN
    PERFORM chat_mark_read('00000000-0000-4000-8000-0000000000c2');
    PERFORM chat_leave_conversation('00000000-0000-4000-8000-0000000000c2');
    BEGIN
        PERFORM chat_delete_conversation('00000000-0000-4000-8000-0000000000c2');
        RAISE EXCEPTION 'deleted a chat with nobody signed in';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    BEGIN
        PERFORM set_team_member_active('00000000-0000-4000-8000-0000000000a1', false);
        RAISE EXCEPTION 'switched a person off with nobody signed in';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
DO $$ BEGIN
    ASSERT (SELECT count(*) = 1 AND count(last_read_at) = 0 FROM chat_members
             WHERE conversation_id = '00000000-0000-4000-8000-0000000000c2'), 'the chat changed';
END $$;
ROLLBACK;
