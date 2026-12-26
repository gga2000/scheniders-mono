// One Prime payment against our books: differences first, each with its way
// to settle it, and the approval that closes the matching orders as paid.

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { PrimeStatementEntryView, PrimeStatementRowView } from "@/hooks/use-prime-statements";
import { translations } from "@/lib/i18n";

const t = (key: string, vars?: Record<string, string | number>) => {
    const template = translations.en[key] ?? key;
    return vars ? template.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`)) : template;
};

vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t, language: "en" }), useTextDir: () => "ltr" }));

const mutateAsync = vi.fn();
const undoAsync = vi.fn();
const statement = vi.hoisted(() => ({ data: null as unknown }));
vi.mock("@/hooks/use-prime-statements", () => ({
    usePrimeStatement: () => ({ isPending: false, isError: false, data: statement.data }),
    usePrimeStatementAction: () => ({ mutateAsync, isPending: false }),
    usePrimeStatements: () => ({
        data: { success: true, connected: true, latest: null, statements: [[88014, 20, 1_607_000], [88000, 12, 900_000], [87990, 5, 1_200_000]].map(([id, day, amount]) => ({ id, amount, at: `2026-12-${String(day).padStart(2, "0")}T12:00:00Z` })) },
    }),
    usePrimeApprovalUndo: () => ({ mutateAsync: undoAsync, isPending: false }),
}));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ tenantId: "t1" }) }));
vi.mock("@/hooks/use-store-name", () => ({ useStoreName: () => ({ data: "Perfume <shop>" }) }));
const toast = vi.hoisted(() => ({ success: vi.fn(() => "bar"), error: vi.fn() }));
vi.mock("@/hooks/use-toast", () => ({ toast, dismissToast: vi.fn() }));
const printHtmlDocument = vi.fn();
vi.mock("@/lib/print-html", () => ({ printHtmlDocument: (html: string) => printHtmlDocument(html) }));
const downloadCsv = vi.fn();
vi.mock("@/lib/export-utils", () => ({ downloadCsv: (...args: unknown[]) => downloadCsv(...args) }));

import { useMoneyWin } from "@/components/celebrations/money-win-store";
import { PrimePaymentDetail } from "./prime-payment-detail";

const row = (name: string, over: Partial<PrimeStatementRowView> = {}, ours: Partial<NonNullable<PrimeStatementRowView["ours"]>> = {}): PrimeStatementRowView => ({
    caseId: 1,
    receipt: name,
    ours: { orderId: `id-${name}`, orderNumber: name, customerName: name, collect: 36_750, fee: 5_000, status: "delivered", linked: true, ...ours },
    primeCollect: 36_750,
    primeFee: 5_000,
    primeNet: 31_750,
    diff: 0,
    kind: "match",
    ...over,
});

const ROWS = [
    row("Ali"),
    row("Sara", { primeCollect: 30_000, primeNet: 25_000, diff: -6_750, kind: "different" }),
    row("Duaa", { primeFee: 5_500, primeNet: 31_250, diff: -500, kind: "different" }),
    row("Zainab", {}, { status: "in_transit" }),
    { ...row("Stranger", { diff: null, kind: "unknown" }), ours: null },
];

const ENTRY: PrimeStatementEntryView = { id: 88014, amount: 150_750, at: "2026-12-16T09:00:00Z", confirmed: false, remarks: null, check: null, approval: null, received: null };

function show(approval: { at: string; source: "app" | "pdf"; importId: string; closed: number } | null = null, entry: Partial<PrimeStatementEntryView> = {}) {
    statement.data = {
        success: true,
        connected: true,
        statement: { rows: ROWS, summary: { parcels: 5, matched: 2, different: 2, unknown: 1, collect: 176_250, fees: 25_500, net: 150_750, diff: -7_250 } },
        approval,
    };
    const onAskPrime = vi.fn();
    render(<PrimePaymentDetail paymentId={88014} entry={{ ...ENTRY, ...entry }} onAskPrime={onAskPrime} />);
    return { onAskPrime };
}

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    useMoneyWin.getState().clear();
});

describe("PrimePaymentDetail", () => {
    it("puts the differences first and offers the fix that fits each", () => {
        const { onAskPrime } = show();
        const names = () => [...document.querySelectorAll("[data-statement-row] td:first-child")].map((cell) => cell.textContent);
        // Name, then order number: differences, then parcels not ours; the matches fold under one line.
        expect(names()).toEqual(["SaraSara", "DuaaDuaa", "StrangerStranger"]);
        fireEvent.click(screen.getByRole("button", { name: /^2 parcels match/ }));
        expect(names()).toEqual(["SaraSara", "DuaaDuaa", "StrangerStranger", "AliAli", "ZainabZainab"]);

        // What we expect is the paid amount plus the shortfall.
        expect(screen.getByText("158,000")).toBeTruthy();
        expect(screen.getByText(/The difference is 7,250 IQD, in 2 parcels below\./)).toBeTruthy();

        const sara = screen.getAllByRole("row")[1];
        expect(within(sara).getByRole("button", { name: "Accept new price" })).toBeTruthy();
        expect(within(sara).getByText("−6,750")).toBeTruthy();

        const duaa = screen.getAllByRole("row")[2];
        fireEvent.click(within(duaa).getByRole("button", { name: "Ask Prime" }));
        expect(onAskPrime).toHaveBeenCalledWith("id-Duaa", { text: "Payment 88014: the fee on this parcel is 5,500, we expected 5,000. Please check.", subject: "SHIPMENT_AMT_WRONG" }, "Duaa · Duaa");

        expect(within(screen.getAllByRole("row")[3]).getByText("Not in your orders")).toBeTruthy();
    });

    it("approves the matching orders still open (delivered or on the road), after a confirm", async () => {
        mutateAsync.mockResolvedValue({ success: true, outcome: { kind: "approved", completed: 2, importId: "imp-1" } });
        undoAsync.mockResolvedValue({ restored: 2, changedSince: 0 });
        show();
        fireEvent.click(screen.getByRole("button", { name: "Approve 2 matching" }));
        expect(screen.getByText("Mark 2 orders as paid?")).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Yes, approve" }));

        await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith({ action: "approve", id: 88014 }));
        // A bar with the way back stays for a while, right where the approval was pressed.
        await waitFor(() => expect(toast.success).toHaveBeenCalledWith("2 orders marked paid.", expect.objectContaining({ duration: 20_000 })));
        const [, bar] = toast.success.mock.calls[0] as unknown as [string, { action: { label: string; onClick: () => void } }];
        expect(bar.action.label).toBe("Undo");
        bar.action.onClick();
        await waitFor(() => expect(undoAsync).toHaveBeenCalledWith("imp-1"));
    });

    it("keeps the way back on a statement approved here, in two steps", async () => {
        undoAsync.mockResolvedValue({ restored: 81, changedSince: 1 });
        show({ at: new Date().toISOString(), source: "app", importId: "imp-9", closed: 82 });
        fireEvent.click(screen.getByRole("button", { name: "Undo" }));
        expect(undoAsync).not.toHaveBeenCalled();
        expect(screen.getByText("Put 82 orders back as they were before the approval?")).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Yes, put them back" }));
        await waitFor(() => expect(undoAsync).toHaveBeenCalledWith("imp-9"));
        await waitFor(() => expect(toast.success).toHaveBeenCalledWith("81 orders are back as they were", expect.stringContaining("changed after the approval")));
    });

    it("writes one ticket about every difference, both numbers in it", () => {
        const { onAskPrime } = show();
        fireEvent.click(screen.getByRole("button", { name: "One ticket about 2 differences" }));
        const [orderId, draft] = onAskPrime.mock.calls[0] as [string, { text: string }];
        expect(orderId).toBe("id-Sara");
        expect(draft.text.split("\n")).toEqual([
            "On payment 88014, 2 parcels have amounts different from ours:",
            "Sara (case 1): expected 36,750, collected 30,000",
            "Duaa (case 1): fee 5,500, agreed 5,000",
            "Please check them and reply to us.",
        ]);
    });

    it("ticks that the money arrived with one tap on how it came", async () => {
        mutateAsync.mockResolvedValue({ success: true, outcome: { kind: "received", received: { on: "2026-12-24", method: "cash", by: null } } });
        show();
        fireEvent.click(screen.getByRole("button", { name: "Cash" }));
        await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith({ action: "received", id: 88014, on: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), method: "cash" }));
        await waitFor(() => expect(useMoneyWin.getState().waiting).toMatchObject({ amount: ENTRY.amount, hill: { highlight: 2, of: "payments" } }));
    });

    it("celebrates nothing when the tick was refused or taken back", async () => {
        mutateAsync.mockResolvedValue({ success: false, reason: "future_day" });
        show();
        fireEvent.click(screen.getByRole("button", { name: "Cash" }));
        await waitFor(() => expect(toast.error).toHaveBeenCalled());
        cleanup();
        mutateAsync.mockResolvedValue({ success: true, outcome: { kind: "not_received" } });
        show(null, { received: { on: "2026-12-20", method: "qi", by: "Ali" } });
        fireEvent.click(screen.getByRole("button", { name: "Remove the tick" }));
        await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith({ action: "not_received", id: 88014 }));
        expect(useMoneyWin.getState().waiting).toBeNull();
    });

    it("says when and how the money came, and lets the tick be taken back", async () => {
        mutateAsync.mockResolvedValue({ success: true, outcome: { kind: "not_received" } });
        show(null, { received: { on: "2026-12-20", method: "qi", by: "Ali" } });
        expect(document.querySelector("[data-prime-received]")?.textContent).toContain("Qi card · ticked by Ali");
        fireEvent.click(screen.getByRole("button", { name: "Remove the tick" }));
        await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith({ action: "not_received", id: 88014 }));
    });

    it("prints every parcel for the accountant, the shop's name escaped", () => {
        show();
        fireEvent.click(screen.getByRole("button", { name: "Print for the accountant" }));
        const html = printHtmlDocument.mock.calls[0][0] as string;
        expect(html).toContain("Perfume &lt;shop&gt;");
        for (const name of ["Sara", "Duaa", "Stranger", "Ali", "Zainab"]) expect(html).toContain(`<bdi>${name}</bdi>`);
    });

    it("accepts Prime's price for one order and says a refused one plainly", async () => {
        mutateAsync.mockResolvedValue({ success: false, reason: "conflict" });
        show();
        fireEvent.click(screen.getByRole("button", { name: "Accept new price" }));
        await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith({ action: "accept_price", id: 88014, orderId: "id-Sara" }));
        await waitFor(() => expect(toast.error).toHaveBeenCalledWith("This order just changed. Try again."));
    });

    it("accepts the fee Prime charged, beside asking Prime about it", async () => {
        mutateAsync.mockResolvedValue({ success: true, outcome: { kind: "fee_accepted", fee: 5_500 } });
        show();
        // Only the parcel whose fee differs offers it.
        fireEvent.click(screen.getByRole("button", { name: "Accept fee" }));
        await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith({ action: "accept_fee", id: 88014, orderId: "id-Duaa" }));
        await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Parcel fee changed to 5,500."));
    });

    it("shows a closed payment as closed, with no second approval", () => {
        show({ at: new Date().toISOString(), source: "pdf", importId: "imp-3", closed: 5 });
        expect(screen.queryByRole("button", { name: /^Approve/ })).toBeNull();
        expect(screen.getByText(/Already entered from Prime's PDF/)).toBeTruthy();
        // An import from the PDF is undone from the delivery history, not here.
        expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
    });

    it("offers the approval again on a payment approved here that left orders open", () => {
        show({ at: new Date().toISOString(), source: "app", importId: "imp-4", closed: 3 });
        expect(screen.getByRole("button", { name: "Approve 2 matching" })).toBeTruthy();
    });

    it("exports every parcel with its numbers", () => {
        show();
        fireEvent.click(screen.getByRole("button", { name: "Export" }));
        const [headers, rows, filename] = downloadCsv.mock.calls[0] as [string[], (string | number)[][], string];
        expect(filename).toBe("prime-payment-88014");
        expect(headers[0]).toBe("Order");
        expect(rows[0]).toEqual(["Sara", "Sara", 1, 36_750, 30_000, 5_000, 25_000, -6_750, "Different"]);
    });
});
