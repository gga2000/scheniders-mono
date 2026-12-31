"use client";

import { useState } from "react";
import { Check, Wallet } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { useWholesaleSides } from "@/hooks/use-wholesale";
import { useWholesaleMoves } from "@/hooks/use-wholesale-moves";
import type { Sides } from "@/lib/wholesale/schemas";
import { cn, formatCount } from "@/lib/utils";
import { AmountField } from "../amount-field";
import { DISPLAY, FIELD, SAVE_BUTTON } from "../look";
import { LoadState } from "../load-state";
import { Frame } from "./frame";
import { WindowWaiting } from "./pick-shop";

/** What is in his hand now, and what a day of selling one by one leaves there. */
export function CashWindow({ onClose }: { onClose: () => void }) {
    const { t } = useLanguage();
    const read = useWholesaleSides();
    if (read.data) return <Cash sides={read.data} onClose={onClose} />;
    return <Frame title={t("wholesale.cash.title")} icon={Wallet} size="s" onClose={onClose}><LoadState read={read} waiting={<WindowWaiting />}>{() => null}</LoadState></Frame>;
}

function Cash({ sides: { cash }, onClose }: { sides: Sides; onClose: () => void }) {
    const { t } = useLanguage();
    const { press, said, busy } = useWholesaleMoves();
    const [now, setNow] = useState(Math.max(0, cash?.now ?? 0));
    const [daily, setDaily] = useState(cash?.daily ?? 0);
    const save = async () => {
        if (!(await press((calls) => calls.setCash(now, daily)))) return;
        onClose();
        if (cash && cash.now >= 0) said(t("wholesale.cash.did", { amount: formatCount(now) }), () => void press((calls) => calls.setCash(cash.now, cash.daily)));
    };
    return (
        <Frame
            title={t("wholesale.cash.title")} icon={Wallet} size="s" onClose={onClose}
            footer={<button type="button" disabled={busy} onClick={() => void save()} className={cn(SAVE_BUTTON, "ms-auto max-md:w-full")}><Check className="size-5" aria-hidden="true" />{t("wholesale.save")}</button>}
        >
            <div className="grid gap-6">
                <div className="grid gap-2">
                    <label htmlFor="wholesale-cash-now" className={cn("text-xl font-bold text-foreground", DISPLAY)}>{t("wholesale.cash.now")}</label>
                    <AmountField id="wholesale-cash-now" value={now} placeholder="0" onAmount={setNow} className={cn(FIELD, "min-h-[72px] text-[40px] font-bold leading-none", DISPLAY)} />
                    <p className="text-[15px] font-medium leading-relaxed text-muted-foreground">{t("wholesale.cash.nowSub")}</p>
                </div>
                <div className="grid gap-2">
                    <label htmlFor="wholesale-cash-daily" className="text-base font-bold text-foreground">{t("wholesale.cash.daily")}</label>
                    <AmountField id="wholesale-cash-daily" value={daily} placeholder="0" onAmount={setDaily} className={cn(FIELD, "min-h-14 text-2xl font-bold", DISPLAY)} />
                    <p className="text-[15px] font-medium leading-relaxed text-muted-foreground">{t("wholesale.cash.dailySub")}</p>
                </div>
            </div>
        </Frame>
    );
}
