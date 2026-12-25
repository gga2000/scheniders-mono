/** White for dark words, black for light ones. A ground shaded with it moves
 *  away from its words, so they read at least as well as on the plain ground,
 *  whichever way round the shop's colours are. */
export const awayFrom = (words: string) => `oklch(from ${words} clamp(0,(.62 - l)*999,1) 0 0)`;

/** Phones from before 2024 can't work one colour out of another: give them
 *  the plain ground first and the shaded one in here. */
export const KNOWS_FROM = "@supports (color:oklch(from red l c h))";
