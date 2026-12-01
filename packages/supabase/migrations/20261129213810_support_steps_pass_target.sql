-- Security week (29 Nov), B-08 and B-01: each support step passes the target
-- its request id is for (20261129190803), and support_case_add_note checks
-- its caller.
--
--   support_staff_start    the shop
--   support_staff_reply    the case
--   support_case_add_note  the case
--   support_task_log       the task
--   support_log_shop_call  the shop
-- support_notice_post has no target and is unchanged.
--
-- support_case_add_note is SECURITY DEFINER and had no caller check (B-01);
-- it now refuses anything but the service role, as the console calls it.
-- The others are SECURITY INVOKER: only the service role may execute them.
--
-- Each body is the newest in the migrations (checked equal to live by md5 on
-- 29 Nov) with its begin call changed. Grants are stated again.

CREATE OR REPLACE FUNCTION public.support_case_add_note(
    p_case_id uuid,
    p_admin_id uuid,
    p_admin_name text,
    p_body text,
    p_request_id uuid default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_repeat jsonb;
    v_tenant uuid;
    v_body text := btrim(coalesce(p_body, ''));
    v_id uuid;
begin
    if auth.role() is distinct from 'service_role' then
        raise exception 'support_case_add_note is service-role only' using errcode = '42501';
    end if;
    v_repeat := public.support_request_begin(p_request_id, 'note', p_admin_id, p_case_id);
    if v_repeat is not null then
        return v_repeat;
    end if;

    if char_length(v_body) not between 1 and 2000 then
        raise exception 'support_note_bad_body' using errcode = 'P0001';
    end if;

    select c.tenant_id into v_tenant from public.support_cases c where c.id = p_case_id;
    if not found then
        raise exception 'support_case_not_found' using errcode = 'P0001';
    end if;

    insert into public.support_case_notes (case_id, tenant_id, kind, admin_id, admin_name, body)
    values (p_case_id, v_tenant, 'note', p_admin_id, p_admin_name, v_body)
    returning id into v_id;

    return public.support_request_finish(p_request_id, jsonb_build_object('id', v_id, 'tenant_id', v_tenant));
end;
$$;

CREATE OR REPLACE FUNCTION public.support_staff_start(
    p_tenant_id uuid,
    p_admin_id uuid,
    p_admin_name text,
    p_body text,
    p_request_id uuid default null
) returns jsonb
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
    v_repeat jsonb;
    v_owner_id uuid;
    v_owner_name text;
    v_case_id uuid;
    v_new boolean := false;
BEGIN
    v_repeat := public.support_request_begin(p_request_id, 'start', p_admin_id, p_tenant_id);
    if v_repeat is not null then
        return v_repeat;
    end if;

    IF btrim(coalesce(p_body, '')) = '' THEN
        RAISE EXCEPTION 'support_empty_message' USING errcode = 'P0001';
    END IF;

    PERFORM 1 FROM public.tenants t WHERE t.id = p_tenant_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'support_shop_not_found' USING errcode = 'P0001';
    END IF;

    SELECT o.user_id, o.name INTO v_owner_id, v_owner_name FROM public.support_shop_owner(p_tenant_id) o;
    IF v_owner_id IS NULL THEN
        RAISE EXCEPTION 'support_shop_has_nobody' USING errcode = 'P0001';
    END IF;

    -- The owner already has a conversation open: write in it.
    SELECT c.id INTO v_case_id
    FROM public.support_cases c
    WHERE c.tenant_id = p_tenant_id AND c.opened_by = v_owner_id AND c.status <> 'solved'
    FOR UPDATE;

    IF v_case_id IS NULL THEN
        BEGIN
            INSERT INTO public.support_cases
                (tenant_id, opened_by, opened_by_name, status, started_by, owner_admin_id, owner_name, last_sender_kind)
            VALUES
                (p_tenant_id, v_owner_id, v_owner_name, 'waiting_merchant', 'staff', p_admin_id, p_admin_name, 'staff')
            RETURNING id INTO v_case_id;
            v_new := true;
        EXCEPTION WHEN unique_violation THEN
            -- The merchant pressed Help at the same moment: write in that conversation.
            SELECT c.id INTO STRICT v_case_id
            FROM public.support_cases c
            WHERE c.tenant_id = p_tenant_id AND c.opened_by = v_owner_id AND c.status <> 'solved'
            FOR UPDATE;
        END;
    END IF;

    return public.support_request_finish(p_request_id, public.support_staff_reply(v_case_id, p_admin_id, p_admin_name, p_body)
        || jsonb_build_object('started', v_new));
END;
$$;

CREATE OR REPLACE FUNCTION public.support_staff_reply(
    p_case_id uuid,
    p_admin_id uuid,
    p_admin_name text,
    p_body text,
    p_request_id uuid default null
) returns jsonb
language plpgsql
set search_path = ''
as $$
declare
    v_repeat jsonb;
    v_case public.support_cases;
    v_message_id uuid;
    v_now timestamptz := clock_timestamp();
    v_body text := btrim(coalesce(p_body, ''));
begin
    v_repeat := public.support_request_begin(p_request_id, 'reply', p_admin_id, p_case_id);
    if v_repeat is not null then
        return v_repeat;
    end if;

    if v_body = '' then
        raise exception 'support_empty_message' using errcode = 'P0001';
    end if;

    select * into v_case from public.support_cases c where c.id = p_case_id for update;
    if not found then
        raise exception 'support_case_not_found' using errcode = 'P0001';
    end if;
    if v_case.status = 'solved' then
        raise exception 'support_case_solved' using errcode = 'P0001';
    end if;

    insert into public.support_messages (case_id, tenant_id, sender_kind, sender_id, sender_name, body, created_at)
    values (v_case.id, v_case.tenant_id, 'staff', p_admin_id, p_admin_name, v_body, v_now)
    returning id into v_message_id;

    update public.support_cases c
    set status = 'waiting_merchant',
        waiting_since = null,
        first_reply_at = coalesce(c.first_reply_at, v_now),
        -- Whoever answers first owns the case until someone takes it over.
        owner_name = case when c.owner_admin_id is null then p_admin_name else c.owner_name end,
        owner_admin_id = coalesce(c.owner_admin_id, p_admin_id),
        last_message_at = v_now,
        last_message_preview = left(v_body, 140),
        last_sender_kind = 'staff',
        updated_at = v_now
    where c.id = v_case.id;

    -- Tell the merchant in their notification bell (and by push if they allow it).
    insert into public.notifications
        (tenant_id, type, category, audience, recipient_id, actor_name, entity_type, entity_id, payload, priority, group_key)
    values
        (v_case.tenant_id, 'support.reply', 'support', 'user', v_case.opened_by, 'دعم شنايدر',
         'support_case', v_case.id, jsonb_build_object('preview', left(v_body, 140)), 'high',
         'support.reply:' || v_case.id::text);

    return public.support_request_finish(p_request_id, jsonb_build_object('case_id', v_case.id, 'message_id', v_message_id, 'tenant_id', v_case.tenant_id));
end;
$$;

CREATE OR REPLACE FUNCTION public.support_task_log(
    p_task_id uuid,
    p_admin_id uuid,
    p_admin_name text,
    p_outcome text,
    p_note text,
    p_actor_email text DEFAULT NULL,
    p_request_id uuid default null
) returns jsonb
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
    v_repeat jsonb;
    v_task public.support_tasks;
    v_now timestamptz := clock_timestamp();
BEGIN
    v_repeat := public.support_request_begin(p_request_id, 'task_log', p_admin_id, p_task_id);
    if v_repeat is not null then
        return v_repeat;
    end if;

    IF p_outcome NOT IN ('done', 'no_answer', 'later') THEN
        RAISE EXCEPTION 'support_bad_outcome' USING errcode = 'P0001';
    END IF;

    SELECT * INTO v_task FROM public.support_tasks t WHERE t.id = p_task_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'support_task_not_found' USING errcode = 'P0001';
    END IF;
    IF v_task.done_at IS NOT NULL THEN
        RAISE EXCEPTION 'support_task_already_done' USING errcode = 'P0001';
    END IF;

    INSERT INTO public.support_calls (tenant_id, task_id, admin_id, admin_name, outcome, note, created_at)
    VALUES (v_task.tenant_id, v_task.id, p_admin_id, left(p_admin_name, 120), p_outcome,
            left(btrim(coalesce(p_note, '')), 500), v_now);

    UPDATE public.support_tasks t
    SET attempts = t.attempts + 1,
        done_at = CASE WHEN p_outcome = 'done' THEN v_now END,
        done_by = CASE WHEN p_outcome = 'done' THEN p_admin_id END,
        due_at = CASE p_outcome
                     WHEN 'no_answer' THEN v_now + interval '3 hours'
                     WHEN 'later' THEN v_now + interval '1 day'
                     ELSE t.due_at
                 END
    WHERE t.id = v_task.id;

    INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, tenant_id, action, details)
    VALUES (p_admin_id, p_actor_email, v_task.tenant_id, 'support_task_logged',
            jsonb_build_object('task_id', v_task.id, 'outcome', p_outcome));

    return public.support_request_finish(p_request_id, jsonb_build_object('task_id', v_task.id, 'tenant_id', v_task.tenant_id));
