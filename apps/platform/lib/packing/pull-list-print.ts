import type { PullLine } from "@/lib/packing/pull-list";

function escapeHtml(value: string | number): string {
    return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/**
 * The pull list as a printed strip, 80 mm wide like the label roll, so it comes
 * out of the same printer the labels do. A print-only document (never part of
 * the app's pages), so it reads right to left like the labels.
 */
export function pullListDocument(lines: readonly PullLine[], words: { title: string; summary: string; openBox: string }): string {
    const rows = lines
        .map(
            (line) =>
                `<tr><td class="box"></td><td class="name">${escapeHtml(line.name)}${line.variantName ? ` · ${escapeHtml(line.variantName)}` : ""}${
                    line.openBox ? ` <small>(${escapeHtml(words.openBox)})</small>` : ""
                }</td><td class="n">${escapeHtml(line.amount ?? line.pieces)}</td></tr>`,
        )
        .join("");
    return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${escapeHtml(words.title)}</title><style>
@page { size: 80mm auto; margin: 4mm; }
body { font-family: system-ui, "Segoe UI", Tahoma, sans-serif; color: #000; margin: 0; }
h1 { font-size: 16px; margin: 0 0 2px; }
p { font-size: 11px; margin: 0 0 8px; }
table { width: 100%; border-collapse: collapse; }
td { border-top: 1px solid #000; padding: 6px 2px; font-size: 13px; vertical-align: middle; }
td.box { width: 14px; } td.box::before { content: ""; display: block; width: 11px; height: 11px; border: 1.5px solid #000; }
td.n { width: 34px; text-align: left; font-size: 18px; font-weight: 700; }
small { font-size: 10px; }
</style></head><body><h1>${escapeHtml(words.title)}</h1><p>${escapeHtml(words.summary)}</p><table>${rows}</table></body></html>`;
}
