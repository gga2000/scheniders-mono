// =====================================================================
// Section — car_check
// =====================================================================
// On a product page, right over the button: does it fit the shopper's car?
// They write it on the plate (it is remembered from the top of the shop, and
// then the answer already stands there), and the cars the merchant wrote on
// the product answer it, year and all: the plate fills with its own colour
// and a tick. The list is one quiet line under it, and opens on a tap. A car
// the list does not have, or a product without one, is a WhatsApp question to
// the shop: the store never says that a part does not fit. A product without
// a list, in a shop without a number, shows nothing. One that is sold out
// asks nothing either, and only names its cars.
// =====================================================================

import { z } from "zod";
import { resolveI18n, type LocaleCode } from "@scheniders/shared";
import { carLabel, carYears, readCarFits, type CarFit } from "@scheniders/shared/car-fit";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { cardName } from "../../../helpers/product-name";
import { cn } from "../../../helpers/utils";
import { resolveTenantWhatsapp, whatsappDigits } from "../../../helpers/whatsapp";
import { T2Icon } from "../icons";
import { cardFacts, flow } from "../kit";
import { Paint } from "../paint";
import { CarCheck as CarCheckPlate } from "./car.lazy";
import { LIVERY_PARTS } from "./css";
import { carFitLine } from "./fits";
import { EveryCar } from "./plate";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  cta_label_i18n: i18nStringOptional,
});
export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "يركب على سيارتك؟", en: "Does it fit your car?", ku: "بۆ ئۆتۆمبێلەکەت دەگونجێت؟" },
  cta_label_i18n: { ar: "اسألنا على واتساب", en: "Ask us on WhatsApp", ku: "لە واتسئاپ لێمان بپرسە" },
};

const FITS_ON = { ar: "يركب على", en: "Fits", ku: "دەگونجێت لەگەڵ" };
const EVERY = { ar: "يركب على كل السيارات", en: "Fits every car", ku: "لەگەڵ هەموو ئۆتۆمبێلێک دەگونجێت" };
/** The list's own line once the plate has said yes: the car on it is not named twice. */
const WHAT_ELSE = { ar: "على شنو بعد يركب؟", en: "What else does it fit?", ku: "لەگەڵ چی تر دەگونجێت؟" };
const MORE = { ar: "{cars}، وبعد\u00a0{n}", en: "{cars} and\u00a0{n}\u00a0more", ku: "{cars}، و\u00a0{n}ی\u00a0تر" };

/** Cars named in the one line; more than one over that are a number there. */
const NAMED = 2;

function CarList({ cars, locale }: { cars: CarFit[]; locale: LocaleCode }) {
  const all = [...new Set(cars.map((c) => carLabel(c.car, locale)))];
  const rest = all.length > NAMED + 1 ? all.length - NAMED : 0;
  // The words of one car stay together.
  const names = all.slice(0, rest > 0 ? NAMED : undefined).map((name) => name.replaceAll(" ", "\u00a0")).join(locale === "en" ? ", " : "، ");
  const line = `${resolveI18n(FITS_ON, locale)} ${rest > 0 ? resolveI18n(MORE, locale).replace("{cars}", names).replace("{n}", String(rest)) : names}`;
  return (
    <details className={cn("group text-bk-ink", all.length === 1 && "lv-one-car")}>
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 font-bk-body text-[15px] font-medium leading-snug [&::-webkit-details-marker]:hidden">
        <span className="lv-names min-w-0 text-pretty [overflow-wrap:anywhere]">{line}</span>
        <span className="lv-else hidden">{resolveI18n(WHAT_ELSE, locale)}</span>
        <T2Icon name="unfold" className="h-4 w-4 shrink-0 transition-transform duration-bk-fast group-open:rotate-180 motion-reduce:transition-none" />
      </summary>
      <ul className="pb-1 font-bk-body text-[16px] leading-snug">
        {cars.map((fit, i) => (
          <li key={i} className="flex items-baseline justify-between gap-4 border-t border-bk-ink/10 py-3">
            <bdi className="font-bold">{carLabel(fit.car, locale)}</bdi>
            <span className="shrink-0 tabular-nums text-bk-ink-soft">{carYears(fit, locale)}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

function CarCheck({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const { locale } = ctx.runtime;
  if (!ctx.product) return null;
  const wa = resolveTenantWhatsapp(ctx.tenant);
  const line = carFitLine(ctx.product);
  const fits = readCarFits(line);
  const asks = !cardFacts(ctx.product).soldOut;
  if (!fits && !(wa && asks)) return null;
  const heading = resolveI18n(props.heading_i18n, locale).trim();
  const list = fits && fits !== "all" && <CarList cars={fits} locale={locale} />;
  return (
    <section className="px-4 pb-1 pt-7" data-car-check>
      <Paint look="livery" css={LIVERY_PARTS} />
      <div className={cn("mx-auto max-w-3xl", flow(locale))}>
        {heading && asks && fits !== "all" && (
          <h2 data-i18n-field="heading_i18n" className="mb-2 font-bk-display text-[21px] font-extrabold leading-[max(1.4,var(--t2-lead,0))] text-bk-ink lg:text-[24px]">
            {heading}
          </h2>
        )}
        {fits === "all" ? (
          <EveryCar locale={locale}>{resolveI18n(EVERY, locale)}</EveryCar>
        ) : !asks ? (
          list
        ) : (
          <CarCheckPlate
            cars={line}
            product={cardName(ctx.product)}
            locale={locale}
            whatsapp={wa ? `https://wa.me/${whatsappDigits(wa)}` : null}
            cta={resolveI18n(props.cta_label_i18n, locale).trim() || resolveI18n(defaultProps.cta_label_i18n, locale)}
          >
            {list}
          </CarCheckPlate>
        )}
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "car_check",
  category: "content",
  name: { en: "Does it fit my car", ar: "يركب على سيارتي" },
  description: {
    en: "The shopper writes their car, and the cars you wrote on the product answer it. A car that isn't on the list comes to you on WhatsApp.",
    ar: "الزبون يكتب سيارته، والسيارات اللي كاتبها على المنتج تجاوبه. وإذا سيارته مو بالقائمة، يسألك على واتساب.",
  },
  showsWhen: {
    en: "Shows on products with their cars written on them, and on every product once the store has a WhatsApp number.",
    ar: "يظهر بالمنتجات اللي كاتب عليها السيارات، وبكل المنتجات إذا المتجر بيه رقم واتساب.",
    at: "products",
    waitsFor: "product",
  },
  thumbnail: "/sections/car_check.svg",
  valid_on: ["product"],
  schema,
  defaultProps,
  render: CarCheck,
  needsProductAttributes: true,
  // The list of cars opens over what follows; a lazy box would cut it.
  pinnedPart: true,
};

registerSection(definition);
export default definition;
