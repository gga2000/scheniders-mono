// =====================================================================
// Section — booking_hero
// =====================================================================
// The Booking template's opening («رونق»): a big headline on the page
// colour whose words rise in one by one, a short line, and the shop's photo
// as a rounded window. On the photo sits a glass chip with the next free
// time, worked out from the real calendar below; tapping it picks that time
// and scrolls to it. Before the store sets its opening hours the chip is
// not drawn at all: it never shows a time nobody checked.
// =====================================================================

import Image from "next/image";
import type { CSSProperties } from "react";
import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import { BookingHeroChip } from "./booking_hero.lazy";
import { bookingServices, storeBookingSettings } from "./helpers/booking-services";
import { BOOKING_CSS } from "./helpers/booking-ui";
import { isOptimizableImageHost } from "./helpers/image";
import { readsRtl, wordsRunRtl } from "./helpers/reading";
import { cn } from "./helpers/utils";

const schema = z.object({
  title_i18n: i18nStringSchema,
  /** The words of the title drawn in the action colour, e.g. «بدقيقة.». */
  highlight_i18n: i18nStringOptional,
  sub_i18n: i18nStringOptional,
  image_url: z.string().describe("image").optional(),
  image_alt_i18n: i18nStringOptional,
  /** The live "next free time" chip on the photo. */
  show_next: z.boolean(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  title_i18n: { ar: "موعدك جاهز بدقيقة.", en: "Your booking, ready in a minute.", ku: "کاتەکەت لە خولەکێکدا ئامادەیە." },
  highlight_i18n: { ar: "بدقيقة.", en: "in a minute.", ku: "خولەکێکدا" },
  sub_i18n: {
    ar: "اختار الخدمة والوكت اللي يناسبك، وتدفع بالمحل.",
    en: "Pick the service and a time that suits you, and pay at the shop.",
    ku: "خزمەتگوزاری و کاتێکی گونجاو هەڵبژێرە، لە دووکانیش پارە بدە.",
  },
  image_url: undefined,
  image_alt_i18n: undefined,
  show_next: true,
};

/** The title as words, the highlighted run marked, each word its own rise. */
function titleWords(title: string, highlight: string): Array<{ word: string; on: boolean }> {
  const mark = new Set(highlight.split(/\s+/).filter(Boolean));
  return title
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => ({ word, on: mark.has(word) }));
}

function BookingHeroRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const title = resolveI18n(props.title_i18n, locale);
  const words = titleWords(title, resolveI18n(props.highlight_i18n, locale));
  const sub = resolveI18n(props.sub_i18n, locale);
  const own = props.image_url?.trim();
  const services = bookingServices(ctx.products);
  const image = own || services.find((s) => s.image)?.image || null;
  const settings = storeBookingSettings(ctx.tenant);
  const chip = props.show_next && settings && services.length > 0;

  return (
    <section data-booking-hero className="mx-auto max-w-4xl px-[18px] pt-[84px]">
      <style href="bk-booking" precedence="bk-sections">
        {BOOKING_CSS}
      </style>
      {/* LTR document in every locale: the words are a wrapping row that
          flips by class for Arabic, each word rising on its own. */}
      <h1
        className={cn(
          "flex flex-wrap gap-x-[0.27em] font-bk-display text-[40px] font-bold leading-[1.35] tracking-[-0.01em] text-bk-ink",
          wordsRunRtl(title, locale) && "[direction:rtl]",
        )}
      >
        {words.map((w, i) => (
          <span
            key={i}
            data-booking-rise
            className={cn("inline-block [unicode-bidi:plaintext]", w.on && "text-bk-primary-display")}
            style={{ "--bk-bk-d": `${i * 90 + 150}ms` } as CSSProperties}
          >
            {w.word}
          </span>
        ))}
      </h1>
      {sub && (
        <p
          data-booking-rise
          className={cn("mt-1.5 font-bk-body text-[14.5px] font-medium leading-[1.8] text-bk-ink-soft", rtl ? "text-right" : "text-left")}
          style={{ "--bk-bk-d": "600ms" } as CSSProperties}
        >
          {sub}
        </p>
      )}
      {(image || chip) && (
        <div
          data-booking-rise
          className={cn("relative mt-[18px] overflow-hidden", image ? "h-[420px]" : "h-[120px]")}
          style={{ "--bk-bk-d": "500ms", borderRadius: "var(--bk-radius-card, 36px)", background: "var(--bk-primary-soft, #e4f0eb)" } as CSSProperties}
        >
          {image && (
            <span data-booking-zoom className="absolute inset-0 block">
              <Image
                src={image}
                alt={resolveI18n(props.image_alt_i18n, locale)}
                fill
                priority
                sizes="(max-width: 768px) 100vw, 768px"
                unoptimized={!isOptimizableImageHost(image)}
                className="object-cover [object-position:40%_60%]"
              />
            </span>
          )}
          {chip && <BookingHeroChip tenantId={ctx.tenant.id} services={services} settings={settings} locale={locale} />}
        </div>
      )}
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "booking_hero",
  category: "hero",
  name: { en: "Booking hero", ar: "واجهة الحجوزات" },
  description: {
    en: "A big headline and your photo with a live chip of the next free time, worked out from your real calendar. Tapping it picks that time.",
    ar: "عنوان كبير وصورتك ويّا شارة لأقرب وكت فاضي، تنحسب من تقويمك الحقيقي. الضغط عليها يختار هالوكت.",
  },
  thumbnail: "/sections/booking_hero.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  render: BookingHeroRender,
};

registerSection(definition);
export default definition;
