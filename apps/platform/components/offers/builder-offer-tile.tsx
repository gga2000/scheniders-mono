"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { Hash, MapPin, Package, Percent, ShoppingBag, Store, Tag, Ticket, Truck, Wallet } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { draftFromRow, draftProducts, isDeliveryReward, offerState, type BuilderOfferRow, type ProductGroupRow } from "@/lib/offers/builder-model";
import { cn, formatIQD } from "@/lib/utils";
import { ProductThumb } from "./offers-ui";

/** Photos a tile shows of the products the offer covers. */
const PHOTOS = 4;

interface Props {
    row: BuilderOfferRow;
    products: ReadonlyArray<{ id: string; image_url?: string | null }>;
    groups: readonly ProductGroupRow[];
    /** Orders the offer was on in the last 30 days; null while unknown. */
    orders: number | null;
    now: number;
}

/**
 * One offer made in the offer builder, on the Offers page under the step
 * where the shopper meets it: a small coupon. The stub carries the reward
 * as a big figure (yellow while it runs), the rest shows what it covers as
 * photos, its condition and its orders. A tap opens it in the builder,
 * where it is changed and switched.
 */
export function BuilderOfferTile({ row, products, groups, orders, now }: Props) {
    const { t } = useLanguage();
    const d = draftFromRow(row);
    const state = offerState(row, now);
    const live = state === "live";
    const covered = draftProducts(d, products, groups);
    const group = d.scopeKind === "group" ? groups.find((g) => g.id === d.groupId) : undefined;
    const value = d.rewardValue ?? 0;

    const figure =
        d.rewardKind === "free_delivery"
            ? { big: t("offers.bo.free"), unit: null }
            : d.rewardKind === "percent"
              ? { big: `${value}%`, unit: null }
              : { big: `${d.rewardKind === "amount" || d.rewardKind === "order_amount" ? "−" : ""}${value.toLocaleString("en-US")}`, unit: t("offers.bo.iqd") };
    const icon = isDeliveryReward(d.rewardKind) ? <Truck aria-hidden="true" /> : d.rewardKind === "fixed_price" ? <Tag aria-hidden="true" /> : <Percent aria-hidden="true" />;

    const conditions: Array<{ key: string; icon: ReactNode; text: string }> = [];
    if (d.minSubtotalIqd) conditions.push({ key: "amount", icon: <Wallet aria-hidden="true" />, text: t("offers.bo.from", { amount: formatIQD(d.minSubtotalIqd) }) });
    if (d.minPieces && d.minPieces > 1) conditions.push({ key: "pieces", icon: <Package aria-hidden="true" />, text: t("offers.bo.pieces", { n: d.minPieces }) });
    if (d.governorates.length > 0) conditions.push({ key: "govs", icon: <MapPin aria-hidden="true" />, text: t("offers.bo.govs", { n: d.governorates.length }) });

    if (d.access === "key") conditions.push({ key: "access", icon: <Ticket aria-hidden="true" />, text: t("offers.bo.byCode") });
    if (d.maxOrders) conditions.push({ key: "max", icon: <Hash aria-hidden="true" />, text: t("offers.bo.first", { n: d.maxOrders.toLocaleString("en-US") }) });

    return (
        <Link
            href={`/offers/builder?offer=${row.id}`}
            className={cn(
                "group relative flex min-h-[132px] overflow-hidden rounded-[22px] border border-[var(--card-border)] bg-[var(--card-bg)] shadow-[0_18px_40px_-34px_rgba(30,30,30,0.55)] transition-[border-color,transform] hover:-translate-y-px hover:border-[var(--ink)]/50",
                !live && "bg-[var(--background)] shadow-none",
            )}
            data-testid={`offer-builder-${row.id}`}
        >
            <div
                className={cn(
                    "flex w-[96px] shrink-0 flex-col items-center justify-center gap-1.5 px-2 py-3 text-center",
                    live ? "bg-[#EFFF00] max-md:bg-[#ffd29a] text-[#121212]" : "bg-[var(--background-soft)] text-foreground",
                )}
            >
                <span className={cn("grid h-8 w-8 place-items-center rounded-full bg-[#121212]/[0.07] [&_svg]:h-4 [&_svg]:w-4", !live && "dark:bg-white/10")}>{icon}</span>
                <span className={cn("max-w-full font-black leading-none tracking-[-0.03em] tabular-nums", figure.big.length > 6 ? "text-[17px]" : "text-[24px]")} dir="auto">
                    {figure.big}
                </span>
                {figure.unit && <span className="text-[11px] font-bold opacity-70">{figure.unit}</span>}
            </div>
            {/* The coupon's tear: a dashed edge with a bite at each end. */}
            <span aria-hidden="true" className="absolute bottom-3 left-[95px] top-3 border-l-2 border-dashed border-[var(--card-border)]" />
            <span aria-hidden="true" className="absolute -top-2 left-[88px] h-4 w-4 rounded-full border border-[var(--card-border)] bg-[var(--background,white)]" />
            <span aria-hidden="true" className="absolute -bottom-2 left-[88px] h-4 w-4 rounded-full border border-[var(--card-border)] bg-[var(--background,white)]" />

            <div className="flex min-w-0 flex-1 flex-col gap-2.5 py-3 pl-4 pr-3">
                <div className="flex items-start gap-2">
                    <p className="min-w-0 flex-1 truncate text-left text-sm font-bold text-foreground" dir="auto">
                        {t(`ob.p.kind.${d.rewardKind}`)}
                    </p>
                    <span
                        className={cn(
                            "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold",
                            live ? "bg-[var(--ink)] text-white dark:bg-[#EFFF00] max-md:dark:bg-[#ffd29a] dark:text-[#121212]" : "bg-[var(--card-border)]/60 text-muted",
                        )}
                    >
                        {t(`ob.state.${state}`)}
                    </span>
                </div>

                <div className="flex min-w-0 items-center gap-2">
                    {d.scopeKind === "store" ? (
                        <Chip icon={<Store aria-hidden="true" />} text={t("offers.bo.store")} />
                    ) : (
                        <>
                            <span className="flex shrink-0 items-center ps-2" aria-hidden="true">
                                {covered.slice(0, PHOTOS).map((p) => (
                                    <span key={p.id} className="-ms-2 rounded-[10px] ring-2 ring-[var(--card-bg)]">
                                        <ProductThumb src={p.image_url} size={30} className="rounded-[10px]" />
                                    </span>
                                ))}
                            </span>
                            <span className="min-w-0 truncate text-left text-xs font-semibold text-muted" dir="auto">
                                {group ? group.name : t("offers.bo.products", { n: covered.length })}
                            </span>
                        </>
                    )}
                </div>

                <div className="mt-auto flex flex-wrap items-center gap-1.5">
                    {conditions.length === 0 ? <Chip icon={<Wallet aria-hidden="true" />} text={t("offers.bo.every")} /> : conditions.map((c) => <Chip key={c.key} icon={c.icon} text={c.text} />)}
                    {orders !== null && <Chip icon={<ShoppingBag aria-hidden="true" />} text={t("offers.bo.orders", { n: orders })} strong={orders > 0} testId={`offer-builder-${row.id}-orders`} />}
                </div>
            </div>
        </Link>
    );
}

function Chip({ icon, text, strong = false, testId }: { icon: ReactNode; text: string; strong?: boolean; testId?: string }) {
    return (
        <span
            className={cn(
                "inline-flex min-w-0 max-w-full items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold [&_svg]:h-3 [&_svg]:w-3 [&_svg]:shrink-0",
                strong ? "bg-[#EFFF00] max-md:bg-[#ffd29a] text-[#121212]" : "bg-[var(--background-soft)] text-foreground",
            )}
            data-testid={testId}
        >
            {icon}
            <span className="truncate" dir="auto">
                {text}
            </span>
        </span>
    );
}
