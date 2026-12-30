// =====================================================================
// Section — seen_lately («شفتها قبل شوية»)
// =====================================================================
// The products this phone opened lately, newest first, with today's price.
// The list lives in a cookie on the shopper's own phone (SEEN_COOKIE) and
// the shopper can clear it. The app fills `ctx.finding.seen`, without the
// product on the page and without what can no longer be bought.
// =====================================================================

import { z } from "zod";
import { SEEN_COOKIE, resolveI18n } from "@scheniders/shared";
import { speaker } from "@scheniders/shared/voice";
import { i18nStringSchema } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import { findingString } from "./helpers/finding-strings";
import { ProductStrip } from "./helpers/product-strip";
import { SeenLatelyClient } from "./seen_lately.lazy";

const schema = z.object({ heading_i18n: i18nStringSchema });

type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "شفتها قبل شوية", en: "You saw these", ku: "پێش کەمێک بینیتن" },
};

function SeenLatelyRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const products = ctx.finding?.seen ?? [];
  if (products.length === 0) return null;
  const locale = ctx.runtime.locale;
  const say = speaker(ctx.voice);
  return (
    <SeenLatelyClient
      title={resolveI18n(props.heading_i18n, locale)}
      clear={say(findingString("clear", locale))}
      clearLabel={say(findingString("clearLabel", locale))}
      cookie={SEEN_COOKIE}
      locale={locale}
    >
      <ProductStrip products={products} locale={locale} size="sm" voice={ctx.voice} />
    </SeenLatelyClient>
  );
}

const definition: SectionDefinition<Props> = {
  type: "seen_lately",
  category: "products",
  name: { en: "Seen lately", ar: "شفتها قبل شوية" },
  description: {
    en: "The products this shopper opened lately, with today's price. Shows only after the first one.",
    ar: "المنتجات اللي فتحها الزبون قبل شوية وبسعر اليوم. يطلع بس بعد ما يفتح منتج.",
  },
  showsWhen: { en: "Shows once the shopper has opened a product.", ar: "يظهر للزبون بعد ما يفتح منتج.", waitsFor: "moment" },
  thumbnail: "/sections/seen_lately.svg",
  valid_on: ["home", "product", "category", "search", "cart"],
  schema,
  defaultProps,
  render: SeenLatelyRender,
};

registerSection(definition);
export default definition;
