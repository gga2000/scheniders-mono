// @vitest-environment jsdom

import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MotionGlobalConfig } from "framer-motion";
import { LanguageProvider, loadEnglish } from "@/components/providers/language-provider";
import { ar } from "@/lib/i18n-guide";
import { en } from "@/lib/i18n-guide.en";
import type { OrderCardProps } from "@/components/orders/card/use-order-card-model";
import { DEFAULT_SHOP_FILM, shopFilmFor } from "@/lib/merchant-guide/intro-films";
import { GuideIntro, INTRO_CHAPTERS } from "./guide-intro";

// The real order card reads the signed-in shop; here it only says which order it holds.
vi.mock("@/components/orders/order-card", () => ({
    OrderCard: ({ order }: OrderCardProps) => <div data-testid="order-card" data-id={order.order_id} />,
}));

/** Answers the reduced-motion question for every query the intro asks. */
function askForLessMotion(reduce: boolean): void {
    Object.defineProperty(window, "matchMedia", {
        configurable: true,
        value: (query: string) => ({
            matches: reduce && query.includes("prefers-reduced-motion"),
            media: query,
            addEventListener: () => undefined,
            removeEventListener: () => undefined,
            addListener: () => undefined,
            removeListener: () => undefined,
        }),
    });
}

beforeAll(async () => {
    await loadEnglish();
    localStorage.setItem("schneiders_language", "en");
    MotionGlobalConfig.skipAnimations = true;
    // jsdom has no media playback.
    vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(() => Promise.resolve());
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => undefined);
});
beforeEach(() => askForLessMotion(true));
afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

function renderIntro() {
    const onContinue = vi.fn();
    render(
        <LanguageProvider>
            <GuideIntro onContinue={onContinue} />
        </LanguageProvider>,
    );
    return { onContinue };
}

/** A clip's length in ms, from its mp4 movie header (mvhd: version, flags, then times, timescale and duration). */
function clipMs(name: string): number {
    const file = readFileSync(resolve(__dirname, "../../public/onboarding", `${name}.mp4`));
    const at = file.indexOf("mvhd");
    const wide = file[at + 4] === 1;
    const timescale = file.readUInt32BE(at + (wide ? 24 : 16));
    const duration = wide ? Number(file.readBigUInt64BE(at + 28)) : file.readUInt32BE(at + 20);
    return (duration / timescale) * 1000;
}

/** A title's words, as read: they are joined by no-break spaces so each word can move on its own. */
const read = (el: HTMLElement): string => (el.textContent ?? "").replace(/\u00a0/g, " ");

const next = (): void => {
    fireEvent.click(screen.getByTestId("merchant-guide-intro-next"));
};

