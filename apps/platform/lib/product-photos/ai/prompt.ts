import { BACKGROUND_COLOR, type PhotoBackground, type PhotoFix } from "../edits";
import { fixLines } from "./fix-prompt";

/**
 * What the AI is asked to make of a merchant's photo.
 *
 * Tried on 20 phone photos of shops like ours (Dec 2026). What moved the
 * results: naming the background's colour alone came out 15 to 35 steps too
 * dark, a sample of it as a second picture a few steps off (finish.ts does the
 * rest); "do not make it brighter" stopped dark bottles from turning light;
 * "one shadow directly under the product" stopped long studio shadows.
 */
export function photoPrompt(background: PhotoBackground, fix: PhotoFix | null = null): string {
    const color = BACKGROUND_COLOR[background].toUpperCase();
    const sample = hasColorSample(background);
    const fill = sample
        ? `fill the whole background from edge to edge with exactly the flat colour of image 2 (${color})`
        : `one flat pure white (${color}) from edge to edge`;
    return [
        "Image 1 is a phone photo of a product.",
        ...(sample ? ["Image 2 is a plain colour sample for the background."] : []),
        "Make a clean online-store product photo of the product in image 1.",
        "Keep the product exactly as it is: the same item, shape, proportions and viewing angle, the same materials and pattern, and every word, letter, number and logo on it unchanged and sharp. If its own box or packaging is in the photo, keep it beside the product in the same way.",
        "Colour: keep the product's own real colours. Remove only the tint that the room light put on it. Do not make it brighter, more saturated or a different shade: dark products stay dark.",
        "Remove everything that is not the product: hands, people, furniture, floor, cloth, food, plants and any other object or text around it. If a hand covers part of the product, finish that part plainly. If a person is wearing the product, leave the person as they are and change only what is behind them.",
        `Background: ${fill}, the same value in all four corners, like a digital colour fill: no gradient, no vignette, no horizon line, no texture.`,
        "Light: soft, even studio light, with one small soft natural shadow directly under the product. Every edge of the product stays clearly visible against the background, also where the product is white or clear.",
        "Framing: square, the whole product in view, centred, filling about three quarters of the frame.",
        "Do not add any text, prop, sticker or decoration.",
        ...fixLines(fix),
    ].join("\n");
}

/** White needs no sample: every AI knows pure white. */
export function hasColorSample(background: PhotoBackground): boolean {
    return background !== "white";
}
