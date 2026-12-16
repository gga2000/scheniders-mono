import { describe, expect, it } from "vitest";
import { readFirstTouch, readFirstTouchCookie, serializeFirstTouch, signupDoor } from "./signup-door";

const params = (query: string) => new URLSearchParams(query);

describe("signup door", () => {
    it("calls an ad click an ad, by its network", () => {
        expect(signupDoor(readFirstTouch(params("fbclid=abc")), false)).toEqual({ source: "ad", detail: "facebook" });
        expect(signupDoor(readFirstTouch(params("ttclid=abc")), false)).toEqual({ source: "ad", detail: "tiktok" });
        expect(signupDoor(readFirstTouch(params("utm_source=ig&utm_medium=Instagram_Reels")), false))
            .toEqual({ source: "ad", detail: "instagram" });
    });

    it("calls a paid medium on an unknown network an ad, by its source", () => {
        expect(signupDoor(readFirstTouch(params("utm_source=Partner&utm_medium=cpc")), false))
            .toEqual({ source: "ad", detail: "partner" });
    });

    it("calls any other tagged link a link", () => {
        expect(signupDoor(readFirstTouch(params("utm_source=newsletter&utm_medium=email")), false))
            .toEqual({ source: "link", detail: "newsletter" });
        expect(signupDoor(readFirstTouch(params("ref=Karrar")), false)).toEqual({ source: "link", detail: "karrar" });
    });

    it("uses the landing page's Meta click when the address has no tags", () => {
        expect(signupDoor(undefined, true)).toEqual({ source: "ad", detail: "facebook" });
    });

    it("calls an untagged visit direct", () => {
        expect(readFirstTouch(params("plan=growth"))).toBeUndefined();
        expect(signupDoor(undefined, false)).toEqual({ source: "direct", detail: null });
    });

    it("keeps the first touch through its cookie and drops a cookie that is not ours", () => {
        const first = readFirstTouch(params("utm_source=tiktok&utm_campaign=dec"));
        expect(first).toBeDefined();
        if (!first) return;
        expect(readFirstTouchCookie(serializeFirstTouch(first))).toEqual(first);
        expect(readFirstTouchCookie("not-json")).toBeUndefined();
        expect(readFirstTouchCookie(encodeURIComponent(JSON.stringify({ channel: "mars" })))).toBeUndefined();
    });
});
