"use client";

import { useState } from "react";
import { Banknote, Check } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { useWholesaleBill } from "@/hooks/use-wholesale";
import { useWholesaleMoves } from "@/hooks/use-wholesale-moves";
import { billMoney, leftOf } from "@/lib/wholesale/bill-money";
import type { Bill } from "@/lib/wholesale/schemas";
import { cn, formatCount } from "@/lib/utils";
import { BillField } from "../dollar-field";
import { CHOICE, DISPLAY, FIELD, GREEN_WORDS, SAVE_BUTTON } from "../look";
import { LoadState } from "../load-state";
import { RateField } from "../rate-field";
import { FootTotal, Frame } from "./frame";
import { WindowShop, WindowWaiting } from "./pick-shop";

/** Money to a supplier, in his own money, and the dinars that leave the merchant's hand for it. */
export function PayBillWindow({ billId, onClose }: { billId: string; onClose: () => void }) {
    const { t } = useLanguage();
    const read = useWholesaleBill(billId);
    if (read.data) return <PayTo bill={read.data} onClose={onClose} />;
    return <Frame title={t("wholesale.payBill.title")} icon={Banknote} size="s" onClose={onClose}><LoadState read={read} waiting={<WindowWaiting />}>{() => null}</LoadState></Frame>;
}

function PayTo({ bill, onClose }: { bill: Bill; onClose: () => void }) {
    const { t } = useLanguage();
    const { press, said, busy } = useWholesaleMoves();
    const { currency } = bill;
    const usd = currency === "usd";
    const left = leftOf({ total: bill.total, paid: bill.pays.reduce((sum, pay) => sum + pay.amount, 0) });
    const [id] = useState(() => crypto.randomUUID());
    const [amount, setAmount] = useState(left);
    const [rate, setRate] = useState(bill.usd_rate ?? bill.rate ?? 0);
    const paying = Math.min(amount, left);
    const dinars = Math.round(paying * (usd ? rate : 1));
    const half = usd ? Math.round(left / 2) : Math.round(left / 2000) * 1000;
    const choices: [number, string][] = [[left, t("wholesale.write.all")], [half, t("wholesale.write.half")]];

    const save = async () => {
        if (!dinars || !(await press((calls) => calls.payBill({ id, billId: bill.id, amount: paying, rate: usd ? rate : null })))) return;
        onClose();
        said(t(paying === left ? "wholesale.payBill.didAll" : "wholesale.payBill.did", { amount: billMoney(paying, currency), name: bill.supplier }), () => void press((calls) => calls.crossBillPay(id, true)));
    };
    return (
        <Frame
            title={t("wholesale.payBill.title")} icon={Banknote} size="s" onClose={onClose} head={<WindowShop name={bill.supplier} />}
            footer={(
                <>
                    <FootTotal words={t(usd ? "wholesale.payBill.leaves" : "wholesale.payBill.stays")}>{usd ? formatCount(dinars) : formatCount(left - paying)}</FootTotal>
                    <button type="button" disabled={!dinars || busy} onClick={() => void save()} className={cn(SAVE_BUTTON, "max-md:w-full")}><Check className="size-5" aria-hidden="true" />{t("wholesale.payBill.save")}</button>
                </>
            )}
        >
            <div className="grid gap-5">
                <div className="grid gap-2.5">
                    <label htmlFor="wholesale-pay-bill" className={cn("text-xl font-bold text-foreground", DISPLAY)}>{t("wholesale.payBill.howMuch")}</label>
                    <BillField id="wholesale-pay-bill" currency={currency} value={amount} placeholder="0" onAmount={setAmount} className={cn(FIELD, "min-h-[72px] text-[40px] font-bold leading-none", DISPLAY)} />
                    <div className="flex flex-wrap items-center gap-2">
                        {choices.filter(([n], i) => n > 0 && (i === 0 || n < left)).map(([n, words]) => <button key={words} type="button" aria-pressed={amount === n} onClick={() => setAmount(n)} className={CHOICE}>{words}</button>)}
                        <span className={cn("ms-auto text-[15px] font-semibold [unicode-bidi:plaintext]", paying === left ? GREEN_WORDS : "text-muted-foreground")}>{amount > left ? t("wholesale.payBill.most", { amount: billMoney(left, currency) }) : paying === left ? t("wholesale.payBill.closes") : t("wholesale.payBill.after", { amount: billMoney(left - paying, currency) })}</span>
                    </div>
                </div>
                {usd && <div className="grid gap-2"><label htmlFor="wholesale-pay-rate" className="text-[15px] font-bold text-foreground">{t("wholesale.payBill.rate")}</label><RateField id="wholesale-pay-rate" value={rate} onRate={setRate} className="max-w-52" /></div>}
            </div>
        </Frame>
    );
}
