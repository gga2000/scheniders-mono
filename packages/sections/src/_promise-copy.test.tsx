// A store keeps the copy it was seeded with. A service promise a template
// once seeded (helpers/promise-copy) reads as today's words wherever a
// stored base is read: the render (RenderSection), the editor's form and
// the template upgrade planner (the section's withCurrentCopy). Today's
// words promise only what the shop's settings decide at render; the
// merchant's own words show as stored.

import { describe, expect, it } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { I18nString, LocaleCode, PageId, SectionInstance, StoreCommerceConfig } from "@scheniders/shared";
import { getSection, RenderSection } from "./index";
import { StoreBaseProvider } from "./helpers/store-context";
import { SEEDED_DELIVERY_CARD_HOURS } from "@scheniders/shared/service-promises";
import { PROMISE_COPY, type PromiseCopySection } from "./helpers/promise-copy";
import type { CopyChange, ItemChange, ShippedCopy } from "./helpers/shipped-copy";
import { fixtureTenant, saleProduct } from "./_pdp-fixtures";
import type { SectionRenderContext } from "./_types";

const LOCALES: readonly LocaleCode[] = ["ar", "en", "ku"];
const SECTIONS = Object.keys(PROMISE_COPY) as PromiseCopySection[];

function shown(type: string, stored: Record<string, unknown>): Record<string, unknown> {
  const read = getSection(type)?.withCurrentCopy;
  if (!read) throw new Error(`${type} has no withCurrentCopy`);
  const out = read(stored);
  if (typeof out !== "object" || out === null) throw new Error(`${type} read its props as ${String(out)}`);
  return out as Record<string, unknown>;
}

/** What a text seeded as `was` reads as: each of its languages as `now`
 *  says it, a language `now` leaves out read as unset. */
function readAs(was: I18nString, now: I18nString | undefined): I18nString {
  const out: I18nString = {};
  for (const locale of LOCALES) {
    const word = now?.[locale];
    if (was[locale] !== undefined && typeof word === "string" && word.trim() !== "") out[locale] = word;
  }
  return out;
}

function itemReadAs(change: ItemChange): Record<string, I18nString> {
  const out: Record<string, I18nString> = { ...change.was };
  for (const [field, now] of Object.entries(change.now)) out[field] = readAs(change.was[field] ?? {}, now);
  return out;
}

/** Every retirement of a section's table as a (stored props, expected read) pair. */
function cases(copy: ShippedCopy): { what: string; stored: Record<string, unknown>; read: (p: Record<string, unknown>) => unknown; expected: unknown }[] {
  const out: ReturnType<typeof cases> = [];
  const text = (c: CopyChange) => c.was.ar ?? c.was.en ?? "";
  for (const [field, changes] of Object.entries(copy.fields ?? {})) {
    for (const c of changes) out.push({ what: `${field}: ${text(c)}`, stored: { [field]: c.was }, read: (p) => p[field], expected: readAs(c.was, c.now) });
  }
  for (const [list, fields] of Object.entries(copy.items ?? {})) {
    for (const [field, changes] of Object.entries(fields)) {
      for (const c of changes) {
        out.push({
          what: `${list}[].${field}: ${text(c)}`,
          stored: { [list]: [{ [field]: c.was }] },
          read: (p) => (p[list] as Record<string, unknown>[])[0]?.[field],
          expected: readAs(c.was, c.now),
        });
      }
    }
  }
  for (const [list, changes] of Object.entries(copy.itemSets ?? {})) {
    for (const c of changes) {
      out.push({
        what: `${list}[]: ${Object.values(c.was).map((t) => t.ar).join(" / ")}`,
        stored: { [list]: [c.was] },
        read: (p) => (p[list] as unknown[])[0],
        expected: itemReadAs(c),
      });
    }
  }
  for (const [list, items] of Object.entries(copy.retired ?? {})) {
    for (const was of items) {
      out.push({
        what: `${list}[] no longer shipped: ${Object.values(was).map((t) => t.ar).join(" / ")}`,
        stored: { [list]: [was] },
        read: (p) => p[list],
        expected: [],
      });
    }
  }
  for (const [field, changes] of Object.entries(copy.lists ?? {})) {
    for (const c of changes) out.push({ what: `${field}[]: ${text(c)}`, stored: { [field]: [c.was] }, read: (p) => p[field], expected: [readAs(c.was, c.now)] });
  }
  for (const [obj, nested] of Object.entries(copy.nested ?? {})) {
    for (const inner of cases(nested)) {
      out.push({ what: `${obj}.${inner.what}`, stored: { [obj]: inner.stored }, read: (p) => inner.read(p[obj] as Record<string, unknown>), expected: inner.expected });
    }
  }
  return out;
}

