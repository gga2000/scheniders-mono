-- Security week (29 Nov), B-08 and B-01: a support request id belongs to
-- one step on one target, and the request helpers check their caller.
--
-- B-08: support_request_begin kept a request id with its step only. The same
-- id sent again for the same step on another case (a console bug, a copied
-- id) answered "repeat" with the first case's result, and nothing was
-- written for the second case. The id now keeps its target too (the case,
-- task or shop the step acts on), and a repeat for another target is
-- refused with support_request_reused, as another step already is. One id
-- stays one row (request_id is still the key): an id is one intent, never
-- reused for a second step or target. The notice step has no target.
-- Rows kept before this have no target (kept two days at most): such a row
-- still answers a retry of the same step for any target, as it did before,
-- so a step sent just before the deploy and retried just after is answered
-- as a repeat, not done twice or refused. 20261129190804 makes the callers
-- pass their target, so every row kept from then on has one (except a
-- notice's: that step has no target).
--
-- B-01: support_request_begin and support_request_finish are SECURITY
-- DEFINER and had no caller check; only the grants kept them to the service
-- role. Each now refuses any other caller (no job calls them; every caller
-- is a console step run as the service role).
--
-- support_request_begin gains a parameter (default null, so a caller not yet
-- passing a target still runs), so it is dropped and created again; the
-- plpgsql callers find it by name when they run. support_request_finish is
-- the newest body in the migrations (checked equal to live by md5 on 29 Nov)
-- with the check added. Grants are stated again.

alter table public.support_staff_requests add column if not exists target_id uuid;

comment on column public.support_staff_requests.target_id is
    'The case, task or shop the step acted on (none for a notice). A repeat for another target is refused.';

drop function public.support_request_begin(uuid, text, uuid);

-- Null: go ahead (no id, or the first call with this id). Otherwise the first
-- call's answer, marked as a repeat. A second call with the id waits on the
-- first's key until it commits; if the first failed, its key went with it
-- and the second does the step. The same id for another step or another
-- target is refused; a kept row with no target (kept before targets were
-- kept) matches any target of its step.
create function public.support_request_begin(
    p_request_id uuid,
    p_step text,
    p_admin_id uuid,
    p_target_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_kept public.support_staff_requests;
begin
    if auth.role() is distinct from 'service_role' then
        raise exception 'support_request_begin is service-role only' using errcode = '42501';
    end if;

    if p_request_id is null then
        return null;
    end if;

    insert into public.support_staff_requests (request_id, step, admin_id, target_id)
    values (p_request_id, p_step, p_admin_id, p_target_id)
    on conflict (request_id) do nothing;
    if found then
        -- Ids are only needed for a retry within minutes; keep two days.
        delete from public.support_staff_requests r where r.created_at < now() - interval '2 days';
        return null;
    end if;

    select * into v_kept from public.support_staff_requests r where r.request_id = p_request_id;
    if v_kept.step <> p_step
       or (v_kept.target_id is not null and v_kept.target_id is distinct from p_target_id) then
        raise exception 'support_request_reused' using errcode = 'P0001';
    end if;
    return coalesce(v_kept.result, '{}'::jsonb) || jsonb_build_object('repeat', true);
end;
$$;

create or replace function public.support_request_finish(p_request_id uuid, p_result jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
    if auth.role() is distinct from 'service_role' then
        raise exception 'support_request_finish is service-role only' using errcode = '42501';
    end if;
    if p_request_id is not null then
        update public.support_staff_requests r set result = p_result where r.request_id = p_request_id;
    end if;
    return p_result;
end;
$$;

revoke all on function public.support_request_begin(uuid, text, uuid, uuid) from public, anon, authenticated;
grant execute on function public.support_request_begin(uuid, text, uuid, uuid) to service_role;
revoke all on function public.support_request_finish(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.support_request_finish(uuid, jsonb) to service_role;
