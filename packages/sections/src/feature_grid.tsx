// =====================================================================
// Section — feature_grid
// =====================================================================
// 3- or 4-up grid of feature blocks: icon + title + body. Typical use
// is "Why us" on home or about pages. Icons reference Material
// Symbols names. A block that promises a service is decided by the
// store's settings (shownPromiseItem, as pillars_grid); a block not shown
// leaves no gap, and the grid never has more columns than blocks.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { shownPromiseItem } from "@scheniders/shared/service-promises";
import {
  BentoCard,
  MaterialIcon,
  Section,
  SectionHeader,
} from "./helpers/primitives";
import { promiseSettingsOf } from "./helpers/promise-settings";
import { i18nStringSchema, i18nStringOptional } from "./_schema";
import { withPromiseCopy } from "./helpers/promise-copy";
import { registerSection } from "./_registry";
import type { SectionDefinition, SectionRenderContext } from "./_types";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  items: z.array(
    z.object({
      icon: z.string(),
      title_i18n: i18nStringSchema,
      body_i18n: i18nStringSchema,
    }),
  ),
  columns: z.union([z.literal(2), z.literal(3), z.literal(4)]),
});

type Props = z.infer<typeof schema>;

/** Grid columns by how many there are to fill (literal classes: Tailwind
 *  only builds what it can read). */
const COLS_CLASS: Readonly<Record<1 | 2 | 3 | 4, string>> = {
  1: "",
  2: "sm:grid-cols-2",
  3: "sm:grid-cols-2 lg:grid-cols-3",
  4: "sm:grid-cols-2 lg:grid-cols-4",
};

/**
 * Defaults must never assert a merchant fact — see trust_strip for the full
 * reasoning. "Order before 4pm and we ship the same day" and "Every piece is
 * checked before it leaves the warehouse" are claims about an operation this
 * package knows nothing about.
 *
 * What survives is what the platform itself guarantees: the checkout is cash
 * on delivery, and it serves Iraq. A merchant fills the rest in with things
 * they can stand behind.
 */
const defaultProps: Props = {
  heading_i18n: { en: "Why shop with us", ar: "لماذا تتسوّق معنا" },
  columns: 3,
  items: [
    {
      icon: "payments",
      title_i18n: { en: "Cash on delivery", ar: "الدفع عند الاستلام" },
      body_i18n: {
        en: "Pay the courier in cash when your order arrives.",
        ar: "تدفع كاش للمندوب لما يوصلك الطلب.",
      },
    },
    {
      icon: "local_shipping",
      title_i18n: { en: "Delivery across Iraq", ar: "توصيل لكل المحافظات" },
      body_i18n: { en: "", ar: "" },
    },
  ],
};

function FeatureGridRender({
  props,
  ctx,
}: {
  props: Props;
  ctx: SectionRenderContext;
}) {
  const locale = ctx.runtime.locale;
  const settings = promiseSettingsOf(ctx.tenant);
  const heading = resolveI18n(props.heading_i18n, locale);
  const blocks = props.items.flatMap((item) => {
    const title = resolveI18n(item.title_i18n, locale);
    const shown = shownPromiseItem(title, resolveI18n(item.body_i18n, locale), settings, locale);
    return shown ? [{ item, title, body: shown.body.text }] : [];
  });
  if (blocks.length === 0) return null;

  const columns = Math.min(props.columns, blocks.length);
  const colsClass = COLS_CLASS[columns === 1 || columns === 2 || columns === 3 ? columns : 4];

  const tints = ["mint", "butter", "lilac", "sky"] as const;

  return (
    <Section>
      {heading && <SectionHeader title={heading} color="pink" />}
      <div className={`grid grid-cols-1 ${colsClass} gap-bk-md`}>
        {blocks.map(({ item, title, body }, i) => {
          const tint = tints[i % tints.length];
          return (
            <BentoCard
              key={`${i}-${title}`}
              bg={tint}
              size="sm"
              rotate={i % 2 === 0 ? -0.5 : 0.5}
              className="p-5 sm:p-6"
            >
              <div className="w-12 h-12 rounded-bk-input border-bk border-bk-ink bg-bk-surface-alt text-bk-ink flex items-center justify-center mb-bk-sm">
                <MaterialIcon name={item.icon} className="text-2xl" />
              </div>
              <h3 className="font-display font-black text-lg uppercase leading-tight">
                {title}
              </h3>
              <p className="mt-bk-xs font-body text-sm text-bk-ink-soft leading-relaxed">
                {body}
              </p>
            </BentoCard>
          );
        })}
      </div>
    </Section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "feature_grid",
  category: "content",
  name: { en: "Feature grid", ar: "شبكة ميزات" },
  description: {
    en: "3- or 4-up feature blocks with icon, title, and body copy.",
    ar: "مزايا في 3 أو 4 أعمدة، لكل منها أيقونة وعنوان ووصف.",
  },
  thumbnail: "/sections/feature_grid.svg",
  valid_on: ["home", "about", "product"],
  schema,
  defaultProps,
  render: FeatureGridRender,
  withCurrentCopy: withPromiseCopy<Props>("feature_grid"),
  promiseFields: {
    "items[].title_i18n": { kind: "card_title" },
    "items[].body_i18n": { kind: "card_body", title: "title_i18n" },
  },
};

registerSection(definition);
export default definition;
