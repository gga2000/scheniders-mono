"use client";

import type { ReactNode } from "react";
import { Check, CircleSlash, Store, Tag } from "lucide-react";
import type { ProductEditorFormData } from "@/hooks/use-product-editor";
import { labelRuleKind, labelWarningsFromSettings } from "@/hooks/use-label-brand";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { readSetting, useSettings } from "@/hooks/use-settings";
import { RULE_ICONS, WARNING_ICONS } from "@/components/settings/label-mark-icons";
import { LABEL_MAX_WARNINGS, LABEL_RULE_KINDS, LABEL_WARNING_KEYS, type LabelRuleKind, type LabelWarningKey } from "@/lib/dispatch-label";
import { productLabelRule, productLabelWarnings } from "@/lib/label-marks";
import { cn } from "@/lib/utils";

interface LabelMarksSectionProps {
    formData: ProductEditorFormData;
    updateField: <K extends keyof ProductEditorFormData>(field: K, value: ProductEditorFormData[K]) => void;
}

/** What the shop prints today, for the "same as the shop" choice. */
export function useShopLabelMarks() {
    const { settings } = useSettings();
    const print = readSetting(settings, "print_settings");
    return {
        warnings: labelWarningsFromSettings(print),
        rule: print.no_open_warning === true ? labelRuleKind(print) : null,
        ownWarning: (print.own_warning ?? "").trim(),
    };
}

const PICKED = "border-[#121212] bg-[#EFFF00] text-[#121212] shadow-[0_6px_16px_-10px_rgba(18,18,18,0.6)]";
const IDLE = "border-[var(--card-border)] bg-[var(--card-bg)] text-foreground hover:border-[#121212]/40";

/** The two-way switch every part starts with: follow the shop, or this product's own. */
function SourceSwitch({ own, onShop, onOwn, shopPreview, labels }: { own: boolean; onShop: () => void; onOwn: () => void; shopPreview: ReactNode; labels: { shop: string; own: string } }) {
    const option = (on: boolean, onClick: () => void, body: ReactNode) => (
        <button type="button" aria-pressed={on} onClick={onClick} className={cn("flex min-h-14 flex-1 items-center gap-3 rounded-xl border-2 px-3 text-start transition-colors", on ? PICKED : IDLE)}>
            <span className={cn("grid h-5 w-5 shrink-0 place-items-center rounded-full border-2", on ? "border-[#121212] bg-[#121212] text-[#EFFF00]" : "border-[var(--card-border)]")}>
                {on && <Check className="h-3 w-3" strokeWidth={3} aria-hidden />}
            </span>
            {body}
        </button>
    );
    return (
        <div className="flex flex-col gap-2 @[34rem]:flex-row">
            {option(
                !own,
                onShop,
                <span className="flex min-w-0 flex-1 items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-sm font-semibold">
                        <Store className="h-4 w-4 shrink-0" aria-hidden />
                        {labels.shop}
                    </span>
                    <span className="flex min-w-0 items-center gap-1 opacity-80">{shopPreview}</span>
                </span>,
            )}
            {option(own, onOwn, <span className="text-sm font-semibold">{labels.own}</span>)}
        </div>
    );
}

/** A picture tile: a big icon over its words; picked = yellow, with its place in the order. */
function Tile({ on, disabled, onClick, icon, label, badge, data }: { on: boolean; disabled?: boolean; onClick: () => void; icon: ReactNode; label: string; badge?: number; data?: Record<string, string> }) {
    return (
        <button
            type="button"
            aria-pressed={on}
            disabled={disabled}
            onClick={onClick}
            {...data}
            className={cn(
                "relative flex min-h-[5.5rem] flex-col items-center justify-center gap-1.5 rounded-xl border-2 px-2 py-2.5 text-center text-[13px] font-semibold leading-tight transition-[colors,transform] active:scale-[0.97]",
                on ? PICKED : IDLE,
                disabled && "cursor-not-allowed opacity-35",
            )}
        >
            {badge !== undefined && (
                <span className="absolute end-1.5 top-1.5 grid h-5 w-5 place-items-center rounded-full bg-[#121212] font-mono text-[11px] font-bold text-[#EFFF00]">{badge}</span>
            )}
            {icon}
            <span className="line-clamp-2">{label}</span>
        </button>
    );
}

