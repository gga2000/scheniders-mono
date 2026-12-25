// =====================================================================
// Section — box_lids (the Boxes departments)
// =====================================================================
// One tall photo with the store's departments beside it as lids lying one
// on another, the name and the live count on each. A store with no
// departments keeps the photo, the words and one lid to every product. No
// photo: the lids stand alone at full width.
// =====================================================================

import Image from "next/image";
import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { isOptimizableImageHost } from "../../../helpers/image";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { boxString, pieceCount } from "./strings";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  sub_i18n: i18nStringOptional,
  image_url: z.string().describe("image"),
  /** The last lid: every product. Empty label = not drawn. */
  see_all_label_i18n: i18nStringOptional,
});

type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "كل قسم بعلبته", en: "Every department in its box", ku: "هەر بەشێک لە سندوقی خۆیدا" },
  sub_i18n: {
    ar: "اختار القسم وافتحه. تدفع بس لما يوصلك الطلب.",
    en: "Pick a department and open it. You pay when your order arrives.",
    ku: "بەشەکە هەڵبژێرە و بیکەرەوە. تەنها کە داواکارییەکەت گەیشت پارە دەدەیت.",
  },
  image_url: "",
  see_all_label_i18n: { ar: "كل المنتجات", en: "All products", ku: "هەموو بەرهەمەکان" },
};

/** Each lid lies a little off the one below it. */
const SHIFT = ["", "-translate-x-1.5 lg:-translate-x-3", "translate-x-1 lg:translate-x-2", "-translate-x-0.5", "translate-x-2 lg:translate-x-4", "-translate-x-1"];

function BoxLidsRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const all = resolveI18n(props.see_all_label_i18n, locale);
  const lids = ctx.categories
    .filter((c) => c.is_visible !== false)
    .map((c) => ({
      id: c.id,
      href: `/categories/${c.slug}`,
      name: (locale === "en" ? c.name_en : c.name_ar) || c.name,
      count: ctx.category_product_ids?.[c.id]?.length ?? 0,
    }))
    .filter((c) => c.count > 0)
    .slice(0, 6);
  const rows = all ? [...lids, { id: "all", href: "/products", name: all, count: 0 }] : lids;
  if (rows.length === 0) return null;
  const image = props.image_url.trim();
  // Words about departments would be untrue in a store without any.
  const heading = lids.length > 0 ? resolveI18n(props.heading_i18n, locale) : boxString("no_departments", locale);
  const sub = lids.length > 0 ? resolveI18n(props.sub_i18n, locale) : boxString("no_departments_sub", locale);

  return (
    <section data-box-lids className={cn("py-bk-section", image && "lg:py-0")}>
      <div
        className={cn(
          "mx-auto max-w-[max(90rem,75vw)]",
          rtl && "[direction:rtl]",
          image && "lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-stretch",
        )}
      >
        {image && (
          <div className="relative aspect-[4/5] overflow-hidden lg:order-2 lg:aspect-auto lg:min-h-[min(54rem,92svh)]">
            <Image src={image} alt="" fill sizes="(max-width: 1023px) 100vw, 60vw" unoptimized={!isOptimizableImageHost(image)} className="object-cover object-[50%_45%]" />
          </div>
        )}
        <div className={cn("px-4 text-bk-ink lg:flex lg:flex-col lg:justify-center lg:px-12 lg:py-16", image && "pt-8 lg:pt-16")}>
          {heading && (
            <h2 data-i18n-field={lids.length > 0 ? "heading_i18n" : undefined} className="font-bk-display text-[34px] font-bold leading-[1.3] text-balance lg:text-[52px]">
              {heading}
            </h2>
          )}
          {sub && (
            <p data-i18n-field={lids.length > 0 ? "sub_i18n" : undefined} className="mt-1.5 max-w-prose font-bk-body text-[15px] leading-relaxed text-bk-ink-soft lg:text-[17px]">
              {sub}
            </p>
          )}
          <ul className="mt-6 flex flex-col gap-[3px] px-2 lg:mt-9">
            {rows.map((r, i) => {
              const dark = i % 3 !== 1;
              return (
                <li key={r.id} className={SHIFT[i % SHIFT.length]}>
                  <StoreLink
                    href={r.href}
                    className={cn(
                      "group flex min-h-[68px] items-center justify-between gap-4 rounded-[3px] border-b-[9px] px-4 transition-transform duration-300 ease-out hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bk-ink motion-reduce:transform-none motion-reduce:transition-none lg:min-h-[88px] lg:px-6",
                      dark
                        ? "border-[color-mix(in_srgb,var(--bk-primary)_78%,black)] bg-bk-primary text-bk-on-primary"
                        : "border-[color-mix(in_srgb,var(--bk-accent)_80%,var(--bk-ink))] bg-bk-accent text-bk-on-accent",
                    )}
                  >
                    <span className="min-w-0 truncate font-bk-display text-[24px] font-semibold leading-normal lg:text-[32px]">{r.name}</span>
                    {r.count > 0 ? (
                      <span className="shrink-0 rounded-[2px] bg-bk-surface-alt px-2.5 py-1 font-bk-display text-[13px] font-semibold tabular-nums text-bk-ink lg:text-[15px]">
                        {pieceCount(r.count, locale)}
                      </span>
                    ) : (
                      <MaterialIcon name={rtl ? "arrow_back" : "arrow_forward"} className="text-2xl" />
                    )}
                  </StoreLink>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "box_lids",
  category: "products",
  name: { en: "Departments as lids", ar: "الأقسام على أغطية العلب" },
  description: {
    en: "One tall photo with your departments beside it as box lids, each with its live count.",
    ar: "صورة طويلة ويمها أقسامك على أغطية علب، وعلى كل غطاء عدد القطع.",
  },
  thumbnail: "/sections/box_lids.svg",
  valid_on: ["home", "about"],
  schema,
  defaultProps,
  render: BoxLidsRender,
};

registerSection(definition);
export default definition;
