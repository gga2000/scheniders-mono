import { beforeEach, describe, expect, it, vi } from "vitest";

const service = vi.hoisted(() => ({ client: null as unknown }));
vi.mock("@/lib/supabase-server", () => ({ createSupabaseServiceClient: () => service.client }));
const reportOrderError = vi.hoisted(() => vi.fn());
vi.mock("@/lib/order-telemetry", () => ({ reportOrderError }));

import { fakeServiceClient, type FakeResult } from "@/lib/testing/fake-service-client";
import { openSignupStart } from "./signup-start";

const ID = "0b2d2f2e-7c1a-4d1e-9a55-0f6d5c1b2a3e";
const row = { id: ID, phone: "07701234567", shop_name: "ليالي", slug: "layali", sells: ["perfume", "gone"], city: null };
let db: ReturnType<typeof fakeServiceClient>;
const answers = (result: FakeResult) => {
    db = fakeServiceClient(() => result);
    service.client = db.client;
};
beforeEach(() => {
    reportOrderError.mockReset();
    answers({ data: row });
});

describe("a come-back link", () => {
    it("opens the form with what they had answered", async () => {
        expect(await openSignupStart(ID)).toEqual({ id: ID, answers: { name: "ليالي", phone: "07701234567", slug: "layali", sells: ["perfume"], city: "" } });
        // Not one whose shop is made, nor one older than the staff's list.
        const methods = db.calls[0]?.filters.map(({ method, args }) => `${method} ${String(args[0])}`);
        expect(methods).toEqual(expect.arrayContaining([`eq id`, "is finished_at", "gt last_seen_at"]));
    });

    it("asks the database nothing when it is not one", async () => {
        expect(await openSignupStart(null)).toBeNull();
        expect(await openSignupStart("1 or 1=1")).toBeNull();
        expect(db.calls).toEqual([]);
    });

    it("opens an empty form when it is unknown, or could not be read", async () => {
        answers({ data: null });
        expect(await openSignupStart(ID)).toBeNull();
        expect(reportOrderError).not.toHaveBeenCalled();
        answers({ data: null, error: { message: "busy" } });
        expect(await openSignupStart(ID)).toBeNull();
        expect(reportOrderError).toHaveBeenCalledTimes(1);
    });
});
