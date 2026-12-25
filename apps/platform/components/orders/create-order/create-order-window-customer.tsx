"use client";

import { Ban, MapPin, Phone, User } from "lucide-react";
import { cn } from "@/lib/utils";
import { normalizeIraqiPhone } from "@/lib/order-utils";
import { VoiceMicButton } from "@/components/voice/voice-mic-button";
import { BlacklistFailedNote } from "../blacklist-failed-note";
import { OrderCustomerRiskPanel } from "../order-customer-risk-panel";
import { PrimeDistrictField } from "../prime-district-field";
import { OrderWindowGovernorate } from "../order-window/order-window-governorate";
import { FIELD_TONE, SectionTitle } from "../order-window/order-window-section";
import { OW_CARD, OW_FIELD, OW_LABEL } from "../order-window/ui";
import type { CreateOrderModel } from "./use-create-order-model";
import { describedByError, FieldError, invalidField } from "./field-error";
import { CreateOrderCredit } from "./create-order-credit";
import { PrimePhoneHint } from "./prime-phone-hint";
import { FillMark } from "./fill-effect";

const SECTION = "border-t border-[var(--card-border)] px-[18px] py-3 first:border-t-0";
/** A field the create button refused: red, and shaken once. */
const REFUSED = "field-error animate-shake border-red-400 focus:ring-red-200";

/**
 * The customer card of the New order window: phone and name side by side
 * (most orders come from a WhatsApp chat, so the number is there first),
 * then the governorate from the numbered list and the address. A shop order
 * has no address; the phone is optional there.
 */
