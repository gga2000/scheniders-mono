"use client";

import { ArrowUpDown, Calendar, CalendarClock, ChevronDown, Clock, Globe, MapPin, Phone, Truck, User, X } from "lucide-react";
import { DateTimePicker } from "@scheniders/ui/datetime-picker";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useGroupedPhoneInput } from "@/hooks/use-grouped-phone-input";
import { validatePhoneDetailed } from "@/lib/order-utils";
import { getGovernoratesInPickOrder, governorateName } from "@/lib/address-validator";
import { parseDeliverySlot } from "@/lib/orders/delivery-slot";
import { scheduleDayFromToday } from "@/lib/order-format-utils";
import { isWhatsAppSlot, swapPhones, type WhatsAppSlot } from "@/lib/whatsapp-contact";
import { cn } from "@/lib/utils";
import type { Order, OrderSource } from "@/types/order";
import { GovernorateOptions } from "../governorate-options";
import { PrimeDistrictField } from "../prime-district-field";
import { DeliverySlotPicker } from "../delivery-slot-picker";
import { DesignateWhatsAppButton, PICKABLE_SOURCES } from "../order-customer-card";
import type { OrderDetailsView } from "../order-details/use-order-details-model";
import { OW_CHIP_BTN, OW_FIELD, OW_LABEL } from "./ui";

const PANEL = "rounded-2xl bg-[var(--ow-soft)] px-4 py-3";
const SELECT = cn(OW_FIELD, "appearance-none pr-9");
const MINI_CHIP = cn(OW_CHIP_BTN, "h-5 rounded-md px-2 text-[11.5px]");
/** The shared date picker's trigger, dressed as a field of this window; its text stays on one line. */
const DATE_FIELD = "h-9 rounded-xl border-[var(--ow-line)] bg-[var(--card-bg)] hover:bg-[var(--card-bg)] [&>span]:truncate [&>span]:font-sans [&>span]:text-[12.5px] [&>span]:font-medium";

function SelectChevron() {
    return <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />;
}

/**
 * Right column of the order window while editing: the same facts as the
 * viewing rail, as fields. Customer and address in one panel, delivery in a
 * second. Nothing saves until «حفظ التعديلات».
 */
export function OrderWindowRailEdit({ m }: { m: OrderDetailsView }) {
    const { language } = useLanguage();
    const dir = useTextDir();
    const { order, formData, updateFormData, orderDateError, t } = m;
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

    const phoneField = (slot: WhatsAppSlot, input: ReturnType<typeof useGroupedPhoneInput>, number: string, error: string | null) => (
        <div className="flex items-center gap-2">
            <input
                {...input}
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

    return (
        <div className="flex flex-col gap-2.5" data-order-window-rail-edit="">
            <div className={cn(PANEL, "flex flex-col gap-2.5")}>
                <label className="block">
                    <span className={OW_LABEL}><User className="h-3.5 w-3.5" />{t("orderDetail.name")}</span>
                    <input value={(valueOf("customer_name") || "") as string} onChange={(e) => updateFormData("customer_name", e.target.value)} className={OW_FIELD} />
                </label>

                <div className="grid grid-cols-2 gap-3">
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

                <div className="grid grid-cols-2 gap-3">
                    <label className="block">
                        <span className={OW_LABEL}><MapPin className="h-3.5 w-3.5" />{t("orderDetail.province")}</span>
                        <span className="relative block">
                            <select
                                value={(valueOf("city") || "") as string}
                                onChange={(e) => {
                                    updateFormData("city", e.target.value);
                                    // Picking the governorate fills its code.
                                    const picked = governorates.find((g) => g.nameAr === e.target.value);
                                    if (picked) updateFormData("governorate_code", picked.code);
                                }}
                                className={SELECT}
                            >
                                <option value="" disabled>{t("orderDetail.selectProvince")}</option>
                                <GovernorateOptions />
                            </select>
                            <SelectChevron />
                        </span>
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

                <label className="block">
                    <span className={OW_LABEL}>{t("orderDetail.fullAddress")}</span>
                    <textarea
                        value={(valueOf("address_details") || "") as string}
                        onChange={(e) => updateFormData("address_details", e.target.value)}
                        rows={2}
                        className={cn(OW_FIELD, "h-auto resize-none py-2 leading-snug")}
                    />
                </label>

                <PrimeDistrictField
                    city={(valueOf("city") || "") as string}
                    address={(valueOf("address_details") || "") as string}
                    value={valueOf("prime_district")}
                    onChange={(district) => updateFormData("prime_district", district)}
                />
            </div>

            <div className={cn(PANEL, "flex flex-col gap-2.5")}>
                {/* The order date carries a time, so it gets the wider column. */}
                <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-3">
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
                    </div>
                    <div>
                        <span className={OW_LABEL}><CalendarClock className="h-3.5 w-3.5" />{t("orderDetail.scheduledFor")}</span>
                        <DateTimePicker
                            language={language}
                            value={scheduledDate ? `${scheduledDate}T00:00:00` : null}
                            onChange={(isoString) => updateFormData("scheduled_date", pickedDayKey(isoString))}
                            showTime={false}
                            minDate="now"
                            className={DATE_FIELD}
                        />
                    </div>
                </div>
                <div className="-mt-1.5 flex items-start justify-between gap-2">
                    {orderDateError ? (
                        <p role="alert" className="text-[11.5px] leading-snug text-red-600"><bdi dir={dir}>{orderDateError}</bdi></p>
                    ) : (
                        <p className="pt-0.5 text-[11.5px] leading-snug text-muted"><bdi dir={dir}>{t("orderWindow.orderDateHint")}</bdi></p>
                    )}
                    {/* Postpone in one press; the X takes the order off the schedule. */}
                    <span className="flex shrink-0 items-center gap-1">
                        <button type="button" onClick={() => updateFormData("scheduled_date", scheduleDayFromToday(1))} className={MINI_CHIP}>
                            {t("orderDetail.tomorrow")}
                        </button>
                        <button type="button" onClick={() => updateFormData("scheduled_date", scheduleDayFromToday(3))} className={MINI_CHIP}>
                            {t("orderDetail.inThreeDays")}
                        </button>
                        {scheduledDate && (
                            <button type="button" onClick={() => updateFormData("scheduled_date", null)} className={cn(MINI_CHIP, "w-5 justify-center px-0")} title={t("orderDetail.clearSchedule")} aria-label={t("orderDetail.clearSchedule")}>
                                <X className="h-3 w-3" />
                            </button>
                        )}
                    </span>
                </div>

                <div>
                    <span className={OW_LABEL}><Clock className="h-3.5 w-3.5" />{t("orderDetail.preferredDelivery")}</span>
                    <DeliverySlotPicker
                        value={parseDeliverySlot((formData.delivery_slot ?? order.delivery_slot) as string | undefined)}
                        onChange={(slot) => updateFormData("delivery_slot", slot ?? null)}
                    />
                </div>

                <div className="grid grid-cols-2 gap-3">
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
                        <span className={OW_LABEL}><Globe className="h-3.5 w-3.5" />{t("orderDetail.source")}</span>
                        <span className="relative block">
                            <select value={source} onChange={(e) => updateFormData("source", e.target.value)} className={SELECT}>
                                {(PICKABLE_SOURCES.includes(source) ? PICKABLE_SOURCES : [source, ...PICKABLE_SOURCES]).map((s) => (
                                    <option key={s} value={s}>{t(`reports.source.name.${s}`, s)}</option>
                                ))}
                            </select>
                            <SelectChevron />
                        </span>
                    </label>
                </div>
            </div>
        </div>
    );
}
