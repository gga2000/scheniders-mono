"use client";

import { useState } from "react";
import { Check, PackagePlus, Search, Store } from "lucide-react";
import { normalizeArabic } from "@scheniders/shared/arabic-search";
import { useLanguage } from "@/hooks/use-language";
import { useWholesaleFresh, useWholesalePress } from "@/hooks/use-wholesale";
import { shortDay } from "@/lib/wholesale/days";
import { buyersOf, type LastFresh } from "@/lib/wholesale/fresh";
import { goodKey, goodName, goodShort } from "@/lib/wholesale/goods";
import type { Good, Goods, Home } from "@/lib/wholesale/schemas";
import { cn } from "@/lib/utils";
import { GoodPhoto } from "../../good-photo";
import { DISPLAY, FIELD, FILL_BUTTON, LINK_BUTTON, SAVE_BUTTON } from "../../look";
import { ShopName } from "../../shop-name";
import { ToggleCard } from "../../toggle-card";
import { useWholesaleWindow } from "../../window-context";
import { FootTotal, Frame } from "../frame";

/** As many as one message can carry. */
const MOST = 30;
const STEP = 24;
const SEARCH_FROM = 12;

interface FreshPickProps {
    goods: Goods;
    home: Home;
    last: LastFresh | null;
    onReady: () => void;
    onClose: () => void;
}

