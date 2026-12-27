import { describe, expect, it } from "vitest";
import { TICK } from "../liquid";
import { PageBimo, type Doing } from "./bimo";
import { hangs, purrs, wakes } from "./hand";
import { Life, type News } from "./life";
import { ANSWERS } from "./orders";
import { PLAYS } from "./plays";
import { BODY_PIECES, emptyPageDrawing, type PageDrawing } from "./rig";
import * as ways from "./ways";
import { closest, headroom, HALF, hopBetween, isClear, isIn, ledgeUnder, rooms, routeTo, STANDS, type Box, type Ledge, type World } from "./world";

/** The last pieces of his body are drops that fly off him. */
const DROPS = BODY_PIECES - 6;

const luckOf = (seed: number) => {
    let at = seed;
    return () => (at = (at * 16807) % 2147483647) / 2147483647;
};
const card = (id: string, top: number, more: Partial<Ledge> = {}): Ledge => ({ id, kind: "card", left: 0, right: 1338, top, bottom: top + 150, ...more });
const pageOf = (ledges: Ledge[], things: Box[] = []): World => ({ ledges, things, view: { left: -100, top: -600, right: 1500, bottom: 1400 } });

/** The Orders page at 1490 x 860, as components/helper/page/read-page.ts read it: boxes only, scrolled down by `scrolled`. */
function ordersPage(scrolled = 0, orders = 14): World {
    const box = ([left, top, right, bottom]: readonly number[], x = 0, y = 0): Box => ({ left: left + x, top: top + y, right: right + x, bottom: bottom + y });
    const bars = [[72, 32, 219, 82], [235, 32, 392, 82], [32, 110, 318, 194], [386, 110, 661, 194], [729, 110, 993, 194], [1005, 110, 1101, 194], [1113, 110, 1370, 194]];
    const inBars = [[32, 45, 56, 69], [81, 41, 113, 73], [125, 42, 152, 71], [158, 53, 198, 68], [244, 41, 344, 73], [353, 41, 385, 73], [41, 120, 309, 182], [395, 120, 652, 186], [738, 120, 984, 182], [1014, 120, 1092, 182], [1122, 120, 1361, 184], [56, 242, 1346, 292], [56, 328, 224, 369], [228, 328, 343, 368], [351, 328, 499, 368], [507, 328, 624, 368], [632, 328, 788, 368], [796, 328, 925, 368], [933, 328, 1084, 368], [1092, 328, 1219, 368], [1227, 329, 1318, 367]];
    const inCard = [[20, 67, 36, 83], [56, 22, 72, 38], [80, 19, 141, 39], [153, 16, 181, 44], [56, 50, 168, 76], [172, 53, 192, 73], [56, 82, 115, 110], [121, 84, 176, 108], [182, 84, 206, 108], [56, 117, 88, 132], [96, 117, 107, 132], [107, 117, 140, 132], [148, 116, 237, 135], [339, 37, 387, 85], [399, 46, 532, 76], [339, 96, 353, 110], [359, 94, 464, 113], [780, 40, 811, 59], [819, 39, 841, 61], [768, 68, 811, 85], [821, 67, 839, 85], [764, 94, 780, 109], [780, 94, 811, 109], [821, 93, 839, 111], [940, 44, 1007, 58], [896, 62, 930, 88], [930, 62, 1007, 88], [890, 94, 902, 106], [906, 92, 938, 106], [938, 92, 1007, 106], [1286, 16, 1322, 40], [1040, 51, 1322, 131]];
    const cards = Array.from({ length: orders }, (_, i) => ({ ...box([32, 420, 1370, 570], 0, 163 * i), id: `order-${i}`, kind: "card" as const, poles: [354.5, 680.5, 1055.5] }));
    return {
        ledges: [...bars.map((bar, i) => ({ ...box(bar), id: `bar-${i}`, kind: "bar" as const })), { ...box([32, 218, 1370, 396]), id: "panel", kind: "panel" }, ...cards],
        things: [...inBars.map((thing) => box(thing)), ...cards.flatMap(({ left, top }) => inCard.map((thing) => box(thing, left, top)))],
        view: { left: 0, top: scrolled, right: 1402, bottom: scrolled + 774 },
    };
}

