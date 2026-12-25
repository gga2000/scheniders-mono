// @vitest-environment jsdom

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MotionGlobalConfig } from "framer-motion";
import { LanguageProvider, loadEnglish } from "@/components/providers/language-provider";
import { DAILY_STEPS, type DailyStep, type DailyView } from "@/lib/merchant-guide/daily";

const { push } = vi.hoisted(() => ({ push: { enabled: false, availability: "ready", toggle: vi.fn(), busy: false, ready: true, onOldAddress: false } }));
vi.mock("@/components/first-run/scenes/example-orders", () => ({ ExampleOrders: () => <div data-testid="example-orders" /> }));
vi.mock("@/hooks/use-storefront-url", () => ({ useStorefrontUrl: () => "https://noor.usefermi.com" }));
vi.mock("@/hooks/use-notification-push", () => ({ useNotificationPush: () => push }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

import { DailyCard } from "./daily-card";

const calls = { onGo: vi.fn(), onLater: vi.fn(), onShared: vi.fn(), onRung: vi.fn(), onMore: vi.fn(), onClose: vi.fn() };

function show(kind: "ask" | "finished", step: DailyStep, doneCount: number, streak: number, orders = 0) {
    const steps = DAILY_STEPS.map((id, i) => ({ id, done: i < doneCount }));
    const view: DailyView = { steps, doneCount, next: steps.find((s) => !s.done)?.id ?? null, doneToday: kind === "finished", streak };
    const card = () => (
        <LanguageProvider>
            <DailyCard card={{ kind, step }} view={view} photos={["/a.webp"]} slug="noor" tenantId="t1" orders={orders} starting={false} {...calls} />
        </LanguageProvider>
    );
    const shown = render(card());
    return { again: () => shown.rerender(card()) };
}

beforeAll(async () => {
    await loadEnglish();
    localStorage.setItem("schneiders_language", "en");
    MotionGlobalConfig.skipAnimations = true;
    vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(() => Promise.resolve());
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => undefined);
});
beforeEach(() => {
    Object.values(calls).forEach((fn) => fn.mockClear());
    Object.assign(push, { enabled: false, availability: "ready", busy: false });
    push.toggle.mockClear();
});
afterEach(cleanup);

describe("the day's card", () => {
    it("asks for one step, with one way in and one way out", async () => {
        show("ask", "products", 2, 2);
        fireEvent.click(await screen.findByRole("button", { name: "Let's go" }));
        expect(calls.onGo).toHaveBeenCalledWith("products");
        fireEvent.keyDown(window, { key: "Escape" });
        expect(calls.onLater).toHaveBeenCalledWith("products");
        expect(screen.getByTestId("daily-products").querySelectorAll("img")).toHaveLength(1);
    });

    it("counts sharing once the link is copied", async () => {
        const writeText = vi.fn(() => Promise.resolve());
        Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
        show("ask", "share", 5, 5);
        fireEvent.click(await screen.findByRole("button", { name: "Copy the shop link" }));
        expect(writeText).toHaveBeenCalledWith("https://noor.usefermi.com");
        await waitFor(() => expect(calls.onShared).toHaveBeenCalled(), { timeout: 2500 });
    });

    it("turns the ring on, then has the shop read again", async () => {
        const { again } = show("ask", "ring", 1, 1);
        fireEvent.click(await screen.findByRole("button", { name: "Turn the ring on" }));
        expect(push.toggle).toHaveBeenCalledOnce();
        expect(calls.onRung).not.toHaveBeenCalled();
        push.enabled = true;
        again();
        await waitFor(() => expect(calls.onRung).toHaveBeenCalled());
    });

    it("never switches a browser off that already rings", async () => {
        push.enabled = true;
        show("ask", "ring", 1, 1);
        fireEvent.click(await screen.findByRole("button", { name: "Get Fermi on your phone" }));
        expect(push.toggle).not.toHaveBeenCalled();
    });

    it("leads to the phone app where this browser can't show pop-ups", async () => {
        push.availability = "blocked";
        show("ask", "ring", 1, 1);
        expect(await screen.findByRole("button", { name: "Get Fermi on your phone" })).toBeTruthy();
    });
});

describe("a finished step", () => {
    it("shows the days in a row and what tomorrow holds", async () => {
        show("finished", "delivery", 5, 3);
        expect((await screen.findByTestId("daily-streak")).textContent).toBe("3");
        expect(screen.getByTestId("daily-tomorrow").textContent).toBe("Tomorrow: Share your shop link");
        fireEvent.click(screen.getByRole("button", { name: "Keep going now" }));
        expect(calls.onMore).toHaveBeenCalled();
    });

    it("ends the week with the time given back, only when there were real orders", async () => {
        show("finished", "look", 7, 7, 18);
        expect((await screen.findByTestId("daily-given-back")).textContent).toContain("3 hours and 54 minutes");
        expect(screen.queryByTestId("daily-tomorrow")).toBeNull();
        cleanup();
        show("finished", "look", 7, 7, 0);
        await screen.findByRole("button", { name: "Done" });
        expect(screen.queryByTestId("daily-given-back")).toBeNull();
    });
});
