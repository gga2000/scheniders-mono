// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { CreditBook } from "@/lib/customer-credit";

const db = vi.hoisted(() => ({ book: undefined as unknown, save: vi.fn() }));
vi.mock("@/hooks/use-customer-credit", () => ({
    useCreditBook: (enabled: boolean) => ({ data: enabled ? db.book : undefined }),
    useSaveCreditRules: () => ({ mutate: db.save, isPending: false }),
}));
vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (key: string) => key, language: "en" }),
    useTextDir: () => "ltr",
}));

import { CreditBookButton } from "./credit-book";

const given = { id: "c1", amount_iqd: 5_000, used_iqd: 0, reason: "late", note: null, last_day: "2999-01-01", given_at: "2026-12-20T09:00:00Z", cancelled_at: null, given_by_name: "Noor", phone: "07701234567", customer_name: "Zainab" } as const;
const show = (credits: CreditBook["credits"]) => {
    db.book = { staff_max_iqd: 10_000, days: 60, given_month_iqd: 45_000, used_month_iqd: 20_000, waiting_iqd: 25_000, credits } satisfies CreditBook;
    render(<CreditBookButton className="" />);
    fireEvent.click(screen.getByRole("button", { name: "credit.book.open" }));
};

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("the shop's sorry credits", () => {
    it("lists each one and opens its customer", () => {
        show([given]);
        const row = screen.getByRole("link", { name: /Zainab/ });
        expect(row.getAttribute("href")).toBe("/customers/7701234567");
        expect(row.textContent).toContain("credit.reason.late");
        expect(screen.queryByText("credit.book.empty")).toBeNull();
    });

    it("says how to give the first one", () => {
        show([]);
        expect(screen.getByText("credit.book.emptyHint")).toBeTruthy();
    });

    it("saves the limits only once they changed to something the shop can use", () => {
        show([]);
        expect(screen.queryByRole("button", { name: "credit.book.save" })).toBeNull();
        const days = screen.getByRole("textbox", { name: /credit.book.days/ });
        fireEvent.change(days, { target: { value: "0" } });
        expect((screen.getByRole("button", { name: "credit.book.save" }) as HTMLButtonElement).disabled).toBe(true);
        fireEvent.change(days, { target: { value: "30" } });
        fireEvent.click(screen.getByRole("button", { name: "credit.book.save" }));
        expect(db.save.mock.calls[0]?.[0]).toEqual({ staffMax: 10_000, days: 30 });
    });
});
