import { governorateLabel } from "@scheniders/shared";
import { splitDozens } from "@scheniders/shared/wholesale";
import type { Paper } from "./schemas";

/**
 * The words on the papers a shop gets: the list, the receipt, its account. In
 * Iraqi Arabic whatever language the merchant's screen is in, like the messages
 * (messages.ts): the reader is the shop.
 */
export const PAPER = {
    list: "قائمة",
    trialList: "قائمة تصريف",
    sold: "انباع من التصريف",
    totalSold: "مجموع اللي انباع",
    trial: "تصريف",
    trialRule: "تدفع على اللي ينباع",
    onTrial: "بضاعة عندك تصريف، تدفع على اللي ينباع منها",
    to: "إلى",
    goods: "البضاعة",
    count: "العدد",
    price: "سعر القطعة",
    amount: "المبلغ",
    off: "خصم",
    total: "مجموع القائمة",
    before: "الحساب السابق",
    beforeHis: "إلك عدنا من قبل",
    paid: "الواصل",
    left: "الباقي",
    his: "إلك عدنا",
    clean: "حسابك صافي",
    due: "موعد الدفع",
    void: "ملغية",
    voidReceipt: "ملغي",
    receivedFrom: "وصلنا من",
    currency: "د.ع",
    leftOnYou: "الباقي عليك",
    settled: "تسددت",
    oldAccount: "حساب سابق",
    statement: "كشف حساب",
    day: "التاريخ",
    move: "الحركة",
    onYou: "عليك",
    earlier: "رصيد سابق",
    pay: "دفعة",
    back: "رجعت بضاعة",
    piece: "قطعة",
} as const;

type Forms = readonly [one: string, two: string, few: string, more: string];
const said = (many: number, [one, two, few, more]: Forms) => (many === 1 ? one : many === 2 ? two : many <= 10 ? `${many} ${few}` : `${many.toLocaleString("en-US")} ${more}`);

/** «درزنين و6 قطع» */
export function paperPieces(qty: number): string {
    const { dozens, pieces } = splitDozens(qty);
    return [dozens && said(dozens, ["درزن", "درزنين", "درازن", "درزن"]), pieces && said(pieces, ["قطعة", "قطعتين", "قطع", "قطعة"])].filter(Boolean).join(" و");
}
export const paperCartons = (count: number): string => said(count, ["كارتون واحد", "كارتونين", "كراتين", "كارتون"]);
export const paperDays = (days: number): string => said(days, ["يوم", "يومين", "أيام", "يوم"]);
export const paperCity = (city: string | null): string => (city ? governorateLabel(city, "ar") : "");
/** «قائمة 1027», «قائمة تصريف 1028», «انباع من التصريف». */
export const paperName = (paper: Pick<Paper, "kind" | "list_no">): string => (paper.kind === "sold" ? PAPER.sold : `${paper.kind === "trial" ? PAPER.trialList : PAPER.list} ${paper.list_no}`);
