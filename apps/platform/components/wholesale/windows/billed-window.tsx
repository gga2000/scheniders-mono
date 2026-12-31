"use client";

import { useState } from "react";
import { Banknote, CalendarDays, Pencil, ReceiptText, RotateCcw, X } from "lucide-react";
import { QuietLink } from "@/components/layout/quiet-link";
import { useLanguage } from "@/hooks/use-language";
import { useWholesaleBill } from "@/hooks/use-wholesale";
import { useWholesaleMoves } from "@/hooks/use-wholesale-moves";
import { billMoney, dinarsLeft, leftOf } from "@/lib/wholesale/bill-money";
import { shortDay } from "@/lib/wholesale/days";
import { goodKey } from "@/lib/wholesale/goods";
import type { Bill } from "@/lib/wholesale/schemas";
import { piecesText } from "@/lib/wholesale/words";
import { cn, formatCount } from "@/lib/utils";
import { Amount } from "../amount";
import { DueChoice } from "../due-choice";
import { GoodPhoto } from "../good-photo";
import { CARD, DISPLAY, FILL_BUTTON, GREEN_WORDS, LINK_BUTTON, MAIN_BUTTON, NOTE, RED_WORDS } from "../look";
import { LoadState } from "../load-state";
import { useWholesaleWindow } from "../window-context";
import { Frame } from "./frame";
import { WindowShop, WindowWaiting } from "./pick-shop";

/** One bill of a supplier: what each piece cost at his door, what is left to pay, and every way back. */
export function BilledWindow({ billId, fresh, onClose }: { billId: string; fresh?: "new" | "changed"; onClose: () => void }) {
    const { t } = useLanguage();
    const read = useWholesaleBill(billId);
    if (read.data) return <Billed bill={read.data} fresh={fresh} onClose={onClose} />;
    return <Frame title={t("wholesale.bill.title")} icon={ReceiptText} onClose={onClose}><LoadState read={read} waiting={<WindowWaiting />}>{() => null}</LoadState></Frame>;
}

function Billed({ bill, fresh, onClose }: { bill: Bill; fresh?: "new" | "changed"; onClose: () => void }) {
    const { t } = useLanguage();
    const { open, mayWrite } = useWholesaleWindow();
    const { press, said, busy } = useWholesaleMoves();
    const goods = bill.lines.length > 0;
    const live = !bill.voided;
    const cross = async (out: boolean) => {
        if (!(await press((calls) => calls.crossBill(bill.id, out)))) return;
        onClose();
        said(t(out ? "wholesale.bill.didOut" : "wholesale.bill.didBack", { name: bill.supplier }), () => void press((calls) => calls.crossBill(bill.id, !out)));
    };
    return (
        <Frame
            title={t(goods ? "wholesale.bill.title" : "wholesale.owe.title")} icon={ReceiptText} size={goods ? "l" : "s"} onClose={onClose} head={<WindowShop name={bill.supplier} />}
            footer={mayWrite && !bill.replaced && (live ? (
                <>
                    <button type="button" disabled={busy} onClick={() => void cross(true)} className={cn(FILL_BUTTON, "min-h-14 px-5")}><X className="size-[18px]" aria-hidden="true" />{t("wholesale.bill.cross")}</button>
                    <button type="button" onClick={() => open(goods ? { kind: "bill", editId: bill.id } : { kind: "owe", editId: bill.id })} className={cn(FILL_BUTTON, "min-h-14 px-5")}><Pencil className="size-[18px]" aria-hidden="true" />{t("wholesale.bill.edit")}</button>
                    {leftOf({ total: bill.total, paid: paidOf(bill) }) > 0 && <button type="button" onClick={() => open({ kind: "payBill", billId: bill.id })} className={cn(MAIN_BUTTON, "ms-auto min-h-14 px-6 text-base max-md:w-full")}><Banknote className="size-5" aria-hidden="true" />{t("wholesale.payBill.title")}</button>}
                </>
            ) : <button type="button" disabled={busy} onClick={() => void cross(false)} className={cn(MAIN_BUTTON, "min-h-14 px-6 text-base")}><RotateCcw className="size-5" aria-hidden="true" />{t("wholesale.bill.bringBack")}</button>)}
        >
            {fresh && live && goods && <p role="status" className="mb-4 rounded-[18px] bg-[#1d6b40] px-4 py-3 text-base font-bold leading-relaxed text-white [unicode-bidi:plaintext]">{t(fresh === "new" ? "wholesale.bill.saved" : "wholesale.bill.changed", { pieces: piecesText(t, bill.lines.reduce((sum, line) => sum + (line.product_id ? line.qty : 0), 0)) })}</p>}
            {!live && <p className={cn(NOTE, "mb-4 rounded-[18px] px-4 py-3 text-base font-bold")}>{t(bill.replaced ? "wholesale.bill.isReplaced" : "wholesale.bill.isOut")}</p>}
            {goods ? <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]"><Goods bill={bill} /><Money bill={bill} live={live} /></div> : <Money bill={bill} live={live} />}
        </Frame>
    );
}

