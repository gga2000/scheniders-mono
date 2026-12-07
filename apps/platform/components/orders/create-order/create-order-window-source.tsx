"use client";

import { useState } from "react";
import { AlertTriangle, Check, ChevronDown, Clock, FileText, Hash, Megaphone, Phone } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@scheniders/ui/dropdown-menu";
import { useTextDir } from "@/hooks/use-language";
import { normalizeIraqiPhone } from "@/lib/order-utils";
import { cn } from "@/lib/utils";
import { VoiceMicButton } from "@/components/voice/voice-mic-button";
import { DeliverySlotPicker } from "../delivery-slot-picker";
import { FIELD_TONE, SectionTitle } from "../order-window/order-window-section";
import { OW_CARD, OW_CHIP_BTN, OW_FIELD, OW_LABEL, OW_ON, revealOnOpen } from "../order-window/ui";
import { ORDER_SOURCES, type CreateOrderModel } from "./use-create-order-model";
import { FillMark } from "./fill-effect";

const SOURCE_CHIP = cn(OW_CHIP_BTN, "h-[30px] rounded-[10px] px-2");
/** The sources picked most; the rest of the list sits in the «مصدر ثاني» menu. */
const MAIN_SOURCES = ORDER_SOURCES.filter((source) => ["whatsapp", "meta", "tiktok"].includes(source.id));
const OTHER_SOURCES = ORDER_SOURCES.filter((source) => !MAIN_SOURCES.includes(source));

/**
 * Where the order came from (WhatsApp is picked already: most typed orders
 * come from there), then the fields few orders need, closed behind
 * «حقول أكثر»: the order number, a second phone, a delivery time and the
 * team's own note. They open by themselves when one of them holds something.
 */
