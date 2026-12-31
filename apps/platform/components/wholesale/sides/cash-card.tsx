"use client";

import { useState } from "react";
import { CalendarClock, Check, HandCoins, Pencil, Wallet } from "lucide-react";
import { RollingNumber } from "@scheniders/ui/rolling-number";
import { useLanguage } from "@/hooks/use-language";
import { useWholesaleMoves } from "@/hooks/use-wholesale-moves";
import { billToDelay, cashLine, goingOut, type Coming } from "@/lib/wholesale/cash-line";
import { dayAfter, shortDay } from "@/lib/wholesale/days";
import type { Sides } from "@/lib/wholesale/schemas";
import { dayAheadText } from "@/lib/wholesale/words";
import { cn, formatCount } from "@/lib/utils";
import { DISPLAY, LOUD_BUTTON, QUIET_BUTTON } from "../look";
import { useWholesaleWindow } from "../window-context";
import { CashHill } from "./cash-hill";

/** Asked for in whole quarter millions. */
const ROUND = 250_000;

/** His cash over the next 30 days: the day it runs short, weeks before, and two ways out of it. */
export function CashCard({ sides, coming }: { sides: Sides; coming: readonly Coming[] }) {
    const { t } = useLanguage();
    const { open, mayWrite } = useWholesaleWindow();
    if (sides.cash) return <Line sides={sides} cash={sides.cash} coming={coming} />;
    return (
        <section className="grid justify-items-start gap-1 rounded-[24px] bg-[#d91f36] px-7 py-8 text-white max-md:px-5">
            <Wallet className="mb-2 size-9" aria-hidden="true" />
            <h2 className={cn("text-[clamp(34px,4.4vw,56px)] font-bold leading-tight", DISPLAY)}>{t("wholesale.cash.ask")}</h2>
            <p className="max-w-[46ch] text-base font-semibold leading-relaxed">{t("wholesale.cash.askWhy")}</p>
            {mayWrite && <button type="button" onClick={() => open({ kind: "cash" })} className={cn(LOUD_BUTTON, "mt-4 min-h-14 px-7 text-base")}><Pencil className="size-[18px]" aria-hidden="true" />{t("wholesale.cash.write")}</button>}
        </section>
    );
}

function Line({ sides, cash, coming }: { sides: Sides; cash: NonNullable<Sides["cash"]>; coming: readonly Coming[] }) {
    const { t, language } = useLanguage();
    const { open, mayWrite } = useWholesaleWindow();
    const { press, said, busy } = useWholesaleMoves();
    const { today } = sides;
    const [trying, setTrying] = useState(false);
    const plain = goingOut(sides);
    const now = cashLine(sides, cash, coming, plain);
    const delay = billToDelay(now, plain);
    const tried = trying && delay;
    const going = tried ? goingOut(sides, { [delay.bill.id]: delay.day }) : plain;
    const line = tried ? cashLine(sides, cash, coming, going) : now;
    const { short } = line;
    const low = line.days.reduce((best, one) => (one.cash < best.cash ? one : best));
    const noDay = going.filter((one) => one.day === null).length;
    const late = coming.reduce((sum, one) => sum + (one.day === null ? one.amount : 0), 0);
    const ask = short ? Math.ceil(short.most / ROUND) * ROUND : 0;
    const day = (one: string) => dayAheadText(t, language, today, one);

    const keep = async () => {
        if (!delay) return;
        const { bill, day: next } = delay;
        if (!(await press((calls) => calls.setBillDue(bill.id, next)))) return;
        setTrying(false);
        said(t("wholesale.owe.didDay", { day: shortDay(next) }), () => void press((calls) => calls.setBillDue(bill.id, bill.due_on)));
    };
    return (
        <section className="flex flex-col overflow-hidden rounded-[24px] bg-[linear-gradient(to_top,#1d1715_60px,#d91f36_0)] text-white">
            <div className="flex flex-wrap items-start justify-between gap-x-10 gap-y-3 px-7 pt-6 max-md:px-5 max-md:pt-5">
                <div>
                    <h2 className="text-base font-bold">{t(short ? "wholesale.sides.short" : "wholesale.sides.lasts")}</h2>
                    <p role="status" className={cn("text-[clamp(46px,5.4vw,76px)] font-bold leading-[1.05]", DISPLAY)}><RollingNumber value={short ? short.most : low.cash} format={formatCount} /></p>
                    <p className="mt-1 text-base font-semibold [unicode-bidi:plaintext]">{short ? t("wholesale.sides.shortFrom", { day: day(short.day), count: short.in_days }) : t("wholesale.sides.lowDay", { day: day(low.day) })}</p>
                </div>
                <div className="flex items-start gap-3 md:text-right">
                    <div>
                        <p className="text-[15px] font-semibold">{t("wholesale.sides.now")}</p>
                        <p className={cn("text-[34px] font-bold leading-tight", DISPLAY)}><RollingNumber value={cash.now} format={formatCount} /></p>
                    </div>
                    {mayWrite && <button type="button" onClick={() => open({ kind: "cash" })} aria-label={t("wholesale.cash.title")} className="grid size-11 shrink-0 place-items-center rounded-full bg-[#1d1715]/30 hover:bg-[#1d1715]/50"><Pencil className="size-[18px]" aria-hidden="true" /></button>}
                </div>
            </div>
            <CashHill line={line} label={t("wholesale.sides.hill")} className="mt-1" />
            <div className="flex flex-wrap items-center gap-x-5 gap-y-3 bg-[#1d1715] px-7 pb-5 pt-1 max-md:px-5">
                {mayWrite && (delay || short) && (
                    <div className="flex flex-wrap gap-2">
                        {delay && <button type="button" aria-pressed={trying} onClick={() => setTrying(!trying)} className={cn(trying ? QUIET_BUTTON : LOUD_BUTTON, "bg-white/[0.14] text-white hover:bg-white/25 aria-pressed:bg-[#ffd29a] aria-pressed:text-[#1d1715]")}>{trying ? <Check className="size-[18px]" strokeWidth={3} aria-hidden="true" /> : <CalendarClock className="size-[18px]" aria-hidden="true" />}<span className="[unicode-bidi:plaintext]">{t("wholesale.sides.delay", { name: delay.bill.supplier })}</span></button>}
                        {tried && <button type="button" disabled={busy} onClick={() => void keep()} className={LOUD_BUTTON}>{t("wholesale.sides.keepDay", { day: day(tried.day) })}</button>}
                        {short && <button type="button" onClick={() => open({ kind: "need", amount: ask, byOn: short.day > today ? short.day : dayAfter(today, 1) })} className={LOUD_BUTTON}><HandCoins className="size-[18px]" aria-hidden="true" />{t("wholesale.sides.askNow", { amount: formatCount(ask) })}</button>}
                    </div>
                )}
                <p className="min-w-0 flex-1 basis-60 text-sm font-medium leading-relaxed text-white/80 [unicode-bidi:plaintext]">{[late > 0 && t("wholesale.sides.lateNot", { amount: formatCount(late) }), noDay > 0 && t("wholesale.sides.noDayNot", { count: noDay }), !late && !noDay && t("wholesale.sides.guess")].filter(Boolean).join(" ")}</p>
            </div>
        </section>
    );
}
