"use client";

import { useMemo, useState } from "react";
import { Check, Undo2 } from "lucide-react";
import { worthOfReturn } from "@scheniders/shared/wholesale";
import { RollingNumber } from "@scheniders/ui/rolling-number";
import { useLanguage } from "@/hooks/use-language";
import { useWholesaleAccount } from "@/hooks/use-wholesale";
import { useWholesaleMoves } from "@/hooks/use-wholesale-moves";
import { balanceOf } from "@/lib/wholesale/account-view";
import { goodKey } from "@/lib/wholesale/goods";
import type { Account } from "@/lib/wholesale/schemas";
import { piecesText } from "@/lib/wholesale/words";
import { cn, formatCount } from "@/lib/utils";
import { Amount } from "../amount";
import { GoodPhoto } from "../good-photo";
import { CARD, DISPLAY, LINK_BUTTON, SAVE_BUTTON } from "../look";
import { LoadState } from "../load-state";
import { PiecesStepper } from "../pieces-stepper";
import { FootTotal, Frame } from "./frame";
import { WindowShop, WindowWaiting } from "./pick-shop";

/** Goods that came back: which, and how many of each. */
export function BackWindow({ shopId, onClose }: { shopId: string; onClose: () => void }) {
    const { t } = useLanguage();
    const read = useWholesaleAccount(shopId);
    if (read.data) return <Back account={read.data} onClose={onClose} />;
    return <Frame title={t("wholesale.back.new")} icon={Undo2} onClose={onClose}><LoadState read={read} waiting={<WindowWaiting />}>{() => null}</LoadState></Frame>;
}

interface Held {
    key: string;
    product_id: string;
    variant_id: string | null;
    name: string;
    image: string | null;
    pieces: number;
    prices: number[];
}

/** What the shop holds of each good, over all its lists. */
function heldGoods(lots: Account["lots"]): Held[] {
    const goods = new Map<string, Held>();
    for (const lot of lots) {
        const key = goodKey(lot);
        const known = goods.get(key);
        if (!known) goods.set(key, { key, product_id: lot.product_id, variant_id: lot.variant_id, name: lot.name, image: lot.image, pieces: lot.pieces, prices: [lot.price] });
        else goods.set(key, { ...known, image: known.image ?? lot.image, pieces: known.pieces + lot.pieces, prices: known.prices.includes(lot.price) ? known.prices : [...known.prices, lot.price] });
    }
    return [...goods.values()];
}

function Back({ account, onClose }: { account: Account; onClose: () => void }) {
    const { t } = useLanguage();
    const { cross, press, said, busy } = useWholesaleMoves();
    const { shop } = account;
    const [id] = useState(() => crypto.randomUUID());
    const [picked, setPicked] = useState<Record<string, number>>({});
    const goods = useMemo(() => heldGoods(account.lots), [account.lots]);
    const picks = goods.flatMap(({ key, product_id, variant_id, pieces }) => (picked[key] ? [{ product_id, variant_id, qty: Math.min(picked[key], pieces) }] : []));
    const worth = worthOfReturn(account.lots, account.discounts, picks);
    const after = balanceOf(account) - worth.amount;

    const save = async () => {
        if (!worth.pieces || !(await press((calls) => calls.saveReturn(id, shop.id, picks)))) return;
        onClose();
        said(t("wholesale.back.done", { pieces: piecesText(t, worth.pieces), amount: formatCount(worth.amount) }), () => void cross({ id, kind: "back", list_no: null, amount: worth.amount }, true));
    };
    return (
        <Frame
            title={t("wholesale.back.new")} icon={Undo2} onClose={onClose} head={<WindowShop name={shop.name} />}
            footer={goods.length > 0 && (
                <>
                    {worth.pieces > 0 ? (
                        <FootTotal words={[t("wholesale.back.comes", { pieces: piecesText(t, worth.pieces) }), worth.off > 0 && t("wholesale.back.lessOff", { amount: formatCount(worth.off) }), after < 0 ? t("wholesale.back.his", { amount: formatCount(-after) }) : t("wholesale.back.after", { amount: formatCount(after) })].filter(Boolean).join(t("wholesale.comma"))}>
                            <RollingNumber value={worth.amount} format={formatCount} />
                        </FootTotal>
                    ) : <FootTotal words={t("wholesale.back.nothing")} />}
                    <button type="button" disabled={!worth.pieces || busy} onClick={() => void save()} className={cn(SAVE_BUTTON, "max-md:w-full")}><Check className="size-5" aria-hidden="true" />{t("wholesale.back.save")}</button>
                </>
            )}
        >
            {goods.length === 0 ? <p className="py-10 text-center font-medium text-muted-foreground">{t("wholesale.back.none")}</p> : (
                <>
                    <h3 className={cn("text-xl font-bold text-foreground", DISPLAY)}>{t("wholesale.back.what")}</h3>
                    <p className="mt-1 text-[15px] font-medium text-muted-foreground">{t("wholesale.back.how")}</p>
                    <ul className={cn(CARD, "mt-4 divide-y divide-(--card-border) px-4")}>
                        {goods.map((good) => {
                            const qty = Math.min(picked[good.key] ?? 0, good.pieces);
                            const value = qty ? worthOfReturn(account.lots, [], [{ product_id: good.product_id, variant_id: good.variant_id, qty }]).value : 0;
                            const set = (pieces: number) => setPicked((now) => ({ ...now, [good.key]: Math.max(0, Math.min(good.pieces, pieces)) }));
                            return (
                                <li key={good.key} className="flex flex-wrap items-center gap-x-3 gap-y-2.5 py-3.5 md:gap-x-4">
                                    <GoodPhoto src={good.image} size={54} />
                                    <div className="min-w-0 flex-1 basis-40">
                                        <p className="truncate font-bold text-foreground"><bdi>{good.name}</bdi></p>
                                        <p className="text-sm font-medium text-muted-foreground">{t("wholesale.back.has", { pieces: piecesText(t, good.pieces), price: good.prices.slice(0, 2).map(formatCount).join(t("wholesale.and")) })}</p>
                                    </div>
                                    <PiecesStepper name={good.name} value={qty} most={good.pieces} onChange={set} />
                                    <span className="w-24 text-right max-md:w-auto max-md:flex-1">{value ? <Amount value={value} className={cn("text-lg font-bold text-foreground", DISPLAY)} /> : <button type="button" onClick={() => set(good.pieces)} className={cn(LINK_BUTTON, "text-muted-foreground")}>{t("wholesale.back.all")}</button>}</span>
                                </li>
                            );
                        })}
                    </ul>
                </>
            )}
        </Frame>
    );
}
