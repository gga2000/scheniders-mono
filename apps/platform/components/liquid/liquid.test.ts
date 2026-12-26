import { describe, expect, it, vi } from "vitest";
import { Drop } from "./drop";
import { Pool } from "./pool";
import { Spring } from "./spring";

const FRAME = 1 / 60;
const frames = (seconds: number, step: (seconds: number) => void) => {
    for (let i = 0; i < Math.round(seconds / FRAME); i++) step(FRAME);
};
/** How many boxes a drop is painted with: itself, and the beads of its tail. */
const boxesOf = (drop: Drop) => {
    const put = vi.fn();
    drop.write(put);
    return put.mock.calls.length;
};

describe("a spring", () => {
    it("comes to rest at its goal, past it on the way unless it is calm", () => {
        const highest = (calm: number) => {
            const spring = new Spring(0).go(100, 14, calm);
            let most = 0;
            frames(3, (seconds) => {
                spring.step(seconds);
                most = Math.max(most, spring.at);
            });
            expect(spring.at).toBeCloseTo(100, 1);
            return most;
        };
        expect(highest(0.5)).toBeGreaterThan(110);
        expect(highest(1)).toBeLessThan(100.5);
    });

    it("does not swing out of hand on a slow computer", () => {
        const spring = new Spring(0).go(100, 20, 0.5);
        for (let i = 0; i < 60; i++) spring.step(0.05);
        expect(spring.at).toBeCloseTo(100, 0);
    });
});

describe("a drop", () => {
    const moved = (perFrame: number, half = 20) => {
        const drop = new Drop({ x: 0, y: 0, w: half, h: half, r: half }, "#d91f36");
        for (let i = 1; i <= 20; i++) {
            drop.x.set(i * perFrame);
            drop.step(FRAME);
        }
        return drop;
    };

    it("has a tail only when it is quick, and none once it has opened", () => {
        expect(boxesOf(moved(0))).toBe(1);
        expect(boxesOf(moved(30))).toBe(4);
        expect(boxesOf(moved(30, 90))).toBe(1);
    });

    it("is not painted when there is nothing of it", () => {
        expect(boxesOf(moved(30, 0))).toBe(0);
    });
});

describe("a pool", () => {
    it("tells a move faster on its own clock", async () => {
        const pool = new Pool();
        pool.rate = 2;
        const seen: number[] = [];
        const done = vi.fn();
        void pool.tween(1, (t) => seen.push(t)).then(done);
        frames(0.4, (seconds) => pool.step(seconds));
        await Promise.resolve();
        expect(done).not.toHaveBeenCalled();
        frames(0.2, (seconds) => pool.step(seconds));
        await Promise.resolve();
        expect(done).toHaveBeenCalled();
        expect(seen.at(-1)).toBe(1);
        expect(seen.filter((t) => t === 1)).toHaveLength(1);
    });

    it("runs what a move asks for in every frame until it is stopped", () => {
        const pool = new Pool();
        const run = vi.fn();
        const stop = pool.each(run);
        pool.step(FRAME);
        pool.step(FRAME);
        stop();
        pool.step(FRAME);
        expect(run).toHaveBeenCalledTimes(2);
    });
});
