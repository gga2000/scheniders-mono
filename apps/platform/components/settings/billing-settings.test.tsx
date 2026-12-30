/// <reference types="vitest/globals" />
// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LanguageProvider } from "@/components/providers/language-provider";
import type { PlanLimitsData, SubscriptionData, WalletTransaction } from "@/hooks/use-billing";
import type { TenantRow } from "@/lib/frame-reads";
import type { TopupPaymentDetails, TopupRequest } from "@/hooks/use-wallet-topup";
import type { QiSavedCard } from "@/hooks/use-qi-topup";
import { hasRoomForTopup, receiptProblem } from "@/hooks/use-wallet-topup";
import type { BillingLock } from "@/hooks/use-billing-lock";
import type { AddonChangeResult, AddonKind, PlanChangeResult } from "@/hooks/use-plan-change";
import type { WhatsAppUsage } from "@/hooks/use-whatsapp-usage";

const state: {
    tenant: TenantRow;
    balance: number;
    transactions: WalletTransaction[];
    /** The month that is open could not be read. */
    monthFails: boolean;
    trialOrders: number;
    payment: TopupPaymentDetails;
    requests: TopupRequest[];
    qiEnabled: boolean;
    qiCanSaveCard: boolean;
    qiCard: QiSavedCard | null;
    sub: SubscriptionData;
    lock: BillingLock;
    addons: Record<AddonKind, number>;
    planQuote: PlanChangeResult | undefined;
    addonQuote: AddonChangeResult | undefined;
    whatsapp: WhatsAppUsage | undefined;
    search: string;
    /** The shop's own 30-day numbers the plans page shows on Start. */
    gateNumbers: Partial<Record<string, number>>;
} = {} as never;

const SAVED_CARD: QiSavedCard = {
    masked_pan: "521372******8582",
    payment_system: null,
    valid_to: null,
    auto_refill: true,
    refill_amount_iqd: 25_000,
    refill_below_iqd: 5_000,
    failures: 0,
};

const PLAN: PlanLimitsData = {
    plan: "starter",
    max_orders_per_month: -1,
    max_team_members: 1,
    order_price_iqd: 55,
    overage_price_iqd: 0,
    base_price_iqd: 9000,
    trial_days: 7,
    trial_order_cap: 50,
    whatsapp_message_price_iqd: 30,
    whatsapp_marketing_price_iqd: 80,
    features: {},
    self_serve: true,
    sort_order: 1,
    recommended: false,
    max_stores: 1,
    extra_member_price_iqd: null,
    pos_branch_price_iqd: null,
    pos_branches_included: 0,
    max_products: 50,
};

// The plans as plan_limits holds them after Fermi B1 (sort_order order).
const PLANS: PlanLimitsData[] = [
    PLAN,
    { ...PLAN, plan: "growth", base_price_iqd: 25_000, max_team_members: 3, sort_order: 2, recommended: true, pos_branch_price_iqd: 15_000, max_products: -1 },
    {
        ...PLAN,
        plan: "professional",
        base_price_iqd: 89_000,
        order_price_iqd: 40,
        max_team_members: 8,
        max_products: -1,
        max_stores: 3,
        sort_order: 3,
        extra_member_price_iqd: 5000,
        pos_branch_price_iqd: 15_000,
        pos_branches_included: 1,
    },
    { ...PLAN, plan: "enterprise", base_price_iqd: 100_000, order_price_iqd: 100, max_team_members: -1, max_stores: -1, self_serve: false, sort_order: 4, pos_branches_included: -1, max_products: -1 },
    { ...PLAN, plan: "internal", base_price_iqd: 0, order_price_iqd: 0, max_team_members: -1, max_stores: -1, self_serve: false, sort_order: 4, pos_branches_included: -1, max_products: -1 },
];

const LOCK: BillingLock = {
    locked: false,
    reason: null,
    since: null,
    orders_left: null,
    allowance: 50,
    plan: "starter",
    price_iqd: 9000,
    balance_iqd: 20_000,
    daily_spend_iqd: null,
    can_pay: true,
    previous_store: false,
    renewal_off: false,
    order_fee_iqd: null,
};

const SUB: SubscriptionData = {
    id: "s1",
    plan: "starter",
    status: "active",
    current_period_start: "2026-11-01T00:00:00Z",
    current_period_end: "2026-12-01T00:00:00Z",
    cancel_at: null,
    cancelled_at: null,
    pending_plan: null,
    plan_change_at: null,
};

vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ tenantId: "t1" }) }));
vi.mock("@/hooks/use-tenant", () => ({
    useTenant: () => ({ data: state.tenant, isLoading: false }),
}));

vi.mock("@/hooks/use-billing", () => ({
    useBilling: () => ({
        wallet: { balance_iqd: state.balance, threshold_iqd: 5000, total_charged_iqd: 0, total_topped_up_iqd: 0 },
        subscription: state.sub,
        allPlans: PLANS,
        isLoading: false,
        refetch: () => undefined,
    }),
    useTrialOrderCount: (enabled: boolean) => ({ data: enabled ? state.trialOrders : undefined }),
}));

const readMonthAgain = vi.fn();
vi.mock("@/hooks/use-wallet-month", () => ({
    // Newest first in the state, oldest first from the read. Every row sits in the month that is open.
    useWalletMonth: (_tenant: string, _month: string, current: boolean, wanted: boolean) => {
        const failed = current && state.monthFails;
        return {
            data: wanted && !failed ? { transactions: current ? [...state.transactions].reverse() : [], openingBalance: 0 } : undefined,
            isError: failed,
            refetch: readMonthAgain,
        };
    },
}));
/** Whether the wallet history is near the screen: it reads nothing before. */
let nearScreen = true;
class ScreenWatcher {
    constructor(private readonly seen: (entries: { target: Element; isIntersecting: boolean }[]) => void) {}
    observe(target: Element) { this.seen([{ target, isIntersecting: nearScreen }]); }
    unobserve() {}
    disconnect() {}
}
vi.mock("@/hooks/use-billing-lock", async (importOriginal) => {
    const real = await importOriginal<typeof import("@/hooks/use-billing-lock")>();
    return { ...real, useBillingLock: () => ({ data: state.lock }) };
});

const applyPlan = vi.fn();
const applyAddon = vi.fn();
const quotedPlans: (string | null)[] = [];
vi.mock("@/hooks/use-plan-change", async (importOriginal) => {
    const real = await importOriginal<typeof import("@/hooks/use-plan-change")>();
    return {
        ...real,
        useTenantAddons: () => ({ data: state.addons }),
        usePlanQuote: (plan: string | null) => {
            quotedPlans.push(plan);
            return { data: plan ? state.planQuote : undefined, isLoading: false, isError: false };
        },
        useAddonQuote: () => ({ data: state.addonQuote, isLoading: false, isError: false }),
        useApplyPlanChange: () => ({ isPending: false, mutate: applyPlan }),
        useApplyAddonChange: () => ({ isPending: false, mutate: applyAddon }),
    };
});

