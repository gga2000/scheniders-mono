"use client";

import { useState } from "react";
import { HandCoins, MessageCircle } from "lucide-react";
import { RollingNumber } from "@scheniders/ui/rolling-number";
import { useLanguage } from "@/hooks/use-language";
import { useWholesaleHome, useWholesaleSides } from "@/hooks/use-wholesale";
import { useWholesaleMoves } from "@/hooks/use-wholesale-moves";
import { dayAfter } from "@/lib/wholesale/days";
import { askable, goalDays, goalRange, pickShops } from "@/lib/wholesale/need";
import type { Home, Sides } from "@/lib/wholesale/schemas";
import { dayAheadText } from "@/lib/wholesale/words";
import { cn, formatCount } from "@/lib/utils";
import { ClimbHill } from "../../climb-hill";
import { DISPLAY, SAVE_BUTTON } from "../../look";
import { LoadState } from "../../load-state";
import { Slider } from "../../slider";
import { useWholesaleWindow } from "../../window-context";
import { FootTotal, Frame } from "../frame";
import { WindowWaiting } from "../pick-shop";
import { AskedShops } from "./asked-shops";

const USUAL_DAYS = 4;

/** «أحتاج عشرة مليون ليوم الخميس»: he says the number and the day, and sees the fewest shops that can get him there. */
export function NeedWindow({ amount, byOn, onClose }: { amount?: number; byOn?: string; onClose: () => void }) {
    const { t } = useLanguage();
    const sides = useWholesaleSides();
    const home = useWholesaleHome();
    if (sides.data && home.data) return <Need sides={sides.data} home={home.data} amount={amount} byOn={byOn} onClose={onClose} />;
    return <Frame title={t("wholesale.need.title")} icon={HandCoins} size="l" onClose={onClose}><LoadState read={sides.isError ? { ...sides, data: undefined } : { ...home, data: undefined }} waiting={<WindowWaiting />}>{() => null}</LoadState></Frame>;
}

function Need({ sides, home, amount: first, byOn, onClose }: { sides: Sides; home: Home; amount?: number; byOn?: string; onClose: () => void }) {
    const { t, language } = useLanguage();
    const { open } = useWholesaleWindow();
    const { press, said, busy } = useWholesaleMoves();
    const { today, goal: before } = sides;
    const [id] = useState(() => crypto.randomUUID());
    const [day, setDay] = useState(byOn ?? dayAfter(today, USUAL_DAYS));
    /** The shops he put in or took out himself. */
    const [hand, setHand] = useState<Readonly<Record<string, boolean>>>({});
    const all = askable(sides, home.shops, day);
    const { least, most: canBring, step } = goalRange(all);
    // What he came to ask for may be more than they can bring; then it says how much is missing.
    const most = Math.max(canBring, Math.ceil((first ?? 0) / step) * step);
    const [wanted, setWanted] = useState(() => first ?? Math.round(canBring / 2 / step) * step);
    const amount = Math.min(most, Math.max(least, Math.ceil(wanted / step) * step));
    const { picked, sum } = pickShops(all, amount, hand);
    const short = amount - sum;
    const rest = all.filter((one) => !picked.includes(one));
    const days = goalDays(today);

    const save = async () => {
        const goal = { id, amount, byOn: day, shops: picked.map((one) => ({ shop_id: one.shop.id, amount: one.amount })) };
        if (!(await press((calls) => calls.saveGoal(goal)))) return;
        open({ kind: "goal" });
        if (before) said(t("wholesale.need.didReplace"), () => void undo());
    };
    const undo = async () => {
        if (before && (await press((calls) => calls.markGoal(id, "close")))) await press((calls) => calls.markGoal(before.id, "open"));
    };
    if (!all.length) return <Frame title={t("wholesale.need.title")} icon={HandCoins} size="s" onClose={onClose}><p className="py-10 text-center text-base font-medium text-muted-foreground">{t("wholesale.need.nobodyOwes")}</p></Frame>;
    return (
        <Frame
            title={t("wholesale.need.title")} icon={HandCoins} size="l" onClose={onClose}
            footer={(
                <>
                    <FootTotal words={short > 0 ? t("wholesale.need.short", { amount: formatCount(short) }) : t("wholesale.need.brings", { count: picked.length })}><RollingNumber value={sum} format={formatCount} /></FootTotal>
                    <button type="button" disabled={!picked.length || busy} onClick={() => void save()} className={cn(SAVE_BUTTON, "max-md:w-full")}><MessageCircle className="size-5" aria-hidden="true" />{t("wholesale.need.make", { count: picked.length })}</button>
                </>
            )}
        >
            <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
                <section className="flex flex-col gap-5 overflow-hidden rounded-[22px] bg-[linear-gradient(to_top,#1d1715_20px,#d91f36_0)] p-6 text-white max-md:p-5 lg:sticky lg:top-0 lg:h-[min(720px,calc(94dvh-206px))] lg:min-h-[480px]">
                    <div>
                        <label htmlFor="wholesale-need-amount" className="text-base font-bold [unicode-bidi:plaintext]">{t("wholesale.need.iNeed", { day: dayAheadText(t, language, today, day) })}</label>
                        <p className={cn("text-[clamp(50px,6.4vw,84px)] font-bold leading-[1.05]", DISPLAY)}><RollingNumber value={amount} format={formatCount} /></p>
                    </div>
                    <Slider id="wholesale-need-amount" min={least} max={most} step={step} value={amount} onChange={(e) => setWanted(Number(e.target.value))} aria-valuetext={formatCount(amount)} onRed />
                    <div role="group" aria-label={t("wholesale.need.byWhen")} className="flex flex-wrap gap-1.5">
                        {[...(days.includes(day) ? [] : [day]), ...days].toSorted().map((one) => <button key={one} type="button" aria-pressed={one === day} onClick={() => setDay(one)} className="min-h-11 rounded-[13px] bg-[#1d1715]/30 px-3.5 text-sm font-bold text-white [unicode-bidi:plaintext] hover:bg-[#1d1715]/50 aria-pressed:bg-white aria-pressed:text-[#1d1715]">{dayAheadText(t, language, today, one)}</button>)}
                    </div>
                    <ClimbHill steps={picked.map((one) => ({ key: one.shop.id, amount: one.amount, paid: false }))} goal={amount} label={t("wholesale.need.hill")} className="-mx-6 -mb-6 flex-1 max-md:-mx-5 max-md:-mb-5" />
                </section>
                <div className="grid gap-4">
                    <AskedShops title={t("wholesale.need.askThem")} today={today} asked={picked} chosen onPress={(shopId) => setHand({ ...hand, [shopId]: false })} />
                    {rest.length > 0 && <AskedShops title={t("wholesale.need.others")} today={today} asked={rest} onPress={(shopId) => setHand({ ...hand, [shopId]: true })} />}
                    <p className="px-1 text-sm font-medium leading-relaxed text-muted-foreground">{t("wholesale.need.guess")}</p>
                </div>
            </div>
        </Frame>
    );
}
