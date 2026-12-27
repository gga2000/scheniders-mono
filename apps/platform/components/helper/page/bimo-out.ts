import { TICK } from "@/lib/helper/bimo/liquid";
import { PageBimo } from "@/lib/helper/bimo/page/bimo";
import { Life, type News } from "@/lib/helper/bimo/page/life";
import type { Saying } from "@/lib/helper/bimo/page/tunes";
import { isInView } from "@/lib/helper/bimo/page/world";
import { pageBrushFor } from "./paint-on-page";
import { PageReader } from "./read-page";

/** The place he is drawn on, and the area on him that can be pressed and pulled: both lie in the corner of the page, are marked `data-bimo`, and go where he goes. */
type Parts = { root: HTMLElement; canvas: HTMLCanvasElement; touch: HTMLElement; home: () => Element | null };
type Told = {
    /** Pressed. */
    onPress: () => void;
    /** He sings something, higher by so many half tones. */
    onSay: (what: Saying, higher?: number) => void;
    /** Someone put him back into his button, and he is in it now. */
    onHome: () => void;
    /** His button is empty, or he is back in it. */
    onAway: (away: boolean) => void;
};
export type BimoOut = {
    readonly life: Life;
    hears: (news: News) => void;
    looksFor: (open: boolean, found: number | null) => void;
    /** Up and away, because his panel opens or he is asked to stay in. */
    leaves: () => void;
    /** Out of his button again, in so many seconds. */
    comes: (after: number) => void;
    /** Whether anything of him is about to move. */
    readonly isBusy: boolean;
    /** The orders whose cards can be seen right now. */
    readonly shown: string[];
    /** Milliseconds since the merchant pressed something, or a key. */
    readonly sincePress: number;
    end: () => void;
};

/** Nearer than this he follows the pointer with his eyes. */
const SEES = 320;
/** Pulled further than this it is not a press any more. */
const PULLED = 5;
/** Seconds between two looks at a page that keeps changing. And at one that does not: something may float over it now, or nothing any more. */
const LOOKS_EVERY = 0.12;
const LOOKS_AGAIN = 1;
/** After a longer rest he goes on as if it had been this long. */
const LONGEST = 8;
/** A rest shorter than this is not worth a timer. */
const SHORT = 0.05;
/** The size of the area on him. */
const TOUCH = { width: 46, height: 52 };
/** Seconds between two moves of it while the pointer is somewhere else. */
const FOLLOWS_EVERY = 0.2;

/** A window over the page dims it: nobody looks at him then. */
const isCovered = () => document.body.hasAttribute("data-scroll-locked") && document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]') !== null;

/**
 * Lets Bimo out on the page: reads it for him, passes on what the merchant does,
 * and draws him. It draws only while something of him moves; between two moves a
 * timer waits, and while nobody can see him nothing runs. Null where the browser
 * can't draw him.
 */
