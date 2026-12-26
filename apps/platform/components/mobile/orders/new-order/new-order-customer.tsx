"use client";

import { Ban, ChevronDown, CircleCheck, HandCoins, Loader2, RotateCcw, ShieldAlert, TriangleAlert, UserPlus, UserRound } from "lucide-react";
import { useRef, useState, type KeyboardEvent } from "react";
import { governorateLabel } from "@scheniders/shared";
import { FieldError, invalidField } from "@/components/orders/create-order/field-error";
import { FillMark } from "@/components/orders/create-order/fill-effect";
import { PrimePhoneHint } from "@/components/orders/create-order/prime-phone-hint";
import type { CreateOrderModel } from "@/components/orders/create-order/use-create-order-model";
import { PrimeDistrictField } from "@/components/orders/prime-district-field";
import { VoiceMicButton } from "@/components/voice/voice-mic-button";
import { OrderSection } from "@/components/mobile/orders/open-order/parts";
import { PHONE_INPUT, PhoneField, PhoneFields } from "@/components/mobile/shell/phone-field";
import { PhoneNote } from "@/components/mobile/shell/phone-note";
import { useCustomerRecord } from "@/hooks/use-customer-record";
import { useLanguage } from "@/hooks/use-language";
import { codRiskKey, statusFlags, valueTierKey } from "@/lib/customer-reliability";
import { normalizeIraqiPhone } from "@/lib/order-utils";
import { cn, formatIQD } from "@/lib/utils";
import { NewOrderGovernorateSheet } from "./new-order-governorate-sheet";

const MIC = "-top-3 end-0";
const PHONE = cn(PHONE_INPUT, "text-[20px] tracking-wide tabular-nums rtl:text-right");

/** The phone's «next» key goes on to the next field instead of closing the keyboard. */
const onNext = (go: () => void) => (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    go();
};

/** Who gets it and where: the number first, as it comes in the chat, and under it what the shop knows of that customer. */
export function NewOrderCustomer({ m }: { m: CreateOrderModel }) {
    const { t, language, orderType, formData, errors, updateField, setPrimeDistrict, phoneInput, getBlacklistEntry, onRetryBlacklist, credit } = m;
    const delivery = orderType === "delivery";
    const name = useRef<HTMLInputElement>(null);
    const address = useRef<HTMLTextAreaElement>(null);
    const [picking, setPicking] = useState(false);
    const phone = normalizeIraqiPhone(formData.phone);
    const blacklisted = phone && getBlacklistEntry ? getBlacklistEntry(phone) : null;
    const optional = t("orders.create.optional");

    const pickGovernorate = () => {
        // The keyboard goes first, so the sheet has the whole screen.
        name.current?.blur();
        setPicking(true);
    };
    const afterName = () => {
        if (!delivery) name.current?.blur();
        else if (formData.city) address.current?.focus();
        else pickGovernorate();
    };

    return (
        <OrderSection title={t("orderWindow.rail.customer")} className="px-3 [&>header]:px-2">
            <PhoneFields>
                <PhoneField htmlFor="create-order-phone" label={t("orders.create.phone")} aside={!delivery && optional} refused={Boolean(errors.phone)} note={errors.phone ? <FieldError field="phone" error={errors.phone} className="text-red-700 dark:text-red-300" /> : <PrimePhoneHint phone={formData.phone} delivery={delivery} />}>
                    <input
                        id="create-order-phone"
                        {...phoneInput}
                        onBlur={() => {
                            // Only a changed number clears its error: leaving the
                            // field as it was keeps "this number is a digit short".
                            const normalized = normalizeIraqiPhone(formData.phone);
                            if (normalized !== formData.phone) updateField("phone", normalized);
                        }}
                        onKeyDown={onNext(() => name.current?.focus())}
                        placeholder="07XX XXX XXXX"
                        dir="ltr"
                        inputMode="tel"
                        autoComplete="off"
                        enterKeyHint="next"
                        {...invalidField("phone", errors.phone)}
                        className={PHONE}
                    />
                    <FillMark field="phone" />
                </PhoneField>
                <PhoneField htmlFor="create-order-name" label={t("orders.create.customerName")} refused={Boolean(errors.customer_name)} note={<FieldError field="customer_name" error={errors.customer_name} className="text-red-700 dark:text-red-300" />}>
                    <input
                        ref={name}
                        id="create-order-name"
                        value={formData.customer_name}
                        onChange={(event) => updateField("customer_name", event.target.value)}
                        onKeyDown={onNext(afterName)}
                        placeholder={t("orders.create.namePlaceholder")}
                        autoComplete="off"
                        enterKeyHint={delivery ? "next" : "done"}
                        {...invalidField("customer_name", errors.customer_name)}
                        className={cn(PHONE_INPUT, "pe-12")}
                    />
                    <FillMark field="customer_name" />
                    <VoiceMicButton value={formData.customer_name} onValueChange={(next) => updateField("customer_name", next)} className={MIC} />
                </PhoneField>
                {delivery && (
                    <>
                        <PhoneField label={t("orders.create.governorate")} refused={Boolean(errors.city)} note={<FieldError field="city" error={errors.city} className="text-red-700 dark:text-red-300" />}>
                            {/* The button covers the row, its name included. */}
                            <button type="button" data-fill-target onClick={pickGovernorate} aria-haspopup="dialog" aria-label={t("orders.create.governorate")} className={cn(PHONE_INPUT, "flex items-center justify-between gap-2 text-start after:absolute after:-inset-x-2.5 after:-top-8 after:bottom-0", !formData.city && "font-medium text-[var(--foreground-muted)]")} data-testid="phone-order-governorate">
                                <span className="truncate">{formData.city ? governorateLabel(formData.city, language) : t("orders.create.pickGovernorate")}</span>
                                <ChevronDown className="me-1.5 h-5 w-5 shrink-0 text-[var(--foreground-muted)]" aria-hidden="true" />
                            </button>
                            <FillMark field="city" />
                        </PhoneField>
                        <PhoneField htmlFor="create-order-address" label={t("orders.create.fullAddress")} refused={Boolean(errors.address_details)} note={<FieldError field="address_details" error={errors.address_details} className="text-red-700 dark:text-red-300" />}>
                            <textarea
                                ref={address}
                                id="create-order-address"
                                value={formData.address_details}
                                onChange={(event) => updateField("address_details", event.target.value)}
                                placeholder={t("orders.create.addressPlaceholder")}
                                rows={2}
                                {...invalidField("address_details", errors.address_details)}
                                className={cn(PHONE_INPUT, "field-sizing-content max-h-40 min-h-[62px] pe-12")}
                            />
                            <FillMark field="address_details" />
                            <VoiceMicButton value={formData.address_details ?? ""} onValueChange={(next) => updateField("address_details", next)} className={MIC} />
                        </PhoneField>
                    </>
                )}
            </PhoneFields>

            <div className="mt-2.5 space-y-2 empty:hidden">
                {blacklisted && (
                    <PhoneNote
                        alert
                        icon={Ban}
                        tone="danger"
                        title={t("orders.create.blacklisted")}
                        text={[blacklisted.reason && t("orders.create.reason", { reason: blacklisted.reason }), blacklisted.notes, blacklisted.added_by && t("orders.create.addedBy", { name: blacklisted.added_by })].filter(Boolean).map((line) => <span key={line} className="block">{line}</span>)}
                    />
                )}
                {onRetryBlacklist && <PhoneNote icon={TriangleAlert} tone="warn" title={t("orders.blacklist.loadFailed")} action={{ label: t("phone.home.retry"), onClick: onRetryBlacklist }} />}
                {credit.left > 0 && (
                    <PhoneNote
                        icon={HandCoins}
                        tone="gold"
                        title={<bdi>{t("credit.order.line", { amount: formatIQD(credit.left) })}</bdi>}
                        text={t(credit.skipped ? "credit.order.off" : "credit.order.on")}
                        action={{ label: t(credit.skipped ? "credit.order.use" : "credit.order.skip"), onClick: credit.toggle }}
                        data-testid="phone-order-credit"
                    />
                )}
                <CustomerRecord phone={formData.phone} />
                {delivery && <PrimeDistrictField city={formData.city ?? ""} address={formData.address_details ?? ""} value={formData.prime_district} onChange={setPrimeDistrict} />}
            </div>

            {delivery && <NewOrderGovernorateSheet m={m} open={picking} onClose={() => setPicking(false)} next={address} />}
        </OrderSection>
    );
}

