import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EASE_MOVE, EASE_OUT, MOTION } from "@scheniders/ui/motion";

const css = readFileSync(join(__dirname, "../../../packages/ui/src/styles/motion.css"), "utf8");
const token = (name: string) => css.match(new RegExp(`--motion-${name}: ([^;]+);`))?.[1];

describe("motion system", () => {
    it("has the same timings in CSS and in framer-motion", () => {
        for (const [name, seconds] of Object.entries(MOTION)) expect(token(name)).toBe(`${Math.round(seconds * 1000)}ms`);
    });

    it("has the same curves in CSS and in framer-motion", () => {
        expect(token("ease-out")).toBe(`cubic-bezier(${EASE_OUT.join(", ")})`);
        expect(token("ease-move")).toBe(`cubic-bezier(${EASE_MOVE.join(", ")})`);
    });

    it("never animates layout: keyframes use transform, scale, opacity and stroke only", () => {
        const frames = css.match(/@keyframes [\s\S]*?\} \}/g) ?? [];
        expect(frames.length).toBeGreaterThan(5);
        for (const frame of frames) expect(frame).not.toMatch(/\b(width|height|top|left|margin|padding)\s*:/);
    });
});
