// =====================================================================
// Service promises — what a store may promise, from its own settings
// =====================================================================
// Templates seed every store with lines that promise a service: «افتح
// وتأكد قبل ما تدفع», «بغداد خلال يوم، وبقية المحافظات خلال 1–3 أيام»,
// «إرجاع مجاني خلال 14 يوماً». Only the merchant knows whether they keep
// such a promise, and the settings are where they say so. So a promise
// line is decided here, at render time, from those settings — the same
// settings the shipping and returns policies are written from
// (policy-pages), with the same rounding:
//
//   - the door check (commerce.returns_policy.inspect_before_paying) is
//     promised only while the merchant has it switched on;
//   - a delivery time comes from the times the merchant set: the
//     store-wide Baghdad / other governorates times (Delivery fees ›
//     «وقت التوصيل», commerce.delivery_promise) while either is set, else
//     the times on the delivery rates, which stores held before that
//     setting existed; never sooner than they set; none set, no time is
//     said. Every reader of a time goes through governorateDeliveryHours;
//   - a return window only when the merchant set one (window_days);
//   - an ask to message the shop only while a shopper can reach it, on a
//     number or an email it shows (canReachShop): the returns answer here,
//     and the policy pages (policy-pages) with the same channels.
//
// What the platform itself guarantees — cash on delivery, delivery to
// every governorate (the checkout prices and accepts all of them) — needs
// no setting and stays as written.
//
// Lines are recognised by the exact text the templates seed, in either
// digit form a store may hold it in (seededTextKey): a label the merchant
// wrote in their own words is theirs and shows as written.
// =====================================================================

import { formatHours } from "./format-hours";
import { resolveShippingRate } from "./delivery";
import { IRAQ_GOVERNORATES, governorateLabel, type GovernorateCode } from "./governorates";
import { roadDelayDays } from "./road-notice";
import { firstPlausiblePhone, toLatinDigits } from "./phone";
import type { GovernorateShippingConfig, I18nString, LocaleCode, StoreCommerceConfig } from "./types/store-config-v2";

/** The settings a promise line is decided from: the store's commerce
 *  settings, and `reachable`, whether a shopper can reach the shop on a
 *  number or an email it shows (canReachShop, filled in by the sections'
 *  promiseSettingsOf). Unset is no: no line asks a shopper to message a
 *  shop they have no way to reach. */
export type PromiseSettings =
  | (Pick<StoreCommerceConfig, "shipping" | "returns_policy" | "delivery_promise" | "road_now"> & { reachable?: boolean })
  | null
  | undefined;

/**
 * Stored text as compared with the copy the templates seeded, the way a
 * merchant sees it: line endings, the spaces around it and the form of its
 * digits aside. Until 16 Nov 2026 (#1206) the templates wrote the numbers
 * in their Arabic in Arabic-Indic digits («١–٣ أيام», «١٢ ساعة»), and in
 * Latin ones since; a store keeps the form it was seeded in, and both are
 * the same seeded words. Every reader of seeded copy compares through this
 * one key (helpers/shipped-copy in sections too), so the two forms never
 * read apart.
 */
export function seededTextKey(text: string): string {
  return toLatinDigits(text.replace(/\r\n/g, "\n").trim());
}

/* ─────────────────────────────────────────────────────────────────── */
/* The door check                                                      */
/* ─────────────────────────────────────────────────────────────────── */

/** The shopper may open the parcel and check it before paying: only when
 *  the merchant switched it on (Settings › delivery fees › promise at the
 *  door). Unset is off. */
export function doorCheckOn(settings: PromiseSettings): boolean {
  return settings?.returns_policy?.inspect_before_paying === true;
}

/** The platform's own door-check line, said where a section has no line
 *  of the merchant's and the door check is on. */
export const DOOR_CHECK_LINE: Readonly<Record<LocaleCode, string>> = {
  ar: "افتح الطلب وتأكد قبل ما تدفع",
  en: "Open and check it before you pay",
  ku: "پێش پارەدان بیکەرەوە و بیپشکنە",
};

/**
 * Every label the templates seed to promise the door check — trust pills,
 * badges, marquee and announcement messages, pillar titles — in every
 * language and wording a store may hold. A list item whose label is one of
 * these is a door-check promise and shows only while the door check is on.
 */
