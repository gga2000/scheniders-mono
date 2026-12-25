/**
 * The signs of the seven shops in public/icons/stages. The drawings come without
 * words: the merchant's own name is written over them, in the page and in the
 * story picture, from here.
 */

/** Where each sign lies in its drawing (viewBox -50 -34 360 314), and the colour of its words. */
const SIGNS = [
    { x: 82, y: 228, w: 96, h: 28, ink: "#ffd29a" },
    { x: 70, y: 178, w: 120, h: 36, ink: "#ffd29a" },
    { x: 62, y: 106, w: 136, h: 38, ink: "#ffd29a" },
    { x: 36, y: 92, w: 188, h: 44, ink: "#ffd29a" },
    { x: 30, y: 142, w: 200, h: 42, ink: "#4a1a24" },
    { x: 82, y: 42, w: 96, h: 34, ink: "#ffd29a" },
    { x: 44, y: 186, w: 172, h: 36, ink: "#ffd29a" },
] as const;

/** The most letters a sign carries before it leaves out the name's last words. */
const LONGEST = 14;

/** A shop's name as its sign carries it: whole words, as many as can be read. */
export function signWords(name: string): string {
    const [first = "", ...rest] = name.trim().split(/\s+/);
    let sign = first;
    for (const word of rest) {
        if (sign.length + 1 + word.length > LONGEST) break;
        sign = `${sign} ${word}`;
    }
    // «عطور و» says less than «عطور».
    return sign.replace(/\s+[و&-]$/u, "");
}

/** A letter's width against its height in the sign's face. */
const LETTER = { arabic: 0.53, latin: 0.66 };

/** The middle of a stage's sign, and the size at which the words fill it. */
export function signSize(stage: number, words: string): { x: number; y: number; ink: string; size: number } {
    const { x, y, w, h, ink } = SIGNS[stage - 1] ?? SIGNS[0];
    const letter = /[A-Za-z]/.test(words) ? LETTER.latin : LETTER.arabic;
    const size = Math.min(h * 0.72, (w * 0.86) / (Math.max(3, words.length) * letter));
    return { x: x + w / 2, y: y + h / 2 + size * 0.06, ink, size };
}
