"use client";

import { useState, type ReactNode } from "react";
import { SaveMark } from "@scheniders/ui/save-mark";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { RULE_ICONS, WARNING_ICONS } from "@/components/settings/label-mark-icons";
import { SettingsPreviewPane, SettingsWithPreview } from "@/components/settings/settings-preview";
import { labelBrandFromSettings, labelRuleKind, labelWarningsFromSettings, useLabelLogo } from "@/hooks/use-label-brand";
import { useLanguage } from "@/hooks/use-language";
import { usePrimeConnection } from "@/hooks/use-prime-link";
import { useStoreSnapshot } from "@/hooks/use-settings-attention";
import { readSetting, useSettings, type SettingValue } from "@/hooks/use-settings";
import { toast } from "@/hooks/use-toast";
import {
    LABEL_MAX_WARNINGS,
    LABEL_RULE_KINDS,
    LABEL_RULES,
    LABEL_TEXT_LIMITS,
    LABEL_WARNING_KEYS,
    type LabelRuleKind,
    type LabelWarningKey,
} from "@/lib/dispatch-label";
import { settingsHref } from "@/lib/settings-sections";
import { SETTINGS_SAMPLE_ORDER } from "@/lib/settings-sample-order";
import { LABEL_PREVIEW_PX, shippingLabelsDocument, type LabelBrand } from "@/lib/shipping-labels";
import { cn } from "@/lib/utils";


const INPUT =
    "w-full rounded-xl border border-(--card-border) bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-(--ink) focus:outline-none";

/**
 * What the shipping label carries beyond the order: the shop's line (name,
 * support number, logo), up to three tape warnings, the parcel rule box in the
 * shop's words and its note to customers. These are the only print settings
 * the label reads (useLabelBrand).
 */
