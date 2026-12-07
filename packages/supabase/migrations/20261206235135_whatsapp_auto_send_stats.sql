-- Orders-page WhatsApp panel (7 Dec 2026): last N days of a shop's automatic
-- WhatsApp, per message: how many went out, and how many of those orders were
-- confirmed after it and before the next automatic message to the same order.
-- Called only by the platform's /api/settings/auto-send/stats with the
-- caller's own shop (service role), so no other role may run it.
create or replace function public.whatsapp_auto_send_stats(_tenant_id uuid, _days integer default 30)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  with sends as (
    select l.order_uuid,
           l.created_at,
           case
             when l.payload->>'source' = 'dispatch-event' then 'confirmation'
             when l.payload->>'source' = 'auto_follow_up'
                  and l.payload->>'templateType' in ('reminder', 'discount') then l.payload->>'templateType'
             when l.payload->>'source' = 'prime-failed-notice' then 'delivery_failed'
           end as kind
      from whatsapp_logs l
     where l.tenant_id = _tenant_id
       and l.direction = 'outbound'
       and l.status = 'sent'
       and l.created_at >= now() - make_interval(days => greatest(1, least(coalesce(_days, 30), 90)))
       and l.payload->>'source' in ('dispatch-event', 'auto_follow_up', 'prime-failed-notice')
       and l.order_uuid is not null
  ),
  ordered as (
    select s.kind,
           s.order_uuid,
           s.created_at,
           lead(s.created_at) over (partition by s.order_uuid order by s.created_at) as next_at
      from sends s
     where s.kind is not null
  ),
  scored as (
    select o.kind,
           exists (
             select 1
               from order_status_history h
              where h.order_id = o.order_uuid
                and h.tenant_id = _tenant_id
                and h.to_status = 'confirmed'
                and h.changed_at > o.created_at
                and (o.next_at is null or h.changed_at < o.next_at)
           ) as confirmed
      from ordered o
  )
  select coalesce(jsonb_object_agg(t.kind, jsonb_build_object('sent', t.sent, 'confirmed', t.confirmed)), '{}'::jsonb)
    from (
      select kind, count(*)::int as sent, count(*) filter (where confirmed)::int as confirmed
        from scored
       group by kind
    ) t;
$$;

revoke all on function public.whatsapp_auto_send_stats(uuid, integer) from public, anon, authenticated;
grant execute on function public.whatsapp_auto_send_stats(uuid, integer) to service_role;
