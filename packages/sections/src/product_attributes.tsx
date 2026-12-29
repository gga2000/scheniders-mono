// =====================================================================
// Section — product_attributes
// =====================================================================
// Renders the merchant's own product attributes on the PDP.
//
// The KIND decides the control, the LAYOUT decides the arrangement. That
// split matters: "render this note pyramid as a meter" is not a thing a
// merchant would ever want, so kind→control is not a choice we offer.
// What they do want is whether the block reads as a spec table, a stack
// of blocks, or something folded away — and that is the layout prop.
//
//   kind        control                        example
//   ─────────── ────────────────────────────── ──────────────────────────
//   group_list  pyramid                        a perfume's top/heart/base
//   range       meter with a labelled scale    longevity, battery life
//   enum        chip                           scent family, roast
//   boolean     yes / no
//   text        a line of prose per locale
//
// Nothing is hardcoded to perfume, or to any vertical: every label, unit
// and option comes from the tenant's own taxonomy.
// =====================================================================

import { z } from "zod";
import {
  resolveI18n,
  type LocaleCode,
  type ResolvedProductAttribute,
} from "@scheniders/shared";
import { MaterialIcon, Section, SectionHeader } from "./helpers/primitives";
import { TINT_ATTRIBUTE_KEY } from "./helpers/product-tint";
import { readsRtl } from "./helpers/reading";
import { cn } from "./helpers/utils";
import { i18nStringOptional } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition, SectionRenderContext } from "./_types";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  /** How the block is arranged. Controls come from each attribute's kind. */
  /** "tiles": up to four key specs as big numbers (40 / ساعة / البطارية).
   *  "table_folded": the full table inside a block that opens on tap. */
  /** "rings": every attribute measured in percent (10% vitamin C) as a
   *  ring that fills to its value, with its name under it. */
  layout: z.enum(["stacked", "table", "accordion", "tiles", "table_folded", "rings"]),
  /**
   * Which attributes to show, by key, in this order. Empty = every
   * attribute the product has, in the merchant's own display order.
   */
  attribute_keys: z.array(z.string()),
  /** Fold the block closed on first paint (accordion layout only). */
  start_collapsed: z.boolean(),
});

type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { en: "Details", ar: "التفاصيل", ku: "وردەکاری" },
  layout: "stacked",
  attribute_keys: [],
  start_collapsed: false,
};

/* ─────────────────────────────────────────────────────────────────── */
/* Controls, one per kind                                               */
/* ─────────────────────────────────────────────────────────────────── */

const YES: Record<LocaleCode, string> = { ar: "نعم", en: "Yes", ku: "بەڵێ" };
const NO: Record<LocaleCode, string> = { ar: "لا", en: "No", ku: "نەخێر" };

function yesOrNo(value: boolean, locale: LocaleCode): string {
  return (value ? YES : NO)[locale];
}

function AttributeName({ attr, locale }: { attr: ResolvedProductAttribute; locale: LocaleCode }) {
  return (
    <span className="font-label text-xs uppercase tracking-[0.15em] text-bk-ink-soft">
      {resolveI18n(attr.def.name_i18n, locale) || attr.def.key}
    </span>
  );
}

