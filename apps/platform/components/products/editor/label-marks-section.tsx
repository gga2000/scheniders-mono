"use client";

import { Tag } from "lucide-react";
import type { ProductEditorFormData } from "@/hooks/use-product-editor";
import {
  labelRuleKind,
  labelWarningsFromSettings,
} from "@/hooks/use-label-brand";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { readSetting, useSettings } from "@/hooks/use-settings";
import {
  RULE_ICONS,
  WARNING_ICONS,
} from "@/components/settings/label-mark-icons";
import {
  LABEL_MAX_WARNINGS,
  LABEL_RULE_KINDS,
  LABEL_WARNING_KEYS,
  type LabelRuleKind,
  type LabelWarningKey,
} from "@/lib/dispatch-label";
import { productLabelRule, productLabelWarnings } from "@/lib/label-marks";
import { cn } from "@/lib/utils";

interface LabelMarksSectionProps {
  formData: ProductEditorFormData;
  updateField: <K extends keyof ProductEditorFormData>(
    field: K,
    value: ProductEditorFormData[K],
  ) => void;
}

const CHIP =
  "inline-flex min-h-9 items-center whitespace-nowrap gap-1.5 rounded-full border px-3 text-sm font-medium transition-colors";
const chipTone = (on: boolean) =>
  on
    ? "border-foreground bg-foreground text-background"
    : "border-[var(--card-border)] bg-[var(--background)] text-foreground";

/** What the shop prints today, for the "same as the shop" choice. */
export function useShopLabelMarks() {
  const { settings } = useSettings();
  const print = readSetting(settings, "print_settings");
  const ownWarning = (print.own_warning ?? "").trim();
  return {
    warnings: labelWarningsFromSettings(print),
    rule: print.no_open_warning === true ? labelRuleKind(print) : null,
    ownWarning,
  };
}

/**
 * Label marks that follow this product (Ali, 16 Dec 2026): the tape warnings
 * and the rule box its parcels print. "Same as the shop" keeps Settings > Label;
 * a parcel with several products prints the warnings of all of them (at most
 * three) and the strictest rule.
 */
