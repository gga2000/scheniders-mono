"use client";

import { BadgeCheck, Copy, MapPinPlus, Phone } from "lucide-react";
import { CreditButton } from "@/components/customers/credit/credit-button";
import { WhatsAppGlyph } from "@/components/orders/auto-send/whatsapp-glyph";
import { OrderPageLink } from "@/components/orders/order-page-link";
import type { OrderDetailsView } from "@/components/orders/order-details/use-order-details-model";
import { useOrdersContext } from "@/components/providers/orders-provider";
import { useTextDir } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { openWhatsAppChat } from "@/lib/open-whatsapp-chat";
import { formatPhoneGrouped, validatePhoneDetailed } from "@/lib/order-utils";
import { readPrimeDistrict } from "@/lib/prime/district";
import { cn } from "@/lib/utils";
import { isWhatsAppSlot, type WhatsAppSlot } from "@/lib/whatsapp-contact";
import { OrderSection, RoundAction } from "./parts";

/** One of the customer's numbers, with the two ways to reach it. */
function NumberRow({ m, slot }: { m: OrderDetailsView; slot: WhatsAppSlot }) {
    const { order, t, recordContact } = m;
    const number = slot === "primary" ? order.phone : order.secondary_phone;
    if (!number) return null;
    const check = validatePhoneDetailed(number);
    const onWhatsApp = order.whatsapp_contact_slot !== undefined && isWhatsAppSlot(order, slot);
    return (
        <div className="flex items-center gap-2 py-2" data-phone-slot={slot}>
            <div className="min-w-0 flex-1">
                <span className={cn("block text-[19px] font-extrabold tabular-nums", check.isValid ? "text-foreground" : "text-red-700 dark:text-red-300")}><bdi dir="ltr">{formatPhoneGrouped(number)}</bdi></span>
                {!check.isValid && <span className="block text-[14px] text-red-700 dark:text-red-300">{check.errorMessageAr}</span>}
                {onWhatsApp && (
                    <span className="mt-0.5 inline-flex items-center gap-1 text-[14px] font-bold text-emerald-700 dark:text-emerald-300">
                        <BadgeCheck className="h-4 w-4" />
                        {t("orders.phone.whatsappBadge")}
                    </span>
                )}
            </div>
            {check.isValid && (
                <>
                    <a href={`tel:${number}`} aria-label={t("phone.orders.call")} className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-foreground/[0.06] text-foreground active:scale-95">
                        <Phone className="h-5 w-5" />
                    </a>
                    <RoundAction
                        onClick={() => openWhatsAppChat(number, `مرحباً، بخصوص طلبك رقم ${order.order_id}`, t, () => recordContact(order.id))}
                        aria-label={t("orderDetail.whatsApp")}
                        className="bg-emerald-600/10 text-emerald-700 dark:text-emerald-300"
                    >
                        <WhatsAppGlyph />
                    </RoundAction>
                </>
            )}
        </div>
    );
}

/** Where the parcel goes and how to reach who gets it. */
export function OrderCustomer({ m }: { m: OrderDetailsView }) {
    const { order, t, handleEdit } = m;
    const dir = useTextDir();
    const { getCustomerHistory } = useOrdersContext();
    const orders = getCustomerHistory(order).length;
    const area = readPrimeDistrict(order.prime_district);
    const details = order.address_details?.trim();
    const canPickLine = order.whatsapp_contact_slot !== undefined && !order.whatsapp_contact_slot;

    const copyAddress = async () => {
        const text = [order.city, details].filter(Boolean).join("، ");
        try {
            await navigator.clipboard.writeText(text);
            toast.success(t("phone.order.copied"));
        } catch {
            toast.error(t("phone.order.copyFailed"));
        }
    };

    return (
        <OrderSection
            title={t("orderWindow.rail.customer")}
            aside={orders > 1 && <span className="rounded-full bg-foreground/[0.06] px-3 py-1.5 text-[14px] font-bold tabular-nums text-foreground">{t("orders.card.ordersCount", { count: orders })}</span>}
        >
            <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1 pt-0.5">
                    <p dir="auto" className="text-page-side text-[18px] font-bold leading-snug text-foreground">{order.city || t("orderDetail.noAddress")}</p>
                    {details && <p dir="auto" className="text-page-side mt-0.5 text-[16px] leading-relaxed text-foreground">{details}</p>}
                    {area && (
                        <p className="mt-1.5 flex items-center gap-1.5 text-[14px] text-[var(--foreground-muted)]">
                            <span aria-hidden="true" className="flex h-4 w-4 shrink-0 items-center justify-center rounded bg-[#315EA8]">
                                <span className="h-1.5 w-3 bg-white [mask:url(/assets/prime-mark.svg)_center/contain_no-repeat]" />
                            </span>
                            <span dir={dir}>{t("orders.prime.newOrder.areaLine", { area: area.name })}</span>
                        </p>
                    )}
                </div>
                {details && <RoundAction onClick={() => void copyAddress()} aria-label={t("phone.order.copyAddress")}><Copy /></RoundAction>}
            </div>
            {!details && (
                <button type="button" onClick={handleEdit} className="mt-3 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-[18px] bg-amber-100 px-4 text-[16px] font-bold text-amber-950 active:scale-[0.99] dark:bg-amber-400/15 dark:text-amber-200">
                    <MapPinPlus className="h-5 w-5" />
                    {t("phone.order.addAddress")}
                </button>
            )}

            <div className="mt-3 divide-y divide-[var(--card-border)] border-t border-[var(--card-border)]">
                <NumberRow m={m} slot="primary" />
                <NumberRow m={m} slot="secondary" />
            </div>
            {canPickLine && (
                <button type="button" onClick={handleEdit} className="mt-1 flex min-h-[48px] w-full items-center gap-2 text-start text-[15px] font-bold text-emerald-700 dark:text-emerald-300">
                    <BadgeCheck className="h-5 w-5" />
                    {order.secondary_phone ? t("orders.phone.chooseWhatsApp") : t("orders.phone.addWhatsApp")}
                </button>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-2 empty:hidden">
                <CreditButton
                    to={{ phone: order.phone, name: order.customer_name, order: { id: order.id, number: order.order_id } }}
                    className="inline-flex min-h-12 items-center gap-2 rounded-[18px] bg-foreground/[0.06] px-4 text-[16px] font-bold text-foreground active:scale-[0.98]"
                    iconClassName="h-5 w-5"
                />
                <OrderPageLink order={order} />
            </div>
        </OrderSection>
    );
}
