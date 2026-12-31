import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { countSignupStep } from "./fermi-visit";

const VISITOR = "01a2c9a8-3a62-7010-a2c0-11afcfc28baf";
const VISIT = "01a2c9a8-3a63-7287-acc8-68e998db236b";

let sent: Record<string, unknown>[] = [];
let cookie = "";

beforeEach(() => {
    sent = [];
    cookie = "";
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
        expect(url).toBe("https://eu.i.posthog.com/i/v0/e/");
        expect(init.keepalive).toBe(true);
        sent.push(JSON.parse(String(init.body)));
        return new Response("{}");
    }));
    vi.spyOn(document, "cookie", "get").mockImplementation(() => cookie);
    vi.spyOn(document, "cookie", "set").mockImplementation((value) => {
        cookie = value.split(";")[0] ?? "";
    });
    at("https://app.usefermi.com/signup?type=clothes&name=Noor&phone=07701234567");
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

function at(href: string) {
    vi.stubGlobal("location", new URL(href));
}

describe("countSignupStep", () => {
    it("carries on the visit usefermi.com began, without the number and name in the address", () => {
        cookie = `fermi_visit=${VISITOR}.${VISIT}.${Date.now() - 60_000}`;
        countSignupStep({ event: "Sign-up question", question: "account" });
        expect(sent).toHaveLength(1);
        expect(sent[0]).toMatchObject({
            event: "Sign-up question",
            distinct_id: VISITOR,
            properties: { $session_id: VISIT, question: "account", page: "signup", $current_url: "https://app.usefermi.com/signup" },
        });
        expect(JSON.stringify(sent)).not.toMatch(/07701234567|Noor/);
    });

    it("starts a new visit after half an hour, for the same visitor", () => {
        cookie = `fermi_visit=${VISITOR}.${VISIT}.${Date.now() - 31 * 60_000}`;
        countSignupStep({ event: "$pageview" });
        expect(sent[0]).toMatchObject({ distinct_id: VISITOR });
        expect(sent[0]).not.toMatchObject({ properties: { $session_id: VISIT } });
    });

    it("counts someone who came straight to the sign-up page, as one visitor", () => {
        countSignupStep({ event: "$pageview" });
        countSignupStep({ event: "Shop made" });
        expect(sent).toHaveLength(2);
        expect(sent[1]?.distinct_id).toBe(sent[0]?.distinct_id);
        expect(String(sent[0]?.distinct_id)).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    });

    it("never counts our own browsers, a test robot, or any other address", () => {
        cookie = "fermi_visit=off";
        countSignupStep({ event: "$pageview" });
        cookie = "";
        at("http://localhost:3000/signup");
        countSignupStep({ event: "$pageview" });
        at("https://app.usefermi.com/signup");
        vi.stubGlobal("navigator", { webdriver: true, userAgent: "robot" });
        countSignupStep({ event: "$pageview" });
        expect(sent).toEqual([]);
    });
});
