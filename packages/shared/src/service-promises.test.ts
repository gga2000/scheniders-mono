import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { IRAQ_GOVERNORATES, type GovernorateCode } from "./governorates";
import { buildPolicyPage } from "./policy-pages";
import {
  DELIVERY_TIME_LABEL,
  DOOR_CHECK_LABELS,
  DOOR_CHECK_LINE,
  DOOR_CHECK_SLOT_LINES,
  SEEDED_DELIVERY_CARD_HOURS,
  SEEDED_DELIVERY_SLA_LINES,
  baghdadAndProvincesHours,
  canReachShop,
  deliveryCardOwnHours,
  deliveryFeeNote,
  deliveryTimeLine,
  deliveryTimeWords,
  deliveryTimes,
  doorCheckOn,
  doorCheckSlot,
  governorateDeliveryHours,
  hasOwnDeliveryLine,
  isDeliveryTimeLabel,
  isDoorCheckText,
  promiseAnswer,
  promiseTopic,
  promisedHours,
  returnWindowDays,
  returnsLine,
  seededTextKey,
  shownAnswer,
  shownLabel,
  shownPromiseItem,
  topicAnswer,
  type PromiseSettings,
} from "./service-promises";
import type { GovernorateShippingConfig, GovernorateShippingRate } from "./types/store-config-v2";

const ON: PromiseSettings = { returns_policy: { inspect_before_paying: true } };
const OFF: PromiseSettings = { returns_policy: { inspect_before_paying: false } };

function withShipping(shipping: GovernorateShippingConfig): PromiseSettings {
  return { shipping };
}

describe("doorCheckOn — only when the merchant switched it on", () => {
  it("is on for true and off for false, unset or no settings", () => {
    expect(doorCheckOn(ON)).toBe(true);
    expect(doorCheckOn(OFF)).toBe(false);
    expect(doorCheckOn({ returns_policy: {} })).toBe(false);
    expect(doorCheckOn({})).toBe(false);
    expect(doorCheckOn(null)).toBe(false);
    expect(doorCheckOn(undefined)).toBe(false);
  });

  it("has its own line in every language", () => {
    expect(DOOR_CHECK_LINE.ar).not.toBe("");
    expect(DOOR_CHECK_LINE.en).not.toBe("");
    expect(DOOR_CHECK_LINE.ku).not.toBe("");
  });
});

describe("isDoorCheckText — the lines templates seed, nothing the merchant wrote", () => {
  it("knows every seeded label and slot line, and the platform's line, in every language, spaces aside", () => {
    for (const line of [...DOOR_CHECK_LABELS, ...DOOR_CHECK_SLOT_LINES, DOOR_CHECK_LINE]) {
      for (const text of Object.values(line)) {
        expect(isDoorCheckText(text)).toBe(true);
        expect(isDoorCheckText(`  ${text}\n`)).toBe(true);
      }
    }
  });

  it("leaves other text alone, even text that mentions checking", () => {
    expect(isDoorCheckText("الدفع عند الاستلام")).toBe(false);
    expect(isDoorCheckText("افتح وتأكد قبل ما تدفع، وتوصيل مجاني")).toBe(false);
    expect(isDoorCheckText("تدفع بعد التنفيذ — بدون مقدّم")).toBe(false);
    expect(isDoorCheckText("")).toBe(false);
    expect(isDoorCheckText(null)).toBe(false);
    expect(isDoorCheckText(undefined)).toBe(false);
  });
});

describe("promisedHours — never sooner than the shop set", () => {
  it("rounds hours up under a day and whole days up from a day on", () => {
    expect(promisedHours(1.2)).toBe(2);
    expect(promisedHours(6)).toBe(6);
    expect(promisedHours(23.5)).toBe(24);
    expect(promisedHours(24)).toBe(24);
    expect(promisedHours(25)).toBe(48);
    expect(promisedHours(30)).toBe(48);
    expect(promisedHours(72)).toBe(72);
  });
});

