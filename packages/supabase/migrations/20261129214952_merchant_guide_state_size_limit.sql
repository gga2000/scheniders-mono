-- Security week (29 Nov), D-06: the merchant guide's own state has a size
-- limit.
--
-- merchant_guide_progress.answers and .phases are jsonb a member writes
-- straight through the API (their own row, RLS), checked only to be an
-- object. Nothing stopped a member from storing megabytes there on every
-- save. Each is now kept under 16 KB as stored. Checked live (29 Nov): the
-- largest phases is 487 bytes and the largest answers 48, so every row
-- passes and the constraints are validated at once.

ALTER TABLE public.merchant_guide_progress
    DROP CONSTRAINT IF EXISTS merchant_guide_progress_phases_size,
    DROP CONSTRAINT IF EXISTS merchant_guide_progress_answers_size;

ALTER TABLE public.merchant_guide_progress
    ADD CONSTRAINT merchant_guide_progress_phases_size CHECK (pg_column_size(phases) < 16384),
    ADD CONSTRAINT merchant_guide_progress_answers_size CHECK (pg_column_size(answers) < 16384);