export function CreateOrderWindowSource({ m }: { m: CreateOrderModel }) {
    const dir = useTextDir();
    const { t, orderType, formData, errors, updateField, secondaryPhoneInput, orderIdStatus, isCheckingId, handleOrderIdChange } = m;
    const [showMore, setShowMore] = useState(false);
    const holdsSomething = Boolean(
        formData.order_id || formData.secondary_phone || formData.delivery_slot || formData.internal_notes || errors.secondary_phone,
    );
    const moreOpen = showMore || holdsSomething;
    const delivery = orderType === "delivery";
    const other = OTHER_SOURCES.find((source) => source.id === formData.source);

    return (
        <section className={OW_CARD} data-create-order-source="">
            <div className="px-[18px] py-3">
                <SectionTitle tone="source" icon={<Megaphone />} className="mb-1.5">{t("orderWindow.rail.source")}</SectionTitle>
                <div role="group" aria-label={t("orderWindow.rail.source")} className="relative isolate flex flex-wrap items-center gap-1">
                    {MAIN_SOURCES.map((source) => (
                        <button
                            key={source.id}
                            type="button"
                            aria-pressed={formData.source === source.id}
                            onClick={() => updateField("source", source.id)}
                            className={cn(SOURCE_CHIP, formData.source === source.id && OW_ON)}
                        >
                            <source.icon className="h-3.5 w-3.5" />
                            {t(source.labelKey)}
                        </button>
                    ))}
                    {/* The rest of the list, as a menu shaped like a chip. */}
                    <DropdownMenu dir={dir} modal={false}>
                        <DropdownMenuTrigger asChild>
                            <button type="button" aria-pressed={Boolean(other)} className={cn(SOURCE_CHIP, "gap-1", other && OW_ON)}>
                                {other && <other.icon className="h-3.5 w-3.5" />}
                                {other ? t(other.labelKey) : t("orderWindow.source.another")}
                                <ChevronDown aria-hidden="true" className="h-3.5 w-3.5 opacity-60" />
                            </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" sideOffset={6} className="z-[70] min-w-[180px] rounded-xl border-[var(--card-border)] bg-[var(--card-bg)] p-1 shadow-[0_18px_44px_-14px_rgba(40,30,15,0.28)]">
                            {OTHER_SOURCES.map((source) => (
                                <DropdownMenuItem key={source.id} onSelect={() => updateField("source", source.id)} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] font-medium">
                                    <span className="flex h-6 w-6 items-center justify-center rounded-[7px] bg-violet-100 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300"><source.icon className="h-3.5 w-3.5" /></span>
                                    <span className="flex-1">{t(source.labelKey)}</span>
                                    {formData.source === source.id && <Check aria-hidden="true" className="h-4 w-4 text-violet-600 dark:text-violet-300" />}
                                </DropdownMenuItem>
                            ))}
                        </DropdownMenuContent>
                    </DropdownMenu>
                    <FillMark field="source" />
                </div>
            </div>

            {/* Rarely needed: closed until asked for, or until one of them holds something. */}
            <div className="border-t border-[var(--card-border)]">
                <button
                    type="button"
                    onClick={() => setShowMore((open) => !open)}
                    aria-expanded={moreOpen}
                    disabled={holdsSomething}
                    className={cn("flex w-full items-center gap-2 px-[18px] py-2.5 text-left transition-colors hover:bg-[var(--ow-tint)] disabled:cursor-default disabled:hover:bg-transparent", !moreOpen && "rounded-b-[18px]")}
                    data-create-order-more=""
                >
                    <span className="shrink-0 text-[12.5px] font-bold text-foreground/80">{t("orderWindow.more.edit")}</span>
                    {!moreOpen && <bdi dir={dir} className="min-w-0 flex-1 truncate text-xs text-muted">{t(delivery ? "orders.create.win.moreHint" : "orders.create.win.moreHintShop")}</bdi>}
                    <ChevronDown aria-hidden="true" className={cn("ml-auto h-4 w-4 shrink-0 text-muted transition-transform", moreOpen && "rotate-180")} />
                </button>
                {moreOpen && (
                    <div ref={revealOnOpen} className={cn("flex flex-col gap-2.5 px-[18px] pb-3", FIELD_TONE.customer)}>
                        <div className="grid grid-cols-2 gap-3">
                            <div className="min-w-0">
                                <label htmlFor="create-order-id" className={OW_LABEL}><Hash className="h-3.5 w-3.5" />{t("orders.create.orderIdOptional")}</label>
                                <div className="relative">
                                    <input
                                        id="create-order-id"
                                        value={formData.order_id || ""}
                                        onChange={(e) => handleOrderIdChange(e.target.value)}
                                        placeholder={t("orders.create.auto")}
                                        dir="ltr"
                                        className={cn(
                                            OW_FIELD, "pr-8 font-mono",
                                            orderIdStatus === "exists" && "border-red-400 bg-red-50 dark:bg-red-950/30",
                                            orderIdStatus === "available" && "border-green-400",
                                        )}
                                    />
                                    {formData.order_id && (
                                        <span className="absolute right-3 top-1/2 -translate-y-1/2">
                                            {isCheckingId ? (
                                                <span className="block h-3.5 w-3.5 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" />
                                            ) : orderIdStatus === "available" ? (
                                                <Check className="h-3.5 w-3.5 text-green-600" />
                                            ) : orderIdStatus === "exists" ? (
                                                <AlertTriangle className="h-3.5 w-3.5 text-red-600" />
                                            ) : null}
                                        </span>
                                    )}
                                </div>
                                {orderIdStatus === "exists" && <p className="mt-1 text-[11px] text-red-500">{t("orders.create.exists")}</p>}
                            </div>
                            <div className="min-w-0">
                                <label htmlFor="create-order-phone-2" className={OW_LABEL}><Phone className="h-3.5 w-3.5" />{t("orders.create.secondPhone")}</label>
                                <div className="relative isolate">
                                    <input
                                        id="create-order-phone-2"
                                        {...secondaryPhoneInput}
                                        onBlur={() => {
                                            const normalized = normalizeIraqiPhone(formData.secondary_phone ?? "");
                                            if (normalized !== (formData.secondary_phone ?? "")) updateField("secondary_phone", normalized);
                                        }}
                                        placeholder="07XX XXX XXXX"
                                        dir="ltr"
                                        inputMode="tel"
                                        autoComplete="tel"
                                        className={cn(OW_FIELD, "font-mono", errors.secondary_phone && "border-amber-400")}
                                    />
                                    <FillMark field="secondary_phone" />
                                </div>
                            </div>
                        </div>
                        {/* Set only by a voice or screenshot fill whose second number is not
                            an Iraqi mobile: a warning, since the second number is optional. */}
                        {errors.secondary_phone && (
                            <p className="flex items-center gap-1 text-[11px] font-semibold text-[#8A4B00] dark:text-amber-300">
                                <AlertTriangle aria-hidden="true" className="h-3 w-3 shrink-0" />
                                <bdi dir={dir}>{errors.secondary_phone}</bdi>
                            </p>
                        )}
                        {delivery && (
                            <div className="relative isolate">
                                <span className={OW_LABEL}><Clock className="h-3.5 w-3.5" />{t("orderDetail.preferredDelivery")}</span>
                                <DeliverySlotPicker value={formData.delivery_slot} onChange={(slot) => updateField("delivery_slot", slot)} />
                                <FillMark field="delivery_slot" />
                            </div>
                        )}
                        <div>
                            <label htmlFor="create-order-internal" className={OW_LABEL}>
                                <FileText className="h-3.5 w-3.5" />
                                {t("orders.create.internalNotes")}
                                <span className="text-muted-foreground">{t("orders.create.staffOnly")}</span>
                            </label>
                            <div className="relative isolate">
                                <textarea
                                    id="create-order-internal"
                                    value={formData.internal_notes || ""}
                                    onChange={(e) => updateField("internal_notes", e.target.value)}
                                    placeholder={t("orders.create.internalNotesPlaceholder")}
                                    rows={2}
                                    className={cn(OW_FIELD, "h-auto resize-none py-2 pr-10 leading-snug")}
                                />
                                <FillMark field="internal_notes" />
                                <VoiceMicButton value={formData.internal_notes || ""} onValueChange={(next) => updateField("internal_notes", next)} className="right-1.5 top-1.5" />
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </section>
    );
}