const RECORD_LOOK = {
    clean: { icon: CircleCheck, tone: "calm" },
    caution: { icon: ShieldAlert, tone: "warn" },
    high: { icon: ShieldAlert, tone: "danger" },
    blocked: { icon: Ban, tone: "danger" },
} as const;

/** How this customer's earlier orders went, once the number is whole: read before cash on delivery goes to someone who refuses parcels. */
function CustomerRecord({ phone }: { phone: string }) {
    const { t } = useLanguage();
    const found = useCustomerRecord(phone);
    if (found.state === "waiting") return null;
    if (found.state === "checking") {
        return <p className="flex min-h-[60px] items-center gap-3 px-4 text-[15px] font-medium text-[var(--foreground-muted)]"><Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />{t("orders.cod.checking")}</p>;
    }
    if (found.state === "failed") return <PhoneNote icon={RotateCcw} title={t("orders.cod.checkFailed")} action={{ label: t("phone.home.retry"), onClick: found.retry }} />;
    if (found.state === "new") return <PhoneNote icon={UserPlus} title={t("orders.cod.newCustomer")} data-testid="phone-order-customer" />;

    const { record, receivedPercent } = found;
    const level = record.is_blacklisted ? "blocked" : record.risk_level;
    const look = RECORD_LOOK[level];
    const flags = statusFlags(record);
    return (
        <PhoneNote
            icon={level === "clean" ? UserRound : look.icon}
            tone={look.tone}
            title={<><bdi>{t(valueTierKey(record.value_tier))}</bdi> · {t("orders.card.ordersCount", { count: record.total_orders })} · {t("phone.newOrder.received", { percent: receivedPercent })}</>}
            text={
                <>
                    {level !== "clean" && <span className="block font-bold text-foreground">{t(codRiskKey(level))}</span>}
                    {flags.length > 0 && flags.map(({ key, count, i18nKey }) => `${t(i18nKey)} ${count}`).join(" · ")}
                </>
            }
            data-testid="phone-order-customer"
        />
    );
}
