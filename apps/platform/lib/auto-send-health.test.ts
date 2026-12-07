import { describe, expect, it } from "vitest";
import { autoSendProblem, autoSendStatsSchema, failedInRow, type AutoSendHealthFacts } from "./auto-send-health";

const healthy: AutoSendHealthFacts = { sendCheck: "ok", sharedSenderAllowed: true, storefrontConfirmAllowed: true, recentOutcomes: ["sent", "failed", "sent"] };

describe("autoSendProblem", () => {
    it("says nothing while messages go out", () => {
        expect(autoSendProblem(healthy)).toBeNull();
    });

    it("names the demo store first, whatever else is true", () => {
        expect(autoSendProblem({ ...healthy, sendCheck: "demo", sharedSenderAllowed: false })).toBe("demo");
    });

    it("says the shop is not set up when the shared number or store confirmation does not let it through", () => {
        expect(autoSendProblem({ ...healthy, sharedSenderAllowed: false })).toBe("not_set_up");
        expect(autoSendProblem({ ...healthy, storefrontConfirmAllowed: false })).toBe("not_set_up");
        expect(autoSendProblem({ ...healthy, sendCheck: "unknown_shop" })).toBe("not_set_up");
    });

    it("names the wallet, the trial cap and a pause from the send check", () => {
        expect(autoSendProblem({ ...healthy, sendCheck: "paused" })).toBe("paused");
        expect(autoSendProblem({ ...healthy, sendCheck: "wallet_empty" })).toBe("wallet_empty");
        expect(autoSendProblem({ ...healthy, sendCheck: "trial_cap" })).toBe("trial_cap");
    });

    it("calls three failed sends in a row a problem, two bad luck", () => {
        expect(autoSendProblem({ ...healthy, recentOutcomes: ["failed", "failed", "failed", "sent"] })).toBe("failing");
        expect(autoSendProblem({ ...healthy, recentOutcomes: ["failed", "failed", "sent"] })).toBeNull();
    });
});

describe("failedInRow", () => {
    it("counts the newest failures before the first send that went out", () => {
        expect(failedInRow(["failed", "failed", "sent", "failed"])).toBe(2);
        expect(failedInRow(["sent"])).toBe(0);
        expect(failedInRow(["failed", "failed"])).toBe(2);
        expect(failedInRow([])).toBe(0);
    });
});

describe("autoSendStatsSchema", () => {
    it("reads a missing message as nothing sent", () => {
        expect(autoSendStatsSchema.parse({ confirmation: { sent: 161, confirmed: 128 } })).toEqual({
            confirmation: { sent: 161, confirmed: 128 },
            reminder: { sent: 0, confirmed: 0 },
            discount: { sent: 0, confirmed: 0 },
            delivery_failed: { sent: 0, confirmed: 0 },
        });
    });
});
