// A word that something can stand in the middle of. Written Arabic can be
// pulled wide between two joined letters, and the line that joins them (the
// kashida) simply grows: «فرّيه» becomes «فرّيـــــه». Words that do not join
// there, and words in other scripts, open between two words or two letters.

/** Joined to the next letter: every Arabic letter but the ones that stand alone. */
const JOINS_ON = /[\u0626\u0628\u062a-\u062e\u0633-\u063a\u0641-\u0647\u0649\u064a\u067e\u0686\u06a4\u06a9\u06af\u06b5\u06be\u06cc\u06ce]/;
const MARK = /[\u064b-\u065f\u0670]/;
const LETTER = /[\u0620-\u064a\u066e-\u06d5]/;
const LAM = "ل";
const ALEF = /[اأإآ]/;

export interface OpenWord {
  /** The part read first, then the part read after it. */
  first: string;
  last: string;
  /** The two are one word: a line runs between them. */
  joined: boolean;
}

export function openWord(text: string): OpenWord {
  const t = text.trim();
  const words = t.split(/\s+/);
  if (words.length > 1) {
    // Where the two sides come out nearest in length.
    const at = words
      .map((_, i) => i)
      .slice(1)
      .reduce((best, i) => (lean(words, i) < lean(words, best) ? i : best), 1);
    return { first: words.slice(0, at).join(" "), last: words.slice(at).join(" "), joined: false };
  }
  const letters = [...t];
  // The last place it joins, as a scribe would pull it.
  for (let i = letters.length - 1; i > 0; i--) {
    if (!LETTER.test(letters[i]) || MARK.test(letters[i])) continue;
    let before = i - 1;
    while (before > 0 && MARK.test(letters[before])) before -= 1;
    // «لا» is one drawn sign and never opens.
    if (letters[before] === LAM && ALEF.test(letters[i])) continue;
    if (JOINS_ON.test(letters[before])) return { first: letters.slice(0, i).join(""), last: letters.slice(i).join(""), joined: true };
  }
  const half = Math.ceil(letters.length / 2);
  return { first: letters.slice(0, half).join(""), last: letters.slice(half).join(""), joined: false };
}

const lean = (words: string[], at: number) => Math.abs(words.slice(0, at).join(" ").length - words.slice(at).join(" ").length);
