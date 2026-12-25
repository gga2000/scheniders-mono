// =====================================================================
// Section — gift_flow
// =====================================================================
// Send a gift in three steps, in a sheet that rises from the bottom:
//   1. the card: it fills in as the shopper types (140 characters), with
//      the merchant's ready messages for the occasion and «بدون اسمي»;
//   2. who it is for: the receiver's name, number and address, the
//      delivery day and window from the store's schedule, and
//      «خليها مفاجأة»;
//   3. from you: the sender's name and number, who pays, an extra the
//      merchant marked as an add-on, and the total.
// The order's customer is the SENDER, so every confirmation goes to them;
// the receiver is only the courier's contact (shared `deliveryContact`).
//
// On the home page it draws the card-writer teaser and opens for the gift a
// rail card names. On a product page it draws «أهديها» for that product;
// a product sold in sizes or colours is sent as the one the shopper picks
// (the page's picker, or a plain list under the button when the page has
// none), never as the product alone, which the checkout would refuse.
// Nothing is invented: the messages are the merchant's, the payment
// choices are the ones they allow, and the days come from their schedule.
// =====================================================================

import { liveOffersOf } from "./helpers/offer-basket";
import { z } from "zod";
import { GIFT_ANONYMOUS_SIGNATURE, GIFT_OCCASION_IDS, resolveI18n, type GiftPayer, type LocaleCode } from "@scheniders/shared";
import { i18nStringOptional } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import { isBoxProduct } from "./helpers/box";
import { giftExtras, giftProducts, toGiftItem } from "./helpers/gift-items";
import { pickerOnPage } from "./helpers/variant-store";
import type { ReadyMessage } from "./gift_flow.client";
import { GiftFlowClient } from "./gift_flow.lazy";

const messageSchema = z.object({
  occasion: z.enum(GIFT_OCCASION_IDS),
  text_i18n: i18nStringOptional,
});

