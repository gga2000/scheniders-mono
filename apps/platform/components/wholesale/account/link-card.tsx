"use client";

import { useState } from "react";
import { Check, Copy, Link2, MessageCircle, Smartphone } from "lucide-react";
import { useCopyText } from "@/hooks/use-copy-text";
import { useLanguage } from "@/hooks/use-language";
import { useShopLink } from "@/hooks/use-shop-link";
import { useWholesaleMoves } from "@/hooks/use-wholesale-moves";
import { baghdadDayKey } from "@/lib/order-window";
import type { LinkStep } from "@/lib/wholesale/calls";
import { linkText, whoOf } from "@/lib/wholesale/messages";
import type { Account } from "@/lib/wholesale/schemas";
import { agoInside } from "@/lib/wholesale/words";
import { cn } from "@/lib/utils";
import { FILL_BUTTON, LINK_BUTTON, MAIN_BUTTON, NOTE } from "../look";
import { SideCard } from "../side-card";
import { useTellShop } from "../use-tell-shop";
import { useWholesaleWindow } from "../window-context";

const WORDS = "text-[15px] font-medium leading-relaxed text-muted-foreground";

/** The shop's own page: its prices, its account, and the lists it sends by itself. Nobody has the key until the merchant gives it. */
export function LinkCard({ account }: { account: Account }) {
    const { t } = useLanguage();
    const { mayWrite } = useWholesaleWindow();
    const { press, busy, said } = useWholesaleMoves();
    const { shop } = account;
    if (shop.archived || (!mayWrite && shop.link === "none")) return null;
    const step = (what: LinkStep) => press((calls) => calls.setLink(shop.id, what));
    const reopen = async () => {
        if (await step("open")) said(t("wholesale.link.didOpen", { name: shop.name }), () => void step("close"));
    };
    return (
        <SideCard title={t("wholesale.link.title")} icon={Smartphone}>
            {shop.link === "none" ? (
                <>
                    <p className={WORDS}>{t("wholesale.link.what")}</p>
                    <button type="button" disabled={busy} onClick={() => void step("open")} className={MAIN_BUTTON}><Link2 className="size-4" aria-hidden="true" />{t("wholesale.link.make")}</button>
                </>
            ) : shop.link === "closed" ? (
                <>
                    <p className={WORDS}>{t("wholesale.link.closed")}</p>
                    {mayWrite && <button type="button" disabled={busy} onClick={() => void reopen()} className={FILL_BUTTON}><Link2 className="size-4" aria-hidden="true" />{t("wholesale.link.reopen")}</button>}
                </>
            ) : <OpenLink account={account} />}
        </SideCard>
    );
}

function OpenLink({ account: { today, shop } }: { account: Account }) {
    const { t } = useLanguage();
    const { mayWrite } = useWholesaleWindow();
    const { press, busy, said } = useWholesaleMoves();
    const tell = useTellShop();
    const url = useShopLink()(shop.link_code);
    const { copied, copy } = useCopyText(url ?? "");
    const [asking, setAsking] = useState(false);
    const step = (what: LinkStep) => press((calls) => calls.setLink(shop.id, what));

    const close = async () => {
        if (await step("close")) said(t("wholesale.link.didClose", { name: shop.name }), () => void step("open"));
    };
    const renew = async () => {
        await step("new");
        setAsking(false);
    };
    const story = [
        shop.link_sent_on ? t("wholesale.link.sent", { ago: agoInside(t, today, shop.link_sent_on) }) : t("wholesale.link.notSent"),
        shop.link_seen_at ? t("wholesale.link.seen", { ago: agoInside(t, today, baghdadDayKey(new Date(shop.link_seen_at))) }) : shop.link_sent_on ? t("wholesale.link.notSeen") : "",
    ].filter(Boolean).join(" ");

    return (
        <>
            <p className={WORDS}>{story}</p>
            {mayWrite && url && (
                <>
                    <button type="button" onClick={copy} title={t("wholesale.link.copy")} className="flex min-h-11 w-full min-w-0 items-center gap-2.5 rounded-[14px] bg-[#f1ebdf] px-3.5 text-sm font-semibold text-foreground hover:bg-[#e7decf] dark:bg-white/[0.08] dark:hover:bg-white/[0.14]">
                        <bdi dir="ltr" className="min-w-0 flex-1 truncate text-left">{copied ? t("wholesale.link.copied") : url.replace(/^https?:\/\//, "")}</bdi>
                        {copied ? <Check className="size-4 shrink-0 text-[#1f7a4a] dark:text-[#6fd39a]" aria-hidden="true" /> : <Copy className="size-4 shrink-0" aria-hidden="true" />}
                    </button>
                    <button type="button" disabled={busy} onClick={() => tell(shop, linkText(whoOf(shop), url), () => void step("sent"))} className={cn(shop.link_sent_on ? FILL_BUTTON : MAIN_BUTTON, "w-full")}><MessageCircle className="size-4" aria-hidden="true" />{t("wholesale.link.send")}</button>
                    {asking ? (
                        <div className={cn(NOTE, "grid w-full gap-2.5 rounded-[14px] p-3.5")}>
                            <p role="alert" className="text-[15px] font-semibold leading-relaxed">{t("wholesale.link.askNew")}</p>
                            <div className="flex flex-wrap gap-2">
                                <button type="button" disabled={busy} onClick={() => void renew()} className={cn(FILL_BUTTON, "text-inherit")}>{t("wholesale.link.yesNew")}</button>
                                <button type="button" onClick={() => setAsking(false)} className={MAIN_BUTTON}>{t("wholesale.link.keep")}</button>
                            </div>
                        </div>
                    ) : (
                        <div className="-mb-2 flex w-full justify-between gap-3">
                            <button type="button" disabled={busy} onClick={() => setAsking(true)} className={LINK_BUTTON}>{t("wholesale.link.new")}</button>
                            <button type="button" disabled={busy} onClick={() => void close()} className={cn(LINK_BUTTON, "text-muted-foreground")}>{t("wholesale.link.close")}</button>
                        </div>
                    )}
                </>
            )}
        </>
    );
}
