import { z } from "zod";

// =====================================================================
// «فحص القطعة الأصلية»: a buyer checks that a piece came from the shop
// =====================================================================
// The code is the number written on the order at packing (order_serials). It
// is on the piece as a small Fermi sticker, whose QR opens the store's check
// page, or as the number the box already carries, which the buyer types there.
// public.piece_by_code answers. The page says the piece left this shop, never
// that its maker is real, and never who bought it.
// =====================================================================

/** products.check_by */
export const PIECE_CHECK_WAYS = ["sticker", "box"] as const;
export type PieceCheckWay = (typeof PIECE_CHECK_WAYS)[number];

export const isPieceCheckWay = (value: unknown): value is PieceCheckWay => PIECE_CHECK_WAYS.some((way) => way === value);

/** The most stickers made in one go (public.make_piece_stickers). */
export const PIECE_STICKERS_MAX = 300;

const PATH = /^(\/s\/[^/]+)?\/check(\/.*)?$/;
const CODE = /^[2-9A-HJ-NP-Z]{10}$/;
const STICKER = /\/check\/([2-9A-HJ-NP-Z]{10})\/?$/i;

/** The store's check page, with a code or as the form a number is typed in. */
export const pieceCheckPath = (code?: string): string => (code ? `/check/${encodeURIComponent(code)}` : "/check");
export const isPieceCheckPath = (pathname: string): boolean => PATH.test(pathname);

/** Whether a text can be a sticker's code (public.make_piece_stickers); the shop's own stickers are in the database. */
export const isStickerCode = (text: string): boolean => CODE.test(text);

/** The code behind a scanned sticker: a scanner reads its whole link. Null for any other scan. */
export const stickerCodeFromScan = (raw: string): string | null => STICKER.exec(raw.trim())?.[1]?.toUpperCase() ?? null;

const productSchema = z.object({
  name: z.string(),
  display_name: z.string().nullable(),
  image_url: z.string().nullable(),
  size_ml: z.number().nullable(),
  variant: z.string().nullable(),
});
export type CheckedProduct = z.infer<typeof productSchema>;

/** public.piece_by_code */
export const pieceAnswerSchema = z.discriminatedUnion("state", [
  z.object({
    state: z.literal("sold"),
    product: productSchema,
    number: z.string(),
    /** Its day in Baghdad, `2026-12-12`. */
    sold_on: z.string(),
    /** Checks and phones since it was sold, this one in. */
    times: z.number(),
    phones: z.number(),
    copied: z.boolean(),
  }),
  z.object({ state: z.literal("not_sold"), product: productSchema }),
  z.object({ state: z.literal("unknown") }),
]);
export type PieceAnswer = z.infer<typeof pieceAnswerSchema>;
