"use client";

import { ArrowLeftRight } from "lucide-react";
import type { ShopperRequest } from "@scheniders/shared/order-page-schemas";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { pieceName, shopperRequestText } from "@/lib/orders/shopper-request-text";
import { cn, formatIQDChange } from "@/lib/utils";

/** What the shopper asked for, to read at a glance: a swap as its two pieces, the rest as one sentence. */
export function ShopperRequestWords({ request }: { request: ShopperRequest }) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    if (request.kind !== "exchange") {
        return <p dir={dir} className="text-left text-[13px] leading-relaxed">{shopperRequestText(request, t, language)}</p>;
    }
    const { back, want, reason, note } = request.details;
    const change = want.price - back.price;
    return (
        // Read from the right in Arabic, kept on the left like the rest of the card.
        <div dir={dir} className={cn("flex flex-wrap items-center gap-1.5 text-left text-[13px]", dir === "rtl" && "justify-end")}>
            <Piece label={t("orders.shopperRequest.gives")} name={pieceName(back)} />
            <ArrowLeftRight className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden="true" />
            <Piece label={t("orders.shopperRequest.takes")} name={pieceName(want)} />
            {change !== 0 && <bdi className="font-bold tabular-nums">{formatIQDChange(change)}</bdi>}
            <span className="px-0.5">{t(`orders.shopperRequest.reason.${reason}`)}{note ? <>. <bdi>{note}</bdi></> : null}</span>
        </div>
    );
}

function Piece({ label, name }: { label: string; name: string }) {
    return (
        <span className="inline-flex min-h-7 max-w-full items-center gap-1.5 rounded-lg bg-[var(--card-bg)] px-2 text-foreground ring-1 ring-black/[0.06] dark:ring-white/10">
            <span className="shrink-0 text-xs text-muted">{label}</span>
            <bdi className="min-w-0 font-semibold">{name}</bdi>
        </span>
    );
}
