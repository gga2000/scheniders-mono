import { escapeHtml } from "@/lib/html-escape";

/** A printable page about Prime money: totals on top, every parcel under. Amounts are whole IQD, or null for a dash. */
export interface PrimePrintPage {
    language: string;
    shop: string;
    title: string;
    /** Short facts under the title: the payment's date, how many parcels, whether it was approved. */
    facts: readonly { label: string; value: string }[];
    totals: readonly { label: string; amount: number }[];
    tables: readonly PrimePrintTable[];
    foot: string;
    currency: string;
}

export interface PrimePrintTable {
    heading?: string;
    /** `money` columns are right-aligned numbers and are summed in the last row when `sum` is set. */
    columns: readonly { label: string; money?: boolean; sum?: boolean }[];
    rows: readonly (readonly (string | number | null)[])[];
    totalLabel?: string;
}

const amount = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

/** A whole number with a real minus, isolated so it keeps its order inside Arabic text. */
function money(value: number): string {
    return `<span class="num">${value < 0 ? "−" : ""}${amount.format(Math.abs(value))}</span>`;
}

function cell(value: string | number | null, isMoney: boolean): string {
    if (value === null || value === "") return isMoney ? '<td class="money">—</td>' : "<td></td>";
    if (isMoney && typeof value === "number") return `<td class="money">${money(value)}</td>`;
    return `<td><bdi>${escapeHtml(String(value))}</bdi></td>`;
}

function table({ heading, columns, rows, totalLabel }: PrimePrintTable): string {
    const head = columns.map((c) => `<th${c.money ? ' class="money"' : ""}>${escapeHtml(c.label)}</th>`).join("");
    const body = rows.map((r) => `<tr>${r.map((v, i) => cell(v, columns[i]?.money === true)).join("")}</tr>`).join("");
    const sum = (i: number) => rows.reduce((total, r) => total + (typeof r[i] === "number" ? (r[i] as number) : 0), 0);
    const totals = totalLabel
        ? `<tr class="sum">${columns.map((c, i) => (i === 0 ? `<td>${escapeHtml(totalLabel)}</td>` : c.sum ? `<td class="money">${money(sum(i))}</td>` : "<td></td>")).join("")}</tr>`
        : "";
    return `${heading ? `<h2>${escapeHtml(heading)}</h2>` : ""}<table><thead><tr>${head}</tr></thead><tbody>${body}${totals}</tbody></table>`;
}

/**
 * The page the accountant gets, as one A4 HTML document for the browser's
 * print window (or its «save as PDF»). Printed Arabic reads right to left;
 * this is paper, never part of the app's own pages.
 */
export function primePrintDocument(page: PrimePrintPage): string {
    const rtl = page.language === "ar";
    const facts = page.facts.map((f) => `<div><span>${escapeHtml(f.label)}</span><b><bdi>${escapeHtml(f.value)}</bdi></b></div>`).join("");
    const totals = page.totals.map((x) => `<div><span>${escapeHtml(x.label)}</span><b>${money(x.amount)} <small>${escapeHtml(page.currency)}</small></b></div>`).join("");
    return `<!DOCTYPE html>
<html lang="${rtl ? "ar" : "en"}" dir="${rtl ? "rtl" : "ltr"}">
<head>
<meta charset="UTF-8">
<title>${escapeHtml(page.title)}</title>
<style>
  @page { size: A4; margin: 14mm 12mm; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: Tahoma, Arial, sans-serif; font-size: 11px; color: #111; background: #fff; }
  .head { display: flex; justify-content: space-between; align-items: flex-end; gap: 8mm; border-bottom: 2px solid #111; padding-bottom: 4mm; }
  .shop { font-size: 13px; color: #555; }
  h1 { font-size: 20px; margin-top: 1mm; }
  .facts { display: flex; flex-wrap: wrap; gap: 2mm 8mm; margin: 4mm 0; }
  .facts > div > span, .totals > div > span { display: block; color: #555; font-size: 10px; margin-bottom: 0.6mm; }
  .totals { display: flex; border: 1px solid #111; margin-bottom: 6mm; }
  .totals div { flex: 1; padding: 3mm 4mm; }
  .totals div + div { border-inline-start: 1px solid #ccc; }
  .totals b { font-size: 16px; }
  .totals small { font-size: 10px; font-weight: 400; color: #555; }
  h2 { font-size: 13px; margin: 6mm 0 2mm; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 4mm; }
  thead { display: table-header-group; }
  th { text-align: start; font-size: 10px; color: #555; font-weight: 600; border-bottom: 1px solid #111; padding: 1.6mm 1.5mm; }
  td { padding: 1.5mm; border-bottom: 1px solid #ddd; }
  tr { break-inside: avoid; }
  th.money, td.money { text-align: right; white-space: nowrap; }
  .num { direction: ltr; unicode-bidi: isolate; font-variant-numeric: tabular-nums; }
  tr.sum td { font-weight: 700; border-top: 1.5px solid #111; border-bottom: none; padding-top: 2.4mm; }
  .foot { margin-top: 6mm; color: #777; font-size: 10px; }
</style>
</head>
<body>
<div class="head"><div><div class="shop">${escapeHtml(page.shop)}</div><h1>${escapeHtml(page.title)}</h1></div></div>
<div class="facts">${facts}</div>
<div class="totals">${totals}</div>
${page.tables.map(table).join("\n")}
<p class="foot">${escapeHtml(page.foot)}</p>
</body>
</html>`;
}