/** Every text a section's table retires and every text it reads as, per
 *  field and language (a list item's field as `list[].field`). */
function texts(copy: ShippedCopy, prefix = ""): { field: string; locale: LocaleCode; was: string; now: string | undefined }[] {
  const out: ReturnType<typeof texts> = [];
  const add = (field: string, c: CopyChange) => {
    for (const locale of LOCALES) {
      const was = c.was[locale];
      if (was !== undefined) out.push({ field: prefix + field, locale, was, now: c.now?.[locale] });
    }
  };
  for (const [field, changes] of Object.entries(copy.fields ?? {})) for (const c of changes) add(field, c);
  for (const [list, fields] of Object.entries(copy.items ?? {})) {
    for (const [field, changes] of Object.entries(fields)) for (const c of changes) add(`${list}[].${field}`, c);
  }
  for (const [list, changes] of Object.entries(copy.itemSets ?? {})) {
    for (const c of changes) {
      for (const [field, was] of Object.entries(c.was)) add(`${list}[].${field}`, { was, now: field in c.now ? c.now[field] : was });
    }
  }
  for (const [list, items] of Object.entries(copy.retired ?? {})) {
    for (const was of items) for (const [field, text] of Object.entries(was)) add(`${list}[].${field}`, { was: text, now: undefined });
  }
  for (const [field, changes] of Object.entries(copy.lists ?? {})) for (const c of changes) add(`${field}[]`, c);
  for (const [obj, nested] of Object.entries(copy.nested ?? {})) out.push(...texts(nested, `${prefix}${obj}.`));
  return out;
}

describe("the promise tables", () => {
  it("say each retired text one way: the same seeded text never reads as two", () => {
    for (const type of SECTIONS) {
      const seen = new Map<string, string | undefined>();
      for (const { field, locale, was, now } of texts(PROMISE_COPY[type])) {
        const key = `${field}|${locale}|${was.trim()}`;
        if (seen.has(key)) expect(seen.get(key), `${type} ${key}`).toBe(now);
        seen.set(key, now);
      }
    }
  });

  it("never read today's words as retired, so reading twice changes nothing", () => {
    for (const type of SECTIONS) {
      const all = texts(PROMISE_COPY[type]);
      const retired = new Set(all.filter((t) => t.now?.trim() !== t.was.trim()).map((t) => `${t.field}|${t.locale}|${t.was.trim()}`));
      for (const { field, locale, now } of all) {
        if (now !== undefined) expect(retired.has(`${field}|${locale}|${now.trim()}`), `${type} ${field} ${now}`).toBe(false);
      }
    }
  });
});

