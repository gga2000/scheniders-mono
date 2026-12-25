import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

/*
 * Handoff A1: a billing-locked shop keeps its orders, shipping, labels,
 * export, returns and the billing page; every other page shows the lock
 * screen. An unlocked shop, and the house tier, never see it. The shop pays
 * on that screen (Ali's vote, 24 Dec) and follows its receipt there.
 */

const state = vi.hoisted(() => ({
    pathname: "/products",
    section: null as string | null,
    tenant: { id: "shop-1", status: "trial", plan: "starter" } as null | { id: string; status: string; plan: string },
    lock: undefined as undefined | Record<string, unknown>,
    playApp: false,
    requests: [] as Record<string, unknown>[],
}));
const toast = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
    usePathname: () => state.pathname,
    useSearchParams: () => new URLSearchParams(state.section ? { section: state.section } : {}),
    useRouter: () => ({ push: vi.fn() }),
}));
const words = vi.hoisted(() => ({ t: (k: string) => k, language: "ar" }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => words, useTextDir: () => "rtl" }));
vi.mock("@/hooks/use-tenant", () => ({ useTenant: () => ({ data: state.tenant }) }));
vi.mock("@/hooks/use-billing-lock", () => ({
    useBillingLock: (enabled: boolean) => ({ data: enabled ? state.lock : undefined }),
    usePayBillingLock: () => ({ isPending: false, mutate: vi.fn() }),
}));
vi.mock("@/hooks/use-toast", () => ({ toast }));
vi.mock("@/hooks/use-wallet-topup", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/hooks/use-wallet-topup")>()),
    useTopupAccepted: () => undefined,
    useWalletTopup: () => ({
        paymentDetails: { zain_cash: "07701234567", working_hours: null, support_whatsapp: null },
        paymentDetailsLoading: false,
        requests: state.requests,
        requestsLoading: false,
        submit: { isPending: false, mutate: vi.fn() },
    }),
}));
vi.mock("@/hooks/use-qi-topup", () => ({ useQiTopup: () => ({ enabled: false }) }));
vi.mock("@/hooks/use-play-app", () => ({ usePlayApp: () => state.playApp }));
vi.mock("@/components/providers/language-provider", () => ({ useLanguage: () => ({ t: (k: string) => k }) }));
// The report beside the lock card decides for itself whether it shows (trial-report-slot.test.tsx).
vi.mock("./trial-report-slot", () => ({
    TrialReportSlot: ({ place, lockReason }: { place: string; lockReason: string | null }) => (
        <p data-testid="trial-report-slot">{`${place}:${lockReason}`}</p>
    ),
}));

const { BillingLockGate } = await import("./billing-lock-gate");
const { useSupportStore } = await import("@/store/use-support-store");

const LOCKED = {
    locked: true, reason: "trial_ended", since: "2026-11-15T18:36:20Z", orders_left: 50, allowance: 50,
    plan: "starter", price_iqd: 9000, balance_iqd: 0, daily_spend_iqd: null, can_pay: true,
};

const show = () => render(<BillingLockGate><p>page</p></BillingLockGate>);
/** The lock screen's code downloads when a locked shop needs it. */
const showLocked = async () => {
    const view = show();
    await screen.findByTestId("billing-lock-screen");
    return view;
};

beforeEach(() => {
    state.pathname = "/products";
    state.section = null;
    state.tenant = { id: "shop-1", status: "trial", plan: "starter" };
    state.lock = LOCKED;
    state.playApp = false;
    state.requests = [];
    toast.mockClear();
});
afterEach(cleanup);