const paidOf = (bill: Bill): number => bill.pays.reduce((sum, pay) => sum + pay.amount, 0);

function Goods({ bill }: { bill: Bill }) {
    const { t } = useLanguage();
    return (
        <ul className={cn(CARD, "divide-y divide-(--card-border) px-4")}>
            {bill.lines.map((line, i) => (
                <li key={`${i}:${goodKey(line)}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                    <GoodPhoto src={line.image} size={52} />
                    <div className="min-w-0 flex-1 basis-40">
                        <p title={line.name} className="truncate text-[17px] font-bold text-foreground"><bdi>{line.name}</bdi></p>
                        <p className="text-sm font-medium text-muted-foreground [unicode-bidi:plaintext]">{t("wholesale.bill.times", { pieces: piecesText(t, line.qty), unit: billMoney(line.unit, bill.currency) })}</p>
                        {line.cost !== null && line.cost !== line.landed && <p className="text-sm font-medium text-muted-foreground [unicode-bidi:plaintext]">{t("wholesale.bill.mixed", { amount: formatCount(line.cost) })}</p>}
                        {line.product_id && line.unpriced && !bill.voided && <QuietLink href={`/products/${line.product_id}/edit`} className={cn("mt-0.5 inline-flex min-h-9 items-center text-sm font-bold underline underline-offset-4", RED_WORDS)}>{t(line.made ? "wholesale.bill.finishNew" : "wholesale.bill.noPrice")}</QuietLink>}
                    </div>
                    <div className="text-right">
                        <p className="text-[13px] font-semibold text-muted-foreground">{t("wholesale.bill.landed")}</p>
                        <p className={cn("text-[28px] font-bold leading-tight", DISPLAY, RED_WORDS)}><Amount value={line.landed} /></p>
                    </div>
                </li>
            ))}
        </ul>
    );
}

function Money({ bill, live }: { bill: Bill; live: boolean }) {
    const { t } = useLanguage();
    const { mayWrite } = useWholesaleWindow();
    const { press, said, busy } = useWholesaleMoves();
    const [choosing, setChoosing] = useState(false);
    const { currency } = bill;
    const owed = { total: bill.total, paid: paidOf(bill), currency, rate: bill.rate };
    const left = leftOf(owed);
    const late = left > 0 && bill.due_on !== null && bill.due_on < bill.today;
    const setDue = async (day: string | null) => {
        const was = bill.due_on;
        setChoosing(false);
        if (day !== was && (await press((calls) => calls.setBillDue(bill.id, day)))) said(t(day ? "wholesale.owe.didDay" : "wholesale.owe.didNoDay", { day: day ? shortDay(day) : "" }), () => void press((calls) => calls.setBillDue(bill.id, was)));
    };
    const crossPay = async (pay: Bill["pays"][number]) => {
        if (await press((calls) => calls.crossBillPay(pay.id, true))) said(t("wholesale.payBill.didOut", { amount: billMoney(pay.amount, currency) }), () => void press((calls) => calls.crossBillPay(pay.id, false)));
    };
    const costs: [string, string][] = [
        ...(bill.shipping ? [[t("wholesale.bill.shipping"), billMoney(bill.shipping, currency)] as [string, string]] : []),
        ...(bill.lines.length && bill.customs ? [[t("wholesale.bill.customs"), `${bill.customs}%`] as [string, string]] : []),
        ...(bill.work ? [[t("wholesale.bill.work"), formatCount(bill.work)] as [string, string]] : []),
    ];
    return (
        <div className="grid gap-4">
            <section className={cn(CARD, "px-5 py-4")}>
                <p className="text-[15px] font-semibold text-muted-foreground">{t(left ? "wholesale.owe.left" : "wholesale.owe.allPaid")}</p>
                <p className={cn("text-[44px] font-bold leading-tight", DISPLAY, !left ? GREEN_WORDS : late ? RED_WORDS : "text-foreground")} dir="ltr">{billMoney(left || bill.total, currency)}</p>
                {left > 0 && currency === "usd" && <p className="text-[15px] font-medium text-muted-foreground [unicode-bidi:plaintext]">{t("wholesale.owe.today", { amount: formatCount(dinarsLeft(owed, bill.usd_rate)) })}</p>}
                {live && left > 0 && (
                    <div className="mt-3 border-t border-(--card-border) pt-2">
                        <div className="flex items-center justify-between gap-3">
                            <p className={cn("text-base font-bold [unicode-bidi:plaintext]", late ? RED_WORDS : "text-foreground")}>{bill.due_on ? t(late ? "wholesale.owe.wasDue" : "wholesale.owe.due", { day: shortDay(bill.due_on) }) : t("wholesale.owe.noDay")}</p>
                            {mayWrite && <button type="button" aria-expanded={choosing} disabled={busy} onClick={() => setChoosing(!choosing)} className={cn(LINK_BUTTON, "no-underline")}><CalendarDays className="size-4" aria-hidden="true" />{t("wholesale.owe.changeDay")}</button>}
                        </div>
                        {choosing && <div className="mb-1 mt-2"><DueChoice from={bill.today} least={bill.today} value={bill.due_on} onPick={(day) => void setDue(day)} /></div>}
                    </div>
                )}
            </section>
            {bill.pays.length > 0 && (
                <section className={cn(CARD, "px-5 pb-1.5 pt-3.5")}>
                    <h3 className={cn("text-[19px] font-bold text-foreground", DISPLAY)}>{t("wholesale.payBill.done")}</h3>
                    <ul className="divide-y divide-(--card-border)">
                        {bill.pays.map((pay) => (
                            <li key={pay.id} className="flex min-h-[54px] items-center gap-3 py-1.5">
                                <span className="min-w-0 flex-1 text-[15px] font-medium text-muted-foreground [unicode-bidi:plaintext]">{shortDay(pay.day)}{currency === "usd" && `${t("wholesale.comma")}${t("wholesale.payBill.dinars", { amount: formatCount(pay.dinars) })}`}</span>
                                <b dir="ltr" className={cn("text-lg", GREEN_WORDS)}>{billMoney(pay.amount, currency)}</b>
                                {live && mayWrite && <button type="button" disabled={busy} aria-label={t("wholesale.payBill.cross", { amount: billMoney(pay.amount, currency) })} onClick={() => void crossPay(pay)} className="-me-2 grid size-11 place-items-center rounded-full text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground"><X className="size-[18px]" aria-hidden="true" /></button>}
                            </li>
                        ))}
                    </ul>
                </section>
            )}
            <dl className={cn(CARD, "grid gap-1.5 px-5 py-3.5 text-[15px]")}>
                {[[t("wholesale.bill.day"), shortDay(bill.day)], [t("wholesale.bill.total"), billMoney(bill.total, currency)], ...(bill.rate ? [[t("wholesale.bill.rate"), formatCount(bill.rate)]] : []), ...costs, ...(bill.note ? [[t("wholesale.write.note"), bill.note]] : [])].map(([words, value]) => (
                    <div key={words} className="flex items-baseline justify-between gap-4"><dt className="shrink-0 font-semibold text-muted-foreground">{words}</dt><dd className="min-w-0 font-bold text-foreground [overflow-wrap:anywhere]"><bdi>{value}</bdi></dd></div>
                ))}
            </dl>
        </div>
    );
}
