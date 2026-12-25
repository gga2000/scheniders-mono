// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const seen = vi.hoisted(() => ({
    path: "/orders",
    auth: { user: { id: "u1" }, tenantId: "t1", role: "admin", supportView: null as object | null },
    demo: false,
    guide: null as { foundation_done_at: string | null } | null,
    push: { availability: "ready", enabled: false, busy: false, toggle: vi.fn() },
    appPhone: null as string | null,
    ring: vi.fn(),
}));

vi.mock("next/navigation", () => ({ usePathname: () => seen.path }));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => seen.auth }));
vi.mock("@/hooks/use-tenant", () => ({ useTenant: () => ({ data: { id: "t1", is_demo: seen.demo } }) }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string) => key }), useTextDir: () => "rtl" }));
vi.mock("@/hooks/use-notification-push", () => ({ useNotificationPush: () => seen.push }));
vi.mock("@/components/merchant-guide/use-merchant-guide-data", () => ({ useGuideProgress: () => ({ isSuccess: true, data: seen.guide }) }));
vi.mock("@/components/layout/quiet-link", () => ({ QuietLink: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));
vi.mock("@/lib/android-app-client", () => ({ linkedAppDeviceId: () => seen.appPhone }));
vi.mock("@/lib/order-ring", () => ({ readRingState: seen.ring, ringStateKey: (...ids: unknown[]) => ["order-ring", ...ids] }));

import { OrderRingCard } from "./order-ring-card";

const show = () =>
    render(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            <OrderRingCard />
        </QueryClientProvider>,
    );
const card = () => screen.queryByTestId("order-ring-card");

beforeEach(() => {
    window.localStorage.clear();
    seen.path = "/orders";
    seen.auth = { user: { id: "u1" }, tenantId: "t1", role: "admin", supportView: null };
    seen.demo = false;
    seen.guide = null;
    seen.push = { availability: "ready", enabled: false, busy: false, toggle: vi.fn() };
    seen.appPhone = null;
    seen.ring.mockReset().mockResolvedValue("silent");
});
afterEach(cleanup);

describe("OrderRingCard", () => {
    it("tells the owner nothing would ring, and the button turns it on", async () => {
        show();
        fireEvent.click(await screen.findByText("notifications.ring.on"));
        expect(seen.push.toggle).toHaveBeenCalledOnce();
        expect(screen.getByText("notifications.ring.title")).toBeTruthy();
    });

    it("says so when an order already came and nothing rang", async () => {
        seen.ring.mockResolvedValue("unheard");
        show();
        expect(await screen.findByText("notifications.ring.unheardTitle")).toBeTruthy();
    });

    it("offers only the phone when the browser cannot ring", async () => {
        seen.push.availability = "blocked";
        show();
        expect(await screen.findByText("notifications.ring.blockedBody")).toBeTruthy();
        expect(screen.queryByText("notifications.ring.on")).toBeNull();
    });

    it("stays away after «not now», but an unheard order brings it back", async () => {
        const first = show();
        fireEvent.click(await screen.findByText("notifications.ring.later"));
        expect(card()).toBeNull();
        first.unmount();

        const second = show();
        await waitFor(() => expect(seen.ring).toHaveBeenCalledTimes(2));
        expect(card()).toBeNull();
        second.unmount();

        seen.ring.mockResolvedValue("unheard");
        show();
        expect(await screen.findByTestId("order-ring-card")).toBeTruthy();
    });

    it.each([
        ["on another page", () => (seen.path = "/products")],
        ["for staff who are not the admin", () => (seen.auth.role = "employee")],
        ["in support view", () => (seen.auth.supportView = {})],
        ["in the demo shop", () => (seen.demo = true)],
        ["before the shop is open", () => (seen.guide = { foundation_done_at: null })],
    ])("reads nothing and shows nothing %s", (_, set) => {
        set();
        show();
        expect(seen.ring).not.toHaveBeenCalled();
        expect(card()).toBeNull();
    });

    it.each([
        ["something rings", () => seen.ring.mockResolvedValue("fine")],
        ["this browser is on", () => (seen.push.enabled = true)],
        ["pop-ups are not set up on the server", () => (seen.push.availability = "unconfigured")],
        ["this is the Android app", () => (seen.appPhone = "d1")],
    ])("shows nothing when %s", async (_, set) => {
        set();
        show();
        await waitFor(() => expect(seen.ring).toHaveBeenCalled());
        expect(card()).toBeNull();
    });
});