describe("every section seeded with a promise reads it as today's words", () => {
  for (const type of SECTIONS) {
    it(type, () => {
      const all = cases(PROMISE_COPY[type]);
      expect(all.length).toBeGreaterThan(0);
      for (const { what, stored, read, expected } of all) {
        const once = shown(type, stored);
        expect(read(once), `${type} ${what}`).toEqual(expected);
        expect(shown(type, once), `${type} ${what} read twice`).toEqual(once);
      }
    });
  }

  it("leaves the merchant's own words as they saved them, the very object", () => {
    const own = { ar: "نوصل لبغداد بساعتين", en: "Two hours to Baghdad" };
    const stored = {
      pills: [{ icon: "local_shipping", label_i18n: own }],
      items: [{ q_i18n: own, a_i18n: own, title_i18n: own, body_i18n: own, label_i18n: own }],
      messages_i18n: [own],
      title_i18n: own,
      subtitle_i18n: own,
      body_i18n: own,
      sub_i18n: own,
      delivery_sla_i18n: own,
      tabs: [{ key: "shipping", label_i18n: own, body_i18n: own }],
      trust_chips: [{ icon: "local_shipping", label_i18n: own }],
    };
    for (const type of SECTIONS) expect(shown(type, stored), type).toBe(stored);
  });

  it("moves each language on its own: Arabic the merchant rewrote stays theirs", () => {
    const sub = { ar: "مختوم وأصلي، وبسعر واضح", en: "Power the device on and check it with the courier present, then pay. The warranty is written on every product." };
    const read = shown("hero_split", { subtitle_i18n: sub });
    expect(read.subtitle_i18n).toEqual({
      ar: "مختوم وأصلي، وبسعر واضح",
      en: "Sealed devices with their full specifications, delivered to your door and paid on arrival.",
    });
  });

  it("reads stored data of any shape without throwing, changing nothing it does not know", () => {
    for (const type of SECTIONS) {
      for (const stored of [{}, { pills: "x", items: [null, 3, "x"], messages_i18n: [7], contact: null, tabs: {}, trust_chips: [null, 3, "x"] }]) {
        expect(shown(type, stored), type).toBe(stored);
      }
    }
  });
});

describe("delivery_promise — the times every card was seeded with", () => {
  const seeded = { ...SEEDED_DELIVERY_CARD_HOURS };

  it("reads the seeded pair as unset", () => {
    const read = shown("delivery_promise", { ...seeded, governorates_covered: [] });
    expect(read).toEqual({ governorates_covered: [] });
  });

  it("reads both times as the merchant's own once the merchant changed either", () => {
    const cases: [Record<string, number>, Record<string, number>][] = [
      [{ baghdad_hours: 12, provinces_hours: 48 }, { own_baghdad_hours: 12, own_provinces_hours: 48 }],
      [{ baghdad_hours: 6, provinces_hours: 72 }, { own_baghdad_hours: 6, own_provinces_hours: 72 }],
      [{ baghdad_hours: 6 }, { own_baghdad_hours: 6 }],
    ];
    for (const [stored, own] of cases) {
      expect(shown("delivery_promise", { ...stored, governorates_covered: [] })).toEqual({ ...own, governorates_covered: [] });
    }
  });

  it("keeps times the merchant typed in the card's own fields, 6 and 48 too", () => {
    const typed = { own_baghdad_hours: 6, own_provinces_hours: 48, governorates_covered: [] };
    expect(shown("delivery_promise", typed)).toBe(typed);
    const both = { ...seeded, own_baghdad_hours: 24, governorates_covered: [] };
    expect(shown("delivery_promise", both)).toEqual({ own_baghdad_hours: 24, governorates_covered: [] });
  });
});

// ── At render, through RenderSection ─────────────────────────────────

type Commerce = Pick<StoreCommerceConfig, "shipping" | "returns_policy" | "delivery_promise">;
/** A shop that set a delivery time: two days to every governorate. */
const TIMED: Commerce = { shipping: { default_rate: { fee_iqd: 5000, eta_hours: 48 } } };
const DOOR_ON: Commerce = { returns_policy: { inspect_before_paying: true } };

function renderStored(type: string, base: Record<string, unknown>, commerce: Commerce | undefined, page: PageId = "home"): string {
  const def = getSection(type);
  if (!def) throw new Error(type);
  const instance: SectionInstance = { id: `s-${type}`, type, enabled: true, base: { ...(def.defaultProps as object), ...base } };
  const runtime = {
    page_id: page,
    breakpoint: "mobile" as const,
    locale: "ar" as const,
    audience_segments: [],
    ab_test_arms: {},
    now: new Date("2026-09-10T00:00:00Z"),
  };
  const renderCtx: Omit<SectionRenderContext, "runtime"> = {
    tenant: { ...fixtureTenant, store_config_v2: commerce ? { commerce, enabled_locales: ["ar", "en"] } : null },
    products: [],
    categories: [],
    product: page === "product" ? saleProduct : undefined,
  };
  return renderToStaticMarkup(
    <StoreBaseProvider base="/s/fixture-store">
      <RenderSection instance={instance} runtime={runtime} renderCtx={renderCtx} />
    </StoreBaseProvider>,
  );
}

