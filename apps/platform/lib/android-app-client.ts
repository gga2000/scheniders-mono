// apps/platform/lib/android-app-client.ts
//
// Browser side of linking the Fermi Android app to the person using it.
//
// The app opens this site with `#fermi-app=…` (lib/android-app.ts). That hash
// is read once, wiped from the address bar, and kept in sessionStorage: the
// secret lives only as long as this app session, and survives the trip through
// /login when nobody is signed in yet. localStorage keeps just the install id,
// so Settings can show this phone's switch and sign-out can unlink it.

import {
    hasAppLaunchFragment,
    parseAppLaunchFragment,
    AppDeviceLinkSchema,
    type AppDeviceLink,
} from "@/lib/android-app";
import { diag } from "@/lib/diag";

const PENDING_KEY = "fermi:appDeviceLink";
const LINKED_KEY = "fermi:appDeviceId";

/**
 * Takes the app's hash off the address, keeping it for linking. Safe to call on
 * every page load: without the app's hash it does nothing.
 */
export function captureAppLaunchFragment(): void {
    if (typeof window === "undefined" || !hasAppLaunchFragment(window.location.hash)) return;
    const link = parseAppLaunchFragment(window.location.hash);
    // Wiped whether or not it parsed: a secret must not stay in the address bar.
    window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    if (!link) {
        diag.warn("[android-app] launch hash present but not valid");
        return;
    }
    try {
        window.sessionStorage.setItem(PENDING_KEY, JSON.stringify(link));
    } catch (err) {
        diag.warn("[android-app] sessionStorage unwritable — this launch can't link the phone", err);
    }
}

export function readPendingAppLink(): AppDeviceLink | null {
    try {
        const raw = window.sessionStorage.getItem(PENDING_KEY);
        if (!raw) return null;
        const parsed = AppDeviceLinkSchema.safeParse(JSON.parse(raw));
        return parsed.success ? parsed.data : null;
    } catch (err) {
        diag.warn("[android-app] sessionStorage unreadable", err);
        return null;
    }
}

/** The install id of the app this page is running in, once linked; null in a browser. */
export function linkedAppDeviceId(): string | null {
    try {
        return window.localStorage.getItem(LINKED_KEY);
    } catch (err) {
        diag.warn("[android-app] localStorage unreadable", err);
        return null;
    }
}

function rememberLinked(deviceId: string | null): void {
    try {
        if (deviceId) window.localStorage.setItem(LINKED_KEY, deviceId);
        else window.localStorage.removeItem(LINKED_KEY);
    } catch (err) {
        diag.warn("[android-app] localStorage unwritable", err);
    }
}

const authHeaders = (accessToken: string) => ({
    "Content-Type": "application/json",
    Authorization: `Bearer ${accessToken}`,
});

/** Links this phone's app to the signed-in person and their active store. */
export async function registerAppDevice(link: AppDeviceLink, accessToken: string): Promise<void> {
    const res = await fetch("/api/app/devices", {
        method: "POST",
        headers: authHeaders(accessToken),
        body: JSON.stringify(link),
    });
    if (!res.ok) throw new Error(`app device link returned ${res.status}`);
    rememberLinked(link.deviceId);
}

/**
 * Signing out on the phone: the phone stops ringing for this person. Run while
 * the session still works. In a browser (no linked app) there is nothing to do.
 */
export async function unlinkAppDevice(accessToken: string): Promise<void> {
    const deviceId = typeof window === "undefined" ? null : linkedAppDeviceId();
    if (!deviceId) return;
    const res = await fetch("/api/app/devices", {
        method: "DELETE",
        headers: authHeaders(accessToken),
        body: JSON.stringify({ deviceId }),
    });
    if (!res.ok) throw new Error(`app device unlink returned ${res.status}`);
    rememberLinked(null);
}

export async function setAppDeviceAlerts(deviceId: string, on: boolean, accessToken: string): Promise<boolean> {
    const res = await fetch("/api/app/devices/alerts", {
        method: "POST",
        headers: authHeaders(accessToken),
        body: JSON.stringify({ deviceId, on }),
    });
    if (!res.ok) throw new Error(`app device alerts returned ${res.status}`);
    const body: unknown = await res.json();
    return typeof body === "object" && body !== null && "on" in body ? body.on === true : on;
}
