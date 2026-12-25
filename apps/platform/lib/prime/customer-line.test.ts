import { describe, expect, it } from "vitest";
import { translations } from "@/lib/i18n";
import type { PrimeAddressAnswer } from "./address-answer";
import { primeAnswerFresh, primeAnswerMap } from "./address-answer";
import type { PrimeShipmentView } from "./chip-state";
import { primeCustomerLine } from "./customer-line";
import { primeNextStep } from "./next-step";

const t = (key: string, vars?: Record<string, string | number>) => (translations.en[key] ?? key).replace(/\{(\w+)\}/g, (_, k: string) => String(vars?.[k] ?? `{${k}}`));
const NOW = Date.parse("2026-12-24T09:00:00Z");
const view = (over: Partial<PrimeShipmentView>): PrimeShipmentView => ({
    caseId: 1, status: "ONWAY", stepCode: "ONWAY", stepName: null, sentAt: "2026-12-22T09:00:00Z", receiptAmountIqd: null, shipmentCharge: null, checkedAt: null,
    statusChangedAt: "2026-12-23T09:00:00Z", pending: false, pushError: null, cancelledAt: null, cancelRefusedAt: null, resentAt: null, returnReason: null,
    postponeReason: null, postponedTo: null, problemCheckedAt: null, problemCheckedBy: null, problemNote: null, warnedAt: null, warnedBy: null, ...over,
});
const line = (over: Partial<PrimeShipmentView>, cash = 35000) => primeCustomerLine(view(over), { customer_name: "Ali", order_id: "77" }, cash, t, "en", NOW);

describe("the line for the customer", () => {
    it("tells them the driver is out with it, and the amount to have ready", () => {
        expect(line({})).toBe("Hello Ali, your order 77 is with the driver today. Please keep your phone on. The amount is 35,000 IQD.");
        expect(line({}, 0)).not.toContain("IQD");
    });

    it("follows the parcel, and says nothing about one that is coming back or cancelled", () => {
        expect(line({ stepCode: "NEWINSTORE" })).toContain("delivery branch");
        expect(line({ stepCode: "RTN_WITHAGENT", status: "CNCL" })).toContain("could not");
        expect(line({ stepCode: "DLEIVERD", status: "DELIVERED" })).toBe("Hello Ali, your order 77 was delivered. We hope you like it.");
        expect(line({ stepCode: "RTN_INSTORE" })).toBeNull();
        expect(line({ cancelledAt: "2026-12-23T09:00:00Z" })).toBeNull();
    });

    it("greets without a name when the order was saved without one", () => {
        const delivered = view({ stepCode: "DLEIVERD", status: "DELIVERED" });
        for (const customer_name of ["بدون اسم", "—", ""]) {
            expect(primeCustomerLine(delivered, { customer_name, order_id: "77" }, 0, t, "en", NOW)).toBe("Hello, your order 77 was delivered. We hope you like it.");
        }
    });
});

describe("the address a customer sent back", () => {
    const answer: PrimeAddressAnswer = { orderId: "o", address: "Hilla", lat: 32.5, lng: 44.4, answeredAt: "2026-12-24T08:00:00Z" };

    it("is news until the parcel moves or goes out again", () => {
        expect(primeAnswerFresh(answer, view({}))).toBe(true);
        expect(primeAnswerFresh(answer, view({ resentAt: "2026-12-24T08:30:00Z" }))).toBe(false);
        expect(primeAnswerFresh(answer, view({ statusChangedAt: "2026-12-24T08:30:00Z" }))).toBe(false);
    });

    it("becomes the next step: send it again, or tell Prime when it takes no resend", () => {
        const at = { hasPhone: true, today: "2026-12-24", newAddress: true };
        expect(primeNextStep("failed", view({}), { ...at, canResend: true })).toEqual({ action: "resend", why: "addressIn" });
        expect(primeNextStep("failed", view({}), { ...at, canResend: false })).toEqual({ action: "ask", why: "addressIn" });
    });

    it("links the pin only when there is one", () => {
        expect(primeAnswerMap(answer)).toBe("https://maps.google.com/?q=32.500000,44.400000");
        expect(primeAnswerMap({ lat: null, lng: null })).toBeNull();
    });
});