describe("a store seeded before the rewrite, at render", () => {
  it("trust pills: no same-day, reply speed or warranty; the delivery time only as the shop set it", () => {
    const pills = [
      { bg: "mint", icon: "payments", label_i18n: { ar: "الدفع عند الاستلام", en: "Cash on delivery" } },
      { bg: "sky", icon: "local_shipping", label_i18n: { ar: "يوصل بنفس اليوم", en: "Same-day delivery" } },
      { bg: "lilac", icon: "chat", label_i18n: { ar: "رد سريع على واتساب", en: "Fast WhatsApp replies" } },
      { bg: "butter", icon: "verified", label_i18n: { ar: "ضمان مكتوب", en: "Written warranty" } },
    ];
    const none = renderStored("trust_strip", { pills }, undefined);
    for (const said of ["بنفس اليوم", "رد سريع", "ضمان", "مدة التوصيل"]) expect(none).not.toContain(said);
    expect(none).toContain("راسلنا على واتساب");
    expect(none).toContain("الدفع عند الاستلام");
    expect(renderStored("trust_strip", { pills }, TIMED)).toContain("يوصلك الطلب خلال يومين");
  });

  it("a delivery question: not asked while no time is set, answered with the shop's time once it is", () => {
    const items = [
      {
        q_i18n: { ar: "شكد يطول التوصيل؟", en: "How long does shipping take?" },
        a_i18n: {
          ar: "الطلبات داخل بغداد توصل خلال 24 ساعة، وباقي المحافظات خلال 2-3 أيام.",
          en: "Orders inside Baghdad arrive within 24 hours; other governorates take 2–3 days.",
        },
      },
      { q_i18n: { ar: "سؤالي الخاص؟" }, a_i18n: { ar: "جوابي الخاص." } },
    ];
    const contact = {
      ...(getSection("faq_contact_split")?.defaultProps as { contact: object }).contact,
      sub_i18n: { ar: "راسلنا على واتساب ونرد عليك بسرعة", en: "Message us on WhatsApp and we'll answer fast" },
    };
    const none = renderStored("faq_contact_split", { items, contact }, undefined);
    expect(none).not.toContain("شكد يطول التوصيل");
    expect(none).not.toContain("24 ساعة");
    expect(none).not.toContain("نرد عليك بسرعة");
    expect(none).toContain("اكتبلنا سؤالك على واتساب");
    expect(none).toContain("جوابي الخاص.");
    const timed = renderStored("faq_contact_split", { items, contact }, TIMED);
    expect(timed).toContain("شكد يطول التوصيل؟");
    expect(timed).toContain("يوصلك الطلب خلال يومين.");
    expect(timed).not.toContain("24 ساعة");
  });

  it("the order form's delivery time: none while the shop set none, the shop's own once it did", () => {
    const sla = { ar: "بغداد خلال يوم، وبقية المحافظات خلال 1–3 أيام", en: "Baghdad within a day, other governorates in 1–3 days" };
    const none = renderStored("pdp_direct_order", { delivery_sla_i18n: sla }, undefined, "product");
    expect(none).not.toContain("1–3 أيام");
    expect(none).not.toContain("بغداد خلال يوم");
    // The order total already says the time the shop set, so the card
    // does not say it twice.
    const timed = renderStored("pdp_direct_order", { delivery_sla_i18n: sla }, TIMED, "product");
    expect(timed).toContain("يومين");
    expect(timed).not.toContain("1–3 أيام");
  });

  it("the order form's chips: cash on delivery; no original products, quality guarantee or customer service", () => {
    const trust_chips = [
      { icon: "payments", label_i18n: { en: "Cash on delivery", ar: "الدفع عند الاستلام" } },
      { icon: "verified", label_i18n: { en: "Original products", ar: "منتجات أصلية" } },
      { icon: "workspace_premium", label_i18n: { en: "Quality guarantee", ar: "ضمان الجودة" } },
      { icon: "support_agent", label_i18n: { en: "Customer service", ar: "خدمة عملاء" } },
    ];
    const own = { icon: "inventory_2", label_i18n: { ar: "نغلّف كل طلب بكيس مختوم" } };
    for (const layout of ["classic", "express"] as const) {
      for (const chips of [trust_chips, [...trust_chips, own]]) {
        const html = renderStored("pdp_direct_order", { layout, trust_chips: chips }, undefined, "product");
        expect(html, layout).toContain('data-i18n-field="trust_chips[0].label_i18n"');
        for (const said of ["منتجات أصلية", "ضمان الجودة", "خدمة عملاء", "workspace_premium", "support_agent"]) {
          expect(html, `${layout} ${said}`).not.toContain(said);
        }
      }
      // A chip of the merchant's after them keeps the index inline editing writes back to.
      const mine = renderStored("pdp_direct_order", { layout, trust_chips: [...trust_chips, own] }, undefined, "product");
      expect(mine).toContain('data-i18n-field="trust_chips[4].label_i18n"');
      expect(mine).toContain("نغلّف كل طلب بكيس مختوم");
    }
  });

  it("the delivery promise card: no seeded 6 hours / 2 days, and the door check only while it is on", () => {
    const base = {
      ...SEEDED_DELIVERY_CARD_HOURS,
      inspection_text_i18n: {
        en: "Free inspection on delivery — pay only if you're happy.",
        ar: "فحص مجاني عند الاستلام — لا تدفع إلا إذا أعجبتك القطعة.",
      },
    };
    const none = renderStored("delivery_promise", base, undefined);
    expect(none).not.toContain("6 ساعات");
    expect(none).not.toContain("يومين");
    expect(none).not.toContain("فحص مجاني");
    expect(none).not.toContain("افتح الطلب وتأكد قبل ما تدفع");
    const on = renderStored("delivery_promise", base, { ...TIMED, ...DOOR_ON });
    expect(on).toContain("يومين");
    expect(on).not.toContain("6 ساعات");
    expect(on).toContain("افتح الطلب وتأكد قبل ما تدفع");
    expect(on).not.toContain("فحص مجاني");
  });

  it("a hero, a product panel and the marquee read today's words; the merchant's own stay", () => {
    const hero = renderStored("hero_image", {
      title_i18n: { ar: "أجهزة أصلية، بضمان", en: "Original devices, with warranty" },
      subtitle_i18n: { ar: "عرض خاص لهذا الأسبوع" },
    }, undefined);
    expect(hero).toContain("أجهزة أصلية ومختومة");
    expect(hero).not.toContain("بضمان");
    expect(hero).toContain("عرض خاص لهذا الأسبوع");

    const panels = renderStored("accordion_richtext", {
      items: [
        {
          title_i18n: { ar: "الشحن", en: "Shipping" },
          body_i18n: {
            ar: "توصيل بنفس اليوم في بغداد للطلبات قبل الرابعة عصراً.\n\nبقية المحافظات خلال 1-3 أيام عمل.",
            en: "Same-day delivery in Baghdad on orders placed before 4pm.\n\nOther governorates ship in 1–3 working days.",
          },
        },
      ],
    }, undefined, "product");
    expect(panels).not.toContain("بنفس اليوم");
    expect(panels).toContain("تطلعلك أجرة التوصيل بالسلة قبل ما تأكد طلبك.");

    const marquee = renderStored("marquee_strip", {
      messages_i18n: [{ ar: "إرجاع مجاني", en: "Free returns" }, { ar: "يوصل بنفس اليوم", en: "Same-day delivery" }],
    }, undefined);
    expect(marquee).not.toContain("إرجاع مجاني");
    expect(marquee).not.toContain("بنفس اليوم");
    expect(marquee).toContain("توصيل لكل المحافظات");
  });
});