/** What each piece of his body covers. */
function covers({ boxes, shapes, from, to }: PageDrawing, pieces = BODY_PIECES): (Box | null)[] {
    return Array.from({ length: pieces }, (_, i) => {
        const [x, y, halfW, halfH] = boxes.slice(i * 4);
        const [r, bend, cos, sin] = shapes.slice(i * 4);
        if (r <= 0.4) return null;
        // A bent stroke goes round a circle.
        const angle = Math.min(halfW * Math.abs(bend), Math.PI);
        const [w, h] = angle < 0.01 ? [halfW, halfH] : [Math.sin(Math.min(angle, Math.PI / 2)) / Math.abs(bend), (1 - Math.cos(angle)) / 2 / Math.abs(bend)];
        const [wide, high] = [Math.abs(w * cos) + Math.abs(h * sin) + r, Math.abs(w * sin) + Math.abs(h * cos) + r];
        const box = { left: x - wide, right: x + wide, top: Math.max(from, y - high), bottom: Math.min(to, y + high) };
        return box.bottom > box.top ? box : null;
    });
}
/** How deep one box is in another. */
const overlap = (a: Box, b: Box) => Math.min(Math.min(a.right, b.right) - Math.max(a.left, b.left), Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));

/** Bimo on the first edge of a world, about to do something. `each` sees him after every tick. */
function lets(world: World, x: number, doing: (b: PageBimo) => Doing, each: (b: PageBimo) => void = () => {}, { seed = 7, most = 30 } = {}): PageBimo {
    const b = new PageBimo(true, seed, luckOf(seed * 971 + 3));
    b.see(world);
    b.stand({ ledge: world.ledges[0], x });
    b.start(() => doing(b));
    for (let t = 0; t < most && (t === 0 || b.busy); t += TICK) {
        b.step(TICK);
        each(b);
    }
    return b;
}

