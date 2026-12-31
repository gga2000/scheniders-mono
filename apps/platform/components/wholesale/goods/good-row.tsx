"use client";

import { DOZEN, levelPrice, priceFor } from "@scheniders/shared/wholesale";
import { QuietLink } from "@/components/layout/quiet-link";
import { useLanguage } from "@/hooks/use-language";
import type { PriceToSave } from "@/lib/wholesale/calls";
import { goodName } from "@/lib/wholesale/goods";
import type { PricedRow } from "@/lib/wholesale/price-sheet";
import type { GoodsSettings } from "@/lib/wholesale/schemas";
import { piecesText } from "@/lib/wholesale/words";
import { cn, formatCount } from "@/lib/utils";
import { Amount } from "../amount";
import { GoodPhoto } from "../good-photo";
import { DISPLAY, GREEN_WORDS, NOTE, RED_WORDS } from "../look";
import { Stepper } from "../stepper";
import { useWholesaleWindow } from "../window-context";
import { PriceBar } from "./price-bar";

/** One good: its price on the bar between his cost and the online price, and what that leaves each side. */
export function GoodRow({ row, rules, onChange }: { row: PricedRow; rules: GoodsSettings; onChange: (change: Partial<Pick<PriceToSave, "price" | "keep_online">>) => void }) {
    const { t } = useLanguage();
    const { mayWrite } = useWholesaleWindow();
    const name = goodName(row);
    const earn = row.cost === null ? null : row.base - row.cost;
    const bulk = rules.bulk_dozens * DOZEN;
    const others: [string, number][] = [
        ...(rules.big_off ? [[t("wholesale.level.big"), levelPrice(row, rules, "big")] as [string, number]] : []),
        ...(rules.bulk_off ? [[t("wholesale.goods.fromDozens", { count: rules.bulk_dozens }), priceFor(row, rules, "small", null, bulk)] as [string, number]] : []),
        ...(rules.big_off && rules.bulk_off ? [[t("wholesale.goods.bigFromDozens", { count: rules.bulk_dozens }), priceFor(row, rules, "big", null, bulk)] as [string, number]] : []),
    ];
    return (
        <li className="grid items-center gap-x-7 gap-y-4 py-4 [contain-intrinsic-size:auto_150px] [content-visibility:auto] lg:grid-cols-[minmax(0,5fr)_minmax(0,9fr)_minmax(120px,2.4fr)_122px] max-lg:grid-cols-2">
            <div className="flex min-w-0 items-center gap-4 max-lg:col-span-2">
                <GoodPhoto src={row.image} size={64} />
                <div className="min-w-0">
                    <p title={name} className="truncate text-[17px] font-bold text-foreground"><bdi>{name}</bdi></p>
                    <p className="text-sm font-medium text-muted-foreground">{row.free > 0 ? piecesText(t, row.free) : t("wholesale.goods.empty")}</p>
                    {row.at_shops > 0 && <p className={cn(NOTE, "mt-1 w-fit rounded-full px-2.5 py-0.5 text-[13px] font-bold [unicode-bidi:plaintext]")}>{t("wholesale.goods.atShops", { count: row.at_shops })}</p>}
                </div>
            </div>
            <div className="min-w-0 max-lg:col-span-2">
                <PriceBar row={row} label={t("wholesale.goods.priceOf", { name })} disabled={!mayWrite} onPrice={(price) => onChange({ price })} />
                <div dir="ltr" className="mt-1.5 flex justify-between gap-3 text-sm font-semibold text-muted-foreground">
                    {row.cost === null
                        ? <QuietLink href={`/products/${row.product_id}/edit`} className={cn("underline underline-offset-4", RED_WORDS)}>{t("wholesale.goods.noCost")}</QuietLink>
                        : <span>{t("wholesale.goods.costIs", { amount: formatCount(row.cost) })}</span>}
                    {row.online > 0
                        ? <span>{t("wholesale.goods.onlineIs", { amount: formatCount(row.online) })}</span>
                        : <QuietLink href={`/products/${row.product_id}/edit`} className={cn("text-right underline underline-offset-4", RED_WORDS)}>{t(row.price === null ? "wholesale.goods.noOwnPrice" : "wholesale.bill.noPrice")}</QuietLink>}
                </div>
                {(others.length > 0 || row.price !== null) && (
                    <p className="mt-1.5 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm font-medium text-muted-foreground">
                        {others.map(([who, price]) => <span key={who} className="[unicode-bidi:plaintext]">{who} <Amount value={price} className="font-bold text-foreground" /></span>)}
                        {row.price !== null && mayWrite && <button type="button" onClick={() => onChange({ price: null })} className="font-bold text-foreground underline decoration-foreground/30 underline-offset-4 hover:decoration-foreground">{t("wholesale.goods.follow", { percent: rules.price_percent })}</button>}
                    </p>
                )}
            </div>
            <div className="lg:text-right">
                <p className={cn("text-[19px] font-bold", DISPLAY, !earn ? "text-base text-muted-foreground" : earn < 0 ? RED_WORDS : GREEN_WORDS)}>{earn === null ? t("wholesale.goods.earnUnknown") : earn < 0 ? t("wholesale.goods.lose", { amount: formatCount(-earn) }) : !earn ? t("wholesale.goods.earnNone") : t("wholesale.goods.earn", { amount: formatCount(earn) })}</p>
                <p className="text-sm font-medium text-muted-foreground">{t("wholesale.goods.dozen", { amount: formatCount(row.base * DOZEN) })}</p>
            </div>
            <div className="w-[122px] justify-self-end">
                <Stepper
                    value={row.keep_online} lessLabel={t("wholesale.goods.keepLess", { name })} moreLabel={t("wholesale.goods.keepMore", { name })}
                    onLess={mayWrite && row.keep_online > 0 ? () => onChange({ keep_online: row.keep_online - 1 }) : null}
                    onMore={mayWrite && row.keep_online < row.free ? () => onChange({ keep_online: row.keep_online + 1 }) : null}
                />
                <p className="mt-1 text-center text-[13px] font-medium text-muted-foreground">{t("wholesale.goods.keep")}</p>
            </div>
        </li>
    );
}
