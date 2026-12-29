/// <reference types="vitest/globals" />

// Every look on the wall has its pictures. A look without one is made with:
//   node scripts/look-pictures.mjs <look id>

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import grounds from "./grounds.json";
import { WALL_LOOKS } from "./wall-looks";

const PICTURES = join(__dirname, "../../public/looks");

/** The size written in a WebP file's own header (lossy, as the script saves). */
function webpSize(file: string): { width: number; height: number; bytes: number } {
    const data = readFileSync(join(PICTURES, file));
    expect(data.toString("latin1", 0, 4) + data.toString("latin1", 8, 16), file).toBe("RIFFWEBPVP8 ");
    return { width: data.readUInt16LE(26) & 0x3fff, height: data.readUInt16LE(28) & 0x3fff, bytes: data.length };
}

it("no picture and no colour is left from a look that is gone", () => {
    const wanted = WALL_LOOKS.flatMap((look) => [look.picture, look.long_picture, look.wide_picture]).map((path) => path.replace("/looks/", ""));
    expect(readdirSync(PICTURES).sort()).toEqual(wanted.sort());
    expect(Object.keys(grounds).sort()).toEqual(WALL_LOOKS.map((look) => look.id).sort());
});

describe.each(WALL_LOOKS.map((look) => [look.id, look] as const))("%s", (id, look) => {
    it("has a first screen in the shape of a card, and a longer picture of the same width", () => {
        const top = webpSize(`${id}-top.webp`);
        const long = webpSize(`${id}.webp`);
        expect([top.width, top.height]).toEqual([560, 942]);
        expect(long.width).toBe(560);
        expect(long.height).toBeGreaterThan(top.height * 2);
        // Eight or more of the first load at once, on any connection.
        expect(top.bytes).toBeLessThan(60_000);
        expect(long.bytes).toBeLessThan(260_000);
    });

    it("has its first screen on a computer", () => {
        const wide = webpSize(`${id}-wide.webp`);
        expect([wide.width, wide.height]).toEqual([960, 600]);
        expect(wide.bytes).toBeLessThan(80_000);
    });

    it("has a colour to stand on", () => {
        expect(look.ground).toMatch(/^#[0-9a-f]{6}$/);
    });
});
