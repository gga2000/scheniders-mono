// =====================================================================
// Section — trust_strip
// =====================================================================
// Horizontal, scrollable row of trust pills (e.g. "Cash on delivery",
// "Delivery to every governorate"). Each pill carries an optional
// Material Symbols icon name and a tint. Tints map onto brand-kit
// semantic tokens (not the Candy palette) so any kit renders the strip
// as its own; the legacy `bg` values are kept so stored configs parse.
// A pill that promises a service is decided by the store's settings
// (shownLabel): the door check only while it is on, the delivery-time
// label as the store's delivery time. A pill not shown leaves no gap.
// =====================================================================

import type { CSSProperties } from "react";
import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { shownLabel } from "@scheniders/shared/service-promises";
import { Section, MaterialIcon } from "./helpers/primitives";
import { promiseSettingsOf } from "./helpers/promise-settings";
import { readsRtl } from "./helpers/reading";
import { cn } from "./helpers/utils";
import { i18nStringSchema } from "./_schema";
import { withPromiseCopy } from "./helpers/promise-copy";
import { registerSection } from "./_registry";
import type { SectionDefinition, SectionRenderContext } from "./_types";

const pillBg = z.enum(["mint", "butter", "sky", "lilac", "pink"]);

type PillBg = z.infer<typeof pillBg>;

/**
 * Legacy Candy tint → semantic token. Soft `color-mix` tints (not solid
 * fills) keep ink text readable on every kit — a calm kit's `--bk-success`
 * is a dark green that would fail contrast under ink at full strength.
 */
const PILL_TINT: Record<PillBg, string> = {
  mint: "color-mix(in srgb, var(--bk-success, #7cf0bd) 18%, transparent)",
  butter: "color-mix(in srgb, var(--bk-accent, #ffd84a) 18%, transparent)",
  sky: "var(--bk-surface-alt, #f7f4ee)",
  lilac: "var(--bk-surface-alt, #f7f4ee)",
  pink: "color-mix(in srgb, var(--bk-primary, #ff5a8a) 14%, transparent)",
};

const schema = z.object({
  pills: z.array(
    z.object({
      label_i18n: i18nStringSchema,
      icon: z.string().optional(),
      bg: pillBg.optional(),
    }),
  ),
  /** "chunky" (default): today's sideways-scrolling outlined pills. "soft"
   *  (slice 1h): every pill on screen at 360px — quiet tiles two a row on
   *  the alt surface, ink icon and text, no outline, no tint (D4), labels
   *  wrapping instead of scrolling. A bad stored value falls back. */
  style: z.enum(["chunky", "soft"]).optional().catch(undefined),
  /** With "soft": "row" puts every tile on one row from the small
   *  breakpoint up, inside the page's content box, instead of two a row
   *  stretched across a wide screen. Absent: unchanged. */
  wide: z.enum(["row"]).optional().catch(undefined),
});

type Props = z.infer<typeof schema>;

/**
 * Defaults must never assert a merchant fact.
 *
 * These shipped as "Same-day Baghdad", "1-year warranty" and "Free returns"
 * — specific, checkable promises baked into a shared package. A merchant who
 * drops the section in without editing it publishes four commitments they
 * never made, and on a checkout page that is where a customer decides to
 * buy. One live store was doing exactly that.
 *
 * What is left is what the platform itself guarantees: the checkout is cash
 * on delivery, and the platform serves Iraq. Anything about speed, warranty
 * or the cost of a return is the merchant's to state, because only they know
 * whether it is true.
 */
const defaultProps: Props = {
  pills: [
    {
      label_i18n: { en: "Cash on delivery", ar: "الدفع عند الاستلام", ku: "پارەدان لە کاتی وەرگرتن" },
      icon: "payments",
      bg: "mint",
    },
    {
      label_i18n: { en: "Delivery across Iraq", ar: "توصيل لكل المحافظات", ku: "گەیاندن بۆ هەموو پارێزگاکان" },
      icon: "local_shipping",
      bg: "butter",
    },
  ],
};

