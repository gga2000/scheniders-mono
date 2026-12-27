"use client";

import { useState, type ReactNode } from "react";
import { BadgeCheck, Ban, Check, ChevronDown, MapPin, Megaphone, MessageCircle, Phone, User } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { openWhatsAppChat } from "@/lib/open-whatsapp-chat";
import { formatPhoneGrouped, validatePhoneDetailed } from "@/lib/order-utils";
import { readPrimeDistrict } from "@/lib/prime/district";
import { extractGovernorate } from "@/lib/address-validator";
import { formatOrderNamedDateTime } from "@/lib/order-format-utils";
import { isWhatsAppSlot, type WhatsAppSlot } from "@/lib/whatsapp-contact";
import { cn } from "@/lib/utils";
import { CreditButton } from "@/components/customers/credit/credit-button";
import { AbandonedCartBadge } from "../abandoned-cart-badge";
import { AfterSaleLossChip } from "../after-sale-loss-chip";
import { SelfConfirmedChip } from "../card/self-confirmed-chip";
import { OrderPageLink } from "../order-page-link";
import type { OrderDetailsView } from "../order-details/use-order-details-model";
import { OrderWindowCode } from "./order-window-code";
import { OrderWindowSource } from "./order-window-source";
import { OW_CARD, OW_CHIP_BTN, OW_ICON_BTN, revealOnOpen } from "./ui";
import { editAt, QUICK_EDIT, SectionTitle } from "./order-window-section";

/** One "label … value" line of the delivery facts. */
function Fact({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="flex min-h-9 items-center justify-between gap-3 py-1">
            <span className="shrink-0 text-xs text-muted">{label}</span>
            <span className="flex min-w-0 flex-wrap items-center justify-end gap-1.5 text-[13px] font-semibold text-foreground">{children}</span>
        </div>
    );
}


/**
 * Right column of the order window while viewing, as three cards: who the
 * customer is, where the parcel goes, and where the order came from with the
 * rarely read details (order date, courier number, governorate code) behind
 * «تفاصيل أكثر». Each card has its own colour on its title tile. A double-click
 * on the name, a number or the address opens editing at that field.
 */