describe("the page as he sees it", () => {
    const one = card("a", 200);
    const word = { left: 400, right: 500, top: 170, bottom: 190 };

    it("knows how much is free over an edge", () => {
        expect(headroom(pageOf([one], [word]), one, 380, 420)).toBe(10);
        expect(headroom(pageOf([one], [word]), one, 520, 560)).toBe(160);
    });
    it("leaves so much room around his feet that he covers no word", () => {
        const free = rooms(pageOf([one], [word]), one, [30, 20, 46, 0]);
        expect(free).toEqual([[38, 380], [530, 1310]]);
        expect(isIn(free, 390)).toBe(false);
        expect(closest(free, 390)).toBe(380);
    });
    it("does not stop where he can't even turn round", () => {
        const next = { left: 545, right: 600, top: 170, bottom: 190 };
        expect(rooms(pageOf([one], [word, next]), one, [20, 20, 46, 0]).some(([from]) => from > 500 && from < 600)).toBe(false);
    });
    it("only takes an edge that shows, with all of him on it", () => {
        const world = { ...pageOf([one]), view: { left: 0, top: 170, right: 1400, bottom: 900 } };
        expect(rooms(world, one, [20, 20, 46, 0])).toEqual([]);
        expect(rooms(world, one, [20, 20, 28, 0])).not.toEqual([]);
    });
    it("lets him lean out only over an end with nothing past it", () => {
        expect(rooms(pageOf([one]), one, "end")).toEqual([[11, 11], [1327, 1327]]);
        expect(rooms(pageOf([one], [{ left: 1350, right: 1400, top: 150, bottom: 170 }]), one, "end")).toEqual([[11, 11]]);
    });
    it("finds a free way in front of a card, and goes behind it when there is none", () => {
        const under = card("b", 363);
        expect(hopBetween(pageOf([one, under], [word]), one, under, 300)).toMatchObject({ how: "down", from: 300 });
        const wall = { left: 0, right: 1338, top: 260, bottom: 280 };
        expect(hopBetween(pageOf([one, under], [wall]), one, under, 300)).toMatchObject({ how: "behind" });
    });
    it("jumps off the end of a box, where the one under it goes on", () => {
        const [box, words] = [card("box", 100, { kind: "bar", left: 100, right: 380, bottom: 184 }), { left: 110, right: 370, top: 110, bottom: 172 }];
        const under = card("under", 208, { kind: "panel" });
        const down = hopBetween(pageOf([box, under], [words]), box, under, 350);
        expect(down).toMatchObject({ how: "hop" });
        expect(down?.to.x).toBeGreaterThan(box.right + HALF);
        // Not where the next box in the row begins right after it.
        const next = card("next", 100, { kind: "bar", left: 392, right: 700, bottom: 184 });
        expect(hopBetween(pageOf([box, next, under], [words]), box, under, 350)?.to.x).toBeLessThan(box.left);
    });
    it("looks along the way of a hop before he goes", () => {
        const [box, next] = [card("box", 100, { kind: "bar", right: 180, bottom: 150 }), card("next", 100, { kind: "bar", left: 196, right: 400, bottom: 150 })];
        const over = (top: number) => ({ left: 170, right: 206, top, bottom: top + 30 });
        expect(hopBetween(pageOf([box, next]), box, next, 100)).toMatchObject({ how: "hop", to: { ledge: next } });
        // A button between both, right where he flies, and the same one far over it.
        expect(hopBetween(pageOf([box, next], [over(64)]), box, next, 100)).toBeNull();
        expect(hopBetween(pageOf([box, next], [over(-60)]), box, next, 100)).toMatchObject({ how: "hop" });
    });
    it("gets from every box of the page to every other one", () => {
        const wide = ordersPage();
        // A narrow window: the toolbar leaves no gap, and nobody can stand on the panel under it.
        const lefts = [32, 330, 617, 795, 903];
        const bars = wide.ledges.filter(({ kind, top }) => kind === "bar" && top > 100).map((bar, i) => ({ ...bar, left: lefts[i], right: (lefts[i + 1] ?? 1172) - 12 }));
        const narrow: World = {
            ledges: [...wide.ledges.filter(({ kind, top }) => kind !== "bar" || top < 100), ...bars].map((ledge) => ({ ...ledge, right: Math.min(ledge.right, 1160) })),
            things: [...wide.things.filter(({ top }) => top < 100 || top > 200), ...bars.map(({ left, right }) => ({ left: left + 9, top: 120, right: right - 9, bottom: 186 }))],
            view: { left: 0, top: 0, right: 1192, bottom: 674 },
        };
        for (const world of [wide, narrow]) {
            const stand = world.ledges.flatMap((ledge) => {
                const x = ledge.top <= world.view.bottom - 8 ? closest(rooms(world, ledge, [HALF, HALF, STANDS, 0]), 700) : null;
                return x === null ? [] : [{ ledge, x }];
            });
            expect(stand.length).toBeGreaterThan(5);
            for (const from of stand) for (const { ledge } of stand) expect(routeTo(world, from, ledge), `${from.ledge.id} to ${ledge.id}`).not.toBeNull();
        }
    });
    it("goes from edge to edge, one after the other", () => {
        const world = pageOf([one, card("b", 363), card("c", 526)]);
        expect(routeTo(world, { ledge: one, x: 300 }, world.ledges[2])?.map(({ to }) => to.ledge.id)).toEqual(["b", "c"]);
        expect(ledgeUnder(world, 300, 210)?.id).toBe("b");
    });
});

