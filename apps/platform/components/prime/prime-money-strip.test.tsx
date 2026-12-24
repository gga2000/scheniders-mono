// While Prime refuses our reads, the page must not pass off unread money as 0.

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { translations } from "@/lib/i18n";
import { PrimeReadError } from "@/lib/prime/read-error";

const t = (key: string, vars?: Record<string, string | number>) => {
    const template = translations.en[key] ?? key;
    return vars ? template.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`)) : template;
};
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t, language: "en" }), useTextDir: () => "ltr" }));

const statements = vi.hoisted(() => ({ data: undefined as unknown, isPending: false, isError: false, error: null as unknown }));
vi.mock("@/hooks/use-prime-statements", () => ({
    usePrimeStatements: () => statements,
    usePrimeStatement: () => ({ data: undefined, isPending: false }),
    usePrimeStatementAction: () => ({ mutateAsync: vi.fn(), isPending: false }),
    usePrimeApprovalUndo: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
const home = vi.hoisted(() => ({ owed: 0 }));
vi.mock("@/hooks/use-prime-home", () => ({ usePrimeHome: () => ({ summary: { owed: { cash: home.owed } } }) }));
vi.mock("./use-action-problem", () => ({ useActionProblem: () => () => null }));

import { PrimeMoneyStrip } from "./prime-money-strip";
import { PrimeStatementCard } from "./prime-statement-card";

const failWith = (reason: string) => {
    statements.isError = true;
    statements.error = new PrimeReadError(reason, 502, "Prime statements");
};

afterEach(() => {
    cleanup();
    Object.assign(statements, { data: undefined, isPending: false, isError: false, error: null });
    home.owed = 0;
});

describe("PrimeMoneyStrip", () => {
    it("shows a dash and says why when Prime's payments could not be read", () => {
        failWith("prime_rejected");
        const { container } = render(<PrimeMoneyStrip onRoad={967000} admin />);
        const out = container.querySelector("[data-prime-money='out']");
        expect(out?.textContent).toContain(t("prime.page.moneyUnread"));
        expect(out?.querySelector("b")?.textContent).toBe("—");
        // The total is unknown too; no difference line is guessed.
        expect(container.querySelector("[data-prime-money-bar] > div b")?.textContent).toBe("—");
        expect(container.querySelector("[data-prime-money='diff']")).toBeNull();
        // The parcels' cash is our own record, still shown.
        expect(container.querySelector("[data-prime-money='on_road']")?.textContent).toContain("967,000");
    });

    it("adds only money that has not arrived into the total, and keeps unchecked statements beside it", () => {
        statements.data = {
            success: true,
            connected: true,
            statements: [
                { id: 7, amount: 250000, at: null, confirmed: false, remarks: null, check: null, approval: null, received: null },
                // Long in the store's hands, only never approved: not money Prime still holds.
                { id: 6, amount: 100000, at: null, confirmed: true, remarks: null, check: null, approval: null, received: null },
                // Approved, but the cash never came: still out.
                { id: 5, amount: 40000, at: null, confirmed: false, remarks: null, check: null, approval: { at: "2026-12-01T10:00:00Z", source: "app", importId: "i", closed: 2 }, received: null },
            ],
            latest: null,
        };
        home.owed = 20000;
        const review = vi.fn();
        const openStatement = vi.fn();
        const { container } = render(<PrimeMoneyStrip onRoad={50000} admin onReview={review} onOpenStatement={openStatement} />);
        // Paid but not in hand + delivered but not paid + cash on the road.
        expect(container.querySelector("[data-prime-money-bar] > div b")?.textContent).toBe(`360,000${t("common.iqd")}`);
        expect(container.querySelector("[data-prime-money='out']")?.textContent).toContain("290,000");
        expect(container.querySelector("[data-prime-to-approve]")?.textContent).toBe(t("prime.money.toApprove", { amount: "350,000" }));
        fireEvent.click(container.querySelector("[data-prime-money='out']") as HTMLElement);
        expect(openStatement).toHaveBeenCalledWith(7);
        expect(container.querySelector("[data-prime-money='owed']")?.textContent).toContain("20,000");
        fireEvent.click(container.querySelector("[data-prime-review]") as HTMLElement);
        expect(review).toHaveBeenCalled();
    });

    it("shows a member only the cash on the road", () => {
        const { container } = render(<PrimeMoneyStrip onRoad={50000} admin={false} />);
        expect(container.querySelector("[data-prime-money='out']")).toBeNull();
        expect(container.querySelector("[data-prime-money='on_road']")?.textContent).toContain("50,000");
    });

    it("keeps the amounts read before when a later read fails", () => {
        statements.data = {
            success: true,
            connected: true,
            statements: [{ id: 7, amount: 250000, at: null, confirmed: false, remarks: null, check: null, approval: null, received: null }],
            latest: null,
        };
        failWith("prime_unreachable");
        const { container } = render(<PrimeMoneyStrip onRoad={0} admin />);
        expect(container.querySelector("[data-prime-money='out']")?.textContent).toContain("250,000");
        expect(screen.queryByText(t("prime.page.moneyUnread"))).toBeNull();
    });

    it("shows 0 only when Prime answered with nothing out", () => {
        statements.data = { success: true, connected: true, statements: [], latest: null };
        const { container } = render(<PrimeMoneyStrip onRoad={0} admin />);
        expect(container.querySelector("[data-prime-money='out'] b")?.textContent).toBe(`0${t("common.iqd")}`);
    });
});

describe("PrimeStatementCard", () => {
    it("does not promise a minute when Prime refused us", () => {
        failWith("prime_rejected");
        render(<PrimeStatementCard onOpen={() => {}} />);
        expect(screen.getByText(t("prime.page.statementsUnread"))).toBeTruthy();
        expect(screen.queryByText(t("orders.prime.unreachable"))).toBeNull();
    });

    it("asks to try in a minute when Prime is only silent", () => {
        failWith("prime_unreachable");
        render(<PrimeStatementCard onOpen={() => {}} />);
        expect(screen.getByText(t("orders.prime.unreachable"))).toBeTruthy();
    });
});
