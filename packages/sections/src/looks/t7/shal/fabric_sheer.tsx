// =====================================================================
// Section — fabric_sheer
// =====================================================================
// «يشف لو لا؟»: the question asked before every scarf here, answered the
// way it is answered in the shop, with a hand behind the cloth. The shop's
// fabrics hang on a line in the sun; the shopper pulls the line, each one
// passes over the hand, and she sees for herself. The word printed on it
// says the same: «يشف», «شوية», «ما يشف». How much each lets through is
// the merchant's own number, never a guess of ours.
// =====================================================================

import { z } from "zod";
import { resolveI18n, type LocaleCode } from "@scheniders/shared";
import { i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { resolveTenantWhatsapp, whatsappDigits } from "../../../helpers/whatsapp";
import { chooseProducts, slim } from "../../t3/shared";
import { tell } from "../tell";
import { FabricSheerClient } from "./fabric_sheer.lazy";
import { namedIn } from "./named";
import { finished, hexOrEmpty } from "../finished";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  fabrics: z
    .array(
      z.object({
        /** Products with this word in them are this fabric. */
        label_i18n: i18nStringSchema,
        /** How much is seen through it: 0 nothing, 100 nearly everything. */
        shows: z.number().int().min(0).max(100),
        hex: hexOrEmpty,
      }),
    )
    .min(2)
    .max(6),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "يشف لو لا؟", en: "Sheer or not?", ku: "پشتی دیارە؟" },
  fabrics: [
    { label_i18n: { ar: "شيفون", en: "Chiffon", ku: "شیفۆن" }, shows: 65, hex: "#dfc6a4" },
    { label_i18n: { ar: "حرير", en: "Silk", ku: "ئاوریشم" }, shows: 30, hex: "#a98bd0" },
    { label_i18n: { ar: "ستان", en: "Satin", ku: "ساتان" }, shows: 8, hex: "#8f0f2c" },
    { label_i18n: { ar: "جيرسي", en: "Jersey", ku: "جێرسی" }, shows: 2, hex: "#1d1a20" },
  ],
};

/** What the merchant's number means to the one who will wear it. */
export function answerOf(shows: number, locale: LocaleCode): string {
  if (shows >= 45) return resolveI18n({ ar: "يشف", en: "Sheer", ku: "دیارە" }, locale);
  if (shows >= 15) return resolveI18n({ ar: "شوية", en: "A little", ku: "کەمێک" }, locale);
  return resolveI18n({ ar: "ما يشف", en: "Not sheer", ku: "دیار نییە" }, locale);
}

function FabricSheerRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const filled = finished(props.fabrics, (f) => f.hex !== "" && resolveI18n(f.label_i18n, locale) !== "", defaultProps.fabrics, 2);
  const names = filled.map((f) => resolveI18n(f.label_i18n, locale));
  // On a product's page it speaks about that product's cloth, or not at all.
  const own = ctx.product ? filled.findIndex((f) => ctx.product && namedIn(ctx.product, f.label_i18n, locale)) : 0;
  if (own < 0) return null;
  const ours = chooseProducts([], ctx, ctx.products.length).filter((p) => p.id !== ctx.product?.id);
  const fabrics = filled.map((f, i) => {
    const found = ours.find((p) => namedIn(p, f.label_i18n, locale));
    return { name: names[i], hex: f.hex, shows: f.shows, answer: answerOf(f.shows, locale), product: found ? slim(found) : null };
  });
  const digits = whatsappDigits(resolveTenantWhatsapp(ctx.tenant) ?? "");
  const message = tell(locale, "مرحبا، أريد أسأل عن القماش: يشف لو لا؟", "Hi, I have a question about the fabric: is it sheer?", "سڵاو، پرسیارێکم هەیە دەربارەی قوماشەکە: پشتی دیارە؟");
  const ask = digits && !fabrics.some((f) => f.product) ? { href: `https://wa.me/${digits}?text=${encodeURIComponent(message)}`, label: tell(locale, "اسألينا عن القماش", "Ask us about the fabric", "دەربارەی قوماشەکە بپرسە") } : null;
  return <FabricSheerClient heading={resolveI18n(props.heading_i18n, locale)} fabrics={fabrics} start={own} ask={ask} locale={locale} />;
}

const definition: SectionDefinition<Props> = {
  type: "fabric_sheer",
  category: "products",
  name: { en: "Sheer or not?", ar: "يشف لو لا؟" },
  description: {
    en: "Your fabrics hang on a line in the sun. The shopper pulls each one over a hand and sees how much shows through. You say how sheer each fabric is.",
    ar: "أقمشتك معلقة على حبل بالشمس. الزبونة تسحب كل وحدة فوگ الإيد وتشوف شكد تشف. إنت تحدد شكد يشف كل قماش.",
  },
  thumbnail: "/sections/fabric_sheer.svg",
  valid_on: ["home", "product", "category", "about"],
  needsFullCatalogue: true,
  schema,
  defaultProps,
  render: FabricSheerRender,
};

registerSection(definition);
export default definition;