const setRenewal = vi.fn();
vi.mock("@/hooks/use-shop-renewal", async (importOriginal) => {
    const real = await importOriginal<typeof import("@/hooks/use-shop-renewal")>();
    return { ...real, useSetRenewal: () => ({ isPending: false, mutate: setRenewal }) };
});

vi.mock("@/hooks/use-plan-gate-numbers", () => ({
    usePlanGateNumber: (feature: string | null, enabled: boolean) => (enabled && feature ? (state.gateNumbers[feature] ?? null) : null),
}));

vi.mock("@/hooks/use-whatsapp-usage", () => ({
    useWhatsAppUsage: () => ({ data: state.whatsapp }),
}));

const submitTopup = vi.fn();
vi.mock("@/hooks/use-wallet-topup", async (importOriginal) => {
    const real = await importOriginal<typeof import("@/hooks/use-wallet-topup")>();
    return {
        ...real,
        useWalletTopup: () => ({
            paymentDetails: state.payment,
            paymentDetailsLoading: false,
            requests: state.requests,
            requestsLoading: false,
            submit: { isPending: false, mutate: submitTopup },
        }),
    };
});

const qiPay = vi.fn();
const qiCardUpdate = vi.fn();
const qiCardRemove = vi.fn();
vi.mock("@/hooks/use-qi-topup", async (importOriginal) => {
    const real = await importOriginal<typeof import("@/hooks/use-qi-topup")>();
    return {
        ...real,
        useQiTopup: () => ({ enabled: state.qiEnabled, canSaveCard: state.qiCanSaveCard, pay: { isPending: false, isSuccess: false, mutate: qiPay } }),
        useQiSavedCard: () => ({
            card: state.qiCard,
            refresh: vi.fn(),
            update: { isPending: false, mutate: qiCardUpdate },
            remove: { isPending: false, mutate: qiCardRemove },
        }),
    };
});

// The pick-who-pauses list reads the team itself (pause-people.test.tsx); here only what the dialog hands it.
vi.mock("@/components/settings/billing/pause-people", () => ({
    PausePeople: ({ plan, seatLimit, needed }: { plan: string; seatLimit: number; needed: number }) => (
        <div data-testid="pause-people">{`${plan}:${seatLimit}:${needed}`}</div>
    ),
}));

vi.mock("next/navigation", () => ({
    useSearchParams: () => new URLSearchParams(state.search),
    useRouter: () => ({ replace: vi.fn() }),
    usePathname: () => "/settings",
}));

const { BillingSettings } = await import("./billing-settings");

const client = new QueryClient();

function tenant(status: string, trialEndsAt: string | null): TenantRow {
    return { id: "t1", slug: "shop", status, trial_ends_at: trialEndsAt, plan: "starter", restrictions: null, display_id: 1, is_demo: false, wholesale_on: false, created_at: "2026-01-01T00:00:00Z", business_types: [] };
}

function tx(partial: Partial<WalletTransaction>): WalletTransaction {
    return {
        id: Math.random().toString(36),
        type: "charge",
        amount_iqd: -55,
        balance_after_iqd: 1000,
        description: null,
        payment_method: null,
        reference_id: null,
        created_at: "2026-11-09T10:00:00Z",
        ...partial,
    };
}

function request(partial: Partial<TopupRequest>): TopupRequest {
    return {
        id: "r",
        amount_iqd: 25_000,
        method: "zain_cash",
        created_at: "2026-11-08T10:00:00Z",
        decided_at: null,
        outcome: null,
        credited_iqd: null,
        reject_reason: null,
        receipt_no: null,
        ...partial,
    };
}

function page() {
    return (
        <QueryClientProvider client={client}>
            <LanguageProvider><BillingSettings /></LanguageProvider>
        </QueryClientProvider>
    );
}

function show() {
    return render(page());
}

/** The pay form loads on its own, for a shop that opens it. */
async function openPayForm() {
    fireEvent.click(screen.getByText("شحن المحفظة"));
    return screen.findByTestId("topup-form");
}

/** The wallet history is one line a month: this opens the current one. */
function openMonth() {
    fireEvent.click(within(screen.getByTestId("wallet-history")).getAllByRole("button")[0]);
}

beforeEach(() => {
    nearScreen = true;
    vi.stubGlobal("IntersectionObserver", ScreenWatcher);
    state.tenant = tenant("active", null);
    state.balance = 20_000;
    state.transactions = [];
    state.monthFails = false;
    readMonthAgain.mockReset();
    state.trialOrders = 0;
    state.payment = {
        zain_cash: "07701234567",
        qi_card: null,
        qi_card_name: null,
        support_whatsapp: null,
        working_hours: null,
        legal_name: null,
    };
    state.search = "";
    state.gateNumbers = {};
    submitTopup.mockReset();
    state.requests = [];
    state.qiEnabled = false;
    state.qiCanSaveCard = true;
    state.qiCard = null;
    // A paid month that is still running whenever the tests run.
    state.sub = { ...SUB, current_period_end: new Date(Date.now() + 15 * 86_400_000).toISOString() };
    state.lock = { ...LOCK };
    state.addons = { extra_member: 0, pos_branch: 0 };
    state.planQuote = undefined;
    state.addonQuote = undefined;
    state.whatsapp = { trial: false, trial_sent: 0, trial_cap: 200, paused: false, month_start: "2026-10-31T21:00:00Z", month: [] };
    quotedPlans.length = 0;
    applyPlan.mockReset();
    applyAddon.mockReset();
    setRenewal.mockReset();
    qiPay.mockReset();
    qiCardUpdate.mockReset();
    qiCardRemove.mockReset();
});
afterEach(cleanup);

