// How the tray is divided for one to eight pieces: a jeweller's tray with a
// tall place for a chain or a watch, square ones for rings, a wide one for a
// bangle. Every plan is a full rectangle, so no place is ever empty. Letters
// are the pieces in order; the grid runs the reading way, so Arabic mirrors.

export interface TrayPlan {
  phone: readonly string[];
  wide: readonly string[];
}

const PLANS: readonly TrayPlan[] = [
  { phone: ["aaaaaa", "aaaaaa", "aaaaaa", "aaaaaa", "aaaaaa"], wide: ["aaaaaaaaaaaa", "aaaaaaaaaaaa", "aaaaaaaaaaaa", "aaaaaaaaaaaa", "aaaaaaaaaaaa"] },
  { phone: ["aaaaaa", "aaaaaa", "aaaaaa", "aaaaaa", "bbbbbb", "bbbbbb", "bbbbbb", "bbbbbb"], wide: ["aaaaaaabbbbb", "aaaaaaabbbbb", "aaaaaaabbbbb", "aaaaaaabbbbb", "aaaaaaabbbbb"] },
  { phone: ["cccaaa", "cccaaa", "cccaaa", "cccbbb", "cccbbb", "cccbbb"], wide: ["cccaaaabbbbb", "cccaaaabbbbb", "cccaaaabbbbb", "cccaaaabbbbb", "cccaaaabbbbb"] },
  { phone: ["aaaabb", "aaaabb", "aaaabb", "ccdddd", "ccdddd", "ccdddd"], wide: ["cccaaadddddd", "cccaaadddddd", "cccbbbdddddd", "cccbbbdddddd", "cccbbbdddddd"] },
  { phone: ["cccaaa", "cccaaa", "cccbbb", "cccbbb", "ddddee", "ddddee", "ddddee"], wide: ["cccaabbeeeee", "cccaabbeeeee", "cccddddeeeee", "cccddddeeeee", "cccddddeeeee"] },
  { phone: ["ccaabb", "ccaabb", "ccdddd", "ccdddd", "eedddd", "eeffff", "eeffff", "eeffff"], wide: ["cccaabbeefff", "cccaabbeefff", "cccddddeefff", "cccddddeefff", "cccddddeefff"] },
  { phone: ["ccaabb", "ccaabb", "ccdddd", "eedddd", "eedddd", "eeffgg", "eeffgg"], wide: ["cccaabbeeggg", "cccaabbeeggg", "cccddddeefff", "cccddddeefff", "cccddddeefff"] },
  { phone: ["ccaabb", "ccaabb", "ccdddd", "eedddd", "eedddd", "eeffgg", "hhffgg", "hhffgg"], wide: ["cccaabbeeggg", "cccaabbeeggg", "cccddddeefff", "cccddddhhfff", "cccddddhhfff"] },
];

export const TRAY_MAX = PLANS.length;

export function trayPlan(count: number): TrayPlan {
  return PLANS[Math.min(Math.max(count, 1), TRAY_MAX) - 1];
}

const areas = (rows: readonly string[]) => rows.map((r) => `"${r.split("").join(" ")}"`).join(" ");

/** The plan as the custom properties the tray's CSS reads. */
export function trayPlanVars(count: number): Record<`--${string}`, string> {
  const { phone, wide } = trayPlan(count);
  return {
    "--lz-areas": areas(phone),
    "--lz-ratio": `${phone[0].length} / ${phone.length * 0.94}`,
    "--lz-areas-wide": areas(wide),
    "--lz-ratio-wide": `${wide[0].length} / ${wide.length}`,
  };
}

export const trayArea = (index: number) => String.fromCharCode(97 + index);
