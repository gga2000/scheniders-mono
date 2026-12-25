// =====================================================================
// Section — order_timeline («شلون توصلك؟»)
// =====================================================================
// Three or four steps from the order to the shopper's home, with a line
// that fills down the steps as they scroll into view. On the home page a
// dark band (the Showroom's walnut) that can carry two detail photos of
// the merchant's work; on the product page a light block. With
// `lead_step` on, the product's own making time («تنصنع خلال 10 إلى 14
// يوم») joins as the second step.
//
// Real only: the default steps say what every store on the platform does
// (you order, you follow it on the tracking page, you pay the courier in
// cash); a making time, workshop photos or assembly appear only from what
// the merchant sets, and a check at the door is never promised (that is
// the merchant's own switch). No steps left, nothing rendered.
//
// The light block keeps to the product page's column; the dark band to
// the page's content box, its words beside the steps on a wide screen.
// =====================================================================

import { z } from "zod";
import { leadTimeLine, resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import { readsRtl } from "./helpers/reading";
import type { TimelineStep } from "./order_timeline.client";
import { OrderTimelineClient } from "./order_timeline.lazy";

const schema = z.object({
  kicker_i18n: i18nStringOptional,
  heading_i18n: i18nStringOptional,
  lead_i18n: i18nStringOptional,
  /** "dark": the home page band. "light": a quiet block on the product page. */
  tone: z.enum(["dark", "light"]),
  /** Up to two close-up photos of the work (fabric, wood), each with a short caption. */
  photos: z
    .array(z.object({ image_url: z.string().describe("image"), caption_i18n: i18nStringOptional }))
    .max(2),
  steps: z.array(z.object({ title_i18n: i18nStringSchema, body_i18n: i18nStringOptional })).max(4),
  /** Product page: the product's own making time joins as the second step. */
  lead_step: z.boolean(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  kicker_i18n: { ar: "شلون توصلك", en: "How it reaches you", ku: "چۆن دەگاتە لات" },
  heading_i18n: { ar: "من الطلب لباب بيتك", en: "From your order to your door", ku: "لە داواکارییەوە بۆ بەردەم ماڵەکەت" },
  lead_i18n: undefined,
  tone: "dark",
  photos: [],
  steps: [
    {
      title_i18n: { ar: "تختار وتطلب", en: "You choose and order", ku: "هەڵدەبژێریت و داوا دەکەیت" },
      body_i18n: { ar: "تكتب عنوانك وتأكد طلبك. ما تدفع شي هسه.", en: "Add your address and confirm. Nothing to pay now.", ku: "ناونیشانەکەت بنووسە و داواکارییەکەت پشتڕاست بکەرەوە. ئێستا هیچ نادەیت." },
    },
    {
      title_i18n: { ar: "نجهّز طلبك", en: "We get it ready", ku: "داواکارییەکەت ئامادە دەکەین" },
      body_i18n: { ar: "وتتابعه خطوة بخطوة من صفحة تتبع الطلب.", en: "Follow it step by step on the order tracking page.", ku: "هەنگاو بە هەنگاو لە پەڕەی بەدواداچوون بەدوایدا بچۆ." },
    },
    {
      title_i18n: { ar: "يوصلك لباب البيت", en: "It comes to your door", ku: "دەگاتە بەردەم ماڵەکەت" },
      body_i18n: { ar: "وتدفع كاش للمندوب وقت الاستلام.", en: "You pay the courier in cash when it arrives.", ku: "لە کاتی وەرگرتن بە کاش پارە بە نێردەرەکە دەدەیت." },
    },
  ],
  lead_step: false,
};

/** The steps as drawn: the merchant's, with the product's making time as step two. */
export function timelineSteps(props: Props, ctx: SectionRenderContext): TimelineStep[] {
  const locale = ctx.runtime.locale;
  const steps: TimelineStep[] = props.steps
    .map((s, i) => ({ title: resolveI18n(s.title_i18n, locale), body: resolveI18n(s.body_i18n, locale), field: `steps[${i}]` }))
    .filter((s) => s.title);
  const lead = props.lead_step && ctx.product ? leadTimeLine(ctx.product, locale) : null;
  if (lead && steps.length > 0) {
    steps.splice(1, 0, {
      title: lead,
      body: locale === "en" ? "Made for you after you order." : locale === "ku" ? "دوای داواکاری بۆت دروست دەکرێت." : "تنصنع إلك بعد ما تطلب.",
    });
  }
  return steps.slice(0, 5);
}

function OrderTimelineRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const steps = timelineSteps(props, ctx);
  if (steps.length === 0) return null;
  const locale = ctx.runtime.locale;
  return (
    <OrderTimelineClient
      rtl={readsRtl(locale)}
      tone={props.tone}
      kicker={resolveI18n(props.kicker_i18n, locale)}
      heading={resolveI18n(props.heading_i18n, locale)}
      lead={resolveI18n(props.lead_i18n, locale)}
      photos={props.photos
        .filter((p) => p.image_url.trim())
        .map((p) => ({ image: p.image_url, caption: resolveI18n(p.caption_i18n, locale) }))}
      steps={steps}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "order_timeline",
  category: "trust",
  name: { en: "Order timeline", ar: "خطوات الطلب" },
  description: {
    en: "The steps from the order to the shopper's door, with a line that fills as they scroll, and room for two photos of your work.",
    ar: "الخطوات من الطلب لباب الزبون، ويا خط يتعبى وهو ينزل، ومكان لصورتين من شغلك.",
  },
  thumbnail: "/sections/order_timeline.svg",
  valid_on: ["home", "product"],
  schema,
  defaultProps,
  render: OrderTimelineRender,
};

registerSection(definition);
export default definition;
