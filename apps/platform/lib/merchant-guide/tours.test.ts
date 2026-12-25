import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { translations } from "@/lib/i18n";
import { GUIDE_LINES } from "./script";
import {
    STAFF_TOUR_STOPS,
    TOUR_PHASES,
    nextTourStop,
    phaseAvailable,
    phaseStops,
    seeStop,
    tourDone,
    tourFilm,
    tourOfferFor,
    type GuideShopFacts,
} from "./tours";

const plain: GuideShopFacts = { staff: false, inShop: false, primeLinked: false, adsLinked: false };
const phase = (id: string) => {
    const p = TOUR_PHASES.find((x) => x.id === id);
    if (!p) throw new Error(id);
    return p;
};

describe("which phases and stops a shop gets", () => {
    it("team and till only for shops that said so", () => {
        expect(phaseAvailable(phase("team"), plain)).toBe(false);
        expect(phaseAvailable(phase("team"), { ...plain, staff: true })).toBe(true);
        expect(phaseAvailable(phase("till"), plain)).toBe(false);
        expect(phaseAvailable(phase("till"), { ...plain, inShop: true })).toBe(true);
    });

    it("delivery is the delivery prices alone, walked on the editor's delivery screen (Ali, 28 Nov and 19 Dec)", () => {
        for (const facts of [plain, { ...plain, primeLinked: true }]) {
            const stops = phaseStops(phase("courier"), facts);
            expect(stops.map((s) => s.id)).toEqual(["prices"]);
            expect(stops[0].href).toBe("/store/edit?screen=shipping");
            expect(stops[0].editorScreen).toBe("shipping");
            expect(stops[0].walk).toBe("prices");
        }
    });

    it("linking Prime is the very last phase (Ali, 19 Dec)", () => {
        expect(TOUR_PHASES.at(-1)?.id).toBe("prime");
        expect(phaseStops(phase("prime"), plain).map((s) => s.id)).toEqual(["request"]);
        const linkedStops = phaseStops(phase("prime"), { ...plain, primeLinked: true });
        expect(linkedStops.map((s) => s.id)).toEqual(["queues", "strip"]);
        expect(linkedStops.every((s) => s.path === "/orders")).toBe(true);
    });

    it("the ads stop only for shops with Meta ads linked", () => {
        expect(phaseStops(phase("customers"), plain).map((s) => s.id)).toEqual(["groups", "reports"]);
        expect(phaseStops(phase("customers"), { ...plain, adsLinked: true }).map((s) => s.id)).toEqual(["groups", "ads", "reports"]);
    });
});

describe("walking a phase", () => {
    it("moves stop by stop and is done after the last", () => {
        const stops = phaseStops(phase("money"), plain);
        let record = seeStop(stops, { started_at: "x", seen: [] }, "numbers", "t1");
        expect(nextTourStop(stops, record)?.id).toBe("cash");
        expect(record.done_at).toBeUndefined();
        record = seeStop(stops, record, "cash", "t2");
        record = seeStop(stops, record, "expense", "t3");
        expect(nextTourStop(stops, record)).toBeNull();
        expect(record.done_at).toBe("t3");
    });
});

describe("a finished phase", () => {
    it("is done when marked, or when it has no stop left to see", () => {
        const stops = phaseStops(phase("courier"), plain);
        expect(tourDone(stops, undefined)).toBe(false);
        expect(tourDone(stops, { started_at: "x", seen: [] })).toBe(false);
        expect(tourDone(stops, { started_at: "x", seen: ["prices"] })).toBe(true);
        expect(tourDone(stops, { done_at: "x" })).toBe(true);
    });
});

describe("first-visit offers", () => {
    it("offers a page's phase once, never after Later, start or done", () => {
        expect(tourOfferFor("/products", {}, plain)?.id).toBe("products");
        expect(tourOfferFor("/products", { products: { later_at: "x" } }, plain)).toBeNull();
        expect(tourOfferFor("/products", { products: { started_at: "x" } }, plain)).toBeNull();
        expect(tourOfferFor("/settings", {}, plain)).toBeNull();
        expect(tourOfferFor("/settings", {}, { ...plain, staff: true })?.id).toBe("team");
        expect(tourOfferFor("/dashboard", {}, plain)).toBeNull();
    });

    it("offers the money tour on the main Finances page every plan opens, not on the Business-only advanced page", () => {
        expect(tourOfferFor("/finances", {}, plain)?.id).toBe("money");
        expect(tourOfferFor("/finances/advanced", {}, plain)).toBeNull();
    });

    it("offers a tour on its own page only, never on a page under it", () => {
        expect(tourOfferFor("/products/new", {}, plain)).toBeNull();
        expect(tourOfferFor("/customers/07701234567", {}, plain)).toBeNull();
    });

    it("offers the look first on the store editor, which opens on it, then the delivery prices (audit, 25 Dec)", () => {
        expect(tourOfferFor("/store/edit", {}, plain)?.id).toBe("look");
        expect(tourOfferFor("/store/edit", { look: { later_at: "x" } }, plain)?.id).toBe("courier");
        expect(tourOfferFor("/store/edit", { look: { done_at: "x" } }, plain)?.id).toBe("courier");
        // «دليلك» lists them in their usual order.
        expect(TOUR_PHASES.findIndex((p) => p.id === "courier")).toBeLessThan(TOUR_PHASES.findIndex((p) => p.id === "look"));
    });
});

describe("words", () => {
    it("every stop speaks a real line and has its labels in both languages", () => {
        const stops = [...TOUR_PHASES.flatMap((p) => p.stops), ...STAFF_TOUR_STOPS];
        for (const stop of stops) {
            expect(GUIDE_LINES).toHaveProperty(stop.line);
            for (const locale of ["ar", "en"] as const) expect(translations[locale]).toHaveProperty(stop.labelKey);
        }
        for (const p of TOUR_PHASES) for (const locale of ["ar", "en"] as const) expect(translations[locale]).toHaveProperty(p.labelKey);
    });
});

describe("films", () => {
    it("every tour's offer has its own scene on disk: the clip, its first frame and its lit last frame", () => {
        const names = TOUR_PHASES.map((p) => tourFilm(p.id));
        expect(new Set(names).size).toBe(TOUR_PHASES.length);
        for (const name of names) {
            for (const file of [`${name}.mp4`, `${name}.jpg`, `${name}-end.jpg`]) {
                expect(existsSync(resolve(__dirname, "../../public/onboarding", file)), file).toBe(true);
            }
        }
    });
});
