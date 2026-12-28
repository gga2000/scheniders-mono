// =====================================================================
// Section — job_picker
// =====================================================================
// «What's the job today?»: the shopper picks the work (drill, cut, fasten,
// measure…) and gets a dense order list of the tools for it, each line with
// its photo, first two facts, price and its own add button. A job is one of
// the shop's categories under a plain name; «عروض» or «وصل جديد» is none.
// =====================================================================

import { z } from "zod";
import { EXAMPLE_PRODUCT_ID_PREFIX, resolveI18n } from "@scheniders/shared";
import { namesAKind } from "@scheniders/shared/category-kind";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import type { Product } from "../../../types";
import { slugInLink } from "../../../helpers/slug-in-link";
import { cardFacts, productSpecs, showable, toAddItem } from "../kit";
import type { Job } from "./job_picker.client";
import { JobPickerClient } from "./job_picker.lazy";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  /** Each job points at a category; empty = the shop's own categories. */
  items: z
    .array(
      z.object({
        label_i18n: i18nStringOptional,
        href: z.string().describe("category").optional(),
        job_icon: z.enum(["drill", "cut", "fasten", "measure", "none"]),
      }),
    )
    .max(6),
});
export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "شنو الشغل اليوم؟", en: "What's the job today?", ku: "ئەمڕۆ کارەکە چییە؟" },
  items: [],
};

export function resolveJobs(props: Props, ctx: SectionRenderContext): Job[] {
  const { locale } = ctx.runtime;
  const pool = showable(ctx.products);
  const members = ctx.category_product_ids ?? {};
  const inCategory = (id: string) => pool.filter((p) => p.category_id === id || members[id]?.includes(p.id));
  const job = (key: string, label: string, href: string, icon: Job["icon"], products: Product[]): Job[] =>
    label && products.length > 0
      ? [
          {
            key,
            label,
            href,
            icon,
            rows: products.slice(0, 5).map((p) => {
              const f = cardFacts(p);
              return {
                item: toAddItem(p),
                name: f.name,
                href: f.href,
                needsChoice: f.needsChoice,
                facts: productSpecs(p, locale)
                  .slice(0, 2)
                  .map((s) => `${s.label}: ${s.value}`),
              };
            }),
          },
        ]
      : [];
  const own = () =>
    ctx.categories
      .filter((c) => namesAKind(c.name))
      .flatMap((c) => job(c.id, c.name, `/categories/${encodeURIComponent(c.slug ?? c.id)}`, null, inCategory(c.id)))
      .slice(0, 4);
  if (props.items.length === 0) return own();
  const examples = pool.length > 0 && pool.every((p) => p.id.startsWith(EXAMPLE_PRODUCT_ID_PREFIX));
  const share = Math.max(1, Math.floor(pool.length / props.items.length));
  const jobs = props.items.flatMap((it, i) => {
    const href = it.href?.trim() ?? "";
    const slug = slugInLink(href, "categories");
    const cat = slug ? ctx.categories.find((c) => (c.slug ?? c.id) === slug) : undefined;
    const label = resolveI18n(it.label_i18n, locale).trim() || cat?.name || "";
    const icon = it.job_icon === "none" ? null : it.job_icon;
    return job(`${i}`, label, href, icon, examples ? pool.slice(i * share, (i + 1) * share) : cat ? inCategory(cat.id) : []);
  });
  return jobs.length > 1 ? jobs : own();
}

function JobPicker({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const jobs = resolveJobs(props, ctx);
  if (jobs.length < 2) return null;
  return <JobPickerClient jobs={jobs} heading={resolveI18n(props.heading_i18n, ctx.runtime.locale).trim()} locale={ctx.runtime.locale} />;
}

const definition: SectionDefinition<Props> = {
  type: "job_picker",
  category: "products",
  name: { en: "Pick the job, get the tools", ar: "اختار الشغل وتطلع عدّته" },
  description: {
    en: "Jobs as big tabs, and a quick order list of the tools for each one.",
    ar: "الشغل كأزرار كبيرة، وتحتها قائمة طلب سريعة بعدّة كل شغل.",
  },
  showsWhen: {
    en: "Needs 2 jobs, each with products in its category. Categories like “Offers” and “New arrivals” are not a job.",
    ar: "يحتاج شغلين، وبتصنيف كل شغل منتجات. تصنيفات مثل «عروض» و«وصل جديد» ما تنحسب شغل.",
    at: "categories",
  },
  thumbnail: "/sections/job_picker.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  render: JobPicker,
  needsProductAttributes: true,
  needsFullCatalogue: true,
};

registerSection(definition);
export default definition;
