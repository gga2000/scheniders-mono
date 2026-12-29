/** The letter a name is known by: its first one, without the Arabic "the" in
 *  front of it. A name of figures only is known by its first figure. */
export function letterOf(name: string): string {
  const [word = ""] = name.match(/\p{L}+/u) ?? name.match(/\p{N}/u) ?? [];
  const [letter = ""] = word.replace(/^ال(?=\p{L}{2})/u, "");
  return letter.toUpperCase();
}
