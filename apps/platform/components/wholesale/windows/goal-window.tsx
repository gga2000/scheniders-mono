"use client";

import { Check, HandCoins, MessageCircle } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { useShopLink } from "@/hooks/use-shop-link";
import { useWholesaleHome, useWholesaleSides } from "@/hooks/use-wholesale";
import { useWholesaleMoves } from "@/hooks/use-wholesale-moves";
import { needText, whoOf, withLink } from "@/lib/wholesale/messages";
import { goalView, type GoalShop } from "@/lib/wholesale/need";
import type { Goal, Home } from "@/lib/wholesale/schemas";
import { agoInside, dayAheadText } from "@/lib/wholesale/words";
import { cn, formatCount } from "@/lib/utils";
import { Amount } from "../amount";
import { CARD, DISPLAY, FILL_BUTTON, GREEN_WORDS, MAIN_BUTTON } from "../look";
import { LoadState } from "../load-state";
import { ShopName } from "../shop-name";
import { useTellShop } from "../use-tell-shop";
import { useWholesaleWindow } from "../window-context";
import { FootTotal, Frame } from "./frame";
import { WindowWaiting } from "./pick-shop";

/** The messages of «أحتاج فلوس», one press for each shop. */
export function GoalWindow({ onClose }: { onClose: () => void }) {
    const { t } = useLanguage();
    const sides = useWholesaleSides();
    const home = useWholesaleHome();
    if (sides.data?.goal && home.data) return <Messages goal={sides.data.goal} home={home.data} onClose={onClose} />;
    return <Frame title={t("wholesale.need.sendTitle")} icon={HandCoins} onClose={onClose}><LoadState read={sides} waiting={<WindowWaiting />}>{() => (home.data ? <p className="py-10 text-center font-medium text-muted-foreground">{t("wholesale.need.noGoal")}</p> : <WindowWaiting />)}</LoadState></Frame>;
}

function Messages({ goal, home, onClose }: { goal: Goal; home: Home; onClose: () => void }) {
    const { t, language } = useLanguage();
    const { open } = useWholesaleWindow();
    const { press, busy } = useWholesaleMoves();
    const tell = useTellShop();
    const linkOf = useShopLink();
    const { today } = home;
    // In the order they were picked, so a row stays where it was after its message went.
    const { shops, got } = goalView(goal, home.shops, today);
    const rows = goal.shops.flatMap(({ shop_id }) => shops.filter((one) => one.shop.id === shop_id));
    const next = rows.find((row) => !row.sent_on && !row.got);
    const seen = next ?? rows[0];
    const sent = rows.filter((row) => row.sent_on).length;
    const day = dayAheadText(t, language, today, goal.by_on);
    const wordsTo = ({ shop, amount, link_code }: GoalShop) => withLink(needText(whoOf(shop), shop.balance, Math.min(amount, Math.max(shop.balance, 0)), today, goal.by_on), linkOf(link_code));
    return (
        <Frame
            title={t("wholesale.need.sendTitle")} icon={HandCoins} onClose={onClose}
            footer={(
                <>
                    <FootTotal words={sent === rows.length ? t("wholesale.fresh.allSent") : t("wholesale.fresh.count", { sent, all: rows.length })} />
                    <button type="button" onClick={() => open({ kind: "need", amount: Math.max(0, goal.amount - got) || goal.amount, byOn: goal.by_on > today ? goal.by_on : undefined })} className={cn(FILL_BUTTON, "min-h-14 px-5 max-md:w-full")}>{t("wholesale.need.again")}</button>
                </>
            )}
        >
            <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
                <ul className={cn(CARD, "divide-y divide-(--card-border) px-4")}>
                    {rows.map((row) => (
                        <li key={row.shop.id} className="flex min-h-[74px] items-center gap-3 py-2.5">
                            <span className="min-w-0 flex-1">
                                <ShopName name={row.shop.name} />
                                {row.got > 0
                                    ? <span className={cn("flex items-center gap-1.5 text-sm font-bold [unicode-bidi:plaintext]", GREEN_WORDS)}><Check className="size-4" strokeWidth={3} aria-hidden="true" />{t("wholesale.need.paid", { amount: formatCount(row.got) })}</span>
                                    : row.sent_on
                                        ? <span className={cn("flex items-center gap-1.5 text-sm font-bold", GREEN_WORDS)}><Check className="size-4" strokeWidth={3} aria-hidden="true" />{t("wholesale.fresh.sent", { ago: agoInside(t, today, row.sent_on) })}</span>
                                        : <Amount value={row.amount} className="text-[15px] font-semibold text-muted-foreground" />}
                            </span>
                            <button type="button" disabled={busy} onClick={() => tell(row.shop, wordsTo(row), () => void press((calls) => calls.goalSent(goal.id, row.shop.id)))} className={row === next ? MAIN_BUTTON : FILL_BUTTON}><MessageCircle className="size-4" aria-hidden="true" />{t(row.sent_on ? "wholesale.fresh.again" : "wholesale.fresh.send")}</button>
                        </li>
                    ))}
                </ul>
                {seen && (
                    <section className="rounded-[22px] bg-[#1d6b40] p-4 text-white">
                        <h2 className={cn("px-1 text-[19px] font-bold [unicode-bidi:plaintext]", DISPLAY)}>{t("wholesale.fresh.message", { name: seen.shop.name })}</h2>
                        <p dir="auto" className="mt-3 whitespace-pre-line rounded-[18px] bg-[#fffdf8] p-3.5 text-[15px] font-semibold leading-relaxed text-[#1d1715] [overflow-wrap:anywhere]">{wordsTo(seen)}</p>
                        <p className="mt-3 px-1 text-[15px] font-semibold leading-relaxed [unicode-bidi:plaintext]">{t("wholesale.need.climbs", { amount: formatCount(goal.amount), day })}</p>
                    </section>
                )}
            </div>
        </Frame>
    );
}
