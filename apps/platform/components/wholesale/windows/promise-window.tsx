"use client";

import { useState } from "react";
import { CalendarCheck, Check } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { useWholesaleAccount, useWholesalePress } from "@/hooks/use-wholesale";
import { balanceOf } from "@/lib/wholesale/account-view";
import { dayAfter, shortDay } from "@/lib/wholesale/days";
import type { Account } from "@/lib/wholesale/schemas";
import { cn } from "@/lib/utils";
import { AmountField } from "../amount-field";
import { CHOICE, DISPLAY, FIELD, FILL_BUTTON, SAVE_BUTTON } from "../look";
import { LoadState } from "../load-state";
import { useWholesaleWindow } from "../window-context";
import { Frame } from "./frame";
import { WindowShop, WindowWaiting } from "./pick-shop";

const LONGEST = 365;

/** The day a shop said it will pay, and how much. That day it stands first among the shops to ask. */
export function PromiseWindow({ shopId, onClose }: { shopId: string; onClose: () => void }) {
    const { t } = useLanguage();
    const read = useWholesaleAccount(shopId);
    if (read.data) return <Promised account={read.data} onClose={onClose} />;
    return <Frame title={t("wholesale.promise.title")} icon={CalendarCheck} size="s" onClose={onClose}><LoadState read={read} waiting={<WindowWaiting />}>{() => null}</LoadState></Frame>;
}

function Promised({ account, onClose }: { account: Account; onClose: () => void }) {
    const { t } = useLanguage();
    const { mayWrite } = useWholesaleWindow();
    const { press, busy } = useWholesalePress();
    const { shop, today } = account;
    const balance = Math.max(0, balanceOf(account));
    const [day, setDay] = useState(shop.promise_on && shop.promise_on >= today ? shop.promise_on : dayAfter(today, 1));
    const [amount, setAmount] = useState(Math.min(shop.promise_amount ?? balance, balance) || balance);
    const latest = dayAfter(today, LONGEST);
    const fits = amount > 0 && day >= today && day <= latest;

    const save = async () => { if (fits && (await press((calls) => calls.promise(shop.id, day, amount)))) onClose(); };
    const drop = async () => { if (await press((calls) => calls.markShop(shop.id, "no_promise"))) onClose(); };
    const days: [number, string][] = [[1, t("wholesale.promise.tomorrow")], [3, t("wholesale.promise.in", { days: t("wholesale.n.days", { count: 3 }) })], [7, t("wholesale.promise.week")], [14, t("wholesale.promise.twoWeeks")]];
    return (
        <Frame
            title={t("wholesale.promise.title")} icon={CalendarCheck} size="s" onClose={onClose} head={<WindowShop name={shop.name} />}
            footer={mayWrite && (
                <>
                    {shop.promise_on && <button type="button" disabled={busy} onClick={() => void drop()} className={cn(FILL_BUTTON, "min-h-14 px-5")}>{t("wholesale.promise.drop")}</button>}
                    <button type="button" disabled={!fits || busy} onClick={() => void save()} className={cn(SAVE_BUTTON, "ms-auto max-md:w-full")}><Check className="size-5" aria-hidden="true" />{t("wholesale.save")}</button>
                </>
            )}
        >
            <div className="grid gap-5">
                <fieldset>
                    <legend className={cn("mb-2.5 text-xl font-bold text-foreground", DISPLAY)}>{t("wholesale.promise.when")}</legend>
                    <div className="flex flex-wrap gap-2">
                        {days.map(([n, words]) => <button key={n} type="button" aria-pressed={day === dayAfter(today, n)} onClick={() => setDay(dayAfter(today, n))} className={CHOICE}>{words}</button>)}
                    </div>
                    <label className="mt-3 flex items-center gap-3 text-[15px] font-semibold text-muted-foreground">
                        {t("wholesale.promise.other")}
                        <input type="date" value={day} min={today} max={latest} onChange={(e) => setDay(e.target.value)} className={cn(FIELD, "max-w-52 dark:[color-scheme:dark]")} />
                    </label>
                </fieldset>
                <label className="grid gap-2">
                    <span className={cn("text-xl font-bold text-foreground", DISPLAY)}>{t("wholesale.promise.howMuch")}</span>
                    <AmountField value={amount} onAmount={setAmount} placeholder="0" className={cn(FIELD, "min-h-14 text-2xl font-bold", DISPLAY)} />
                </label>
                {fits && <p className="text-[15px] font-medium text-muted-foreground">{t("wholesale.promise.says", { day: shortDay(day) })}</p>}
            </div>
        </Frame>
    );
}
