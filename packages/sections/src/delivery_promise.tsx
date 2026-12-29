// =====================================================================
// Section — delivery_promise
// =====================================================================
// Per-governorate delivery promise card. Surfaces Baghdad lead time,
// provinces lead time, the set of covered governorates, and an optional
// door-check line. Highlights the visitor's own governorate (from
// `ctx.runtime.governorate`) when known.
//
// Every promise on the card is decided by the store's settings, by the
// shared rules (@scheniders/shared/service-promises) the shipping policy
// is written from:
//   - the times are the ones the merchant entered (delivery rates, else
//     the store-wide promise), rounded up the same way; times the
//     merchant typed into the section are the fallback. A time nobody
//     set is not said: its card is not shown. The 6 hours / 48 hours
//     every card was once seeded with is nobody's, and reads as unset
//     (withCurrentCopy). The merchant's own times live in fields of
//     their own, so a time typed today is theirs, even 6 and 48.
//   - the door-check line is a door-check slot (doorCheckSlot): a line
//     the templates seed, or the platform's line when it is left empty,
//     only while the door check is on; the merchant's own words as
//     written.
// =====================================================================

import type { CSSProperties } from "react";
import { z } from "zod";
import {
  IRAQ_GOVERNORATES,
  formatHours,
  governorateLabel,
  resolveI18n,
  type LocaleCode,
} from "@scheniders/shared";
import {
  baghdadAndProvincesHours,
  deliveryCardOwnHours,
  doorCheckSlot,
  promisedHours,
} from "@scheniders/shared/service-promises";
import {
  BentoCard,
  MaterialIcon,
  ScribbleHeading,
  Section,
  Sticker,
} from "./helpers/primitives";
import { RoadNoticeList } from "./helpers/road-notice";
import { promiseSettingsOf } from "./helpers/promise-settings";
import { withPromiseCopy } from "./helpers/promise-copy";
import { i18nStringSchema, i18nStringOptional } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition } from "./_types";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  /** The merchant's own times, said only when the settings carry none
   *  for that card. Unset: the settings' time, or no card. */
  own_baghdad_hours: z.number().int().positive().optional(),
  own_provinces_hours: z.number().int().positive().optional(),
  governorates_covered: z.array(z.string()),
  inspection_text_i18n: i18nStringOptional,
});

type Props = z.infer<typeof schema>;

/**
 * A card as stored before the merchant's times had fields of their own:
 * every card created until now holds `baghdad_hours` and
 * `provinces_hours`, seeded 6 and 48 (SEEDED_DELIVERY_CARD_HOURS) unless
 * the merchant changed them.
 */
type StoredProps = Props & { baghdad_hours?: unknown; provinces_hours?: unknown };

const WORDS = {
  you_are_here: { ar: "انت هنا", en: "You're here", ku: "تۆ لێرەیت" },
  other_places: { ar: "بقية المحافظات", en: "Other governorates", ku: "پارێزگاکانی تر" },
  we_deliver_to: { ar: "نوصّل لهاي المحافظات", en: "We ship to", ku: "بۆ ئەم پارێزگایانە دەگەیەنین" },
} satisfies Record<string, Record<LocaleCode, string>>;

const defaultProps: Props = {
  heading_i18n: { en: "Delivery promise", ar: "وعد التوصيل" },
  governorates_covered: [
    "Baghdad",
    "Basra",
    "Erbil",
    "Sulaymaniyah",
    "Duhok",
    "Najaf",
    "Karbala",
    "Babil",
    "Anbar",
    "Ninawa",
    "Kirkuk",
    "Diwaniyah",
    "Wasit",
    "Maysan",
    "Dhi Qar",
    "Muthanna",
    "Saladin",
    "Diyala",
  ],
  inspection_text_i18n: undefined,
};

const withSeededPromiseCopy = withPromiseCopy<Props>("delivery_promise");