describe("deliveryTimes — the times the merchant entered", () => {
  it("is null when no time is set anywhere", () => {
    expect(deliveryTimes(null, "ar")).toBeNull();
    expect(deliveryTimes({}, "ar")).toBeNull();
    // Fees without a time promise no time.
    expect(deliveryTimes(withShipping({ default_rate: { fee_iqd: 5000 } }), "ar")).toBeNull();
    // Zero, negative and non-finite times are not times.
    expect(
      deliveryTimes(withShipping({ default_rate: { fee_iqd: 5000, eta_hours: 0 } }), "ar"),
    ).toBeNull();
    expect(deliveryTimes({ delivery_promise: { baghdad_hours: -5, provinces_hours: Number.NaN } }, "ar")).toBeNull();
  });

  it("says one time for every governorate when one time covers them all", () => {
    expect(deliveryTimes(withShipping({ default_rate: { fee_iqd: 5000, eta_hours: 48 } }), "ar")).toEqual({
      from: "rates",
      all: 48,
      listed: [],
      rest: null,
    });
  });

  it("groups by the time as printed, so 47 and 48 hours are both «يومين»", () => {
    const times = deliveryTimes(
      withShipping({ default_rate: { fee_iqd: 5000, eta_hours: 48 }, rates: { BG: { fee_iqd: 3000, eta_hours: 47 } } }),
      "ar",
    );
    expect(times).toEqual({ from: "rates", all: 48, listed: [], rest: null });
  });

  it("names the faster governorates and says the rest as «باقي المحافظات»", () => {
    const times = deliveryTimes(
      withShipping({ default_rate: { fee_iqd: 5000, eta_hours: 72 }, rates: { BG: { fee_iqd: 3000, eta_hours: 12 } } }),
      "ar",
    );
    expect(times?.from).toBe("rates");
    if (times?.from !== "rates") return;
    expect(times.all).toBeNull();
    expect(times.listed).toEqual([{ value: 12, codes: ["BG"] }]);
    expect(times.rest?.value).toBe(72);
    expect(times.rest?.codes).toHaveLength(IRAQ_GOVERNORATES.length - 1);
  });

  it("never says «the rest» for governorates that have no time", () => {
    const times = deliveryTimes(withShipping({ rates: { BG: { fee_iqd: 3000, eta_hours: 24 } } }), "ar");
    expect(times).toEqual({ from: "rates", all: null, listed: [{ value: 24, codes: ["BG"] }], rest: null });
  });

  it("falls back to the store-wide promise when no rate carries a time", () => {
    expect(
      deliveryTimes(
        { shipping: { default_rate: { fee_iqd: 5000 } }, delivery_promise: { baghdad_hours: 20, provinces_hours: 50 } },
        "ar",
      ),
    ).toEqual({ from: "promise", baghdad: 20, provinces: 72 });
    expect(deliveryTimes({ delivery_promise: { provinces_hours: 48 } }, "en")).toEqual({
      from: "promise",
      baghdad: null,
      provinces: 48,
    });
  });
});

describe("baghdadAndProvincesHours — the two times a delivery card states", () => {
  it("takes Baghdad and the slowest province from the rates, rounded up", () => {
    expect(
      baghdadAndProvincesHours(
        withShipping({ default_rate: { fee_iqd: 5000, eta_hours: 30 }, rates: { BG: { fee_iqd: 3000, eta_hours: 5.5 } } }),
      ),
    ).toEqual({ baghdad: 6, provinces: 48 });
  });

  it("gives no provinces time unless every province has one", () => {
    expect(baghdadAndProvincesHours(withShipping({ rates: { BG: { fee_iqd: 3000, eta_hours: 12 }, BA: { fee_iqd: 6000, eta_hours: 72 } } }))).toEqual({
      baghdad: 12,
      provinces: null,
    });
  });

  it("gives no Baghdad time when only provinces have one", () => {
    expect(baghdadAndProvincesHours(withShipping({ rates: { BA: { fee_iqd: 6000, eta_hours: 72 } } }))).toEqual({
      baghdad: null,
      provinces: null,
    });
  });

  it("falls back to the store-wide promise, and to nothing", () => {
    expect(baghdadAndProvincesHours({ delivery_promise: { baghdad_hours: 24, provinces_hours: 49 } })).toEqual({
      baghdad: 24,
      provinces: 72,
    });
    expect(baghdadAndProvincesHours(null)).toEqual({ baghdad: null, provinces: null });
  });
});

