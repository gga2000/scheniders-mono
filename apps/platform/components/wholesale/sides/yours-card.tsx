"use client";

import { useState } from "react";
import { Banknote, Check } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { billMoney, leftOf } from "@/lib/wholesale/bill-money";
import { goingOut } from "@/lib/wholesale/cash-line";
import { daysAgo, shortDay } from "@/lib/wholesale/days";
import type { OwedBill, Sides } from "@/lib/wholesale/schemas";
import { dayAheadText, piecesText } from "@/lib/wholesale/words";
import { cn, formatCount } from "@/lib/utils";
import { Amount } from "../amount";
import { CARD, DISPLAY, FILL_BUTTON, LINK_BUTTON, RED_WORDS } from "../look";
import { ShopName } from "../shop-name";
import { useWholesaleWindow } from "../window-context";

/** What he owes: each supplier in the supplier's own money, the nearest day first. */
export function YoursCard({ sides }: { sides: Sides }) {
    const { t, language } = useLanguage();
    const { open, mayWrite } = useWholesaleWindow();
    const [seePaid, setSeePaid] = useState(false);
    const { today } = sides;
    const going = goingOut(sides);
    const paid = sides.bills.filter((bill) => bill.paid_on !== null);
    const dueWords = (bill: OwedBill) => {
        if (!bill.due_on) return t("wholesale.owe.noDay");
        return bill.due_on < today ? t("wholesale.ask.late", { count: daysAgo(today, bill.due_on) }) : t("wholesale.need.due", { day: dayAheadText(t, language, today, bill.due_on) });
    };
    const row = (bill: OwedBill, words: string, money: string, late: boolean) => (
        <button type="button" onClick={() => open({ kind: "billed", billId: bill.id })} className="flex min-w-0 flex-1 items-center gap-3 text-left hover:underline hover:underline-offset-4">
            <span className="min-w-0 flex-1">
                <ShopName name={bill.supplier} />
                <span className={cn("block truncate text-sm font-medium [unicode-bidi:plaintext]", late ? RED_WORDS : "text-muted-foreground")}>{[words, bill.pieces > 0 && piecesText(t, bill.pieces)].filter(Boolean).join(t("wholesale.comma"))}</span>
            </span>
            <span className="text-right"><b dir="ltr" className={cn("block text-xl leading-tight text-foreground", DISPLAY)}>{money}</b>{bill.currency === "usd" && bill.paid_on === null && <Amount value={going.find((one) => one.bill === bill)?.amount ?? 0} className="text-[13px] font-medium text-muted-foreground" />}</span>
        </button>
    );
    return (
        <section className={cn(CARD, "px-5 pb-2 pt-4")}>
            <h2 className="text-base font-bold text-foreground">{t("wholesale.sides.yours")}</h2>
            <p className={cn("text-[clamp(38px,4vw,52px)] font-bold leading-tight", DISPLAY, RED_WORDS)}><Amount value={going.reduce((sum, one) => sum + one.amount, 0)} /></p>
            {!going.length && <p className="flex items-center gap-2 py-4 text-sm font-semibold text-muted-foreground"><Check className="size-5 text-[#1f7a4a]" aria-hidden="true" />{t("wholesale.sides.yoursNone")}</p>}
            <ul className="mt-1 divide-y divide-(--card-border)">
                {going.map(({ bill }) => (
                    <li key={bill.id} className="flex min-h-[67px] items-center gap-3 py-2.5">
                        {row(bill, dueWords(bill), billMoney(leftOf(bill), bill.currency), bill.due_on !== null && bill.due_on < today)}
                        {mayWrite && <button type="button" aria-label={t("wholesale.sides.payTo", { name: bill.supplier, amount: formatCount(leftOf(bill)) })} onClick={() => open({ kind: "payBill", billId: bill.id })} className={FILL_BUTTON}><Banknote className="size-[18px]" aria-hidden="true" />{t("wholesale.sides.pay")}</button>}
                    </li>
                ))}
                {seePaid && paid.map((bill) => <li key={bill.id} className="flex min-h-[67px] items-center gap-3 py-2.5 opacity-75">{row(bill, t("wholesale.sides.paidOn", { day: shortDay(bill.paid_on ?? bill.day) }), billMoney(bill.total, bill.currency), false)}</li>)}
            </ul>
            {paid.length > 0 && <button type="button" aria-expanded={seePaid} onClick={() => setSeePaid(!seePaid)} className={LINK_BUTTON}>{seePaid ? t("wholesale.sides.hidePaid") : t("wholesale.sides.seePaid", { count: paid.length })}</button>}
        </section>
    );
}
