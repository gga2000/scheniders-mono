-- Fermi Android app: crashes sent back from merchants' phones.
--
-- The app saves a crash's stack before Android shows "Fermi keeps stopping",
-- and the next start posts it to /api/app/crash (service role). A phone can
-- crash before anyone signs in on it, so a report names the install id only,
-- not a person or a store. Staff read these with SQL; the browser has no access.
--
-- docs/superpowers/specs/2026-12-04-android-order-alerts-design.md

CREATE TABLE public.app_crash_reports (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    device_id     UUID NOT NULL,
    app_version   INTEGER NOT NULL,
    android_sdk   INTEGER NOT NULL,
    device_label  TEXT CHECK (device_label IS NULL OR length(device_label) <= 80),
    thread        TEXT NOT NULL CHECK (length(thread) <= 200),
    stack         TEXT NOT NULL CHECK (length(stack) <= 16000),
    happened_at   TIMESTAMPTZ NOT NULL,
    received_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX app_crash_reports_received_idx ON public.app_crash_reports (received_at DESC);
CREATE INDEX app_crash_reports_device_idx ON public.app_crash_reports (device_id);

ALTER TABLE public.app_crash_reports ENABLE ROW LEVEL SECURITY;
-- No policies: only the service role writes and reads.
REVOKE ALL ON public.app_crash_reports FROM PUBLIC, anon, authenticated;

COMMENT ON TABLE public.app_crash_reports IS
    'Crashes of the Fermi Android app, posted by the phone on its next start (/api/app/crash). Staff-only.';