describe("one rule for every delivery time: the store-wide time first, then the rates' times", () => {
  /** A shop that set its times on Delivery fees, and still holds the times
   *  its rates carried before the store had a setting for them. */
  const BOTH: PromiseSettings = {
    shipping: { default_rate: { fee_iqd: 5000, eta_hours: 24 }, rates: { BA: { fee_iqd: 6000, eta_hours: 6 } } },
    delivery_promise: { baghdad_hours: 12, provinces_hours: 72 },
  };

  it("the store-wide time decides while it holds either time, whatever the rates carry", () => {
    expect(deliveryTimes(BOTH, "ar")).toEqual({ from: "promise", baghdad: 12, provinces: 72 });
    expect(baghdadAndProvincesHours(BOTH)).toEqual({ baghdad: 12, provinces: 72 });
    expect(deliveryTimeLine(BOTH, "ar")).toBe("بغداد خلال 12 ساعة، وباقي المحافظات خلال 3 أيام");
    expect(governorateDeliveryHours(BOTH, "BG")).toBe(12);
    // Basra's rate said 6 hours: Basra is promised the provinces' time.
    expect(governorateDeliveryHours(BOTH, "BA")).toBe(72);
    expect(governorateDeliveryHours(BOTH, "NI")).toBe(72);
  });

  it("with one time set, the other side says none, and the rates' times no longer count", () => {
    const baghdadOnly: PromiseSettings = { ...BOTH, delivery_promise: { baghdad_hours: 12 } };
    expect(deliveryTimes(baghdadOnly, "ar")).toEqual({ from: "promise", baghdad: 12, provinces: null });
    expect(baghdadAndProvincesHours(baghdadOnly)).toEqual({ baghdad: 12, provinces: null });
    expect(deliveryTimeLine(baghdadOnly, "ar")).toBe("بغداد خلال 12 ساعة");
    expect(governorateDeliveryHours(baghdadOnly, "BA")).toBeNull();

    const provincesOnly: PromiseSettings = { ...BOTH, delivery_promise: { provinces_hours: 72 } };
    expect(baghdadAndProvincesHours(provincesOnly)).toEqual({ baghdad: null, provinces: 72 });
    expect(deliveryTimeLine(provincesOnly, "en")).toBe("Outside Baghdad within 3 days");
    expect(governorateDeliveryHours(provincesOnly, "BG")).toBeNull();
    expect(governorateDeliveryHours(provincesOnly, "BA")).toBe(72);
  });

  it("without a store-wide time, the rates' times decide as they did", () => {
    for (const delivery_promise of [undefined, {}, { governorates_covered: 18 }]) {
      const settings: PromiseSettings = { ...BOTH, delivery_promise };
      expect(deliveryTimeLine(settings, "ar")).toBe("البصرة خلال 6 ساعات، وباقي المحافظات خلال يوم واحد");
      expect(baghdadAndProvincesHours(settings)).toEqual({ baghdad: 24, provinces: 24 });
      expect(governorateDeliveryHours(settings, "BA")).toBe(6);
      expect(governorateDeliveryHours(settings, "BG")).toBe(24);
    }
  });

  it("from the rates: the governorate's own rate's time, else the default rate's, rounded up", () => {
    const shipping = { default_rate: { fee_iqd: 5000, eta_hours: 30 }, rates: { BG: { fee_iqd: 5000, eta_hours: 5.5 } } };
    expect(governorateDeliveryHours({ shipping }, "BG")).toBe(6);
    expect(governorateDeliveryHours({ shipping }, "BA")).toBe(48);
    expect(governorateDeliveryHours({ shipping: { default_rate: { fee_iqd: 5000 } } }, "BG")).toBeNull();
    expect(governorateDeliveryHours(undefined, "BG")).toBeNull();
  });

  it("takes positive hours as a time, a fraction rounded up, and ignores anything else, as a rate's time is read", () => {
    const junk: unknown[] = [0, -12, Number.NaN, Number.POSITIVE_INFINITY, "24", null, {}];
    for (const hours of junk) {
      const settings = { ...BOTH, delivery_promise: { baghdad_hours: hours, provinces_hours: hours } } as PromiseSettings;
      expect(deliveryTimes(settings, "ar")?.from, String(hours)).toBe("rates");
      expect(governorateDeliveryHours(settings, "BA"), String(hours)).toBe(6);
    }
    expect(deliveryTimes({ delivery_promise: { baghdad_hours: 6, provinces_hours: 168 } }, "ar")).toEqual({
      from: "promise",
      baghdad: 6,
      provinces: 168,
    });
    expect(governorateDeliveryHours({ delivery_promise: { baghdad_hours: 5.5 } }, "BG")).toBe(6);
    expect(governorateDeliveryHours({ delivery_promise: { provinces_hours: 30 } }, "BA")).toBe(48);
  });

  it("the shipping policy names the times the store's lines name, for the same settings", () => {
    const policy = buildPolicyPage("shipping", { shopName: "", commerce: BOTH, whatsapp: null, phone: null }, "ar").body_md;
    expect(policy).toContain("- بغداد: خلال 12 ساعة");
    expect(policy).toContain("- باقي المحافظات: خلال 3 أيام");
    expect(policy).not.toContain("6 ساعات");
    expect(policy).not.toContain("يوم واحد");
  });

  it("says a time in the words its lines say it, rounded up", () => {
    expect(deliveryTimeWords(6, "ar")).toBe("6 ساعات");
    expect(deliveryTimeWords(30, "ar")).toBe("يومين");
    expect(deliveryTimeWords(168, "en")).toBe("7 days");
    expect(deliveryTimeWords(30, "ku")).toBe("2 ڕۆژ");
  });
});

