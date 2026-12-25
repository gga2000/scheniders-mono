/// <reference types="vitest/globals" />
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { ActivityEvent, OrderActivity } from "@/lib/orders/order-activity";

vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({
        t: (key: string, fallbackOrVars?: unknown, vars?: Record<string, string | number>) => {
            const v = vars ?? (typeof fallbackOrVars === "object" ? (fallbackOrVars as Record<string, string | number>) : undefined);
            return v ? `${key}(${Object.values(v).join(",")})` : key;
        },
        language: "en",
    }),
}));
vi.mock("@/hooks/use-status-label", () => ({ useStatusLabel: () => (s: string) => s }));
vi.mock("@/hooks/use-order-field-value", () => ({ useOrderFieldValue: () => (_f: string, v: string | null) => v ?? "" }));

import { HistoryEvent } from "./history-event";

afterEach(cleanup);

const AT = "2026-12-12T10:00:00.000Z";
const order = { source: "manual", created_via: null, entered_by: "Noor", original: null, items: null, pieces: null, price: null, is_return: false } as unknown as OrderActivity["order"];
const edit: ActivityEvent = { kind: "edit", id: "e1", at: AT, actor: "Noor", actorKind: "staff", fields: [{ f: "phone", old: "07701111111", new: "07702222222" }] };
const status: ActivityEvent = { kind: "status", id: "s1", at: AT, actor: "Noor", actorKind: "staff", from: "new", to: "confirmed", notes: null, stayedMs: 2 * 3_600_000 };

const show = (e: ActivityEvent, details: boolean) =>
    render(<ol><HistoryEvent e={e} order={order} isReturn={false} isLast details={details} /></ol>);

// Plans round 8: every event shows on Start; who did it, the old and new
// values and the time in each status are Team's (team.activity).
describe("HistoryEvent", () => {
    it("shows who, the old and the new value on Team", () => {
        show(edit, true);
        expect(screen.getByText("Noor")).toBeDefined();
        expect(screen.getByText("07701111111")).toBeDefined();
        expect(screen.getByText("07702222222")).toBeDefined();
    });

    it("names the changed field only on Start, with no person and no values", () => {
        show(edit, false);
        expect(screen.getByText("orders.history.edit")).toBeDefined();
        expect(screen.getByText("orders.history.field.phone")).toBeDefined();
        expect(screen.queryByText("Noor")).toBeNull();
        expect(screen.queryByText("07701111111")).toBeNull();
        expect(screen.queryByText("07702222222")).toBeNull();
    });

    it("says the store stopped a repeat of this order, on every plan", () => {
        show({ kind: "repeat_stopped", id: "r1", at: AT, actor: "system", actorKind: "automation" }, false);
        expect(screen.getByText("orders.history.repeatStopped")).toBeDefined();
        expect(screen.getByText("orders.history.repeatStopped.body")).toBeDefined();
    });

    it("keeps the status change but not the time spent before it on Start", () => {
        show(status, false);
        expect(screen.getByText("confirmed")).toBeDefined();
        expect(screen.queryByText(/orders\.history\.stayed/)).toBeNull();
        cleanup();
        show(status, true);
        expect(screen.getByText(/orders\.history\.stayed/)).toBeDefined();
    });

    it("says how a returned piece came back, and when that was taken back", () => {
        const piece: ActivityEvent = { kind: "piece", id: "p1", at: AT, actor: "Noor", actorKind: "staff", undone: false, item: "Envoy", qty: 2, condition: "sealed", note: null };
        show(piece, true);
        expect(screen.getByText("orders.history.piece.received")).toBeDefined();
        expect(screen.getByText("intake.condition.sealed")).toBeDefined();
        expect(screen.getByText("Envoy × 2")).toBeDefined();
        cleanup();
        show({ ...piece, condition: "missing" }, true);
        expect(screen.getByText("orders.history.piece.missing")).toBeDefined();
        expect(screen.queryByText("intake.condition.missing")).toBeNull();
        cleanup();
        show({ ...piece, undone: true, condition: "missing" }, true);
        expect(screen.getByText("orders.history.piece.undone")).toBeDefined();
        expect(screen.getByText("intake.condition.missing")).toBeDefined();
    });
});
