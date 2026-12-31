"use client";

import { useState, type ReactNode } from "react";
import { Check, Pencil, X } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { lineOfGood, lineOfNew, type BillRow as Row, type DraftLine } from "@/lib/wholesale/bill-draft";
import type { BillCurrency } from "@/lib/wholesale/landed";
import type { Good } from "@/lib/wholesale/schemas";
import { piecesText } from "@/lib/wholesale/words";
import { cn, formatCount } from "@/lib/utils";
import { Amount } from "../../amount";
import { AmountField } from "../../amount-field";
import { BillField } from "../../dollar-field";
import { GoodPhoto } from "../../good-photo";
import { ANSWER_BUTTON, DISPLAY, FIELD, NOTE, RED_WORDS } from "../../look";
import { GoodSearch } from "./good-search";

/** The photo and the name, how many, the price on the paper, what it comes to, and the way out. */
export const BILL_COLUMNS = "grid items-center gap-x-3 gap-y-2.5 md:grid-cols-[52px_minmax(0,1fr)_104px_116px_112px_44px]";
export const billRowId = (id: string) => `wholesale-bill-${id}`;

interface BillRowProps {
    row: Row;
    currency: BillCurrency;
    goods: readonly Good[];
    onChange: (change: Partial<DraftLine>) => void;
    onDrop: () => void;
}

/** One line of the supplier's bill. Its big number is what the piece really costs at his door. */
export function BillRow({ row, currency, goods, onChange, onDrop }: BillRowProps) {
    const { t } = useLanguage();
    const [searching, setSearching] = useState(false);
    const isGood = row.as === "good";
    const become = ({ as, good, name, image }: DraftLine) => {
        setSearching(false);
        onChange({ as, good, name, image, doubt: row.doubt === "numbers" ? "numbers" : null });
    };
    const written = (change: Partial<DraftLine>) => onChange({ ...change, doubt: row.doubt === "numbers" ? null : row.doubt });
    return (
        <li id={billRowId(row.id)} className="grid gap-2.5 px-4 py-3">
            <div className={cn(BILL_COLUMNS, "max-md:grid-cols-[52px_minmax(0,1fr)_minmax(0,1fr)_44px]")}>
                <GoodPhoto src={row.image} size={52} />
                <div className="min-w-0 max-md:col-span-2">
                    {isGood ? (
                        <button type="button" onClick={() => setSearching(true)} className="flex max-w-full items-center gap-2 text-start text-[17px] font-bold text-foreground"><bdi title={row.name} className="truncate">{row.name}</bdi><Pencil className="size-3.5 shrink-0 opacity-60" aria-label={t("wholesale.bill.another")} /></button>
                    ) : <input dir="auto" autoComplete="off" maxLength={200} value={row.name} aria-label={t("wholesale.bill.name")} aria-invalid={!row.name.trim()} onChange={(e) => onChange({ name: e.target.value })} className={cn(FIELD, "min-h-11 px-3")} />}
                    <p className="mt-0.5 truncate text-sm font-medium text-muted-foreground [unicode-bidi:plaintext]">
                        {row.as === "new" ? t("wholesale.bill.isNew") : row.as === "other" ? t("wholesale.bill.isOther") : row.cost === null ? t("wholesale.bill.noCost") : t("wholesale.bill.costNow", { amount: formatCount(row.cost) })}
                    </p>
                </div>
                <Cell words={t("wholesale.bill.pieces")} sub={row.qty >= 12 ? piecesText(t, row.qty) : null} className="max-md:order-1 max-md:col-span-2"><AmountField value={row.qty} placeholder="0" aria-label={t("wholesale.bill.piecesOf", { name: row.name })} onAmount={(qty) => written({ qty: Math.min(qty, MOST_PIECES) })} className={cn(FIELD, "min-h-11 px-3 text-right font-bold")} /></Cell>
                <Cell words={t("wholesale.bill.unit")} className="max-md:order-1 max-md:col-span-2"><BillField currency={currency} cents={4} value={row.unit} placeholder="0" aria-label={t("wholesale.bill.unitOf", { name: row.name })} onAmount={(unit) => written({ unit })} className={cn(FIELD, "min-h-11 px-3 font-bold")} /></Cell>
                <div className="text-right max-md:order-1 max-md:col-span-4 max-md:flex max-md:items-baseline max-md:justify-between">
                    <span className="text-[13px] font-semibold text-muted-foreground md:sr-only">{t("wholesale.bill.landed")}</span>
                    <p className={cn("text-[26px] font-bold leading-tight", DISPLAY, row.landed ? RED_WORDS : "text-muted-foreground/50")}><Amount value={row.landed} /></p>
                </div>
                <button type="button" aria-label={t("wholesale.bill.drop", { name: row.name })} onClick={onDrop} className="grid size-11 place-items-center rounded-full text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground"><X className="size-[18px]" aria-hidden="true" /></button>
            </div>
            {row.overOnline !== null && <p className={cn("text-sm font-bold [unicode-bidi:plaintext] md:text-right", RED_WORDS)}>{t("wholesale.bill.overOnline", { amount: formatCount(row.overOnline) })}</p>}
            {searching ? (
                <GoodSearch
                    goods={goods} start={row.said || (isGood ? "" : row.name)} autoFocus placeholder={t("wholesale.bill.which")} onClose={() => setSearching(false)}
                    onGood={(good) => become(lineOfGood(row.id, good))} onNew={(name) => become(lineOfNew(row.id, name))} onOther={(name) => become({ ...lineOfNew(row.id, name), as: "other" })}
                />
            ) : row.doubt && (
                <div className={cn(NOTE, "flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-[14px] py-1.5 pl-4 pr-1.5")}>
                    <p className="min-w-0 flex-1 basis-52 text-[15px] font-semibold [unicode-bidi:plaintext]">{t(`wholesale.readBill.doubt.${row.doubt}`, { said: row.said })}</p>
                    <span className="flex flex-wrap gap-1.5">
                        {row.doubt !== "numbers" && <button type="button" onClick={() => setSearching(true)} className={ANSWER_BUTTON}>{t(row.doubt === "new" ? "wholesale.readBill.haveIt" : "wholesale.readBill.another")}</button>}
                        <button type="button" onClick={() => onChange({ doubt: null })} aria-label={t("wholesale.read.rightFor", { name: row.name })} className={ANSWER_BUTTON}><Check className="size-4" aria-hidden="true" />{t(row.doubt === "new" ? "wholesale.readBill.yesNew" : "wholesale.read.right")}</button>
                    </span>
                </div>
            )}
        </li>
    );
}

const MOST_PIECES = 1_000_000;

function Cell({ words, sub, className, children }: { words: string; sub?: string | null; className?: string; children: ReactNode }) {
    return (
        <div className={cn("min-w-0", className)}>
            <span aria-hidden="true" className="mb-1 block text-[13px] font-semibold text-muted-foreground md:hidden">{words}</span>
            {children}
            {sub && <span className="mt-0.5 block truncate text-right text-[13px] font-medium text-muted-foreground [unicode-bidi:plaintext]">{sub}</span>}
        </div>
    );
}