export const DOOR_CHECK_LABELS: readonly I18nString[] = [
  { ar: "افتح وتأكد قبل ما تدفع", en: "Check before you pay", ku: "پێش پارەدان بیکەرەوە و بیپشکنە" },
  { ar: "تفحص قبل ما تدفع", en: "Check before you pay", ku: "پێش پارەدان بیپشکنە" },
  { ar: "تجرّب قبل ما تدفع", en: "Try before you pay" },
  { ar: "تشغّل وتفحص قبل ما تدفع", en: "Test before you pay", ku: "پێش پارەدان تاقیی بکەرەوە" },
  { ar: "تفتحين وتتأكدين", en: "Open and check" },
  { ar: "تدفع بعد ما ترضى", en: "Pay when you are happy" },
];

/**
 * Every line the templates seed into a door-check slot — delivery_promise's
 * door-check line, the reassurance under a product page's order button —
 * in every language and wording a store may hold. Like the labels, such a
 * line promises the door check and shows only while it is on.
 */
export const DOOR_CHECK_SLOT_LINES: readonly I18nString[] = [
  { ar: "افتح الطلب وتأكد قبل ما تدفع", en: "Open and check your order before you pay", ku: "پێش پارەدان بیکەرەوە و بیپشکنە" },
  { ar: "افتحي الطلب وتأكدي قبل ما تدفعين", en: "Open and check your order before you pay" },
  { ar: "تفتحين وتتأكدين قبل ما تدفعين — الدفع عند الاستلام", en: "Open and check before you pay — cash on delivery" },
  { ar: "افتح الطلب وتأكد من العطر والختم قبل ما تدفع", en: "Open your order and check the perfume and its seal before you pay" },
  { ar: "تدفع بعد ما تشوف الشغل", en: "Pay after you see the work" },
  { ar: "تشوف القطعة قبل ما تدفع", en: "See the piece before you pay" },
  { ar: "تشوف الهدية قبل ما تدفع", en: "See the gift before you pay" },
  { ar: "تشوف الطلب قبل ما تدفع", en: "See the order before you pay" },
  {
    ar: "تفتح وتتأكد قبل ما تدفع — الدفع عند الاستلام",
    en: "Open and check before you pay — cash on delivery",
    ku: "پێش پارەدان دەیکەیتەوە و دەیپشکنیت. پارەدان لە کاتی وەرگرتن",
  },
  {
    ar: "تشغّله وتفحصه عند المندوب — تدفع بعدها",
    en: "Power it on and check it with the courier — pay after",
    ku: "لەبەردەم گەیەنەر هەڵیبکە و بیپشکنە، دواتر پارە بدە",
  },
  { ar: "تجرّبها عند المندوب — تدفع إذا عجبتك", en: "Try it with the courier — pay only if you like it" },
];

const DOOR_CHECK_TEXT = new Set(
  [...DOOR_CHECK_LABELS, ...DOOR_CHECK_SLOT_LINES, DOOR_CHECK_LINE]
    .flatMap((line) => Object.values(line))
    .filter((t): t is string => typeof t === "string")
    .map(seededTextKey),
);

/** True for a line the templates seed to promise the door check: one of
 *  the labels, the slot lines or the platform's own line. Text the
 *  merchant wrote in their own words is theirs, and not recognised. */
export function isDoorCheckText(text: string | null | undefined): boolean {
  return typeof text === "string" && DOOR_CHECK_TEXT.has(seededTextKey(text));
}

/* ─────────────────────────────────────────────────────────────────── */
/* Governorate groups                                                  */
/* ─────────────────────────────────────────────────────────────────── */

export interface GovernorateGroup<T> {
  value: T;
  codes: GovernorateCode[];
}

/** Governorates sharing one value (by `key`), in the governorate list's
 *  order; each group keeps the first value it met. */
export function groupGovernorates<T>(
  entries: readonly { code: GovernorateCode; value: T }[],
  key: (value: T) => string,
): GovernorateGroup<T>[] {
  const groups = new Map<string, GovernorateGroup<T>>();
  for (const { code, value } of entries) {
    const k = key(value);
    const group = groups.get(k);
    if (group) group.codes.push(code);
    else groups.set(k, { value, codes: [code] });
  }
  return [...groups.values()];
}

/** The groups to name, with the biggest last as "the other governorates"
 *  when every governorate is covered and it holds more than one. */
