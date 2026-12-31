import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
    currentFermiVisit,
    FERMI_VISIT_COOKIE,
    FERMI_VISIT_ENDPOINT,
    FERMI_VISIT_IDLE_MS,
    FERMI_VISIT_OFF,
    FERMI_VISIT_TOKEN,
    fermiVisitCookie,
} from "@scheniders/shared/fermi-visit";

/*
 * usefermi.com's pages are plain files, so visit.js cannot import what it shares with the sign-up page.
 * This runs it as the browser does and hands its cookie to the sign-up page's own reader.
 */

const read = (path: string) => readFileSync(join(__dirname, "../public", path), "utf8");
const script = read("landing/visit.js");

interface Sent {
    event: string;
    distinct_id: string;
    api_key: string;
    properties: Record<string, unknown>;
}

/** Runs visit.js on a page at `href`, in a browser that holds `cookie`. */
function visit(href: string, cookie = "", robot = false) {
    const url = new URL(href);
    const sent: Sent[] = [];
    let jar = cookie;
    const page = {
        get cookie() {
            return jar;
        },
        set cookie(value: string) {
            jar = value.split(";")[0] ?? "";
        },
        referrer: "",
        title: "Fermi",
        readyState: "loading",
        addEventListener: () => undefined,
        createElement: () => ({}),
        head: { appendChild: (el: { onload?: () => void }) => el.onload?.() },
    };
    const fetchStep = (to: string, init: { body: string }) => {
        expect(to).toBe(FERMI_VISIT_ENDPOINT);
        sent.push(JSON.parse(init.body));
        return Promise.resolve();
    };
    const init = vi.fn();
    const loaded: (() => void)[] = [];
    const win: Record<string, unknown> = {
        crypto, fetch: fetchStep, URLSearchParams, innerWidth: 390, innerHeight: 800, posthog: { init },
        addEventListener: (type: string, run: () => void) => { if (type === "load") loaded.push(run); },
    };
    win.top = win;
    win.self = win;
    new Function("window", "document", "location", "navigator", "screen", "fetch", script)(
        win, page, url, { webdriver: robot, userAgent: "phone" }, { width: 390, height: 844 }, fetchStep,
    );
    return { sent, cookie: jar, init, load: () => loaded.forEach((run) => run()) };
}

describe("usefermi.com counts a visit", () => {
    it("on both pages", () => {
        for (const html of [read("landing/index.html"), read("features/index.html")]) {
            expect(html).toContain('<script src="/landing/visit.js" async></script>');
        }
    });

    it("sends the page view, and leaves a cookie the sign-up page reads as the same visit", () => {
        const { sent, cookie } = visit("https://usefermi.com/?utm_source=tiktok");
        expect(sent).toHaveLength(1);
        expect(sent[0]).toMatchObject({ event: "$pageview", api_key: FERMI_VISIT_TOKEN, properties: { utm_source: "tiktok", page: "home" } });
        expect(currentFermiVisit(`_fbp=1; ${cookie}`, Date.now())).toEqual({ visitor: sent[0]?.distinct_id, visit: sent[0]?.properties.$session_id });
    });

    it("carries on a visit the sign-up page began", () => {
        const begun = currentFermiVisit("", Date.now());
        if (!begun) throw new Error("a browser with no cookie is counted");
        const { sent } = visit("https://usefermi.com/features", fermiVisitCookie(begun, Date.now()).split(";")[0]);
        expect(sent[0]).toMatchObject({ distinct_id: begun.visitor, properties: { $session_id: begun.visit, page: "features" } });
    });

    it("ends a visit after the same half hour", () => {
        const begun = currentFermiVisit("", Date.now());
        if (!begun) throw new Error("a browser with no cookie is counted");
        const old = fermiVisitCookie(begun, Date.now() - FERMI_VISIT_IDLE_MS - 1000).split(";")[0];
        expect(visit("https://usefermi.com/", old).sent[0]?.properties.$session_id).not.toBe(begun.visit);
    });

    it("never counts a robot, another address, or a browser that opened ?visit=off", () => {
        expect(visit("https://usefermi.com/", "", true).sent).toEqual([]);
        expect(visit("https://some-shop.usefermi.com/").sent).toEqual([]);
        const off = visit("https://usefermi.com/?visit=off");
        expect(off.sent).toEqual([]);
        expect(off.cookie).toBe(`${FERMI_VISIT_COOKIE}=${FERMI_VISIT_OFF}`);
        expect(currentFermiVisit(off.cookie, Date.now())).toBeNull();
        expect(visit("https://usefermi.com/", off.cookie).sent).toEqual([]);
    });
});

interface Captured {
    event: string;
    properties: Record<string, unknown>;
}

describe("the recording", () => {
    afterEach(() => vi.useRealTimers());

    /** What PostHog's recorder is started with once the page has loaded. */
    function options(href: string) {
        vi.useFakeTimers();
        const { init, load } = visit(href);
        expect(init).not.toHaveBeenCalled();
        load();
        vi.runAllTimers();
        expect(init).toHaveBeenCalledOnce();
        return init.mock.calls[0]?.[1] as { capture_pageview: boolean; before_send: (e: Captured) => Captured | null };
    }

    it("puts visitors from ads on the same heat map as everyone else", () => {
        const { before_send } = options("https://usefermi.com/?utm_source=tiktok");
        const heat = {
            "https://usefermi.com/?utm_source=tiktok": [{ x: 1 }],
            "https://usefermi.com/#pricing": [{ x: 2 }],
            "https://usefermi.com/features?fbclid=a": [{ x: 3 }],
        };
        expect(before_send({ event: "$$heatmap", properties: { $heatmap_data: heat } })?.properties.$heatmap_data).toEqual({
            "https://usefermi.com/": [{ x: 1 }, { x: 2 }],
            "https://usefermi.com/features": [{ x: 3 }],
        });
        const leave = { $current_url: "https://usefermi.com/?utm_source=tiktok", $prev_pageview_max_scroll: 900 };
        expect(before_send({ event: "$pageleave", properties: leave })?.properties).toEqual({ $current_url: "https://usefermi.com/", $prev_pageview_max_scroll: 900 });
    });

    it("measures scrolling without counting the page view twice", () => {
        const { capture_pageview, before_send } = options("https://usefermi.com/");
        expect(capture_pageview).toBe(true);
        expect(before_send({ event: "$pageview", properties: {} })).toBeNull();
    });

    it("hides everything typed, and the shop name where the sheet repeats it", () => {
        expect(script).toContain("maskAllInputs: true");
        expect(script).toContain("maskTextSelector: '#lkN,#sAddr'");
        const landing = read("landing/index.html");
        for (const id of ["lkN", "sAddr"]) expect(landing).toContain(`id="${id}"`);
    });
});