describe("GuideIntro: Fermi's own film before the app (Ali, 16 Dec: show, not tell)", () => {
    it("opens on the old day, with the hours it costs a middle shop", () => {
        renderIntro();
        expect(screen.getByTestId("merchant-guide-intro-old")).toBeTruthy();
        expect(screen.getByTestId("intro-old-clock").textContent).toContain("5:25");
        expect(read(screen.getByRole("heading"))).toBe("This is your day today");
    });

    it("walks the six chapters in order, and back", async () => {
        renderIntro();
        for (const chapter of INTRO_CHAPTERS.slice(1)) {
            next();
            expect(await screen.findByTestId(`merchant-guide-intro-${chapter.id}`)).toBeTruthy();
        }
        expect(screen.queryByTestId("merchant-guide-intro-next")).toBeNull();
        fireEvent.click(screen.getByTestId("merchant-guide-intro-back"));
        expect(await screen.findByTestId("merchant-guide-intro-road")).toBeTruthy();
    });

    it("shows the app itself rising in the magic chapter, and the order reaching the door", async () => {
        renderIntro();
        next();
        expect(await screen.findByTestId("example-orders")).toBeTruthy();
        // Three real order cards, newest first.
        expect(screen.getAllByTestId("order-card").map((c) => c.dataset.id)).toEqual(["1045", "1044", "1043"]);
        next();
        next();
        next();
        expect(await screen.findByTestId("intro-road-tracker")).toBeTruthy();
        expect(screen.getByText("Delivered")).toBeTruthy();
    });

    it("orders in the night at the minute the morning's first notice shows", async () => {
        renderIntro();
        next();
        next();
        await screen.findByTestId("merchant-guide-intro-night");
        expect(read(screen.getByRole("heading"))).toBe("While you sleep, your shop sells");
        expect(screen.getByTestId("intro-night-clock").textContent).toBe("2:14 am");
        next();
        await screen.findByTestId("merchant-guide-intro-shop");
        expect(screen.getAllByText("2:14 am")).toHaveLength(1);
    });

    it("has every chapter's film on disk: the clip, its first frame and its last", () => {
        for (const chapter of INTRO_CHAPTERS) {
            const name = chapter.id === "shop" ? DEFAULT_SHOP_FILM : chapter.id;
            for (const file of [`${name}.mp4`, `${name}.jpg`, `${name}-end.jpg`]) {
                expect(existsSync(resolve(__dirname, "../../public/onboarding", file)), file).toBe(true);
            }
        }
    });

    it("lets each clip play to its end at its own speed before the next chapter begins", () => {
        const films: Record<string, string[]> = {
            old: ["old"],
            night: ["night"],
            shop: ["perfume", "clothing", "beauty", "electronics"].map((kind) => shopFilmFor([kind])),
            road: ["road"],
        };
        for (const [id, names] of Object.entries(films)) {
            const chapter = INTRO_CHAPTERS.find((c) => c.id === id);
            for (const name of names) {
                expect(chapter?.ms ?? 0, name).toBeGreaterThanOrEqual(clipMs(name));
            }
        }
    });

    it("says one line a chapter: one heading and no paragraph", async () => {
        renderIntro();
        for (const chapter of INTRO_CHAPTERS) {
            await screen.findByTestId(`merchant-guide-intro-${chapter.id}`);
            expect(screen.getAllByRole("heading")).toHaveLength(1);
            expect(document.querySelectorAll("p")).toHaveLength(0);
            if (chapter.id !== "dusk") next();
        }
    });

    it("asks first, then runs up to the hours for their own orders", async () => {
        renderIntro();
        fireEvent.click(screen.getByTestId("merchant-guide-intro-skip"));
        await screen.findByTestId("merchant-guide-intro-dusk");
        expect(read(screen.getByRole("heading"))).toBe("Your orders a day?");
        expect(screen.queryByTestId("intro-hours")).toBeNull();
        fireEvent.click(screen.getByTestId("merchant-guide-orders-10_30"));
        await waitFor(() => expect(screen.getByTestId("intro-hours").textContent).toBe("5"));
        fireEvent.click(screen.getByTestId("merchant-guide-orders-30_plus"));
        await waitFor(() => expect(screen.getByTestId("intro-hours").textContent).toBe("9"));
        expect(screen.getByTestId("merchant-guide-orders-30_plus").getAttribute("aria-checked")).toBe("true");
    });

    it("promises no hours to someone who is only starting", async () => {
        renderIntro();
        fireEvent.click(screen.getByTestId("merchant-guide-intro-skip"));
        await screen.findByTestId("merchant-guide-intro-dusk");
        fireEvent.click(screen.getByTestId("merchant-guide-orders-starting"));
        await waitFor(() => expect(read(screen.getByRole("heading"))).toBe("Your shop sells while you sleep"));
        expect(screen.queryByTestId("intro-hours")).toBeNull();
    });

    it("hands on their answer, or none when they skip it", async () => {
        const first = renderIntro();
        fireEvent.click(screen.getByTestId("merchant-guide-intro-skip"));
        await screen.findByTestId("merchant-guide-intro-dusk");
        fireEvent.click(screen.getByTestId("merchant-guide-orders-1_10"));
        fireEvent.click(screen.getByTestId("merchant-guide-value-continue"));
        expect(first.onContinue).toHaveBeenCalledWith("1_10");
        cleanup();

        const second = renderIntro();
        fireEvent.click(screen.getByTestId("merchant-guide-intro-skip"));
        await screen.findByTestId("merchant-guide-intro-dusk");
        fireEvent.click(screen.getByTestId("merchant-guide-value-continue"));
        expect(second.onContinue).toHaveBeenCalledWith(null);
    });

    it("plays by itself like a story when motion is on, and holds still when it is off", async () => {
        askForLessMotion(false);
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
        renderIntro();
        act(() => {
            vi.advanceTimersByTime(INTRO_CHAPTERS[0].ms + 100);
        });
        vi.useRealTimers();
        expect(await screen.findByTestId("merchant-guide-intro-magic")).toBeTruthy();
        cleanup();

        askForLessMotion(true);
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
        renderIntro();
        act(() => {
            vi.advanceTimersByTime(INTRO_CHAPTERS[0].ms * 2);
        });
        vi.useRealTimers();
        expect(screen.getByTestId("merchant-guide-intro-old")).toBeTruthy();
    });

    it("has every word in both languages", () => {
        const keys = [
            ...INTRO_CHAPTERS.filter((c) => c.id !== "dusk").map((c) => `guide.intro.${c.id}.title`),
            "guide.intro.old.clock",
            "guide.intro.magic.page",
            ...["all", "new", "confirmed", "courier", "delivered"].map((id) => `guide.intro.chip.${id}`),
            "guide.intro.shop.at",
            "guide.intro.dusk.hours",
            "guide.intro.dusk.back",
            "guide.intro.skip",
            "guide.value.ask",
        ];
        for (const key of keys) {
            expect(en[key], `en ${key}`).toBeTruthy();
            expect(ar[key], `ar ${key}`).toBeTruthy();
        }
    });
});
