"use client";

import { useState } from "react";
import { ArrowUpDown, Calendar, CalendarClock, Check, ChevronDown, Clock, MapPin, Megaphone, Phone, Truck, User, X } from "lucide-react";
import { DateTimePicker } from "@scheniders/ui/datetime-picker";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@scheniders/ui/dropdown-menu";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useGroupedPhoneInput } from "@/hooks/use-grouped-phone-input";
import { validatePhoneDetailed } from "@/lib/order-utils";
import { getGovernoratesInPickOrder, governorateName, type Governorate } from "@/lib/address-validator";
import { parseDeliverySlot } from "@/lib/orders/delivery-slot";
import { PICKABLE_SOURCES } from "@/lib/orders/pickable-sources";
import { orderSourceName } from "@/lib/orders/source-name";
import { scheduleDayFromToday } from "@/lib/order-format-utils";
import { isWhatsAppSlot, swapPhones, type WhatsAppSlot } from "@/lib/whatsapp-contact";
import { cn } from "@/lib/utils";
import type { Order, OrderSource } from "@/types/order";
import { PrimeDistrictField } from "../prime-district-field";
import { DeliverySlotPicker } from "../delivery-slot-picker";
import { DesignateWhatsAppButton } from "../designate-whatsapp-button";
import { GovernorateOptions } from "../governorate-options";
import type { OrderDetailsView } from "../order-details/use-order-details-model";
import { sourceMark } from "./order-window-source";
import { OW_CARD, OW_CHIP_BTN, OW_FIELD, OW_LABEL, OW_ON, revealOnOpen } from "./ui";
import { FIELD_TONE, SectionTitle } from "./order-window-section";
import { OrderWindowFeeChoice } from "./order-window-fee-choice";
import { OrderWindowGovernorate } from "./order-window-governorate";

const SECTION = "border-t border-[var(--card-border)] px-[18px] py-2.5 first:border-t-0 max-md:py-4";
const SELECT = cn(OW_FIELD, "appearance-none pe-9");
const MINI_CHIP = cn(OW_CHIP_BTN, "h-5 rounded-md px-2 text-[11.5px] max-md:h-9 max-md:rounded-[12px] max-md:px-3 max-md:text-[14px]");
/** A day shortcut beside the schedule field, as tall as the field. */
const DAY_CHIP = cn(OW_CHIP_BTN, "h-9 rounded-xl px-3 max-md:h-[52px] max-md:rounded-[16px] max-md:px-4");
const SOURCE_CHIP = cn(OW_CHIP_BTN, "h-[30px] rounded-[10px] px-1.5");
/** The sources picked most; the rest of the list sits in the «مصدر ثاني» menu. */
const MAIN_SOURCES: readonly OrderSource[] = ["whatsapp", "meta", "tiktok"];
const OTHER_SOURCES = PICKABLE_SOURCES.filter((source) => !MAIN_SOURCES.includes(source));
/** Sources no shop takes new orders from any more; listed only on an order that already has one. */
const RETIRED_SOURCES: readonly OrderSource[] = ["lightfunnels"];
/** The shared date picker's trigger, dressed as a field of this window; its text stays on one line. */
const DATE_FIELD = "h-9 rounded-xl border-[var(--ow-field-line,var(--ow-line))] bg-[var(--ow-field-bg,var(--card-bg))] hover:bg-[var(--ow-field-bg,var(--card-bg))] [&>span]:truncate [&>span]:font-sans [&>span]:text-[12.5px] [&>span]:font-medium max-md:h-[52px] max-md:rounded-[16px] max-md:[&>span]:text-[16px]";

function SelectChevron() {
    return <ChevronDown aria-hidden="true" className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />;
}

/**
 * Right column of the order window while editing: the same card as the
 * viewing rail, as fields. Customer and address, then delivery, then where the
 * order came from. The fields that are rarely touched (order date, courier
 * number, governorate code) wait behind «حقول أكثر». Nothing saves until
 * «حفظ التعديلات».
 */