function PartTitle({ title, aside }: { title: string; aside?: ReactNode }) {
    return (
        <div className="mb-2.5 flex items-center justify-between gap-3">
            <p className="text-[15px] font-bold text-foreground">{title}</p>
            {aside}
        </div>
    );
}

/**
 * Label marks that follow this product (Ali, 16 Dec 2026): the tape warnings
 * and the rule box its parcels print, picked from picture tiles. "Same as the
 * shop" keeps Settings > Label; a parcel with several products prints the
 * warnings of all of them (at most three) and the strictest rule.
 */
export function LabelMarksSection({ formData, updateField }: LabelMarksSectionProps) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    const shop = useShopLabelMarks();
    const ownWarnings = productLabelWarnings(formData.label_warnings);
    const ownRule = productLabelRule(formData.label_rule);
    const warnings = ownWarnings ?? shop.warnings;
    const rule: LabelRuleKind | null = ownRule === null ? shop.rule : ownRule === "none" ? null : ownRule;
    // «own» needs the shop's words, which live in Settings.
    const warningKeys = LABEL_WARNING_KEYS.filter((k) => k !== "own" || shop.ownWarning);
    const ruleKinds = LABEL_RULE_KINDS.filter((k) => k !== "own" || shop.rule === "own");
    const warningWord = (key: LabelWarningKey) => (key === "own" ? shop.ownWarning : t(`settings.print.warning.${key}`));

    const toggleWarning = (key: LabelWarningKey) => {
        const now = ownWarnings ?? [];
        const next = now.includes(key) ? now.filter((k) => k !== key) : now.length < LABEL_MAX_WARNINGS ? [...now, key] : now;
        updateField("label_warnings", next);
    };
    const full = (ownWarnings?.length ?? 0) >= LABEL_MAX_WARNINGS;

    const miniIcons = (keys: readonly LabelWarningKey[]) =>
        keys.length === 0 ? (
            <span className="text-xs">{t("products.ed.label.noTape")}</span>
        ) : (
            keys.map((key) => {
                const Icon = WARNING_ICONS[key];
                return <Icon key={key} className="h-4 w-4 shrink-0" aria-label={warningWord(key)} />;
            })
        );
    const ShopRuleIcon = shop.rule ? RULE_ICONS[shop.rule] : null;
    const shopRuleMini =
        shop.rule && ShopRuleIcon ? (
            <span className="flex min-w-0 items-center gap-1 text-xs">
                <ShopRuleIcon className="h-4 w-4 shrink-0" aria-hidden />
                <span className="truncate">{t(`settings.print.rule.${shop.rule}`)}</span>
            </span>
        ) : (
            <span className="text-xs">{t("products.ed.label.noRule")}</span>
        );
    const RuleIcon = rule ? RULE_ICONS[rule] : null;

    return (
        <div className="@container space-y-6" data-label-marks>
            <div className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                <Tag className="h-4 w-4" />
                {t("products.ed.label")}
            </div>

            {/* What a parcel holding only this product prints, drawn like the label. */}
            <figure className="rounded-2xl border border-[var(--card-border)] bg-white p-4 text-black shadow-[0_14px_30px_-22px_rgba(18,18,18,0.5)]" aria-label={t("products.ed.label.preview")}>
                <figcaption className="mb-2.5 text-xs font-semibold text-neutral-500">{t("products.ed.label.preview")}</figcaption>
                <div dir="rtl" className="mx-auto max-w-[22rem] space-y-2">
                    <div className="rounded-sm bg-black px-3 py-2 text-xl font-bold leading-none text-white">البصرة</div>
                    {warnings.length > 0 ? (
                        <div className="-mt-1 rounded-sm p-1 [background:repeating-linear-gradient(-45deg,#000_0_7px,#fff_7px_14px)]">
                            <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 border border-black bg-white px-2 py-1 text-xs font-bold">
                                {warnings.map((key) => {
                                    const Icon = WARNING_ICONS[key];
                                    return (
                                        <span key={key} className="inline-flex items-center gap-1">
                                            <Icon className="h-4 w-4" aria-hidden />
                                            {warningWord(key)}
                                        </span>
                                    );
                                })}
                            </div>
                        </div>
                    ) : (
                        <div className="rounded-sm border border-dashed border-neutral-300 px-2 py-1.5 text-center text-xs text-neutral-500">{t("products.ed.label.noTape")}</div>
                    )}
                    {rule && RuleIcon ? (
                        <div className="flex items-center gap-2 border-2 border-black px-2 py-1.5 text-xs font-bold">
                            <RuleIcon className="h-5 w-5 shrink-0" aria-hidden />
                            {t(`settings.print.rule.${rule}`)}
                        </div>
                    ) : (
                        <div className="rounded-sm border border-dashed border-neutral-300 px-2 py-1.5 text-center text-xs text-neutral-500">{t("products.ed.label.noRule")}</div>
                    )}
                </div>
            </figure>

            <section>
                <PartTitle
                    title={t("products.ed.label.warnings")}
                    aside={
                        ownWarnings !== null && (
                            <span className={cn("rounded-full px-2.5 py-0.5 font-mono text-xs font-bold", full ? "bg-[#121212] text-[#EFFF00]" : "bg-[var(--background)] text-muted-foreground")}>
                                {ownWarnings.length} / {LABEL_MAX_WARNINGS}
                            </span>
                        )
                    }
                />
                <SourceSwitch
                    own={ownWarnings !== null}
                    onShop={() => updateField("label_warnings", null)}
                    // Own starts from what the shop prints, so one tap changes one thing.
                    onOwn={() => {
                        if (ownWarnings === null) updateField("label_warnings", [...shop.warnings]);
                    }}
                    shopPreview={miniIcons(shop.warnings)}
                    labels={{ shop: t("products.ed.label.sameAsShop"), own: t("products.ed.label.custom") }}
                />
                {ownWarnings !== null && (
                    <div className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(6.25rem,1fr))] gap-2" role="group" aria-label={t("products.ed.label.warnings")}>
                        <Tile
                            on={ownWarnings.length === 0}
                            onClick={() => updateField("label_warnings", [])}
                            icon={<CircleSlash className="h-7 w-7" strokeWidth={1.75} aria-hidden />}
                            label={t("products.ed.label.noTape")}
                        />
                        {warningKeys.map((key) => {
                            const Icon = WARNING_ICONS[key];
                            const at = ownWarnings.indexOf(key);
                            return (
                                <Tile
                                    key={key}
                                    on={at >= 0}
                                    disabled={at < 0 && full}
                                    onClick={() => toggleWarning(key)}
                                    icon={<Icon className="h-7 w-7" strokeWidth={1.75} aria-hidden />}
                                    label={warningWord(key)}
                                    badge={at >= 0 ? at + 1 : undefined}
                                    data={{ "data-label-warning": key }}
                                />
                            );
                        })}
                    </div>
                )}
            </section>

            <section>
                <PartTitle title={t("products.ed.label.rule")} />
                <SourceSwitch
                    own={ownRule !== null}
                    onShop={() => updateField("label_rule", null)}
                    onOwn={() => {
                        if (ownRule === null) updateField("label_rule", shop.rule ?? "none");
                    }}
                    shopPreview={shopRuleMini}
                    labels={{ shop: t("products.ed.label.sameAsShop"), own: t("products.ed.label.custom") }}
                />
                {ownRule !== null && (
                    <div className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-2" role="group" aria-label={t("products.ed.label.rule")}>
                        <Tile
                            on={ownRule === "none"}
                            onClick={() => updateField("label_rule", "none")}
                            icon={<CircleSlash className="h-7 w-7" strokeWidth={1.75} aria-hidden />}
                            label={t("products.ed.label.noRule")}
                        />
                        {ruleKinds.map((kind) => {
                            const Icon = RULE_ICONS[kind];
                            return (
                                <Tile
                                    key={kind}
                                    on={ownRule === kind}
                                    onClick={() => updateField("label_rule", kind)}
                                    icon={<Icon className="h-7 w-7" strokeWidth={1.75} aria-hidden />}
                                    label={t(`settings.print.rule.${kind}`)}
                                    data={{ "data-label-rule": kind }}
                                />
                            );
                        })}
                    </div>
                )}
            </section>

            <p dir={textDir} className="text-left text-xs text-muted-foreground">
                {t("products.ed.label.hint")}
            </p>
        </div>
    );
}
