import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SignupHandover } from "./signup-handover";
import { forgetAnswers, keepAnswers, KEPT_ANSWERS_COOKIE, openingAnswers } from "./signup-kept-answers";

const ANSWERS: SignupHandover = { name: "عطور دجلة & أولاده", phone: "07701234567", slug: "dijla", sells: ["perfume", "gifts"], city: "البصرة" };
const EMPTY: SignupHandover = { name: "", phone: "", slug: null, sells: [], city: "" };

/** What the page wrote last, as the browser was told it. */
let written = "";
beforeEach(() => {
    written = "";
    vi.spyOn(document, "cookie", "set").mockImplementation((cookie) => void (written = cookie));
});
/** The cookie as the server's page gets it: Next takes the outer encoding off. */
const kept = () => decodeURIComponent(written.split(";")[0]?.slice(KEPT_ANSWERS_COOKIE.length + 1) ?? "");

describe("the sign-up answers on the way to Google and back", () => {
    it("come back as they were", () => {
        keepAnswers(ANSWERS);
        expect(openingAnswers({ google: "account" }, kept())).toEqual(ANSWERS);
    });

    it("go to the sign-up page only, for half an hour", () => {
        keepAnswers(ANSWERS);
        expect(written).toMatch(new RegExp(`^${KEPT_ANSWERS_COOKIE}=[^; ]+; Path=/signup; Max-Age=1800; SameSite=Lax$`));
        forgetAnswers();
        expect(written).toBe(`${KEPT_ANSWERS_COOKIE}=; Path=/signup; Max-Age=0; SameSite=Lax`);
    });

    it("stay small enough for a cookie, however long the name is", () => {
        keepAnswers({ ...ANSWERS, name: "م".repeat(5_000) });
        expect(written.length).toBeLessThan(4_096);
        expect(openingAnswers({}, kept()).name).toHaveLength(120);
    });

    it("give way to a link from usefermi.com, whose answers are newer", () => {
        keepAnswers(ANSWERS);
        expect(openingAnswers({ name: "نون", sells: "clothing" }, kept())).toEqual({ ...EMPTY, name: "نون", sells: ["clothing"] });
    });

    it("are read like a link: what nobody could have answered is dropped", () => {
        const planted = new URLSearchParams({ name: "x", phone: "12345", sells: "rockets", city: "<b>باريس</b>", slug: "x" });
        expect(openingAnswers({}, planted.toString())).toEqual({ ...EMPTY, name: "x", slug: "x" });
    });

    it("are not there: the form opens empty", () => {
        expect(openingAnswers({}, undefined)).toEqual(EMPTY);
    });
});
