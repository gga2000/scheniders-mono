"use client";

import { Check, TriangleAlert, X } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { askedPieces, askedTotal, listOfAsk } from "@/lib/wholesale/asks";
import type { Ask, Goods, HomeShop } from "@/lib/wholesale/schemas";
import { agoText, piecesText } from "@/lib/wholesale/words";
import { cn, formatCount } from "@/lib/utils";
import { Amount } from "../amount";
import { DISPLAY, FILL_BUTTON, MAIN_BUTTON, NOTE } from "../look";
import { ShopName } from "../shop-name";
import { useSentList } from "../use-sent-list";
import { useWholesaleWindow } from "../window-context";
import { GoodPictures } from "./good-pictures";

/** A list a shop sent from its own page. It changes nothing until it is answered: take it, look it over first, or say no. */
export function SentCard({ today, ask, goods, shop }: { today: string; ask: Ask; goods: Goods | undefined; shop: HomeShop | undefined }) {
    const { t } = useLanguage();
    const { open, mayWrite } = useWholesaleWindow();
    const { accept, decline, busy, missingText } = useSentList(ask);
    const fits = goods && listOfAsk(ask, goods);
    const over = shop && fits ? shop.balance + fits.total - shop.debt_limit : 0;
    const warnings = [
        over > 0 && t("wholesale.account.over", { over: formatCount(over) }),
        fits && fits.missing.length > 0 && t("wholesale.write.missing", { goods: missingText(fits.missing) }),
    ].filter((w): w is string => !!w);
    const look = () => open({ kind: "list", shopId: ask.shop.id, asked: ask });

    return (
        <article className="relative grid grid-cols-[minmax(0,1fr)] gap-3 rounded-[18px] border-2 border-[#1d1715] bg-white p-3.5 dark:border-[#ffd29a] dark:bg-white/[0.05]">
            {/* The whole card opens the list; the buttons lie over it. */}
            {mayWrite && <button type="button" aria-label={t("wholesale.sent.open", { name: ask.shop.name })} onClick={look} className="absolute inset-0 rounded-[16px]" />}
            <div className="pointer-events-none flex items-center justify-between gap-2">
                <ShopName name={ask.shop.name} />
                <span className="shrink-0 text-sm font-semibold text-muted-foreground">{agoText(t, today, ask.day)}</span>
            </div>
            <div className="pointer-events-none flex items-end justify-between gap-2">
                <Amount value={askedTotal(ask)} className={cn("text-[27px] font-bold leading-none text-foreground", DISPLAY)} />
                <span className="text-sm font-semibold text-muted-foreground">{piecesText(t, askedPieces(ask))}</span>
            </div>
            <GoodPictures lines={ask.lines} />
            {ask.note && <p dir="auto" className="pointer-events-none line-clamp-3 text-[15px] font-medium leading-relaxed text-foreground">{ask.note}</p>}
            {warnings.map((words) => <p key={words} className={cn(NOTE, "pointer-events-none flex items-start gap-2 rounded-xl px-3 py-2 text-sm font-bold")}><TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" /><span className="[unicode-bidi:plaintext]">{words}</span></p>)}
            {mayWrite && (
                <div className="relative flex flex-wrap gap-2">
                    <button type="button" disabled={busy || !goods} onClick={() => { if (goods) void accept(goods); }} className={cn(MAIN_BUTTON, "min-w-0 flex-auto px-2.5 bg-[#1f7a4a] text-white hover:bg-[#186239]")}>
                        <Check className="size-[18px] shrink-0" aria-hidden="true" />{fits?.missing.length && fits.total ? t("wholesale.sent.acceptPart", { amount: formatCount(fits.total) }) : t("wholesale.sent.accept")}
                    </button>
                    <button type="button" onClick={look} className={cn(FILL_BUTTON, "flex-1 px-2.5")}>{t("wholesale.tool.edit")}</button>
                    <button type="button" disabled={busy} title={t("wholesale.sent.decline")} aria-label={t("wholesale.sent.decline")} onClick={() => void decline()} className={cn(FILL_BUTTON, "w-11 px-0")}><X className="size-[18px]" aria-hidden="true" /></button>
                </div>
            )}
        </article>
    );
}
