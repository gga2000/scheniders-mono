import type { Plan } from "@scheniders/shared/wholesale";
import { WHOLESALE_WORDS } from "@scheniders/shared/wholesale-words";
import { formatCount } from "@/lib/utils";
import { daysAgo, fullDay, shortDay, weekdayOf } from "./days";
import { PAPER, paperCartons, paperDays, paperName, paperPieces } from "./paper-words";
import type { Paper, PayMethod } from "./schemas";

/**
 * What a shop reads on WhatsApp. Always Iraqi Arabic, whatever language the
 * merchant's screen is in: the reader is the shop. Nothing is sent by itself;
 * each text opens in the merchant's own WhatsApp, and they press send.
 */

const n = formatCount;

export const whoOf = (shop: { name: string; contact: string | null }): string => shop.contact || shop.name;

/** «الباقي عليك 250,000», «إلك عدنا 40,000», «حسابك صافي». */
const standsAt = (balance: number): string => (balance > 0 ? `الباقي عليك ${n(balance)}` : balance < 0 ? `إلك عدنا ${n(-balance)}` : "حسابك صافي");

/** The shop's own page. Whoever has it sees the shop's prices and account, so it goes to the shop alone. */
export const linkText = (who: string, url: string): string => `هلا ${who}، هذا رابطك الخاص عدنا. بيه أسعارك وحسابك، وتطلب منه بأي وقت.\n${url}`;

/** Under a message about the account, for a shop whose page is open: it opens on the account (app/s/[tenant]/w/[code] in the store). */
export const withLink = (words: string, url: string | null): string => (url ? `${words}\n\nحسابك كامل برابطك:\n${url}?see=account` : words);

export const askText = (who: string, balance: number, amount: number): string =>
    amount < balance ? `هلا ${who}، شلونك؟ حسابك عدنا ${n(balance)}. تكدر تدز ${n(amount)} اليوم؟` : `هلا ${who}، شلونك؟ حسابك عدنا ${n(balance)}. تكدر تدزه اليوم؟`;

/** «باجر», «الخميس», «الخميس 14/1» when it is more than a week away. */
const byDay = (today: string, day: string): string => {
    const days = daysAgo(day, today);
    const name = `ال${WHOLESALE_WORDS.ar.weekday(weekdayOf(day))}`;
    return days <= 0 ? "اليوم" : days === 1 ? "باجر" : days <= 7 ? `يوم ${name}` : `يوم ${name} ${shortDay(day)}`;
};

/** He needs it by a day, and asks before that. The reason is his own to say. */
export const needText = (who: string, balance: number, amount: number, today: string, day: string): string =>
    `هلا ${who}، شلونك؟ حسابك عدنا ${n(balance)}. أحتاج منك ${amount < balance ? n(amount) : "الحساب كله"} لحد ${byDay(today, day)}. تكدر؟`;

/** New goods, at the shop's own prices. */
export function freshText(who: string, lines: readonly { name: string; price: number }[], url: string | null): string {
    return [`هلا ${who}، وصلتنا بضاعة جديدة:`, "", ...lines.map((line) => `${line.name}: ${n(line.price)}`), "", ...(url ? ["شوفها واطلبها من رابطك:", url] : ["كم درزن أجهزلك؟"])].join("\n");
}

/** The day one step of an agreed plan falls. */
export const stepText = (who: string, amount: number, balance: number): string =>
    `هلا ${who}، شلونك؟ اليوم قسطك ${n(amount)}.${balance > amount ? ` يبقى بعده ${n(balance - amount)}.` : " وبيه يخلص الحساب."}`;

