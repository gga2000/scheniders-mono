import { describe, expect, it } from "vitest";
import { hasAppLaunchFragment, parseAppLaunchFragment } from "./android-app";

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
