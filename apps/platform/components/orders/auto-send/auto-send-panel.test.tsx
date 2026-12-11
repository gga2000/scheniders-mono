// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { DEFAULT_AUTO_SEND_SETTINGS, type AutoSendSettings } from "@/lib/auto-send-settings";
import type { AutoSendProblem } from "@/lib/auto-send-health";
import { AutoSendPanel } from "./auto-send-panel";

const state = vi.hoisted(() => ({
    role: "admin" as string,
    settings: null as AutoSendSettings | null,
    patch: vi.fn(),
    problem: null as AutoSendProblem | null,
    playApp: false,
    primeConnected: false,
    failedNoticeOn: true,
    planAllowed: true,
    upgradeShown: null as string | null,
}));

vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (key: string, params?: Record<string, unknown>) => (params ? `${key} ${JSON.stringify(params)}` : key), language: "en" }),
    useTextDir: () => "ltr",
}));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ role: state.role }) }));
vi.mock("@/hooks/use-auto-send", () => ({
    useAutoSendSettings: () => ({ settings: state.settings ?? undefined, isLoading: false, isError: false, refetch: vi.fn(), patch: state.patch }),
}));
vi.mock("@/hooks/use-auto-send-status", () => ({
    useAutoSendStatus: () => ({ data: { problem: state.problem, lastSentAt: null, failedInRow: 0, handSendOn: true } }),
    useAutoSendStats: () => ({
        data: {
            confirmation: { sent: 161, confirmed: 128 },
            reminder: { sent: 40, confirmed: 9 },
            discount: { sent: 25, confirmed: 5 },
            delivery_failed: { sent: 22, confirmed: 0 },
        },
    }),
}));
vi.mock("@/hooks/use-play-app", () => ({ usePlayApp: () => state.playApp }));
vi.mock("@/hooks/use-plan-feature", () => ({
    usePlanFeature: () => ({ allowed: state.planAllowed, needs: "growth", plan: state.planAllowed ? "growth" : "starter" }),
}));
vi.mock("@/store/use-upgrade-store", () => ({
    useUpgradeStore: (pick: (s: { show: (feature: string) => void }) => unknown) =>
        pick({ show: (feature: string) => (state.upgradeShown = feature) }),
}));
vi.mock("@/hooks/use-prime-link", () => ({ usePrimeConnection: () => ({ connected: state.primeConnected }) }));
vi.mock("@/hooks/use-prime-failed-notice", () => ({
    usePrimeFailedNotice: () => ({ enabled: state.failedNoticeOn, loaded: true, saving: false, setEnabled: vi.fn(() => Promise.resolve(true)) }),
}));

beforeEach(() => {
    state.role = "admin";
    state.settings = { ...DEFAULT_AUTO_SEND_SETTINGS, enabled: true };
    state.patch = vi.fn();
    state.problem = null;
    state.playApp = false;
    state.primeConnected = false;
    state.planAllowed = true;
    state.upgradeShown = null;
});
afterEach(cleanup);

const show = () => render(<AutoSendPanel open onNavigate={() => {}} />);
const switchOf = (name: string) => screen.getByRole("switch", { name });

describe("AutoSendPanel", () => {
    it("saves one message's switch on its own", () => {
        show();
        fireEvent.click(switchOf("orders.bot.discount.name"));
        expect(state.patch).toHaveBeenCalledWith({ discount_enabled: false });
        fireEvent.click(switchOf("orders.bot.main"));
        expect(state.patch).toHaveBeenCalledWith({ enabled: false });
    });

    it("shows each message's last 30 days", () => {
        show();
        expect(screen.getByTestId("auto-send-row-reminder").textContent).toContain('orders.bot.stats.confirmed {"sent":"40","confirmed":"9"}');
    });

    it("lets staff see but not change anything", () => {
        state.role = "member";
        show();
        expect(screen.getByText("orders.bot.ownerOnly")).toBeTruthy();
        for (const s of screen.getAllByRole("switch")) expect((s as HTMLButtonElement).disabled).toBe(true);
    });

    it("greys the messages while the main switch is off, but keeps the main switch usable", () => {
        state.settings = { ...DEFAULT_AUTO_SEND_SETTINGS, enabled: false };
        show();
        expect(screen.getByTestId("auto-send-state").textContent).toContain("orders.bot.state.off");
        expect((switchOf("orders.bot.main") as HTMLButtonElement).disabled).toBe(false);
        expect((switchOf("orders.bot.reminder.name") as HTMLButtonElement).disabled).toBe(true);
    });

    it("says why nothing is going out, with the fix button, except in the Play app", () => {
        state.problem = "wallet_empty";
        show();
        expect(screen.getByTestId("auto-send-state").textContent).toContain("orders.bot.state.stuck");
        expect(screen.getByRole("link", { name: "orders.bot.action.topUp" }).getAttribute("href")).toBe("/settings?section=billing&pay=1");
        cleanup();
        state.playApp = true;
        show();
        expect(screen.getByTestId("auto-send-problem")).toBeTruthy();
        expect(screen.queryByRole("link", { name: "orders.bot.action.topUp" })).toBeNull();
    });

    it("hides a problem while the main switch is off", () => {
        state.problem = "wallet_empty";
        state.settings = { ...DEFAULT_AUTO_SEND_SETTINGS, enabled: false };
        show();
        expect(screen.queryByTestId("auto-send-problem")).toBeNull();
    });

    it("shows the failed-delivery message only to shops linked to Prime", () => {
        show();
        expect(screen.queryByTestId("auto-send-row-delivery-failed")).toBeNull();
        cleanup();
        state.primeConnected = true;
        show();
        expect(screen.getByTestId("auto-send-row-delivery-failed")).toBeTruthy();
    });

    it("tells when the discount goes once the reminder is off", () => {
        state.settings = { ...DEFAULT_AUTO_SEND_SETTINGS, enabled: true, reminder_enabled: false };
        show();
        expect(screen.getByTestId("auto-send-row-discount").textContent).toContain('orders.bot.discount.noReminder {"count":10}');
    });

    it("warns that the reminder follows only confirmations sent by hand once the confirmation is off", () => {
        state.settings = { ...DEFAULT_AUTO_SEND_SETTINGS, enabled: true, confirmation_enabled: false };
        show();
        expect(screen.getByTestId("auto-send-row-reminder").textContent).toContain("orders.bot.reminder.afterManual");
    });

    it("on Start shows the bot locked, and the line opens the upgrade panel", () => {
        state.planAllowed = false;
        show();
        const locked = screen.getByTestId("auto-send-plan-locked");
        expect(locked.textContent).toContain("gate.whatsapp.auto.title");
        fireEvent.click(locked);
        expect(state.upgradeShown).toBe("whatsapp.auto");
    });

    it("shows no plan line on Team", () => {
        show();
        expect(screen.queryByTestId("auto-send-plan-locked")).toBeNull();
    });
});