export function PrintingSettings() {
    const { settings, updateSetting, loading } = useSettings();
    const { t } = useLanguage();
    const prime = usePrimeConnection();
    const store = useStoreSnapshot();
    const logoUrl = store.data?.logoUrl ?? null;
    const logo = useLabelLogo(logoUrl);
    // The fields as edited; null = nothing changed, so they show what is saved.
    const [draft, setDraft] = useState<SettingValue<"print_settings"> | null>(null);
    const [isSaving, setIsSaving] = useState(false);
    const [saves, setSaves] = useState(0);
    const printSettings = draft ?? readSetting(settings, "print_settings");
    const change = (patch: Partial<SettingValue<"print_settings">>) => setDraft({ ...printSettings, ...patch });

    const handleSave = async () => {
        setIsSaving(true);
        const result = await updateSetting("print_settings", printSettings);
        setIsSaving(false);
        if (result.success) {
            setDraft(null);
            setSaves((n) => n + 1);
            toast.success(t("settings.print.saved"));
        } else toast.error(t("settings.print.saveFailed"), result.error);
    };

    if (loading) {
        return (
            <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                <bdi>{t("common.loading")}</bdi>
            </div>
        );
    }

    const noOpen = printSettings.no_open_warning === true;
    const shopLogo = printSettings.shop_logo === true;
    const shopLine = printSettings.shop_line !== false;
    const shopPhone = printSettings.shop_phone !== false;
    const packingSlip = printSettings.packing_slip !== false;
    const warnings = labelWarningsFromSettings(printSettings);
    const ruleKind = labelRuleKind(printSettings);
    const rulePreset = LABEL_RULES[ruleKind];
    const brand = labelBrandFromSettings(printSettings, { primeLinked: prime.connected, shopLogo: logo.data ?? null, store: store.data ?? null });
    const toggleWarning = (key: LabelWarningKey) => {
        const next = warnings.includes(key)
            ? warnings.filter((k) => k !== key)
            : warnings.length >= LABEL_MAX_WARNINGS
              ? warnings
              : [...warnings, key];
        // The old switch is kept in step, so anything that still reads it agrees with the tape.
        change({ label_warnings: next, fragile_warning: next.includes("glass") });
    };
    // A new rule starts from its own words.
    const pickRule = (kind: LabelRuleKind) => change({ no_open_kind: kind, no_open_text: undefined, no_open_subtext: undefined });
    const logoHint = !logoUrl
        ? t("settings.print.shopLogoNone")
        : logo.isError
          ? t("settings.print.shopLogoUnreadable")
          : t("settings.print.shopLogoHint");

    return (
        <div className="space-y-4">
            <div>
                <h2 className="text-2xl font-bold tracking-tight text-foreground">{t("settings.print.label")}</h2>
                <p className="text-sm text-muted-foreground"><bdi>{t("settings.print.subtitle")}</bdi></p>
            </div>

            <SettingsWithPreview
                preview={
                    <SettingsPreviewPane
                        title={t("settings.preview.courier")}
                        hint={t("settings.preview.live")}
                        caption={t("settings.preview.labelCaption")}
                    >
                        <LabelPreview brand={brand} />
                    </SettingsPreviewPane>
                }
            >
                <div className="pastel-card p-2">
                    <LabelSwitch
                        id="print-shop-line"
                        focus="label-shop-line"
                        label={t("settings.print.shopLine")}
                        hint={t("settings.print.shopLineHint")}
                        checked={shopLine}
                        onToggle={() => change({ shop_line: !shopLine })}
                    />
                    {shopLine && (
                        <div className="grid items-end gap-3 px-4 pb-3 sm:grid-cols-2">
                            <LabelSwitch
                                id="print-shop-phone"
                                focus="label-shop-phone"
                                label={t("settings.print.shopPhone")}
                                hint={t("settings.print.shopPhoneHint")}
                                checked={shopPhone}
                                onToggle={() => change({ shop_phone: !shopPhone })}
                                compact
                            />
                            {shopPhone && (
                                <TextField
                                    id="print-shop-phone-number"
                                    label={t("settings.print.shopPhoneNumber")}
                                    value={printSettings.shop_phone_number ?? ""}
                                    placeholder={store.data?.whatsappNumber || t("settings.print.shopPhoneNumberPlaceholder")}
                                    maxLength={20}
                                    dir="ltr"
                                    onChange={(value) => change({ shop_phone_number: value })}
                                />
                            )}
                        </div>
                    )}
                    <Divider />
                    <LabelSwitch
                        id="print-shop-logo"
                        focus="label-shop-logo"
                        label={t("settings.print.shopLogo")}
                        hint={logoHint}
                        checked={shopLogo && Boolean(logoUrl)}
                        disabled={!logoUrl}
                        onToggle={() => change({ shop_logo: !shopLogo })}
                    >
                        {!logoUrl && (
                            <Link href={settingsHref("business")} className="text-xs font-semibold text-foreground underline underline-offset-2">
                                <bdi>{t("settings.print.shopLogoAdd")}</bdi>
                            </Link>
                        )}
                    </LabelSwitch>
                    <Divider />
                    <div data-setting="label-fragile" className="space-y-2.5 px-4 py-3">
                        <div>
                            <p id="print-warnings" className="text-sm font-semibold text-foreground"><bdi>{t("settings.print.fragileWarning")}</bdi></p>
                            <p className="text-xs text-muted-foreground">
                                <bdi>{warnings.length >= LABEL_MAX_WARNINGS ? t("settings.print.warningsFull") : t("settings.print.fragileWarningHint")}</bdi>
                            </p>
                        </div>
                        <div role="group" aria-labelledby="print-warnings" className="flex flex-wrap gap-1.5">
                            {LABEL_WARNING_KEYS.map((key) => {
                                const Icon = WARNING_ICONS[key];
                                const on = warnings.includes(key);
                                const place = warnings.indexOf(key) + 1;
                                return (
                                    <button
                                        key={key}
                                        type="button"
                                        aria-pressed={on}
                                        disabled={!on && warnings.length >= LABEL_MAX_WARNINGS}
                                        onClick={() => toggleWarning(key)}
                                        className={cn(
                                            "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40",
                                            on ? "border-(--ink) bg-(--ink) text-white" : "border-(--card-border) bg-background text-foreground hover:border-(--ink)",
                                        )}
                                    >
                                        {on && <span className="font-mono text-[10px] tabular-nums opacity-70">{place}</span>}
                                        <Icon className="h-3.5 w-3.5" aria-hidden />
                                        <bdi>{t(`settings.print.warning.${key}`)}</bdi>
                                    </button>
                                );
                            })}
                        </div>
                        {warnings.includes("own") && (
                            <TextField
                                id="print-own-warning"
                                label={t("settings.print.ownWarning")}
                                value={printSettings.own_warning ?? ""}
                                placeholder={t("settings.print.ownWarningPlaceholder")}
                                maxLength={LABEL_TEXT_LIMITS.ownWarning}
                                onChange={(value) => change({ own_warning: value })}
                            />
                        )}
                    </div>
                    <Divider />
                    <LabelSwitch
                        id="print-no-open-warning"
                        focus="label-no-open"
                        label={t("settings.print.noOpenWarning")}
                        hint={t("settings.print.noOpenWarningHint")}
                        checked={noOpen}
                        onToggle={() => change({ no_open_warning: !noOpen })}
                    />
                    {noOpen && (
                        <div className="grid gap-3 px-4 pb-3 sm:grid-cols-2">
                            <div role="radiogroup" aria-label={t("settings.print.noOpenWarning")} className="flex flex-wrap gap-1.5 sm:col-span-2">
                                {LABEL_RULE_KINDS.map((kind) => {
                                    const Icon = RULE_ICONS[kind];
                                    const on = kind === ruleKind;
                                    return (
                                        <button
                                            key={kind}
                                            type="button"
                                            role="radio"
                                            aria-checked={on}
                                            onClick={() => pickRule(kind)}
                                            className={cn(
                                                "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors",
                                                on ? "border-(--ink) bg-(--ink) text-white" : "border-(--card-border) bg-background text-foreground hover:border-(--ink)",
                                            )}
                                        >
                                            <Icon className="h-3.5 w-3.5" aria-hidden />
                                            <bdi>{t(`settings.print.rule.${kind}`)}</bdi>
                                        </button>
                                    );
                                })}
                            </div>
                            <TextField
                                id="print-no-open-text"
                                label={t("settings.print.noOpenText")}
                                value={printSettings.no_open_text ?? ""}
                                placeholder={rulePreset.text || t("settings.print.rule.own")}
                                maxLength={LABEL_TEXT_LIMITS.noOpenText}
                                onChange={(value) => change({ no_open_text: value })}
                            />
                            <TextField
                                id="print-no-open-subtext"
                                label={t("settings.print.noOpenSubtext")}
                                value={printSettings.no_open_subtext ?? rulePreset.subtext}
                                placeholder={t("settings.print.noOpenSubtextPlaceholder")}
                                maxLength={LABEL_TEXT_LIMITS.noOpenSubtext}
                                onChange={(value) => change({ no_open_subtext: value })}
                            />
                        </div>
                    )}
                    <Divider />
                    <div data-setting="label-customer-note" className="space-y-2 px-4 py-3">
                        <div>
                            <label htmlFor="print-customer-note" className="text-sm font-semibold text-foreground">
                                <bdi>{t("settings.print.customerNote")}</bdi>
                            </label>
                            <p className="text-xs text-muted-foreground"><bdi>{t("settings.print.customerNoteHint")}</bdi></p>
                        </div>
                        <textarea
                            id="print-customer-note"
                            dir="rtl"
                            rows={2}
                            value={printSettings.customer_note ?? ""}
                            placeholder={t("settings.print.customerNotePlaceholder")}
                            maxLength={LABEL_TEXT_LIMITS.customerNote}
                            onChange={(e) => change({ customer_note: e.target.value })}
                            className={cn(INPUT, "resize-none leading-relaxed")}
                        />
                    </div>
                    <Divider />
                    <LabelSwitch
                        id="print-packing-slip"
                        focus="label-packing-slip"
                        label={t("settings.print.packingSlip")}
                        hint={t("settings.print.packingSlipHint")}
                        checked={packingSlip}
                        onToggle={() => change({ packing_slip: !packingSlip })}
                    />
                    <div className="flex justify-end px-4 pb-3 pt-2">
                        <button
                            type="button"
                            onClick={handleSave}
                            disabled={isSaving}
                            className="inline-flex h-9 items-center gap-2 rounded-xl bg-(--ink) px-4 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                        >
                            <SaveMark saving={isSaving} saves={saves} />
                            <bdi>{isSaving ? t("common.saving") : t("settings.print.save")}</bdi>
                        </button>
                    </div>
                </div>
            </SettingsWithPreview>
        </div>
    );
}

