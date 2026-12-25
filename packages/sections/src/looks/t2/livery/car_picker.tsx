// =====================================================================
// Section — car_picker
// =====================================================================
// Open sky, a car, one very large line, and a number plate the shopper
// writes their own car on. The plate starts a WhatsApp message to the shop
// that already names the car, or searches the shop for it, and the product
// pages remember it (car_check). Nothing here says that a part fits. With no
// photo of a road, the first product stands beside the line on a card.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { cn } from "../../../helpers/utils";
import { resolveTenantWhatsapp, whatsappDigits } from "../../../helpers/whatsapp";
import { LIVERY_ID } from "../ids";
import { flow, showable, starterPhoto } from "../kit";
import { Pic } from "../pic";
import { CarPlate } from "./car.lazy";
import { Paint } from "../paint";
import { LIVERY_PARTS } from "./css";

const schema = z.object({
  headline_i18n: i18nStringOptional,
  image_url: z.string().describe("image"),
  cta_label_i18n: i18nStringOptional,
  /** Cars offered while the shopper types. */
  cars: z.array(z.string()).max(60),
  show_search: z.boolean(),
});
export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  headline_i18n: { ar: "شنو سيارتك؟", en: "What do you drive?", ku: "ئۆتۆمبێلت چییە؟" },
  image_url: "",
  cta_label_i18n: { ar: "شنو يركب عليها؟", en: "What fits it?", ku: "چی بۆی دەگونجێت؟" },
  cars: [],
  show_search: true,
};

function CarPicker({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const { locale } = ctx.runtime;
  const road = props.image_url.trim() || starterPhoto(ctx.products, LIVERY_ID);
  // The starter photo has a wide twin for computers, loaded only there.
  const wide = props.image_url.trim() ? "" : starterPhoto(ctx.products, LIVERY_ID, "hero-wide");
  const product = road ? null : showable(ctx.products)[0]?.image_url;
  const headline = resolveI18n(props.headline_i18n, locale).trim();
  const wa = resolveTenantWhatsapp(ctx.tenant);
  return (
    <section className={cn("relative -mt-16 overflow-hidden bg-bk-surface lg:-mt-20", flow(locale))}>
      <Paint look="livery" css={LIVERY_PARTS} />
      <div className={cn("relative h-[min(82svh,760px)] min-h-[520px] lg:h-[min(86svh,900px)]", product && "mx-auto flex max-w-[96rem] flex-col lg:block")}>
        {!road && <span aria-hidden="true" className="lv-stripes lv-in absolute -inset-y-1/4 left-[40%] w-[20%] [--from:-200%] lg:left-[26%] lg:w-[16%]" />}
        {road && (
          <div className="lv-zoom absolute inset-0">
            <Pic src={road} alt="" mode="fill" priority sizes="100vw" className={cn("object-[42%_100%] lg:object-[50%_78%]", wide && "lg:hidden")} />
            {wide && <Pic src={wide} alt="" mode="fill" sizes="100vw" className="hidden origin-bottom-left scale-[1.45] object-bottom lg:block" />}
          </div>
        )}
        {headline && (
          <h1
            data-i18n-field="headline_i18n"
            className={cn("lv-in relative mx-auto max-w-[96rem] text-balance px-4 pt-20 font-bk-display text-[clamp(74px,23.6vw,300px)] font-black leading-[0.98] text-bk-ink lg:px-10 lg:pt-24 lg:text-[clamp(140px,16.5vw,290px)]", product && "w-full lg:mx-0 lg:w-[60%] lg:pt-32 lg:text-[clamp(110px,11.5vw,184px)]")}
          >
            {headline}
          </h1>
        )}
        {product && (
          <div className="lv-in relative mx-4 mb-24 mt-5 min-h-0 flex-1 overflow-hidden rounded-[28px] bg-bk-surface-alt lg:absolute lg:bottom-10 lg:end-10 lg:top-28 lg:m-0 lg:w-[38%] lg:rounded-[36px]">
            <Pic src={product} alt="" priority sizes="(max-width:1024px) 100vw, 40vw" className="p-6 lg:p-10" />
          </div>
        )}
      </div>
      <div className="relative mx-auto -mt-16 max-w-[96rem] px-4 pb-2 lg:-mt-24 lg:px-10">
        <div className="lg:ml-auto lg:max-w-3xl">
        <CarPlate
          cars={props.cars}
          locale={locale}
          whatsapp={wa ? `https://wa.me/${whatsappDigits(wa)}` : null}
          cta={resolveI18n(props.cta_label_i18n, locale).trim() || resolveI18n(defaultProps.cta_label_i18n, locale)}
          search={props.show_search}
        />
        </div>
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "car_picker",
  category: "hero",
  name: { en: "Which car do you have", ar: "شنو سيارتك" },
  description: {
    en: "The shopper writes their car on a number plate, then asks you on WhatsApp or searches the shop.",
    ar: "الزبون يكتب سيارته على رقم، وبعدها يسألك على واتساب أو يدوّر بالمتجر.",
  },
  thumbnail: "/sections/car_picker.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  render: CarPicker,
};

registerSection(definition);
export default definition;