export function withRestLast<T>(
  groups: GovernorateGroup<T>[],
  coversAll: boolean,
): { listed: GovernorateGroup<T>[]; rest: GovernorateGroup<T> | null } {
  if (!coversAll || groups.length < 2) return { listed: groups, rest: null };
  let biggest = groups[0];
  for (const g of groups) if (biggest && g.codes.length > biggest.codes.length) biggest = g;
  if (!biggest || biggest.codes.length < 2) return { listed: groups, rest: null };
  return { listed: groups.filter((g) => g !== biggest), rest: biggest };
}

/* ─────────────────────────────────────────────────────────────────── */
/* Delivery times                                                      */
/* ─────────────────────────────────────────────────────────────────── */

/** A delivery time as a store may promise it, never sooner than the shop
 *  set: whole hours under a day, whole days from a day on, each rounded up
 *  (30 hours is «يومين», not «يوم واحد»). */
export function promisedHours(hours: number): number {
  return hours < 24 ? Math.ceil(hours) : Math.ceil(hours / 24) * 24;
}

function positiveHours(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

/** The delivery time the merchant entered on the rate one governorate is
 *  charged with (its own rate, else the default rate), or null. */
function rateHours(shipping: GovernorateShippingConfig | null | undefined, code: GovernorateCode): number | null {
  return positiveHours(resolveShippingRate(shipping, code)?.eta_hours);
}

/**
 * The store-wide times the merchant set on Delivery fees («وقت التوصيل»,
 * commerce.delivery_promise): Baghdad's and the other governorates', in
 * hours as set, either null when not set. Null when neither is set: then
 * the times on the delivery rates decide, as they did before the store had
 * this setting. A value that is no time (zero, negative, not a finite
 * number) reads as unset, as a rate's time does.
 */
function storeWideHours(settings: PromiseSettings): { baghdad: number | null; provinces: number | null } | null {
  const promise = settings?.delivery_promise;
  const baghdad = positiveHours(promise?.baghdad_hours);
  const provinces = positiveHours(promise?.provinces_hours);
  return baghdad === null && provinces === null ? null : { baghdad, provinces };
}

/**
 * The delivery time one governorate is promised, in promised hours, or
 * null when the shop set none for it. The one rule every delivery time of
 * a store follows: the store-wide times while either is set — the
 * governorate's own when the merchant gave it one, else Baghdad's for
 * Baghdad and the other governorates' for every other one — whatever the
 * rates carry; else the time on the rate the governorate is charged with.
 * A road notice in force there adds its days (road-notice).
 */
export function governorateDeliveryHours(settings: PromiseSettings, code: GovernorateCode): number | null {
  const usual = usualHours(settings, code);
  return usual === null ? null : promisedHours(usual + roadDelayDays(settings, code) * 24);
}

/** The time as set, before any road notice. */
function usualHours(settings: PromiseSettings, code: GovernorateCode): number | null {
  const storeWide = storeWideHours(settings);
  if (!storeWide) return rateHours(settings?.shipping, code);
  return (
    positiveHours(settings?.delivery_promise?.by_governorate?.[code]) ??
    (code === "BG" ? storeWide.baghdad : storeWide.provinces)
  );
}

/**
 * The delivery times a store promises, in promised hours
 * (governorateDeliveryHours):
 * - "promise": the store-wide times decide — Baghdad and the other
 *   governorates, either of them null when not set — and no governorate
 *   differs from them, by its own time or by a road notice.
 * - "rates": governorates are timed one by one: by the delivery rates that
 *   carry a time, or by the store-wide times with some that differ. Governorates are grouped by the time as printed in
 *   `locale`, so two settings that read the same share one group; `all` is
 *   set when one time covers every governorate, else `listed` and `rest`
 *   (the biggest group, said as "the other governorates", only when all
 *   are covered).
 * Null when the merchant set no time at all: no time is promised.
 */
export type DeliveryTimes =
  | {
      from: "rates";
      all: number | null;
      listed: GovernorateGroup<number>[];
      rest: GovernorateGroup<number> | null;
    }
  | { from: "promise"; baghdad: number | null; provinces: number | null };

export function deliveryTimes(settings: PromiseSettings, locale: LocaleCode): DeliveryTimes | null {
  const oneByOne =
    (settings?.road_now?.length ?? 0) > 0 ||
    Object.values(settings?.delivery_promise?.by_governorate ?? {}).some((h) => positiveHours(h) !== null);
  if (!oneByOne && storeWideHours(settings)) return { from: "promise", ...baghdadAndProvincesHours(settings) };
  const known = IRAQ_GOVERNORATES.flatMap((g) => {
    const hours = governorateDeliveryHours(settings, g.code);
    return hours === null ? [] : [{ code: g.code, value: hours }];
  });
  if (known.length === 0) return null;
  const groups = groupGovernorates(known, (hours) => deliveryTimeWords(hours, locale));
  const coversAll = known.length === IRAQ_GOVERNORATES.length;
  const only = groups.length === 1 && coversAll ? groups[0] : undefined;
  if (only) return { from: "rates", all: only.value, listed: [], rest: null };
  const { listed, rest } = withRestLast(groups, coversAll);
  return { from: "rates", all: null, listed, rest };
}

/**
 * The time to Baghdad and the slowest time to the rest of Iraq, in
 * promised hours (governorateDeliveryHours), for a card that states the
 * two (delivery_promise) and the settings screen that sets them. The rest
 * of Iraq only when every other governorate has a time, or the slowest
 * would be a guess. Governorates late by a road notice are left out of the
 * slowest while others are on time: the card names them beside it. Null for
 * a time the shop did not set.
 */
export function baghdadAndProvincesHours(settings: PromiseSettings): { baghdad: number | null; provinces: number | null } {
  const others = IRAQ_GOVERNORATES.map((g) => g.code).filter((code) => code !== "BG");
  const onTime = others.filter((code) => roadDelayDays(settings, code) === 0);
  const provinces = others.map((code) => governorateDeliveryHours(settings, code));
  const said = (onTime.length > 0 ? onTime : others).map((code) => governorateDeliveryHours(settings, code));
  return {
    baghdad: governorateDeliveryHours(settings, "BG"),
    provinces: provinces.every((h) => h !== null) ? Math.max(...said.filter((h): h is number => h !== null)) : null,
  };
}

/**
 * A delivery time in the words the store's lines say it for a shopper
 * reading `locale`: rounded up the way every promise is (promisedHours). The
 * settings screen labels its choices with it, so the merchant picks the
 * words shoppers read.
 */
export function deliveryTimeWords(hours: number, locale: LocaleCode): string {
  return formatHours(promisedHours(hours), locale);
}

/* ─────────────────────────────────────────────────────────────────── */
/* Reaching the shop                                                   */
/* ─────────────────────────────────────────────────────────────────── */

/** What says whether, and how, a shopper can reach the shop: the WhatsApp
 *  and call numbers the store shows (resolved the way its buttons resolve
 *  them) and the email in its commerce settings. */
export interface ShopContact {
  commerce: Pick<StoreCommerceConfig, "socials"> | null | undefined;
  whatsapp: string | null;
  phone: string | null;
}

const EMAIL = /^[^\s@()[\]]+@[^\s@()[\]]+\.[^\s@()[\]]+$/;

/** The ways a shopper can reach the shop, as its policy pages link them:
 *  its WhatsApp number and the number to call (the WhatsApp one when it
 *  has no other), each one a shopper can reach by the rule every WhatsApp
 *  and call button decides with (isPlausiblePhone: no blank, short or
 *  placeholder number), and its email when it is one. */
export function shopChannels(contact: ShopContact): { wa: string | null; phone: string | null; email: string | null } {
  const address = contact.commerce?.socials?.email?.trim();
  return {
    wa: firstPlausiblePhone(contact.whatsapp),
    phone: firstPlausiblePhone(contact.phone, contact.whatsapp),
    email: address && EMAIL.test(address) ? address : null,
  };
}

/** True when a shopper can reach the shop: it shows a number or an email
 *  (shopChannels). Only then does a line ask the shopper to message it, on
 *  its policy pages and in its answers about returns (`reachable`). */
export function canReachShop(contact: ShopContact): boolean {
  const { phone, email } = shopChannels(contact);
  return phone !== null || email !== null;
}

/* ─────────────────────────────────────────────────────────────────── */
/* Returns                                                             */
/* ─────────────────────────────────────────────────────────────────── */

/** The return window the merchant set, in days, or null. */
export function returnWindowDays(settings: PromiseSettings): number | null {
  const days = settings?.returns_policy?.window_days;
  return typeof days === "number" && Number.isInteger(days) && days > 0 ? days : null;
}

/* ─────────────────────────────────────────────────────────────────── */
/* Lines, in the template's voice                                      */
/* ─────────────────────────────────────────────────────────────────── */

interface LineVoice {
  governorate: (code: GovernorateCode) => string;
  names: (names: string[]) => string;
  baghdad: string;
  rest: string;
  outsideBaghdad: string;
  all: (time: string) => string;
  part: (where: string, time: string) => string;
  join: (parts: string[]) => string;
  feeNote: string;
  returnWindow: (days: string) => string;
  returnProblem: string;
  changeAtConfirm: string;
}

const AR_LINES: LineVoice = {
  governorate: (code) => governorateLabel(code, "ar"),
  names: (names) => names.join("، "),
  baghdad: "بغداد",
  rest: "باقي المحافظات",
  outsideBaghdad: "المحافظات غير بغداد",
  all: (time) => `يوصلك الطلب خلال ${time}`,
  part: (where, time) => `${where} خلال ${time}`,
  join: (parts) => parts.join("، و"),
  feeNote: "تطلعلك أجرة التوصيل بالسلة قبل ما تأكد طلبك.",
  returnWindow: (days) => `تكدر ترجّع طلبك خلال ${days} من يوم ما يوصلك.`,
  returnProblem: "إذا وصلك طلب بيه مشكلة أو مو مثل ما طلبت، راسلنا ونتفاهم وياك على الحل.",
  changeAtConfirm: "تكدر تغيّر طلبك أو تلغيه لما نتواصل وياك حتى نأكد الطلب، قبل ما يطلع ويا المندوب.",
};

const EN_LINES: LineVoice = {
  governorate: (code) => governorateLabel(code, "en"),
  names: (names) => names.join(", "),
  baghdad: "Baghdad",
  rest: "other governorates",
  outsideBaghdad: "Outside Baghdad",
  all: (time) => `Your order arrives within ${time}`,
  part: (where, time) => `${where} within ${time}`,
  join: (parts) => parts.join(", "),
  feeNote: "You see the delivery fee in your cart before you confirm your order.",
  returnWindow: (days) => `You can return your order within ${days} of receiving it.`,
  returnProblem: "If your order arrives with a problem or is not what you ordered, message us and we will work it out with you.",
  changeAtConfirm: "You can change or cancel your order when we contact you to confirm it, before it leaves with the courier.",
};

const KU_LINES: LineVoice = {
  governorate: (code) => governorateLabel(code, "ku"),
  names: (names) => names.join("، "),
  baghdad: "بەغدا",
  rest: "پارێزگاکانی تر",
  outsideBaghdad: "پارێزگاکان جگە لە بەغدا",
  all: (time) => `داواکارییەکەت لە ماوەی ${time}دا دەگات`,
  part: (where, time) => `${where} لە ماوەی ${time}دا`,
  join: (parts) => parts.join("، و "),
  feeNote: "کرێی گەیاندن لە سەبەتەدا دەبینیت، پێش ئەوەی داواکارییەکەت پشتڕاست بکەیتەوە.",
  returnWindow: (days) => `دەتوانیت لە ماوەی ${days}دا دوای وەرگرتن، داواکارییەکەت بگەڕێنیتەوە.`,
  returnProblem: "ئەگەر داواکارییەکەت کێشەیەکی هەبوو یان وەک ئەوە نەبوو کە داوات کردووە، نامەمان بۆ بنێرە و پێکەوە چارەسەری دەکەین.",
  changeAtConfirm: "کاتێک پەیوەندیت پێوە دەکەین بۆ پشتڕاستکردنەوە، دەتوانیت داواکارییەکەت بگۆڕیت یان هەڵیبوەشێنیتەوە، پێش ئەوەی لەگەڵ گەیەنەر بڕوات.",
};

const LINES: Record<LocaleCode, LineVoice> = { ar: AR_LINES, en: EN_LINES, ku: KU_LINES };

/**
 * The store's delivery time in one line («بغداد خلال يوم واحد، وباقي
 * المحافظات خلال 3 أيام»), from the times the merchant set — the same
 * times, rounding and grouping as the shipping policy. Null when the
 * merchant set none: then no delivery time is said anywhere.
 */
export function deliveryTimeLine(settings: PromiseSettings, locale: LocaleCode): string | null {
  const times = deliveryTimes(settings, locale);
  if (!times) return null;
  const v = LINES[locale];
  const time = (hours: number) => deliveryTimeWords(hours, locale);
  if (times.from === "rates") {
    if (times.all !== null) return v.all(time(times.all));
    const parts = times.listed.map((g) => v.part(v.names(g.codes.map(v.governorate)), time(g.value)));
    if (times.rest) parts.push(v.part(v.rest, time(times.rest.value)));
    return v.join(parts);
  }
  const { baghdad, provinces } = times;
  if (baghdad !== null && provinces !== null && time(baghdad) === time(provinces)) return v.all(time(baghdad));
  const parts: string[] = [];
  if (baghdad !== null) parts.push(v.part(v.baghdad, time(baghdad)));
  if (provinces !== null) parts.push(v.part(baghdad !== null ? v.rest : v.outsideBaghdad, time(provinces)));
  return v.join(parts);
}

/** Where the delivery fee is shown: true for every store, whatever its fees. */
export function deliveryFeeNote(locale: LocaleCode): string {
  return LINES[locale].feeNote;
}

/** What a shopper can still do about an order without a way to reach the
 *  shop: change or cancel it when the shop contacts them to confirm it,
 *  which every store does before an order leaves. The returns answer says
 *  it (returnsLine), and so do the policy pages (policy-pages). */
export function changeAtConfirmLine(locale: LocaleCode): string {
  return LINES[locale].changeAtConfirm;
}

/** What a store says about returns: the window when the merchant set one;
 *  else, to a shopper who can reach the shop (`reachable`), how a problem
 *  with an order is sorted out; else what they can still do, change or
 *  cancel the order when the shop confirms it. No window is said. */
export function returnsLine(settings: PromiseSettings, locale: LocaleCode): string {
  const v = LINES[locale];
  const days = returnWindowDays(settings);
  if (days !== null) return v.returnWindow(formatHours(days * 24, locale));
  return settings?.reachable === true ? v.returnProblem : v.changeAtConfirm;
}

/* ─────────────────────────────────────────────────────────────────── */
/* Labels and answers the store writes                                 */
/* ─────────────────────────────────────────────────────────────────── */

/**
 * The label a template seeds where a pill, badge or message says the
 * store's delivery time. It is never shown as written: it shows the time
 * the merchant entered (deliveryTimeLine), and nothing when none is set.
 */
export const DELIVERY_TIME_LABEL: I18nString = { ar: "مدة التوصيل", en: "Delivery time", ku: "ماوەی گەیاندن" };

const DELIVERY_TIME_LABEL_TEXT = new Set(
  Object.values(DELIVERY_TIME_LABEL).filter((t): t is string => typeof t === "string").map(seededTextKey),
);

/** True for the label that stands for the store's delivery time. */
export function isDeliveryTimeLabel(text: string | null | undefined): boolean {
  return typeof text === "string" && DELIVERY_TIME_LABEL_TEXT.has(seededTextKey(text));
}

/**
 * Every delivery line the templates seeded under a product page's order
 * button (`delivery_sla_i18n`) when the line still named a time of the
 * platform's, in every language a store may hold. Such a line is no time
 * the shop set: it reads as unset, and the order card says the time the
 * merchant entered in the settings, or none.
 */
export const SEEDED_DELIVERY_SLA_LINES: readonly I18nString[] = [
  { ar: "بغداد بنفس اليوم، والمحافظات خلال 1–2 يوم", en: "Same-day in Baghdad, 1–2 days elsewhere" },
  { ar: "بغداد خلال يوم، وبقية المحافظات خلال 1–3 أيام", en: "Baghdad within a day, other governorates in 1–3 days" },
];

const SEEDED_DELIVERY_SLA_TEXT = new Set(
  SEEDED_DELIVERY_SLA_LINES.flatMap((line) => Object.values(line))
    .filter((t): t is string => typeof t === "string")
    .map(seededTextKey),
);

/**
 * True when a stored delivery line (one text per language) says a time of
 * the merchant's own in some language: not empty, and not a line the
 * templates seeded (SEEDED_DELIVERY_SLA_LINES).
 */
export function hasOwnDeliveryLine(value: unknown): boolean {
  if (typeof value !== "object" || value === null) return false;
  return Object.values(value).some(
    (text) => typeof text === "string" && text.trim() !== "" && !SEEDED_DELIVERY_SLA_TEXT.has(seededTextKey(text)),
  );
}

/**
 * The times every delivery card (the delivery_promise section) was seeded
 * with before the merchant's times had fields of their own: Baghdad in 6
 * hours, the other governorates in 48, which no shop set.
 */
export const SEEDED_DELIVERY_CARD_HOURS = { baghdad_hours: 6, provinces_hours: 48 } as const;

function storedHours(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : null;
}

/**
 * The merchant's own times on a delivery card as stored, null for a time
 * they did not set: the card's own fields (`own_baghdad_hours`,
 * `own_provinces_hours`), else the fields a card stored before them
 * (`baghdad_hours`, `provinces_hours`), unless both of those still hold
 * the seeded pair (SEEDED_DELIVERY_CARD_HOURS), which is nobody's.
 */
export function deliveryCardOwnHours(stored: unknown): { baghdad: number | null; provinces: number | null } {
  if (typeof stored !== "object" || stored === null) return { baghdad: null, provinces: null };
  const card = stored as Record<string, unknown>;
  const seeded =
    card.baghdad_hours === SEEDED_DELIVERY_CARD_HOURS.baghdad_hours &&
    card.provinces_hours === SEEDED_DELIVERY_CARD_HOURS.provinces_hours;
  return {
    baghdad: storedHours(card.own_baghdad_hours) ?? (seeded ? null : storedHours(card.baghdad_hours)),
    provinces: storedHours(card.own_provinces_hours) ?? (seeded ? null : storedHours(card.provinces_hours)),
  };
}

/** A line as the store shows it, and whether it is the merchant's own
 *  text (editable in place) or one the store writes from its settings. */
export interface ShownLine {
  text: string;
  own: boolean;
}

/**
 * A pill, badge, chip or message label as the store shows it (`text` is the
 * label as resolved for the shopper's language): a door-check label only
 * while the door check is on, the delivery-time label as the store's
 * delivery time, any other label as written. Null = not shown: a door
 * check switched off, no delivery time set, or an empty label (a retired
 * label reads as unset), so a row closes up instead of leaving a gap.
 */
export function shownLabel(text: string, settings: PromiseSettings, locale: LocaleCode): ShownLine | null {
  if (!text.trim()) return null;
  if (isDoorCheckText(text)) return doorCheckOn(settings) ? { text, own: true } : null;
  if (isDeliveryTimeLabel(text)) {
    const line = deliveryTimeLine(settings, locale);
    return line === null ? null : { text: line, own: false };
  }
  return { text, own: true };
}

/**
 * A door-check slot — the line a section keeps for the door check
 * (delivery_promise's door-check line, the reassurance under an order
 * button or a checkout's payment block), by the rule checkout_form's line
 * follows: left empty, the platform's line (DOOR_CHECK_LINE) while the
 * door check is on and nothing while it is off; a line the templates
 * seed (isDoorCheckText) only while it is on; any other line is the
 * merchant's and shows as written. Null = not shown.
 */
export function doorCheckSlot(own: string, settings: PromiseSettings, locale: LocaleCode): ShownLine | null {
  if (!own.trim()) return doorCheckOn(settings) ? { text: DOOR_CHECK_LINE[locale], own: false } : null;
  if (isDoorCheckText(own) && !doorCheckOn(settings)) return null;
  return { text: own, own: true };
}

/**
 * A promise item — a pillar or feature card, its title and body as
 * resolved for the shopper: a door-check title shows only while the door
 * check is on; the delivery-time title (DELIVERY_TIME_LABEL) says the
 * store's delivery time under it unless the merchant wrote their own, and
 * the card is not shown when no time is set. Any other card as written.
 * Null = not shown.
 */
export function shownPromiseItem(
  title: string,
  body: string,
  settings: PromiseSettings,
  locale: LocaleCode,
): { body: ShownLine } | null {
  if (isDoorCheckText(title) && !doorCheckOn(settings)) return null;
  if (isDeliveryTimeLabel(title) && !body.trim()) {
    const line = deliveryTimeLine(settings, locale);
    return line === null ? null : { body: { text: `${line}.`, own: false } };
  }
  return { body: { text: body, own: true } };
}

/**
 * Questions and headings the templates seed whose answer is a service
 * promise. Left without an answer of the merchant's, the store writes it
 * from its settings (promiseAnswer):
 * - "delivery_time": how long delivery takes — the delivery time, or no
 *   answer at all (the question is not shown) when none is set;
 * - "delivery": the delivery heading of a product page — the delivery
 *   time when set, and where the fee is shown;
 * - "returns": the returns question or heading — the return window when
 *   set, else how a problem is sorted out, or, to a shopper with no way to
 *   reach the shop, when the order can be changed or cancelled
 *   (returnsLine).
 */
export type PromiseTopic = "delivery_time" | "delivery" | "returns";

const TOPIC_HEADINGS: Readonly<Record<PromiseTopic, readonly string[]>> = {
  delivery_time: [
    "شكد يطول التوصيل؟",
    "شكد ياخذ التوصيل؟",
    "How long does delivery take?",
    "گەیاندن چەند دەخایەنێت؟",
    "متى يوصل طلبي؟",
    "When will my order arrive?",
    "کەی داواکارییەکەم دەگات؟",
    "كم تستغرق مدة التوصيل؟",
    "How long does shipping take?",
  ],
  delivery: ["التوصيل", "Delivery", "گەیاندن", "الشحن", "Shipping", "ناردن"],
  returns: [
    "الاستبدال والإرجاع",
    "Exchange and returns",
    "گۆڕینەوە و گەڕاندنەوە",
    "الإرجاع",
    "Returns",
    "گەڕاندنەوە",
    "شنو سياسة الإرجاع؟",
    "ما هي سياسة الإرجاع؟",
    "What is the return policy?",
    "أكدر أبدّل أو أرجّع الطلب؟",
    "هل أقدر أستبدل أو أرجع الطلب؟",
    "Can I exchange or return my order?",
    "دەتوانم داواکارییەکەم بگۆڕمەوە یان بیگەڕێنمەوە؟",
    "أكدر أبدّل المقاس؟",
    "Can I exchange the size?",
    "دەتوانم قەبارەکە بگۆڕمەوە؟",
  ],
};

const TOPIC_OF = new Map<string, PromiseTopic>(
  (Object.entries(TOPIC_HEADINGS) as [PromiseTopic, readonly string[]][]).flatMap(([topic, headings]) =>
    headings.map((heading) => [seededTextKey(heading), topic] as const),
  ),
);

/** The promise a seeded question or heading asks for, or null for any
 *  other text (the merchant's own questions are answered by them). */
export function promiseTopic(heading: string | null | undefined): PromiseTopic | null {
  return typeof heading === "string" ? (TOPIC_OF.get(seededTextKey(heading)) ?? null) : null;
}

/** What the store says under a question or heading of `topic` that holds
 *  no answer of the merchant's. Null = nothing true to say: the item is
 *  not shown. */
export function promiseAnswer(topic: PromiseTopic, settings: PromiseSettings, locale: LocaleCode): string | null {
  if (topic === "returns") return returnsLine(settings, locale);
  const time = deliveryTimeLine(settings, locale);
  if (topic === "delivery_time") return time === null ? null : `${time}.`;
  return time === null ? deliveryFeeNote(locale) : `${time}. ${deliveryFeeNote(locale)}`;
}

/**
 * The answer under a question or heading of `topic` (null for one that
 * asks for no promise): the merchant's own when they wrote one; under a
 * promise question left without one, what the store says from its
 * settings (promiseAnswer). Null = nothing true to say: the item is not
 * shown. An empty answer under any other question stays as it is.
 */
export function topicAnswer(
  topic: PromiseTopic | null,
  own: string,
  settings: PromiseSettings,
  locale: LocaleCode,
): ShownLine | null {
  if (own.trim() || topic === null) return { text: own, own: true };
  const answer = promiseAnswer(topic, settings, locale);
  return answer === null ? null : { text: answer, own: false };
}

/** topicAnswer for an FAQ item or a titled panel, by its question or
 *  title as the shopper reads it. */
export function shownAnswer(
  heading: string,
  own: string,
  settings: PromiseSettings,
  locale: LocaleCode,
): ShownLine | null {
  return topicAnswer(promiseTopic(heading), own, settings, locale);
}