export function CreateOrderWindowCustomer({ m }: { m: CreateOrderModel }) {
    const { t, orderType, formData, errors, updateField, setPrimeDistrict, phoneInput, getBlacklistEntry, onRetryBlacklist } = m;
    const delivery = orderType === "delivery";
    const normalizedPhone = normalizeIraqiPhone(formData.phone);
    const blacklisted = normalizedPhone && getBlacklistEntry ? getBlacklistEntry(normalizedPhone) : null;

    return (
        <section className={OW_CARD} data-create-order-customer="">
            <div className={cn(SECTION, "flex flex-col gap-2", FIELD_TONE.customer)}>
                <SectionTitle tone="customer" icon={<User />}>{t("orderWindow.rail.customer")}</SectionTitle>
                <div className="grid grid-cols-2 gap-3">
                    <div className="min-w-0">
                        <label htmlFor="create-order-phone" className={OW_LABEL}>
                            <Phone className="h-3.5 w-3.5" />
                            {t("orders.create.phone")}
                            {delivery ? <span className="text-red-500">*</span> : <span className="text-muted-foreground">{t("orders.create.optional")}</span>}
                        </label>
                        <div className="relative isolate">
                            <input
                                id="create-order-phone"
                                {...phoneInput}
                                onBlur={() => {
                                    // Only a changed number clears its error: leaving the
                                    // field as it was keeps "this number is a digit short".
                                    const normalized = normalizeIraqiPhone(formData.phone);
                                    if (normalized !== formData.phone) updateField("phone", normalized);
                                }}
                                placeholder="07XX XXX XXXX"
                                dir="ltr"
                                inputMode="tel"
                                autoComplete="tel"
                                data-error={!!errors.phone}
                                {...invalidField("phone", errors.phone)}
                                className={cn(OW_FIELD, "font-mono", errors.phone && REFUSED)}
                            />
                            <FillMark field="phone" />
                        </div>
                    </div>
                    <div className="min-w-0">
                        <label htmlFor="create-order-name" className={OW_LABEL}>
                            {t("orders.create.customerName")}
                            <span className="text-red-500">*</span>
                        </label>
                        <div className="relative isolate">
                            <input
                                id="create-order-name"
                                value={formData.customer_name}
                                onChange={(e) => updateField("customer_name", e.target.value)}
                                placeholder={t("orders.create.namePlaceholder")}
                                autoComplete="name"
                                data-error={!!errors.customer_name}
                                {...invalidField("customer_name", errors.customer_name)}
                                className={cn(OW_FIELD, "pr-10", errors.customer_name && REFUSED)}
                            />
                            <FillMark field="customer_name" />
                            <VoiceMicButton value={formData.customer_name} onValueChange={(next) => updateField("customer_name", next)} className="right-1 top-0.5" />
                        </div>
                    </div>
                </div>
                <FieldError field="phone" error={errors.phone} />
                <FieldError field="customer_name" error={errors.customer_name} />
                {!errors.phone && <PrimePhoneHint phone={formData.phone} delivery={delivery} />}
                {blacklisted && (
                    <div className="flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 px-3 py-2.5 text-xs dark:border-red-800 dark:bg-red-950/40">
                        <Ban className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                        <div className="space-y-0.5">
                            <p className="font-bold text-red-700 dark:text-red-400">{t("orders.create.blacklisted")}</p>
                            <p className="text-red-600/90 dark:text-red-400/80">{t("orders.create.reason", { reason: blacklisted.reason ?? "" })}</p>
                            {blacklisted.notes && <p className="text-red-500/80 dark:text-red-400/60">{blacklisted.notes}</p>}
                            {blacklisted.added_by && <p className="text-[11px] text-muted">{t("orders.create.addedBy", { name: blacklisted.added_by })}</p>}
                        </div>
                    </div>
                )}
                {onRetryBlacklist && <BlacklistFailedNote onRetry={onRetryBlacklist} />}
                <CreateOrderCredit m={m} />
                {/* A customer seen before: how their orders went. */}
                <OrderCustomerRiskPanel phone={formData.phone} />
            </div>

            {delivery && (
                <div className={cn(SECTION, "flex flex-col gap-2", FIELD_TONE.address)}>
                    {/* The governorate, and beside it its Prime area on a Prime-linked shop; alone it takes the row. */}
                    <div className="flex items-end gap-3">
                        <div className="relative isolate min-w-0 flex-1" data-error={!!errors.city}>
                            <SectionTitle tone="address" icon={<MapPin />} className="mb-1">
                                {t("orders.create.governorate")}
                                <span className="text-red-500">*</span>
                            </SectionTitle>
                            <div className={cn("rounded-xl", errors.city && "animate-shake ring-2 ring-red-300")}>
                                <OrderWindowGovernorate
                                    {...describedByError("city", errors.city)}
                                    value={formData.city ?? ""}
                                    onPick={(gov) => updateField("city", gov.nameAr)}
                                    placeholder={t("orders.create.pickGovernorate")}
                                    searchPlaceholder={t("orderWindow.governorate.search")}
                                    emptyText={t("orderWindow.governorate.none")}
                                />
                            </div>
                            <FillMark field="city" />
                        </div>
                        <PrimeDistrictField
                            compact
                            className="min-w-0 flex-1"
                            city={formData.city ?? ""}
                            address={formData.address_details ?? ""}
                            value={formData.prime_district}
                            onChange={setPrimeDistrict}
                        />
                    </div>
                    <FieldError field="city" error={errors.city} />

                    <label htmlFor="create-order-address" className={cn(OW_LABEL, "mb-0")}>
                        {t("orders.create.fullAddress")}
                        <span className="text-red-500">*</span>
                    </label>
                    <div className="relative isolate">
                        <textarea
                            id="create-order-address"
                            value={formData.address_details}
                            onChange={(e) => updateField("address_details", e.target.value)}
                            placeholder={t("orders.create.addressPlaceholder")}
                            rows={2}
                            data-error={!!errors.address_details}
                            {...invalidField("address_details", errors.address_details)}
                            className={cn(OW_FIELD, "h-auto resize-none py-2 pr-10 leading-snug", errors.address_details && REFUSED)}
                        />
                        <FillMark field="address_details" />
                        <VoiceMicButton value={formData.address_details ?? ""} onValueChange={(next) => updateField("address_details", next)} className="right-1.5 top-1.5" />
                    </div>
                    <FieldError field="address_details" error={errors.address_details} />
                </div>
            )}
        </section>
    );
}
