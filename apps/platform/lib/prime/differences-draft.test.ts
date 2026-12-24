import { describe, expect, it } from "vitest";
import { translations } from "@/lib/i18n";
import { PRIME_TICKET_MAX_CHARS } from "./ticket-drafts";
import { primeDifferencesDraft, primeDifferencesTicketOrder } from "./differences-draft";

const t = (key: string, vars?: Record<string, string | number>) => (translations.ar[key] ?? key).replace(/\{(\w+)\}/g, (_, k: string) => String(vars?.[k] ?? `{${k}}`));

const row = (n: number, over: { primeCollect?: number; primeFee?: number; kind?: "match" | "different" | "unknown"; linked?: boolean } = {}) => ({
    caseId: 52_000_000 + n,
    receipt: `42612050${String(n).padStart(2, "0")}`,
    ours: { orderId: `o${n}`, orderNumber: `CHK-42612050${n}`, customerName: `زبون ${n}`, collect: 35_000, fee: 5_000, status: "delivered", linked: over.linked ?? true },
    primeCollect: over.primeCollect ?? 35_000,
    primeFee: over.primeFee ?? 5_000,
    kind: over.kind ?? ("different" as const),
});

describe("primeDifferencesDraft", () => {
    it("lists each differing parcel by the number Prime knows, our amount beside theirs", () => {
        const { text } = primeDifferencesDraft([row(1, { primeCollect: 30_000 }), row(2, { primeFee: 6_000 }), row(3, { kind: "match" })], 3720179, t);
        const lines = text.split("\n");
        expect(lines).toHaveLength(4);
        expect(lines[0]).toContain("3720179");
        expect(lines[1]).toBe("4261205001 (قضية 52000001): المتوقع 35,000 والمستلم 30,000");
        expect(lines[2]).toBe("4261205002 (قضية 52000002): الأجرة 6,000 والمتفق 5,000");
    });

    it("never passes Prime's limit, and counts what it left out", () => {
        const many = Array.from({ length: 60 }, (_, i) => row(i + 1, { primeCollect: 30_000, primeFee: 6_000 }));
        const { text } = primeDifferencesDraft(many, 3720179, t);
        expect(text.length).toBeLessThanOrEqual(PRIME_TICKET_MAX_CHARS);
        const shown = text.split("\n").filter((l) => l.includes("المستلم")).length;
        expect(shown).toBeGreaterThan(3);
        expect(text).toContain(`و${60 - shown} غيرها بنفس الكشف.`);
    });
});

describe("primeDifferencesTicketOrder", () => {
    it("hangs the ticket on a differing parcel sent through the link, else on any linked one", () => {
        expect(primeDifferencesTicketOrder([row(1, { linked: false }), row(2, { kind: "match" }), row(3)])?.orderId).toBe("o3");
        expect(primeDifferencesTicketOrder([row(1, { linked: false }), row(2, { kind: "match" })])?.orderId).toBe("o2");
        expect(primeDifferencesTicketOrder([row(1, { linked: false })])).toBeNull();
    });
});