describe("deliveryCardOwnHours — the merchant's own times on a delivery card as stored", () => {
  it("reads the card's own fields as typed, 6 and 48 too", () => {
    expect(deliveryCardOwnHours({ own_baghdad_hours: 6, own_provinces_hours: 48 })).toEqual({ baghdad: 6, provinces: 48 });
    expect(deliveryCardOwnHours({ own_provinces_hours: 72 })).toEqual({ baghdad: null, provinces: 72 });
  });

  it("reads the fields a card stored before as the merchant's, unless both still hold the seeded pair", () => {
    expect(deliveryCardOwnHours({ ...SEEDED_DELIVERY_CARD_HOURS })).toEqual({ baghdad: null, provinces: null });
    expect(deliveryCardOwnHours({ baghdad_hours: 6, provinces_hours: 72 })).toEqual({ baghdad: 6, provinces: 72 });
    expect(deliveryCardOwnHours({ baghdad_hours: 12 })).toEqual({ baghdad: 12, provinces: null });
    expect(deliveryCardOwnHours({ ...SEEDED_DELIVERY_CARD_HOURS, own_baghdad_hours: 24 })).toEqual({ baghdad: 24, provinces: null });
  });

  it("says no time for a value that is no time, or no card", () => {
    for (const stored of [null, undefined, "card", [], { own_baghdad_hours: 0 }, { own_baghdad_hours: 2.5 }, { baghdad_hours: "6" }]) {
      expect(deliveryCardOwnHours(stored), JSON.stringify(stored)).toEqual({ baghdad: null, provinces: null });
    }
  });
});

describe("hasOwnDeliveryLine — a delivery line of the merchant's own", () => {
  it("is not empty and not a line the templates seeded, in some language", () => {
    for (const line of SEEDED_DELIVERY_SLA_LINES) {
      expect(hasOwnDeliveryLine(line)).toBe(false);
      expect(hasOwnDeliveryLine({ ar: ` ${line.ar ?? ""}\r\n` })).toBe(false);
      expect(hasOwnDeliveryLine({ ...line, ku: "ڕۆژێک بۆ بەغدا" })).toBe(true);
    }
    expect(hasOwnDeliveryLine({ ar: "نوصل بغداد بيومها" })).toBe(true);
    expect(hasOwnDeliveryLine({ ar: " ", en: "" })).toBe(false);
    expect(hasOwnDeliveryLine(undefined)).toBe(false);
    expect(hasOwnDeliveryLine("نوصل بغداد بيومها")).toBe(false);
  });

  it("takes a line seeded in Arabic-Indic digits, as stores seeded before 16 Nov 2026 hold it, for the seeded line", () => {
    // Until #1206 the templates wrote these numbers as «١–٣»; two stores
    // on prod still hold the line that way.
    expect(
      hasOwnDeliveryLine({
        ar: "بغداد خلال يوم، وبقية المحافظات خلال ١–٣ أيام",
        en: "Baghdad within a day, other governorates in 1–3 days",
      }),
    ).toBe(false);
    expect(hasOwnDeliveryLine({ ar: "بغداد بنفس اليوم، والمحافظات خلال ١–٢ يوم" })).toBe(false);
    // A line of the merchant's own stays theirs, whatever its digits.
    expect(hasOwnDeliveryLine({ ar: "نوصل بغداد خلال ٢ ساعة" })).toBe(true);
  });
});

describe("seededTextKey — stored text as compared with the copy the templates seeded", () => {
  it("sets aside line endings, the spaces around it and the form of its digits", () => {
    expect(seededTextKey(" بغداد خلال ١–٣ أيام\r\n")).toBe("بغداد خلال 1–3 أيام");
    expect(seededTextKey("تكدر تلغي خلال أول ۱۲ ساعة")).toBe("تكدر تلغي خلال أول 12 ساعة");
    expect(seededTextKey("سطر\r\nوسطر")).toBe("سطر\nوسطر");
    expect(seededTextKey("Within 3 days")).toBe("Within 3 days");
  });
});