describe("BillingSettings", () => {
    it("trial: shows days and orders left, and no wallet warning on an empty wallet", () => {
        state.tenant = tenant("trial", new Date(Date.now() + 4 * 86_400_000).toISOString());
        state.balance = 0;
        state.trialOrders = 12;
        state.lock = { ...LOCK, balance_iqd: 0, daily_spend_iqd: 900 };
        show();
        const card = screen.getByTestId("billing-plan-card").textContent ?? "";
        expect(card).toContain("تجربة مجانية");
        expect(card).toContain("باقي 4 أيام");
        expect(card).toContain("12 من 50 طلب");
        expect(screen.queryByTestId("wallet-runway")).toBeNull();
    });

    it("an ended, unpaid trial says it ended instead of 'ends today'", () => {
        state.tenant = tenant("trial", new Date(Date.now() - 86_400_000).toISOString());
        show();
        const card = screen.getByTestId("billing-plan-card").textContent ?? "";
        expect(card).toContain("التجربة خلصت");
        expect(card).toContain("خلصت");
        expect(card).not.toContain("تخلص اليوم");
    });

    it("the shop's admin turns renewal off, saying why only if it wants to, and back on with one press", () => {
        show();
        const row = screen.getByTestId("renewal-switch");
        expect(row.textContent).toContain("يتجدد وحده كل شهر");
        fireEvent.click(within(row).getByRole("switch"));
        const dialog = screen.getByTestId("renewal-dialog");
        expect(dialog.textContent).toContain("متجرك يبقى شغّال بكل أدواته ليوم");
        // The month's end locks the tools; the store itself still takes its plan's allowance of orders.
        expect(dialog.textContent).toContain("ويبقى لمتجرك 50 طلب بس");
        const stop = within(dialog).getByTestId("renewal-stop") as HTMLButtonElement;
        expect(setRenewal).not.toHaveBeenCalled();
        fireEvent.click(stop);
        expect(setRenewal.mock.calls[0][0]).toEqual({ on: false, reason: null });
        fireEvent.click(within(dialog).getByRole("button", { name: "ما إجتني طلبات" }));
        fireEvent.click(stop);
        expect(setRenewal.mock.calls[1][0]).toEqual({ on: false, reason: "no_orders" });
        cleanup();

        state.lock = { ...LOCK, renewal_off: true };
        show();
        expect(screen.getByTestId("renewal-switch").textContent).toContain("التجديد الشهري مطفي");
        // What it leads to stays in sight, not only in the window that asked.
        expect(screen.getByTestId("renewal-switch").textContent).toContain("وبعدها يبقى لمتجرك 50 طلب بس");
        expect(screen.getByTestId("renewal-switch").textContent).not.toContain("يتجدد وحده كل شهر");
        fireEvent.click(screen.getByRole("switch", { name: "يتجدد وحده كل شهر" }));
        expect(setRenewal.mock.calls[2][0]).toEqual({ on: true });
    });

    it("no renewal switch in a trial, while locked, or for someone who may not pay", () => {
        state.lock = { ...LOCK, can_pay: false };
        show();
        expect(screen.queryByTestId("renewal-switch")).toBeNull();
        cleanup();
        state.lock = { ...LOCK, locked: true, reason: "unpaid" };
        show();
        expect(screen.queryByTestId("renewal-switch")).toBeNull();
        cleanup();
        state.lock = { ...LOCK };
        state.tenant = tenant("trial", new Date(Date.now() + 4 * 86_400_000).toISOString());
        show();
        expect(screen.queryByTestId("renewal-switch")).toBeNull();
    });

    it("a paying shop under 3 days of its own spend is told calmly how long the wallet lasts", async () => {
        // 900 a day: 3 days = 2,700. 1,800 lasts about 2 days.
        state.balance = 1800;
        state.lock = { ...LOCK, balance_iqd: 1800, daily_spend_iqd: 900 };
        show();
        const note = screen.getByTestId("wallet-runway");
        expect(note.textContent).toContain("رصيدك يكفي تقريباً يومين");
        expect(note.textContent).toContain("المحفظة تدفع أجور الطلبات المسلَّمة ورسائل واتساب");
        expect(note.textContent).toMatch(/\u2067900 د.ع\u2069 باليوم/);
        expect(note.className).not.toMatch(/amber|red|rose/);
        // Its button opens the form with a month: 9,000 + 30 x 900 - 1,800 = 34,200, to 35,000.
        fireEvent.click(within(note).getByRole("button"));
        expect((await screen.findByTestId("topup-amount")).textContent).toContain("35,000");
        expect(screen.getByTestId("topup-suggested").textContent).toMatch(/^يكفي \u206735,000 د.ع\u2069 لشهر: الباقة وأجور الطلبات والرسائل حسب آخر 7 أيام$/);
    });

    it("a paying shop with 3 days in its wallet, or no daily spend, sees no note, and the next renewal", () => {
        state.balance = 2700;
        state.lock = { ...LOCK, balance_iqd: 2700, daily_spend_iqd: 900 };
        show();
        expect(screen.queryByTestId("wallet-runway")).toBeNull();
        expect(screen.getByTestId("billing-plan-card").textContent).toContain("الجاي:");
        cleanup();
        state.balance = 0;
        state.lock = { ...LOCK, balance_iqd: 0, daily_spend_iqd: 0 };
        show();
        expect(screen.queryByTestId("wallet-runway")).toBeNull();
    });

    it("renewal switched off: the month ends and is not charged, so no charge is announced", () => {
        state.lock = { ...LOCK, renewal_off: true };
        show();
        const card = screen.getByTestId("billing-plan-card").textContent ?? "";
        expect(card).toContain("التجديد الشهري مطفي");
        expect(card).not.toContain("ينخصم");
        cleanup();
        // Once the month is over there is no end to announce.
        state.sub = { ...SUB, status: "past_due", current_period_end: new Date(Date.now() - 86_400_000).toISOString() };
        show();
        expect(screen.getByTestId("billing-plan-card").textContent).not.toMatch(/مطفي|ينخصم/);
    });

    it("says the order fee this month really takes, not the list's after a price change", () => {
        state.lock = { ...LOCK, order_fee_iqd: 40 };
        show();
        expect(screen.getByTestId("billing-plan-card").textContent).toMatch(/40/);
        expect(screen.getByTestId("billing-plan-card").textContent).not.toMatch(/55/);
        expect(screen.getByTestId("plan-option-starter").textContent).toMatch(/40/);
        expect(screen.getByTestId("plan-option-growth").textContent).toMatch(/55/);
        expect(document.querySelector('[data-setting="wallet"]')?.textContent).toMatch(/40/);
    });

    it("an empty wallet says WhatsApp messages wait and orders go on", () => {
        state.balance = -300;
        state.lock = { ...LOCK, balance_iqd: -300, daily_spend_iqd: 900 };
        show();
        const note = screen.getByTestId("wallet-runway");
        expect(note.textContent).toContain("نفد رصيد المحفظة");
        expect(note.textContent).toContain("الطلبات تمشي عادي");
    });

    it("a locked shop gets no wallet note: the lock screen already says what to pay", () => {
        state.balance = 100;
        state.lock = { ...LOCK, locked: true, reason: "unpaid", balance_iqd: 100, daily_spend_iqd: 900 };
        show();
        expect(screen.queryByTestId("wallet-runway")).toBeNull();
    });

    it("wallet history reads in Arabic", () => {
        state.transactions = [
            tx({ description: "Delivered order 4370" }),
            tx({ description: "WhatsApp message 4371", amount_iqd: -50 }),
            tx({ description: "WhatsApp confirmation 4372", amount_iqd: -30 }),
            tx({ description: "WhatsApp offer 4373", amount_iqd: -80 }),
            tx({ description: "Monthly subscription - starter plan", amount_iqd: -9000 }),
            tx({ description: "AI product photo", amount_iqd: -100 }),
            tx({ type: "topup", amount_iqd: 25_000, payment_method: "zain_cash", description: "Top-up by Zain Cash" }),
        ];
        show();
        openMonth();
        expect(screen.getByText("طلب واصل #4370")).toBeTruthy();
        expect(screen.getByText("رسالة واتساب، طلب #4371")).toBeTruthy();
        expect(screen.getByText("واتساب تأكيد، طلب #4372")).toBeTruthy();
        expect(screen.getByText("واتساب تذكير أو عرض، طلب #4373")).toBeTruthy();
        expect(screen.getByText("الاشتراك الشهري")).toBeTruthy();
        expect(screen.getByText("صورة منتج احترافية")).toBeTruthy();
        expect(screen.getByText("شحن · زين كاش")).toBeTruthy();
    });

    it("a busy month opens on its newest ten movements and shows a hundred more at a time", () => {
        state.transactions = Array.from({ length: 130 }, (_, i) => tx({ id: `m${i}`, description: `Delivered order ${i}` }));
        show();
        openMonth();
        const rows = () => screen.queryAllByText(/^طلب واصل #/).length;
        expect(rows()).toBe(10);
        expect(screen.getByText("طلب واصل #0")).toBeTruthy();
        fireEvent.click(screen.getByText("اعرض أكثر (باقي 120)"));
        expect(rows()).toBe(110);
        fireEvent.click(screen.getByText("اعرض أكثر (باقي 20)"));
        expect(rows()).toBe(130);
        fireEvent.click(screen.getByText("اعرض أقل"));
        expect(rows()).toBe(10);
    });

    it("the months are read only once their card is near the screen", () => {
        nearScreen = false;
        state.transactions = [tx({ description: "Delivered order 4370" })];
        show();
        expect((within(screen.getByTestId("wallet-history")).getAllByRole("button")[0] as HTMLButtonElement).disabled).toBe(true);
    });

    it("a month that could not be read says so, and a press reads it again", () => {
        state.monthFails = true;
        show();
        const [month] = within(screen.getByTestId("wallet-history")).getAllByRole("button");
        expect(month.textContent).toContain("ما كدرنا نحمّل هذا الشهر. اضغط حتى نجرّب مرة ثانية.");
        fireEvent.click(month);
        expect(readMonthAgain).toHaveBeenCalledTimes(1);
        expect(month.getAttribute("aria-expanded")).toBe("false");
    });

    it("top-up form shows our number, and says so when the number is not set", async () => {
        show();
        await openPayForm();
        expect(screen.getByTestId("topup-number").textContent).toBe("07701234567");
        fireEvent.click(screen.getByText("كي كارد"));
        expect(screen.getByText("رقم الدفع بعده مو جاهز. تواصل ويا الدعم.")).toBeTruthy();
        expect((screen.getByTestId("topup-send") as HTMLButtonElement).disabled).toBe(true);
    });

    it("with Qi card payments on: Qi opens Qi's page with the amount, no receipt; Zain Cash keeps the receipt", async () => {
        state.qiEnabled = true;
        show();
        await openPayForm();
        expect(screen.getByTestId("qi-pay")).toBeTruthy();
        expect(screen.queryByTestId("topup-file")).toBeNull();
        fireEvent.click(screen.getByTestId("qi-pay-button"));
        expect(qiPay).toHaveBeenCalledWith({ amount: 50_000, locale: "ar", saveCard: true }, expect.anything());
        fireEvent.click(screen.getByText("زين كاش"));
        expect(screen.queryByTestId("qi-pay")).toBeNull();
        expect(screen.getByTestId("topup-number").textContent).toBe("07701234567");
    });

    it("Qi pay offers to save the card for auto refill, and sends no save when switched off", async () => {
        state.qiEnabled = true;
        show();
        await openPayForm();
        expect(screen.getByText("احفظ البطاقة للشحن التلقائي")).toBeTruthy();
        fireEvent.click(screen.getByTestId("qi-save-card").querySelector("button") as HTMLButtonElement);
        fireEvent.click(screen.getByTestId("qi-pay-button"));
        expect(qiPay).toHaveBeenCalledWith({ amount: 50_000, locale: "ar", saveCard: false }, expect.anything());
    });

    it("does not offer to save the card while card saving is not set up", async () => {
        state.qiEnabled = true;
        state.qiCanSaveCard = false;
        show();
        await openPayForm();
        expect(screen.queryByTestId("qi-save-card")).toBeNull();
        fireEvent.click(screen.getByTestId("qi-pay-button"));
        expect(qiPay).toHaveBeenCalledWith({ amount: 50_000, locale: "ar", saveCard: false }, expect.anything());
    });

    it("names the saved card's brand when Qi told us", () => {
        state.qiEnabled = true;
        state.qiCard = { ...SAVED_CARD, payment_system: "MASTER_CARD" };
        show();
        expect(screen.getByTestId("qi-auto-refill").textContent).toContain("Mastercard تنتهي بـ 8582");
    });

    it("with a saved card: shows auto refill with the card ending, changes the amount, removes the card", async () => {
        state.qiEnabled = true;
        state.qiCard = { ...SAVED_CARD };
        show();
        const panel = screen.getByTestId("qi-auto-refill");
        expect(panel.textContent).toContain("بطاقة تنتهي بـ 8582");
        expect(panel.textContent).toMatch(/نشحن \u206725,000 د.ع\u2069/);
        fireEvent.click(screen.getByText(/^\u2067100,000 د.ع\u2069$/));
        expect(qiCardUpdate).toHaveBeenCalledWith({ refillAmount: 100_000 }, expect.anything());
        fireEvent.click(screen.getByTestId("qi-auto-refill-switch"));
        expect(qiCardUpdate).toHaveBeenCalledWith({ autoRefill: false }, expect.anything());
        fireEvent.click(screen.getByTestId("qi-remove-card"));
        expect(qiCardRemove).toHaveBeenCalled();
        // A saved card is kept: the pay form no longer offers to save one.
        await openPayForm();
        expect(screen.queryByTestId("qi-save-card")).toBeNull();
    });

    it("says auto refill stopped after 3 failed charges", () => {
        state.qiEnabled = true;
        state.qiCard = { ...SAVED_CARD, auto_refill: false, failures: 3 };
        show();
        expect(screen.getByTestId("qi-auto-refill").textContent).toContain("الشحن التلقائي وكف بعد 3 محاولات فاشلة");
    });

    it("hides the saved card when Qi payments are off", () => {
        state.qiCard = { ...SAVED_CARD };
        show();
        expect(screen.queryByTestId("qi-auto-refill")).toBeNull();
    });

    it("lists the shop's receipts with their state", () => {
        state.requests = [
            request({ id: "r1", amount_iqd: 50_000, method: "qi_card", created_at: "2026-11-09T10:00:00Z" }),
            request({ id: "r2", outcome: "approved", decided_at: "2026-11-08T11:00:00Z", credited_iqd: 25_000, receipt_no: 3 }),
        ];
        show();
        const list = screen.getByTestId("topup-requests").textContent ?? "";
        expect(list).toContain("قيد المراجعة");
        expect(list).toContain("انضاف");
    });

    it("an approved receipt shows what really arrived and offers its printed receipt", () => {
        state.requests = [request({ id: "r2", amount_iqd: 10_000, outcome: "approved", decided_at: "2026-11-08T11:00:00Z", credited_iqd: 9000, receipt_no: 3 })];
        show();
        const row = screen.getByTestId("topup-request-r2");
        expect(row.textContent).toMatch(/حوّلت \u206710,000 د.ع\u2069، ووصلنا \u20679,000 د.ع\u2069/);
        expect(within(row).getByText("طباعة الوصل")).toBeTruthy();
    });

    it("a refused receipt says why, and the newest one opens the form to send again", async () => {
        state.requests = [
            request({ id: "r3", outcome: "rejected", decided_at: "2026-11-09T11:00:00Z", reject_reason: "الوصل مقطوع" }),
            request({ id: "r4", outcome: "rejected", decided_at: "2026-11-08T11:00:00Z", reject_reason: "حساب آخر" }),
        ];
        show();
        expect(screen.getByTestId("topup-request-r3").textContent).toContain("السبب: الوصل مقطوع");
        expect(screen.getByTestId("topup-request-r4").textContent).toContain("السبب: حساب آخر");
        // Where the payment is stops at the check, with the reason and the way to send it again.
        const track = await screen.findByTestId("payment-track");
        expect(track.textContent).toContain("ما انقبل");
        expect(track.textContent).toContain("السبب: الوصل مقطوع");
        expect(screen.getAllByText("دز الوصل مرة ثانية")).toHaveLength(2);
        expect(screen.queryByTestId("topup-form")).toBeNull();
        fireEvent.click(within(track).getByText("دز الوصل مرة ثانية"));
        expect(await screen.findByTestId("topup-form")).toBeTruthy();
        expect(screen.queryByTestId("payment-track")).toBeNull();
    });

    it("the Qi transfer shows the account name, so the shop can check it before sending", async () => {
        state.payment = { ...state.payment, qi_card: "7111 2222 3333", qi_card_name: "شركة فيرمي" };
        show();
        await openPayForm();
        fireEvent.click(screen.getByText("كي كارد"));
        expect(screen.getByTestId("topup-number").textContent).toBe("7111 2222 3333");
        expect(screen.getByTestId("topup-account-name").textContent).toBe("باسم: شركة فيرمي");
        fireEvent.click(screen.getByText("زين كاش"));
        expect(screen.queryByTestId("topup-account-name")).toBeNull();
    });

    it("opens on the method that has a number when only Qi is set", async () => {
        state.payment = { ...state.payment, zain_cash: null, qi_card: "7111222333", qi_card_name: "علي" };
        show();
        await openPayForm();
        expect(screen.getByTestId("topup-number").textContent).toBe("7111222333");
        expect(screen.getByTestId("topup-account-name").textContent).toBe("باسم: علي");
    });

    it("a locked shop opened from the lock screen lands on the form with what its plan still needs", async () => {
        state.search = "section=billing&pay=1";
        state.balance = 1200;
        state.lock = { ...LOCK, locked: true, reason: "unpaid", balance_iqd: 1200 };
        show();
        await screen.findByTestId("topup-form");
        expect(screen.getByTestId("topup-amount").textContent).toContain("8,000");
        expect(screen.getByTestId("topup-suggested").textContent).toMatch(/^يكفي \u20678,000 د.ع\u2069 لدفع باقتك$/);
        // The amount is only read until the shop wants another one.
        expect(screen.queryByLabelText("المبلغ اللي حوّلته")).toBeNull();
        fireEvent.click(screen.getByText("غيّره"));
        fireEvent.change(screen.getByLabelText("المبلغ اللي حوّلته"), { target: { value: "12000" } });
        expect(screen.getByTestId("topup-amount").textContent).toContain("12,000");
        expect(screen.queryByTestId("topup-suggested")).toBeNull();
    });

    it("a paying shop whose wallet covers its plan and its spend gets no suggestion and picks its amount", async () => {
        show();
        await openPayForm();
        expect((screen.getByLabelText("المبلغ اللي حوّلته") as HTMLInputElement).value).toBe("50000");
        expect(screen.queryByTestId("topup-suggested")).toBeNull();
    });

    it("three taps: copy the number, drop the receipt, send it", async () => {
        const writeText = vi.fn(async () => undefined);
        vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
        // jsdom has neither.
        Object.assign(URL, { createObjectURL: () => "blob:receipt", revokeObjectURL: () => undefined });
        submitTopup.mockImplementation((_input: unknown, options: { onSuccess: () => void }) => options.onSuccess());
        show();
        await openPayForm();
        fireEvent.click(screen.getByText("نسخ"));
        expect(await screen.findByText("انتسخ")).toBeTruthy();
        expect(writeText).toHaveBeenCalledWith("07701234567");
        const receipt = new File(["x"], "receipt.jpg", { type: "image/jpeg" });
        expect((screen.getByTestId("topup-send") as HTMLButtonElement).disabled).toBe(true);
        fireEvent.drop(screen.getByText("صورة الوصل").closest("button") as HTMLButtonElement, { dataTransfer: { files: [receipt] } });
        expect(screen.getByText("receipt.jpg")).toBeTruthy();
        fireEvent.click(screen.getByText("دزّها"));
        expect(submitTopup).toHaveBeenCalledWith({ amount: 50_000, method: "zain_cash", file: receipt }, expect.anything());
        // Sent: the form is done, the line takes over.
        expect(screen.queryByTestId("topup-form")).toBeNull();
        vi.unstubAllGlobals();
    });

    it("refuses a file that cannot be a receipt and keeps the one it had", async () => {
        show();
        await openPayForm();
        fireEvent.change(screen.getByTestId("topup-file"), { target: { files: [new File(["x"], "receipt.pdf", { type: "application/pdf" })] } });
        fireEvent.change(screen.getByTestId("topup-file"), { target: { files: [new File(["x"], "notes.txt", { type: "text/plain" })] } });
        expect(screen.getByText("receipt.pdf")).toBeTruthy();
        expect(screen.queryByText("notes.txt")).toBeNull();
    });

    it("follows a sent receipt: being checked, with our hours and how to reach us, then in the wallet", async () => {
        state.payment = { ...state.payment, working_hours: "السبت إلى الخميس، 10 إلى 6", support_whatsapp: "+964 770 123 4567" };
        state.requests = [request({ id: "r9" })];
        const view = show();
        const track = await screen.findByTestId("payment-track");
        expect(track.dataset.state).toBe("pending");
        expect(within(track).getByText("ندقّقه").closest("li")?.getAttribute("aria-current")).toBe("step");
        expect(track.textContent).toContain("نخلّصه خلال ساعة بأوقات الدوام");
        expect(track.textContent).toContain("أوقات الدوام: السبت إلى الخميس، 10 إلى 6");
        expect((within(track).getByText("راسلنا على واتساب").closest("a") as HTMLAnchorElement).href).toBe("https://wa.me/9647701234567");
        // Our team accepts it while the page is open.
        state.requests = [request({ id: "r9", outcome: "approved", decided_at: "2026-11-08T11:00:00Z", credited_iqd: 25_000 })];
        view.rerender(page());
        const done = await screen.findByTestId("payment-track");
        expect(done.dataset.state).toBe("approved");
        expect(within(done).getByText("صارت بمحفظتك").closest("li")?.getAttribute("aria-current")).toBe("step");
        // Opened later, an accepted receipt is only in the list.
        cleanup();
        show();
        expect(screen.queryByTestId("payment-track")).toBeNull();
    });

    it("a locked shop sees its shop open at the end of the line, once it is", async () => {
        state.lock = { ...LOCK, locked: true, reason: "unpaid", balance_iqd: 0 };
        state.requests = [request({ id: "r9" })];
        const view = show();
        expect((await screen.findByTestId("payment-track")).textContent).toContain("محلك مفتوح");
        state.requests = [request({ id: "r9", outcome: "approved", decided_at: "2026-11-08T11:00:00Z", credited_iqd: 1000 })];
        view.rerender(page());
        // Accepted, but not enough to open it: the money is in the wallet and no more is said.
        expect((await screen.findByTestId("payment-track")).textContent).toContain("صارت بمحفظتك");
        state.lock = LOCK;
        view.rerender(page());
        expect((await screen.findByTestId("payment-track")).textContent).toContain("محلك مفتوح");
    });
});

describe("BillingSettings plans (Fermi B1)", () => {
    const UPGRADE: PlanChangeResult = {
        success: true,
        kind: "upgrade",
        plan: "growth",
        current_plan: "starter",
        pending_plan: null,
        monthly_iqd: 25_000,
        order_fee_iqd: 55,
        charge_now_iqd: 8000,
        effective_at: "2026-11-16T00:00:00Z",
        period_end: "2026-12-01T00:00:00Z",
        seat_limit: 3,
        seats_used: 1,
        balance_iqd: 20_000,
        balance_ok: true,
    };

    it("shows the three plans with their prices, Team as the most chosen, Custom as contact us, and no Internal", () => {
        show();
        const picker = screen.getByTestId("plan-picker").textContent ?? "";
        expect(picker).toContain("البداية");
        expect(picker).toContain("الفريق");
        expect(picker).toContain("الأعمال");
        expect(picker).not.toContain("داخلي");
        const team = screen.getByTestId("plan-option-growth").textContent ?? "";
        expect(team).toContain("الأكثر اختياراً");
        expect(team).toMatch(/\u206725,000 د.ع\u2069 بالشهر/);
        expect(team).toContain("+ 55 دينار على كل طلب واصل، والراجع ببلاش");
        expect(team).toContain("رسائل واتساب من محفظتك");
        expect(screen.getByTestId("plan-option-starter").textContent).not.toContain("الأكثر اختياراً");
        expect(screen.getByTestId("plan-option-starter").textContent).toContain("باقتك الحالية");
        expect(screen.getByTestId("plan-option-professional").textContent).toContain("+ 40 دينار على كل طلب واصل");
        expect(screen.getByTestId("plan-option-professional").textContent).toContain("فروع كاشير مشمولة: 1");
        expect(screen.getByTestId("plan-option-custom").textContent).toContain("خاص");
        expect(screen.getByTestId("billing-plan-card").textContent).toContain("باقتك: البداية");
    });

    it("the calculator adds the fee on delivered orders to each plan", () => {
        show();
        fireEvent.change(screen.getByTestId("plan-calc-orders"), { target: { value: "1000" } });
        expect(screen.getByTestId("plan-calc-starter").textContent).toMatch(/\u206764,000 د.ع\u2069/);
        expect(screen.getByTestId("plan-calc-growth").textContent).toMatch(/\u206780,000 د.ع\u2069/);
        expect(screen.getByTestId("plan-calc-professional").textContent).toMatch(/\u2067129,000 د.ع\u2069/);
    });

    it("an admin choosing a bigger plan sees what is taken now, and confirms it", () => {
        state.planQuote = UPGRADE;
        show();
        fireEvent.click(screen.getByText("اختار الفريق"));
        expect(quotedPlans).toContain("growth");
        const dialog = screen.getByTestId("plan-change-dialog").textContent ?? "";
        expect(dialog).toMatch(/الفريق تبدي هسه. ينخصم \u20678,000 د.ع\u2069 من محفظتك عن باقي هذا الشهر./);
        expect(dialog).toContain("أعضاء الفريق: 1 من 3");
        fireEvent.click(screen.getByTestId("plan-change-confirm"));
        expect(applyPlan).toHaveBeenCalledWith("growth", expect.anything());
    });

    it("a wallet that cannot pay the upgrade cannot confirm it", () => {
        state.planQuote = { ...UPGRADE, balance_iqd: 3000, balance_ok: false };
        show();
        fireEvent.click(screen.getByText("اختار الفريق"));
        expect(screen.getByTestId("plan-change-dialog").textContent).toMatch(/محفظتك ناقصها \u20675,000 د.ع\u2069/);
        expect((screen.getByTestId("plan-change-confirm") as HTMLButtonElement).disabled).toBe(true);
    });

    it("a smaller plan the team does not fit in is refused with the numbers", () => {
        state.sub = { ...state.sub, plan: "growth" };
        state.planQuote = { success: false, error: "too_many_members", seats_used: 4, seat_limit: 1, plan: "starter" };
        show();
        fireEvent.click(screen.getByText("اختار البداية"));
        expect(screen.getByTestId("plan-change-dialog").textContent).toContain("عندك 4 أعضاء بالفريق، والبداية تسمح بـ 1.");
        // Then who pauses: three of the four have to stop for Start's one seat.
        expect(screen.getByTestId("pause-people").textContent).toBe("starter:1:3");
        expect((screen.getByTestId("plan-change-confirm") as HTMLButtonElement).disabled).toBe(true);
    });

    it("in the trial the pick is what the payment buys, and the plan card says so", () => {
        state.tenant = tenant("trial", new Date(Date.now() + 3 * 86_400_000).toISOString());
        state.sub = { ...state.sub, plan: "growth", status: "trialing", pending_plan: "starter" };
        state.lock = { ...LOCK, plan: "starter", price_iqd: 9000 };
        show();
        expect(screen.getByTestId("plan-pending").textContent).toContain("بعد التجربة: البداية");
        expect(screen.getByTestId("plan-option-starter").textContent).toContain("اخترتها");
        expect(screen.getByText("اختار الفريق")).toBeTruthy();
        expect(screen.getByTestId("billing-plan-card").textContent).toMatch(/ينخصم \u20679,000 د.ع\u2069/);
    });

    it("a smaller plan waiting for the renewal shows its date, and the admin can stay", () => {
        state.sub = { ...state.sub, plan: "growth", pending_plan: "starter", plan_change_at: state.sub.current_period_end };
        show();
        expect(screen.getByTestId("plan-pending").textContent).toContain("تصير باقتك البداية");
        expect(screen.getByTestId("plan-option-starter").textContent).toContain("تبدي");
        expect(screen.getByText("ابقى على الفريق")).toBeTruthy();
    });

    it("staff who are not the admin see the plans and cannot change them", () => {
        state.lock = { ...LOCK, can_pay: false };
        show();
        expect(screen.queryByText("اختار الفريق")).toBeNull();
        expect(screen.getByText("صاحب المتجر يكدر يغيّر الباقة.")).toBeTruthy();
    });

    it("Start sells no add-ons", () => {
        show();
        expect(screen.queryByTestId("addons-card")).toBeNull();
    });

    it("on Team, a 4th person means Business: no extra member is sold", () => {
        state.sub = { ...state.sub, plan: "growth" };
        show();
        expect(screen.getByTestId("addons-card").textContent).toContain("فروع الكاشير");
        expect(screen.queryByTestId("addon-extra_member")).toBeNull();
    });

    it("each plan says its people and what it opens over the one below", () => {
        show();
        const start = screen.getByTestId("plan-option-starter").textContent ?? "";
        expect(start).toContain("شخص واحد");
        expect(start).toContain("50 منتج");
        const team = screen.getByTestId("plan-option-growth").textContent ?? "";
        expect(team).toContain("3 أشخاص");
        expect(team).toContain("كل شي بباقة البداية، وفوقها:");
        expect(team).toContain("واتساب التلقائي");
        expect(team).toContain("تقرير الدرع");
        expect(team).not.toContain("عضو إضافي");
        const business = screen.getByTestId("plan-option-professional").textContent ?? "";
        expect(business).toContain("8 أشخاص");
        expect(business).toContain("Claude يدير متجرك");
        expect(business).toContain("عضو إضافي");
    });

    it("on a paid Start plan, the plans page shows what Team would have done with the shop's own 30 days", () => {
        state.gateNumbers = { "whatsapp.auto": 41, "shield.report": 3 };
        show();
        const strip = screen.getByTestId("plan-own-numbers").textContent ?? "";
        expect(strip).toContain("بآخر 30 يوم وصلك 41 طلب");
        expect(strip).toContain("الدرع علّم 3 طلبات خطرة");
    });

    it("shows no own-numbers strip in the trial, or with nothing to say", () => {
        show();
        expect(screen.queryByTestId("plan-own-numbers")).toBeNull();
        cleanup();
        state.tenant = tenant("trial", new Date(Date.now() + 3 * 86_400_000).toISOString());
        state.gateNumbers = { "whatsapp.auto": 41 };
        show();
        expect(screen.queryByTestId("plan-own-numbers")).toBeNull();
    });

    it("an upgrade moment's ?choose= opens that plan's dialog at once", () => {
        state.search = "section=billing&choose=growth";
        state.planQuote = UPGRADE;
        show();
        expect(screen.getByTestId("plan-change-dialog")).toBeTruthy();
        expect(quotedPlans).toContain("growth");
    });

    it("ignores ?choose= with a plan that does not exist, and for someone who can't change the plan", () => {
        state.search = "section=billing&choose=gold";
        show();
        expect(screen.queryByTestId("plan-change-dialog")).toBeNull();
        cleanup();
        state.search = "section=billing&choose=growth";
        state.lock = { ...LOCK, can_pay: false };
        show();
        expect(screen.queryByTestId("plan-change-dialog")).toBeNull();
    });

    it("on Business, an extra member is reviewed with its cost before it is bought", () => {
        state.sub = { ...state.sub, plan: "professional" };
        state.addons = { extra_member: 1, pos_branch: 0 };
        state.addonQuote = {
            success: true,
            kind: "extra_member",
            plan: "professional",
            quantity_from: 1,
            quantity_to: 2,
            unit_price_iqd: 5000,
            monthly_iqd: 99_000,
            charge_now_iqd: 2500,
            balance_iqd: 20_000,
            balance_ok: true,
        };
        show();
        expect(screen.getByTestId("addons-card").textContent).toContain("فروع الكاشير");
        expect(screen.getByTestId("addon-extra_member-qty").textContent).toBe("1");
        fireEvent.click(within(screen.getByTestId("addon-extra_member")).getByLabelText("أكثر"));
        fireEvent.click(screen.getByText("راجع وأكّد"));
        const dialog = screen.getByTestId("addon-change-dialog").textContent ?? "";
        expect(dialog).toContain("أعضاء إضافيين بالفريق: من 1 إلى 2");
        expect(dialog).toMatch(/ينخصم \u20672,500 د.ع\u2069 من محفظتك/);
        fireEvent.click(screen.getByTestId("addon-change-confirm"));
        expect(applyAddon).toHaveBeenCalledWith({ kind: "extra_member", quantity: 2 }, expect.anything());
    });

    it("a gift from Fermi reads in Arabic with its days, worth and end, never as a charge or the staff wording", () => {
        state.transactions = [
            tx({
                id: "g1",
                type: "gift",
                amount_iqd: 0,
                balance_after_iqd: 1000,
                description: "Gift: 7 free trial days",
                reference_id: "gift:0b6f0c3e-0000-4000-8000-000000000001",
                // 21:00 UTC is midnight in Baghdad: the trial ends on 10 Dec there.
                gift_kind: "trial_days",
                gift_days: 7,
                gift_worth_iqd: 2100,
                gift_until: "2026-12-09T21:00:00Z",
            }),
            tx({ id: "g2", type: "gift", amount_iqd: 0, gift_kind: "month_days", gift_days: 2, gift_worth_iqd: 600, gift_until: "2026-12-20T10:00:00Z" }),
            tx({ id: "g3", type: "gift", amount_iqd: 0, gift_kind: "free_unlock", gift_days: 14, gift_worth_iqd: 0, gift_until: "2026-12-20T10:00:00Z" }),
        ];
        show();
        openMonth();
        const gifts = screen.getAllByTestId("wallet-gift");
        expect(gifts.map((row) => row.querySelector("bdi")?.textContent)).toEqual([
            "هدية من فيرمي: 7 أيام مجاناً بقيمة ⁧2,100 د.ع⁩، لغاية 10 كانون الأول",
            "هدية من فيرمي: يومين مجاناً بقيمة ⁧600 د.ع⁩، لغاية 20 كانون الأول",
            "هدية من فيرمي: 14 يوم مجاناً، لغاية 20 كانون الأول",
        ]);
        const text = gifts.map((row) => row.textContent).join(" ");
        expect(text).not.toContain("Gift");
        expect(text).not.toContain("\u20670 د.ع");
        expect(text).not.toContain("الرصيد");
        expect(gifts[0].querySelector(".text-red-500")).toBeNull();
    });

    it("a wallet below zero says plainly what the shop owes, in red, even with no recent spend", () => {
        state.balance = -3450;
        state.lock = { ...LOCK, balance_iqd: -3450, daily_spend_iqd: null };
        show();
        const balance = screen.getByTestId("wallet-balance");
        expect(balance.className).toMatch(/text-red-600/);
        expect(balance.className).not.toMatch(/green/);
        const debt = screen.getByTestId("wallet-debt").textContent ?? "";
        expect(debt).toContain("عليك ⁧3,450 د.ع⁩");
        expect(debt).toContain("من أجور الطلبات الواصلة ورسائل واتساب. تنخصم تلقائياً من أول شحن.");
        cleanup();
        state.balance = 0;
        state.lock = { ...LOCK, balance_iqd: 0 };
        show();
        expect(screen.queryByTestId("wallet-debt")).toBeNull();
    });

    it("a top-up our staff took back is named plainly, never with the staff's reason", () => {
        state.transactions = [tx({ type: "adjustment", amount_iqd: -50_000, description: "Taken back: wrong shop", reference_id: "take_back:t1" })];
        show();
        openMonth();
        expect(screen.getByText("شحن رجعناه")).toBeTruthy();
        expect(screen.queryByText(/wrong shop/)).toBeNull();
    });

    it("wallet history names plan upgrades, add-ons and fees given back", () => {
        state.transactions = [
            tx({ type: "refund", amount_iqd: 55, description: "Delivered order 4370 undone" }),
            tx({ amount_iqd: -8000, description: "Plan upgrade to growth plan (rest of this month)" }),
            tx({ amount_iqd: -2500, description: "Add-on extra_member x2 (rest of this month)" }),
        ];
        show();
        openMonth();
        expect(screen.getByText("رجّعنا رسم الطلب #4370")).toBeTruthy();
        expect(screen.getByText("ترقية إلى الفريق (باقي الشهر)")).toBeTruthy();
        expect(screen.getByText("أعضاء إضافيين بالفريق +2 (باقي الشهر)")).toBeTruthy();
    });
});

describe("BillingSettings WhatsApp messages (Fermi B2)", () => {
    it("a trial shows how many of its free messages are used", () => {
        state.tenant = tenant("trial", new Date(Date.now() + 3 * 86_400_000).toISOString());
        state.balance = 0;
        state.whatsapp = { trial: true, trial_sent: 143, trial_cap: 200, paused: false, month_start: "2026-10-31T21:00:00Z",
            month: [{ template_name: "cod_order_confirm_v3", category: "utility", count: 120, charged_iqd: 0 }] };
        show();
        const card = screen.getByTestId("whatsapp-usage-card").textContent ?? "";
        expect(screen.getByTestId("whatsapp-trial-counter").textContent).toBe("رسائل التجربة: 143 من 200");
        expect(card).toContain("مجانية خلال التجربة");
        expect(screen.getByTestId("whatsapp-month-total").textContent).toBe("هالشهر: 120 رسالة");
        expect(card).not.toContain("خلصت رسائل التجربة");
    });

    it("at the cap the trial says messages stopped and that paying turns them back on", () => {
        state.tenant = tenant("trial", new Date(Date.now() + 3 * 86_400_000).toISOString());
        state.whatsapp = { trial: true, trial_sent: 200, trial_cap: 200, paused: false, month_start: "2026-10-31T21:00:00Z", month: [] };
        show();
        const card = screen.getByTestId("whatsapp-usage-card").textContent ?? "";
        expect(card).toContain("خلصت رسائل التجربة المجانية، فوقفت الرسائل التلقائية");
        expect(card).toContain("اختار باقة واشحن المحفظة");
    });

    it("a paying shop sees this month's messages and what they cost, by kind", () => {
        state.whatsapp = { trial: false, trial_sent: 0, trial_cap: 200, paused: false, month_start: "2026-10-31T21:00:00Z", month: [
            { template_name: "cod_order_confirm_v3", category: "utility", count: 300, charged_iqd: 9000 },
            { template_name: "order_reminder_v3", category: "utility", count: 12, charged_iqd: 360 },
        ] };
        show();
        expect(screen.getByTestId("whatsapp-month-total").textContent).toMatch(/^هالشهر: 312 رسالة = \u20679,360 د.ع\u2069$/);
        const card = screen.getByTestId("whatsapp-usage-card").textContent ?? "";
        expect(card).toContain("تأكيد الطلب");
        expect(card).toContain("تذكير");
        expect(card).toContain("كل رسالة تنخصم من محفظتك لما توصل للزبون");
        expect(screen.queryByTestId("whatsapp-trial-counter")).toBeNull();
        expect(card).not.toContain("رصيدك ما يكفي لرسالة");
    });

    it("a paying shop whose wallet cannot pay a message is told messages are paused", () => {
        state.balance = 0;
        show();
        expect(screen.getByTestId("whatsapp-usage-card").textContent).toContain("رصيدك ما يكفي لرسالة، فوقفت الرسائل التلقائية");
    });

    it("a shop paused to protect the shared number is told why and to confirm by hand", () => {
        state.whatsapp = { trial: false, trial_sent: 0, trial_cap: 200, paused: true, month_start: "2026-10-31T21:00:00Z", month: [] };
        show();
        const card = screen.getByTestId("whatsapp-usage-card").textContent ?? "";
        expect(card).toContain("الرسائل التلقائية موقوفة لمتجرك");
        expect(card).toContain("أكّدها من واتسابك");
        expect(card).not.toContain("رصيدك ما يكفي لرسالة");
    });
});

describe("receiptProblem", () => {
    it("allows at most 3 receipts waiting for review", () => {
        const waiting = { outcome: null };
        const done = { outcome: "approved" as const };
        expect(hasRoomForTopup([waiting, waiting, done, done])).toBe(true);
        expect(hasRoomForTopup([waiting, waiting, waiting, done])).toBe(false);
    });

    it("takes photos and PDFs up to 5 MB only", () => {
        expect(receiptProblem({ type: "image/jpeg", size: 1000 })).toBeNull();
        expect(receiptProblem({ type: "application/pdf", size: 5 * 1024 * 1024 })).toBeNull();
        expect(receiptProblem({ type: "image/png", size: 5 * 1024 * 1024 + 1 })).toBe("size");
        expect(receiptProblem({ type: "image/gif", size: 10 })).toBe("type");
    });
});