/** A debt in weekly steps, for the shop to agree to. */
export function planText(who: string, plan: Pick<Plan, "total" | "step" | "first_on">, ends: string, url: string | null): string {
    return [
        `هلا ${who}، حسابك عدنا ${n(plan.total)}. حتى ما يثكل عليك، قسمناه إلك:`,
        `${n(plan.step)} ${WHOLESALE_WORDS.ar.every(plan.first_on)}، أول قسط يوم ${shortDay(plan.first_on)} وآخر قسط يوم ${shortDay(ends)}.`,
        ...(url ? ["", "إذا يناسبك وافق عليه من رابطك:", `${url}?see=account`] : ["يناسبك؟"]),
    ].join("\n");
}

export const greetText = (who: string, days: number): string =>
    `هلا ${who}، شلونك؟ صارلك ${paperDays(days)} ما مريت علينا. تحتاج شي من عندنا؟`;

export const METHOD_NAME: Record<PayMethod, string> = { cash: "كاش", zain: "زين كاش", transfer: "حوالة" };

/** A list, goods left on trial, or what a count found sold of them. */
export function listText(paper: Paper, merchant: string): string {
    const trial = paper.kind === "trial";
    const account = !trial || paper.paid > 0;
    return [
        ...(paper.kind === "sold" ? ["هذا اللي انباع من بضاعة التصريف اللي عندك.", merchant] : [`${paperName(paper)} من ${merchant}`]),
        `إلى: ${paper.shop.name}، ${fullDay(paper.day)}`,
        "",
        ...paper.lines.map((l) => `${l.name}: ${paperPieces(l.qty)} × ${n(l.price)} = ${n(l.qty * l.price)}`),
        "",
        ...(paper.off ? [`خصم: ${n(paper.off)}`] : []),
        `${paper.kind === "sold" ? PAPER.totalSold : PAPER.total}: ${n(paper.amount)}`,
        ...(trial ? [`${PAPER.trial}: ${PAPER.trialRule}`] : []),
        ...(account && paper.before ? [paper.before > 0 ? `الحساب السابق: ${n(paper.before)}` : `إلك عدنا من قبل: ${n(-paper.before)}`] : []),
        ...(paper.paid ? [`الواصل: ${n(paper.paid)}`] : []),
        ...(account ? [standsAt(paper.after)] : []),
        ...(paper.due_on ? [`موعد الدفع: ${fullDay(paper.due_on)}`] : []),
        ...(paper.note ? ["", paper.note] : []),
    ].join("\n");
}

export function receiptText(paper: Paper, merchant: string): string {
    return [
        `وصل من ${merchant}، ${fullDay(paper.day)}`,
        `وصلنا من ${paper.shop.name}: ${n(paper.amount)} د.ع${paper.method ? ` (${METHOD_NAME[paper.method]})` : ""}`,
        ...(paper.closed ?? []).filter((c) => c.list_no !== null && c.left === 0).map((c) => `قائمة ${c.list_no} تسددت`),
        `${standsAt(paper.after)}`,
    ].join("\n");
}

export const accountText = (who: string, balance: number, merchant: string, today: string): string =>
    `هلا ${who}، ${balance ? standsAt(balance) : "حسابك عدنا صافي"} لحد يوم ${fullDay(today)}. الرقم صحيح؟\n${merchant}`;

/** After a payment was corrected, dropped or moved, for a shop that may have had its receipt. */
export const correctedText = (who: string, now: number, before: number, balance: number): string => `هلا ${who}، صلّحنا الوصل: المبلغ ${n(now)} مو ${n(before)}. ${standsAt(balance)}.`;
export const droppedText = (who: string, amount: number, balance: number): string => `العفو ${who}، وصل الـ ${n(amount)} انكتب بالغلط. ${standsAt(balance)}.`;
export const cancelledListText = (who: string, listNo: number): string => `هلا ${who}، قائمة ${listNo} انلغت وما انحسبت عليك.`;
export const onTheRoadText = (who: string, listNo: number, cartons: number): string =>
    `هلا ${who}، قائمة ${listNo} طلعتلك، ${paperCartons(cartons)}. بالعافية عليك.`;
