-- consume_rate_limit comes from storefront-blocks.functions; its table is as live.
CREATE TABLE public.api_rate_limits (
  bucket_key text PRIMARY KEY,
  window_start timestamptz NOT NULL DEFAULT now(),
  request_count integer NOT NULL DEFAULT 0
);
CREATE SCHEMA cron;
CREATE TABLE cron.job (jobname text PRIMARY KEY, schedule text, command text);
CREATE FUNCTION cron.schedule(_name text, _schedule text, _command text) RETURNS void LANGUAGE sql AS
  $$ INSERT INTO cron.job VALUES (_name, _schedule, _command) $$;
CREATE FUNCTION cron.unschedule(_name text) RETURNS void LANGUAGE sql AS
  $$ DELETE FROM cron.job WHERE jobname = _name $$;
CREATE TABLE public.tenants (id uuid PRIMARY KEY, status text NOT NULL);
INSERT INTO public.tenants VALUES
  ('11111111-1111-4111-8111-111111111111', 'active'),
  ('22222222-2222-4222-8222-222222222222', 'trial'),
  ('33333333-3333-4333-8333-333333333333', 'suspended');
-- The signed-in member belongs to the first shop only.
CREATE FUNCTION public.get_user_tenant_ids() RETURNS SETOF uuid LANGUAGE sql STABLE AS
  $$ SELECT '11111111-1111-4111-8111-111111111111'::uuid $$;