describe("his body", () => {
    it("keeps a foot that stands exactly where it is", () => {
        for (const speed of [58, 110, 190]) {
            let before: { x: number; swing: number }[] = [];
            lets(
                pageOf([card("a", 200)]),
                200,
                (b) => b.walk(700, { speed }),
                (b) => {
                    const feet = b.rig["feet"].map(({ x, swing }) => ({ x, swing }));
                    // Legs out, both ticks on the ground.
                    if (b.rig.lift.at > 0.5) feet.forEach((foot, i) => foot.swing < 0 && before[i]?.swing < 0 && expect(Math.abs(foot.x - before[i].x)).toBeLessThan(0.01));
                    before = feet;
                },
            );
        }
    });
    it("gets where he goes, and stops there", () => {
        for (const speed of [58, 190]) {
            const b = lets(pageOf([card("a", 200)]), 200, (b) => b.walk(640, { speed }));
            expect(b.rig.x).toBeCloseTo(640, 0);
        }
    });
    it("gets flat under something low, and never touches it", () => {
        const low = { left: 380, right: 520, top: 150, bottom: 172 };
        lets(
            pageOf([card("a", 200)], [low]),
            200,
            (b) => b.walk(700),
            (b) => {
                const drawing = emptyPageDrawing();
                b.write(drawing);
                for (const box of covers(drawing)) if (box) expect(overlap(box, low)).toBeLessThan(3.5);
            },
        );
    });
    it("falls when what he stands on goes, and stands on what is under it", () => {
        const world = pageOf([card("a", 200), card("b", 363)]);
        const b = lets(world, 300, (b) => b.wait(0.2));
        b.see({ ...world, ledges: [world.ledges[1]] });
        b.step(2);
        expect(b.ledge?.id).toBe("b");
        expect(b.rig.y).toBe(363);
    });
    it("is carried by a card that moves", () => {
        const world = pageOf([card("a", 200)]);
        const b = lets(world, 300, (b) => b.wait(0.2));
        b.see({ ...world, ledges: [card("a", 260)] });
        b.step(TICK);
        expect(b.rig.y).toBe(260);
    });
});

/** Everything he does on the spot, with the room it asks for. */
const ON_THE_SPOT = [...Object.entries(PLAYS), ...Object.entries(ANSWERS)];
/** For these he goes on until something else happens. */
const LASTS = ["searches"];