describe("BillingLockGate", () => {
    it("shows the lock screen on a page a locked shop cannot use", async () => {
        await showLocked();
        expect(screen.getByTestId("billing-lock-screen")).toBeTruthy();
        expect(screen.queryByText("page")).toBeNull();
    });

    it("keeps the orders page open", () => {
        state.pathname = "/orders";
        show();
        expect(screen.getByText("page")).toBeTruthy();
    });

    it("keeps only the billing section of settings open", async () => {
        state.pathname = "/settings";
        state.section = "billing";
        show();
        expect(screen.getByText("page")).toBeTruthy();
        cleanup();
        state.section = "team";
        await showLocked();
        expect(screen.getByTestId("billing-lock-screen")).toBeTruthy();
    });

    it("never locks an unlocked shop or the house tier", () => {
        state.lock = { ...LOCKED, locked: false, reason: null };
        show();
        expect(screen.getByText("page")).toBeTruthy();
        cleanup();
        state.lock = LOCKED;
        state.tenant = { id: "shop-1", status: "trial", plan: "internal" };
        show();
        expect(screen.getByText("page")).toBeTruthy();
    });

    it("opens the support chat with the lock attached", async () => {
        await showLocked();
        fireEvent.click(screen.getByText("support.contactButton"));
        const support = useSupportStore.getState();
        expect(support.isOpen).toBe(true);
        expect(support.errorPrefill?.errorCode).toBe("billing.lock.titleTrial");
    });

    it("a trial withheld for an earlier store asks kindly and offers the old data back (Fermi B5)", async () => {
        state.lock = { ...LOCKED, previous_store: true };
        await showLocked();
        expect(screen.getByText("billing.lock.titlePreviousStore")).toBeTruthy();
        expect(screen.getByTestId("billing-lock-previous-store").textContent).toBe("billing.lock.previousStoreHelp");
        expect(screen.queryByText("billing.lock.titleTrial")).toBeNull();
        fireEvent.click(screen.getByText("support.contactButton"));
        expect(useSupportStore.getState().errorPrefill?.errorCode).toBe("billing.lock.titlePreviousStore");
    });

    it("an ordinary ended trial says nothing about other stores", async () => {
        await showLocked();
        expect(screen.getByText("billing.lock.titleTrial")).toBeTruthy();
        expect(screen.queryByTestId("billing-lock-previous-store")).toBeNull();
    });

    // Fermi B12 item 2: the lock screen carries the trial report.
    it("puts the trial report beside the lock card, with the lock's reason", async () => {
        await showLocked();
        expect(screen.getByTestId("trial-report-slot").textContent).toBe("lock:trial_ended");
        cleanup();
        state.lock = { ...LOCKED, reason: "unpaid" };
        await showLocked();
        expect(screen.getByTestId("trial-report-slot").textContent).toBe("lock:unpaid");
    });

    // Google Play's copy of the app (1.6): the lock and the plan, with no way to pay and no word on where.
    it("in the Google Play app shows the lock with nothing that pays or changes plan", async () => {
        await showLocked();
        expect(screen.getByText("billing.lock.changePlan")).toBeTruthy();
        expect(screen.getByTestId("topup-form")).toBeTruthy();
        cleanup();
        state.playApp = true;
        state.lock = { ...LOCKED, previous_store: true };
        await showLocked();
        expect(screen.getByTestId("billing-lock-screen")).toBeTruthy();
        expect(screen.queryByText("billing.lock.changePlan")).toBeNull();
        expect(screen.queryByTestId("topup-form")).toBeNull();
        expect(screen.queryByText("billing.lock.payFromWallet")).toBeNull();
        expect(screen.queryByText("billing.lock.askOwner")).toBeNull();
        expect(screen.getByText("androidApp.play.trialOrdersLeft")).toBeTruthy();
        expect(screen.getByTestId("billing-lock-previous-store").textContent).toBe("androidApp.play.previousStoreHelp");
        expect(screen.getByText("billing.lock.goToOrders")).toBeTruthy();
        expect(screen.getByText("support.contactButton")).toBeTruthy();
    });

    it("has the pay form on it, with exactly what the plan still needs", async () => {
        state.lock = { ...LOCKED, price_iqd: 25_000, balance_iqd: 4_000 };
        await showLocked();
        expect(screen.getByTestId("topup-number").textContent).toBe("07701234567");
        expect(screen.getByTestId("topup-amount").textContent).toContain("21,000");
        // The form is the screen's own: nothing to cancel.
        expect(screen.queryByText("billing.topup.cancel")).toBeNull();
    });

    it("pays from the wallet when it covers the month, and staff who cannot pay hear who can", async () => {
        state.lock = { ...LOCKED, balance_iqd: 9_000 };
        await showLocked();
        expect(screen.getByText("billing.lock.payFromWallet")).toBeTruthy();
        expect(screen.queryByTestId("topup-form")).toBeNull();
        cleanup();
        state.lock = { ...LOCKED, balance_iqd: null, can_pay: false };
        await showLocked();
        expect(screen.getByText("billing.lock.askOwner")).toBeTruthy();
        expect(screen.queryByTestId("topup-form")).toBeNull();
    });

    it("follows a receipt that was sent, and a refused one opens the form again", async () => {
        const receipt = { id: "r1", amount_iqd: 9_000, method: "zain_cash", outcome: null, reject_reason: null };
        state.requests = [receipt];
        await showLocked();
        expect(screen.getByTestId("payment-track").textContent).toContain("track.open");
        expect(screen.queryByTestId("topup-form")).toBeNull();
        cleanup();
        state.requests = [{ ...receipt, outcome: "rejected", reject_reason: "x" }];
        await showLocked();
        expect(screen.getByTestId("payment-track").textContent).toContain("track.refused");
        fireEvent.click(screen.getByText("billing.requests.sendAgain"));
        expect(screen.getByTestId("topup-form")).toBeTruthy();
    });

    it("says once that the shop is open when the lock lifts, and never to a shop that was not locked", async () => {
        const view = await showLocked();
        expect(toast).not.toHaveBeenCalled();
        state.lock = { ...LOCKED, locked: false, reason: null };
        view.rerender(<BillingLockGate><p>page</p></BillingLockGate>);
        expect(screen.getByText("page")).toBeTruthy();
        expect(toast).toHaveBeenCalledTimes(1);
        expect(toast).toHaveBeenCalledWith({ title: "track.open", variant: "success" });
        // Another shop, never locked: nothing to say.
        state.tenant = { id: "shop-2", status: "active", plan: "starter" };
        view.rerender(<BillingLockGate><p>page</p></BillingLockGate>);
        expect(toast).toHaveBeenCalledTimes(1);
    });

    it("renders the page while the lock is still loading", () => {
        state.lock = undefined;
        show();
        expect(screen.getByText("page")).toBeTruthy();
    });
});
