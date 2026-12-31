import { z } from "zod";
import { VOICE_ORDER_MAX_BYTES } from "@/lib/voice/voice-order-limits";
import { DOZEN } from "@scheniders/shared/wholesale";
import { setPieces, type HeardMark, type ListDraft, type ListRow } from "./list-draft";

/**
 * «احجيها لو صوّرها»: a list said out loud, photographed or pasted, as the
 * window gets it back from /api/wholesale/read-list. Nothing here saves a list:
 * the lines fill the draft, and the ones the reader is not sure of say so until
 * the merchant touches or confirms them.
 */

/** A minute of talk holds about twenty lines; the recorder stops itself there. */
export const LIST_MAX_SECONDS = 60;
export const LIST_MAX_AUDIO_BYTES = VOICE_ORDER_MAX_BYTES;
export const LIST_MAX_CHARS = 4_000;
/** Each store's daily allowance. Every read is a paid Gemini call. */
export const LIST_READS_A_DAY = 100;

const heardLine = z.object({
    /** The good it was matched to, by goodKey; null when nothing on the shelf fits. */
    key: z.string().nullable(),
    /** The words as they were said or written, «درزنين ويفر». */
    said: z.string(),
    /** How many of the unit, halves too; null when no number came with it. */
    count: z.number().positive().nullable(),
    /** null when no unit came with the number. */
    unit: z.enum(["dozen", "piece", "carton"]).nullable(),
    /** Another good on the shelf may be meant. */
    sure: z.boolean(),
});

export const heardListSchema = z.object({
    /** The shop's name when it stands on the paper, else "". */
    shop: z.string(),
    lines: z.array(heardLine),
});
export type HeardList = z.infer<typeof heardListSchema>;
export type HeardLine = HeardList["lines"][number];

/** Said, but not put on the list: nothing fits it, or the shelf has fewer. */
export interface HeardLeft {
    said: string;
    why: "unknown" | "gone" | "short";
    /** How many of it did go on the list. */
    pieces: number;
}

export interface HeardFill {
    draft: ListDraft;
    left: HeardLeft[];
    /** The rows it filled. */
    filled: string[];
}

/** A wholesale list counts in dozens: so does a number that came without a unit, and a carton nobody said the size of. */
const piecesOf = ({ count, unit }: HeardLine): number => Math.max(1, Math.round(unit === "piece" ? count ?? 1 : (count ?? 1) * DOZEN));

const doubtOf = (line: HeardLine): HeardMark["why"] | null =>
    !line.sure ? "good" : line.count === null ? "count" : line.unit === "carton" ? "carton" : line.unit === null ? "unit" : null;

/**
 * The draft with the lines heard on it. A good heard is set to the number heard,
 * not added to what stood there, so saying the list twice does not double it;
 * two lines of one list for the same good are added up.
 */
export function fillHeard(draft: ListDraft, heard: HeardList, rows: readonly Pick<ListRow, "key" | "most">[]): HeardFill {
    const shelf = new Map(rows.map((row) => [row.key, row]));
    const left: HeardLeft[] = [];
    const wanted = new Map<string, HeardLine[]>();
    for (const line of heard.lines) {
        if (line.key !== null && shelf.has(line.key)) wanted.set(line.key, [...(wanted.get(line.key) ?? []), line]);
        else left.push({ said: line.said, why: "unknown", pieces: 0 });
    }
    let next = draft;
    const filled: string[] = [];
    for (const [key, lines] of wanted) {
        const most = Math.max(0, shelf.get(key)?.most ?? 0);
        const pieces = lines.reduce((sum, line) => sum + piecesOf(line), 0);
        const said = lines.map((line) => line.said).filter(Boolean).join(" + ");
        if (pieces > most) left.push({ said, why: most > 0 ? "short" : "gone", pieces: most });
        if (most === 0) continue;
        next = setPieces(next, { key, most }, pieces);
        filled.push(key);
        const why = lines.map(doubtOf).find((doubt) => doubt !== null);
        if (why) next = { ...next, heard: { ...next.heard, [key]: { said, why, count: lines.length === 1 && why === "unit" ? lines[0].count : null } } };
    }
    return { draft: next, left, filled };
}