describe("what he does", () => {
    it.each(ON_THE_SPOT)("%s stays in the room it asks for, and he is on his edge after it", (name, { play, needs }) => {
        for (const seed of [1, 2, 3]) {
            const ledge = card("a", 200);
            const [left, right, over, under] = needs === "end" ? [48, 42, 54, 0] : needs;
            const x = needs === "end" ? ledge.right - 11 : 600;
            // As low as the lowest place where he does it.
            const ceiling = { left: -100, right: 1500, top: 100, bottom: 200 - over };
            const drawing = emptyPageDrawing();
            const out = { left: 0, right: 0, over: 0, under: 0 };
            const b = lets(
                pageOf([ledge], [ceiling]),
                x,
                play,
                (b) => {
                    b.write(drawing);
                    expect(drawing.boxes.every(Number.isFinite) && drawing.shapes.every(Number.isFinite)).toBe(true);
                    for (const box of covers(drawing, DROPS)) {
                        if (!box) continue;
                        out.left = Math.max(out.left, x - box.left);
                        out.right = Math.max(out.right, box.right - x);
                        out.over = Math.max(out.over, 200 - box.top);
                        out.under = Math.max(out.under, box.bottom - 200);
                    }
                },
                { seed, most: LASTS.includes(name) ? 8 : 40 },
            );
            // What drives along the edge says itself how far: it stops where something is in its way.
            if (name !== "sends") {
                expect.soft(out.left, `${name} to the left`).toBeLessThanOrEqual(left + 2);
                expect.soft(out.right, `${name} to the right`).toBeLessThanOrEqual(right + 2);
            }
            expect.soft(out.over, `${name} over the edge`).toBeLessThanOrEqual(over + 2);
            // Feet and corners of what he holds dip into it a little.
            expect.soft(out.under, `${name} under the edge`).toBeLessThanOrEqual(under + 7);
            if (LASTS.includes(name)) continue;
            expect(b.busy).toBe(false);
            expect(b.ledge?.id).toBe("a");
        }
    });

    const [upper, lower] = [card("a", 200, { poles: [320] }), card("b", 363, { poles: [320] })];
    const GOES: [string, (b: PageBimo) => Doing, "a" | "b"][] = [
        ["drops", (b) => ways.drops(b, { ledge: lower, x: 300 }), "b"],
        ["drips", (b) => ways.drips(b, { ledge: lower, x: 300 }), "b"],
        ["slides", (b) => ways.slides(b, { ledge: lower, x: 300 }, { x: 320, side: 0 }), "b"],
        ["slides on one side", (b) => ways.slides(b, { ledge: lower, x: 300 }, { x: 320, side: -1 }), "b"],
        ["floatsDown", (b) => ways.floatsDown(b, { ledge: lower, x: 300 }), "b"],
        ["goes behind", (b) => ways.behind(b, { ledge: lower, x: 500 }), "b"],
        ["hides", (b) => ways.hides(b), "a"],
        ["rolls", (b) => ways.rolls(b, 480), "a"],
        ["skates", (b) => ways.skates(b, 640), "a"],
    ];
    it.each(GOES)("%s, and he is where he wanted to be", (_, doing, on) => {
        const b = lets(pageOf([upper, lower]), 300, doing);
        expect(b.busy).toBe(false);
        expect(b.ledge?.id).toBe(on);
    });
    const UP: [string, (b: PageBimo) => Doing][] = [
        ["jumps", (b) => ways.jumps(b, { ledge: upper, x: 300 })],
        ["slings", (b) => ways.slings(b, { ledge: upper, x: 300 })],
        ["floatsUp", (b) => ways.floatsUp(b, { ledge: upper, x: 300 })],
        ["climbs", (b) => ways.climbs(b, { ledge: upper, x: 297 }, { x: 320, side: -1 })],
        ["goes behind", (b) => ways.behind(b, { ledge: upper, x: 500 })],
    ];
    it.each(UP)("%s up to the edge over him", (_, doing) => {
        const b = lets(pageOf([lower, upper]), 300, doing);
        expect(b.busy).toBe(false);
        expect(b.ledge?.id).toBe("a");
    });
    it("leaves over the top of the page, and is gone", () => {
        const b = lets(pageOf([upper]), 300, ways.leaves);
        expect(b.out).toBe(false);
    });
    it("hangs from a hand, and lands where it let him go", () => {
        const taken = (b: PageBimo) => {
            b.hand = { x: 420, y: 60 };
            return hangs(b);
        };
        const b = lets(pageOf([upper, lower]), 300, taken, (b) => void (b.hand = b.clock < 1 ? b.hand : null));
        expect(b.ledge?.id).toBe("a");
        expect(Math.abs(b.rig.x - 420)).toBeLessThan(60);
    });
    it("purrs and wakes on the spot", () => {
        for (const doing of [purrs, wakes]) expect(lets(pageOf([upper]), 300, doing).rig.x).toBeCloseTo(300, 0);
    });
});

