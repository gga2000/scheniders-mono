// =====================================================================
// Section — ad_products («شفته بالإعلان؟»)
// =====================================================================
// The products now running in the shop's ads, one tap from the home page.
// Many people come back a day later remembering a video and not a name. The
// app fills `ctx.finding.ads` (the Meta sync plus the merchant's own picks)
// and it holds only what can be bought. Nothing to show, nothing drawn.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import { Section } from "./helpers/primitives";
import { ProductStrip } from "./helpers/product-strip";
import { ShelfHeading } from "./helpers/shelf-heading";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  sub_i18n: i18nStringOptional,
});

type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "شفته بالإعلان؟", en: "Saw it in an ad?", ku: "لە ڕیکلامدا بینیت؟" },
  sub_i18n: { ar: "تلكاه هنا.", en: "Find it here.", ku: "لێرە دەیدۆزیتەوە." },
};

function AdProductsRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const products = ctx.finding?.ads ?? [];
  if (products.length === 0) return null;
  const locale = ctx.runtime.locale;
  return (
    <Section density="dense" className="pt-bk-section">
      <ShelfHeading title={resolveI18n(props.heading_i18n, locale)} sub={resolveI18n(props.sub_i18n, locale)} locale={locale} />
      <ProductStrip products={products} locale={locale} voice={ctx.voice} />
    </Section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "ad_products",
  category: "products",
  name: { en: "Seen in an ad", ar: "شفته بالإعلان" },
  description: {
    en: "The products running in your ads now, found by themselves. Shows only while there is one.",
    ar: "المنتجات اللي إعلاناتها شغالة هسه، تنزل وحدها. يطلع بس إذا أكو إعلان شغال.",
  },
  showsWhen: { en: "Shows while one of your ads is running.", ar: "يظهر من يكون عندك إعلان شغال.", waitsFor: "moment" },
  thumbnail: "/sections/ad_products.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  render: AdProductsRender,
};

registerSection(definition);
export default definition;
