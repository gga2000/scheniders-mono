/** Arabic title faces with tall letters or low dots, and the line height from
 *  which nine titles in ten keep their lines apart (measured on the titles of
 *  all our looks). Set closer, the dots of one line land among the letters of
 *  the next and change the word: «بيتك» under «لباب» reads «بنتك». */
const TALL_FACES: Partial<Record<string, number>> = {
  Lemonada: 1.3,
  Alexandria: 1.25,
  "Noto Kufi Arabic": 1.2,
  Amiri: 1.2,
  "Readex Pro": 1.15,
  "Playpen Sans Arabic": 1.15,
  Marhey: 1.15,
  "Noto Sans Arabic": 1.1,
  Changa: 1.1,
  Cairo: 1.05,
};

/** The closest that two lines of a big Arabic title may stand in this face, or
 *  0 for a face that a look may set as close as it likes. A kit without an
 *  Arabic title face shows Noto Sans Arabic. */
export function titleLeading(face = "Noto Sans Arabic"): number {
  return TALL_FACES[face] ?? 0;
}