/** A range, drawn against its own declared scale. */
function Meter({ attr, locale }: { attr: Extract<ResolvedProductAttribute, { kind: "range" }>; locale: LocaleCode }) {
  const { range_min, range_max } = attr.def;
  const span = range_max - range_min;
  // The schema guarantees max > min, so this cannot divide by zero.
  const pct = ((attr.value - range_min) / span) * 100;
  const unit = resolveI18n(attr.def.unit_i18n, locale);

  return (
    <div className="space-y-bk-2xs">
      <div className="flex items-baseline justify-between gap-bk-xs">
        <AttributeName attr={attr} locale={locale} />
        <span className="font-body text-sm tabular-nums text-bk-ink">
          {attr.value}
          {unit ? ` ${unit}` : ""}
        </span>
      </div>
      <div
        className="h-2 w-full overflow-hidden rounded-bk-pill bg-bk-surface-alt"
        role="img"
        aria-label={`${resolveI18n(attr.def.name_i18n, locale)}: ${attr.value} / ${range_max}`}
      >
        <div className="h-full rounded-bk-pill bg-bk-primary" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/** A grouped list, widest group first — the pyramid. */
function Pyramid({
  attr,
  locale,
}: {
  attr: Extract<ResolvedProductAttribute, { kind: "group_list" }>;
  locale: LocaleCode;
}) {
  // Render in the merchant's declared group order, not the object's key
  // order: for a perfume that is top → heart → base, and a pyramid read
  // out of order is just a list.
  const groups = attr.def.group_keys
    .map((g) => ({ key: g.key, label: resolveI18n(g.label_i18n, locale) || g.key, items: attr.value[g.key] }))
    .filter((g) => g.items && g.items.length > 0);

  return (
    <div className="space-y-bk-2xs">
      <AttributeName attr={attr} locale={locale} />
      <ul className="space-y-bk-2xs">
        {groups.map((g) => (
          <li
            key={g.key}
            className="flex flex-col gap-bk-2xs rounded-bk-input bg-bk-surface-alt px-bk-sm py-bk-xs sm:flex-row sm:items-baseline sm:gap-bk-sm"
          >
            <span className="font-label text-xs uppercase tracking-[0.12em] text-bk-ink-soft sm:w-24 sm:shrink-0">
              {g.label}
            </span>
            <span className="font-body text-sm text-bk-ink">{g.items.join(" · ")}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Chip({ attr, locale }: { attr: Extract<ResolvedProductAttribute, { kind: "enum" }>; locale: LocaleCode }) {
  return (
    <div className="flex flex-wrap items-baseline gap-bk-xs">
      <AttributeName attr={attr} locale={locale} />
      <span className="rounded-bk-pill bg-bk-decor-a px-bk-sm py-[2px] font-body text-sm text-bk-on-decor">
        {resolveI18n(attr.option.label_i18n, locale) || attr.value}
      </span>
    </div>
  );
}

function Plain({ attr, locale }: { attr: ResolvedProductAttribute; locale: LocaleCode }) {
  const text =
    attr.kind === "boolean"
      ? yesOrNo(attr.value, locale)
      : attr.kind === "text"
        ? resolveI18n(attr.value, locale)
        : "";
  if (!text) return null;
  return (
    <div className="flex flex-wrap items-baseline gap-bk-xs">
      <AttributeName attr={attr} locale={locale} />
      <span className="font-body text-sm text-bk-ink">{text}</span>
    </div>
  );
}

function Control({ attr, locale }: { attr: ResolvedProductAttribute; locale: LocaleCode }) {
  switch (attr.kind) {
    case "range":
      return <Meter attr={attr} locale={locale} />;
    case "group_list":
      return <Pyramid attr={attr} locale={locale} />;
    case "enum":
      return <Chip attr={attr} locale={locale} />;
    default:
      return <Plain attr={attr} locale={locale} />;
  }
}

/** One-line value, for the table layout where the name is its own cell. */
function tableValue(attr: ResolvedProductAttribute, locale: LocaleCode): string {
  switch (attr.kind) {
    case "enum":
      return resolveI18n(attr.option.label_i18n, locale) || attr.value;
    case "range": {
      const unit = resolveI18n(attr.def.unit_i18n, locale);
      return `${attr.value}${unit ? ` ${unit}` : ""}`;
    }
    case "boolean":
      return yesOrNo(attr.value, locale);
    case "text":
      return resolveI18n(attr.value, locale);
    case "group_list":
      return attr.def.group_keys
        .map((g) => attr.value[g.key])
        .filter((items): items is string[] => !!items && items.length > 0)
        .map((items) => items.join(" · "))
        .join(" — ");
  }
}

/** A range measured in percent: its unit reads "%" (or "٪") in any language. */
function isPercent(attr: ResolvedProductAttribute): attr is Extract<ResolvedProductAttribute, { kind: "range" }> {
  if (attr.kind !== "range") return false;
  return Object.values(attr.def.unit_i18n ?? {}).some((u) => /[%٪]/.test(u ?? ""));
}

const RING_R = 26;
const RING_C = 2 * Math.PI * RING_R;

/** One ingredient as a ring filled to its share (10% → a tenth). */
function PercentRing({
  attr,
  locale,
}: {
  attr: Extract<ResolvedProductAttribute, { kind: "range" }>;
  locale: LocaleCode;
}) {
  const pct = Math.max(0, Math.min(100, attr.value));
  const shown = Number.isInteger(attr.value) ? String(attr.value) : attr.value.toFixed(1);
  return (
    <div
      data-attribute-ring={attr.def.key}
      className="flex flex-col items-center gap-bk-xs rounded-bk-card bg-bk-surface-alt p-bk-sm text-center"
    >
      {/* The name comes first for a screen reader and shows under the ring. */}
      <dt className="order-last font-bk-body text-xs font-bold leading-snug text-bk-ink">
        {resolveI18n(attr.def.name_i18n, locale) || attr.def.key}
      </dt>
      <dd className="relative h-16 w-16">
        <svg viewBox="0 0 64 64" className="h-16 w-16 -rotate-90" aria-hidden="true">
          <circle cx="32" cy="32" r={RING_R} fill="none" stroke="var(--bk-divider, rgb(43 31 35 / 0.12))" strokeWidth="6" />
          <circle
            cx="32"
            cy="32"
            r={RING_R}
            fill="none"
            stroke="var(--bk-primary, #b4375a)"
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={`${(pct / 100) * RING_C} ${RING_C}`}
          />
        </svg>
        <bdi className="absolute inset-0 flex items-center justify-center font-bk-display text-sm font-black tabular-nums text-bk-ink">
          {shown}%
        </bdi>
      </dd>
    </div>
  );
}

/** The tiles' and the rings' title: the product page's quiet heading, on
 *  the reading side (the document is LTR in every locale). */
function QuietHeading({ title, rtl }: { title: string; rtl: boolean }) {
  return (
    <h2 className={cn("mb-bk-sm font-bk-display text-xl font-black text-bk-ink text-balance", rtl && "text-right")}>
      {title}
    </h2>
  );
}

/** A tile's big value and its small unit. */
function tileValue(attr: ResolvedProductAttribute, locale: LocaleCode): { value: string; unit: string } {
  if (attr.kind === "range") {
    const n = Number.isInteger(attr.value) ? String(attr.value) : attr.value.toFixed(1);
    return { value: n, unit: resolveI18n(attr.def.unit_i18n, locale) };
  }
  return { value: tableValue(attr, locale), unit: "" };
}

/* ─────────────────────────────────────────────────────────────────── */
/* Section                                                              */
/* ─────────────────────────────────────────────────────────────────── */

function ProductAttributesRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  // The product's tint is how it is drawn, not something it is.
  const all = (ctx.product?.attributes ?? []).filter((a) => a.def.key !== TINT_ATTRIBUTE_KEY);
  if (all.length === 0) return null;

  // An explicit key list is both a filter and an ordering.
  const attrs = props.attribute_keys.length
    ? props.attribute_keys
        .map((k) => all.find((a) => a.def.key === k))
        .filter((a): a is ResolvedProductAttribute => !!a)
    : all;
  if (attrs.length === 0) return null;

  const locale = ctx.runtime.locale;
  // The shop's own name for its specs part (page parts list) wins over the design's.
  const heading = ctx.product?.specs_title || resolveI18n(props.heading_i18n, locale);
  // The document is LTR in every locale. The tiles and the table take a
  // right-to-left direction of their own in Arabic, so the first spec sits
  // on the right and a value reads before its unit (٤٠ ساعة).
  const readingDir = readsRtl(locale) ? "[direction:rtl]" : undefined;

  if (props.layout === "rings") {
    const rings = attrs.filter(isPercent).slice(0, 4);
    if (rings.length === 0) return null;
    return (
      <Section density="dense">
        {/* The buy column, like the tiles: the first ring on the reading side. */}
        <div className="mx-auto max-w-xl">
          {heading ? <QuietHeading title={heading} rtl={readsRtl(locale)} /> : null}
          <dl data-attribute-rings className={cn("grid grid-cols-2 gap-bk-xs sm:grid-cols-4", readingDir)}>
            {rings.map((attr) => (
              <PercentRing key={attr.def.key} attr={attr} locale={locale} />
            ))}
          </dl>
        </div>
      </Section>
    );
  }

  if (props.layout === "tiles") {
    // Big-number tiles read best for values a shopper compares; a yes/no or
    // a grouped list has no single number, so it stays in the full table,
    // and neither does prose over several lines (a how-to is not a spec).
    const tiles = attrs
      .filter(
        (a) =>
          a.kind === "range" ||
          a.kind === "enum" ||
          (a.kind === "text" && !/\n/.test(resolveI18n(a.value, locale))),
      )
      .slice(0, 4);
    if (tiles.length === 0) return null;
    return (
      <Section density="dense">
        {/* The product page's buy column: the tiles line up with the price
            and the buttons above them. */}
        <div className="mx-auto max-w-xl">
          {heading ? <QuietHeading title={heading} rtl={readsRtl(locale)} /> : null}
          <dl data-spec-tiles className={cn("grid grid-cols-2 gap-bk-xs sm:grid-cols-4", readingDir)}>
            {tiles.map((attr) => {
              const { value, unit } = tileValue(attr, locale);
              return (
                <div
                  key={attr.def.key}
                  className="flex flex-col justify-between gap-1 rounded-bk-card border border-bk-divider bg-bk-surface-alt p-bk-sm"
                >
                  {/* The name comes first for a screen reader and shows under
                      the big value. */}
                  <dt className="order-last font-bk-body text-xs text-bk-ink-soft">
                    {resolveI18n(attr.def.name_i18n, locale) || attr.def.key}
                  </dt>
                  <dd className="flex items-baseline gap-1 text-bk-ink">
                    <bdi className="line-clamp-2 font-bk-display text-2xl font-black leading-tight tabular-nums">
                      {value}
                    </bdi>
                    {unit && <span className="font-bk-body text-xs font-bold text-bk-ink-soft">{unit}</span>}
                  </dd>
                </div>
              );
            })}
          </dl>
        </div>
      </Section>
    );
  }

  if (props.layout === "table" || props.layout === "table_folded") {
    const table = (
      <div className={cn("overflow-x-auto", readingDir)}>
        <table className="w-full border-collapse text-start">
          <tbody>
            {attrs.map((attr) => (
              <tr key={attr.def.key} className="border-b border-bk-divider last:border-b-0">
                <th
                  scope="row"
                  className="bk-caps py-bk-xs pe-bk-sm text-start align-top font-label text-xs font-normal tracking-[0.15em] text-bk-ink-soft"
                >
                  {resolveI18n(attr.def.name_i18n, locale) || attr.def.key}
                </th>
                <td className="py-bk-xs font-body text-sm text-bk-ink">{tableValue(attr, locale)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
    if (props.layout === "table_folded") {
      return (
        <Section density="dense">
          <div className="mx-auto max-w-xl">
            <details
              data-specs-folded
              open={!props.start_collapsed}
              className={cn(
                "group rounded-bk-card border border-bk-divider bg-bk-surface-alt px-bk-md py-bk-sm",
                readingDir,
              )}
            >
              {/* The arrow says the block opens: without the browser's own
                  marker a closed block reads as a plain title. */}
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-bk-sm font-bk-display text-base font-black text-bk-ink [&::-webkit-details-marker]:hidden">
                <span>{heading || resolveI18n(defaultProps.heading_i18n, locale)}</span>
                <MaterialIcon
                  name="expand_more"
                  className="shrink-0 text-2xl text-bk-ink-soft transition-transform duration-bk-base ease-out group-open:rotate-180 motion-reduce:transition-none"
                />
              </summary>
              <div className="mt-bk-xs">{table}</div>
            </details>
          </div>
        </Section>
      );
    }
    return (
      <Section density="dense">
        <div className="mx-auto max-w-3xl">
          {heading ? <SectionHeader title={heading} /> : null}
          {/* Wide values scroll inside the table, never the page. */}
          {table}
        </div>
      </Section>
    );
  }

  const body = (
    <div className="space-y-bk-md">
      {attrs.map((attr) => (
        <Control key={attr.def.key} attr={attr} locale={locale} />
      ))}
    </div>
  );

  if (props.layout === "accordion") {
    return (
      <Section density="dense">
        <div className="mx-auto max-w-3xl">
          {/* <details> so the content is in the DOM and indexable even when
              folded, and so it works with no JavaScript. */}
          <details
            open={!props.start_collapsed}
            className="rounded-bk-card border border-bk-divider px-bk-md py-bk-sm"
          >
            <summary className="cursor-pointer list-none font-display text-lg font-black text-bk-ink">
              {heading || resolveI18n(defaultProps.heading_i18n, locale)}
            </summary>
            <div className="mt-bk-md">{body}</div>
          </details>
        </div>
      </Section>
    );
  }

  return (
    <Section density="dense">
      <div className="mx-auto max-w-3xl">
        {heading ? <SectionHeader title={heading} /> : null}
        {body}
      </div>
    </Section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "product_attributes",
  category: "page",
  name: { en: "Product details", ar: "تفاصيل المنتج" },
  description: {
    en: "Shows the attributes you defined for this product — scales as meters, grouped lists as a pyramid, choices as chips.",
    ar: "يعرض الخصائص اللي عرّفتها للمنتج — المقاييس كمؤشرات، والقوائم المجمّعة كهرم، والاختيارات كأزرار.",
  },
  thumbnail: "/sections/product_attributes.svg",
  valid_on: ["product"],
  schema,
  defaultProps,
  render: ProductAttributesRender,
};

registerSection(definition);
export default definition;
