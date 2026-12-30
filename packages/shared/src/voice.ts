// =====================================================================
// Who the app's own Arabic speaks to
// =====================================================================
// The lines every store prints are written to a man. Arabic tells a woman
// apart in the verb and in the last letter of "your", so a shop for women says
// the same lines another way («شوفي سلتچ», not «شوف سلتك»). A voice is the
// closed list of words that change; a word that is not on it stays as it was
// written. It is plain data, so only the pages of a shop that speaks that way
// send it to the browser.
//
// Only for words the app itself prints. What a merchant typed is never run
// through it, and neither is a message the shopper sends in their own name.
// =====================================================================

export interface Voice {
  /** Words that end in the «ك» of "your". */
  yours: string;
  /** Orders, and what the shopper has done: «شوف», «طلبت». */
  orders: string;
  /** What the shopper does: «تدفع». */
  does: string;
  /** Words and phrases with a form of their own, tried first, in this order.
   *  One that stands for itself is left alone. */
  own: readonly (readonly [string, string])[];
  /** Whose deed the next word is, where it is not the shopper's: «المتجر أكّد». */
  others: readonly string[];
  /** Words only the shopper says: a line with one of them («دز طلبي») is what
   *  the shopper tells the shop, so it stays as it was written. */
  mine: string;
}

const LETTERS = "\\u0621-\\u0652\\u0670-\\u06d3";
/** One-letter words, written onto the next one: «وأكّد», «بسلتك». */
const JOINED = "[وفبل]";
/** What may hang on the end of a verb: him, her, them, us, to us. */
const TAILS = ["", "ه", "ها", "هم", "هن", "نا", "لنا"];

const list = (words: string): ReadonlySet<string> => new Set(words.split(" "));

/** The app's lines as `voice` says them. */
export function speak(voice: Voice): (line: string) => string {
  const yours = list(voice.yours);
  const orders = list(voice.orders);
  const does = list(voice.does);
  const own = new Map(voice.own);
  const others = voice.others.map((who) => `${who} `);

  const said = (word: string, theirs: boolean): string | null => {
    if (yours.has(word)) return `${word.slice(0, -1)}چ`;
    if (theirs) return null;
    for (const tail of TAILS) {
      if (!word.endsWith(tail)) continue;
      const stem = word.slice(0, word.length - tail.length);
      if (orders.has(stem)) return `${stem}ي${tail}`;
      if (does.has(stem)) return `${stem}ين${tail}`;
    }
    return null;
  };

  const mine = new RegExp(`(^|[^${LETTERS}])${JOINED}?(${voice.mine.replaceAll(" ", "|")})(?![${LETTERS}])`);
  const joined = new RegExp(`^${JOINED}`);
  // One pass from word to word: a phrase of its own where one starts here,
  // else the word that stands here.
  const words = new RegExp(`(${JOINED}?)(${[...own.keys()].join("|")})(?![${LETTERS}])|[${LETTERS}]+`, "g");
  const row = (line: string): string =>
    mine.test(line)
      ? line
      : line.replace(words, (whole: string, before: string | undefined, phrase: string | undefined, at: number) => {
          const known = phrase === undefined ? undefined : own.get(phrase);
          if (known !== undefined) return `${before ?? ""}${known}`;
          const rest = joined.test(whole) ? said(whole.slice(1), false) : null;
          const text = line.slice(0, at);
          return said(whole, others.some((who) => text.endsWith(who))) ?? (rest === null ? whole : whole.slice(0, 1) + rest);
        });
  return (text) => text.split("\n").map(row).join("\n");
}

const asWritten = (line: string): string => line;
const spoken = new WeakMap<Voice, (line: string) => string>();

/** How a shop says a line of the app's: as it is written, unless its look has
 *  a voice. */
export function speaker(voice: Voice | undefined): (line: string) => string {
  if (!voice) return asWritten;
  const known = spoken.get(voice) ?? speak(voice);
  spoken.set(voice, known);
  return known;
}

/** Starting words, or a section's settings, with every Arabic line in them put
 *  through `say`. */
export function sayAll<T>(words: T, say: (line: string) => string): T {
  if (Array.isArray(words)) return words.map((x: unknown) => sayAll(x, say)) as T;
  if (typeof words !== "object" || words === null) return words;
  return Object.fromEntries(Object.entries(words).map(([key, value]) => [key, key === "ar" && typeof value === "string" ? say(value) : sayAll(value, say)])) as T;
}

/** A section's settings with the app's own lines in them said by `say`: those
 *  that stand as the section ships them. What a merchant typed stays. */
export function sayShipped<T>(settings: T, shipped: unknown, say: (line: string) => string): T {
  const ours = new Set<string>();
  sayAll(shipped, (line) => {
    ours.add(line);
    return line;
  });
  return sayAll(settings, (line) => (ours.has(line) ? say(line) : line));
}
