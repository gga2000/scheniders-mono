"use client";

import { useCallback, type ReactNode } from "react";
import { Gift, Link2, Percent, Tag, Ticket, Tickets, Truck } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { useProductsCrud } from "@/hooks/use-products-crud";
import { draftFromRow, isDeliveryReward, type ProductGroupRow } from "@/lib/offers/builder-model";
import { offerLine, rewardWords } from "@/lib/offers/builder-words";
import type { Partner } from "@/lib/offers/offer-codes";
import type { ResultRow } from "@/lib/offers/offer-results";
import { addOnPrice, storePrice } from "@/lib/offers/offers-view";
import { cn, formatIQD } from "@/lib/utils";
import { ProductThumb } from "../offers-ui";

export interface ResultFace {
    title: string;
    /** Said under the title: where it lives (the order form, after the order),
     *  or what a code gives and whose it is. */
    facts: string[];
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

/** The offer's words are written for the middle of a sentence ("free delivery"); here they open a line. */
const opening = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

/** How a result row is named and pictured: the offer's own words, an add-on's
 *  product photo, a code as it is typed, an ad link or a batch of codes by the
 *  name the merchant gave it. `partners` is empty for a member who may not see
 *  them. */
export function useResultFace(groups: readonly ProductGroupRow[], partners: readonly Partner[]): (row: ResultRow) => ResultFace {
    const { t, language } = useLanguage();
    const { products } = useProductsCrud();
    return useCallback(
        (row: ResultRow): ResultFace => {
            const { subject } = row;
            const facts = [t(`offers.res.kind.${row.kind}`)];
            const gone: ResultFace = { title: row.name ?? t("offers.res.goneName"), facts, picture: (size) => <IconTile icon={<Gift />} size={size} lit={false} /> };
            if (subject.kind === "code") {
                const { code, offer, batch } = subject;
                const lit = row.live !== false;
                if (!code) return { title: row.name ?? row.ids[0], facts, picture: (size) => <IconTile icon={<Ticket />} size={size} lit={lit} /> };
                const many = batch === null ? null : t("offers.cd.batch", { count: batch });
                const Icon = many ? Tickets : code.kind === "link" ? Link2 : Ticket;
                const owner = partners.find((p) => p.id === code.partner_id)?.name;
                return {
                    // As the codes page names it: a code as it is typed, a link or a batch by its label.
                    title: many ? (code.label ?? many) : code.kind === "link" ? (code.label ?? code.code) : code.code,
                    facts: [
                        ...(many && code.label ? [many] : !many && code.kind === "link" ? [t("offers.res.kind.link")] : []),
                        offer ? opening(rewardWords(draftFromRow(offer), t)) : t("offers.cd.nothing"),
                        ...(owner ? [owner] : []),
                    ],
                    picture: (size) => <IconTile icon={<Icon />} size={size} lit={lit} />,
                };
            }
            if (subject.kind === "offer") {
                if (!subject.row) return gone;
                const draft = draftFromRow(subject.row);
                const icon = isDeliveryReward(draft.rewardKind) ? <Truck /> : draft.rewardKind === "fixed_price" ? <Tag /> : <Percent />;
                return {
                    title: opening(offerLine(draft, t, new Map(products.map((p) => [p.id, p.name])), groups, language === "ar")),
                    facts: [t(`ob.p.kind.${draft.rewardKind}`)],
                    picture: (size) => <IconTile icon={icon} size={size} lit={row.live === true} />,
                };
            }
            const productId = subject.kind === "deal" ? subject.row?.offer_product_id : subject.group?.bump_product_id;
            const product = products.find((p) => p.id === productId);
            if (!product) return gone;
            const price = subject.kind === "deal" ? subject.row?.offer_price : subject.group ? (subject.group.fixed_price ?? addOnPrice(subject.group, storePrice(product))) : undefined;
            return {
                title: price === undefined ? product.name : t("offers.card.addFor", { name: product.name, price: formatIQD(price) }),
                facts,
                picture: (size) => <ProductThumb src={product.image_url} size={size} />,
            };
        },
        [t, language, products, groups, partners],
    );
}
