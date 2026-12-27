/**
 * What Bimo says out on a page: not words but small tunes, sung in drops
 * (components/helper/page/bimo-voice.ts sings them). He speaks up about the
 * orders and to a hand on him; what he plays by himself he plays in silence.
 */

/** When it starts and how long it lasts, in seconds; half tones over his key; how loud next to the others; and the tone he slides up or down from. */
export type Note = { at: number; tone: number; long: number; loud?: number; from?: number };
export type Tune = { notes: readonly Note[]; quiet?: number };

/** The only tones he knows: whatever he sings right after something else, it fits. */
const SCALE = [0, 2, 4, 7, 9];
const OCTAVE = 12;

/** The tone so many steps up his scale from his key. */
export const toneAt = (step: number): number => SCALE[step % SCALE.length] + OCTAVE * Math.floor(step / SCALE.length);
export const isInScale = (tone: number): boolean => SCALE.includes(((tone % OCTAVE) + OCTAVE) % OCTAVE);

export const TUNES = {
    /** Bee-mo. */
    name: { notes: [{ at: 0, tone: 7, long: 0.17 }, { at: 0.19, tone: 12, long: 0.36, from: 9 }] },
    hello: { notes: [{ at: 0, tone: 4, long: 0.12 }, { at: 0.13, tone: 7, long: 0.12 }, { at: 0.27, tone: 12, long: 0.34, from: 9 }, { at: 0.62, tone: 16, long: 0.2, loud: 0.5 }] },
    new: { notes: [{ at: 0, tone: 0, long: 0.1 }, { at: 0.1, tone: 4, long: 0.1 }, { at: 0.2, tone: 7, long: 0.1 }, { at: 0.31, tone: 12, long: 0.18 }, { at: 0.5, tone: 16, long: 0.4, loud: 0.9, from: 14 }] },
    confirmed: { quiet: 0.8, notes: [{ at: 0, tone: 7, long: 0.09, loud: 0.8 }, { at: 0.1, tone: 12, long: 0.32 }] },
    sent: { quiet: 0.8, notes: [{ at: 0, tone: 0, long: 0.09, loud: 0.8 }, { at: 0.11, tone: 7, long: 0.09, loud: 0.8 }, { at: 0.22, tone: 0, long: 0.09, loud: 0.8 }, { at: 0.33, tone: 7, long: 0.09, loud: 0.8 }, { at: 0.45, tone: 9, long: 0.12 }, { at: 0.58, tone: 12, long: 0.36, loud: 0.9, from: 9 }] },
    /** One coin falls in. The next one sounds a step higher. */
    coin: { quiet: 0.7, notes: [{ at: 0, tone: 12, long: 0.1 }] },
    paid: { notes: [{ at: 0, tone: 12, long: 0.07, loud: 0.8 }, { at: 0.08, tone: 16, long: 0.07, loud: 0.9 }, { at: 0.17, tone: 19, long: 0.42 }] },
    lost: { quiet: 0.75, notes: [{ at: 0, tone: 9, long: 0.24 }, { at: 0.27, tone: 7, long: 0.24, loud: 0.85 }, { at: 0.55, tone: 4, long: 0.46, loud: 0.75, from: 7 }] },
    /** Twice, as a phone rings. */
    unanswered: { quiet: 0.7, notes: [{ at: 0, tone: 7, long: 0.1 }, { at: 0.12, tone: 7, long: 0.1 }, { at: 0.72, tone: 7, long: 0.1, loud: 0.8 }, { at: 0.84, tone: 7, long: 0.1, loud: 0.8 }] },
    nothing: { quiet: 0.7, notes: [{ at: 0, tone: 7, long: 0.12 }, { at: 0.17, tone: 2, long: 0.3, loud: 0.9, from: 4 }] },
    /** The last new order is done: two bars to dance to. */
    cleared: {
        notes: [
            ...[0, 7, 4, 12].map((tone, i) => ({ at: 0.3 * i, tone, long: 0.14 })),
            ...[9, 16, 12, 19].map((tone, i) => ({ at: 1.2 + 0.3 * i, tone, long: i === 3 ? 0.45 : 0.14 })),
        ],
    },
    laughs: { quiet: 0.8, notes: [16, 12, 16, 12, 14, 9, 12].map((tone, i) => ({ at: 0.095 * i, tone, long: i === 6 ? 0.24 : 0.07, loud: i % 2 ? 0.9 : 1 })) },
    /** Thrown: up and up. Where he lands is another one. */
    flies: { quiet: 0.85, notes: [0, 4, 7, 12, 16, 19].map((tone, i) => ({ at: 0.07 * i, tone, long: i === 5 ? 0.3 : 0.09, ...(i === 5 && { from: 16 }) })) },
    lands: { quiet: 0.7, notes: [{ at: 0, tone: 7, long: 0.09, loud: 0.8 }, { at: 0.09, tone: 0, long: 0.28, from: 7 }] },
} as const satisfies Record<string, Tune>;
export type Saying = keyof typeof TUNES;
