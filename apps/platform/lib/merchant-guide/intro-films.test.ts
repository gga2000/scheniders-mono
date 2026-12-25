// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SHOP_FILM, forgetIntroSeen, readIntroSeen, shopFilmFor, writeIntroSeen } from "./intro-films";

describe("shopFilmFor", () => {
    it("shows the perfume shop when the shop has not said what it sells", () => {
        expect(shopFilmFor([])).toBe(DEFAULT_SHOP_FILM);
    });

    it("shows the merchant's own kind of shop", () => {
        expect(shopFilmFor(["clothing"])).toBe("shop-clothing");
        expect(shopFilmFor(["beauty"])).toBe("shop-beauty");
        expect(shopFilmFor(["electronics"])).toBe("shop-electronics");
        expect(shopFilmFor(["perfume"])).toBe(DEFAULT_SHOP_FILM);
    });

    it("follows the first ticked kind that has its own clip", () => {
        expect(shopFilmFor(["books", "electronics", "clothing"])).toBe("shop-electronics");
        expect(shopFilmFor(["perfume", "beauty"])).toBe(DEFAULT_SHOP_FILM);
    });

    it("keeps the perfume shop for kinds without a clip", () => {
        expect(shopFilmFor(["food", "car", "other"])).toBe(DEFAULT_SHOP_FILM);
    });
});

describe("the intro, once seen", () => {
    const TENANT = "11111111-1111-4111-8111-111111111111";
    afterEach(() => {
        window.localStorage.clear();
        vi.restoreAllMocks();
    });

    it("is not seen until it was watched", () => {
        expect(readIntroSeen(TENANT, "owner")).toBeNull();
    });

    it("keeps the day's orders picked on it, for this person on this shop only", () => {
        writeIntroSeen(TENANT, "owner", { band: "10_30" });
        expect(readIntroSeen(TENANT, "owner")).toEqual({ band: "10_30" });
        expect(readIntroSeen(TENANT, "manager")).toBeNull();
        expect(readIntroSeen("22222222-2222-4222-8222-222222222222", "owner")).toBeNull();
    });

    it("counts as seen when the question was left unanswered", () => {
        writeIntroSeen(TENANT, "owner", { band: null });
        expect(readIntroSeen(TENANT, "owner")).toEqual({ band: null });
    });

    it("plays again once the guide is replayed from its start", () => {
        writeIntroSeen(TENANT, "owner", { band: "starting" });
        forgetIntroSeen(TENANT, "owner");
        expect(readIntroSeen(TENANT, "owner")).toBeNull();
    });

    it("plays again when what is kept is not what this page wrote", () => {
        window.localStorage.setItem(`fermiGuideIntro:${TENANT}:owner`, "{not json");
        expect(readIntroSeen(TENANT, "owner")).toBeNull();
        window.localStorage.setItem(`fermiGuideIntro:${TENANT}:owner`, JSON.stringify({ band: "hundreds" }));
        expect(readIntroSeen(TENANT, "owner")).toBeNull();
    });

    it("plays as before when the browser keeps nothing", () => {
        vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
            throw new DOMException("blocked", "SecurityError");
        });
        vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw new DOMException("blocked", "SecurityError");
        });
        expect(() => writeIntroSeen(TENANT, "owner", { band: "1_10" })).not.toThrow();
        expect(readIntroSeen(TENANT, "owner")).toBeNull();
    });
});
