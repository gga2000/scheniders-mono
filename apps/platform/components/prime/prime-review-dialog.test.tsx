// The statements nobody approved, one after another: a match is one tap, a
// difference is shown first, and the end lists what was closed with undo.

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { PrimeStatementEntryView } from "@/hooks/use-prime-statements";
import { translations } from "@/lib/i18n";

const t = (key: string, vars?: Record<string, string | number>) => {
    const template = translations.en[key] ?? key;
    return vars ? template.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`)) : template;
};
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t, language: "en" }), useTextDir: () => "ltr" }));

const mutateAsync = vi.fn();
const undoAsync = vi.fn();
const byId = vi.hoisted(() => new Map<number, unknown>());
vi.mock("@/hooks/use-prime-statements", () => ({
    usePrimeStatement: (id: number | null) => ({ isPending: false, isError: false, data: id === null ? undefined : byId.get(id) }),
    usePrimeStatementAction: () => ({ mutateAsync, isPending: false }),
    usePrimeApprovalUndo: () => ({ mutateAsync: undoAsync, isPending: false }),
}));
vi.mock("@/hooks/use-toast", () => ({ toast: { success: vi.fn(), error: vi.fn() }, dismissToast: vi.fn() }));

import { PrimeReviewDialog } from "./prime-review-dialog";

const entry = (id: number, amount: number): PrimeStatementEntryView => ({ id, amount, at: "2026-12-16T09:00:00Z", confirmed: true, remarks: null, check: null, approval: null, received: null });
const row = (name: string, kind: "match" | "different", diff = 0) => ({
    caseId: 1,
    receipt: name,
    ours: { orderId: `id-${name}`, orderNumber: name, customerName: name, collect: 35_000, fee: 5_000, status: "delivered", linked: true },
    primeCollect: 35_000 + diff,
    primeFee: 5_000,
    primeNet: 30_000 + diff,
    diff,
    kind,
});
const put = (id: number, rows: ReturnType<typeof row>[]) =>
    byId.set(id, {
        statement: {
            rows,
            summary: { parcels: rows.length, matched: rows.filter((r) => r.kind === "match").length, different: rows.filter((r) => r.kind === "different").length, unknown: 0, collect: 0, fees: 0, net: 0, diff: rows.reduce((s, r) => s + r.diff, 0) },
        },
        approval: null,
    });

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    byId.clear();
});

describe("PrimeReviewDialog", () => {
    it("walks the waiting statements and ends with what was closed, each with a way back", async () => {
        put(9, [row("Ali", "match"), row("Zainab", "match")]);
        put(8, [row("Noor", "match"), row("Sara", "different", -5_000)]);
        const queue = [entry(9, 60_000), entry(8, 55_000)];
        mutateAsync.mockResolvedValueOnce({ success: true, outcome: { kind: "approved", completed: 2, importId: "imp-9" } });
        const { rerender } = render(<PrimeReviewDialog statements={queue} current={queue} onClose={() => {}} onOpenDetails={() => {}} />);

        expect(screen.getByText("1 of 2")).toBeTruthy();
        expect(screen.getByText("All match")).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Approve, next" }));
        await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith({ action: "approve", id: 9 }));

        // The page's list no longer holds the approved one; the review keeps its place.
        rerender(<PrimeReviewDialog statements={[queue[1]]} current={queue} onClose={() => {}} onOpenDetails={() => {}} />);
        expect(await screen.findByText("2 of 2")).toBeTruthy();
        // Only the parcel that differs is shown.
        expect(document.querySelectorAll("[data-statement-row]")).toHaveLength(1);
        expect(screen.getByText("1 parcels do not match; their orders stay open.")).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Skip" }));

        expect(await screen.findByText("Review finished")).toBeTruthy();
        expect(mutateAsync).toHaveBeenCalledTimes(1);
        undoAsync.mockResolvedValue({ restored: 2, changedSince: 0 });
        fireEvent.click(document.querySelector("[data-review-undo='9']") as HTMLElement);
        await waitFor(() => expect(undoAsync).toHaveBeenCalledWith("imp-9"));
        expect(await screen.findByText(/Undone, still waiting/)).toBeTruthy();
    });

    it("stays on a statement whose approval failed and says why", async () => {
        put(9, [row("Ali", "match")]);
        mutateAsync.mockResolvedValue({ success: false, reason: "prime_unreachable" });
        const queue = [entry(9, 60_000)];
        render(<PrimeReviewDialog statements={queue} current={queue} onClose={() => {}} onOpenDetails={() => {}} />);
        fireEvent.click(screen.getByRole("button", { name: "Approve and finish" }));
        expect((await screen.findByRole("alert")).textContent).toBe(t("orders.prime.unreachable"));
        expect(screen.getByText("1 of 1")).toBeTruthy();
    });
});
