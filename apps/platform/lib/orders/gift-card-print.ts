// =====================================================================
// Gift card print — the card that goes in with the gift (A6)
// =====================================================================
// The shopper's message as they wrote it, in the store's display font,
// "To" and "From" (or the anonymous signature) around it. Every piece of
// text the shopper typed is escaped: the message is plain text on the
// order and must stay plain text on paper. A print-only document, so it
// may set dir="rtl" (CLAUDE.md, Conventions).
// =====================================================================

import { GIFT_ANONYMOUS_SIGNATURE, normalizeGiftMessage } from "@scheniders/shared";
import { escapeHtml } from "@/lib/html-escape";

export interface GiftCardInput {
    message: string | null | undefined;
    recipientName: string | null | undefined;
    senderName: string | null | undefined;
    anonymous: boolean;
    /** The store's display font (brand kit), e.g. "Reem Kufi". */
    displayFont?: string | null;
}

/** A font family name safe to put in CSS and a Google Fonts URL, or null. */
function safeFont(name: string | null | undefined): string | null {
    const v = (name ?? "").trim();
    return /^[A-Za-z0-9 ]{2,60}$/.test(v) ? v : null;
}

/** What the card says under the message. */
export function giftCardSignature(input: Pick<GiftCardInput, "anonymous" | "senderName">): string {
    const sender = (input.senderName ?? "").trim();
    return input.anonymous || !sender ? GIFT_ANONYMOUS_SIGNATURE.ar : `من: ${sender}`;
}

/** The whole printable document. */
export function buildGiftCardHtml(input: GiftCardInput): string {
    const font = safeFont(input.displayFont) ?? "Reem Kufi";
    const message = normalizeGiftMessage(input.message ?? "");
    const to = (input.recipientName ?? "").trim();
    const fontHref = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(font).replace(/%20/g, "+")}:wght@500;700&display=swap`;
    return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<title>${escapeHtml(to ? `كارت ${to}` : "كارت الهدية")}</title>
<link rel="stylesheet" href="${escapeHtml(fontHref)}">
<style>
@page{size:A6 landscape;margin:0}
*{box-sizing:border-box}
html,body{margin:0;height:100%}
body{display:flex;align-items:center;justify-content:center;font-family:"${font}",system-ui,sans-serif;color:#2b2233;background:#fff}
.card{width:148mm;height:105mm;padding:12mm 14mm;display:flex;flex-direction:column;position:relative}
.card::before{content:"";position:absolute;inset:5mm;border:0.4mm dashed #b9a6d6;border-radius:4mm}
.to{font-size:11pt;color:#7a6d82}
.msg{flex:1;display:flex;align-items:center;font-size:20pt;font-weight:500;line-height:1.6;white-space:pre-line;overflow-wrap:anywhere;unicode-bidi:plaintext}
.from{font-size:13pt;font-weight:700;color:#6f4aa8;text-align:left}
</style>
</head>
<body>
<div class="card">
${to ? `<div class="to">إلى: ${escapeHtml(to)}</div>` : ""}
<div class="msg" dir="auto">${escapeHtml(message)}</div>
<div class="from">${escapeHtml(giftCardSignature(input))}</div>
</div>
</body>
</html>`;
}