const schema = z.object({
  teaser_heading_i18n: i18nStringOptional,
  teaser_body_i18n: i18nStringOptional,
  /** The words on the little card in the teaser; empty hides the card. */
  teaser_card_i18n: i18nStringOptional,
  /** Ready messages the shopper can tap, per occasion. */
  messages: z.array(messageSchema).max(40),
  /** The sender pays first by transfer; the shop sends the details after it confirms. */
  pay_by_transfer: z.boolean(),
  /** How the merchant takes a transfer, e.g. «زين كاش أو كي كارد». */
  transfer_hint_i18n: i18nStringOptional,
  /** The receiver pays the courier on delivery. */
  pay_on_delivery: z.boolean(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  teaser_heading_i18n: { ar: "الكارت بكلامك", en: "The card, in your words", ku: "کارتەکە بە قسەی خۆت" },
  teaser_body_i18n: {
    ar: "اكتب اللي بقلبك، ونطبعه ونحطه ويّا الهدية.",
    en: "Write what you feel; we print it and put it with the gift.",
    ku: "ئەوەی لە دڵتدایە بنووسە، چاپی دەکەین و لەگەڵ دیارییەکە دایدەنێین.",
  },
  teaser_card_i18n: {
    ar: "كل سنة وانت أحلى، عيد ميلاد سعيد.",
    en: "Happy birthday, every year sweeter.",
    ku: "ساڵت پیرۆز، هەموو ساڵێک جوانتر.",
  },
  messages: [
    { occasion: "birthday", text_i18n: { ar: "كل سنة وانت أحلى، عيد ميلاد سعيد.", en: "Happy birthday, every year sweeter.", ku: "ساڵت پیرۆز، هەموو ساڵێک جوانتر." } },
    { occasion: "birthday", text_i18n: { ar: "عسى أيامك كلها ورد.", en: "May all your days bloom.", ku: "با هەموو ڕۆژەکانت گوڵ بن." } },
    { occasion: "baby", text_i18n: { ar: "ألف مبروك المولود، يتربى بعزّكم.", en: "Congratulations on the new baby.", ku: "پیرۆز بێت منداڵە نوێیەکە." } },
    { occasion: "baby", text_i18n: { ar: "الحمد لله على السلامة، نوّر البيت.", en: "So glad you are both well. Welcome, little one.", ku: "سوپاس بۆ خوا بۆ سەلامەتی، ماڵەکەتان ڕووناک بوو." } },
    { occasion: "grad", text_i18n: { ar: "مبروك التخرج، تعبك ما راح بلاش.", en: "Congratulations, all that work paid off.", ku: "دەرچوونت پیرۆز بێت، ماندووبوونت بە فیڕۆ نەچوو." } },
    { occasion: "grad", text_i18n: { ar: "فخورين بيك، والجاي أحلى.", en: "So proud of you. The best is ahead.", ku: "شانازیت پێوە دەکەین، داهاتوو جوانترە." } },
    { occasion: "love", text_i18n: { ar: "آسف، وانت تستاهل كل الورد.", en: "I'm sorry. You deserve every flower.", ku: "ببورە، تۆ شایەنی هەموو گوڵێکیت." } },
    { occasion: "love", text_i18n: { ar: "بس حبيت أذكّرك إنك غالي.", en: "Just reminding you how dear you are.", ku: "تەنها ویستم بیرت بخەمەوە کە چەند خۆشەویستیت." } },
  ],
  pay_by_transfer: true,
  transfer_hint_i18n: undefined,
  pay_on_delivery: true,
};

/** The payment choices offered, in order. A store that turned both off
 *  still takes the order: the receiver paying on delivery is cash on
 *  delivery, which every store does. */
export function giftPayers(props: Pick<Props, "pay_by_transfer" | "pay_on_delivery">): GiftPayer[] {
  const out: GiftPayer[] = [];
  if (props.pay_by_transfer) out.push("sender");
  if (props.pay_on_delivery) out.push("recipient");
  return out.length > 0 ? out : ["recipient"];
}

/** The merchant's ready messages in this locale, empty ones dropped. */
export function readyMessages(props: Pick<Props, "messages">, locale: LocaleCode): ReadyMessage[] {
  const out: ReadyMessage[] = [];
  for (const m of props.messages) {
    const text = resolveI18n(m.text_i18n, locale).trim();
    if (text) out.push({ occasion: m.occasion, text });
  }
  return out;
}

/** How many gifts the sheet can open for: the rail's, with room to spare. */
const MAX_FLOW_ITEMS = 48;

function GiftFlowRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const product = ctx.product;
  // A box is filled in its builder; the sheet sends one finished gift. An
  // extra is a gift too on its own page (a box of chocolates, a balloon).
  if (product && isBoxProduct(product)) return null;
  const items = (product ? [product] : giftProducts(ctx.products).slice(0, MAX_FLOW_ITEMS)).map((p) =>
    toGiftItem(p, locale),
  );
  const commerce = ctx.tenant.store_config_v2?.commerce;
  const schedule = commerce?.delivery_schedule?.enabled === true ? commerce.delivery_schedule : null;
  return (
    <GiftFlowClient
      mode={product ? "product" : "teaser"}
      tenantId={ctx.tenant.id}
      locale={locale}
      items={items}
      // Only what the choice reads, not the whole product.
      variantSource={
        product && items[0]?.soldByVariant
          ? {
              id: product.id,
              variants: product.variants,
              sold_by_variant: product.sold_by_variant,
              stock_quantity: product.stock_quantity,
              reserved_quantity: product.reserved_quantity,
            }
          : null
      }
      pickerOnPage={pickerOnPage(ctx.runtime)}
      occasionOnPage={!product && (ctx.runtime.page_section_types?.includes("occasion_picker") ?? false)}
      extras={giftExtras(ctx.products)
        .filter((p) => p.id !== product?.id)
        .slice(0, 3)
        .map((p) => toGiftItem(p, locale))}
      messages={readyMessages(props, locale)}
      payers={giftPayers(props)}
      transferHint={resolveI18n(props.transfer_hint_i18n, locale).trim()}
      teaser={{
        heading: resolveI18n(props.teaser_heading_i18n, locale),
        body: resolveI18n(props.teaser_body_i18n, locale),
        card: resolveI18n(props.teaser_card_i18n, locale),
      }}
      anonymousSignature={GIFT_ANONYMOUS_SIGNATURE[locale]}
      schedule={schedule}
      shipping={commerce?.shipping ?? null}
      offers={liveOffersOf(ctx.tenant)}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "gift_flow",
  category: "products",
  name: { en: "Gift flow", ar: "إرسال هدية" },
  description: {
    en: "Write the card, say who it is for and when, and choose who pays. On the home page it shows the card teaser; on a product page, the «Gift it» button.",
    ar: "اكتب الكارت، حدّد لمن وإيمتى، واختار منو يدفع. بالرئيسية يطلع إعلان الكارت، وبصفحة المنتج زر «أهديها».",
  },
  showsWhen: { en: "Opens when the shopper sends a gift. Give it a heading and its card shows on the page too.", ar: "ينفتح للزبون لما يريد يدز هدية. وإذا كتبتله عنوان، يطلع إعلان الكارت بالصفحة هم.", waitsFor: "moment" },
  thumbnail: "/sections/gift_flow.svg",
  valid_on: ["home", "product"],
  schema,
  defaultProps,
  render: GiftFlowRender,
};

registerSection(definition);
export default definition;
