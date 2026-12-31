import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FERMI_META_PIXEL_ID, pixelEventUrl, trackSignupComplete, trackSignupVisit } from "./fermi-pixel";

const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

/** The image requests the page made, as their query parameters. */
let sent: URLSearchParams[] = [];

beforeEach(() => {
    sent = [];
    vi.spyOn(HTMLImageElement.prototype, "src", "set").mockImplementation(function (this: HTMLImageElement, url: string) {
        expect(this.referrerPolicy).toBe("origin");
        const parsed = new URL(url);
        expect(`${parsed.origin}${parsed.pathname}`).toBe("https://www.facebook.com/tr");
        sent.push(parsed.searchParams);
    });
});

afterEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
    window.history.replaceState(null, "", "/");
});

describe("pixelEventUrl", () => {
    it("sends hashed matching data, the landing's browser id, and the page without its query", async () => {
        const url = new URL(
            await pixelEventUrl(
                { event: "Lead", custom: { content_name: "fermi_trial" }, user: { ph: "9647701234567", country: "iq" } },
                { href: "https://app.usefermi.com/signup?phone=07701234567&name=Ali", cookie: "a=1; _fbp=fb.1.1700.42; b=2" },
                1_700_000_000_000,
            ),
        );
        const q = url.searchParams;
        expect(q.get("id")).toBe(FERMI_META_PIXEL_ID);
        expect(q.get("ev")).toBe("Lead");
        expect(q.get("dl")).toBe("https://app.usefermi.com/signup");
        expect(q.get("cd[content_name]")).toBe("fermi_trial");
        expect(q.get("ud[ph]")).toBe(sha256("9647701234567"));
        expect(q.get("ud[country]")).toBe(sha256("iq"));
        expect(q.get("fbp")).toBe("fb.1.1700.42");
        expect(url.toString()).not.toContain("07701234567");
        expect(url.toString()).not.toContain("Ali");
    });

    it("keeps an ad click's id the way Meta's script would", async () => {
        const q = new URL(await pixelEventUrl({ event: "PageView" }, { href: "https://app.usefermi.com/signup?fbclid=abc", cookie: "" }, 5)).searchParams;
        expect(q.get("fbc")).toBe("fb.1.5.abc");
        expect(q.get("fbp")).toBeNull();
    });
});

describe("trackSignupVisit", () => {
    it("sends only the PageView on a plain visit", async () => {
        window.history.replaceState(null, "", "/signup");
        await trackSignupVisit();
        expect(sent.map((q) => q.get("ev"))).toEqual(["PageView"]);
    });

    it("sends the landing hand-over Lead with the number for matching, once per tab", async () => {
        window.history.replaceState(null, "", "/signup?type=%D8%B9%D8%B7%D9%88%D8%B1&name=x&phone=07701234567");
        await trackSignupVisit();
        expect(sent.map((q) => q.get("ev"))).toEqual(["PageView", "Lead"]);
        expect(sent[1].get("cd[content_category]")).toBe("عطور");
        expect(sent[1].get("ud[ph]")).toBe(sha256("9647701234567"));
        await trackSignupVisit();
        expect(sent.map((q) => q.get("ev"))).toEqual(["PageView", "Lead", "PageView"]);
    });

    it("sends no Lead for a number that is not an Iraqi mobile", async () => {
        window.history.replaceState(null, "", "/signup?phone=12345");
        await trackSignupVisit();
        expect(sent).toHaveLength(1);
    });
});

describe("trackSignupComplete", () => {
    it("sends CompleteRegistration with the owner's email and phone hashed", async () => {
        await trackSignupComplete({ email: " Owner@Shop.IQ ", phone: "0770 123 4567", sells: ["clothing", "perfume"] });
        const [q] = sent;
        expect(q.get("ev")).toBe("CompleteRegistration");
        expect(q.get("cd[content_category]")).toBe("clothing,perfume");
        expect(q.get("ud[em]")).toBe(sha256("owner@shop.iq"));
        expect(q.get("ud[ph]")).toBe(sha256("9647701234567"));
        expect([...q.values()].join(" ")).not.toContain("owner@shop.iq");
    });

    it("leaves the phone out when it is not a valid Iraqi mobile", async () => {
        await trackSignupComplete({ email: "a@b.iq", phone: "123", sells: [] });
        expect(sent[0].get("ud[ph]")).toBeNull();
    });
});

describe("no outside script in the app (audit A-04)", () => {
    it("never loads Meta's pixel script or PostHog's recorder: the sign-up page is where the password is typed", () => {
        const root = path.resolve(__dirname, "..");
        const offenders: string[] = [];
        const walk = (dir: string) => {
            for (const name of readdirSync(dir)) {
                if (name === "node_modules" || name.startsWith(".")) continue;
                const full = path.join(dir, name);
                if (statSync(full).isDirectory()) {
                    walk(full);
                    continue;
                }
                if (!/\.(ts|tsx)$/.test(name) || /\.test\.(ts|tsx)$/.test(name)) continue;
                if (/connect\.facebook\.net|fbevents\.js|posthog-js|assets\.i\.posthog\.com/.test(readFileSync(full, "utf8"))) offenders.push(path.relative(root, full));
            }
        };
        for (const dir of ["app", "components", "hooks", "lib"]) walk(path.join(root, dir));
        expect(offenders).toEqual([]);
    });
});
