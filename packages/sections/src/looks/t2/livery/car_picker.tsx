// =====================================================================
// Section — car_picker
// =====================================================================
// A car on an open road under one very large line, and a number plate the
// shopper writes their own car on. Said, the car on the road answers with its
// lights, and the products whose cars the merchant wrote answer with what
// fits; with none, the button starts a WhatsApp message to the shop that
// already names the car, or searches the shop for it. The cards and product
// pages remember it (car-badge, car_check). The road is the look's own; a shop
// can put its own photo there, or open on its first product in stock, which
// stands beside the line on a card.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { resolveTenantWhatsapp, whatsappDigits } from "../../../helpers/whatsapp";
import { WholePhoto } from "../../../helpers/whole-photo";
import { Art, photosOf } from "../../t5/scene";
import { LIVERY_ID } from "../ids";
import { fillsBox, flow, longLine, productHref, showable, t2String } from "../kit";
import { Paint } from "../paint";
import { isCutOut, Pic } from "../pic";
import type { FitProduct } from "./car.client";
import { CarHome } from "./car.lazy";
import { LIVERY_PARTS, ROAD, WIDE_ROAD } from "./css";
import { carFitLine } from "./fits";
import { Road } from "./road.lazy";

const road = photosOf(LIVERY_ID);

const schema = z.object({
  headline_i18n: i18nStringOptional,
  /** The look's own road with its car. On unless turned off; the shop's own photo takes its place. */
  show_scene: z.boolean().optional().catch(undefined),
  image_url: z.string().describe("image"),
  cta_label_i18n: i18nStringOptional,
  /** Cars offered under the plate before the ones on the products and the common ones. */
  cars: z.array(z.string()).max(60),
  show_search: z.boolean(),
});
export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  headline_i18n: { ar: "شنو سيارتك؟", en: "What do you drive?", ku: "ئۆتۆمبێلت چییە؟" },
  show_scene: true,
  image_url: "",
  cta_label_i18n: { ar: "شنو يركب عليها؟", en: "What fits it?", ku: "چی بۆی دەگونجێت؟" },
  cars: [],
  show_search: true,
};