/**
 * The props as the card shows them (its `withCurrentCopy`): the door-check
 * line every card was seeded with reads as unset, so the door-check slot
 * says the platform's line only while the door check is on. A card stored
 * with the old time fields reads them as the merchant's own times, unless
 * both still hold what every card was seeded with, which no shop set:
 * those read as unset, so the card says only times the shop set. A time
 * the merchant changed keeps both as theirs. The editor reads a stored
 * card the same way, so its first edit saves the times in their own
 * fields and a time typed there is never taken for the old seed.
 */
function withCurrentDeliveryPromiseCopy(props: Props): Props {
  const shown: StoredProps = withSeededPromiseCopy(props);
  if (typeof shown !== "object" || shown === null) return shown;
  if (!("baghdad_hours" in shown) && !("provinces_hours" in shown)) return shown;
  const own = deliveryCardOwnHours(shown);
  const current: StoredProps = { ...shown };
  delete current.baghdad_hours;
  delete current.provinces_hours;
  delete current.own_baghdad_hours;
  delete current.own_provinces_hours;
  return {
    ...current,
    ...(own.baghdad === null ? {} : { own_baghdad_hours: own.baghdad }),
    ...(own.provinces === null ? {} : { own_provinces_hours: own.provinces }),
  };
}

function DeliveryPromise({
  props,
  ctx,
}: {
  props: Props;
  ctx: import("./_types").SectionRenderContext;
}) {
  const locale = ctx.runtime.locale;
  const heading = resolveI18n(props.heading_i18n, locale);
  const settings = promiseSettingsOf(ctx.tenant);
  const inspection = doorCheckSlot(resolveI18n(props.inspection_text_i18n, locale), settings, locale);

  // The times the merchant entered in the settings are the truth when they
  // give one; the section's own hours are the fallback, never the other
  // way round, or a merchant who sets a 12h Baghdad time would keep seeing
  // what the section held. The provinces time is the slowest province's,
  // only when every province has one (baghdadAndProvincesHours).
  const fromSettings = baghdadAndProvincesHours(settings);
  const ownHours = (hours: number | undefined) => (hours === undefined ? null : promisedHours(hours));
  const baghdadHours = fromSettings.baghdad ?? ownHours(props.own_baghdad_hours);
  const provincesHours = fromSettings.provinces ?? ownHours(props.own_provinces_hours);
  const shipping = settings?.shipping;
  // Coverage follows the delivery engine: it prices every governorate (a
  // governorate without its own rate falls back to the default, then to the
  // platform's flat fee) and the checkout accepts all of them. So with a
  // shipping config the honest list is every governorate, in the shopper's
  // language; without one, whatever the merchant wrote in the section.
  const covered: string[] = shipping
    ? IRAQ_GOVERNORATES.map((g) => governorateLabel(g.code, locale))
    : props.governorates_covered;

  const visitorGov = ctx.runtime.governorate
    ? String(ctx.runtime.governorate)
    : undefined;
  const visitorIsBaghdad =
    visitorGov?.toLowerCase().includes("baghdad") ||
    visitorGov?.toLowerCase() === "bg";

  const statCardStyle: CSSProperties = {
    border: "var(--bk-border-thickness,3px) solid var(--bk-ink,#1a1a1a)",
    borderRadius: "var(--bk-radius-card,1rem)",
  };

  return (
    <Section>
      <BentoCard bg="mint" size="md" className="p-6 sm:p-8">
        <div data-i18n-field="heading_i18n">
          <ScribbleHeading color="pink" tone="inherit" className="mb-5">
            {heading}
          </ScribbleHeading>
        </div>
        {(baghdadHours !== null || provincesHours !== null) && (
        <div
          className={
            baghdadHours !== null && provincesHours !== null
              ? "grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4"
              : "grid grid-cols-1 gap-3 sm:gap-4"
          }
        >
          {baghdadHours !== null && (
          <div
            className={
              "relative bg-bk-surface-alt text-bk-ink p-5 shadow-bk-button " +
              (visitorIsBaghdad ? "ring-4 ring-bk-primary/40" : "")
            }
            style={statCardStyle}
          >
            {visitorIsBaghdad && (
              <div className="absolute -top-3 -right-3 animate-sticker-pop motion-reduce:animate-none">
                <Sticker bg="pink" rotate={6} size="xs">
                  {WORDS.you_are_here[locale]}
                </Sticker>
              </div>
            )}
            <div className="flex items-center gap-2 mb-1">
              <MaterialIcon name="local_shipping" className="text-xl" />
              <span className="font-label font-bold text-xs uppercase tracking-[0.2em] text-bk-ink-soft">
                {governorateLabel("BG", locale)}
              </span>
            </div>
            <div className="font-display font-black text-3xl uppercase">
              {formatHours(baghdadHours, locale)}
            </div>
          </div>
          )}
          {provincesHours !== null && (
          <div
            className={
              "relative bg-bk-surface-alt text-bk-ink p-5 shadow-bk-button " +
              (visitorGov && !visitorIsBaghdad ? "ring-4 ring-bk-primary/40" : "")
            }
            style={statCardStyle}
          >
            {visitorGov && !visitorIsBaghdad && (
              <div className="absolute -top-3 -right-3 animate-sticker-pop motion-reduce:animate-none">
                <Sticker bg="pink" rotate={6} size="xs">
                  {WORDS.you_are_here[locale]}
                </Sticker>
              </div>
            )}
            <div className="flex items-center gap-2 mb-1">
              <MaterialIcon name="map" className="text-xl" />
              <span className="font-label font-bold text-xs uppercase tracking-[0.2em] text-bk-ink-soft">
                {WORDS.other_places[locale]}
              </span>
            </div>
            <div className="font-display font-black text-3xl uppercase">
              {formatHours(provincesHours, locale)}
            </div>
          </div>
          )}
        </div>
        )}
        <RoadNoticeList settings={settings} locale={locale} className="mt-5" />
        {covered.length > 0 && (
          <div className="mt-5">
            <p className="font-label font-bold text-xs uppercase tracking-[0.2em] mb-2">
              {WORDS.we_deliver_to[locale]}
            </p>
            <div className="flex flex-wrap gap-2">
              {covered.map((g) => (
                <span
                  key={g}
                  className="inline-flex items-center font-label font-bold text-[11px] sm:text-xs uppercase tracking-[0.15em] bg-bk-surface-alt text-bk-ink border-bk border-bk-ink rounded-full px-3 py-1"
                >
                  {governorateLabel(g, locale)}
                </span>
              ))}
            </div>
          </div>
        )}
        {inspection && (
          <p
            data-i18n-field={inspection.own ? "inspection_text_i18n" : undefined}
            className="mt-5 font-body text-sm sm:text-base inline-flex items-center gap-2"
          >
            <MaterialIcon name="verified" className="text-xl" />
            {inspection.text}
          </p>
        )}
      </BentoCard>
    </Section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "delivery_promise",
  category: "conversion",
  name: { en: "Delivery promise", ar: "وعد التوصيل" },
  description: {
    en: "Delivery times from your settings, the governorates you deliver to, and the door check when it is on.",
    ar: "مدة التوصيل من إعداداتك، والمحافظات اللي توصلها، والفحص عند الباب إذا مشغّل.",
  },
  thumbnail: "/sections/delivery_promise.svg",
  valid_on: ["product", "cart", "home", "policy_shipping"],
  schema,
  defaultProps,
  render: DeliveryPromise,
  withCurrentCopy: withCurrentDeliveryPromiseCopy,
  promiseFields: {
    inspection_text_i18n: { kind: "door_check_slot" },
    own_baghdad_hours: { kind: "fallback_hours" },
    own_provinces_hours: { kind: "fallback_hours" },
  },
};

registerSection(definition);
export default definition;
