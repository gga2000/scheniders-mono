// =====================================================================
// Section — sound_up
// =====================================================================
// «علّي الصوت»: a red wall with a speaker and one volume knob. The shopper
// turns the knob: the cone jumps to an Iraqi rhythm, the letters grow fat
// and powder flies. Each loudness is somebody's: silence, for you alone, the
// room, the gathering, the whole street, and the bar under the knob shows
// the shop's product that is that loud. Nothing sounds until the shopper
// presses the small button for it.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { picksFrom } from "../../../helpers/picked-products";
import { finished } from "../../t7/finished";
import { bandsOf, KINDS } from "./loudness";
import { SoundUpClient } from "./sound_up.lazy";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  bands: z
    .array(
      z.object({
        /** How loud, and the words that find its product. */
        kind: z.enum(KINDS),
        word_i18n: i18nStringSchema,
        product_ids: z.array(z.string()).max(6),
      }),
    )
    .min(2)
    .max(5),
  /** The small button that lets the shopper hear the rhythm. */
  sound: z.boolean(),
  button_label_i18n: i18nStringOptional,
  button_href: z.string().optional(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "علّي الصوت", en: "Turn it up", ku: "دەنگ بەرز بکەوە" },
  bands: [
    { kind: "quiet", word_i18n: { ar: "ساكت", en: "Silence", ku: "بێدەنگ" }, product_ids: [] },
    { kind: "alone", word_i18n: { ar: "إلك وحدك", en: "Just you", ku: "تەنها بۆ تۆ" }, product_ids: [] },
    { kind: "room", word_i18n: { ar: "للغرفة", en: "The room", ku: "بۆ ژوور" }, product_ids: [] },
    { kind: "crowd", word_i18n: { ar: "للگعدة", en: "The gathering", ku: "بۆ کۆبوونەوە" }, product_ids: [] },
    { kind: "street", word_i18n: { ar: "يسمعك الشارع", en: "The whole street", ku: "هەموو شەقام" }, product_ids: [] },
  ],
  sound: true,
  button_label_i18n: { ar: "شوف السماعات", en: "See the shop", ku: "هێدفۆنەکان ببینە" },
  button_href: "/products",
};

function SoundUpRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const bands = finished(props.bands, (b) => resolveI18n(b.word_i18n, locale) !== "", defaultProps.bands, 2);
  return (
    <SoundUpClient
      heading={resolveI18n(props.heading_i18n, locale)}
      bands={bandsOf(bands, ctx)}
      sound={props.sound}
      button={props.button_href ? { label: resolveI18n(props.button_label_i18n, locale), href: props.button_href } : null}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "sound_up",
  category: "hero",
  name: { en: "Turn the sound up", ar: "علّي الصوت" },
  description: {
    en: "A speaker and a volume knob the shopper turns. The cone jumps, the letters grow, and each loudness shows your product for it.",
    ar: "سبيكر ودكمة صوت الزبون يفرّها بإصبعه. السبيكر ينبض والحروف تكبر، وكل درجة صوت تطلّع منتجك اللي يناسبها.",
  },
  thumbnail: "/sections/sound_up.svg",
  valid_on: ["home"],
  // It looks through the whole shop, not the home page's first few.
  needsFullCatalogue: true,
  schema,
  defaultProps,
  picks: picksFrom("bands", "product_ids"),
  render: SoundUpRender,
};

registerSection(definition);
export default definition;
