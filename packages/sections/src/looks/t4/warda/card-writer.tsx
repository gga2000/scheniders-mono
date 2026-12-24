// =====================================================================
// Section — card_writer
// =====================================================================
// The words come first, then the flowers: the shopper writes on a real
// looking card (or taps one of the shop's lines), then picks what it goes
// with. The gift opens in the page's gift flow with the words already on
// its card; without a gift flow it opens the product's page.
// =====================================================================

import { z } from "zod";
import { GIFT_MESSAGE_MAX, GIFT_OCCASION_IDS, resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { giftProducts } from "../../../helpers/gift-items";
import { liveProducts, toTile } from "../shell/product-tile";
import type { CardLine } from "./card-writer.client";
import { CardWriterClient } from "./card-writer.lazy";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  gifts_label_i18n: i18nStringOptional,
  /** Lines the shopper can tap, each for one occasion. */
  lines: z.array(z.object({ occasion: z.enum(GIFT_OCCASION_IDS), text_i18n: i18nStringSchema })).max(24),
  /** How many gifts are offered under the card. */
  max_gifts: z.number().int().min(0).max(12),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "اكتب الكارت", en: "Write the card", ku: "کارتەکە بنووسە" },
  gifts_label_i18n: { ar: "ويا أي هدية يروح؟", en: "Which gift does it go with?", ku: "لەگەڵ کام دیاری بڕوات؟" },
  lines: [
    { occasion: "birthday", text_i18n: { ar: "كل سنة وانت أحلى.", en: "Every year, even better.", ku: "هەموو ساڵێک جوانتر بیت." } },
    { occasion: "birthday", text_i18n: { ar: "عسى أيامك كلها ورد.", en: "May all your days bloom.", ku: "با هەموو ڕۆژەکانت گوڵ بن." } },
    { occasion: "love", text_i18n: { ar: "آسف، وانت تستاهل كل الورد.", en: "I'm sorry. You deserve every flower.", ku: "ببورە، تۆ شایەنی هەموو گوڵێکیت." } },
    { occasion: "love", text_i18n: { ar: "اشتاقيتلك.", en: "I miss you.", ku: "بیرت دەکەم." } },
    { occasion: "grad", text_i18n: { ar: "تعبك ما راح بلاش، مبروك.", en: "All that work paid off. Congratulations.", ku: "ماندووبوونت بە فیڕۆ نەچوو، پیرۆزە." } },
    { occasion: "grad", text_i18n: { ar: "فخورين بيك، والجاي أحلى.", en: "So proud of you. The best is ahead.", ku: "شانازیت پێوە دەکەین، داهاتوو جوانترە." } },
    { occasion: "baby", text_i18n: { ar: "نوّر البيت، يتربى بعزّكم.", en: "Welcome, little one.", ku: "ماڵەکەتان ڕووناک بوو." } },
    { occasion: "baby", text_i18n: { ar: "ألف مبروك المولود.", en: "Congratulations on the new baby.", ku: "پیرۆز بێت منداڵە نوێیەکە." } },
  ],
  max_gifts: 8,
};

function CardWriterRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const lines = props.lines.flatMap((l): CardLine[] => {
    const text = resolveI18n(l.text_i18n, locale).trim().slice(0, GIFT_MESSAGE_MAX);
    return text ? [{ occasion: l.occasion, text }] : [];
  });
  const gifts = giftProducts(liveProducts(ctx.products))
    .map(toTile)
    .filter((t) => t.left > 0)
    .slice(0, props.max_gifts);
  return (
    <CardWriterClient
      heading={resolveI18n(props.heading_i18n, locale)}
      giftsLabel={resolveI18n(props.gifts_label_i18n, locale)}
      lines={lines}
      gifts={gifts}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "card_writer",
  category: "products",
  name: { en: "Write the card", ar: "اكتب الكارت" },
  description: {
    en: "The shopper writes on the gift's card or taps a ready line, then picks the gift it goes with.",
    ar: "الزبون يكتب على كارت الهدية أو يختار جملة جاهزة، وبعدها يختار الهدية اللي يروح وياها.",
  },
  thumbnail: "/sections/card_writer.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  render: CardWriterRender,
};

registerSection(definition);
export default definition;