function Divider() {
    return <div className="mx-4 border-t border-(--card-border)" />;
}

function TextField({
    id,
    label,
    value,
    placeholder,
    maxLength,
    dir = "rtl",
    onChange,
}: {
    id: string;
    label: string;
    value: string;
    placeholder: string;
    maxLength: number;
    dir?: "rtl" | "ltr";
    onChange: (value: string) => void;
}) {
    return (
        <div>
            <label htmlFor={id} className="mb-1.5 block text-xs font-medium text-muted-foreground">
                <bdi>{label}</bdi>
            </label>
            <input id={id} dir={dir} value={value} placeholder={placeholder} maxLength={maxLength} onChange={(e) => onChange(e.target.value)} className={INPUT} />
        </div>
    );
}

function LabelSwitch({
    id,
    focus,
    label,
    hint,
    checked,
    disabled = false,
    compact = false,
    onToggle,
    children,
}: {
    id: string;
    focus: string;
    label: string;
    hint: string;
    checked: boolean;
    disabled?: boolean;
    /** Inside another setting's block: no padding of its own. */
    compact?: boolean;
    onToggle: () => void;
    children?: ReactNode;
}) {
    return (
        <div data-setting={focus} className={cn("flex items-center justify-between gap-4 rounded-xl", compact ? "py-1" : "px-4 py-3")}>
            <div className="min-w-0">
                <p id={id} className="text-sm font-semibold text-foreground"><bdi>{label}</bdi></p>
                <p className="text-xs text-muted-foreground"><bdi>{hint}</bdi></p>
                {children}
            </div>
            <button
                type="button"
                role="switch"
                aria-checked={checked}
                aria-labelledby={id}
                disabled={disabled}
                onClick={onToggle}
                className={cn(
                    "relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                    checked ? "bg-(--button-success)" : "bg-neutral-300 dark:bg-neutral-600",
                )}
            >
                <span
                    className={cn(
                        "absolute left-0 top-1 h-4 w-4 rounded-full bg-white shadow-sm transition-transform",
                        checked ? "translate-x-6" : "translate-x-1",
                    )}
                />
            </button>
        </div>
    );
}

/** The real label for a sample order: the same document the printer and the PDF get, at 90%. */
function LabelPreview({ brand }: { brand: LabelBrand }) {
    const { t } = useLanguage();
    const scale = 0.9;
    return (
        <div
            className="relative mx-auto overflow-hidden rounded-md bg-white shadow-[0_18px_40px_-18px_rgba(40,30,10,0.35)]"
            style={{ width: LABEL_PREVIEW_PX.width * scale, height: LABEL_PREVIEW_PX.height * scale }}
        >
            <iframe
                title={t("settings.preview.labelTitle")}
                srcDoc={shippingLabelsDocument([SETTINGS_SAMPLE_ORDER], brand)}
                sandbox=""
                className="pointer-events-none absolute left-0 top-0 origin-top-left border-0"
                style={{ width: LABEL_PREVIEW_PX.width, height: LABEL_PREVIEW_PX.height, transform: `scale(${scale})` }}
            />
        </div>
    );
}