describe("deliveryTimeLine — one line in the template's voice", () => {
  it("says one time for every governorate", () => {
    const settings = withShipping({ default_rate: { fee_iqd: 5000, eta_hours: 48 } });
    expect(deliveryTimeLine(settings, "ar")).toBe("يوصلك الطلب خلال يومين");
    expect(deliveryTimeLine(settings, "en")).toBe("Your order arrives within 2 days");
    expect(deliveryTimeLine(settings, "ku")).toBe("داواکارییەکەت لە ماوەی 2 ڕۆژدا دەگات");
  });

  it("names Baghdad and the other governorates when they differ", () => {
    const settings = withShipping({ default_rate: { fee_iqd: 5000, eta_hours: 72 }, rates: { BG: { fee_iqd: 3000, eta_hours: 24 } } });
    expect(deliveryTimeLine(settings, "ar")).toBe("بغداد خلال يوم واحد، وباقي المحافظات خلال 3 أيام");
    expect(deliveryTimeLine(settings, "en")).toBe("Baghdad within 1 day, other governorates within 3 days");
    expect(deliveryTimeLine(settings, "ku")).toBe("بەغدا لە ماوەی 1 ڕۆژدا، و پارێزگاکانی تر لە ماوەی 3 ڕۆژدا");
  });

  it("says the store-wide promise, one time when both read the same", () => {
    expect(deliveryTimeLine({ delivery_promise: { baghdad_hours: 24, provinces_hours: 72 } }, "ar")).toBe(
      "بغداد خلال يوم واحد، وباقي المحافظات خلال 3 أيام",
    );
    expect(deliveryTimeLine({ delivery_promise: { baghdad_hours: 40, provinces_hours: 48 } }, "en")).toBe(
      "Your order arrives within 2 days",
    );
    expect(deliveryTimeLine({ delivery_promise: { provinces_hours: 72 } }, "ar")).toBe("المحافظات غير بغداد خلال 3 أيام");
    expect(deliveryTimeLine({ delivery_promise: { baghdad_hours: 6 } }, "en")).toBe("Baghdad within 6h");
  });

  it("says nothing when no time is set", () => {
    expect(deliveryTimeLine(null, "ar")).toBeNull();
    expect(deliveryTimeLine(withShipping({ default_rate: { fee_iqd: 5000 } }), "en")).toBeNull();
  });

  // The shipping policy and every promise line read the same settings with
  // the same rounding: a store never promises one time on its home page and
  // another on its shipping policy.
  it("names exactly the times the shipping policy names", () => {
    const codes = IRAQ_GOVERNORATES.map((g) => g.code);
    const eta = fc.option(fc.double({ min: 1, max: 200, noNaN: true }), { nil: undefined });
    const rate: fc.Arbitrary<GovernorateShippingRate> = fc.record({ fee_iqd: fc.constant(5000), eta_hours: eta });
    const shipping: fc.Arbitrary<GovernorateShippingConfig> = fc.record(
      {
        default_rate: rate,
        rates: fc.dictionary(fc.constantFrom(...codes), rate, { maxKeys: 5 }) as fc.Arbitrary<
          Partial<Record<GovernorateCode, GovernorateShippingRate>>
        >,
      },
      { requiredKeys: [] },
    );
    const promise = fc.record(
      { baghdad_hours: fc.integer({ min: 1, max: 200 }), provinces_hours: fc.integer({ min: 1, max: 200 }) },
      { requiredKeys: [] },
    );
    const timeWords = /(\d+ (?:أيام|يوم|ساعات|ساعة)|يوم واحد|يومين|ساعة واحدة|ساعتين|\d+ days?|\d+h|1 day)/g;
    fc.assert(
      fc.property(shipping, promise, (s, p) => {
        const settings: PromiseSettings = { shipping: s, delivery_promise: p };
        for (const locale of ["ar", "en"] as const) {
          const line = deliveryTimeLine(settings, locale);
          const policy = buildPolicyPage("shipping", { shopName: "", commerce: settings, whatsapp: null, phone: null }, locale).body_md;
          const etaTitle = locale === "en" ? "## How long delivery takes" : "## شكد ياخذ التوصيل";
          const etaPart = policy.includes(etaTitle) ? (policy.split(etaTitle)[1]?.split("\n## ")[0] ?? "") : "";
          if (line === null) {
            expect(etaPart).toBe("");
            continue;
          }
          const inLine = new Set(line.match(timeWords));
          const inPolicy = new Set(etaPart.match(timeWords));
          expect(inLine).toEqual(inPolicy);
        }
      }),
      { numRuns: 300 },
    );
  });
});

