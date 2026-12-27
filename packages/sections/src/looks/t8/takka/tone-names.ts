// The colours a phone cover can bring, by name: all that the settings need.
// How each one is lit is tones.ts, which only the shopper's page loads.

export const TONES = ["pink", "butter", "lilac", "mint", "tomato"] as const;
export type Tone = (typeof TONES)[number];
