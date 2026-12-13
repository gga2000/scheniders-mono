"use client";

import { useMemo, useState } from "react";
import { Copy, PhoneCall, Plus, X } from "lucide-react";
import { offersAllowed } from "@scheniders/shared";
import { useLanguage } from "@/hooks/use-language";
import { useOfferBumps, useOfferDeals, useOfferSettings } from "@/hooks/use-offers";
import { usePermission } from "@/hooks/use-permission";
import { useProductsCrud } from "@/hooks/use-products-crud";
import { useTenant } from "@/hooks/use-tenant";
import { toast } from "@/hooks/use-toast";
import { helperOrderOpen, helperRefusal, pickHelperOffer, type HelperOffer } from "@/lib/offers/confirm-helper";
import type { OfferProduct } from "@/lib/offers/offers-view";
import { PERMISSIONS } from "@/lib/permissions";
import { reportError } from "@/lib/report-error";
import { supabase } from "@/lib/supabase";
import { formatIQD, formatIQDText } from "@/lib/utils";
import type { Order, OrderItem } from "@/types/order";
import { z } from "zod";

const addedSchema = z.object({ price: z.coerce.number(), version: z.coerce.number(), line: z.record(z.string(), z.unknown()) });

interface Props {
    order: Order;
    /** The order after the line went in: its new items, price and version. */
    onAdded: (next: Pick<Order, "items" | "price" | "version">) => void;
}

/**
 * The confirm helper (a shop switch, off by default): on a new order, the
 * one offer to suggest while confirming, the words to say or paste into
 * WhatsApp, «ضيفه للطلب» (the database adds the line, checks every rule
 * again and records who added it) and «ما يريد».
 */
export function ConfirmHelperBox({ order, onAdded }: Props) {
    const { t, language } = useLanguage();
    const { can } = usePermission();
    const tenant = useTenant();
    const settings = useOfferSettings();
    const open = helperOrderOpen({ status: order.status, needs_attention: order.needs_attention, items: order.items });
    const on =
        open && !!tenant.data && offersAllowed(tenant.data) && settings.data?.confirm_helper_enabled === true && settings.data.offers_paused !== true;
    // Read only while the helper can show: most shops leave it off.
    const deals = useOfferDeals({ enabled: on });
    const bumps = useOfferBumps({ enabled: on });
    const { products } = useProductsCrud();
    const [closed, setClosed] = useState(false);
    const [busy, setBusy] = useState(false);

    const byId = useMemo(() => new Map<string, OfferProduct>(products.map((p) => [p.id, p])), [products]);
    const offer = useMemo(
        () => (on ? pickHelperOffer({ status: order.status, needs_attention: order.needs_attention, items: order.items }, deals.data ?? [], bumps.data ?? [], byId) : null),
        [on, order.status, order.needs_attention, order.items, deals.data, bumps.data, byId],
    );
    if (!offer || closed || !can(PERMISSIONS.EDIT_ORDERS)) return null;

    const name = offer.product.short_name || offer.product.name;
    const note = (event: "shown" | "declined", o: HelperOffer) =>
        supabase.rpc("confirm_helper_note", { _order_id: order.id, _source: o.source, _offer_id: o.id, _event: event }).then(({ error }) => {
            // Only the Offers page's counts miss this one; the order is untouched.
            if (error) reportError(error, { tags: { area: "confirm_helper_note" } });
        });

    const copyWords = async () => {
        const words = t("orderDetail.helper.say", {
            name,
            price: formatIQDText(offer.price, language),
            was: formatIQDText(offer.storePrice, language),
        });
        try {
            await navigator.clipboard.writeText(words);
        } catch {
            // The browser refused the clipboard (no permission): nothing was copied.
            toast({ title: t("orderDetail.helper.copyFailed"), variant: "error" });
            return;
        }
        toast({ title: t("orderDetail.helper.copied"), variant: "success" });
        await note("shown", offer);
    };

    const add = async () => {
        setBusy(true);
        const { data, error } = await supabase.rpc("confirm_helper_add_line", {
            _order_id: order.id,
            _source: offer.source,
            _offer_id: offer.id,
            _version: order.version ?? 0,
        });
        setBusy(false);
        if (error) {
            toast({ title: t(`orderDetail.helper.err.${helperRefusal(error)}`), variant: "error" });
            return;
        }
        const added = addedSchema.parse(data);
        const items: OrderItem[] = [...(order.items ?? []), added.line as unknown as OrderItem];
        onAdded({ items, price: added.price, version: added.version });
        toast({ title: t("orderDetail.helper.added", { total: formatIQD(added.price + (Number(order.delivery_fee) || 0)) }), variant: "success" });
    };

    const decline = async () => {
        setClosed(true);
        await note("declined", offer);
    };

    return (
        <section className="rounded-xl border-2 border-dashed border-[#121212]/30 bg-[var(--background)] p-3 dark:border-[#EFFF00]/30" data-testid="confirm-helper-box">
            <div className="flex items-start gap-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#121212] text-[#EFFF00] dark:bg-[#EFFF00] dark:text-[#121212]">
                    <PhoneCall className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                    <p className="text-left text-[11px] font-bold uppercase tracking-wide text-muted" dir="auto">
                        {t("orderDetail.helper.title")}
                    </p>
                    <p className="text-left text-sm font-semibold text-foreground" dir="auto" data-testid="confirm-helper-suggest">
                        {t("orderDetail.helper.suggest", { name, price: formatIQD(offer.price) })}
                        <span className="ml-1 text-xs font-normal text-muted">{t("orderDetail.helper.instead", { price: formatIQD(offer.storePrice) })}</span>
                    </p>
                </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
                <button
                    type="button"
                    onClick={add}
                    disabled={busy}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#121212] px-3 text-xs font-semibold text-white disabled:opacity-50 dark:bg-[#EFFF00] dark:text-[#121212]"
                    data-testid="confirm-helper-add"
                >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    {t("orderDetail.helper.add")}
                </button>
                <button
                    type="button"
                    onClick={copyWords}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--card-border)] px-3 text-xs font-semibold text-foreground"
                    data-testid="confirm-helper-copy"
                >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    {t("orderDetail.helper.copy")}
                </button>
                <button
                    type="button"
                    onClick={decline}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-muted hover:text-foreground"
                    data-testid="confirm-helper-no"
                >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    {t("orderDetail.helper.no")}
                </button>
            </div>
        </section>
    );
}
