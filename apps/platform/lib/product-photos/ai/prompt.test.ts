import { describe, expect, it } from "vitest";
import { BACKGROUND_COLOR, PHOTO_BACKGROUNDS } from "../edits";
import { hasColorSample, photoPrompt } from "./prompt";

describe("photoPrompt", () => {
    it.each(PHOTO_BACKGROUNDS)("asks for the exact %s of the finished photo", (background) => {
        expect(photoPrompt(background)).toContain(BACKGROUND_COLOR[background].toUpperCase());
    });

    it("speaks of a second picture only when one is sent", () => {
        for (const background of PHOTO_BACKGROUNDS) {
            expect(/image 2/i.test(photoPrompt(background))).toBe(hasColorSample(background));
        }
        expect(hasColorSample("white")).toBe(false);
    });
});
