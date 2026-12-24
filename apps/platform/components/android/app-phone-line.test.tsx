import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { captureAppLaunchFragment } from "@/lib/android-app-client";
import { ANDROID_INSTALL_PATH, ANDROID_LATEST_VERSION, ANDROID_PLAY_URL } from "@/lib/android-app";

vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (k: string) => k }) }));

import { AppPhoneLine } from "./app-phone-line";

const launch = (version: number, extra = "") => {
    window.history.replaceState(null, "", `/orders#fermi-app=3f6c2a1e-8b7d-4c5e-9a10-2b3c4d5e6f70.${"b".repeat(64)}&fcm=tok&v=${version}&label=Pixel${extra}`);
    captureAppLaunchFragment();
};

afterEach(() => {
    cleanup();
    window.sessionStorage.clear();
    window.localStorage.clear();
    window.history.replaceState(null, "", "/orders");
});

describe("AppPhoneLine", () => {
    it("says nothing in a browser or in the newest app", () => {
        const { container } = render(<AppPhoneLine />);
        expect(container.innerHTML).toBe("");
        cleanup();
        launch(ANDROID_LATEST_VERSION.site);
        expect(render(<AppPhoneLine />).container.innerHTML).toBe("");
    });

    it("an older app from our site goes to the install page, and «not now» hides the line", () => {
        launch(ANDROID_LATEST_VERSION.site - 1);
        render(<AppPhoneLine />);
        expect(screen.getByRole("link").getAttribute("href")).toBe(ANDROID_INSTALL_PATH);
        fireEvent.click(screen.getByText("androidApp.line.later"));
        expect(screen.queryByTestId("app-phone-line")).toBeNull();
    });

    it("Google Play's copy is asked only for a version Play has, and goes to Play", () => {
        launch(ANDROID_LATEST_VERSION.play, "&store=play");
        expect(render(<AppPhoneLine />).container.innerHTML).toBe("");
        cleanup();
        launch(ANDROID_LATEST_VERSION.play - 1, "&store=play");
        render(<AppPhoneLine />);
        expect(screen.getByRole("link").getAttribute("href")).toBe(ANDROID_PLAY_URL);
    });

    it("blocked notifications come first", () => {
        launch(ANDROID_LATEST_VERSION.site - 1, "&notify=off");
        render(<AppPhoneLine />);
        expect(screen.getByText("androidApp.line.mutedTitle")).toBeTruthy();
        expect(screen.queryByRole("link")).toBeNull();
    });
});
