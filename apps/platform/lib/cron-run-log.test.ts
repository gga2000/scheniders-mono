import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ rpc: vi.fn(async () => ({ error: null as { message: string } | null })) }));
vi.mock("@/lib/supabase-server", () => ({ createSupabaseServiceClient: () => db }));

import { recordCronRun } from "./cron-run-log";

const job = { slug: "billing-lock", everyMinutes: 60 };

describe("recordCronRun", () => {
    beforeEach(() => vi.clearAllMocks());

    it("writes the run with its interval in seconds", async () => {
        await recordCronRun(job, true, null);
        expect(db.rpc).toHaveBeenLastCalledWith("record_cron_run", { _job: "billing-lock", _ok: true, _message: undefined, _every_seconds: 3600 });
        await recordCronRun(job, false, "db down");
        expect(db.rpc).toHaveBeenLastCalledWith("record_cron_run", { _job: "billing-lock", _ok: false, _message: "db down", _every_seconds: 3600 });
    });

    it("logs a refused write and does not throw", async () => {
        const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
        db.rpc.mockResolvedValueOnce({ error: { message: "permission denied" } });
        await expect(recordCronRun(job, true, null)).resolves.toBeUndefined();
        expect(spy).toHaveBeenCalledWith("cron_last_runs: could not record billing-lock: permission denied");
        spy.mockRestore();
    });
});
