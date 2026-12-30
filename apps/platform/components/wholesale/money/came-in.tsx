"use client";

import { ReceiptText } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { clock, minuteOfDay } from "@/lib/wholesale/night";
import { asksOfToday } from "@/lib/wholesale/shops-view";
import type { Home, Money } from "@/lib/wholesale/schemas";
import { cn } from "@/lib/utils";
import { Amount } from "../amount";
import { AskRows } from "../ask-today";
import { CARD, DISPLAY, GREEN_WORDS, LINK_BUTTON } from "../look";
import { methodName } from "../pay-methods";
import { ShopName } from "../shop-name";
import { useWholesaleWindow } from "../window-context";

const ASKS = 4;

/** What the shops paid today, the last one first, and who has not paid yet. */
export function CameIn({ pays, home, onAll }: { pays: Money["pays"]; home: Home | undefined; onAll: () => void }) {
    const { t } = useLanguage();
    const { open } = useWholesaleWindow();
    const asks = home ? asksOfToday(home) : [];
    return (
        <section className={cn(CARD, "px-5 pb-3 pt-4")}>
            <h2 className={cn("text-[21px] font-bold text-foreground", DISPLAY)}>{t("wholesale.money.cameIn")}</h2>
            {pays.length ? (
                <ul className="divide-y divide-(--card-border)">
                    {pays.toReversed().map((pay) => (
                        <li key={pay.id}>
                            <button type="button" aria-label={t("wholesale.money.receiptOf", { name: pay.shop })} onClick={() => open({ kind: "paper", moveId: pay.id })} className="flex min-h-[66px] w-full items-center gap-3 py-2.5 text-left hover:underline hover:underline-offset-4">
                                <span className="min-w-0 flex-1">
                                    <ShopName name={pay.shop} />
                                    <span className="[unicode-bidi:plaintext] block text-sm font-medium text-muted-foreground">{methodName(t, pay.method)}{t("wholesale.comma")}<bdi dir="ltr">{clock(minuteOfDay(pay.at)).time}</bdi></span>
                                </span>
                                <Amount value={pay.amount} className={cn("text-xl font-bold", DISPLAY, GREEN_WORDS)} />
                                <ReceiptText className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                            </button>
                        </li>
                    ))}
                </ul>
            ) : <p className="py-4 text-sm font-medium text-muted-foreground">{t("wholesale.money.noneToday")}</p>}
            {home && asks.length > 0 && (
                <div className="mt-2 border-t border-(--card-border) pt-3">
                    <h3 className="text-base font-bold text-muted-foreground">{t("wholesale.money.waiting")}</h3>
                    <AskRows home={home} asks={asks.slice(0, ASKS)} />
                    {asks.length > ASKS && <button type="button" onClick={onAll} className={LINK_BUTTON}>{t("wholesale.ask.all", { count: asks.length })}</button>}
                </div>
            )}
        </section>
    );
}