describe("his life on the Orders page", () => {
    /** Lives for so long, and does not stop at a thing. `each` runs after every tick. */
    function lives(world: World, minutes: number, { seed = 3, each = () => {} }: { seed?: number; each?: (life: Life, second: number) => void } = {}): Life {
        const bimo = new PageBimo(true, seed, luckOf(seed * 971 + 3));
        const life = new Life(bimo);
        bimo.see(world);
        life.home = { x: 1262, y: -24 };
        life.comes(0.2);
        for (let i = 0; i < minutes * 3600; i++) {
            each(life, i * TICK);
            life.step(TICK);
        }
        return life;
    }
    /** Someone is there, and does nothing else. */
    const isThere = (life: Life, second: number) => {
        if (second % 20 < TICK / 2) life.points(2, 2);
    };

    it.each([0, 700])("covers nothing, wherever the page is scrolled to (%i)", (scrolled) => {
        const world = ordersPage(scrolled);
        const drawing = emptyPageDrawing();
        const lit = { stands: 0, all: 0 };
        const life = lives(world, 6, {
            each: (life, second) => {
                isThere(life, second);
                const { bimo } = life;
                if (!bimo.out) return;
                bimo.write(drawing);
                lit.all++;
                if (!bimo.busy) lit.stands++;
                for (const box of covers(drawing, DROPS)) {
                    if (!box) continue;
                    for (const thing of world.things) {
                        const deep = overlap(box, thing);
                        // On the way past something he may brush it. He never lies on it.
                        if (deep > 5) expect.fail(`covers ${JSON.stringify(thing)} by ${deep.toFixed(1)} at ${second.toFixed(1)} s`);
                    }
                }
            },
        });
        expect(life.bimo.out).toBe(true);
        // Alive: most of the time he does something, but not all of it.
        expect(lit.stands / lit.all).toBeGreaterThan(0.1);
        expect(lit.stands / lit.all).toBeLessThan(0.6);
    });

    it("plays small while the merchant works", () => {
        const loud: string[] = [];
        const world = ordersPage(700);
        lives(world, 4, {
            each: (life, second) => {
                if (second % 2 < TICK / 2) life.works();
                const played = life["played"].at(-1);
                if (played && !("quiet" in PLAYS[played])) loud.push(played);
            },
        });
        expect(loud).toEqual([]);
    });

    it("does nothing new while the merchant types", () => {
        const world = ordersPage(700);
        let begins = 0;
        const life = lives(world, 1, {
            each: (life, second) => {
                if (second < 20) return;
                if (second % 1 < TICK / 2) life.types();
                if (second > 32 && life.bimo.busy) begins++;
            },
        });
        expect(begins).toBe(0);
        expect(life.bimo.out).toBe(true);
    });

    it("sleeps when nobody comes, is a picture after a while, and wakes when somebody does", () => {
        const life = lives(ordersPage(700), 3);
        expect(life.isAsleep).toBe(true);
        expect(life.rests).toBe(Infinity);
        life.points(300, 900);
        life.step(0.2);
        expect(life.isAsleep).toBe(false);
        expect(life.rests).toBe(0);
    });

    it("rests between two things he does, so that nothing is drawn then", () => {
        let rests = 0;
        lives(ordersPage(700), 2, {
            each: (life, second) => {
                isThere(life, second);
                if (life.rests > 0.05) rests++;
            },
        });
        expect(rests).toBeGreaterThan(60);
    });

    it("comes back where the merchant scrolled to", () => {
        const [top, down] = [ordersPage(0), ordersPage(900)];
        const life = lives(top, 0.3, { each: isThere });
        life.scrolls();
        life.bimo.see(down);
        for (let i = 0; i < 60 * 4; i++) life.step(TICK);
        const { bimo } = life;
        expect(bimo.out).toBe(true);
        expect(bimo.rig.y).toBeGreaterThan(down.view.top);
        expect(bimo.rig.y).toBeLessThan(down.view.bottom + 1);
    });

    const NEWS: News[] = [{ what: "new", ledge: "order-6" }, { what: "confirmed" }, { what: "sent" }, { what: "paid" }, { what: "lost" }, { what: "unanswered" }, { what: "cleared" }, { what: "late", ledge: "order-6" }];
    it.each(NEWS)("answers at once when he hears: $what", (news) => {
        const world = ordersPage(700);
        const life = lives(world, 0.2, { each: isThere });
        life.hears(news);
        const seen: (string | null)[] = [];
        for (let i = 0; i < 60 * 9; i++) {
            life.step(TICK);
            seen.push(life["answering"]);
        }
        expect(seen).toContain(news.what);
        expect(life["news"]).toEqual([]);
    });
    it("goes to the order a new one is, and plants his flag there", () => {
        const life = lives(ordersPage(700), 0.2, { each: isThere });
        life.hears({ what: "new", ledge: "order-6" });
        const stood = new Set<string | undefined>();
        for (let i = 0; i < 60 * 9; i++) {
            life.step(TICK);
            if (life["answering"] === "new") stood.add(life.bimo.ledge?.id);
        }
        expect(stood).toContain("order-6");
    });
    it("waits for the card of a new order, which comes a moment after the news", () => {
        const after = ordersPage(700);
        const before = { ...after, ledges: after.ledges.filter(({ id }) => id !== "order-4") };
        const life = lives(before, 0.2, { each: isThere });
        life.hears({ what: "new", ledge: "order-4" });
        const stood = new Set<string | undefined>();
        for (let i = 0; i < 60 * 9; i++) {
            if (i === 30) life.bimo.see(after);
            life.step(TICK);
            if (life["answering"] === "new") stood.add(life.bimo.ledge?.id);
        }
        expect(stood).toContain("order-4");
    });
    it("is glad about a new order even where its card does not show", () => {
        const life = lives(ordersPage(700), 0.2, { each: isThere });
        life.hears({ what: "new", ledge: "further-up" });
        const answered: boolean[] = [];
        for (let i = 0; i < 60 * 3; i++) {
            life.step(TICK);
            answered.push(life["answering"] === "new");
        }
        expect(answered).toContain(true);
    });
    it("gets more and more into it, stamp after stamp", () => {
        const life = lives(ordersPage(700), 0.2, { each: isThere });
        for (const count of [1, 2, 3]) {
            life.hears({ what: "confirmed" });
            for (let i = 0; i < 60; i++) life.step(TICK);
            expect(life["series"].count).toBe(count);
        }
        for (let i = 0; i < 60 * 20; i++) life.step(TICK);
        life.hears({ what: "confirmed" });
        expect(life["series"].count).toBe(1);
    });

    it("holds his glass up for as long as the merchant looks for something", () => {
        const life = lives(ordersPage(700), 0.2, { each: isThere });
        life.looksFor(true);
        for (let i = 0; i < 60 * 4; i++) life.step(TICK);
        expect(life["searching"]).toBe(true);
        life.looksFor(false, 3);
        for (let i = 0; i < 60 * 4; i++) life.step(TICK);
        expect(life["searching"]).toBe(false);
    });

    it("stays where he was put: in his button, and deaf to everything until he is asked out", () => {
        const life = lives(ordersPage(700), 0.2, { each: isThere });
        life.goes();
        for (let i = 0; i < 90; i++) life.step(TICK);
        expect(life.isOut).toBe(false);
        life.hears({ what: "new", ledge: "order-6" });
        life.looksFor(true);
        expect(life.rests).toBe(Infinity);
        life.comes(0.5);
        for (let i = 0; i < 90; i++) life.step(TICK);
        expect(life.isOut).toBe(true);
    });
    it("goes home when someone lets go of him over his button", () => {
        const world = ordersPage(0);
        const life = lives(world, 0.2, { each: isThere });
        const { middle } = life.bimo.rig;
        expect(life.isOn(middle.x, middle.y)).toBe(true);
        life.grab(middle.x, middle.y);
        for (let i = 0; i < 30; i++) life.step(TICK);
        life.drag(1262, -40);
        for (let i = 0; i < 30; i++) life.step(TICK);
        expect(life.letGo()).toBe(true);
        for (let i = 0; i < 60; i++) life.step(TICK);
        expect(life.isOut).toBe(false);
    });
    it("comes out of his button the first time, when there is a free way down", () => {
        const world = ordersPage(0);
        const bimo = new PageBimo(true, 5, luckOf(5));
        const life = new Life(bimo);
        bimo.see(world);
        // Over the free middle of the first row of the toolbar.
        life.home = { x: 700, y: 4 };
        life.comes(0.1);
        life.step(0.3);
        expect(bimo.out).toBe(true);
        expect(bimo.rig.x).toBeCloseTo(700, 0);
    });
});

describe("the room he takes", () => {
    it("is what he really takes when he stands", () => {
        const drawing = emptyPageDrawing();
        const b = lets(pageOf([card("a", 200)]), 300, function* (b) {
            b.rig.legs.to(1);
            b.rig.lift.to(1);
            yield* b.wait(1);
            b.write(drawing);
        });
        expect(isClear(b.world, { left: 0, right: 1, top: 0, bottom: 1 })).toBe(true);
        for (const box of covers(drawing)) {
            if (!box) continue;
            expect(300 - box.left).toBeLessThanOrEqual(HALF);
            expect(200 - box.top).toBeLessThanOrEqual(STANDS);
        }
    });
});
