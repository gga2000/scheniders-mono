"use client";

import { useState, type ReactNode } from "react";
import { Check, HandCoins, ReceiptText } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { useWholesaleBill, useWholesaleSides } from "@/hooks/use-wholesale";
import { useWholesaleMoves } from "@/hooks/use-wholesale-moves";
import type { Bill, Sides } from "@/lib/wholesale/schemas";
import { billMoney } from "@/lib/wholesale/bill-money";
import type { BillCurrency } from "@/lib/wholesale/landed";
import { cn, formatCount } from "@/lib/utils";
import { BillField } from "../dollar-field";
import { DueChoice } from "../due-choice";
import { DISPLAY, FIELD, FILL_BUTTON, SAVE_BUTTON } from "../look";
import { LoadState } from "../load-state";
import { RateField } from "../rate-field";
import { Segments } from "../segments";
import { SupplierField } from "../supplier-field";
import { useWholesaleWindow } from "../window-context";
import { FootTotal, Frame } from "./frame";
import { WindowWaiting } from "./pick-shop";

/** Something he owes, with no goods on it: an old account, the rent of the store room. */
export function OweWindow({ editId, onClose }: { editId?: string; onClose: () => void }) {
    const { t } = useLanguage();
    const sides = useWholesaleSides();
    const bill = useWholesaleBill(editId ?? null);
    if (sides.data && (!editId || bill.data)) return <Owe sides={sides.data} editing={editId ? bill.data : undefined} onClose={onClose} />;
    return <Frame title={t("wholesale.owe.title")} icon={HandCoins} size="s" onClose={onClose}><LoadState read={sides.data ? { ...bill, data: undefined } : { ...sides, data: undefined }} waiting={<WindowWaiting />}>{() => null}</LoadState></Frame>;
}

function Owe({ sides, editing, onClose }: { sides: Sides; editing?: Bill; onClose: () => void }) {
    const { t } = useLanguage();
    const { open } = useWholesaleWindow();
    const { press, said, busy } = useWholesaleMoves();
    const [id] = useState(() => crypto.randomUUID());
    const [supplier, setSupplier] = useState(editing?.supplier ?? "");
    const [currency, setCurrency] = useState<BillCurrency>(editing?.currency ?? "iqd");
    const [amount, setAmount] = useState(editing?.total ?? 0);
    const [rate, setRate] = useState(editing?.rate ?? sides.rate ?? 0);
    const [dueOn, setDueOn] = useState<string | null>(editing?.due_on ?? null);
    const [note, setNote] = useState(editing?.note ?? "");
    const usd = currency === "usd";
    const ready = supplier.trim() !== "" && amount > 0 && (!usd || rate > 0);
    const day = editing?.day ?? sides.today;

    const save = async () => {
        const done = ready && (await press((calls) => calls.saveBill({
            id, supplier: supplier.trim(), day, currency, rate: usd ? rate : null, total: amount, due_on: dueOn, note: note.trim(), shipping: 0, customs: 0, work: 0, spread: "value", lines: [], paid: null, replaces: editing?.id, rev: editing?.rev,
        })));
        if (!done) return;
        if (editing) return open({ kind: "billed", billId: id, fresh: "changed" });
        onClose();
        said(t("wholesale.owe.did", { name: supplier.trim(), amount: billMoney(amount, currency) }), () => void press((calls) => calls.crossBill(id, true)));
    };
    return (
        <Frame
            title={t(editing ? "wholesale.owe.titleEdit" : "wholesale.owe.title")} icon={HandCoins} size="s" onClose={onClose}
            footer={(
                <>
                    {usd ? <FootTotal words={t("wholesale.owe.inDinars")}>{formatCount(Math.round(amount * rate))}</FootTotal> : <span className="flex-1 max-md:hidden" />}
                    <button type="button" disabled={!ready || busy} onClick={() => void save()} className={cn(SAVE_BUTTON, "max-md:w-full")}><Check className="size-5" aria-hidden="true" />{t("wholesale.save")}</button>
                </>
            )}
        >
            <div className="grid gap-5">
                {!editing && <button type="button" onClick={() => open({ kind: "bill" })} className={cn(FILL_BUTTON, "min-h-14 justify-start gap-3 whitespace-normal px-4 text-start text-[15px]")}><ReceiptText className="size-5 shrink-0" aria-hidden="true" />{t("wholesale.owe.hasGoods")}</button>}
                <Ask words={t("wholesale.owe.who")} id="wholesale-owe-who"><SupplierField id="wholesale-owe-who" value={supplier} known={sides.suppliers} placeholder={t("wholesale.owe.whoAny")} onChange={setSupplier} /></Ask>
                <Ask words={t("wholesale.owe.howMuch")} id="wholesale-owe-amount">
                    <BillField id="wholesale-owe-amount" currency={currency} value={amount} placeholder="0" onAmount={setAmount} className={cn(FIELD, "min-h-14 text-2xl font-bold", DISPLAY)} />
                    <div className="grid grid-cols-2 items-start gap-3">
                        <Segments label={t("wholesale.bill.money")} disabled={!!editing?.pays.length} options={[["iqd", t("wholesale.bill.iqd")], ["usd", t("wholesale.bill.usd")]]} value={currency} onPick={(next) => { setCurrency(next); setAmount(0); }} className="min-h-12 items-center" />
                        {usd && <div className="grid gap-1.5"><RateField id="wholesale-owe-rate" value={rate} onRate={setRate} /><label htmlFor="wholesale-owe-rate" className="text-[13px] font-semibold text-muted-foreground">{t("wholesale.bill.rate")}</label></div>}
                    </div>
                </Ask>
                <Ask words={t("wholesale.owe.when")}><DueChoice from={day} least={day} value={dueOn} onPick={setDueOn} /></Ask>
                <Ask words={t("wholesale.write.note")} id="wholesale-owe-note"><input id="wholesale-owe-note" dir="auto" autoComplete="off" maxLength={200} value={note} placeholder={t("wholesale.owe.notePlace")} onChange={(e) => setNote(e.target.value)} className={FIELD} /></Ask>
            </div>
        </Frame>
    );
}

function Ask({ words, id, children }: { words: string; id?: string; children: ReactNode }) {
    const Words = id ? "label" : "h3";
    return <div className="grid min-w-0 gap-2"><Words htmlFor={id} className="text-base font-bold text-foreground">{words}</Words>{children}</div>;
}