export function OrderWindowRailEdit({ m }: { m: OrderDetailsView }) {
    const { language } = useLanguage();
    const dir = useTextDir();
    const { order, formData, updateFormData, orderDateError, isMobile, t } = m;
    const [showMore, setShowMore] = useState(false);
    // A refused order date must be seen, wherever its field is.
    const moreOpen = showMore || Boolean(orderDateError);
    // The pick order (Baghdad, Basra first), the same as the governorate select.
    const governorates = getGovernoratesInPickOrder();

    const valueOf = <K extends keyof Order>(key: K): Order[K] | undefined => (formData[key] !== undefined ? formData[key] : order[key]);

    // Inputs show 4-3-4 grouping; formData keeps the un-spaced value.
    const phone = (valueOf("phone") || "") as string;
    const secondaryPhone = (valueOf("secondary_phone") || "") as string;
    const phoneInput = useGroupedPhoneInput(phone, (value) => updateFormData("phone", value));
    const secondaryPhoneInput = useGroupedPhoneInput(secondaryPhone, (value) => updateFormData("secondary_phone", value));
    const phoneCheck = validatePhoneDetailed(phone);
    const secondaryCheck = secondaryPhone ? validatePhoneDetailed(secondaryPhone) : null;

    // A row read without `whatsapp_contact_slot` does not say whether a line was
    // designated. Offering the controls then would swap or clear a designation
    // this form cannot see, so they stay hidden until the value is known.
    const slotKnown = order.whatsapp_contact_slot !== undefined;
    const phones = {
        phone,
        secondary_phone: secondaryPhone,
        whatsapp_contact_slot: (valueOf("whatsapp_contact_slot") || null) as WhatsAppSlot | null,
    };
    const swap = () => {
        const swapped = swapPhones(phones);
        updateFormData("phone", swapped.phone);
        updateFormData("secondary_phone", swapped.secondary_phone ?? "");
        updateFormData("whatsapp_contact_slot", swapped.whatsapp_contact_slot);
    };
    /** Toggle: designating the slot that is already designated clears it. */
    const designate = (slot: WhatsAppSlot) => updateFormData("whatsapp_contact_slot", phones.whatsapp_contact_slot === slot ? null : slot);
    const designateTitle = (slot: WhatsAppSlot): string => {
        const number = slot === "primary" ? phone : secondaryPhone;
        if (!number.trim()) return t("orders.phone.enterFirst");
        return isWhatsAppSlot(phones, slot) ? t("orders.phone.undesignate") : t("orders.phone.designate");
    };

    // Postponing is `scheduled_date`, never a forward-dated `created_at`: the
    // database rejects that (trg_orders_created_at_not_future).
    const scheduledDate: string | null = (formData.scheduled_date !== undefined ? formData.scheduled_date : order.scheduled_date) || null;
    // The picker shows the viewer's local calendar, so read the picked day back
    // in local time. The shortcuts count Baghdad days (scheduleDayFromToday).
    const pickedDayKey = (isoString: string) => new Date(isoString).toLocaleDateString("en-CA");

    const source: OrderSource = valueOf("source") || "other";

    /** Picking the governorate fills its code; a fee picked for the governorate before it goes back to the order's own. */
    const pickGovernorate = (gov: Governorate) => {
        if (formData.delivery_fee !== undefined && gov.nameAr !== formData.city) m.setDeliveryFee(Number(order.delivery_fee) || 0);
        updateFormData("city", gov.nameAr);
        updateFormData("governorate_code", gov.code);
    };

    const phoneField = (slot: WhatsAppSlot, input: ReturnType<typeof useGroupedPhoneInput>, number: string, error: string | null) => (
        <div className="flex items-center gap-2">
            <input
                {...input}
                data-edit-field={slot === "primary" ? "phone" : "secondary_phone"}
                inputMode="tel"
                dir="ltr"
                placeholder={slot === "secondary" ? t("orderDetail.optional") : undefined}
                aria-invalid={error !== null}
                title={error ?? undefined}
                className={cn(OW_FIELD, "min-w-0 font-mono", error !== null && "border-red-400 focus:ring-red-200")}
            />
            {slotKnown && (
                <DesignateWhatsAppButton
                    active={isWhatsAppSlot(phones, slot)}
                    disabled={!number.trim()}
                    onClick={() => designate(slot)}
                    title={designateTitle(slot)}
                />
            )}
        </div>
    );

    const sourceChoices = PICKABLE_SOURCES.includes(source) ? MAIN_SOURCES : [source, ...MAIN_SOURCES];
    const otherPicked = OTHER_SOURCES.includes(source);

    return (
        <div className={OW_CARD} data-order-window-rail-edit="">
            <div className={cn(SECTION, "flex flex-col gap-3")}>
                <div className={cn("flex flex-col gap-2", FIELD_TONE.customer)}>
                <label className="block">
                    <SectionTitle tone="customer" icon={<User />} className="mb-1">{t("orderDetail.name")}</SectionTitle>
                    <input value={(valueOf("customer_name") || "") as string} onChange={(e) => updateFormData("customer_name", e.target.value)} data-edit-field="customer_name" className={OW_FIELD} />
                </label>

                <div className="grid grid-cols-2 gap-3 max-md:grid-cols-1">
                    <div>
                        <span className={OW_LABEL}><Phone className="h-3.5 w-3.5" />{t("orderDetail.primaryPhone")}</span>
                        {phoneField("primary", phoneInput, phone, phoneCheck.isValid ? null : phoneCheck.errorMessageAr ?? "")}
                    </div>
                    <div>
                        <span className={OW_LABEL}>
                            <Phone className="h-3.5 w-3.5" />
                            {t("orderDetail.secondaryPhone")}
                            {slotKnown && (
                                <button type="button" onClick={swap} disabled={!secondaryPhone.trim()} className={cn(MINI_CHIP, "ms-auto")} title={t("orders.phone.swapTitle")}>
                                    <ArrowUpDown className="h-3 w-3" />
                                    {t("orders.phone.swap")}
                                </button>
                            )}
                        </span>
                        {phoneField("secondary", secondaryPhoneInput, secondaryPhone, secondaryCheck && !secondaryCheck.isValid ? secondaryCheck.errorMessageAr ?? "" : null)}
                    </div>
                </div>
                </div>

                <div className={cn("flex flex-col gap-2", FIELD_TONE.address)}>
                {/* The governorate, and beside it its Prime area on a Prime-linked shop; alone it takes the row. */}
                <div className="flex items-end gap-3 max-md:flex-col max-md:items-stretch">
                    <div className="min-w-0 flex-1">
                        <SectionTitle tone="address" icon={<MapPin />} className="mb-1">{t("orderDetail.province")}</SectionTitle>
                        {isMobile ? (
                            // A phone opens its own list, the one every form on it uses.
                            <span className="relative block">
                                <select
                                    value={(valueOf("city") || "") as string}
                                    onChange={(e) => {
                                        const gov = governorates.find((g) => g.nameAr === e.target.value);
                                        if (gov) pickGovernorate(gov);
                                    }}
                                    aria-label={t("orderDetail.province")}
                                    className={SELECT}
                                >
                                    <option value="" disabled>{t("orderDetail.selectProvince")}</option>
                                    <GovernorateOptions />
                                </select>
                                <SelectChevron />
                            </span>
                        ) : (
                            <OrderWindowGovernorate
                                value={(valueOf("city") || "") as string}
                                onPick={pickGovernorate}
                                placeholder={t("orderDetail.selectProvince")}
                                searchPlaceholder={t("orderWindow.governorate.search")}
                                emptyText={t("orderWindow.governorate.none")}
                            />
                        )}
                    </div>
                    <PrimeDistrictField
                        compact
                        className="min-w-0 flex-1"
                        city={(valueOf("city") || "") as string}
                        address={(valueOf("address_details") || "") as string}
                        value={valueOf("prime_district")}
                        onChange={(district) => updateFormData("prime_district", district)}
                    />
                </div>
                <OrderWindowFeeChoice m={m} />

                <label className="block">
                    <span className={OW_LABEL}>{t("orderDetail.fullAddress")}</span>
                    <textarea
                        value={(valueOf("address_details") || "") as string}
                        onChange={(e) => updateFormData("address_details", e.target.value)}
                        data-edit-field="address_details"
                        rows={2}
                        className={cn(OW_FIELD, "h-auto resize-none py-2 leading-snug max-md:h-auto max-md:py-3")}
                    />
                </label>
                </div>
            </div>

            <div className={cn(SECTION, "flex flex-col gap-2", FIELD_TONE.delivery)}>
                <div>
                    <SectionTitle tone="delivery" icon={<CalendarClock />} className="mb-1">{t("orderDetail.scheduledFor")}</SectionTitle>
                    {/* Postpone in one press; the X takes the order off the schedule. */}
                    <div className="flex items-center gap-1.5 max-md:flex-wrap">
                        <div className="min-w-0 flex-1 max-md:basis-full">
                            <DateTimePicker
                                language={language}
                                value={scheduledDate ? `${scheduledDate}T00:00:00` : null}
                                onChange={(isoString) => updateFormData("scheduled_date", pickedDayKey(isoString))}
                                showTime={false}
                                minDate="now"
                                className={DATE_FIELD}
                            />
                        </div>
                        <button type="button" onClick={() => updateFormData("scheduled_date", scheduleDayFromToday(1))} className={DAY_CHIP}>
                            {t("orderDetail.tomorrow")}
                        </button>
                        <button type="button" onClick={() => updateFormData("scheduled_date", scheduleDayFromToday(3))} className={DAY_CHIP}>
                            {t("orderDetail.inThreeDays")}
                        </button>
                        {scheduledDate && (
                            <button type="button" onClick={() => updateFormData("scheduled_date", null)} className={cn(DAY_CHIP, "w-9 justify-center px-0 max-md:w-[52px] max-md:px-0")} title={t("orderDetail.clearSchedule")} aria-label={t("orderDetail.clearSchedule")}>
                                <X className="h-3.5 w-3.5" />
                            </button>
                        )}
                    </div>
                </div>

                <div>
                    <span className={OW_LABEL}><Clock className="h-3.5 w-3.5" />{t("orderDetail.preferredDelivery")}</span>
                    <DeliverySlotPicker
                        value={parseDeliverySlot((formData.delivery_slot ?? order.delivery_slot) as string | undefined)}
                        onChange={(slot) => updateFormData("delivery_slot", slot ?? null)}
                    />
                </div>
            </div>

            <div className={SECTION}>
                <SectionTitle tone="source" icon={<Megaphone />} className="mb-1.5">{t("orderWindow.rail.source")}</SectionTitle>
                <div role="group" aria-label={t("orderWindow.rail.source")} className="flex flex-wrap items-center gap-1" data-source-choices="">
                    {sourceChoices.map((choice) => (
                        <button
                            key={choice}
                            type="button"
                            aria-pressed={source === choice}
                            onClick={() => updateFormData("source", choice)}
                            className={cn(SOURCE_CHIP, source === choice && OW_ON)}
                        >
                            {sourceMark(choice, "h-3.5 w-3.5").icon}
                            {orderSourceName(choice, t)}
                        </button>
                    ))}
                    {/* The rest of the list, as a menu shaped like a chip. */}
                    <DropdownMenu dir={dir} modal={false}>
                        <DropdownMenuTrigger asChild>
                            <button type="button" aria-pressed={otherPicked} data-source-more="" className={cn(SOURCE_CHIP, "gap-1 px-2", otherPicked && OW_ON)}>
                                {otherPicked && sourceMark(source, "h-3.5 w-3.5").icon}
                                {otherPicked ? orderSourceName(source, t) : t("orderWindow.source.another")}
                                <ChevronDown aria-hidden="true" className="h-3.5 w-3.5 opacity-60" />
                            </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" sideOffset={6} className="z-[70] min-w-[180px] rounded-xl border-[var(--card-border)] bg-[var(--card-bg)] p-1 shadow-[0_18px_44px_-14px_rgba(40,30,15,0.28)]">
                            {OTHER_SOURCES.filter((s) => !RETIRED_SOURCES.includes(s) || s === source).map((s) => (
                                <DropdownMenuItem key={s} onSelect={() => updateFormData("source", s)} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] font-medium max-md:min-h-11 max-md:text-[15px]">
                                    <span className="flex h-6 w-6 items-center justify-center rounded-[7px] bg-violet-100 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300">{sourceMark(s, "h-3.5 w-3.5").icon}</span>
                                    <span className="flex-1">{orderSourceName(s, t)}</span>
                                    {source === s && <Check aria-hidden="true" className="h-4 w-4 text-violet-600 dark:text-violet-300" />}
                                </DropdownMenuItem>
                            ))}
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            </div>

            {/* Rarely touched: closed until asked for. */}
            <div className="border-t border-[var(--card-border)]">
                <button
                    type="button"
                    onClick={() => setShowMore((open) => !open)}
                    aria-expanded={moreOpen}
                    className={cn("flex w-full items-center gap-2 px-[18px] py-2.5 text-start transition-colors hover:bg-[var(--ow-tint)] max-md:min-h-[60px]", !moreOpen && "rounded-b-[18px]")}
                    data-order-window-more=""
                >
                    <span className="shrink-0 text-[12.5px] font-bold text-foreground/80 max-md:text-[16px]">{t("orderWindow.more.edit")}</span>
                    {!moreOpen && <bdi dir={dir} className="min-w-0 flex-1 truncate text-xs text-muted max-md:text-[14px]">{t("orderWindow.more.hint")}</bdi>}
                    <ChevronDown aria-hidden="true" className={cn("ms-auto h-4 w-4 shrink-0 text-muted transition-transform", moreOpen && "rotate-180")} />
                </button>
                {moreOpen && (
                    <div ref={revealOnOpen} className="flex flex-col gap-2.5 px-[18px] pb-3">
                        <div>
                            <span className={OW_LABEL}><Calendar className="h-3.5 w-3.5" />{t("orderDetail.orderDate")}</span>
                            {/* "now" is resolved on each interaction, so a form left open does not clamp against a stale clock. */}
                            <DateTimePicker
                                language={language}
                                value={valueOf("created_at") as string}
                                onChange={(isoString) => updateFormData("created_at", isoString)}
                                showTime={true}
                                maxDate="now"
                                className={cn(DATE_FIELD, orderDateError && "border-red-400")}
                            />
                            {orderDateError ? (
                                <p role="alert" className="mt-1 text-[11.5px] leading-snug text-red-600 max-md:text-[14px]"><bdi dir={dir}>{orderDateError}</bdi></p>
                            ) : (
                                <p className="mt-1 text-[11.5px] leading-snug text-muted max-md:text-[14px]"><bdi dir={dir}>{t("orderWindow.orderDateHint")}</bdi></p>
                            )}
                        </div>
                        <div className="grid grid-cols-2 gap-3 max-md:grid-cols-1">
                            <label className="block">
                                <span className={OW_LABEL}><Truck className="h-3.5 w-3.5" />{t("orderDetail.trackingNo")}</span>
                                <input
                                    value={(valueOf("delivery_order_id") || "") as string}
                                    onChange={(e) => updateFormData("delivery_order_id", e.target.value)}
                                    dir="ltr"
                                    placeholder={t("orderDetail.trackingPlaceholder")}
                                    className={cn(OW_FIELD, "font-mono")}
                                />
                            </label>
                            <label className="block">
                                <span className={OW_LABEL}>{t("orderDetail.provinceCode")}</span>
                                <span className="relative block">
                                    <select value={(valueOf("governorate_code") || "") as string} onChange={(e) => updateFormData("governorate_code", e.target.value)} className={cn(SELECT, "font-mono")}>
                                        <option value="">{t("orderDetail.noCode")}</option>
                                        {governorates.map((gov) => (
                                            <option key={gov.code} value={gov.code}>{gov.code} - {governorateName(gov, language)}</option>
                                        ))}
                                    </select>
                                    <SelectChevron />
                                </span>
                            </label>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
