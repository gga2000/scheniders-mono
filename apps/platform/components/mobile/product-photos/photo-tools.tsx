"use client";

import { Plus, X } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import { useAuth } from "@/components/auth/auth-provider";
import { useLanguage } from "@/hooks/use-language";
import { SEASON_LOOK, shownDay, type SeasonNow } from "@/lib/product-photos/seasons";
import type { ShelfProduct } from "@/lib/product-photos/shelf";
import { FIRST_SHOP_LOOK, shopStyle, type ShopLook } from "@/lib/product-photos/shop-look";
import { lookPicture } from "./look-picture";
import { PlacePicture } from "./place-picture";
import { ToolTile } from "./tool-tile";

const KEY = "fermi-photo-season-closed";
/** Photos in the picture of the whole shop. */
const NINE = 9;

function closedBefore(): string | null {
    try {
        return window.localStorage.getItem(KEY);
    } catch {
        // Storage switched off: the season shows.
        return null;
    }
}

interface PhotoToolsProps {
    products: readonly ShelfProduct[];
    look: ShopLook | null;
    /** The season to offer photos for. Null between seasons, and until it is known how many are up. */
    season: SeasonNow | null;
    /** Photos of the season on the shop's products now. */
    inSeason: number;
    onSeason: () => void;
    onMany: () => void;
    onLook: () => void;
    /** Pictures of the shop's offers. Null where this person or shop has none to make. */
    onOffer: (() => void) | null;
}

/** What can be done for many photos at once, each shown by its picture: the season's photos, the whole shop, the shop's look. */
export function PhotoTools({ products, look, season, inSeason, onSeason, onMany, onLook, onOffer }: PhotoToolsProps) {
    const { t } = useLanguage();
    const { tenantId } = useAuth();
    /** Closed, a season stays away until the next one. */
    const [closed, setClosed] = useState(closedBefore);
    const shown = look ?? FIRST_SHOP_LOOK;
    const pictures = products.flatMap(({ id, imageUrl }) => (imageUrl ? [{ id, imageUrl }] : []));

    const close = (ends: string) => {
        setClosed(ends);
        try {
            window.localStorage.setItem(KEY, ends);
        } catch {
            // Storage switched off: closed for this visit only.
        }
    };
    return (
        <div className="-mx-4 flex gap-3 overflow-x-auto px-4 scrollbar-hide md:mx-0 md:gap-4 md:px-0">
            {season && (closed !== season.ends || inSeason > 0) && (
                <ToolTile
                    testId="season-card"
                    title={t(`photos.season.title.${season.season}`)}
                    under={inSeason > 0 ? t("photos.season.on", { count: inSeason }) : season.inDays > 0 ? t("photos.season.in", { count: season.inDays }) : t("photos.season.until", { date: shownDay(season.ends) })}
                    onOpen={onSeason}
                    corner={
                        inSeason === 0 && (
                            <button type="button" onClick={() => close(season.ends)} aria-label={t("photos.pro.close")} className="absolute end-0 top-0 grid h-11 w-11 place-items-center md:end-1 md:top-1">
                                <span className="grid h-7 w-7 place-items-center rounded-full bg-[#1d1715]/65 text-white md:bg-foreground/8 md:text-foreground">
                                    <X className="h-4 w-4" aria-hidden />
                                </span>
                            </button>
                        )
                    }
                >
                    <Image src={lookPicture(SEASON_LOOK[season.season])} alt="" width={304} height={304} unoptimized className="h-full w-full object-cover" />
                </ToolTile>
            )}
            <ToolTile testId="many-card" title={t("photos.next.several")} under={t("photos.many.products", { count: pictures.length })} onOpen={onMany}>
                {pictures.length >= NINE ? (
                    <span className="grid h-full grid-cols-3 grid-rows-3 gap-[3px]">
                        {pictures.slice(0, NINE).map(({ id, imageUrl }) => (
                            <ThumbImg key={id} src={imageUrl} size={56} alt="" className="h-full w-full object-cover" />
                        ))}
                    </span>
                ) : (
                    <ThumbImg src={pictures[0]?.imageUrl ?? ""} size={152} alt="" className="h-full w-full object-cover" />
                )}
            </ToolTile>
            {onOffer && pictures.length > 1 && (
                <ToolTile testId="offer-card" title={t("photos.offer.title")} under={t("photos.offer.short")} onOpen={onOffer}>
                    <span className="relative grid h-full grid-cols-2 gap-[3px]">
                        {pictures.slice(0, 2).map(({ id, imageUrl }) => (
                            <ThumbImg key={id} src={imageUrl} size={152} alt="" className="h-full w-full object-cover" />
                        ))}
                        <span aria-hidden className="absolute left-1/2 top-1/2 grid h-9 w-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-[#1d1715] text-white">
                            <Plus className="h-5 w-5" strokeWidth={3} />
                        </span>
                    </span>
                </ToolTile>
            )}
            <ToolTile testId="shop-look-card" title={t("photos.shopLook.title")} under={t(look ? "photos.shopLook.change" : "photos.shopLook.short")} onOpen={onLook}>
                <PlacePicture place={shown.place} words={shown.words} style={shopStyle(tenantId ?? "", shown.turn)} small className="h-full rounded-none" />
            </ToolTile>
        </div>
    );
}
