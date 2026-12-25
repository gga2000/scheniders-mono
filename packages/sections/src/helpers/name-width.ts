/** About how wide a letter is in a heavy face, in ems. */
function letterWidth(letter: string): number {
  if (letter === " ") return 0.22;
  if (/[اأإآلijl.,'!]/.test(letter)) return 0.28;
  if (/[سشصضmwMW&]/.test(letter)) return 0.95;
  if (/[A-Z]/.test(letter)) return 0.66;
  return 0.56;
}

/** About how wide a name is on one line in a heavy face, in ems: enough to
 *  choose a size by, without measuring the text in the browser. Never 0, so
 *  a style can divide by it. */
export function nameWidth(name: string): number {
  const ems = [...name.trim()].reduce((sum, letter) => sum + letterWidth(letter), 0);
  return Math.round(Math.max(ems, 1) * 100) / 100;
}
