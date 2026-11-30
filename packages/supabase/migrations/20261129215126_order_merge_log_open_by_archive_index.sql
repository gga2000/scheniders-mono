-- Security week (29 Nov): a shop's open merge, found by the order it
-- archived.
--
-- The coupons change reads order_merge_log by archive_order_id for merges not
-- undone; only (tenant_id, merged_at) was indexed. Checked live (29 Nov): the
-- table holds 1 row, so a plain build takes no time.

CREATE INDEX IF NOT EXISTS order_merge_log_archive_open_idx
    ON public.order_merge_log (tenant_id, archive_order_id)
    WHERE undone_at IS NULL;
