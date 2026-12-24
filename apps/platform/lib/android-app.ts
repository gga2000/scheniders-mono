// apps/platform/lib/android-app.ts
//
// The Fermi Android app (apps/android): a Trusted Web Activity around this app,
// plus a native part that rings for new orders. This file holds what both the
// browser and the server need to agree on: the package, where the APK lives,
// and the shape of the launch fragment that links a phone to a person.
//
// docs/superpowers/specs/2026-12-04-android-order-alerts-design.md

import { z } from "zod";

export const ANDROID_PACKAGE = "com.usefermi.app";

/** Served by this app from public/, so the download stays on our own address. */
export const ANDROID_APK_PATH = "/downloads/fermi.apk";

/**
 * versionCode of the newest app each kind of phone can install: the APK at
 * ANDROID_APK_PATH, and Google Play's copy. An older app shows a line to update
 * (components/android/app-phone-line.tsx). Raise each one only when that copy is
 * really out, or phones are asked for an update they can't get.
 */
export const ANDROID_LATEST_VERSION = { site: 9, play: 7 } as const;

/** The app's page on Google Play, for phones that installed it there. */
export const ANDROID_PLAY_URL = `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}`;

/** The public install page the Settings QR points at. */
export const ANDROID_INSTALL_PATH = "/android";

/**
 * SHA-256 fingerprints of the keys that sign the app, for Digital Asset Links
 * (/.well-known/assetlinks.json). Public by design: Android checks the
 * installed app's signature against this list before hiding Chrome's address
 * bar. Not secret, and it changes only when the signing key does.
 */
export const ANDROID_SIGNING_SHA256: readonly string[] = [
    // Upload key, created 2026-12-04. Google Play signs with this same key (Ali, 4 Dec 2026).
    "7B:CA:9B:66:6E:50:2A:FC:86:C1:36:D9:B0:6B:FF:1A:08:3D:4D:5F:14:28:5A:FC:12:1A:6D:DD:72:99:6E:2E",
];

/** The phone's install id and secret, as the app hands them over on launch. */
export const AppDeviceLinkSchema = z.object({
    deviceId: z.string().uuid(),
    /** 32 random bytes, hex. Only its SHA-256 is ever stored. */
    secret: z.string().regex(/^[0-9a-f]{64}$/),
    fcmToken: z.string().min(1).max(4096).nullable(),
    appVersion: z.number().int().min(1).max(1_000_000),
    label: z.string().trim().max(80).nullable(),
});
export type AppDeviceLink = z.infer<typeof AppDeviceLinkSchema>;

/**
 * Body of POST /api/app/devices. `confirmed`: the phone is new to this person
 * and either the app itself opened the page or they said yes to linking it.
 */
export const AppDeviceLinkRequestSchema = AppDeviceLinkSchema.extend({
    confirmed: z.boolean().default(false),
});

const FRAGMENT_KEY = "fermi-app";

/**
 * Reads `#fermi-app=<id>.<secret>&fcm=<token>&v=<version>&label=<label>` (and,
 * from Google Play's copy, `&store=play`) from a location hash. Returns null
 * for any other hash, so an ordinary `#section` link is left alone.
 */
export function parseAppLaunchFragment(hash: string): AppDeviceLink | null {
    const raw = hash.startsWith("#") ? hash.slice(1) : hash;
    if (!raw.includes(`${FRAGMENT_KEY}=`)) return null;
    const params = new URLSearchParams(raw);
    const [deviceId, secret] = (params.get(FRAGMENT_KEY) ?? "").split(".");
    const parsed = AppDeviceLinkSchema.safeParse({
        deviceId,
        secret,
        fcmToken: params.get("fcm") || null,
        appVersion: Number(params.get("v")),
        label: params.get("label") || null,
    });
    return parsed.success ? parsed.data : null;
}

/** True when the hash carries the app's fragment, valid or not, so it can be wiped. */
export const hasAppLaunchFragment = (hash: string): boolean => hash.includes(`${FRAGMENT_KEY}=`);

/**
 * True when the launch fragment ends `&store=play`: Google Play installed this
 * copy of the app (1.6 and newer say so). That copy shows plan and wallet
 * status only, with no way to pay (lib/android-app-client.ts, inPlayApp).
 */
export function appLaunchFromPlay(hash: string): boolean {
    if (!hasAppLaunchFragment(hash)) return false;
    const raw = hash.startsWith("#") ? hash.slice(1) : hash;
    return new URLSearchParams(raw).get("store") === "play";
}

/** What the app says about itself on launch: its versionCode, and whether Android lets it notify. */
export const AppLaunchStateSchema = z.object({
    version: z.number().int().min(1).max(1_000_000),
    /** The app says `&notify=off` when its notifications are blocked (1.8 and newer). */
    notificationsOff: z.boolean(),
});
export type AppLaunchState = z.infer<typeof AppLaunchStateSchema>;

export function appLaunchState(hash: string): AppLaunchState | null {
    if (!hasAppLaunchFragment(hash)) return null;
    const params = new URLSearchParams(hash.startsWith("#") ? hash.slice(1) : hash);
    const parsed = AppLaunchStateSchema.safeParse({
        version: Number(params.get("v")),
        notificationsOff: params.get("notify") === "off",
    });
    return parsed.success ? parsed.data : null;
}

/** Body of POST /api/app/devices/token: the phone refreshing its push token on its own. */
export const AppDeviceTokenSchema = z.object({
    deviceId: z.string().uuid(),
    secret: z.string().regex(/^[0-9a-f]{64}$/),
    fcmToken: z.string().min(1).max(4096),
});

/**
 * Body of POST /api/app/crash: a crash the app saved before Android closed it,
 * sent on the next start. Names the install only: a phone can crash before
 * anyone signs in on it.
 */
export const AppCrashReportSchema = z.object({
    deviceId: z.string().uuid(),
    appVersion: z.number().int().min(1).max(1_000_000),
    sdk: z.number().int().min(1).max(1_000),
    label: z.string().trim().max(80).nullable(),
    thread: z.string().min(1).max(200),
    stack: z.string().min(1).max(16_000),
    /** Milliseconds since 1970, from the phone's clock. */
    happenedAt: z.number().int().positive().max(8_640_000_000_000_000),
});
export type AppCrashReport = z.infer<typeof AppCrashReportSchema>;

/** Body of POST /api/app/devices/alerts: the person muting or unmuting this phone. */
export const AppDeviceAlertsSchema = z.object({
    deviceId: z.string().uuid(),
    on: z.boolean(),
});

/** Body of DELETE /api/app/devices: this phone stops ringing for the person signing out. */
export const AppDeviceUnlinkSchema = z.object({
    deviceId: z.string().uuid(),
});
