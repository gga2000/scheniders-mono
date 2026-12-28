/** What a look needs to know of the title face a shop picked, to lay out a big
 *  title without measuring it. Measured in the browser on the titles of all our
 *  looks, at the heaviest weight the face has. */
interface TitleFace {
  /** The line height from which nine Arabic titles in ten keep their lines
   *  apart. Set closer, the dots of one line land among the letters of the next
   *  and change the word: «بيتك» under «لباب» reads «بنتك». Not said for a face
   *  that a look may set as close as it likes. */
  leading?: number;
  /** How many times as wide as `lineWidths` (sections/helpers/name-width.ts)
   *  reckons its words stand; WIDE for a face that does not say. */
  wide?: number;
}

const WIDE = 1.15;

const TITLE_FACES: Partial<Record<string, TitleFace>> = {
  // Arabic
  Lemonada: { leading: 1.3, wide: 1.58 },
  Alexandria: { leading: 1.25, wide: 1.33 },
  "Noto Kufi Arabic": { leading: 1.2, wide: 1.33 },
  Amiri: { leading: 1.2, wide: 0.93 },
  "Readex Pro": { leading: 1.15, wide: 1.2 },
  "Playpen Sans Arabic": { leading: 1.15, wide: 1.05 },
  Marhey: { leading: 1.15, wide: 1.1 },
  "Noto Sans Arabic": { leading: 1.1, wide: 1.2 },
  Changa: { leading: 1.1 },
  Cairo: { leading: 1.05, wide: 1.2 },
  Tajawal: { wide: 1.2 },
  Almarai: { wide: 1.18 },
  Rubik: { wide: 1.16 },
  Estedad: { wide: 1.1 },
  "El Messiri": { wide: 1.1 },
  "Baloo Bhaijaan 2": { wide: 1.07 },
  Vazirmatn: { wide: 1.05 },
  "IBM Plex Sans Arabic": { wide: 1.05 },
  "Noto Naskh Arabic": { wide: 1 },
  Beiruti: { wide: 0.9 },
  // Latin
  "Geist Mono": { wide: 1.4 },
  Montserrat: { wide: 1.25 },
  Lexend: { wide: 1.2 },
  Poppins: { wide: 1.2 },
  "EB Garamond": { wide: 1 },
  Roboto: { wide: 1 },
  Cormorant: { wide: 0.95 },
  Anton: { wide: 0.9 },
  "Bebas Neue": { wide: 0.8 },
};

/** The closest that two lines of a big Arabic title may stand in this face, or
 *  0 for a face that a look may set as close as it likes. A kit without an
 *  Arabic title face shows Noto Sans Arabic. */
export function titleLeading(face = "Noto Sans Arabic"): number {
  return TITLE_FACES[face]?.leading ?? 0;
}

/** How wide a big title's words stand in this face, against the estimate a
 *  look reckons their size by. */
export function titleWide(face: string): number {
  return TITLE_FACES[face]?.wide ?? WIDE;
}
