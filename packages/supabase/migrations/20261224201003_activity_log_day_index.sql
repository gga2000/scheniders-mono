-- The Activity page filters the staff log by day (board idea 14).
--
-- The log has an index for a person's steps, a shop's steps and an action's
-- name (20260411000000), each with its own filter. A range of days alone, the
-- unfiltered page and the bell (the newest 20 steps, asked every minute) had
-- none, so each read and sorted the whole log. This one is in the order those
-- reads ask for: created_at, then id for steps written in the same instant.

CREATE INDEX IF NOT EXISTS idx_admin_activity_logs_created
    ON public.admin_activity_logs (created_at DESC, id DESC);
