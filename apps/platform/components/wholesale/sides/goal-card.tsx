"use client";

import { Banknote, MessageCircle } from "lucide-react";
import { RollingNumber } from "@scheniders/ui/rolling-number";
import { useLanguage } from "@/hooks/use-language";
import { useWholesaleMoves } from "@/hooks/use-wholesale-moves";
import { goalView, type GoalShop } from "@/lib/wholesale/need";
import type { Goal, Home } from "@/lib/wholesale/schemas";
import { agoInside, dayAheadText } from "@/lib/wholesale/words";
import { cn, formatCount } from "@/lib/utils";
import { ClimbHill } from "../climb-hill";
import { DISPLAY, LOUD_BUTTON, QUIET_BUTTON } from "../look";
import { ShopName } from "../shop-name";
import { useWholesaleWindow } from "../window-context";

/** The money he is collecting now: who paid, who was asked, and how far it has climbed. */
export function GoalCard({ goal, home }: { goal: Goal; home: Home }) {
    const { t, language } = useLanguage();
    const { open, mayWrite } = useWholesaleWindow();
    const { press, said, busy } = useWholesaleMoves();
    const { today } = home;
    const view = goalView(goal, home.shops, today);
    const day = dayAheadText(t, language, today, goal.by_on);
    const steps = [
        ...view.shops.filter((one) => one.got > 0).map((one) => ({ key: one.shop.id, amount: one.got, paid: true })),
        ...(view.others ? [{ key: "others", amount: view.others, paid: true }] : []),
        ...view.shops.filter((one) => one.got <= 0).map((one) => ({ key: one.shop.id, amount: one.amount, paid: false })),
    ];
    const close = async () => {
        if (await press((calls) => calls.markGoal(goal.id, "close"))) said(t("wholesale.need.didClose"), () => void press((calls) => calls.markGoal(goal.id, "open")));
    };
    return (
        <section className={cn("overflow-hidden rounded-[24px] text-white", view.reached ? "bg-[#1d6b40]" : "bg-[#6a2a35]")}>
            <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 px-7 pt-6 max-md:px-5 max-md:pt-5">
                <div>
                    <h2 className="text-base font-bold [unicode-bidi:plaintext]">{view.reached ? t("wholesale.need.reached") : t("wholesale.need.came")}</h2>
                    <p className={cn("text-[clamp(46px,5.4vw,70px)] font-bold leading-[1.05]", DISPLAY, view.got > 0 && !view.reached && "text-[#ffd29a]")}><RollingNumber value={view.got} format={formatCount} /></p>
                    <p className="mt-1 text-base font-semibold [unicode-bidi:plaintext]">{t(view.over ? "wholesale.need.ofOver" : "wholesale.need.of", { amount: formatCount(view.amount), day })}</p>
                </div>
                {mayWrite && (
                    <div className="flex flex-wrap gap-2">
                        {view.waiting.length > 0 && !view.reached && <button type="button" onClick={() => open({ kind: "goal" })} className={LOUD_BUTTON}><MessageCircle className="size-4" aria-hidden="true" />{t("wholesale.need.sendRest", { count: view.waiting.length })}</button>}
                        <button type="button" onClick={() => open({ kind: "pay" })} className={view.waiting.length && !view.reached ? QUIET_BUTTON : LOUD_BUTTON}><Banknote className="size-[18px]" aria-hidden="true" />{t("wholesale.pay.take")}</button>
                        {!view.waiting.length && !view.reached && <button type="button" onClick={() => open({ kind: "goal" })} className={QUIET_BUTTON}>{t("wholesale.need.messages")}</button>}
                        <button type="button" disabled={busy} onClick={() => void close()} className={QUIET_BUTTON}>{t("wholesale.need.close")}</button>
                    </div>
                )}
            </div>
            <ul className="mt-4 flex flex-wrap gap-2 px-7 max-md:px-5">
                {view.shops.map((one) => <Chip key={one.shop.id} one={one} today={today} />)}
                {view.others > 0 && <li className="rounded-[14px] bg-[#ffd29a] px-3.5 py-2 text-[#1d1715]"><b className={cn("block text-base leading-snug", DISPLAY)}>{t("wholesale.need.fromOthers")}</b><span className="text-sm font-semibold [unicode-bidi:plaintext]">{t("wholesale.need.paid", { amount: formatCount(view.others) })}</span></li>}
            </ul>
            <ClimbHill steps={steps} goal={view.amount} label={t("wholesale.need.hill")} className="mt-1" />
        </section>
    );
}

function Chip({ one, today }: { one: GoalShop; today: string }) {
    const { t } = useLanguage();
    const words = one.got > 0 ? t("wholesale.need.paid", { amount: formatCount(one.got) }) : one.sent_on ? t("wholesale.need.askedAgo", { ago: agoInside(t, today, one.sent_on) }) : t("wholesale.need.notAsked");
    return (
        <li className={cn("max-w-full rounded-[14px] px-3.5 py-2", one.got > 0 ? "bg-[#ffd29a] text-[#1d1715]" : "bg-white/[0.14]")}>
            <ShopName name={one.shop.name} className="text-base" />
            <span className="block text-sm font-semibold [unicode-bidi:plaintext]">{words}</span>
        </li>
    );
}
