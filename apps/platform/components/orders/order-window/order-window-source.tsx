"use client";

import { Fragment, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, FileSpreadsheet, Globe, Megaphone, MessageCircle, PenLine, Send, Store } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useTenantMembers } from "@/hooks/chat/use-tenant-members";
import { channelLabel, placementLabel, type AdAttribution } from "@/lib/ad-attribution";
import { orderSourceName } from "@/lib/orders/source-name";
import { cn } from "@/lib/utils";
import type { Order, OrderSource } from "@/types/order";
import { ChannelGlyph } from "../ad-channel-badge";

const TILE = "flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px]";
const NEUTRAL = "bg-[var(--background)] text-foreground";
const INSTAGRAM = "bg-gradient-to-tr from-[#F9CE34] via-[#EE2A7B] to-[#6228D7] text-white";
const TIKTOK = "bg-black text-white dark:bg-white dark:text-black";

/** Each ad network in its own colours, so the channel reads before the words do. */
const AD_TILE: Record<string, string> = {
    instagram: INSTAGRAM,
    facebook: "bg-[#1877F2] text-white",
    tiktok: TIKTOK,
};

/** The tile of a source that is not an ad click: its colours and its mark. */
export function sourceMark(source: OrderSource, size = "h-[18px] w-[18px]"): { tone: string; icon: ReactNode } {
    switch (source) {
        case "whatsapp": return { tone: "bg-[#25D366] text-white", icon: <MessageCircle className={size} /> };
        case "meta": return { tone: INSTAGRAM, icon: <ChannelGlyph channel="instagram" className={size} /> };
        case "tiktok": return { tone: TIKTOK, icon: <ChannelGlyph channel="tiktok" className={size} /> };
        case "telegram": return { tone: "bg-[#229ED9] text-white", icon: <Send className={size} /> };
        case "storefront":
        case "shop": return { tone: NEUTRAL, icon: <Store className={size} /> };
        case "manual": return { tone: NEUTRAL, icon: <PenLine className={size} /> };
        case "lightfunnels": return { tone: NEUTRAL, icon: <Megaphone className={size} /> };
        case "delivery_import":
        case "excel_import":
        case "prime": return { tone: NEUTRAL, icon: <FileSpreadsheet className={size} /> };
        default: return { tone: NEUTRAL, icon: <Globe className={size} /> };
    }
}

/** «دخّله نور يدوياً». Split out so only orders a person typed in read the team list. */
function EnteredBy({ userId }: { userId: string }) {
    const { t } = useLanguage();
    const { data: members } = useTenantMembers();
    const name = members?.find((member) => member.user_id === userId)?.display_name;
    return <>{name ? t("orders.enteredBy.named", { name }) : t("orders.enteredBy.staff")}</>;
}

/** One step of the path: a word and, after the first, an arrow pointing the way it is read. */
function Steps({ steps, dir, className }: { steps: { key: string; node: ReactNode }[]; dir: "rtl" | "ltr"; className?: string }) {
    const Arrow = dir === "rtl" ? ArrowLeft : ArrowRight;
    return (
        <bdi dir={dir} className={cn("inline-flex min-w-0 max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5 text-left", className)}>
            {steps.map((step, index) => (
                <Fragment key={step.key}>
                    {index > 0 && <Arrow aria-hidden="true" className="h-3.5 w-3.5 shrink-0 opacity-45" />}
                    <span className="min-w-0 truncate">{step.node}</span>
                </Fragment>
            ))}
        </bdi>
    );
}

/**
 * Where the order came from, in the order window, as a short path read with
 * arrows: the network, its placement and how the order arrived
 * (Facebook → Reels → المتجر), and under it the campaign and the ad.
 */
export function OrderWindowSource({ order }: { order: Order }) {
    const { t } = useLanguage();
    const dir = useTextDir();

    const source: OrderSource = order.source || "other";
    // A row from before ad details were kept still names its channel.
    const ad: AdAttribution | undefined = order.attribution ?? (order.ad_channel ? { channel: order.ad_channel as AdAttribution["channel"] } : undefined);
    const adName = channelLabel(ad);
    const placement = placementLabel(ad);
    const mark = sourceMark(source);
    const isAd = Boolean(ad && adName);

    const arrival = order.created_via === "claude" ? t("orderWindow.source.byClaude")
        : order.entered_by ? <EnteredBy userId={order.entered_by} />
            // The store as the source already says the store took it.
            : source === "storefront" && isAd ? t("orderWindow.source.store")
                : null;

    const path = [
        { key: "from", node: isAd ? adName : orderSourceName(source, t) },
        ...(isAd && placement ? [{ key: "placement", node: placement }] : []),
        ...(arrival ? [{ key: "arrival", node: arrival }] : []),
    ];
    // Each name on its own: a name such as «انفوي - Copy» must not reorder the words around it.
    const names = [ad?.campaign, ad?.content]
        .filter((name): name is string => Boolean(name))
        .map((name, index) => ({ key: `name-${index}`, node: <bdi>{name}</bdi> }));

    return (
        // Its own attribute names: the dark orders page restyles anything marked data-source / data-ad-channel as a chip.
        <div data-testid="order-source" data-order-source={source} data-order-ad={ad?.channel} className="flex items-center gap-2.5">
            <span aria-hidden="true" className={cn(TILE, isAd && ad ? AD_TILE[ad.channel] ?? NEUTRAL : mark.tone)}>
                {isAd && ad ? <ChannelGlyph channel={ad.channel} className="h-[18px] w-[18px]" /> : mark.icon}
            </span>
            <div className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
                <Steps steps={path} dir={dir} className="text-[13.5px] font-bold text-foreground" />
                {names.length > 0 && <Steps steps={names} dir={dir} className="text-xs text-muted" />}
            </div>
        </div>
    );
}
