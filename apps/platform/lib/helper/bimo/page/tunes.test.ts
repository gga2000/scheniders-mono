import { describe, expect, it } from "vitest";
import { TICK } from "../liquid";
import { PageBimo, type Doing } from "./bimo";
import { hangs, purrs } from "./hand";
import { ANSWERS, stamps } from "./orders";
import { PLAYS } from "./plays";
import { isInScale, toneAt, TUNES, type Saying, type Tune } from "./tunes";
import type { World } from "./world";

const edge = { id: "a", kind: "card", left: 0, right: 1300, top: 400, bottom: 550 } as const;
const page: World = { ledges: [edge], things: [], view: { left: 0, top: 0, right: 1400, bottom: 800 } };
const luckOf = (seed: number) => {
    let at = seed;
    return () => (at = (at * 16807) % 2147483647) / 2147483647;
};

/** What he says while he does something, and how high. */
function heard(doing: (b: PageBimo) => Doing, each: (b: PageBimo, t: number) => void = () => {}): [Saying, number][] {
    const said: [Saying, number][] = [];
    const b = new PageBimo(true, 7, luckOf(11));
    b.say = (what, higher = 0) => void said.push([what, higher]);
    b.see(page);
    b.stand({ ledge: edge, x: 600 });
    b.start(() => doing(b));
    for (let t = 0; t < 20 && (t === 0 || b.busy); t += TICK) {
        each(b, t);
        b.step(TICK);
    }
    return said;
}

describe("his tunes", () => {
    it("use one scale only, so that no two of them clash, whatever they are moved up by", () => {
        for (const [name, { notes }] of Object.entries<Tune>(TUNES)) {
            for (const { tone, from = tone } of notes) expect([isInScale(tone), isInScale(from) || from === 14], `${name} ${tone}`).toEqual([true, true]);
        }
        expect([0, 1, 2, 3, 4, 5].map(toneAt)).toEqual([0, 2, 4, 7, 9, 12]);
    });
    it("are short: the longest is over before his dance is", () => {
        for (const [name, { notes }] of Object.entries<Tune>(TUNES)) expect(Math.max(...notes.map(({ at, long }) => at + long)), name).toBeLessThan(name === "cleared" ? 3.6 : 1.1);
    });
});

describe("when he speaks", () => {
    it("says what happened to an order, once", () => {
        const says = (name: keyof typeof ANSWERS) => heard((b) => ANSWERS[name].play(b));
        expect(says("plants")).toEqual([["new", 0]]);
        expect(says("sends")).toEqual([["sent", 0]]);
        expect(says("mourns")).toEqual([["lost", 0]]);
        expect(says("phones")).toEqual([["unanswered", 0]]);
        expect(says("finishes")).toEqual([["cleared", 0]]);
        expect(says("waits")).toEqual([]);
    });
    it("sounds each coin a step higher, and then he is rich", () => {
        expect(heard((b) => ANSWERS.collects.play(b))).toEqual([["coin", 0], ["coin", 2], ["coin", 4], ["paid", 0]]);
    });
    it("goes up with every order confirmed in a row, and not on for ever", () => {
        expect([1, 2, 3, 6, 40].map((series) => heard((b) => stamps(b, series))[0])).toEqual([["confirmed", 0], ["confirmed", 2], ["confirmed", 4], ["confirmed", 12], ["confirmed", 12]]);
    });
    it("plays by himself in silence", () => {
        for (const [name, { play }] of Object.entries(PLAYS)) expect(heard(play), name).toEqual([]);
    });
    it("laughs under a hand, and shouts only when he is thrown", () => {
        const held = (speed: number) => (b: PageBimo, t: number) => {
            b.hand = t < 0.6 ? { x: 600 + speed * t, y: 250 } : null;
        };
        const pull = (speed: number) => {
            const by = held(speed);
            return heard((b) => { by(b, 0); return hangs(b); }, by);
        };
        expect(heard(purrs)).toEqual([["laughs", 0]]);
        expect(pull(600).map(([what]) => what)).toEqual(["flies", "lands"]);
        expect(pull(0)).toEqual([]);
    });
});
