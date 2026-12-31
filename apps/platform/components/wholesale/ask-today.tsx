"use client";

import { Check, MessageCircle } from "lucide-react";
import { QuietLink } from "@/components/layout/quiet-link";
import { useLanguage } from "@/hooks/use-language";
import { daysAgo } from "@/lib/wholesale/days";
import { asksOfToday, type Ask } from "@/lib/wholesale/shops-view";
import type { Home } from "@/lib/wholesale/schemas";
import { cn } from "@/lib/utils";
import { Amount } from "./amount";
import { CARD, DISPLAY, FILL_BUTTON, LINK_BUTTON } from "./look";
import { ShopName } from "./shop-name";
import { useWholesaleWindow } from "./window-context";

const SHOWN = 4;

/** Who to ask for money today: promised for today first, then the most late. */
export function AskToday({ home, onAll, className }: { home: Home; onAll: () => void; className?: string }) {
    const { t } = useLanguage();
    const asks = asksOfToday(home);
    return (
        <section className={cn(CARD, "px-5 pb-2 pt-4", className)}>
            <h2 className={cn("text-[21px] font-bold leading-tight text-foreground", DISPLAY)}>{t("wholesale.ask.title")}</h2>
            <AskRows home={home} asks={asks.slice(0, SHOWN)} />
            {asks.length > SHOWN && <button type="button" onClick={onAll} className={LINK_BUTTON}>{t("wholesale.ask.all", { count: asks.length })}</button>}
        </section>
    );
}

export function AskRows({ home, asks }: { home: Home; asks: readonly Ask[] }) {
    const { t } = useLanguage();
    if (!asks.length) return <p className="flex items-center gap-2 py-4 text-sm font-semibold text-muted-foreground"><Check className="size-5 text-[#1f7a4a]" aria-hidden="true" />{t("wholesale.ask.none")}</p>;
    return <ul className="mt-1 divide-y divide-(--card-border)">{asks.map((ask) => <AskRow key={ask.shop.id} today={home.today} ask={ask} />)}</ul>;
}

function AskRow({ today, ask }: { today: string; ask: Ask }) {
    const { t } = useLanguage();
    const { open, mayWrite } = useWholesaleWindow();
    const { shop } = ask;
    const since = shop.late_since ? daysAgo(today, shop.late_since) : 0;
    const waited = shop.promise_on ? daysAgo(today, shop.promise_on) : 0;
    const why = ask.asked
        ? t("wholesale.ask.done")
        : ask.why === "step" ? t("wholesale.ask.step")
        : ask.why === "late" ? t("wholesale.ask.late", { count: since })
        : waited > 0 ? t("wholesale.ask.brokePromise", { count: waited }) : t("wholesale.ask.promisedToday");
    return (
        <li className="flex min-h-[67px] items-center gap-3 py-2.5">
            <QuietLink href={`/wholesale/shops/${shop.id}`} className={cn("min-w-0 flex-1 hover:underline hover:underline-offset-4", ask.asked && "text-muted-foreground")}>
                <ShopName name={shop.name} />
                <span className="[unicode-bidi:plaintext] block truncate text-sm font-medium text-muted-foreground">{why}</span>
            </QuietLink>
            <Amount value={ask.amount} className={cn("text-xl font-bold", DISPLAY, ask.asked ? "text-muted-foreground" : "text-foreground")} />
            {ask.asked ? (
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[#1f7a4a]/12 text-[#1a7440] dark:text-[#6fd39a]"><Check className="size-5" aria-hidden="true" /></span>
            ) : mayWrite && (
                <button type="button" onClick={() => open({ kind: "message", shopId: shop.id, about: "ask" })} className={FILL_BUTTON}><MessageCircle className="size-4" aria-hidden="true" />{t("wholesale.ask.remind")}</button>
            )}
        </li>
    );
}
