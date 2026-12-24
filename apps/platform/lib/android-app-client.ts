// apps/platform/lib/android-app-client.ts
//
// Browser side of linking the Fermi Android app to the person using it.
//
// The app opens this site with `#fermi-app=…` (lib/android-app.ts). That hash
// is read once, wiped from the address bar, and kept in sessionStorage: the
// secret lives only as long as this app session, and survives the trip through
// /login when nobody is signed in yet. localStorage keeps just the install id,
// so Settings can show this phone's switch and sign-out can unlink it.
//
// Google Play's copy of the app adds `store=play` to that hash. It is kept in
// sessionStorage too, which belongs to this one app tab: Chrome on the same
// phone shares the app's cookies and localStorage, and must keep paying.

import {
    appLaunchFromPlay,
    appLaunchState,
    hasAppLaunchFragment,
    parseAppLaunchFragment,
    AppDeviceLinkSchema,
    AppLaunchStateSchema,
    ANDROID_PACKAGE,
    type AppDeviceLink,
    type AppLaunchState,
} from "@/lib/android-app";
import { diag } from "@/lib/diag";
import { z } from "zod";

const PENDING_KEY = "fermi:appDeviceLink";
const LINKED_KEY = "fermi:appDeviceId";
const PLAY_KEY = "fermi:playApp";
const STATE_KEY = "fermi:appState";

/** The launch's link, and whether the app itself opened the page that carried it. */
const PendingAppLinkSchema = z.object({ link: AppDeviceLinkSchema, fromApp: z.boolean() });
export type PendingAppLink = z.infer<typeof PendingAppLinkSchema>;

const playListeners = new Set<() => void>();

/**
 * True when the Fermi app itself opened this page. Anyone can type the app's
 * hash into a link and send it to a merchant, naming their own phone; Chrome
 * alone sets this referrer, and only for a page that app launched. A reload
 * keeps the referrer while the hash may have changed since, so it doesn't count.
 */
function openedByTheApp(): boolean {
    const [entry] = window.performance.getEntriesByType("navigation");
    if (entry && "type" in entry && entry.type !== "navigate") return false;
    const origin = `android-app://${ANDROID_PACKAGE}`;
    return document.referrer === origin || document.referrer.startsWith(`${origin}/`);
}

/**
 * Takes the app's hash off the address, keeping it for linking. Safe to call on
 * every page load: without the app's hash it does nothing.
 */
export function captureAppLaunchFragment(): void {
    if (typeof window === "undefined" || !hasAppLaunchFragment(window.location.hash)) return;
    const link = parseAppLaunchFragment(window.location.hash);
    const fromPlay = appLaunchFromPlay(window.location.hash);
    const state = appLaunchState(window.location.hash);
    // Wiped whether or not it parsed: a secret must not stay in the address bar.
    window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    // Every launch says where the app came from, so a launch without the flag clears it.
    rememberState(state);
    rememberPlay(fromPlay);
    if (!link) {
        diag.warn("[android-app] launch hash present but not valid");
        return;
    }
    try {
        window.sessionStorage.setItem(PENDING_KEY, JSON.stringify({ link, fromApp: openedByTheApp() } satisfies PendingAppLink));
    } catch (err) {
        diag.warn("[android-app] sessionStorage unwritable — this launch can't link the phone", err);
    }
}

function rememberState(state: AppLaunchState | null): void {
    try {
        if (state) window.sessionStorage.setItem(STATE_KEY, JSON.stringify(state));
        else window.sessionStorage.removeItem(STATE_KEY);
    } catch (err) {
        diag.warn("[android-app] sessionStorage unwritable — no update line this visit", err);
    }
}

/** What the app said on this launch; null in a browser. */
export function readAppLaunchState(): AppLaunchState | null {
    if (typeof window === "undefined") return null;
    // Before the launch hash is captured it says so itself, as in inPlayApp.
    if (hasAppLaunchFragment(window.location.hash)) return appLaunchState(window.location.hash);
    try {
        const raw = window.sessionStorage.getItem(STATE_KEY);
        if (!raw) return null;
        const parsed = AppLaunchStateSchema.safeParse(JSON.parse(raw));
        return parsed.success ? parsed.data : null;
    } catch (err) {
        diag.warn("[android-app] sessionStorage unreadable", err);
        return null;
    }
}

function rememberPlay(fromPlay: boolean): void {
    try {
        if (fromPlay) window.sessionStorage.setItem(PLAY_KEY, "1");
        else window.sessionStorage.removeItem(PLAY_KEY);
    } catch (err) {
        diag.warn("[android-app] sessionStorage unwritable — the Play app flag lasts this page only", err);
    }
    for (const listener of playListeners) listener();
}

/**
 * True inside the copy of the Fermi app that Google Play installed. There the
 * site shows plan and wallet status only: no plan payment, wallet top-up or
 * paid extra, and no words on where to pay (Google Play's payments policy;
 * Ali, 4 Dec 2026). False on a computer, in a browser, and in the app from our
 * own site. Read through usePlayApp().
 */
export function inPlayApp(): boolean {
    if (typeof window === "undefined") return false;
    // Before the launch hash is captured it says so itself, so the first render already knows.
    if (hasAppLaunchFragment(window.location.hash)) return appLaunchFromPlay(window.location.hash);
    try {
        return window.sessionStorage.getItem(PLAY_KEY) === "1";
    } catch (err) {
        diag.warn("[android-app] sessionStorage unreadable", err);
        return false;
    }
}

export function subscribePlayApp(listener: () => void): () => void {
    playListeners.add(listener);
    return () => {
        playListeners.delete(listener);
    };
}

export function readPendingAppLink(): PendingAppLink | null {
    try {
        const raw = window.sessionStorage.getItem(PENDING_KEY);
        if (!raw) return null;
        const parsed = PendingAppLinkSchema.safeParse(JSON.parse(raw));
        return parsed.success ? parsed.data : null;
    } catch (err) {
        diag.warn("[android-app] sessionStorage unreadable", err);
        return null;
    }
}

/** The person said no to a link: this visit doesn't ask again. */
export function forgetPendingAppLink(): void {
    try {
        window.sessionStorage.removeItem(PENDING_KEY);
    } catch (err) {
        diag.warn("[android-app] sessionStorage unwritable", err);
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

/**
 * Links this phone's app to the signed-in person and their active store. A
 * phone that isn't theirs yet needs `confirmed`; without it the answer is
 * "ask" and nothing is linked.
 */
export async function registerAppDevice(
    link: AppDeviceLink,
    confirmed: boolean,
    accessToken: string,
): Promise<"linked" | "ask"> {
    const res = await fetch("/api/app/devices", {
        method: "POST",
        headers: authHeaders(accessToken),
        body: JSON.stringify({ ...link, confirmed }),
    });
    if (res.status === 428) return "ask";
    if (!res.ok) throw new Error(`app device link returned ${res.status}`);
    rememberLinked(link.deviceId);
    return "linked";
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
