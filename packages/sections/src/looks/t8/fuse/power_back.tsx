// =====================================================================
// Section — power_back
// =====================================================================
// A room without electricity: a dead bulb, a switch box and one big lever,
// lying on the side of the grid. The shopper throws it over to the battery,
// the bulb flickers, and the room and the whole page turn from black to
// yellow. «إجت!» Thrown back, it is dark again; a shopper who scrolls on
// without touching it gets the light anyway.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { PowerBackClient } from "./power_back.lazy";

const schema = z.object({
  dark_heading_i18n: i18nStringSchema,
  lit_heading_i18n: i18nStringSchema,
  /** What the lever is thrown from, and to. */
  from_label_i18n: i18nStringOptional,
  to_label_i18n: i18nStringOptional,
  hint_i18n: i18nStringOptional,
  button_label_i18n: i18nStringOptional,
  button_href: z.string().optional(),
  /** The whole page is dark until the light is back. */
  page_follows: z.boolean(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  dark_heading_i18n: { ar: "راحت الكهرباء؟", en: "Power cut?", ku: "کارەبا ڕۆیشت؟" },
  lit_heading_i18n: { ar: "إجت!", en: "It's back!", ku: "هاتەوە!" },
  from_label_i18n: { ar: "الوطنية", en: "The grid", ku: "نیشتمانی" },
  to_label_i18n: { ar: "بطاريتك", en: "Your battery", ku: "پاترییەکەت" },
  hint_i18n: { ar: "اسحب العتلة", en: "Throw the lever", ku: "دەسکەکە ڕابکێشە" },
  button_label_i18n: { ar: "شوف شنو يشغّل بيتك", en: "See what runs your home", ku: "ببینە چی ماڵەکەت کار پێدەکات" },
  button_href: "/products",
  page_follows: true,
};

function PowerBackRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  return (
    <PowerBackClient
      // On a page that reads the other way the lever lies on the other side.
      key={locale}
      dark={resolveI18n(props.dark_heading_i18n, locale)}
      lit={resolveI18n(props.lit_heading_i18n, locale)}
      from={resolveI18n(props.from_label_i18n, locale)}
      to={resolveI18n(props.to_label_i18n, locale)}
      hint={resolveI18n(props.hint_i18n, locale)}
      button={props.button_href ? { label: resolveI18n(props.button_label_i18n, locale), href: props.button_href } : null}
      follows={props.page_follows}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "power_back",
  category: "hero",
  name: { en: "The power is back", ar: "إجت الكهرباء" },
  description: {
    en: "A dark room and one big lever. The shopper throws it from the grid to the battery, the bulb flickers on and the whole store turns yellow.",
    ar: "غرفة ظلمة وعتلة كبيرة. الزبون يسحبها من الوطنية للبطارية، الگلوب يشتغل والمتجر كله يصير أصفر.",
  },
  thumbnail: "/sections/power_back.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  render: PowerBackRender,
};

registerSection(definition);
export default definition;
