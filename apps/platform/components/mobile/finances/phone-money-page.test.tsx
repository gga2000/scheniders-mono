import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

/** Money on a phone: what was earned, where it went and where it is, and what each line opens. */

const H = vi.hoisted(() => ({ query: "", pushed: [] as string[], current: {} as Record<string, unknown>, allowed: true, upgrades: [] as string[] }));

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(H.query), useRouter: () => ({ push: (href: string) => H.pushed.push(href) }) }));
vi.mock("next/dynamic", () => ({ default: (load: () => Promise<unknown>) => () => <p>{String(load).match(/(expenses-view|salaries-tab|returns-panel)/)?.[1]}</p> }));
vi.mock("@/components/layout/quiet-link", () => ({ QuietLink: ({ children, ...props }: React.ComponentProps<"a">) => <a {...props}>{children}</a> }));
vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (key: string, vars?: Record<string, unknown>) => (vars ? `${key} ${Object.values(vars).join("/")}` : key), language: "en" }),
    useTextDir: () => "ltr",
}));
vi.mock("@/app/fonts/baloo", () => ({ balooArabic: { variable: "" }, balooDigits: { variable: "" } }));
vi.mock("@/hooks/use-plan-feature", () => ({ usePlanFeature: () => ({ allowed: H.allowed }) }));
vi.mock("@/store/use-upgrade-store", () => ({ useUpgradeStore: (pick: (state: object) => unknown) => pick({ show: (feature: string) => H.upgrades.push(feature) }) }));
vi.mock("@/hooks/use-finance-summary", () => ({ useFinanceSummary: () => ({ current: H.current, previous: null }) }));
vi.mock("@/components/plans/plan-gate", () => ({ PlanTabLock: () => null }));
vi.mock("@scheniders/ui/hill-chart", () => ({
    HILL_TONES: { night: { sky: "" } },
    HillChart: ({ points, highlight }: { points: { value: number }[]; highlight: number }) => <p>hill {points.map((point) => point.value).join(" ")} best {highlight}</p>,
}));

import { financeDay, financeSummaryFixture } from "@/lib/finance/__fixtures__/finance-summary";
import type { FinanceSummary } from "@/lib/finance/summary";
import { PhoneMoneyPage } from "./phone-money-page";

Element.prototype.scrollTo = vi.fn();
const refetch = vi.fn();
const show = (over: Partial<FinanceSummary> | null = {}, query: Record<string, unknown> = {}) => {
    H.current = { data: over ? financeSummaryFixture(over) : undefined, isError: false, isPlaceholderData: false, refetch, ...query };
    return render(<PhoneMoneyPage />);
};
const day = (name: string, revenue: number) => financeDay(name, { revenue, orders: revenue ? 1 : 0 });

beforeEach(() => { Object.assign(H, { query: "", pushed: [], allowed: true, upgrades: [] }); localStorage.clear(); refetch.mockClear(); });
afterEach(cleanup);

describe("the summary", () => {
    it("says the profit, and one line per cost with money in it", () => {
        show({ salaries_paid: 0 });
        // 400,000 sold; goods 150,000, ads 60,000, delivery 40,000, refunds 40,000 and other costs 20,000 out of it.
        expect(screen.getByTestId("phone-money-profit").textContent).toContain("90,000");
        expect(screen.getByTestId("phone-money-ads").textContent).toContain("60,000");
        expect(screen.queryByTestId("phone-money-salaries")).toBeNull();
        expect(screen.getByText("phone.money.nothingIn fin.line.salaries")).toBeTruthy();
    });

    it("opens what is inside a cost", async () => {
        show();
        fireEvent.click(screen.getByTestId("phone-money-ads"));
        expect((await screen.findByRole("dialog")).textContent).toContain("fin.detail.ads");
    });

    it("opens the orders not paid yet", async () => {
        const { cash } = financeSummaryFixture();
        show({ cash: { ...cash, unpaid_list: [{ id: "o-1", code: "4260905001", customer: null, amount: 25_000, day: "2026-11-01", prime: false }] } });
        fireEvent.click(screen.getByRole("button", { name: /fin.money.unpaid/ }));
        expect((await screen.findByRole("dialog")).textContent).toContain("4260905001");
    });

    it("starts the hill the day before the first sale, and marks the best day", () => {
        show({ daily: [day("2026-11-01", 0), day("2026-11-02", 0), day("2026-11-03", 20), day("2026-11-04", 50), day("2026-11-05", 10)] });
        expect(screen.getByText("hill 0 20 50 10 best 2")).toBeTruthy();
    });

    it("draws no hill for two days", () => {
        show({ daily: [day("2026-11-01", 30), day("2026-11-02", 20)] });
        expect(screen.queryByText(/^hill/)).toBeNull();
    });
});

describe("the days", () => {
    it("asks for an upgrade where the plan opens this month only", () => {
        H.allowed = false;
        show();
        fireEvent.click(screen.getByRole("button", { name: "finances.period.ytd" }));
        expect(H.upgrades).toEqual(["finance.profit"]);
    });

    it("refuses days that end before they start", async () => {
        show();
        fireEvent.click(screen.getByRole("button", { name: "phone.money.otherDays" }));
        fireEvent.change(await screen.findByLabelText("phone.money.from"), { target: { value: "2026-11-09" } });
        fireEvent.change(screen.getByLabelText("phone.money.to"), { target: { value: "2026-11-02" } });
        fireEvent.click(screen.getByRole("button", { name: "phone.money.showDays" }));
        expect(screen.getByRole("alert").textContent).toBe("finances.period.errOrder");
    });
});

it("opens expenses, salaries and returns as screens of their own", () => {
    const { unmount } = show();
    fireEvent.click(screen.getByTestId("phone-money-open-expenses"));
    expect(H.pushed).toEqual(["/finances?tab=expenses"]);
    unmount();
    H.query = "tab=salaries";
    show();
    expect(screen.getByText("salaries-tab")).toBeTruthy();
    // Pay has its own days.
    expect(screen.queryByTestId("phone-money-period")).toBeNull();
});

it("says so when the money cannot be read, and tries again", () => {
    show(null, { isError: true });
    fireEvent.click(screen.getByRole("button", { name: "fin.error.retry" }));
    expect(refetch).toHaveBeenCalledOnce();
});
