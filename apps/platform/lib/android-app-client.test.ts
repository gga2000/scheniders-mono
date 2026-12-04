import { afterEach, describe, expect, it, vi } from "vitest";
import { captureAppLaunchFragment, inPlayApp, readPendingAppLink, subscribePlayApp } from "./android-app-client";

// The fragment the Android app builds in Device.withLink (apps/android).
const ID = "3f6c2a1e-8b7d-4c5e-9a10-2b3c4d5e6f70";
const SECRET = "b".repeat(64);
const launch = (extra = "") => `#fermi-app=${ID}.${SECRET}&fcm=tok&v=7&label=Pixel${extra}`;

function open(hash: string) {
    window.history.replaceState(null, "", `/orders${hash}`);
}

afterEach(() => {
    window.sessionStorage.clear();
    open("");
});

describe("inPlayApp", () => {
    it("knows a Google Play launch before and after the hash is wiped", () => {
        open(launch("&store=play"));
        expect(inPlayApp()).toBe(true);
        captureAppLaunchFragment();
        expect(window.location.hash).toBe("");
        expect(inPlayApp()).toBe(true);
        expect(readPendingAppLink()?.deviceId).toBe(ID);
    });

    it("is false in the app from our own site, and a later launch clears an old flag", () => {
        open(launch("&store=play"));
        captureAppLaunchFragment();
        open(launch());
        expect(inPlayApp()).toBe(false);
        captureAppLaunchFragment();
        expect(inPlayApp()).toBe(false);
    });

    it("is false in a browser, and an ordinary page load keeps the flag", () => {
        expect(inPlayApp()).toBe(false);
        open(launch("&store=play"));
        captureAppLaunchFragment();
        open("#section");
        captureAppLaunchFragment();
        expect(inPlayApp()).toBe(true);
    });

    it("tells subscribers when a launch is captured", () => {
        const listener = vi.fn();
        const stop = subscribePlayApp(listener);
        open(launch("&store=play"));
        captureAppLaunchFragment();
        expect(listener).toHaveBeenCalledTimes(1);
        stop();
        open(launch());
        captureAppLaunchFragment();
        expect(listener).toHaveBeenCalledTimes(1);
    });
});
