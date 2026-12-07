"use client";

import { Fragment, type ReactNode } from "react";
import { FileSpreadsheet, Globe, Megaphone, MessageCircle, PenLine, Send, Sparkles, Store } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useTenantMembers } from "@/hooks/chat/use-tenant-members";
import { channelLabel, placementLabel, type AdAttribution } from "@/lib/ad-attribution";
import { cn } from "@/lib/utils";
import type { Order, OrderSource } from "@/types/order";
import { ChannelGlyph } from "../ad-channel-badge";

/** Where a wording puts the campaign or ad name. */
const NAME_SLOT = "{name}";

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

/**
 * Where the order came from, in the order window: the ad the customer saw
 * (network, placement, campaign, ad), or the channel when there was no ad, and
 * how it got into the list (the store took it, or who typed it in).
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

    const names = [
        { key: "campaign", label: t("orderWindow.source.campaign"), name: ad?.campaign },
        { key: "adName", label: t("orderWindow.source.adName"), name: ad?.content },
    ].filter((part): part is { key: string; label: string; name: string } => Boolean(part.name));
    const trail = names.map((part) => part.label.replace(NAME_SLOT, part.name)).join(" · ");

    const arrival = order.created_via === "claude" ? { icon: <Sparkles className="h-3.5 w-3.5" />, text: t("orderWindow.source.byClaude") }
        : order.entered_by ? { icon: <PenLine className="h-3.5 w-3.5" />, text: <EnteredBy userId={order.entered_by} /> }
            : source === "storefront" ? { icon: <Store className="h-3.5 w-3.5" />, text: t("orderWindow.source.fromStore") }
                : null;

    return (
        // Its own attribute names: the dark orders page restyles anything marked data-source / data-ad-channel as a chip.
        <div data-testid="order-source" data-order-source={source} data-order-ad={ad?.channel}>
            <div className="flex items-center gap-2.5">
                <span aria-hidden="true" className={cn(TILE, ad && adName ? AD_TILE[ad.channel] ?? NEUTRAL : mark.tone)}>
                    {ad && adName ? <ChannelGlyph channel={ad.channel} className="h-[18px] w-[18px]" /> : mark.icon}
                </span>
                <div className="flex min-w-0 flex-1 flex-col">
                    <bdi dir={dir} className="truncate text-left text-[13.5px] font-bold text-foreground">
                        {ad && adName
                            ? `${t("orderWindow.source.ad", { channel: adName })}${placement ? ` · ${placement}` : ""}`
                            : t(`reports.source.name.${source}`, source)}
                    </bdi>
                    {names.length > 0 && (
                        <bdi dir={dir} className="truncate text-left text-xs text-muted" title={trail}>
                            {names.map((part, index) => {
                                const [before, after = ""] = part.label.split(NAME_SLOT);
                                return (
                                    <Fragment key={part.key}>
                                        {index > 0 && " · "}
                                        {before}
                                        {/* On its own: a name such as «انفوي - Copy» must not reorder the words around it. */}
                                        <bdi>{part.name}</bdi>
                                        {after}
                                    </Fragment>
                                );
                            })}
                        </bdi>
                    )}
                </div>
            </div>
            {arrival && (
                <p className="mt-2 flex items-center gap-1.5 text-xs text-muted">
                    {arrival.icon}
                    <bdi dir={dir}>{arrival.text}</bdi>
                </p>
            )}
        </div>
    );
}
