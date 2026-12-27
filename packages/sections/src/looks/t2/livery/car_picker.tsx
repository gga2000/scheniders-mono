// =====================================================================
// Section — car_picker
// =====================================================================
// Open sky, a car, one very large line, and a number plate the shopper
// writes their own car on. The products whose cars the merchant wrote answer
// it with what fits; with none, it starts a WhatsApp message to the shop that
// already names the car, or searches the shop for it. The cards and product
// pages remember it (car-badge, car_check). With no photo of a road, the
// first product stands beside the line on a card.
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
import { LIVERY_ID } from "../ids";
import { flow, longLine, productHref, showable, starterPhoto } from "../kit";
import { Paint } from "../paint";
import { heightInPhoto, isCutOut, Pic } from "../pic";
import type { FitProduct } from "./car.client";
import { CarHome } from "./car.lazy";
import { LIVERY_PARTS } from "./css";
import { carFitLine } from "./fits";

const schema = z.object({
  headline_i18n: i18nStringOptional,
  image_url: z.string().describe("image"),
  cta_label_i18n: i18nStringOptional,
  /** Cars offered under the plate before the ones on the products and the common ones. */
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
  const own = props.image_url.trim();
  const road = own || starterPhoto(ctx.products, LIVERY_ID);
  // The starter photo has a wide twin for computers, loaded only there.
  const wide = own ? "" : starterPhoto(ctx.products, LIVERY_ID, "hero-wide");
  const product = road ? null : showable(ctx.products)[0]?.image_url;
  const headline = resolveI18n(props.headline_i18n, locale).trim();
  const wa = resolveTenantWhatsapp(ctx.tenant);
  const fitting = showable(ctx.products).flatMap((p): FitProduct[] => {
    const cars = carFitLine(p);
    return cars && p.image_url ? [{ id: p.id, name: cardName(p), href: productHref(p), image_url: p.image_url, price: p.price, cars }] : [];
  });
  const line = headline && (
    <h1
      data-i18n-field="headline_i18n"
      className={cn("lv-in relative mx-auto max-w-[96rem] text-balance px-4 pb-20 pt-20 font-bk-display text-[length:max(40px,var(--k)*clamp(64px,min(22.8vw,var(--open)*0.235_-_2.55rem),300px))] font-black leading-[0.98] text-bk-ink lg:px-10 lg:pb-28 lg:pt-24 lg:text-[length:max(56px,var(--k-lg)*clamp(84px,min(16.5vw,(var(--open)_-_13rem)*0.5),290px))]", product && "w-full pb-0 lg:mx-0 lg:w-[60%] lg:pt-32 lg:text-[length:max(52px,var(--k-lg)*clamp(84px,min(11.5vw,(var(--open)_-_15.5rem)*0.5),184px))]", locale === "ku" && "!leading-[1.18] lg:!pt-28")}
      style={longLine(headline, 14, 3.7, 4.2)}
    >
      {headline}
    </h1>
  );
  return (
    // --open is the window over the car search. It leaves the search its room, so the button ends on the first screen.
    <section
      className={cn(
        "lv-open relative overflow-hidden bg-bk-surface [--open:max(400px,min(100svh_-_var(--t2-over,0px)_-_9.5rem,760px))] lg:[--open:max(400px,min(100svh_-_var(--t2-over,0px)_-_8.5rem,900px))]",
        flow(locale),
      )}
    >
      <Paint look="livery" css={LIVERY_PARTS} />
      {/* A long line makes the window taller, so the car search under it never covers a word. */}
      <div className={cn("relative min-h-[var(--open)]", product && "mx-auto flex max-w-[96rem] flex-col lg:block")}>
        {/* Longer than the opening at both ends, so its edges cut both stripes level, like the shop's sign. */}
        {!road && <span aria-hidden="true" className="lv-stripes lv-in absolute -inset-y-1/2 left-[28%] w-[20%] [--from:-200%] lg:left-[26%] lg:w-[16%]" />}
        {road && (
          // The starter car stands clear of the line: on the other side in a language read from the left.
          <div className={cn("absolute inset-0", !own && !readsRtl(locale) && "-scale-x-100")}>
          <div className="lv-zoom absolute inset-0">
            <Pic src={road} alt="" mode="fill" priority sizes="100vw" className={cn("object-[42%_100%] lg:object-[50%_78%]", wide && "lg:hidden")} />
            {wide && <Pic src={wide} alt="" mode="fill" sizes="100vw" className="hidden origin-bottom-left scale-[1.45] object-bottom lg:block" />}
          </div>
          </div>
        )}
        {/* A shop's own photo may be dark or busy anywhere: the look's sky comes down over it, behind the header and the line. */}
        {own ? <div className={cn("lv-sky relative", !line && "h-36")}>{line}</div> : line}
        {product && (
          <div className="lv-in relative mx-4 mb-24 mt-5 min-h-[min(220px,var(--open)*0.23)] flex-1 overflow-hidden rounded-[28px] bg-bk-surface-alt lg:absolute lg:bottom-10 lg:end-10 lg:top-28 lg:m-0 lg:w-[38%] lg:rounded-[36px]">
            {isCutOut(product) ? (
              // As large as the frame lets the product itself be, not the blank round it in its photo.
              <span className="absolute inset-0 grid place-items-center bg-bk-surface-alt [container-type:size] [grid:100%/100%]">
                <span className="relative aspect-square" style={{ width: `min(100cqw,${Math.round(84 / heightInPhoto(product))}cqh)` }}>
                  <Pic src={product} alt="" priority sizes="(max-width:1024px) 100vw, 40vw" />
                </span>
              </span>
            ) : (
              <WholePhoto src={product} alt="" priority sizes="(max-width:1024px) 100vw, 40vw" crop={0.2} />
            )}
          </div>
        )}
      </div>
      <div className="relative mx-auto -mt-16 max-w-[96rem] px-4 pb-2 lg:-mt-24 lg:px-10">
        <CarHome
          products={fitting}
          cars={props.cars.filter((c) => c.trim())}
          locale={locale}
          whatsapp={wa ? `https://wa.me/${whatsappDigits(wa)}` : null}
          cta={resolveI18n(props.cta_label_i18n, locale).trim() || resolveI18n(defaultProps.cta_label_i18n, locale)}
          search={props.show_search}
        />
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "car_picker",
  category: "hero",
  name: { en: "Which car do you have", ar: "شنو سيارتك" },
  description: {
    en: "The shopper writes their car on a number plate and sees the products you wrote it on. With none, they ask you on WhatsApp.",
    ar: "الزبون يكتب سيارته على رقم، وتطلعله المنتجات اللي كاتبها عليها. وإذا ماكو، يسألك على واتساب.",
  },
  thumbnail: "/sections/car_picker.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  render: CarPicker,
  needsProductAttributes: true,
  // What fits is looked for in the whole shop, not in its first few products.
  needsFullCatalogue: true,
};

registerSection(definition);
export default definition;
