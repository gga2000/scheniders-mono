import { describe, expect, it } from "vitest";
import { deliverAll } from "../../../supabase/functions/_shared/deliver";

/*
 * Whole-app audit R-14: one dropped connection to Google threw inside
 * Promise.all, and the run ended before any delivery row was written, also for
 * the phones that had rung.
 */
describe("deliverAll", () => {
    it("keeps every device's outcome when one send throws", async () => {
        const results = await deliverAll(["a", "b", "c"], async (device) => {
            if (device === "b") throw new TypeError("connection reset");
            return { status: "sent" as const };
        });
        expect(results).toEqual([
            { device: "a", outcome: { status: "sent" } },
            { device: "b", outcome: { status: "failed", detail: "TypeError: connection reset" } },
            { device: "c", outcome: { status: "sent" } },
        ]);
    });

    it("gives every phone a failed row when the shared sign-in fails", async () => {
        const signedIn = Promise.reject(new Error("google token 503"));
        const results = await deliverAll(["a", "b"], async () => {
            await signedIn;
            return { status: "sent" as const };
        });
        expect(results.map((r) => r.outcome)).toEqual([
            { status: "failed", detail: "Error: google token 503" },
            { status: "failed", detail: "Error: google token 503" },
        ]);
    });

    it("does not let a slow device hold up the others", async () => {
        const order: string[] = [];
        await deliverAll([20, 0], async (ms) => {
            await new Promise((done) => setTimeout(done, ms));
            order.push(String(ms));
            return { status: "sent" as const };
        });
        expect(order).toEqual(["0", "20"]);
    });
});
