import { describe, expect, it } from "vitest";
import { AppCrashReportSchema, appLaunchFromPlay, hasAppLaunchFragment, parseAppLaunchFragment } from "./android-app";

// The fragment the Android app builds in Device.withLink (apps/android).
const ID = "3f6c2a1e-8b7d-4c5e-9a10-2b3c4d5e6f70";
const SECRET = "a".repeat(64);
const TOKEN = "dX1:APA91bH-abc_DEF";

const fragment = (extra = "") =>
    `#fermi-app=${ID}.${SECRET}&fcm=${encodeURIComponent(TOKEN)}&v=1&label=Samsung%20SM-A546E${extra}`;

describe("parseAppLaunchFragment", () => {
    it("reads the link the app sends", () => {
        expect(parseAppLaunchFragment(fragment())).toEqual({
            deviceId: ID,
            secret: SECRET,
            fcmToken: TOKEN,
            appVersion: 1,
            label: "Samsung SM-A546E",
        });
    });

    it("keeps a link without a push token yet", () => {
        const parsed = parseAppLaunchFragment(`#fermi-app=${ID}.${SECRET}&fcm=&v=1&label=`);
        expect(parsed?.fcmToken).toBeNull();
        expect(parsed?.label).toBeNull();
    });

    it("leaves ordinary hashes alone", () => {
        expect(parseAppLaunchFragment("#pricing")).toBeNull();
        expect(hasAppLaunchFragment("#pricing")).toBe(false);
    });

    it("refuses a short or non-hex secret", () => {
        expect(parseAppLaunchFragment(`#fermi-app=${ID}.${"a".repeat(63)}&v=1`)).toBeNull();
        expect(parseAppLaunchFragment(`#fermi-app=${ID}.${"g".repeat(64)}&v=1`)).toBeNull();
    });

    it("refuses a missing version or a bad id", () => {
        expect(parseAppLaunchFragment(`#fermi-app=${ID}.${SECRET}&fcm=x`)).toBeNull();
        expect(parseAppLaunchFragment(`#fermi-app=not-a-uuid.${SECRET}&v=1`)).toBeNull();
    });

    it("still flags a broken app hash so it gets wiped", () => {
        expect(hasAppLaunchFragment("#fermi-app=broken")).toBe(true);
    });
});

// Google Play's copy of the app (1.6) ends the fragment with &store=play.
describe("appLaunchFromPlay", () => {
    it("is true only for the app's own hash with store=play", () => {
        expect(appLaunchFromPlay(fragment("&store=play"))).toBe(true);
        expect(appLaunchFromPlay(fragment())).toBe(false);
        expect(appLaunchFromPlay("#store=play")).toBe(false);
        expect(appLaunchFromPlay(fragment("&store=site"))).toBe(false);
    });

    it("leaves the link itself as it was", () => {
        expect(parseAppLaunchFragment(fragment("&store=play"))).toEqual(parseAppLaunchFragment(fragment()));
    });
});

// The body CrashReports.sendPending posts (apps/android).
describe("AppCrashReportSchema", () => {
    const report = {
        deviceId: ID,
        appVersion: 2,
        sdk: 35,
        label: "Samsung SM-A546E",
        thread: "main",
        stack: "java.lang.IllegalStateException: boom\n\tat com.usefermi.app.FermiApp.onCreate(FermiApp.java:20)",
        happenedAt: 1_796_338_089_785,
    };

    it("takes the report the app sends", () => {
        expect(AppCrashReportSchema.parse(report)).toEqual(report);
    });

    it("refuses an oversized stack or a time no date can hold", () => {
        expect(AppCrashReportSchema.safeParse({ ...report, stack: "x".repeat(16_001) }).success).toBe(false);
        expect(AppCrashReportSchema.safeParse({ ...report, happenedAt: 9e15 }).success).toBe(false);
    });
});
