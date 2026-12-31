"use client";

import { useState } from "react";
import { Check, MessageCircle } from "lucide-react";
import { QuietLink } from "@/components/layout/quiet-link";
import { useLanguage } from "@/hooks/use-language";
import type { Coming } from "@/lib/wholesale/cash-line";
import { daysAgo } from "@/lib/wholesale/days";
import { dayAheadText } from "@/lib/wholesale/words";
import { cn } from "@/lib/utils";
import { Amount } from "../amount";
import { CARD, DISPLAY, FILL_BUTTON, GREEN_WORDS, LINK_BUTTON, RED_WORDS } from "../look";
import { ShopName } from "../shop-name";
import { useWholesaleWindow } from "../window-context";

const SHOWN = 6;

/** What the shops owe him, each part on the day it is expected. What is late comes last: nobody knows its day. */
export function TheirsCard({ coming, today }: { coming: readonly Coming[]; today: string }) {
    const { t, language } = useLanguage();
    const { open, mayWrite } = useWholesaleWindow();
    const [all, setAll] = useState(false);
    const wordsOf = (one: Coming) => {
        if (one.day === null) return t("wholesale.ask.late", { count: daysAgo(today, one.since ?? today) });
        return t(one.why === "promise" ? "wholesale.need.promised" : one.why === "step" ? "wholesale.need.step" : "wholesale.need.due", { day: dayAheadText(t, language, today, one.day) });
    };
    return (
        <section className={cn(CARD, "px-5 pb-2 pt-4")}>
            <h2 className="text-base font-bold text-foreground">{t("wholesale.sides.theirs")}</h2>
            <p className={cn("text-[clamp(38px,4vw,52px)] font-bold leading-tight", DISPLAY, GREEN_WORDS)}><Amount value={coming.reduce((sum, one) => sum + one.amount, 0)} /></p>
            {!coming.length && <p className="flex items-center gap-2 py-4 text-sm font-semibold text-muted-foreground"><Check className="size-5 text-[#1f7a4a]" aria-hidden="true" />{t("wholesale.sides.theirsNone")}</p>}
            <ul className="mt-1 divide-y divide-(--card-border)">
                {(all ? coming : coming.slice(0, SHOWN)).map((one) => (
                    <li key={`${one.shop.id}:${one.why}:${one.day ?? one.since}`} className="flex min-h-[67px] items-center gap-3 py-2.5">
                        <QuietLink href={`/wholesale/shops/${one.shop.id}`} className="min-w-0 flex-1 hover:underline hover:underline-offset-4">
                            <ShopName name={one.shop.name} />
                            <span className={cn("block truncate text-sm font-medium [unicode-bidi:plaintext]", one.day === null ? RED_WORDS : "text-muted-foreground")}>{wordsOf(one)}</span>
                        </QuietLink>
                        <Amount value={one.amount} className={cn("text-xl font-bold text-foreground", DISPLAY)} />
                        {one.day === null && mayWrite && <button type="button" onClick={() => open({ kind: "message", shopId: one.shop.id, about: "ask" })} className={FILL_BUTTON}><MessageCircle className="size-4" aria-hidden="true" />{t("wholesale.ask.remind")}</button>}
                    </li>
                ))}
            </ul>
            {coming.length > SHOWN && <button type="button" onClick={() => setAll(!all)} className={LINK_BUTTON}>{all ? t("wholesale.sides.less") : t("wholesale.sides.all", { count: coming.length })}</button>}
        </section>
    );
}