// ── Stores seeded before 16 Nov 2026, in Arabic-Indic digits ──────────

/** Lines exactly as the templates seeded them until 16 Nov 2026, when
 *  #1206 moved their numbers to Latin digits (`git show ffd60016^`): the
 *  Arabic in Arabic-Indic digits, the English as it is now. Stores created
 *  before then (two on prod) still hold them. */
const BEFORE_1206 = {
  cancel: {
    ar: "تكدر تلغي خلال أول ١٢ ساعة من الطلب عبر واتساب. بعدها الطلب غالباً انشحن.",
    en: "You can cancel within the first 12 hours over WhatsApp. After that the order has usually shipped.",
  },
  arrival: {
    ar: "بغداد عادة خلال يوم، وبقية المحافظات خلال ١–٣ أيام من تثبيت الطلب.",
    en: "Baghdad usually within a day; other governorates within 1–3 days of confirmation.",
  },
  sizeExchange: {
    ar: "نعم خلال ٣ أيام إذا القطعة بحالتها، والمندوب يجيب البديل.",
    en: "Yes, within 3 days if the piece is unworn — the courier brings the replacement.",
  },
  sla: { ar: "بغداد خلال يوم، وبقية المحافظات خلال ١–٣ أيام", en: "Baghdad within a day, other governorates in 1–3 days" },
  foodSla: { ar: "بغداد بنفس اليوم، والمحافظات خلال ١–٢ يوم", en: "Same-day in Baghdad, 1–2 days elsewhere" },
  deliveryPanel: {
    ar: "بغداد خلال يوم، وبقية المحافظات خلال ١–٣ أيام من تثبيت الطلب. أجرة التوصيل تنعرض قبل ما تأكد.",
    en: "Baghdad within a day, other governorates in 1–3 days of confirmation. The delivery fee shows before you confirm.",
  },
  foodDeliveryPanel: {
    ar: "داخل بغداد بنفس اليوم، والمحافظات خلال ١–٢ يوم. المبرّدات بصناديق مبرّدة.",
    en: "Same-day inside Baghdad, 1–2 days elsewhere. Chilled items in cool boxes.",
  },
  beautyReturns: {
    ar: "لأسباب صحية، المنتجات المفتوحة ما ترجع. إذا وصل مختوم وغير مطابق أو فيه عيب، راسلنا خلال ٣ أيام.",
    en: "For hygiene reasons, opened products cannot be returned. If it arrives sealed but wrong or faulty, message us within 3 days.",
  },
  foodPillar: {
    ar: "داخل بغداد يوصل بنفس اليوم، والمحافظات خلال ١–٢ يوم.",
    en: "Same-day inside Baghdad, 1–2 days for other governorates.",
  },
  reschedule: {
    ar: "تختار الوقت ونأكده على واتساب. تكدر تغيّره لحد ٦ ساعات قبل الموعد.",
    en: "Choose the time and we confirm it on WhatsApp. You can change it up to 6 hours before.",
  },
  freeReturns: { ar: "إرجاع مجاني خلال ١٤ يوم", en: "Free returns within 14 days" },
} as const;

