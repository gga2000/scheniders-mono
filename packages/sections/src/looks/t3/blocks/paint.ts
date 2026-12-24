// The paint box: every toy block in this look takes a face from here, with
// the darker side that makes it a solid thing. Ink is the letter's colour.

export const PAINT = [
  { face: "#e8382b", side: "#a8231a", top: "#ff6a5c", ink: "#fffaf0" },
  { face: "#1656c4", side: "#0e3c8d", top: "#4a86ec", ink: "#fffaf0" },
  { face: "#2e9e53", side: "#1d6f39", top: "#56c67b", ink: "#fffaf0" },
  { face: "#ff8fc0", side: "#cf5f91", top: "#ffb6d6", ink: "#0f1e4a" },
  { face: "#ff7a1a", side: "#c2540a", top: "#ffa25c", ink: "#0f1e4a" },
] as const;

export const paintAt = (i: number) => PAINT[i % PAINT.length];