describe("canReachShop — a number or an email the shop shows", () => {
  const contact = (over: Partial<Parameters<typeof canReachShop>[0]>) => ({
    commerce: null,
    whatsapp: null,
    phone: null,
    ...over,
  });

  it("is a number a shopper can reach, or an email that is one", () => {
    expect(canReachShop(contact({}))).toBe(false);
    expect(canReachShop(contact({ whatsapp: "123", phone: "  ", commerce: { socials: { email: "not an email" } } }))).toBe(false);
    expect(canReachShop(contact({ whatsapp: "07802301677" }))).toBe(true);
    expect(canReachShop(contact({ phone: "01 555 1234" }))).toBe(true);
    expect(canReachShop(contact({ commerce: { socials: { email: " hi@shop.iq " } } }))).toBe(true);
  });

  it("takes a placeholder number for no number, as every WhatsApp and call button does", () => {
    // isPlausiblePhone: a seed like 07700000000 opens no chat and rings no
    // one, so the storefront shows no button for it.
    expect(canReachShop(contact({ whatsapp: "07700000000" }))).toBe(false);
    expect(canReachShop(contact({ phone: "9647700000000" }))).toBe(false);
    expect(canReachShop(contact({ whatsapp: "07700000000", phone: "07802301677" }))).toBe(true);
  });

  it("is what the policy pages link: they ask to be messaged exactly when it holds", () => {
    // contactLine (policy-pages) links the channels shopChannels finds; a
    // page with no link asks nothing (policy-pages.test.ts).
    for (const c of [
      contact({}),
      contact({ whatsapp: "07700000000" }),
      contact({ whatsapp: "07802301677" }),
      contact({ commerce: { socials: { email: "hi@shop.iq" } } }),
    ]) {
      const terms = buildPolicyPage("terms", { shopName: "", ...c }, "en").body_md;
      expect(terms.includes("## Contact us"), JSON.stringify(c)).toBe(canReachShop(c));
    }
  });
});

describe("returns — a window only when the merchant set one", () => {
  it("reads only a whole, positive window", () => {
    expect(returnWindowDays({ returns_policy: { window_days: 7 } })).toBe(7);
    expect(returnWindowDays({ returns_policy: { window_days: 0 } })).toBeNull();
    expect(returnWindowDays({ returns_policy: { window_days: 2.5 } })).toBeNull();
    expect(returnWindowDays(null)).toBeNull();
  });

  it("says the window, else how a problem is sorted out to a shopper who can reach the shop", () => {
    expect(returnsLine({ returns_policy: { window_days: 7 } }, "ar")).toBe("تكدر ترجّع طلبك خلال 7 أيام من يوم ما يوصلك.");
    expect(returnsLine({ returns_policy: { window_days: 1 } }, "en")).toBe("You can return your order within 1 day of receiving it.");
    expect(returnsLine({ returns_policy: { window_days: 7 }, reachable: false }, "ar")).toBe("تكدر ترجّع طلبك خلال 7 أيام من يوم ما يوصلك.");
    expect(returnsLine({ reachable: true }, "ar")).toBe("إذا وصلك طلب بيه مشكلة أو مو مثل ما طلبت، راسلنا ونتفاهم وياك على الحل.");
    expect(returnsLine({ reachable: true }, "en")).toBe(
      "If your order arrives with a problem or is not what you ordered, message us and we will work it out with you.",
    );
  });

  it("asks no shopper to message a shop they cannot reach: they change or cancel the order when it is confirmed", () => {
    // Unset is no: only a shop known to show a number or an email is asked
    // to be messaged (canReachShop, through the sections' promiseSettingsOf).
    for (const settings of [null, undefined, {}, { reachable: false }]) {
      expect(returnsLine(settings, "ar")).toBe("تكدر تغيّر طلبك أو تلغيه لما نتواصل وياك حتى نأكد الطلب، قبل ما يطلع ويا المندوب.");
      expect(returnsLine(settings, "en")).toBe(
        "You can change or cancel your order when we contact you to confirm it, before it leaves with the courier.",
      );
      expect(returnsLine(settings, "ku")).toBe(
        "کاتێک پەیوەندیت پێوە دەکەین بۆ پشتڕاستکردنەوە، دەتوانیت داواکارییەکەت بگۆڕیت یان هەڵیبوەشێنیتەوە، پێش ئەوەی لەگەڵ گەیەنەر بڕوات.",
      );
    }
    // The policy pages of such a shop say the same.
    const terms = buildPolicyPage("terms", { shopName: "", commerce: null, whatsapp: null, phone: null }, "ar").body_md;
    expect(terms).toContain(returnsLine(null, "ar"));
  });
});