export function OrderWindowRail({ m }: { m: OrderDetailsView }) {
    const { language } = useLanguage();
    const dir = useTextDir();
    const { order, t, handleEdit, recordContact, isBlacklisted, canBlock, canUnblock, setBlacklistDialogMode, setBlacklistDialogOpen } = m;

    const [showMore, setShowMore] = useState(false);
    const storedArea = readPrimeDistrict(order.prime_district);
    const blocked = isBlacklisted(order.phone);
    // A row read without `whatsapp_contact_slot` does not say whether a line was
    // designated, so the shortcut stays hidden until the value is known.
    const slotKnown = order.whatsapp_contact_slot !== undefined;
    const phones = {
        phone: order.phone || "",
        secondary_phone: order.secondary_phone || "",
        whatsapp_contact_slot: (order.whatsapp_contact_slot || null) as WhatsAppSlot | null,
    };

    const governorateCode = order.governorate_code
        || order.validated_governorate_code
        || (order.city ? extractGovernorate(order.city, undefined, order.address_details).governorate?.code : undefined);

    const dateCorrected = Boolean(order.original_created_at)
        && new Date(order.original_created_at as string).getTime() !== new Date(order.created_at).getTime();
    const phoneRow = (slotName: WhatsAppSlot, number: string | null | undefined) => {
        const check = number ? validatePhoneDetailed(number) : null;
        const invalid = check !== null && !check.isValid;
        return (
            <div className="flex min-h-9 items-center gap-2.5">
                <Phone className="h-[15px] w-[15px] shrink-0 text-muted" />
                {number ? (
                    <span dir="ltr" className={cn("font-mono text-[15px] font-bold tabular-nums", invalid ? "text-red-600" : "text-foreground")} title={invalid ? check.errorMessageAr : undefined}>
                        {formatPhoneGrouped(number)}
                    </span>
                ) : (
                    <span className="text-[13px] text-muted">{t(slotName === "primary" ? "orderDetail.notSet" : "orderWindow.phone.noSecond")}</span>
                )}
                {slotKnown && number && isWhatsAppSlot(phones, slotName) && (
                    <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-green-700 dark:text-green-400">
                        <Check className="h-3.5 w-3.5" />
                        {t("orders.phone.whatsappLine")}
                    </span>
                )}
                <span className="flex-1" />
                {/* View mode has no inputs, so offer the one-press way into choosing the WhatsApp number. */}
                {slotName === "secondary" && slotKnown && !order.whatsapp_contact_slot && (
                    <button type="button" onClick={handleEdit} className={OW_CHIP_BTN}>
                        <BadgeCheck className="h-3.5 w-3.5" />
                        {order.secondary_phone ? t("orders.phone.chooseWhatsApp") : t("orders.phone.addWhatsApp")}
                    </button>
                )}
                {number && (slotName === "primary" || !invalid) && (
                    <button
                        type="button"
                        onClick={() => openWhatsAppChat(number, `مرحباً، بخصوص طلبك رقم ${order.order_id}`, t, () => recordContact(order.id))}
                        disabled={invalid}
                        className={cn(OW_ICON_BTN, "border-green-300 text-green-700 hover:bg-green-50 dark:border-green-800 dark:text-green-400 dark:hover:bg-green-950/40")}
                        title={invalid ? check.errorMessageAr : t("orderDetail.whatsApp")}
                        aria-label={t("orderDetail.whatsApp")}
                    >
                        <MessageCircle className="h-[17px] w-[17px]" />
                    </button>
                )}
            </div>
        );
    };

    return (
        <aside className="flex flex-col gap-3" data-order-window-rail="">
            {/* Customer */}
            <section className={cn(OW_CARD, "shrink-0 px-[18px] py-3.5")}>
                <SectionTitle tone="customer" icon={<User />} className="mb-2">{t("orderWindow.rail.customer")}</SectionTitle>
                <div className="flex flex-wrap items-center gap-2.5">
                    <h2
                        onDoubleClick={() => editAt(handleEdit, "customer_name")}
                        title={t("orderWindow.quickEdit")}
                        className={cn(QUICK_EDIT, "-mx-1.5 px-1.5 text-[19px] font-extrabold leading-tight text-foreground")}
                    >
                        {order.customer_name}
                    </h2>
                    {blocked && canUnblock ? (
                        <button
                            type="button"
                            onClick={() => { setBlacklistDialogMode("remove"); setBlacklistDialogOpen(true); }}
                            className="inline-flex h-[26px] items-center gap-1 rounded-lg border border-gray-800 bg-gray-900 px-2 text-xs font-bold text-white hover:bg-gray-700"
                            title={t("orderDetail.unblacklist")}
                        >
                            <Ban className="h-3 w-3" />
                            {t("orderDetail.blacklisted")}
                        </button>
                    ) : blocked ? (
                        <span className="inline-flex h-[26px] items-center gap-1 rounded-lg bg-gray-900 px-2 text-xs font-bold text-white">
                            <Ban className="h-3 w-3" />
                            {t("orderDetail.blacklisted")}
                        </span>
                    ) : canBlock ? (
                        <button
                            type="button"
                            onClick={() => { setBlacklistDialogMode("add"); setBlacklistDialogOpen(true); }}
                            className={cn(OW_CHIP_BTN, "h-[26px] text-foreground/80")}
                            title={t("orderDetail.addBlacklist")}
                        >
                            <Ban className="h-3 w-3" />
                            {t("orderWindow.block")}
                        </button>
                    ) : null}
                    <SelfConfirmedChip order={order} />
                    <CreditButton
                        to={{ phone: order.phone, name: order.customer_name, order: { id: order.id, number: order.order_id } }}
                        className={cn(OW_CHIP_BTN, "h-[26px] text-foreground/80")}
                    />
                    <AfterSaleLossChip phone={order.phone} />
                </div>
                <div
                    onDoubleClick={(event) => {
                        if ((event.target as HTMLElement).closest("button")) return;
                        editAt(handleEdit, "phone");
                    }}
                    title={t("orderWindow.quickEdit")}
                    className={cn(QUICK_EDIT, "-mx-1.5 mt-1 px-1.5")}
                >
                    {phoneRow("primary", order.phone)}
                    {phoneRow("secondary", order.secondary_phone)}
                </div>
                <OrderPageLink order={order} />
            </section>

            {/* Address */}
            <section
                onDoubleClick={() => editAt(handleEdit, "address_details")}
                title={t("orderWindow.quickEdit")}
                className={cn(OW_CARD, "flex shrink-0 cursor-text flex-col gap-1 px-[18px] py-3.5 transition-colors hover:border-[var(--ow-line)]")}
            >
                <SectionTitle tone="address" icon={<MapPin />} className="mb-1">{t("orderWindow.rail.address")}</SectionTitle>
                <span className="text-[15px] font-bold text-foreground">{order.city || "—"}</span>
                {order.address_details?.trim() ? (
                    <p dir="auto" className="text-left text-[13.5px] font-medium leading-relaxed text-foreground">{order.address_details}</p>
                ) : (
                    <p className="flex items-center gap-2 text-[13px] font-semibold text-amber-700 dark:text-amber-300">
                        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-amber-500" />
                        {t("orderDetail.noAddress")}
                    </p>
                )}
                {storedArea && (
                    <p className="flex items-center gap-1.5 text-xs text-muted">
                        <span aria-hidden="true" className="flex h-4 w-4 shrink-0 items-center justify-center rounded bg-[#315EA8]">
                            <span className="h-1.5 w-3 bg-white [mask:url(/assets/prime-mark.svg)_center/contain_no-repeat]" />
                        </span>
                        <span dir={dir}>{t("orders.prime.newOrder.areaLine", { area: storedArea.name })}</span>
                    </p>
                )}
            </section>

            {/* Where the order came from; the rarely read details wait under it. */}
            <section className={cn(OW_CARD, "shrink-0")}>
                <div className="px-[18px] pb-3 pt-3.5">
                    <SectionTitle tone="source" icon={<Megaphone />} className="mb-2.5">{t("orderWindow.rail.source")}</SectionTitle>
                    <OrderWindowSource order={order} />
                    <AbandonedCartBadge order={order} withDetail className="mt-2.5 max-w-full flex-wrap whitespace-normal px-2 py-1" />
                </div>
                <OrderWindowCode orderId={order.id} />
                <div className="border-t border-[var(--card-border)]">
                    <button
                        type="button"
                        onClick={() => setShowMore((open) => !open)}
                        aria-expanded={showMore}
                        className="flex w-full items-center gap-2 rounded-b-[18px] px-[18px] py-2.5 text-left transition-colors hover:bg-[var(--ow-tint)]"
                        data-order-window-more=""
                    >
                        <span className="shrink-0 text-[12.5px] font-bold text-foreground/80">{t("orderWindow.more.view")}</span>
                        {!showMore && <bdi dir={dir} className="min-w-0 flex-1 truncate text-xs text-muted">{t("orderWindow.more.hint")}</bdi>}
                        <ChevronDown aria-hidden="true" className={cn("ml-auto h-4 w-4 shrink-0 text-muted transition-transform", showMore && "rotate-180")} />
                    </button>
                {showMore && (
                    <div ref={revealOnOpen} className="px-[18px] pb-2.5">
                        <Fact label={t("orderDetail.orderDate")}>
                            {dateCorrected && (
                                <span
                                    className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-400/15 dark:text-amber-200"
                                    title={`${t("orderDetail.originalDate")}: ${formatOrderNamedDateTime(order.original_created_at as string, language)}`}
                                >
                                    {t("orderDetail.dateCorrected")}
                                </span>
                            )}
                            {/* Isolated in the page's direction, so an Arabic date reads day first. */}
                            <bdi dir={dir} className="tabular-nums">{formatOrderNamedDateTime(order.created_at, language)}</bdi>
                        </Fact>
                        <Fact label={t("orderWindow.trackingNo")}>
                            {order.delivery_order_id ? <span dir="ltr" className="font-mono">{order.delivery_order_id}</span> : <span className="font-normal text-muted">{t("orderDetail.notSet")}</span>}
                        </Fact>
                        <Fact label={t("orderDetail.provinceCode")}>
                            {governorateCode ? <span dir="ltr" className="font-mono">{governorateCode}</span> : <span className="font-normal text-muted">{t("orderDetail.notSet")}</span>}
                        </Fact>
                    </div>
                )}
                </div>
            </section>
        </aside>
    );
}