function CarPicker({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const { locale } = ctx.runtime;
  const own = props.image_url.trim();
  const ours = !own && props.show_scene !== false;
  const product = own || ours ? null : showable(ctx.products)[0]?.image_url;
  const headline = resolveI18n(props.headline_i18n, locale).trim();
  const wa = resolveTenantWhatsapp(ctx.tenant);
  const fitting = showable(ctx.products).flatMap((p): FitProduct[] => {
    const cars = carFitLine(p);
    return cars && p.image_url ? [{ id: p.id, name: cardName(p), href: productHref(p), image_url: p.image_url, price: p.price, cars }] : [];
  });
  const plate = (
    <CarHome
      products={fitting}
      cars={props.cars.filter((c) => c.trim())}
      locale={locale}
      whatsapp={wa ? `https://wa.me/${whatsappDigits(wa)}` : null}
      cta={resolveI18n(props.cta_label_i18n, locale).trim() || resolveI18n(defaultProps.cta_label_i18n, locale)}
      search={props.show_search}
    />
  );

  if (ours) {
    const art = (name: string, eager = false) => <Art tall={road(name)} wide={road(name.replace("hero", "hero-wide"))} when={WIDE_ROAD} vw={[112, 100]} eager={eager} />;
    return (
      // In a language read from the left the line stands on the left, so the car drives on the other side.
      <section className={cn("lv-open lv-scene relative z-[1] overflow-x-clip bg-bk-surface pb-4", !readsRtl(locale) && "lv-mirror", flow(locale))}>
        <Paint look="livery" css={LIVERY_PARTS} />
        <Paint look="livery-road" css={ROAD} />
        <div className="lv-window">
          <Road photo={art("hero", true)} lamps={art("hero-on")} words={{ on: t2String("lights_on", locale), off: t2String("lights_off", locale) }} />
          {headline && (
            <div className="lv-say">
              <h1 data-i18n-field="headline_i18n" className="lv-in text-balance font-bk-display font-black" style={fillsBox(headline, locale, 1.1)}>
                {headline}
              </h1>
            </div>
          )}
        </div>
        {plate}
      </section>
    );
  }

  const line = headline && (
    <h1
      data-i18n-field="headline_i18n"
      className={cn("lv-in relative mx-auto max-w-[96rem] text-balance px-4 pb-20 pt-20 font-bk-display text-[length:max(40px,var(--k)*clamp(64px,min(22.8vw,var(--open)*0.235_-_2.55rem),300px))] font-black leading-[max(1.04,var(--t2-lead,0))] text-bk-ink lg:px-10 lg:pb-28 lg:pt-24 lg:text-[length:max(56px,var(--k-lg)*clamp(84px,min(16.5vw,(var(--open)_-_13rem)*0.5),290px))]", product && "w-full pb-0 lg:mx-0 lg:w-[60%] lg:pt-32 lg:text-[length:max(52px,var(--k-lg)*clamp(84px,min(11.5vw,(var(--open)_-_15.5rem)*0.5),184px))]", locale === "ku" && "!leading-[1.18] lg:!pt-28")}
      style={longLine(headline, 14, 3.7, 4.2)}
    >
      {headline}
    </h1>
  );
  return (
    // --open is the window over the car search. It leaves the search its room, so the button ends on the first screen.
    <section
      className={cn(
        "lv-open relative z-[1] overflow-x-clip bg-bk-surface pb-4 [--open:max(400px,min(100svh_-_var(--t2-over,0px)_-_6.7rem,760px))] lg:pb-6 lg:[--open:max(400px,min(100svh_-_var(--t2-over,0px)_-_6.6rem,900px))]",
        flow(locale),
      )}
    >
      <Paint look="livery" css={LIVERY_PARTS} />
      {/* Longer than the opening at both ends, so its edges cut both stripes level, like the shop's sign. */}
      {!own && (
        <span aria-hidden="true" className="absolute inset-0 overflow-hidden">
          <span className="lv-stripes lv-in absolute -inset-y-1/2 left-[12%] w-[20%] [--from:-200%] lg:left-[26%] lg:w-[16%]" />
        </span>
      )}
      {/* A long line makes the window taller, so the car search under it never covers a word. */}
      <div className={cn("relative min-h-[var(--open)]", product && "mx-auto flex max-w-[96rem] flex-col lg:block")}>
        {own && (
          <div className="absolute inset-0 overflow-hidden">
            <div className="lv-zoom absolute inset-0">
              <Pic src={own} alt="" mode="fill" priority sizes="100vw" className="object-[42%_100%] lg:object-[50%_78%]" />
            </div>
          </div>
        )}
        {/* A shop's own photo may be dark or busy anywhere: the look's sky comes down over it, behind the header and the line. */}
        {own ? <div className={cn("lv-sky relative", !line && "h-36")}>{line}</div> : line}
        {product && (
          <div className="lv-in relative mx-4 mb-24 mt-5 min-h-[min(220px,var(--open)*0.23)] flex-1 overflow-hidden rounded-[28px] bg-bk-surface-alt lg:absolute lg:bottom-10 lg:end-10 lg:top-28 lg:m-0 lg:w-[38%] lg:rounded-[36px]">
            {isCutOut(product) ? (
              <Pic src={product} alt="" priority sizes="(max-width:1024px) 100vw, 40vw" className="p-[7%]" />
            ) : (
              <WholePhoto src={product} alt="" priority sizes="(max-width:1024px) 100vw, 40vw" crop={0.2} />
            )}
          </div>
        )}
      </div>
      {plate}
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "car_picker",
  category: "hero",
  name: { en: "Which car do you have", ar: "شنو سيارتك" },
  description: {
    en: "The shopper writes their car on a number plate, the car on the road blinks its lights, and the products you wrote it on show. With none, they ask you on WhatsApp.",
    ar: "الزبون يكتب سيارته على رقم، والسيارة اللي بالطريق تغمزله بلايتاتها، وتطلعله المنتجات اللي كاتبها عليها. وإذا ماكو، يسألك على واتساب.",
  },
  thumbnail: "/sections/car_picker.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  render: CarPicker,
  needsProductAttributes: true,
  // What fits is looked for in the whole shop, not in its first few products.
  needsFullCatalogue: true,
  // The list of cars opens over what follows; a lazy box would cut it.
  pinnedPart: true,
};

registerSection(definition);
export default definition;
