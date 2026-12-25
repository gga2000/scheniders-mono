import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/env", () => ({ env: { VERCEL_ENV: "production", VERCEL_PROJECT_PRODUCTION_URL: "app.example.com" } }));
vi.mock("@/lib/interakt", () => ({ sendNamedTemplate: vi.fn() }));
vi.mock("@/lib/plan-gate", () => ({ shopHasFeature: vi.fn() }));

import { shopHasFeature } from "@/lib/plan-gate";
import { AUTO_SEND_SETTINGS_KEY } from "@/lib/auto-send-settings";
import { PRIME_FAILED_NOTICE_KEY, sendPrimeFailedNotices } from "./failed-notice";

const NOON = Date.parse("2026-12-25T09:00:00Z");

/** A database that answers the settings, and says whether the parcels were asked for. */
function db(settings: { key: string; value: unknown }[]) {
    const asked: string[] = [];
    const from = (table: string) => {
        asked.push(table);
        const result = { data: table === "app_settings" ? settings : [], error: null };
        const chain: unknown = new Proxy({}, {
            get: (_t, key) => (key === "then" ? (done: (r: typeof result) => unknown) => Promise.resolve(result).then(done) : () => chain),
        });
        return chain;
    };
    return { client: { from } as unknown as Parameters<typeof sendPrimeFailedNotices>[0], asked };
}

const own = { key: PRIME_FAILED_NOTICE_KEY, value: { enabled: true } };
const bot = (enabled: boolean) => ({ key: AUTO_SEND_SETTINGS_KEY, value: { enabled } });

beforeEach(() => vi.mocked(shopHasFeature).mockReset());

describe("the failed delivery message is on every plan", () => {
    it("goes by its own switch where the plan has no bot", async () => {
        vi.mocked(shopHasFeature).mockResolvedValue({ ok: true, allowed: false });
        const { client, asked } = db([own]);
        await sendPrimeFailedNotices(client, "t1", NOON);
        expect(asked).toContain("prime_shipments");
    });

    it("stays quiet when a shop that has the bot switched it off", async () => {
        vi.mocked(shopHasFeature).mockResolvedValue({ ok: true, allowed: true });
        const { client, asked } = db([own, bot(false)]);
        await sendPrimeFailedNotices(client, "t1", NOON);
        expect(asked).not.toContain("prime_shipments");
    });

    it("goes when both are on, and never when its own switch is off", async () => {
        const on = db([own, bot(true)]);
        await sendPrimeFailedNotices(on.client, "t1", NOON);
        expect(on.asked).toContain("prime_shipments");
        const off = db([bot(true)]);
        await sendPrimeFailedNotices(off.client, "t1", NOON);
        expect(off.asked).not.toContain("prime_shipments");
        expect(shopHasFeature).not.toHaveBeenCalled();
    });
});