const ASK = {
  cancel: { ar: "كيف ألغي طلبي؟", en: "How do I cancel an order?" },
  arrival: { ar: "متى يوصل طلبي؟", en: "When will my order arrive?" },
  size: { ar: "أكدر أبدّل المقاس؟", en: "Can I exchange the size?" },
  howLong: { ar: "شكد يطول التوصيل؟", en: "How long does delivery take?" },
} as const;

const CANCEL_NOW = {
  ar: "تريد تلغي طلبك؟ راسلنا على واتساب بأسرع وقت.",
  en: "Want to cancel your order? Message us on WhatsApp as soon as you can.",
};

describe("a store seeded before 16 Nov 2026 holds the same seeds in Arabic-Indic digits", () => {
  const faqItems = [
    { q_i18n: ASK.cancel, a_i18n: BEFORE_1206.cancel },
    { q_i18n: ASK.arrival, a_i18n: BEFORE_1206.arrival },
    { q_i18n: ASK.size, a_i18n: BEFORE_1206.sizeExchange },
    { q_i18n: ASK.howLong, a_i18n: BEFORE_1206.sla },
  ];

  it("an FAQ reads them as the seeded answers: the cancel line as today's, the time and window answers left to the settings", () => {
    const expected = [
      { q_i18n: ASK.cancel, a_i18n: CANCEL_NOW },
      { q_i18n: ASK.arrival, a_i18n: {} },
      { q_i18n: ASK.size, a_i18n: {} },
      { q_i18n: ASK.howLong, a_i18n: {} },
    ];
    expect(shown("faq_accordion", { items: faqItems }).items).toEqual(expected);
    expect(shown("faq_contact_split", { items: faqItems.slice(0, 2) }).items).toEqual(expected.slice(0, 2));
  });

  it("the order form's delivery line reads as unset", () => {
    expect(shown("pdp_direct_order", { delivery_sla_i18n: BEFORE_1206.sla }).delivery_sla_i18n).toEqual({});
    expect(shown("pdp_direct_order", { delivery_sla_i18n: BEFORE_1206.foodSla }).delivery_sla_i18n).toEqual({});
  });

  it("product panels, a pillar and the marquee read today's words", () => {
    const panels = shown("accordion_richtext", {
      items: [
        { title_i18n: { ar: "التوصيل", en: "Delivery" }, body_i18n: BEFORE_1206.deliveryPanel },
        { title_i18n: { ar: "التوصيل", en: "Delivery" }, body_i18n: BEFORE_1206.foodDeliveryPanel },
        { title_i18n: { ar: "الاستبدال والإرجاع", en: "Exchange and returns" }, body_i18n: BEFORE_1206.beautyReturns },
        { title_i18n: { ar: "الموعد", en: "Appointment" }, body_i18n: BEFORE_1206.reschedule },
      ],
    });
    expect(panels.items).toEqual([
      { title_i18n: { ar: "التوصيل", en: "Delivery" }, body_i18n: {} },
      { title_i18n: { ar: "التوصيل", en: "Delivery" }, body_i18n: {} },
      { title_i18n: { ar: "الاستبدال والإرجاع", en: "Exchange and returns" }, body_i18n: {} },
      {
        title_i18n: { ar: "الموعد", en: "Appointment" },
        body_i18n: {
          ar: "تختار الوقت ونأكده على واتساب، وإذا تحتاج تغيّره راسلنا قبل الموعد.",
          en: "Choose the time and we confirm it on WhatsApp; to change it, message us before the appointment.",
        },
      },
    ]);
    const pillars = shown("pillars_grid", {
      items: [{ icon: "local_shipping", title_i18n: { ar: "يوصل اليوم", en: "Delivered today" }, body_i18n: BEFORE_1206.foodPillar }],
    });
    expect(pillars.items).toEqual([{ icon: "local_shipping", title_i18n: { ar: "مدة التوصيل", en: "Delivery time" }, body_i18n: {} }]);
    expect(shown("marquee_strip", { messages_i18n: [BEFORE_1206.freeReturns] }).messages_i18n).toEqual([
      { ar: "راسلنا على واتساب", en: "Message us on WhatsApp" },
    ]);
  });

  it("at render, Arabic shoppers read no seeded time or window: the FAQ and the order form say only what the shop set", () => {
    const faq = renderStored("faq_accordion", { items: faqItems }, undefined, "faq");
    for (const said of ["١٢ ساعة", "١–٣", "متى يوصل طلبي؟", "شكد يطول التوصيل؟"]) expect(faq).not.toContain(said);
    expect(faq).toContain(CANCEL_NOW.ar);
    expect(faq).toContain("أكدر أبدّل المقاس؟");
    // The first question opens: the size exchange, answered from the
    // returns settings (no window set) instead of the seeded 3 days.
    const size = renderStored("faq_accordion", { items: faqItems.slice(2, 3) }, undefined, "faq");
    expect(size).not.toContain("٣ أيام");
    expect(size).toContain("إذا وصلك طلب بيه مشكلة أو مو مثل ما طلبت، راسلنا ونتفاهم وياك على الحل.");
    const timed = renderStored("faq_accordion", { items: faqItems.slice(1, 2) }, TIMED, "faq");
    expect(timed).toContain("متى يوصل طلبي؟");
    expect(timed).toContain("يوصلك الطلب خلال يومين.");
    expect(timed).not.toContain("١–٣");

    const order = renderStored("pdp_direct_order", { delivery_sla_i18n: BEFORE_1206.sla }, undefined, "product");
    expect(order).not.toContain("١–٣");
    expect(order).not.toContain("بغداد خلال يوم");
  });
});
