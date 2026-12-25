/**
 * The stickers of «فحص القطعة الأصلية»: a QR that opens the store's check page
 * for one piece, with its code under it. On the shipping label paper every shop
 * has (80 × 120 mm, cut along the dotted lines) or one by one on a 50 × 30 mm
 * roll. Printed documents may be right to left; the app itself stays LTR.
 */
import { pieceCheckPath } from "@scheniders/shared";
import { escapeHtml } from "@/lib/html-escape";
import { qrSvg } from "@/lib/print-codes";

export const STICKER_PAPERS = ["receipt", "roll"] as const;
export type StickerPaper = (typeof STICKER_PAPERS)[number];

/** Three across and four down on one shipping label. */
export const STICKERS_PER_RECEIPT = 12;

/** The size of one printed sheet, in millimetres. */
export const STICKER_SHEET_MM: Record<StickerPaper, { width: number; height: number }> = {
    receipt: { width: 80, height: 120 },
    roll: { width: 50, height: 30 },
};

const SAY = "تأكد من قطعتك";

const LAYOUT: Record<StickerPaper, string> = {
    receipt: `
  .sheet { display: grid; grid-template-columns: repeat(3, 1fr); grid-template-rows: repeat(4, 1fr); }
  .sticker { flex-direction: column; justify-content: center; gap: 0.6mm; border: 0 dotted #000; border-width: 0 0 0.25mm 0.25mm; text-align: center; }
  .sticker:nth-child(3n) { border-left-width: 0; }
  .sticker:nth-child(n + 10) { border-bottom-width: 0; }
  .shop { display: none; }
  .say { font-size: 7pt; }
  .code { font-size: 6pt; }`,
    roll: `
  .sticker { height: 100%; justify-content: center; gap: 2mm; padding: 0 2mm; }
  .words { flex: 1; }
  .shop { font-size: 9pt; font-weight: 700; line-height: 1.2; max-height: 2.4em; overflow: hidden; }
  .say { font-size: 8pt; margin-top: 1mm; }
  .code { font-size: 7pt; margin-top: 1mm; text-align: right; }`,
};

export function pieceStickersHtml({ shop, storeUrl, codes, paper }: { shop: string; storeUrl: string; codes: readonly string[]; paper: StickerPaper }): string {
    const { width, height } = STICKER_SHEET_MM[paper];
    const perSheet = paper === "receipt" ? STICKERS_PER_RECEIPT : 1;
    const sticker = (code: string) =>
        `<div class="sticker">${qrSvg(`${storeUrl}${pieceCheckPath(code)}`, { moduleSteps: 2, maxSizeMm: 22 })}<div class="words"><p class="shop">${escapeHtml(shop)}</p><p class="say">${SAY}</p><p class="code">${escapeHtml(code)}</p></div></div>`;
    const sheets: string[] = [];
    for (let i = 0; i < codes.length; i += perSheet) {
        sheets.push(`<section class="sheet">${codes.slice(i, i + perSheet).map(sticker).join("")}</section>`);
    }
    return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8">
<title>${escapeHtml(shop)}</title>
<style>
  @page { size: ${width}mm ${height}mm; margin: 0; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: Tahoma, Arial, sans-serif; color: #000; background: #fff; }
  .sheet { width: ${width}mm; height: ${height}mm; overflow: hidden; break-after: page; }
  .sheet:last-child { break-after: auto; }
  .sticker { display: flex; align-items: center; }
  .sticker svg { display: block; flex: none; }
  .say { font-weight: 700; line-height: 1.2; }
  .code { font-family: "Courier New", monospace; font-weight: 700; direction: ltr; unicode-bidi: isolate; letter-spacing: 0.02em; }${LAYOUT[paper]}
</style>
</head>
<body>
${sheets.join("\n")}
</body>
</html>`;
}
