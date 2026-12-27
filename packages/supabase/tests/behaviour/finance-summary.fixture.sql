\ir cash-on-the-road.fixture.sql
-- As live: the service role may use every table.
GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
