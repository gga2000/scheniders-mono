"use client";

import { Eye, EyeOff, FlaskConical, ImageIcon, Tag, TicketPercent, Type, type LucideIcon } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import type { MarkKind, ReportMark } from "@/lib/products/product-report";
import { formatCount } from "@/lib/utils";

const ICONS: Record<MarkKind, LucideIcon> = {
    price: Tag,
    store_price: Tag,
    photo: ImageIcon,
    name: Type,
    visible: Eye,
    offer_on: TicketPercent,
    offer_off: TicketPercent,
    test_on: FlaskConical,
    test_off: FlaskConical,
};

/** A change on the curve as a picture and a few words. */
export function useMarkFace(): (mark: ReportMark) => { Icon: LucideIcon; text: string } {
    const { t } = useLanguage();
    const money = (value: string | null) => formatCount(Number(value) || 0);
    return (mark) => {
        switch (mark.kind) {
            case "price":
                return { Icon: ICONS.price, text: t("productReport.mark.price", { before: money(mark.before), after: money(mark.after) }) };
            case "store_price":
                return {
                    Icon: ICONS.store_price,
                    text: mark.after === null ? t("productReport.mark.storePriceOff") : t("productReport.mark.storePrice", { after: money(mark.after) }),
                };
            case "visible":
                return mark.after === "true" ? { Icon: Eye, text: t("productReport.mark.shown") } : { Icon: EyeOff, text: t("productReport.mark.hidden") };
            case "offer_on":
            case "offer_off": {
                const word = mark.kind === "offer_on" ? "offerOn" : "offerOff";
                const name = mark.after?.trim();
                return { Icon: ICONS[mark.kind], text: name ? t(`productReport.mark.${word}Named`, { name }) : t(`productReport.mark.${word}`) };
            }
            default:
                return { Icon: ICONS[mark.kind], text: t(`productReport.mark.${mark.kind}`) };
        }
    };
}
