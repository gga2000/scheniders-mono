import type { PhotoFix } from "../edits";

/** What the merchant said was wrong with the try before. */
const FIX: Record<PhotoFix, string> = {
    writing: "An earlier try got the writing on the product wrong. Look very closely at image 1 and copy every word, letter and number exactly, stroke by stroke, in the same script, font, size and place. Invent no letter; where one cannot be read, keep it as unclear as it is.",
    color: "An earlier try changed the product's colour. Match every colour of the product in image 1 exactly: the same hue, depth and shine, also of its cap, liquid and label. Let no coloured light fall on it.",
    shape: "An earlier try changed the product's shape. Keep the outline, the proportions, the cap, the edges and the number of parts exactly as in image 1.",
    place: "The owner did not like the place in an earlier try. Choose a clearly different arrangement: other objects, another composition and a calmer background.",
};
export const fixLines = (fix: PhotoFix | null): string[] => (fix ? [`Important: ${FIX[fix]}`] : []);
