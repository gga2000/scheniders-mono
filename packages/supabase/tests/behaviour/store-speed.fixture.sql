-- consume_rate_limit comes from store-speed.functions; its table is as live.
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
