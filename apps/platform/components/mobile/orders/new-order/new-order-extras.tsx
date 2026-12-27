"use client";

import { CalendarDays, Check, Clock, FileText, Gift, Hash, Loader2, Phone, Plus, TriangleAlert, Users, type LucideIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { FillMark, type FillField } from "@/components/orders/create-order/fill-effect";
import { ORDER_SOURCES, type CreateOrderModel } from "@/components/orders/create-order/use-create-order-model";
import { DeliverySlotPicker } from "@/components/orders/delivery-slot-picker";
import { VoiceMicButton } from "@/components/voice/voice-mic-button";
import { OrderSection } from "@/components/mobile/orders/open-order/parts";
import { PHONE_INPUT, PhoneField, PhoneFields } from "@/components/mobile/shell/phone-field";
import { PhonePills } from "@/components/mobile/shell/phone-pills";
import { isPrepaid } from "@/lib/order-money";
import { normalizeIraqiPhone } from "@/lib/order-utils";
import { cn } from "@/lib/utils";
import { NewOrderDate } from "./new-order-date";

type Extra = "phone" | "slot" | "notes" | "internal" | "number" | "date";

/** Where the order came from, then the fields few orders need: a button each, and a field only once it is asked for or already holds something. */
export function NewOrderExtras({ m }: { m: CreateOrderModel }) {
    const { t, orderType, formData, errors, updateField, secondaryPhoneInput, customCreatedAt, isCheckingId, orderIdStatus, handleOrderIdChange } = m;
    const [asked, setAsked] = useState<ReadonlySet<Extra>>(new Set());
    const delivery = orderType === "delivery";
    const isTake = orderType === "take";

    const extras: { id: Extra; icon: LucideIcon; label: string; has: boolean; field: ReactNode }[] = [
        {
            id: "notes",
            icon: FileText,
            label: t("phone.newOrder.invoiceNote"),
            has: Boolean(formData.notes),
            field: <NoteField key="notes" id="create-order-notes" field="notes" label={t("phone.newOrder.invoiceNote")} value={formData.notes ?? ""} placeholder={t("orders.create.orderNotesPlaceholder")} onChange={(next) => updateField("notes", next)} />,
        },
        ...(isTake ? [] : [
            {
                id: "internal" as const,
                icon: Users,
                label: t("phone.newOrder.teamNote"),
                has: Boolean(formData.internal_notes),
                field: <NoteField key="internal" id="create-order-internal" field="internal_notes" label={t("phone.newOrder.teamNote")} value={formData.internal_notes ?? ""} placeholder={t("orders.create.internalNotesPlaceholder")} onChange={(next) => updateField("internal_notes", next)} />,
            },
            {
                id: "phone" as const,
                icon: Phone,
                label: t("orders.create.secondPhone"),
                has: Boolean(formData.secondary_phone || errors.secondary_phone),
                field: (
                    // Its error is a warning: a voice or photo fill heard a second number that is not an Iraqi mobile, and it is optional.
                    <PhoneField key="phone" htmlFor="create-order-phone-2" label={t("orders.create.secondPhone")} note={errors.secondary_phone && <span className="flex items-center gap-1.5 text-amber-800 dark:text-amber-300"><TriangleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />{errors.secondary_phone}</span>}>
                        <input
                            id="create-order-phone-2"
                            {...secondaryPhoneInput}
                            onBlur={() => {
                                const typed = formData.secondary_phone ?? "";
                                const normalized = normalizeIraqiPhone(typed);
                                if (normalized !== typed) updateField("secondary_phone", normalized);
                            }}
                            placeholder="07XX XXX XXXX"
                            dir="ltr"
                            inputMode="tel"
                            autoComplete="off"
                            enterKeyHint="done"
                            className={cn(PHONE_INPUT, "text-[20px] tracking-wide tabular-nums rtl:text-right")}
                        />
                        <FillMark field="secondary_phone" />
                    </PhoneField>
                ),
            },
            ...(delivery ? [{
                id: "slot" as const,
                icon: Clock,
                label: t("orders.slot.label"),
                has: Boolean(formData.delivery_slot),
                field: (
                    <PhoneField key="slot" label={t("orders.slot.label")}>
                        <div className="px-1.5 pb-3 pt-1.5"><DeliverySlotPicker value={formData.delivery_slot} onChange={(slot) => updateField("delivery_slot", slot)} /></div>
                        <FillMark field="delivery_slot" />
                    </PhoneField>
                ),
            }] : []),
        ]),
        {
            id: "date",
            icon: CalendarDays,
            label: t("orders.create.date.label"),
            has: new Date(customCreatedAt).toDateString() !== new Date().toDateString(),
            field: <NewOrderDate key="date" m={m} />,
        },
        ...(isTake ? [] : [{
            id: "number" as const,
            icon: Hash,
            label: t("phone.newOrder.number"),
            has: Boolean(formData.order_id),
            field: (
                <PhoneField key="number" htmlFor="create-order-id" label={t("phone.newOrder.number")} refused={orderIdStatus === "exists"} note={orderIdStatus === "exists" && <span className="text-red-700 dark:text-red-300">{t("orders.create.exists")}</span>}>
                    <input id="create-order-id" value={formData.order_id ?? ""} onChange={(event) => handleOrderIdChange(event.target.value)} placeholder={t("orders.create.auto")} dir="ltr" autoComplete="off" autoCapitalize="characters" enterKeyHint="done" className={cn(PHONE_INPUT, "pe-12 tabular-nums rtl:text-right")} />
                    <span aria-hidden="true" className="absolute -top-1 end-2 grid h-8 w-8 place-items-center [&_svg]:h-5 [&_svg]:w-5">
                        {isCheckingId ? <Loader2 className="animate-spin text-[var(--foreground-muted)]" /> : formData.order_id && orderIdStatus === "available" ? <Check className="text-green-700 dark:text-green-300" /> : null}
                    </span>
                </PhoneField>
            ),
        }]),
    ];
    const shown = extras.filter(({ id, has }) => has || asked.has(id));
    const offered = extras.filter((extra) => !shown.includes(extra));
    const gift = formData.is_gift ?? false;

    return (
        <>
            {!isTake && (
                <OrderSection title={t("orderWindow.rail.source")} className="px-3 [&>header]:px-2">
                    <div className="relative isolate -mx-3">
                        <PhonePills
                            on="sheet"
                            className="px-3 pt-0"
                            pills={ORDER_SOURCES.map((source) => ({ id: source.id, label: t(source.labelKey), icon: <source.icon className="h-[18px] w-[18px]" />, count: null, on: formData.source === source.id, pick: () => updateField("source", source.id) }))}
                        />
                        <FillMark field="source" />
                    </div>
                </OrderSection>
            )}
            <OrderSection title={t("phone.newOrder.optional")} className="px-3 [&>header]:px-2" data-testid="phone-order-extras">
                {shown.length > 0 && <PhoneFields className="mb-3">{shown.map(({ field }) => field)}</PhoneFields>}
                <div className="flex flex-wrap gap-2">
                    {delivery && (
                        <button type="button" aria-pressed={gift} onClick={() => updateField("is_gift", !gift)} data-extra="gift" className={cn(CHIP, gift ? "bg-foreground text-background" : "bg-foreground/[0.06] text-foreground")}>
                            <Gift aria-hidden="true" />
                            {t("orders.gift.label")}
                            {gift ? <Check aria-hidden="true" /> : <Plus aria-hidden="true" className="opacity-50" />}
                        </button>
                    )}
                    {offered.map(({ id, icon: Icon, label }) => (
                        <button key={id} type="button" onClick={() => setAsked((before) => new Set(before).add(id))} data-extra={id} className={cn(CHIP, "bg-foreground/[0.06] text-foreground")}>
                            <Icon aria-hidden="true" />
                            {label}
                            <Plus aria-hidden="true" className="opacity-50" />
                        </button>
                    ))}
                </div>
                {delivery && gift && !isPrepaid(formData.payment_status) && <p className="px-2 pt-2.5 text-[14px] font-medium leading-snug text-amber-800 dark:text-amber-300">{t("orders.gift.codHint")}</p>}
            </OrderSection>
        </>
    );
}

const CHIP = "flex h-11 items-center gap-2 rounded-full pe-3.5 ps-4 text-[15px] font-bold active:scale-[0.97] [&_svg]:h-[18px] [&_svg]:w-[18px]";

interface NoteFieldProps {
    id: string;
    field: Extract<FillField, "notes" | "internal_notes">;
    label: string;
    value: string;
    placeholder: string;
    onChange: (next: string) => void;
}

function NoteField({ id, field, label, value, placeholder, onChange }: NoteFieldProps) {
    return (
        <PhoneField htmlFor={id} label={label}>
            <textarea id={id} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} rows={2} className={cn(PHONE_INPUT, "field-sizing-content max-h-40 min-h-[62px] pe-12 font-semibold")} />
            <FillMark field={field} />
            <VoiceMicButton value={value} onValueChange={onChange} className="-top-3 end-0" />
        </PhoneField>
    );
}
