-- The Realtime service does not run here. Its tables and helpers do, because
-- migrations put policies and triggers on them.
create table if not exists realtime.messages (id uuid default gen_random_uuid() not null, topic text not null, extension text not null, payload jsonb, event text, private boolean default false, updated_at timestamp default now() not null, inserted_at timestamp default now() not null, binary_payload bytea, primary key(id, inserted_at)) partition by range (inserted_at);
alter table realtime.messages enable row level security;
create or replace function realtime.topic() returns text language sql stable as $$ select nullif(current_setting('realtime.topic', true), '')::text $$;
create or replace function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language plpgsql as $$ begin end $$;
alter table realtime.messages owner to postgres;
grant usage on schema realtime to postgres, anon, authenticated, service_role;