describe("shownLabel — a pill, chip or message as the store shows it", () => {
  it("shows a door-check label only while the door check is on", () => {
    for (const label of DOOR_CHECK_LABELS) {
      for (const text of [label.ar, label.en, label.ku]) {
        if (!text) continue;
        expect(shownLabel(text, ON, "ar")).toEqual({ text, own: true });
        expect(shownLabel(text, OFF, "ar")).toBeNull();
        expect(shownLabel(text, null, "en")).toBeNull();
      }
    }
  });

  it("shows the delivery-time label as the store's delivery time, and nothing without one", () => {
    const settings = withShipping({ default_rate: { fee_iqd: 5000, eta_hours: 24 } });
    expect(isDeliveryTimeLabel(DELIVERY_TIME_LABEL.ar)).toBe(true);
    expect(shownLabel(DELIVERY_TIME_LABEL.ar ?? "", settings, "ar")).toEqual({ text: "يوصلك الطلب خلال يوم واحد", own: false });
    expect(shownLabel(DELIVERY_TIME_LABEL.en ?? "", settings, "en")).toEqual({ text: "Your order arrives within 1 day", own: false });
    expect(shownLabel(DELIVERY_TIME_LABEL.ku ?? "", settings, "ku")).toEqual({ text: "داواکارییەکەت لە ماوەی 1 ڕۆژدا دەگات", own: false });
    expect(shownLabel(DELIVERY_TIME_LABEL.ar ?? "", null, "ar")).toBeNull();
  });

  it("shows any other label as written, and none for an empty one", () => {
    expect(shownLabel("الدفع عند الاستلام", OFF, "ar")).toEqual({ text: "الدفع عند الاستلام", own: true });
    expect(shownLabel("توصيلنا يوصل بيومه", null, "ar")).toEqual({ text: "توصيلنا يوصل بيومه", own: true });
    expect(shownLabel("  ", ON, "ar")).toBeNull();
  });
});

describe("doorCheckSlot — one rule for every door-check line", () => {
  it("left empty: the platform's line while on, nothing while off or unset", () => {
    for (const locale of ["ar", "en", "ku"] as const) {
      expect(doorCheckSlot(" ", ON, locale)).toEqual({ text: DOOR_CHECK_LINE[locale], own: false });
      expect(doorCheckSlot("", OFF, locale)).toBeNull();
      expect(doorCheckSlot("", null, locale)).toBeNull();
    }
  });

  it("a line the templates seed shows only while on", () => {
    for (const line of DOOR_CHECK_SLOT_LINES) {
      for (const text of [line.ar, line.en, line.ku]) {
        if (!text) continue;
        expect(doorCheckSlot(text, ON, "ar")).toEqual({ text, own: true });
        expect(doorCheckSlot(text, OFF, "ar")).toBeNull();
        expect(doorCheckSlot(text, undefined, "en")).toBeNull();
      }
    }
    expect(doorCheckSlot(DOOR_CHECK_LINE.ar, OFF, "ar")).toBeNull();
  });

  it("the merchant's own line shows as written, on or off", () => {
    for (const settings of [ON, OFF, null]) {
      expect(doorCheckSlot("كل القطع أصلية ومضمونة", settings, "ar")).toEqual({ text: "كل القطع أصلية ومضمونة", own: true });
      expect(doorCheckSlot("تدفع بعد التنفيذ — بدون مقدّم", settings, "ar")).toEqual({ text: "تدفع بعد التنفيذ — بدون مقدّم", own: true });
    }
  });
});