END;
$$;

CREATE OR REPLACE FUNCTION public.support_log_shop_call(
    p_tenant_id uuid,
    p_admin_id uuid,
    p_admin_name text,
    p_outcome text,
    p_note text,
    p_actor_email text DEFAULT NULL,
    p_request_id uuid default null
) returns jsonb
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
    v_repeat jsonb;
    v_call public.support_calls;
BEGIN
    v_repeat := public.support_request_begin(p_request_id, 'shop_call', p_admin_id, p_tenant_id);
    if v_repeat is not null then
        return v_repeat;
    end if;

    IF p_outcome IS NULL OR p_outcome NOT IN ('done', 'no_answer', 'later') THEN
        RAISE EXCEPTION 'support_bad_outcome' USING errcode = 'P0001';
    END IF;
    IF nullif(btrim(coalesce(p_admin_name, '')), '') IS NULL THEN
        RAISE EXCEPTION 'support_empty_name' USING errcode = 'P0001';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.tenants t WHERE t.id = p_tenant_id) THEN
        RAISE EXCEPTION 'support_shop_not_found' USING errcode = 'P0001';
    END IF;

    INSERT INTO public.support_calls (tenant_id, task_id, admin_id, admin_name, outcome, note, created_at)
    VALUES (p_tenant_id, NULL, p_admin_id, left(btrim(p_admin_name), 120), p_outcome,
            left(btrim(coalesce(p_note, '')), 500), clock_timestamp())
    RETURNING * INTO v_call;

    INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, tenant_id, action, details)
    VALUES (p_admin_id, p_actor_email, v_call.tenant_id, 'support_task_logged',
            jsonb_build_object('task_id', NULL, 'call_id', v_call.id, 'outcome', v_call.outcome));

    return public.support_request_finish(p_request_id, jsonb_build_object(
        'call_id', v_call.id,
        'tenant_id', v_call.tenant_id,
        'outcome', v_call.outcome,
        'created_at', v_call.created_at
    ));
END;
$$;

revoke all on function public.support_case_add_note(uuid, uuid, text, text, uuid) from public, anon, authenticated;
grant execute on function public.support_case_add_note(uuid, uuid, text, text, uuid) to service_role;
revoke all on function public.support_staff_start(uuid, uuid, text, text, uuid) from public, anon, authenticated;
grant execute on function public.support_staff_start(uuid, uuid, text, text, uuid) to service_role;
revoke all on function public.support_staff_reply(uuid, uuid, text, text, uuid) from public, anon, authenticated;
grant execute on function public.support_staff_reply(uuid, uuid, text, text, uuid) to service_role;
revoke all on function public.support_task_log(uuid, uuid, text, text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.support_task_log(uuid, uuid, text, text, text, text, uuid) to service_role;
revoke all on function public.support_log_shop_call(uuid, uuid, text, text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.support_log_shop_call(uuid, uuid, text, text, text, text, uuid) to service_role;
