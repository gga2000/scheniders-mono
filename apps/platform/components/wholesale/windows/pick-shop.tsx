"use client";

import { useState } from "react";
import { ChevronDown, Search, Store, type LucideIcon } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { useWholesaleHome } from "@/hooks/use-wholesale";
import { matchesShop, sortShops } from "@/lib/wholesale/shops-view";
import type { HomeShop } from "@/lib/wholesale/schemas";
import { cn } from "@/lib/utils";
import { Amount } from "../amount";
import { DISPLAY, FIELD, FILL_BUTTON, GREEN_WORDS, RED_WORDS } from "../look";
import { ShopName } from "../shop-name";
import { shopPlace } from "../shop-place";
import { useWholesaleWindow } from "../window-context";
import { Frame } from "./frame";

/** The shops to pick from, the ones that owe the most first. */
export function ShopRows({ except, placeholder, onPick }: { except?: string; placeholder?: string; onPick: (shop: HomeShop) => void }) {
    const { t, language } = useLanguage();
    const { open } = useWholesaleWindow();
    const home = useWholesaleHome().data;
    const [search, setSearch] = useState("");
    const shops = sortShops(home?.shops ?? [], "most").filter((s) => s.id !== except && matchesShop(s, shopPlace(s, language), search));
    return (
        <>
            <label className="relative block">
                <Search className="pointer-events-none absolute start-4 top-1/2 size-[18px] -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <input type="text" autoComplete="off" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={placeholder ?? t("wholesale.pick.name")} aria-label={t("wholesale.shops.search")} className={cn(FIELD, "ps-11")} />
            </label>
            <ul className="mt-3 divide-y divide-(--card-border)">
                {shops.map((shop) => (
                    <li key={shop.id}>
                        <button type="button" onClick={() => onPick(shop)} className="flex min-h-[66px] w-full items-center gap-4 rounded-xl px-2 py-2.5 text-left hover:bg-foreground/[0.05]">
                            <span className="min-w-0 flex-1">
                                <ShopName name={shop.name} />
                                <span className="[unicode-bidi:plaintext] block truncate text-sm font-medium text-muted-foreground">{[shopPlace(shop, language), shop.contact].filter(Boolean).join(t("wholesale.comma"))}</span>
                            </span>
                            <span className={cn("text-lg font-bold", DISPLAY, shop.balance <= 0 ? GREEN_WORDS : shop.late > 0 || shop.balance > shop.debt_limit ? RED_WORDS : "text-foreground")}>{shop.balance === 0 ? t("wholesale.clean") : <><Amount value={Math.abs(shop.balance)} />{shop.balance < 0 && <span className="ms-1.5 text-sm">{t("wholesale.hisWithYou")}</span>}</>}</span>
                        </button>
                    </li>
                ))}
            </ul>
            {home && !shops.length && (
                <div className="grid justify-items-center gap-3 py-8 text-center">
                    <p className="font-medium text-muted-foreground">{home.shops.length ? t("wholesale.shops.notFound") : t("wholesale.pick.none")}</p>
                    {!except && <button type="button" onClick={() => open({ kind: "shop" })} className={FILL_BUTTON}>{t("wholesale.shop.new")}</button>}
                </div>
            )}
        </>
    );
}

/** The first question of a window opened with no shop: which one? */
export function PickShop({ title, icon, question, onPick, onClose }: { title: string; icon: LucideIcon; question: string; onPick: (shop: HomeShop) => void; onClose: () => void }) {
    return (
        <Frame title={title} icon={icon} size="s" onClose={onClose}>
            <p className={cn("mb-3 text-xl font-bold text-foreground", DISPLAY)}>{question}</p>
            <ShopRows onPick={onPick} />
        </Frame>
    );
}

/** Whose window it is; pressing it goes back to the choice, when there is one. */
export function WindowShop({ name, onChange }: { name: string; onChange?: () => void }) {
    const { t } = useLanguage();
    if (!onChange) return <span className="flex min-w-0 items-center gap-2 rounded-full bg-[#f1ebdf] dark:bg-white/[0.08] px-4 py-1.5 text-foreground"><Store className="size-4 shrink-0" aria-hidden="true" /><ShopName name={name} /></span>;
    return (
        <button type="button" aria-label={t("wholesale.pick.change", { name })} onClick={onChange} className="flex min-h-11 min-w-0 items-center gap-2.5 rounded-full bg-foreground px-5 text-(--background) hover:bg-foreground/85">
            <ShopName name={name} /><ChevronDown className="size-4 shrink-0" aria-hidden="true" />
        </button>
    );
}

/** Grey while the shop's account is read. */
export function WindowWaiting() {
    return <div aria-busy="true" className="grid gap-4">{[90, 240].map((height) => <div key={height} style={{ height }} className="animate-pulse rounded-[20px] bg-[#f1ebdf] dark:bg-white/[0.08]" />)}</div>;
}
