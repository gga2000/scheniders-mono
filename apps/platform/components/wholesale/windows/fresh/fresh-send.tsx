"use client";

import { Check, MessageCircle, PackagePlus } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { useShopLink } from "@/hooks/use-shop-link";
import { useWholesaleFresh } from "@/hooks/use-wholesale";
import { useWholesaleMoves } from "@/hooks/use-wholesale-moves";
import { linesFor, type LastFresh } from "@/lib/wholesale/fresh";
import { freshText, whoOf } from "@/lib/wholesale/messages";
import type { Fresh, Goods, Home } from "@/lib/wholesale/schemas";
import { agoInside } from "@/lib/wholesale/words";
import { cn } from "@/lib/utils";
import { GoodPhoto } from "../../good-photo";
import { CARD, DISPLAY, FILL_BUTTON, GREEN_WORDS, MAIN_BUTTON } from "../../look";
import { LoadState } from "../../load-state";
import { ShopName } from "../../shop-name";
import { shopPlace } from "../../shop-place";
import { useTellShop } from "../../use-tell-shop";
import { FootTotal, Frame } from "../frame";
import { WindowWaiting } from "../pick-shop";

interface FreshSendProps {
    last: LastFresh;
    goods: Goods;
    home: Home;
    onOther: () => void;
    onClose: () => void;
}

/** One press for each shop: his WhatsApp opens on it with its own prices written. */
export function FreshSend({ last, goods, home, onOther, onClose }: FreshSendProps) {
    const { t } = useLanguage();
    const { press, said, busy } = useWholesaleMoves();
    const read = useWholesaleFresh([...new Set(last.goods.map((good) => good.product_id))]);
    const sent = last.shops.filter((shop) => shop.sent_on).length;
    const takeBack = async () => {
        if (!(await press((calls) => calls.markFresh(last.id, "back")))) return;
        onClose();
        said(t("wholesale.fresh.didBack"), () => void press((calls) => calls.markFresh(last.id, "again")));
    };
    return (
        <Frame
            title={t("wholesale.fresh.sendTitle")} icon={PackagePlus} onClose={onClose}
            footer={(
                <>
                    <FootTotal words={sent === last.shops.length ? t("wholesale.fresh.allSent") : t("wholesale.fresh.count", { sent, all: last.shops.length })} />
                    <button type="button" disabled={busy} onClick={() => void takeBack()} className={cn(FILL_BUTTON, "min-h-14 px-5 max-md:flex-1")}>{t("wholesale.fresh.takeBack")}</button>
                    <button type="button" onClick={onOther} className={cn(FILL_BUTTON, "min-h-14 px-5 max-md:flex-1")}>{t("wholesale.fresh.other")}</button>
                </>
            )}
        >
            <LoadState read={read} waiting={<WindowWaiting />}>{(fresh) => <Messages last={last} goods={goods} home={home} fresh={fresh} />}</LoadState>
        </Frame>
    );
}

function Messages({ last, goods, home, fresh }: { last: LastFresh; goods: Goods; home: Home; fresh: Fresh }) {
    const { t, language } = useLanguage();
    const { press, busy } = useWholesaleMoves();
    const tell = useTellShop();
    const linkOf = useShopLink();
    const rows = last.shops.flatMap(({ id, sent_on }) => {
        const shop = home.shops.find((one) => one.id === id);
        const own = fresh.shops.find((one) => one.id === id);
        if (!shop || !own) return [];
        const lines = linesFor(goods, last.goods, shop, own.specials);
        return [{ shop, sent_on, lines, words: freshText(whoOf(shop), lines, linkOf(own.link_code)) }];
    });
    const next = rows.find((row) => !row.sent_on);
    const seen = next ?? rows[0];
    if (!seen?.lines.length) return <p className="py-10 text-center font-medium text-muted-foreground">{t("wholesale.fresh.gone")}</p>;
    return (
        <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
            <ul className={cn(CARD, "divide-y divide-(--card-border) px-4")}>
                {rows.map(({ shop, sent_on, words }) => (
                    <li key={shop.id} className="flex min-h-[70px] items-center gap-3 py-2.5">
                        <span className="min-w-0 flex-1">
                            <ShopName name={shop.name} />
                            {sent_on
                                ? <span className={cn("flex items-center gap-1.5 text-sm font-bold", GREEN_WORDS)}><Check className="size-4" strokeWidth={3} aria-hidden="true" />{t("wholesale.fresh.sent", { ago: agoInside(t, home.today, sent_on) })}</span>
                                : <span className="block truncate text-sm font-medium text-muted-foreground [unicode-bidi:plaintext]">{shopPlace(shop, language)}</span>}
                        </span>
                        <button type="button" disabled={busy} onClick={() => tell(shop, words, () => void press((calls) => calls.freshSent(last.id, shop.id)))} className={shop.id === next?.shop.id ? MAIN_BUTTON : FILL_BUTTON}><MessageCircle className="size-4" aria-hidden="true" />{t(sent_on ? "wholesale.fresh.again" : "wholesale.fresh.send")}</button>
                    </li>
                ))}
            </ul>
            <section className="rounded-[22px] bg-[#1d6b40] p-4 text-white">
                <h2 className={cn("px-1 text-[19px] font-bold [unicode-bidi:plaintext]", DISPLAY)}>{t("wholesale.fresh.message", { name: seen.shop.name })}</h2>
                <div className="mt-3 rounded-[18px] bg-[#fffdf8] p-3.5 text-[#1d1715]">
                    <ul className="flex flex-wrap gap-2">{seen.lines.slice(0, 5).map((line) => <li key={line.key}><GoodPhoto src={line.image} size={52} className="dark:bg-[#f1ebdf]" /></li>)}</ul>
                    <p dir="auto" className="mt-3 whitespace-pre-line [overflow-wrap:anywhere] text-[15px] font-semibold leading-relaxed">{seen.words}</p>
                </div>
                <p className="mt-3 px-1 text-[15px] font-semibold leading-relaxed [unicode-bidi:plaintext]">{t("wholesale.fresh.onPages")}</p>
            </section>
        </div>
    );
}