export function LabelMarksSection({
  formData,
  updateField,
}: LabelMarksSectionProps) {
  const { t } = useLanguage();
  const textDir = useTextDir();
  const shop = useShopLabelMarks();
  const ownWarnings = productLabelWarnings(formData.label_warnings);
  const ownRule = productLabelRule(formData.label_rule);
  const warnings = ownWarnings ?? shop.warnings;
  const rule: LabelRuleKind | null =
    ownRule === null ? shop.rule : ownRule === "none" ? null : ownRule;
  // «own» needs the shop's words, which live in Settings.
  const warningKeys = LABEL_WARNING_KEYS.filter(
    (k) => k !== "own" || shop.ownWarning,
  );
  const ruleKinds = LABEL_RULE_KINDS.filter(
    (k) => k !== "own" || shop.rule === "own",
  );

  const toggleWarning = (key: LabelWarningKey) => {
    const now = ownWarnings ?? [];
    const next = now.includes(key)
      ? now.filter((k) => k !== key)
      : now.length < LABEL_MAX_WARNINGS
        ? [...now, key]
        : now;
    updateField("label_warnings", next);
  };
  const warningWord = (key: LabelWarningKey) =>
    key === "own" ? shop.ownWarning : t(`settings.print.warning.${key}`);

  return (
    <div className="space-y-5" data-label-marks>
      <p className="text-sm font-semibold text-muted uppercase tracking-wider flex items-center gap-2">
        <Tag className="w-4 h-4" />
        {t("products.ed.label")}
      </p>

      <div className="@container">
        <div className="grid gap-5 @[44rem]:grid-cols-[minmax(0,1fr)_17rem]">
          <div className="space-y-5">
            <div>
              <p className="text-sm font-medium text-foreground mb-2">
                {t("products.ed.label.warnings")}
              </p>
              <div
                className="flex flex-wrap gap-2"
                role="group"
                aria-label={t("products.ed.label.warnings")}
              >
                <button
                  type="button"
                  aria-pressed={ownWarnings === null}
                  onClick={() => updateField("label_warnings", null)}
                  className={cn(CHIP, chipTone(ownWarnings === null))}
                >
                  {t("products.ed.label.sameAsShop")}
                </button>
                <button
                  type="button"
                  aria-pressed={
                    ownWarnings !== null && ownWarnings.length === 0
                  }
                  onClick={() => updateField("label_warnings", [])}
                  className={cn(
                    CHIP,
                    chipTone(ownWarnings !== null && ownWarnings.length === 0),
                  )}
                >
                  {t("products.ed.label.noTape")}
                </button>
                {warningKeys.map((key) => {
                  const Icon = WARNING_ICONS[key];
                  const on = ownWarnings?.includes(key) ?? false;
                  const full =
                    !on && (ownWarnings?.length ?? 0) >= LABEL_MAX_WARNINGS;
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={on}
                      disabled={full}
                      data-label-warning={key}
                      onClick={() => toggleWarning(key)}
                      className={cn(CHIP, chipTone(on), full && "opacity-40")}
                    >
                      <Icon className="h-4 w-4" aria-hidden />
                      {warningWord(key)}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="text-sm font-medium text-foreground mb-2">
                {t("products.ed.label.rule")}
              </p>
              <div
                className="flex flex-wrap gap-2"
                role="group"
                aria-label={t("products.ed.label.rule")}
              >
                <button
                  type="button"
                  aria-pressed={ownRule === null}
                  onClick={() => updateField("label_rule", null)}
                  className={cn(CHIP, chipTone(ownRule === null))}
                >
                  {t("products.ed.label.sameAsShop")}
                </button>
                <button
                  type="button"
                  aria-pressed={ownRule === "none"}
                  onClick={() => updateField("label_rule", "none")}
                  className={cn(CHIP, chipTone(ownRule === "none"))}
                >
                  {t("products.ed.label.noRule")}
                </button>
                {ruleKinds.map((kind) => {
                  const Icon = RULE_ICONS[kind];
                  const on = ownRule === kind;
                  return (
                    <button
                      key={kind}
                      type="button"
                      aria-pressed={on}
                      data-label-rule={kind}
                      onClick={() => updateField("label_rule", kind)}
                      className={cn(CHIP, chipTone(on))}
                    >
                      <Icon className="h-4 w-4" aria-hidden />
                      {t(`settings.print.rule.${kind}`)}
                    </button>
                  );
                })}
              </div>
            </div>
            <p dir={textDir} className="text-left text-xs text-muted">
              {t("products.ed.label.hint")}
            </p>
          </div>

          {/* What a parcel holding only this product prints, drawn like the label. */}
          <figure
            className="-order-1 @[44rem]:order-none self-start rounded-xl border border-[var(--card-border)] bg-white p-3 text-black"
            aria-label={t("products.ed.label.preview")}
          >
            <figcaption className="mb-2 text-[11px] font-semibold text-neutral-500">
              {t("products.ed.label.preview")}
            </figcaption>
            <div dir="rtl" className="space-y-1.5">
              {warnings.length > 0 ? (
                <div className="rounded-sm p-1 [background:repeating-linear-gradient(-45deg,#000_0_6px,#fff_6px_12px)]">
                  <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 border border-black bg-white px-2 py-1 text-[11px] font-bold">
                    {warnings.map((key) => {
                      const Icon = WARNING_ICONS[key];
                      return (
                        <span
                          key={key}
                          className="inline-flex items-center gap-1"
                        >
                          <Icon className="h-3.5 w-3.5" aria-hidden />
                          {warningWord(key)}
                        </span>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="rounded-sm border border-dashed border-neutral-300 px-2 py-1 text-center text-[11px] text-neutral-500">
                  {t("products.ed.label.noTape")}
                </div>
              )}
              {rule ? (
                <div className="flex items-center gap-1.5 border-2 border-black px-2 py-1 text-[11px] font-bold">
                  {(() => {
                    const Icon = RULE_ICONS[rule];
                    return <Icon className="h-4 w-4 shrink-0" aria-hidden />;
                  })()}
                  {t(`settings.print.rule.${rule}`)}
                </div>
              ) : (
                <div className="rounded-sm border border-dashed border-neutral-300 px-2 py-1 text-center text-[11px] text-neutral-500">
                  {t("products.ed.label.noRule")}
                </div>
              )}
            </div>
          </figure>
        </div>
      </div>
    </div>
  );
}
