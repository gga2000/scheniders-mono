"use client";

import { useState, type ReactNode } from "react";
import { NotebookPen, PenLine } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { billMoney } from "@/lib/wholesale/bill-money";
import { inCurrency, type BillDraft, type BillView } from "@/lib/wholesale/bill-draft";
import { dayAfter } from "@/lib/wholesale/days";
import { cn, formatCount } from "@/lib/utils";
import { AmountField } from "../../amount-field";
import { BillField } from "../../dollar-field";
import { DueChoice } from "../../due-choice";
import { CARD, CHOICE, DISPLAY, FIELD, LINK_BUTTON } from "../../look";
import { RateField } from "../../rate-field";
import { Segments } from "../../segments";
import { SupplierField } from "../../supplier-field";

/** How far back a bill can be from. */
const OLDEST = 400;
const MOST_CUSTOMS = 100;

interface BillRailProps {
    draft: BillDraft;
    view: BillView;
    today: string;
    suppliers: readonly string[];
    /** Already paid on it, so its money cannot change to another kind. */
    paid: boolean;
    editing: boolean;
    onChange: (draft: BillDraft) => void;
}

/** Whose bill it is, what it took to bring the goods here, and how it is paid. */
export function BillRail({ draft, view, today, suppliers, paid, editing, onChange }: BillRailProps) {
    const { t } = useLanguage();
    const { currency } = draft;
    const [noted, setNoted] = useState(false);
    const [otherTotal, setOtherTotal] = useState(draft.total !== null);
    const set = (change: Partial<BillDraft>) => onChange({ ...draft, ...change });
    const usd = currency === "usd";
    return (
        <div className="grid gap-4">
            <section className={cn(CARD, "grid gap-4 px-5 py-4")}>
                <Field words={t("wholesale.bill.who")} id="wholesale-supplier"><SupplierField id="wholesale-supplier" value={draft.supplier} known={suppliers} placeholder={t("wholesale.owe.whoPlace")} onChange={(supplier) => set({ supplier })} /></Field>
                <Field words={t("wholesale.bill.day")} id="wholesale-bill-day"><input id="wholesale-bill-day" type="date" value={draft.day} min={dayAfter(today, -OLDEST)} max={today} onChange={(e) => { if (e.target.value) set({ day: e.target.value, dueOn: draft.dueOn && draft.dueOn < e.target.value ? null : draft.dueOn }); }} className={cn(FIELD, "dark:[color-scheme:dark]")} /></Field>
                <div className="grid grid-cols-2 items-start gap-3">
                    <Field words={t("wholesale.bill.money")}><Segments label={t("wholesale.bill.money")} disabled={paid} options={[["usd", t("wholesale.bill.usd")], ["iqd", t("wholesale.bill.iqd")]]} value={currency} onPick={(next) => onChange(inCurrency(draft, next))} className="min-h-12 items-center" /></Field>
                    {usd && <Field words={t("wholesale.bill.rate")} id="wholesale-bill-rate"><RateField id="wholesale-bill-rate" value={draft.rate} onRate={(rate) => set({ rate })} /></Field>}
                </div>
            </section>
            <section className={cn(CARD, "grid gap-3 px-5 py-4")}>
                <h3 className={cn("text-[19px] font-bold text-foreground", DISPLAY)}>{t("wholesale.bill.way")}</h3>
                <Line words={t("wholesale.bill.shipping")} id="wholesale-bill-shipping"><BillField id="wholesale-bill-shipping" currency={currency} value={draft.shipping} placeholder="0" onAmount={(shipping) => set({ shipping })} className={SMALL} /></Line>
                <Line words={t("wholesale.bill.customs")} id="wholesale-bill-customs">
                    <span className={cn(SMALL, "flex items-center gap-1 focus-within:border-foreground/60")} dir="ltr"><AmountField id="wholesale-bill-customs" value={draft.customs} placeholder="0" onAmount={(customs) => set({ customs: Math.min(MOST_CUSTOMS, customs) })} className="w-full min-w-0 bg-transparent text-right outline-none" /><span aria-hidden="true" className="opacity-55">%</span></span>
                </Line>
                <Line words={t("wholesale.bill.work")} id="wholesale-bill-work"><AmountField id="wholesale-bill-work" value={draft.work} placeholder="0" onAmount={(work) => set({ work })} className={cn(SMALL, "text-right")} /></Line>
                {(draft.shipping > 0 || draft.work > 0) && draft.lines.length > 1 && <Field words={t("wholesale.bill.spread")}><Segments label={t("wholesale.bill.spread")} options={[["value", t("wholesale.bill.byValue")], ["piece", t("wholesale.bill.byPiece")]]} value={draft.spread} onPick={(spread) => set({ spread })} /></Field>}
            </section>
            <section className={cn(CARD, "grid gap-3 px-5 py-4")}>
                <div className="flex items-baseline justify-between gap-3">
                    <h3 className="text-[15px] font-semibold text-muted-foreground">{t("wholesale.bill.total")}</h3>
                    {!otherTotal && <b className={cn("text-[28px] leading-none text-foreground", DISPLAY)} dir="ltr">{billMoney(view.total, currency)}</b>}
                </div>
                {otherTotal ? (
                    <>
                        <BillField id="wholesale-bill-total" aria-label={t("wholesale.bill.total")} currency={currency} value={draft.total ?? view.sum} placeholder="0" onAmount={(total) => set({ total: total && total !== view.sum ? total : null })} className={cn(FIELD, "min-h-14 text-2xl font-bold", DISPLAY)} />
                        <p className="text-sm font-medium leading-relaxed text-muted-foreground [unicode-bidi:plaintext]">{draft.total === null ? t("wholesale.bill.totalSame") : t(draft.total < view.sum ? "wholesale.bill.totalLess" : "wholesale.bill.totalMore", { amount: billMoney(Math.abs(draft.total - view.sum), currency) })}</p>
                    </>
                ) : draft.lines.length > 0 && <button type="button" onClick={() => setOtherTotal(true)} className={cn(LINK_BUTTON, "-my-1.5 justify-self-start text-start no-underline")}><PenLine className="size-4 shrink-0" aria-hidden="true" />{t("wholesale.bill.otherTotal")}</button>}
                {!editing && (
                    <Line words={t("wholesale.bill.paidNow")} id="wholesale-bill-paid">
                        <span className="flex items-center gap-1.5">
                            {view.total > 0 && <button type="button" aria-pressed={draft.paid >= view.total} onClick={() => set({ paid: draft.paid >= view.total ? 0 : view.total })} className={cn(CHOICE, "px-3")}>{t("wholesale.write.all")}</button>}
                            <BillField id="wholesale-bill-paid" currency={currency} value={Math.min(draft.paid, view.total)} placeholder="0" onAmount={(amount) => set({ paid: amount })} className={SMALL} />
                        </span>
                    </Line>
                )}
                {(editing || draft.paid < view.total || view.total === 0) && <Field words={t("wholesale.owe.when")}><DueChoice from={draft.day} least={draft.day} value={draft.dueOn} onPick={(dueOn) => set({ dueOn })} /></Field>}
            </section>
            {noted || draft.note ? <Field words={t("wholesale.write.note")} id="wholesale-bill-note"><input id="wholesale-bill-note" dir="auto" autoComplete="off" maxLength={200} value={draft.note} placeholder={t("wholesale.bill.notePlace")} onChange={(e) => set({ note: e.target.value })} className={FIELD} /></Field>
                : <button type="button" onClick={() => setNoted(true)} className={cn(LINK_BUTTON, "justify-self-start no-underline")}><NotebookPen className="size-4" aria-hidden="true" />{t("wholesale.write.addNote")}</button>}
            {view.atDoor > 0 && usd && <p className="px-1 text-sm font-medium leading-relaxed text-muted-foreground [unicode-bidi:plaintext]">{t("wholesale.bill.inDinars", { amount: formatCount(Math.round(view.total * draft.rate)) })}</p>}
        </div>
    );
}

const SMALL = cn(FIELD, "min-h-11 w-[132px] shrink-0 px-3 font-bold");

function Line({ words, id, children }: { words: string; id: string; children: ReactNode }) {
    return <div className="flex items-center justify-between gap-3"><label htmlFor={id} className="text-[15px] font-semibold text-muted-foreground">{words}</label>{children}</div>;
}

function Field({ words, id, children }: { words: string; id?: string; children: ReactNode }) {
    const Words = id ? "label" : "span";
    return <div className="grid min-w-0 content-start gap-2"><Words htmlFor={id} className="text-[15px] font-bold text-foreground">{words}</Words>{children}</div>;
}
