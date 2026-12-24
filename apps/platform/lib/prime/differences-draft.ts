import type { PrimeStatementRow } from "@/lib/prime/statement";
import { primeCollectDiffers, primeFeeDiffers } from "@/lib/prime/statement";

type Translate = (key: string, vars?: Record<string, string | number>) => string;
type DraftRow = Pick<PrimeStatementRow, "caseId" | "receipt" | "primeCollect" | "primeFee" | "ours" | "kind">;

/** The longest message Prime's ticket takes (app/api/prime/tickets). */
export const PRIME_TICKET_MAX_CHARS = 1000;

const amount = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

/** The parcel as Prime can find it: our number and its case. */
function parcelName(row: DraftRow, t: Translate): string {
    const number = row.receipt ?? row.ours?.orderNumber ?? "";
    return row.caseId === null ? number : t("prime.diffTicket.parcel", { order: number, case: row.caseId });
}

/** One line per number that differs, ours against Prime's. */
function parcelLines(row: DraftRow, t: Translate): string[] {
    const name = parcelName(row, t);
    const lines: string[] = [];
    if (primeCollectDiffers(row)) lines.push(t("prime.diffTicket.price", { parcel: name, expected: amount.format(row.ours?.collect ?? 0), collected: amount.format(row.primeCollect) }));
    if (primeFeeDiffers(row)) lines.push(t("prime.diffTicket.fee", { parcel: name, expected: amount.format(row.ours?.fee ?? 0), fee: amount.format(row.primeFee) }));
    return lines;
}

/**
 * One message to Prime about every parcel of a statement whose amount or fee
 * is not ours, our number beside theirs. What does not fit in a ticket is
 * counted on the last line, never cut in the middle.
 */
export function primeDifferencesDraft(rows: readonly DraftRow[], paymentId: number, t: Translate): string {
    const parcels = rows.filter((r) => r.kind === "different").map((r) => parcelLines(r, t).join("\n"));
    const head = t("prime.diffTicket.head", { payment: paymentId, count: parcels.length });
    const foot = t("prime.diffTicket.foot");
    const draft = (shown: number) =>
        [head, ...parcels.slice(0, shown), ...(shown < parcels.length ? [t("prime.diffTicket.more", { count: parcels.length - shown })] : []), foot].join("\n");
    let shown = parcels.length;
    while (shown > 0 && draft(shown).length > PRIME_TICKET_MAX_CHARS) shown -= 1;
    return draft(shown);
}

/** The parcel the ticket about a whole statement hangs on: Prime opens tickets on a parcel it can place, a differing one first. */
export function primeDifferencesTicketOrder(rows: readonly DraftRow[]): { orderId: string; label: string } | null {
    const linked = rows.filter((r) => r.ours?.linked);
    const ours = (linked.find((r) => r.kind === "different") ?? linked[0])?.ours;
    return ours ? { orderId: ours.orderId, label: [ours.customerName, ours.orderNumber].filter(Boolean).join(" · ") } : null;
}
