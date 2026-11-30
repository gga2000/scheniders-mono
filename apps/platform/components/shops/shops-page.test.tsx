/// <reference types="vitest/globals" />
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MouseEventHandler, ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { LanguageProvider } from "@/components/providers/language-provider";
import type { Shop } from "@/hooks/use-shops";
import type { BranchStatus } from "@/lib/till/branch-room";

// Till › Shops before the add-shop form (new-merchant test C4): the plan's
// POS branches and the cost of one more are on the page, and with no branch
// left the add action explains the cost instead of opening a form that fails.

const state: {
    branches: { data: BranchStatus | undefined; isError: boolean };
    shops: Shop[];
} = { branches: { data: undefined, isError: false }, shops: [] };

const setActive = vi.fn();

vi.mock("next/link", () => ({
    default: ({ href, children, className, onClick }: { href: string; children: ReactNode; className?: string; onClick?: MouseEventHandler }) => (
        <a href={href} className={className} onClick={onClick}>{children}</a>
    ),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/hooks/use-permission", () => ({ usePermission: () => ({ can: () => true }) }));
vi.mock("@/hooks/use-shops", () => ({
    useShops: () => ({ data: state.shops, isPending: false, isError: false }),
    useTillMembers: () => ({ data: [], isPending: false }),
    useTillBranches: () => state.branches,
    useSetShopActive: () => ({ mutate: setActive, isPending: false }),
    useBranchLimitToast: () => () => undefined,
    isBranchLimitError: () => false,
}));
// The form itself and the other cards are not under test here.
vi.mock("./shop-dialog", () => ({ ShopDialog: () => <div data-testid="shop-form" /> }));
vi.mock("./till-rules-card", () => ({ TillRulesCard: () => null }));
vi.mock("./till-pins-card", () => ({ TillPinsCard: () => null }));
vi.mock("./till-chips-card", () => ({ TillChipsCard: () => null }));
vi.mock("./till-log-card", () => ({ TillLogCard: () => null }));
vi.mock("./till-hours-card", () => ({ TillHoursCard: () => null }));
vi.mock("./shop-insights-card", () => ({ ShopInsightsCard: () => null }));

const { ShopsPage } = await import("./shops-page");

const TILL_PLANS = [
    { plan: "growth", base_price_iqd: 25_000, pos_branches_included: 0, pos_branch_price_iqd: 15_000 },
    { plan: "professional", base_price_iqd: 89_000, pos_branches_included: 1, pos_branch_price_iqd: 15_000 },
];

function status(over: Partial<BranchStatus>): BranchStatus {
    return {
        used: 0,
        limit: 0,
        branch_price_iqd: 15_000,
        paid_month: false,
        can_buy: true,
        plan: "growth",
        pending_plan: null,
        till_plans: TILL_PLANS,
        ...over,
    };
}

function shop(over: Partial<Shop>): Shop {
    return {
        id: "s1",
        name: "المنصور",
        address: null,
        phone: null,
        receipt_footer: null,
        fib_qr_url: null,
        zaincash_qr_url: null,
        daily_goal: null,
        is_active: true,
        staff: [],
        ...over,
    };
}

/** Text without the bidi isolates money is wrapped in, with plain spaces for the no-break ones Intl writes. */
const plain = (el: Element | null) => (el?.textContent ?? "").replace(/[\u2066-\u2069]/g, "").replace(/[\u00a0\u202f]/g, " ");

function strip() {
    return screen.getByTestId("branch-allowance");
}

beforeEach(() => {
    state.branches = { data: undefined, isError: false };
    state.shops = [];
    setActive.mockReset();
});
afterEach(() => {
    cleanup();
    localStorage.removeItem("schneiders_language");
});

const renderPage = () =>
    render(
        <LanguageProvider>
            <ShopsPage />
        </LanguageProvider>,
    );

describe("Till › Shops branch allowance", () => {
    it("Team in the trial: says no branch is included and what one costs, before any form", () => {
        state.branches = { data: status({}), isError: false };
        renderPage();

        const text = plain(strip());
        expect(text).toContain("باقتك ما بيها فرع كاشير مشمول.");
        expect(text).toContain("كل فرع إضافي: 15,000 د.ع بالشهر.");
        expect(text).toContain("ما ينخصم شي هسه. يندفع ويا باقتك.");
        expect(within(strip()).getByRole("link", { name: "ضيف فرع" }).getAttribute("href")).toBe(
            "/settings?section=billing&focus=addon-pos_branch",
        );
        // The add action carries the price too.
        expect(plain(screen.getByRole("button", { name: /ضيف أول محل/ }))).toContain("15,000 د.ع بالشهر");
    });

    it("with no branch left, adding a shop explains the cost and leads to billing instead of opening the form", () => {
        state.branches = { data: status({}), isError: false };
        renderPage();

        fireEvent.click(screen.getByRole("button", { name: /ضيف أول محل/ }));
        expect(screen.queryByTestId("shop-form")).toBeNull();
        const dialog = screen.getByTestId("branch-limit-dialog");
        expect(plain(dialog)).toContain("تحتاج فرع كاشير إضافي");
        expect(plain(dialog)).toContain("كل فرع إضافي: 15,000 د.ع بالشهر.");
        expect(within(dialog).getByRole("link", { name: "ضيف فرع" }).getAttribute("href")).toBe(
            "/settings?section=billing&focus=addon-pos_branch",
        );

        // The header button does the same.
        fireEvent.click(within(dialog).getByRole("button", { name: "مو هسه" }));
        fireEvent.click(screen.getByRole("button", { name: /إضافة محل/ }));
        expect(screen.getByTestId("branch-limit-dialog")).toBeTruthy();
        expect(screen.queryByTestId("shop-form")).toBeNull();
    });

    it("in a paid month, says the branch is charged now for the rest of the month", () => {
        state.branches = { data: status({ used: 1, limit: 1, paid_month: true }), isError: false };
        state.shops = [shop({})];
        renderPage();

        const text = plain(strip());
        expect(text).toContain("1 من 1 شغالة. ما بقى فرع فاضي.");
        expect(text).toContain("إذا تضيفه هسه، ينخصم من محفظتك عن باقي هذا الشهر.");
    });

    it("Start: no POS, lists the plans that run a till with their prices and opens the plans", () => {
        state.branches = { data: status({ branch_price_iqd: null }), isError: false };
        renderPage();

        const text = plain(strip());
        expect(text).toContain("باقتك ما بيها كاشير.");
        expect(text).toContain("الفريق: 25,000 د.ع بالشهر · فرع كاشير: 15,000 د.ع بالشهر");
        expect(text).toContain("الأعمال: 89,000 د.ع بالشهر · فروع كاشير مشمولة: 1 · فرع كاشير: 15,000 د.ع بالشهر");
        expect(within(strip()).getByRole("link", { name: "شوف الباقات" }).getAttribute("href")).toBe(
            "/settings?section=billing&focus=plans",
        );
        fireEvent.click(screen.getByRole("button", { name: /ضيف أول محل/ }));
        expect(plain(screen.getByTestId("branch-limit-dialog"))).toContain("المحل يحتاج باقة بيها كاشير");
    });

    it("a manager who cannot buy hears who can, with no billing button", () => {
        state.branches = { data: status({ can_buy: false }), isError: false };
        renderPage();

        expect(plain(strip())).toContain("صاحب المتجر يكدر يضيف فرع من «الباقة والمحفظة».");
        expect(within(strip()).queryByRole("link")).toBeNull();
    });

    it("with a branch free, shows how many are open and opens the form", () => {
        state.branches = { data: status({ used: 1, limit: 2 }), isError: false };
        state.shops = [shop({})];
        renderPage();

        // The whole strip: the count and what a branch past the limit costs, never a raw key.
        expect(plain(strip())).toBe("فروع الكاشير · 1 من 2 شغالة.كل فرع إضافي: 15,000 د.ع بالشهر.");
        expect(plain(strip())).not.toContain("shops.branches.");
        expect(strip().getAttribute("data-room")).toBe("room");
        fireEvent.click(screen.getByRole("button", { name: /إضافة محل/ }));
        expect(screen.getByTestId("shop-form")).toBeTruthy();
        expect(screen.queryByTestId("branch-limit-dialog")).toBeNull();
    });

    it("when the status cannot be read, the add action opens the form as before (the guard still decides)", () => {
        state.branches = { data: undefined, isError: true };
        renderPage();

        expect(screen.queryByTestId("branch-allowance")).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "ضيف أول محل" }));
        expect(screen.getByTestId("shop-form")).toBeTruthy();
    });

    it("reads in English too", async () => {
        localStorage.setItem("schneiders_language", "en");
        state.branches = { data: status({}), isError: false };
        renderPage();

        await waitFor(() => expect(plain(strip())).toContain("Your plan includes no POS branch."));
        expect(plain(strip())).toContain("Each extra branch: IQD 15,000 a month.");
        expect(plain(strip())).toContain("Nothing is taken now. It is paid with your plan.");
        expect(within(strip()).getByRole("link", { name: "Add a branch" })).toBeTruthy();
    });

    it("reads in English with a branch free too", async () => {
        localStorage.setItem("schneiders_language", "en");
        state.branches = { data: status({ used: 1, limit: 2 }), isError: false };
        state.shops = [shop({})];
        renderPage();

        await waitFor(() => expect(plain(strip())).toContain("1 of 2 open."));
        expect(plain(strip())).toContain("Each extra branch: IQD 15,000 a month.");
        expect(plain(strip())).not.toContain("shops.branches.");
    });

    it("Business with Start waiting for the renewal: names Start as the reason and how to stay, not 'your plan has no POS'", () => {
        state.branches = { data: status({ plan: "professional", pending_plan: "starter", branch_price_iqd: null, paid_month: true }), isError: false };
        renderPage();

        const text = plain(strip());
        expect(text).toContain("باقة البداية اللي تنتقل إلها ويا دفعتك الجاية ما بيها كاشير.");
        expect(text).toContain("إذا تريد تبقى على باقة الأعمال، اختارها مرة ثانية من «الباقة والمحفظة».");
        expect(text).not.toContain("باقتك ما بيها كاشير.");
        // Not the list of plans with a till: the store is on one.
        expect(text).not.toContain("الباقات اللي بيها كاشير:");
        expect(within(strip()).getByRole("link", { name: "شوف الباقات" }).getAttribute("href")).toBe("/settings?section=billing&focus=plans");
        expect(plain(screen.getByRole("button", { name: /ضيف أول محل/ }))).toContain("تحتاج باقة ثانية");

        fireEvent.click(screen.getByRole("button", { name: /ضيف أول محل/ }));
        expect(screen.queryByTestId("shop-form")).toBeNull();
        const dialog = plain(screen.getByTestId("branch-limit-dialog"));
        expect(dialog).toContain("باقتك الجاية ما بيها مكان لمحل");
        expect(dialog).toContain("إذا تريد تبقى على باقة الأعمال، اختارها مرة ثانية من «الباقة والمحفظة».");
    });

    it("Business with Team waiting: a branch can be bought, and staying on Business is the other way", () => {
        state.branches = { data: status({ plan: "professional", pending_plan: "growth", paid_month: true }), isError: false };
        renderPage();

        const text = plain(strip());
        expect(text).toContain("باقة الفريق اللي تنتقل إلها ويا دفعتك الجاية ما بيها فرع كاشير مشمول.");
        expect(text).not.toContain("باقتك ما بيها فرع كاشير مشمول.");
        expect(text).toContain("كل فرع إضافي: 15,000 د.ع بالشهر.");
        expect(text).toContain("إذا تضيفه هسه، ينخصم من محفظتك عن باقي هذا الشهر.");
        expect(text).toContain("إذا تريد تبقى على باقة الأعمال، اختارها مرة ثانية من «الباقة والمحفظة».");
        expect(within(strip()).getByRole("link", { name: "ضيف فرع" }).getAttribute("href")).toBe(
            "/settings?section=billing&focus=addon-pos_branch",
        );
    });

    it("more shops open than the limit: says how many are over and how many branches one more shop needs", () => {
        state.branches = { data: status({ used: 1, limit: 0, plan: "professional", pending_plan: "growth", paid_month: true }), isError: false };
        state.shops = [shop({})];
        renderPage();

        const text = plain(strip());
        expect(text).toContain("1 شغالة، والحد 0 بس.");
        expect(text).toContain("حتى تفتح محل ثاني، ضيف فرعين: 30,000 د.ع بالشهر.");
        expect(text).toContain("هذا حد باقة الفريق اللي تنتقل إلها ويا دفعتك الجاية.");
        expect(text).not.toContain("1 من 0");
        expect(plain(screen.getByRole("button", { name: /إضافة محل/ }))).toContain("30,000 د.ع بالشهر");

        fireEvent.click(screen.getByRole("button", { name: /إضافة محل/ }));
        expect(plain(screen.getByTestId("branch-limit-dialog"))).toContain("تحتاج فروع كاشير إضافية");
    });

    it("room left under a waiting plan's limit: the count, the price, and whose limit it is", () => {
        state.branches = { data: status({ used: 1, limit: 2, plan: "professional", pending_plan: "growth", paid_month: true }), isError: false };
        state.shops = [shop({})];
        renderPage();

        expect(plain(strip())).toBe(
            "فروع الكاشير · 1 من 2 شغالة.كل فرع إضافي: 15,000 د.ع بالشهر.هذا حد باقة الفريق اللي تنتقل إلها ويا دفعتك الجاية.",
        );
        fireEvent.click(screen.getByRole("button", { name: /إضافة محل/ }));
        expect(screen.getByTestId("shop-form")).toBeTruthy();
    });

    it("staff under a waiting plan hear who can change it, with no billing button and no 'pick it again'", () => {
        state.branches = { data: status({ plan: "professional", pending_plan: "starter", branch_price_iqd: null, can_buy: false }), isError: false };
        renderPage();

        const text = plain(strip());
        expect(text).toContain("باقة البداية اللي تنتقل إلها ويا دفعتك الجاية ما بيها كاشير.");
        expect(text).toContain("صاحب المتجر يكدر يغيّر الباقة من «الباقة والمحفظة».");
        expect(text).not.toContain("اختارها مرة ثانية");
        expect(within(strip()).queryByRole("link")).toBeNull();
    });

    it("reads in English under a waiting plan too", async () => {
        localStorage.setItem("schneiders_language", "en");
        state.branches = { data: status({ plan: "professional", pending_plan: "starter", branch_price_iqd: null, paid_month: true }), isError: false };
        renderPage();

        await waitFor(() => expect(plain(strip())).toContain("The Start plan you move to with your next payment has no POS."));
        expect(plain(strip())).toContain("To stay on Business, pick it again in Plan & wallet.");
        expect(within(strip()).getByRole("link", { name: "See plans" })).toBeTruthy();
        expect(plain(strip())).not.toContain("shops.branches.");
    });

    it("switching a shop back on with no branch left explains the cost instead of trying", () => {
        state.branches = { data: status({ used: 1, limit: 1 }), isError: false };
        state.shops = [shop({}), shop({ id: "s2", name: "الكرادة", is_active: false })];
        renderPage();

        fireEvent.click(screen.getByRole("button", { name: "تشغيل" }));
        expect(setActive).not.toHaveBeenCalled();
        expect(screen.getByTestId("branch-limit-dialog")).toBeTruthy();

        // Switching one off always goes through.
        fireEvent.click(within(screen.getByTestId("branch-limit-dialog")).getByRole("button", { name: "مو هسه" }));
        fireEvent.click(screen.getByRole("button", { name: "إيقاف" }));
        expect(setActive).toHaveBeenCalledWith({ id: "s1", active: false }, expect.anything());
    });
});