export function letBimoOut({ root, canvas, touch, home }: Parts, { onPress, onSay, onHome, onAway }: Told, { greets = false, after = 1.2 } = {}): BimoOut | null {
    const brush = pageBrushFor(canvas);
    if (!brush) return null;
    const bimo = new PageBimo(document.documentElement.lang === "ar");
    bimo.say = onSay;
    const life = new Life(bimo, greets);
    let [frame, timer, last, readAt, pressedAt] = [0, 0, 0, -Infinity, -Infinity];
    let [away, putBack] = [false, false];
    /** Where the corner of `root` is on the whole page, and how big it is. */
    let corner = { x: 0, y: 0 };
    let size = { width: 0, height: 0 };
    let pointer = { x: -Infinity, y: -Infinity };
    let followedAt = -Infinity;
    let held: { x: number; y: number; pulled: boolean } | null = null;

    const isPaused = () => document.hidden || (bimo.ledge !== null && isCovered());
    const wake = () => {
        if (frame || isPaused()) return;
        window.clearTimeout(timer);
        frame = requestAnimationFrame(draw);
    };
    const reader = new PageReader(root, wake);

    const look = (now: number) => {
        // Cards that slide say so once, and then move without a word.
        const slides = root.querySelector("[data-rows-shifting]") !== null;
        if (!slides && now - readAt < (reader.changed ? LOOKS_EVERY : LOOKS_AGAIN) * 1000) return;
        readAt = now;
        bimo.see(reader.read());
        const { x, y } = reader.corner;
        corner = { x: x + window.scrollX, y: y + window.scrollY };
        size = { width: root.clientWidth, height: root.offsetHeight };
        const button = home()?.getBoundingClientRect();
        life.home = button ? { x: (button.left + button.right) / 2 - x, y: button.bottom - y } : null;
    };
    /** The time since the last frame passes. True when something may look different. */
    const goOn = (now: number): boolean => {
        const passed = last ? Math.min((now - last) / 1000, LONGEST) : TICK;
        last = now;
        // Frames of a screen that shows 60 a second come a little early or late: each is one tick.
        return life.step(Math.abs(passed - TICK) < 0.003 ? TICK : passed);
    };
    const goesAway = (isAway: boolean) => {
        if (isAway === away) return;
        away = isAway;
        onAway(away);
        if (!away && putBack) onHome();
        putBack = false;
    };
    /** The area goes where he is, in whole pixels: he never stands quite still. */
    const follow = () => {
        const { x, y } = bimo.rig.middle;
        followedAt = life.clock;
        const isThere = bimo.out && (bimo.ledge !== null || bimo.hand !== null);
        touch.style.visibility = isThere ? "" : "hidden";
        const place = (middle: number, long: number, most: number) => `${Math.round(Math.min(middle - long / 2, most - long))}px`;
        if (isThere) touch.style.transform = `translate(${place(x, TOUCH.width, size.width)},${place(y, TOUCH.height, size.height)})`;
    };
    const paint = () => {
        brush.paint(bimo, document.documentElement.classList.contains("dark"), size);
        const { x, y } = bimo.rig.middle;
        // Every move of it costs the browser a look at the whole page.
        if (Math.hypot(pointer.x - x, pointer.y - y) < SEES || life.clock - followedAt >= FOLLOWS_EVERY) follow();
        goesAway(life.isOut);
    };
    const draw = (now: number) => {
        frame = 0;
        if (isPaused()) return;
        look(now);
        if (goOn(now)) paint();
        const rests = reader.changed ? 0 : life.rests;
        if (rests < SHORT) {
            frame = requestAnimationFrame(draw);
            return;
        }
        follow();
        if (rests < Infinity) timer = window.setTimeout(wake, rests * 1000);
    };

    /** An event comes between two frames, maybe long after the last one. */
    const now = () => {
        if (frame === 0 && last > 0 && !isPaused()) goOn(performance.now());
    };
    const at = (event: PointerEvent) => ({ x: event.clientX + window.scrollX - corner.x, y: event.clientY + window.scrollY - corner.y });

    const page = new AbortController();
    const quietly = { passive: true, signal: page.signal } as const;
    window.addEventListener(
        "pointermove",
        (event) => {
            pointer = at(event);
            if (held?.pulled) return;
            now();
            const wasAsleep = life.isAsleep;
            const { x, y } = pointer;
            life.points(x, y);
            const { x: bx, y: by } = bimo.rig.middle;
            if (wasAsleep || Math.hypot(x - bx, y - by) < SEES) wake();
        },
        quietly,
    );
    window.addEventListener(
        "pointerdown",
        (event) => {
            now();
            pressedAt = performance.now();
            life.works(event.target === touch ? undefined : at(event));
            wake();
        },
        { ...quietly, capture: true },
    );
    window.addEventListener(
        "keydown",
        () => {
            now();
            pressedAt = performance.now();
            life.types();
            wake();
        },
        { ...quietly, capture: true },
    );
    window.addEventListener(
        "scroll",
        () => {
            now();
            life.scrolls();
            wake();
        },
        quietly,
    );

    touch.addEventListener(
        "pointerdown",
        (event) => {
            if (event.button !== 0) return;
            // No text gets selected, and no card under him is pressed.
            event.preventDefault();
            event.stopPropagation();
            touch.setPointerCapture(event.pointerId);
            held = { x: event.clientX, y: event.clientY, pulled: false };
        },
        { signal: page.signal },
    );
    touch.addEventListener(
        "pointermove",
        (event) => {
            if (!held || (!held.pulled && Math.hypot(event.clientX - held.x, event.clientY - held.y) < PULLED)) return;
            const { x, y } = at(event);
            if (held.pulled) life.drag(x, y);
            else life.grab(x, y);
            held.pulled = true;
            touch.style.cursor = "grabbing";
            wake();
        },
        quietly,
    );
    const letGo = () => {
        const pulled = held?.pulled;
        held = null;
        touch.style.cursor = "";
        if (pulled && life.letGo()) putBack = true;
        wake();
        return pulled;
    };
    touch.addEventListener(
        "pointerup",
        () => {
            if (!held || letGo()) return;
            onSay("name");
            onPress();
        },
        quietly,
    );
    touch.addEventListener("lostpointercapture", () => void (held && letGo()), quietly);
    touch.addEventListener("click", (event) => event.stopPropagation(), { signal: page.signal });

    /** The page can be seen again, or has another colour. No time has passed for him. */
    const goesOn = () => {
        last = 0;
        wake();
        if (frame === 0 && !document.hidden) paint();
    };
    document.addEventListener("visibilitychange", goesOn, quietly);
    const covers = new MutationObserver(goesOn);
    covers.observe(document.body, { attributes: true, attributeFilter: ["data-scroll-locked"] });
    covers.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

    life.comes(after);
    wake();
    return {
        life,
        get isBusy() {
            return frame !== 0;
        },
        get shown() {
            const { ledges } = bimo.world;
            return ledges.filter((ledge) => ledge.kind === "card" && isInView(bimo.world, ledge)).map(({ id }) => id);
        },
        get sincePress() {
            return performance.now() - pressedAt;
        },
        hears(news) {
            now();
            life.hears(news);
            wake();
        },
        looksFor(open, found) {
            now();
            life.looksFor(open, found);
            wake();
        },
        leaves() {
            life.goes();
            wake();
        },
        comes(later) {
            now();
            life.comes(later);
            wake();
        },
        end() {
            page.abort();
            reader.end();
            covers.disconnect();
            cancelAnimationFrame(frame);
            window.clearTimeout(timer);
            brush.end();
            touch.style.visibility = "hidden";
            goesAway(false);
        },
    };
}
