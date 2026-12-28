// =====================================================================
// Section — car_check
// =====================================================================
// On a product page: does it fit the shopper's car? They write it on the
// plate (it is remembered from the top of the shop), and the cars the
// merchant wrote on the product answer it, year and all. The list stands
// under it. A car the list does not have, or a product without one, is a
// WhatsApp question to the shop: the store never says that a part does not
// fit. A product without a list, in a shop without a number, shows nothing.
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
import { flow } from "../kit";
import { Paint } from "../paint";
import { CarCheck as CarCheckPlate } from "./car.lazy";
import { LIVERY_PARTS } from "./css";
import { carFitLine } from "./fits";
import { FitSign } from "./plate";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  cta_label_i18n: i18nStringOptional,
});
export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "يركب على سيارتك؟", en: "Does it fit your car?", ku: "بۆ ئۆتۆمبێلەکەت دەگونجێت؟" },
  cta_label_i18n: { ar: "اسألنا على واتساب", en: "Ask us on WhatsApp", ku: "لە واتسئاپ لێمان بپرسە" },
};

const FITS = { ar: "يركب على", en: "Fits", ku: "دەگونجێت لەگەڵ" };
const EVERY = { ar: "يركب على كل السيارات", en: "Fits every car", ku: "لەگەڵ هەموو ئۆتۆمبێلێک دەگونجێت" };
const REST = { ar: "شوف الباقي ({n})", en: "See the rest ({n})", ku: "ئەوانی تر ببینە ({n})" };

/** Cars in plain sight; a longer list opens on a tap. */
const IN_SIGHT = 6;

function CarRows({ cars, locale }: { cars: CarFit[]; locale: LocaleCode }) {
  return (
    <ul className="font-bk-body text-[16px] leading-snug">
      {cars.map((fit, i) => (
        <li key={i} className="flex items-baseline justify-between gap-4 border-t border-bk-ink/10 py-3">
          <bdi className="font-bold">{carLabel(fit.car, locale)}</bdi>
          <span className="shrink-0 tabular-nums text-bk-ink-soft">{carYears(fit, locale)}</span>
        </li>
      ))}
    </ul>
  );
}

function CarList({ cars, locale }: { cars: CarFit[]; locale: LocaleCode }) {
  const rest = cars.slice(IN_SIGHT);
  return (
    <div className="rounded-2xl bg-bk-surface-alt px-5 pb-1 pt-4 text-bk-ink">
      <h3 className="pb-3 font-bk-display text-[17px] font-extrabold">{resolveI18n(FITS, locale)}</h3>
      <CarRows cars={cars.slice(0, IN_SIGHT)} locale={locale} />
      {rest.length > 0 && (
        <details>
          <summary className="flex min-h-12 cursor-pointer items-center border-t border-bk-ink/10 font-bk-body text-[15px] font-bold underline underline-offset-4">
            {resolveI18n(REST, locale).replace("{n}", String(rest.length))}
          </summary>
          <CarRows cars={rest} locale={locale} />
        </details>
      )}
    </div>
  );
}

function CarCheck({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const { locale } = ctx.runtime;
  if (!ctx.product) return null;
  const wa = resolveTenantWhatsapp(ctx.tenant);
  const line = carFitLine(ctx.product);
  const fits = readCarFits(line);
  if (!fits && !wa) return null;
  const heading = resolveI18n(props.heading_i18n, locale).trim();
  return (
    <section className="px-4 py-8" data-car-check>
      <Paint look="livery" css={LIVERY_PARTS} />
      <div className={cn("mx-auto max-w-3xl", flow(locale))}>
        {heading && fits !== "all" && (
          <h2 data-i18n-field="heading_i18n" className="mb-4 font-bk-display text-[clamp(30px,9vw,52px)] font-black leading-[max(1.15,var(--t2-lead,0))] text-bk-ink">
            {heading}
          </h2>
        )}
        {fits === "all" ? (
          <FitSign>{resolveI18n(EVERY, locale)}</FitSign>
        ) : (
          <CarCheckPlate
            cars={line}
            product={cardName(ctx.product)}
            locale={locale}
            whatsapp={wa ? `https://wa.me/${whatsappDigits(wa)}` : null}
            cta={resolveI18n(props.cta_label_i18n, locale).trim() || resolveI18n(defaultProps.cta_label_i18n, locale)}
          >
            {fits && <CarList cars={fits} locale={locale} />}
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