/** What arrived, the newest product first, and who hears about it: the shops that buy that kind are already ticked. */
export function FreshPick({ goods, home, last, onReady, onClose }: FreshPickProps) {
    const { t } = useLanguage();
    const { open } = useWholesaleWindow();
    const { press, busy } = useWholesalePress();
    const [id] = useState(() => crypto.randomUUID());
    const [picked, setPicked] = useState<readonly Good[]>([]);
    const [search, setSearch] = useState("");
    const [steps, setSteps] = useState(1);
    /** Ticked or not by hand; the rest follow what they buy. */
    const [byHand, setByHand] = useState<Readonly<Record<string, boolean>>>({});
    const [links, setLinks] = useState(true);

    const fresh = useWholesaleFresh([...new Set(picked.map((good) => good.product_id))]);
    const known = new Map(fresh.data?.shops.map((shop) => [shop.id, shop]));
    const buyers = new Set(picked.length && fresh.data ? buyersOf(fresh.data.shops) : []);
    const told = (shopId: string) => byHand[shopId] ?? buyers.has(shopId);
    const shops = [...home.shops].sort((a, b) => (known.get(b.id)?.pieces ?? 0) - (known.get(a.id)?.pieces ?? 0));
    const chosen = shops.filter((shop) => told(shop.id));
    const noLink = chosen.filter((shop) => known.get(shop.id)?.link === "none");

    const here = goods.items.filter((good) => good.free > 0);
    const asked = normalizeArabic(search).trim();
    const found = asked ? here.filter((good) => normalizeArabic(`${goodName(good)} ${good.short_name ?? ""}`).includes(asked)) : here;
    const isPicked = (good: Good) => picked.some((one) => goodKey(one) === goodKey(good));
    const pick = (good: Good) => setPicked(isPicked(good) ? picked.filter((one) => goodKey(one) !== goodKey(good)) : [...picked, good]);
    const tickAll = (on: boolean) => setByHand(Object.fromEntries(home.shops.map((shop) => [shop.id, on])));

    const ready = picked.length > 0 && chosen.length > 0 && !!fresh.data && !fresh.isPlaceholderData;
    const save = async () => {
        const done = await press(async (calls) => {
            const saved = await calls.saveFresh(id, [...picked], chosen.map((shop) => shop.id));
            if (!saved.ok || !links) return saved;
            for (const shop of noLink) {
                const made = await calls.setLink(shop.id, "open");
                if (!made.ok) return made;
            }
            return saved;
        });
        if (done) onReady();
    };
    return (
        <Frame
            title={t("wholesale.fresh.title")} icon={PackagePlus} size="l" onClose={onClose} bodyClassName="lg:overflow-hidden lg:p-0"
            footer={(
                <>
                    <FootTotal words={picked.length ? t("wholesale.fresh.sum", { goods: t("wholesale.n.goods", { count: picked.length }), shops: t("wholesale.n.shops", { count: chosen.length }) }) : t("wholesale.fresh.what")} />
                    <button type="button" disabled={!ready || busy} onClick={() => void save()} className={cn(SAVE_BUTTON, "max-md:w-full")}>{t("wholesale.fresh.make")}</button>
                </>
            )}
        >
            <div className="grid gap-6 lg:h-full lg:max-h-[calc(94dvh-170px)] lg:grid-cols-[minmax(0,1fr)_380px] lg:grid-rows-[minmax(0,1fr)] lg:gap-0">
                <section className="flex min-h-0 flex-col gap-3 lg:py-5 lg:pl-5 lg:pr-1">
                    <div className="flex flex-wrap items-center justify-between gap-3 lg:pr-4">
                        <h2 className={cn("text-xl font-bold text-foreground", DISPLAY)}>{t("wholesale.fresh.what")}</h2>
                        {last && <button type="button" onClick={onReady} className={LINK_BUTTON}>{t("wholesale.fresh.last", { day: shortDay(last.day) })}</button>}
                    </div>
                    {here.length > SEARCH_FROM && (
                        <label className="relative block lg:mr-4">
                            <Search className="pointer-events-none absolute start-4 top-1/2 size-[18px] -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                            <input type="text" autoComplete="off" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("wholesale.goods.search")} aria-label={t("wholesale.goods.search")} className={cn(FIELD, "ps-11")} />
                        </label>
                    )}
                    <div className="min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain lg:pr-4">
                        <ul className="grid grid-cols-[repeat(auto-fill,minmax(132px,1fr))] gap-2.5">
                            {found.slice(0, steps * STEP).map((good) => {
                                const on = isPicked(good);
                                return (
                                    <li key={goodKey(good)}>
                                        <button type="button" aria-pressed={on} disabled={!on && picked.length >= MOST} onClick={() => pick(good)} title={goodName(good)} className="relative grid w-full gap-2 rounded-[20px] bg-white p-2.5 text-foreground hover:bg-[#f1ebdf] aria-pressed:bg-[#1d1715] aria-pressed:text-white disabled:opacity-45 dark:bg-white/[0.05] dark:hover:bg-white/[0.1] dark:aria-pressed:bg-[#ffd29a] dark:aria-pressed:text-[#1d1715]">
                                            <GoodPhoto src={good.image} size={160} className="aspect-square h-auto! w-full!" />
                                            <span className="truncate px-1 pb-0.5 text-[15px] font-bold"><bdi>{goodShort(good)}</bdi></span>
                                            {on && <span className="absolute right-4 top-4 grid size-8 place-items-center rounded-full bg-[#d91f36] text-white"><Check className="size-5" strokeWidth={3} aria-hidden="true" /></span>}
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                        {!found.length && <p className="py-12 text-center font-medium text-muted-foreground">{t(here.length ? "wholesale.goods.notFound" : "wholesale.fresh.noGoods")}</p>}
                        {found.length > steps * STEP && <div className="py-3 text-center"><button type="button" onClick={() => setSteps(steps + 1)} className={FILL_BUTTON}>{t("wholesale.goods.more", { count: found.length - steps * STEP })}</button></div>}
                    </div>
                </section>
                <section className="flex min-h-0 flex-col gap-3 lg:p-5 lg:pl-3">
                    <div className="flex items-center justify-between gap-3">
                        <h2 className={cn("text-xl font-bold text-foreground", DISPLAY)}>{t("wholesale.fresh.who")}</h2>
                        {picked.length > 0 && home.shops.length > 1 && <button type="button" onClick={() => tickAll(chosen.length < home.shops.length)} className={cn(LINK_BUTTON, "-my-2")}>{t(chosen.length < home.shops.length ? "wholesale.fresh.all" : "wholesale.fresh.nobody")}</button>}
                    </div>
                    {!home.shops.length ? (
                        <div className="grid justify-items-start gap-3">
                            <p className="text-[15px] font-medium text-muted-foreground">{t("wholesale.pick.none")}</p>
                            <button type="button" onClick={() => open({ kind: "shop" })} className={FILL_BUTTON}><Store className="size-[18px]" aria-hidden="true" />{t("wholesale.shop.new")}</button>
                        </div>
                    ) : !picked.length ? <p className="text-[15px] font-medium leading-relaxed text-muted-foreground">{t("wholesale.fresh.pickFirst")}</p> : (
                        <>
                            <ul className="min-h-0 divide-y divide-(--card-border) lg:flex-1 lg:overflow-y-auto lg:overscroll-contain">
                                {shops.map((shop) => {
                                    const pieces = known.get(shop.id)?.pieces ?? 0;
                                    return (
                                        <li key={shop.id}>
                                            <label className="flex min-h-[62px] cursor-pointer items-center gap-3 py-2">
                                                <input type="checkbox" checked={told(shop.id)} onChange={(e) => setByHand({ ...byHand, [shop.id]: e.target.checked })} className="size-6 shrink-0 cursor-pointer accent-[#1f7a4a]" />
                                                <span className="min-w-0 flex-1">
                                                    <ShopName name={shop.name} />
                                                    <span className="block text-sm font-medium text-muted-foreground [unicode-bidi:plaintext]">{pieces ? t("wholesale.fresh.took", { pieces: t("wholesale.n.pieces", { count: pieces }) }) : t("wholesale.fresh.tookNone")}</span>
                                                </span>
                                            </label>
                                        </li>
                                    );
                                })}
                            </ul>
                            {noLink.length > 0 && <ToggleCard title={t("wholesale.fresh.links")} sub={t("wholesale.fresh.linksSub", { shops: t("wholesale.n.shops", { count: noLink.length }) })} on={links} onChange={setLinks} />}
                        </>
                    )}
                </section>
            </div>
        </Frame>
    );
}