describe("shownPromiseItem — a pillar or feature card as the store shows it", () => {
  it("shows a door-check card only while the door check is on", () => {
    const title = DOOR_CHECK_LABELS[2]?.ar ?? "";
    expect(shownPromiseItem(title, "تفتح الطلب وتجرّب القطعة.", OFF, "ar")).toBeNull();
    expect(shownPromiseItem(title, "تفتح الطلب وتجرّب القطعة.", ON, "ar")).toEqual({
      body: { text: "تفتح الطلب وتجرّب القطعة.", own: true },
    });
  });

  it("says the store's delivery time under the delivery-time title, or drops the card", () => {
    const settings: PromiseSettings = { delivery_promise: { baghdad_hours: 24, provinces_hours: 72 } };
    expect(shownPromiseItem(DELIVERY_TIME_LABEL.ar ?? "", "", settings, "ar")).toEqual({
      body: { text: "بغداد خلال يوم واحد، وباقي المحافظات خلال 3 أيام.", own: false },
    });
    expect(shownPromiseItem(DELIVERY_TIME_LABEL.en ?? "", "", null, "en")).toBeNull();
    // The merchant's own words under the title are theirs.
    expect(shownPromiseItem(DELIVERY_TIME_LABEL.ar ?? "", "نوصل بيومين", null, "ar")).toEqual({
      body: { text: "نوصل بيومين", own: true },
    });
  });

  it("shows any other card as written", () => {
    expect(shownPromiseItem("تواريخ واضحة", "", OFF, "ar")).toEqual({ body: { text: "", own: true } });
  });
});

describe("promiseTopic / promiseAnswer — questions the store answers from its settings", () => {
  it("recognises the seeded questions and headings, spaces aside, and nothing else", () => {
    expect(promiseTopic("شكد يطول التوصيل؟")).toBe("delivery_time");
    expect(promiseTopic(" How long does delivery take? ")).toBe("delivery_time");
    expect(promiseTopic("گەیاندن چەند دەخایەنێت؟")).toBe("delivery_time");
    expect(promiseTopic("التوصيل")).toBe("delivery");
    expect(promiseTopic("Exchange and returns")).toBe("returns");
    expect(promiseTopic("گۆڕینەوە و گەڕاندنەوە")).toBe("returns");
    expect(promiseTopic("هل المنتجات أصلية؟")).toBeNull();
    expect(promiseTopic("")).toBeNull();
    expect(promiseTopic(undefined)).toBeNull();
  });

  it("answers how long delivery takes only with a time the merchant set", () => {
    expect(promiseAnswer("delivery_time", null, "ar")).toBeNull();
    expect(promiseAnswer("delivery_time", { delivery_promise: { baghdad_hours: 24, provinces_hours: 72 } }, "ar")).toBe(
      "بغداد خلال يوم واحد، وباقي المحافظات خلال 3 أيام.",
    );
  });

  it("answers the delivery heading with the time when set and where the fee shows", () => {
    expect(promiseAnswer("delivery", null, "ar")).toBe(deliveryFeeNote("ar"));
    expect(promiseAnswer("delivery", withShipping({ default_rate: { fee_iqd: 5000, eta_hours: 48 } }), "en")).toBe(
      `Your order arrives within 2 days. ${deliveryFeeNote("en")}`,
    );
  });

  it("answers returns as returnsLine says them", () => {
    expect(promiseAnswer("returns", { returns_policy: { window_days: 3 } }, "ar")).toBe(
      returnsLine({ returns_policy: { window_days: 3 } }, "ar"),
    );
    expect(promiseAnswer("returns", { reachable: true }, "en")).toBe(returnsLine({ reachable: true }, "en"));
    expect(promiseAnswer("returns", null, "en")).toBe(returnsLine(null, "en"));
  });
});

describe("topicAnswer / shownAnswer — the answer under a question or heading", () => {
  it("keeps the merchant's own answer under any question", () => {
    expect(shownAnswer("شكد يطول التوصيل؟", "يومين لكل العراق", null, "ar")).toEqual({ text: "يومين لكل العراق", own: true });
  });

  it("answers an empty promise question from the settings, or drops it when nothing is true to say", () => {
    expect(shownAnswer("متى يوصل طلبي؟", "", null, "ar")).toBeNull();
    expect(shownAnswer("When will my order arrive?", "", { delivery_promise: { baghdad_hours: 30 } }, "en")).toEqual({
      text: "Baghdad within 2 days.",
      own: false,
    });
    expect(shownAnswer("أكدر أبدّل المقاس؟", "", { returns_policy: { window_days: 3 } }, "ar")).toEqual({
      text: returnsLine({ returns_policy: { window_days: 3 } }, "ar"),
      own: false,
    });
    expect(topicAnswer("delivery", "", null, "en")).toEqual({ text: deliveryFeeNote("en"), own: false });
  });

  it("leaves an empty answer under any other question as it is", () => {
    expect(shownAnswer("شلون أتابع طلبي؟", "", null, "ar")).toEqual({ text: "", own: true });
    expect(topicAnswer(null, "", ON, "en")).toEqual({ text: "", own: true });
  });
});