function pillStyle(bg: PillBg): CSSProperties {
  return {
    backgroundColor: PILL_TINT[bg],
    color: "var(--bk-ink, #1a1a1a)",
    border: "var(--bk-border-thickness, 3px) solid var(--bk-ink, #1a1a1a)",
    borderRadius: "var(--bk-radius-pill, 9999px)",
    boxShadow: "var(--bk-shadow-button, 2px 2px 0px 0px #1a1a1a)",
  };
}

function TrustStripRender({
  props,
  ctx,
}: {
  props: Props;
  ctx: SectionRenderContext;
}) {
  const locale = ctx.runtime.locale;
  const settings = promiseSettingsOf(ctx.tenant);
  // Pills keep their stored index: it names the field inline editing
  // writes back. A line the store writes from its settings is not the
  // merchant's text, so it carries no field to edit in place.
  const pills = props.pills.flatMap((pill, i) => {
    const shown = shownLabel(resolveI18n(pill.label_i18n, locale), settings, locale);
    return shown ? [{ pill, i, label: shown.text, field: shown.own ? `pills[${i}].label_i18n` : undefined }] : [];
  });
  if (pills.length === 0) return null;
  if (props.style === "soft") {
    const rtl = readsRtl(locale);
    const row = props.wide === "row";
    return (
      <Section density="dense" className="text-bk-ink" data-trust-style="soft">
        {/* Two tiles a row, the first at the reading start (a flex row
            flips with a class; a grid cannot without `dir`). A tile that is
            alone on its row grows to the full width. */}
        <ul
          className={cn(
            "flex flex-wrap gap-2",
            rtl && "flex-row-reverse",
            row && "mx-auto max-w-6xl sm:flex-nowrap",
          )}
        >
          {pills.map(({ pill, i, label, field }) => (
            <li
              key={`${i}-${resolveI18n(pill.label_i18n, "en")}`}
              className={cn(
                "flex min-h-11 grow basis-[calc(50%-0.25rem)] items-center gap-2 rounded-bk-input bg-bk-surface-alt px-3 py-2",
                rtl && "flex-row-reverse",
                row && "sm:basis-0",
              )}
            >
              {pill.icon ? <MaterialIcon name={pill.icon} className="shrink-0 text-lg text-bk-ink" /> : null}
              <span
                data-i18n-field={field}
                className={cn(
                  "min-w-0 font-bk-body text-[13px] font-bold leading-snug text-bk-ink",
                  rtl ? "text-right" : "text-left",
                )}
              >
                {label}
              </span>
            </li>
          ))}
        </ul>
      </Section>
    );
  }
  return (
    <Section density="dense" bleed className="text-bk-ink">
      <div className="relative">
        {/* Nothing inside takes focus, so the row itself does: without it the
            pills past the edge cannot be reached from a keyboard or switch. */}
        <ul tabIndex={0} className="flex gap-3 overflow-x-auto px-4 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {pills.map(({ pill, i, label, field }) => (
            // Pills are informational, not tappable — no press feedback.
            <li
              key={`${i}-${resolveI18n(pill.label_i18n, "en")}`}
              data-i18n-field={field}
              className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap px-4 py-2 font-label text-xs font-bold bk-caps sm:text-sm"
              style={pillStyle(pill.bg ?? "mint")}
            >
              {pill.icon ? (
                <MaterialIcon name={pill.icon} className="text-base" />
              ) : null}
              {label}
            </li>
          ))}
        </ul>
        {/* Right-edge scroll-fade affordance — signals more pills to the right. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-8"
          style={{
            background:
              "linear-gradient(to right, transparent, var(--bk-surface, #fff7ed))",
          }}
        />
      </div>
    </Section>
  );
}

const def: SectionDefinition<Props> = {
  type: "trust_strip",
  category: "trust",
  name: { en: "Trust strip", ar: "شريط الثقة" },
  description: {
    en: "Horizontal scrolling row of trust badges (COD, delivery, warranty).",
    ar: "شريط أفقي قابل للتمرير من شارات الثقة.",
  },
  thumbnail: "/sections/trust_strip.svg",
  valid_on: ["home", "category", "product", "cart", "checkout", "about"],
  schema,
  defaultProps,
  render: TrustStripRender,
  withCurrentCopy: withPromiseCopy<Props>("trust_strip"),
  promiseFields: { "pills[].label_i18n": { kind: "label" } },
};

registerSection(def);
export default def;
