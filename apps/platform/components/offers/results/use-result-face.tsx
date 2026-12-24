"use client";

import { useCallback, type ReactNode } from "react";
import { Gift, Percent, Tag, Ticket, Truck } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { useProductsCrud } from "@/hooks/use-products-crud";
import { draftFromRow, isDeliveryReward, type ProductGroupRow } from "@/lib/offers/builder-model";
import { offerLine } from "@/lib/offers/builder-words";
import type { ResultRow } from "@/lib/offers/offer-results";
import { addOnPrice, storePrice } from "@/lib/offers/offers-view";
import { cn, formatIQD } from "@/lib/utils";
import { ProductThumb } from "../offers-ui";

export interface ResultFace {
    title: string;
    /** Where it lives: the order form, after the order, a code… */
    place: string;
    picture: (size: number) => ReactNode;
}

function IconTile({ icon, size, lit }: { icon: ReactNode; size: number; lit: boolean }) {
    return (
        <span
            aria-hidden="true"
            className={cn("grid shrink-0 place-items-center rounded-xl [&_svg]:h-[45%] [&_svg]:w-[45%]", lit ? "bg-[#EFFF00] text-[#121212]" : "bg-[var(--background-soft)] text-foreground")}
            style={{ width: size, height: size }}
        >
            {icon}
        </span>
    );
}

/** How a result row is named and pictured: the offer's own words, an add-on's
 *  product photo, a code as it is typed. */
export function useResultFace(groups: readonly ProductGroupRow[]): (row: ResultRow) => ResultFace {
    const { t, language } = useLanguage();
    const { products } = useProductsCrud();
    return useCallback(
        (row: ResultRow): ResultFace => {
            const { subject } = row;
            const place = t(`offers.res.kind.${row.kind}`);
            const gone: ResultFace = { title: row.name ?? t("offers.res.goneName"), place, picture: (size) => <IconTile icon={<Gift />} size={size} lit={false} /> };
            if (subject.kind === "code") return { title: row.name ?? row.ids[0], place, picture: (size) => <IconTile icon={<Ticket />} size={size} lit /> };
            if (subject.kind === "offer") {
                if (!subject.row) return gone;
                const draft = draftFromRow(subject.row);
                const icon = isDeliveryReward(draft.rewardKind) ? <Truck /> : draft.rewardKind === "fixed_price" ? <Tag /> : <Percent />;
                return {
                    title: offerLine(draft, t, new Map(products.map((p) => [p.id, p.name])), groups, language === "ar"),
                    place: t(`ob.p.kind.${draft.rewardKind}`),
                    picture: (size) => <IconTile icon={icon} size={size} lit={row.live === true} />,
                };
            }
            const productId = subject.kind === "deal" ? subject.row?.offer_product_id : subject.group?.bump_product_id;
            const product = products.find((p) => p.id === productId);
            if (!product) return gone;
            const price = subject.kind === "deal" ? subject.row?.offer_price : subject.group ? (subject.group.fixed_price ?? addOnPrice(subject.group, storePrice(product))) : undefined;
            return {
                title: price === undefined ? product.name : t("offers.card.addFor", { name: product.name, price: formatIQD(price) }),
                place,
                picture: (size) => <ProductThumb src={product.image_url} size={size} />,
            };
        },
        [t, language, products, groups],
    );
}
