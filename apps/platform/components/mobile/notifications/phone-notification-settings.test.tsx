import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { resolveSwitches } from "@/lib/notification-switches";

const H = vi.hoisted(() => ({
    quietHours: { enabled: false, start: 1320, end: 420 },
    setSwitch: vi.fn(),
    setQuietHours: vi.fn(),
    push: "ready",
    appDevice: null as string | null,
    ring: { on: true as boolean | null, busy: false, testing: false, flip: vi.fn(), testRing: vi.fn() },
    phone: true,
}));
const language = { t: (key: string) => key, language: "ar" };
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => language, useTextDir: () => "rtl" }));
vi.mock("@/components/providers/language-provider", () => ({ useLanguage: () => language }));
vi.mock("@/hooks/use-notification-settings", () => ({ useNotificationSettings: () => ({ prefs: resolveSwitches([]), quietHours: H.quietHours, ready: true, busy: false, setSwitch: H.setSwitch, setQuietHours: H.setQuietHours }) }));
vi.mock("@/hooks/use-notification-push", () => ({ useNotificationPush: () => ({ availability: H.push }) }));
vi.mock("@/hooks/use-app-ringing", () => ({ useAppRinging: () => H.ring }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => H.phone }));
vi.mock("@/lib/android-app-client", () => ({ linkedAppDeviceId: () => H.appDevice }));
vi.mock("@/components/android/android-app-settings", () => ({ AndroidAppSettings: () => <p>scan the code</p> }));
vi.mock("@/components/layout/quiet-link", () => ({ QuietLink: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a> }));
vi.mock("@/app/fonts/baloo", () => ({ balooArabic: { variable: "" } }));

import { NotificationSettingsDialog } from "@/components/layout/notification-settings-dialog";

vi.stubGlobal("scrollTo", () => {});
const show = () => render(<NotificationSettingsDialog open onOpenChange={() => {}} />);
const flip = (name: string) => fireEvent.click(screen.getByRole("switch", { name }));

beforeEach(() => {
    H.quietHours = { enabled: false, start: 1320, end: 420 };
    H.push = "ready";
    H.appDevice = null;
    H.phone = true;
    for (const spy of [H.setSwitch, H.setQuietHours, H.ring.flip, H.ring.testRing]) spy.mockReset();
});
afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe("the bell's settings on a phone", () => {
    it("are a sheet of their own; the computer keeps its window", () => {
        show();
        expect(screen.getByTestId("phone-notification-settings")).toBeDefined();
        cleanup();
        H.phone = false;
        show();
        expect(screen.queryByTestId("phone-notification-settings")).toBeNull();
        expect(screen.getByText("scan the code")).toBeDefined();
    });

    it("flip one kind for the phone or for the computer", () => {
        show();
        flip("notifications.kind.new_orders · notifications.device.phone");
        flip("notifications.kind.money · notifications.device.computer");
        expect(H.setSwitch.mock.calls).toEqual([["new_orders", "phone", false], ["money", "computer", true]]);
    });

    it("ask for the hours only while quiet hours are on", () => {
        show();
        expect(screen.queryByLabelText("notifications.from")).toBeNull();
        flip("notifications.quietHours");
        expect(H.setQuietHours).toHaveBeenCalledWith({ enabled: true });
        cleanup();
        H.quietHours.enabled = true;
        show();
        expect((screen.getByLabelText("notifications.to") as HTMLInputElement).value).toBe("07:00");
        fireEvent.change(screen.getByLabelText("notifications.from"), { target: { value: "21:30" } });
        expect(H.setQuietHours).toHaveBeenLastCalledWith({ start: 1290 });
    });

    it("offer the Android app on an Android phone only", () => {
        const agent = vi.spyOn(window.navigator, "userAgent", "get");
        agent.mockReturnValue("Mozilla/5.0 (Linux; Android 15; Pixel 9)");
        show();
        expect(screen.getByRole("link", { name: "androidApp.card.openLink" }).getAttribute("href")).toBe("/android");
        cleanup();
        agent.mockReturnValue("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)");
        show();
        expect(screen.queryByText("androidApp.card.title")).toBeNull();
    });

    it("inside the Fermi app, hold this phone's own ring and a way to try it", () => {
        H.appDevice = "device";
        show();
        flip("androidApp.ring.title");
        expect(H.ring.flip).toHaveBeenCalledWith(false);
        fireEvent.click(screen.getByRole("button", { name: "androidApp.ring.test" }));
        expect(H.ring.testRing).toHaveBeenCalledOnce();
    });

    it("say so when the browser blocks them", () => {
        H.push = "blocked";
        show();
        expect(screen.getByText("notifications.pushBlocked")).toBeDefined();
    });
});
