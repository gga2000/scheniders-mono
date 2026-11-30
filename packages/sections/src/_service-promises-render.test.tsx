// Every section that can say a service promise decides it at render time
// with the one shared rule (@scheniders/shared/service-promises), from the
// store's own settings: a door-check line only while the door check is
// on, a delivery time only as the shop set it, an answer about returns or
// delivery from the settings when the merchant wrote none. A line not shown
// leaves no gap, and the lines left keep the stored index inline editing
// writes back to.

import { describe, expect, it } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { StoreCommerceConfig } from "@scheniders/shared";
import { StoreBaseProvider } from "./helpers/store-context";
import { CodCard } from "./helpers/primitives";
import accordion_richtext from "./accordion_richtext";
import announcement_bar from "./announcement_bar";
import cart_summary from "./cart_summary";
import faq_accordion from "./faq_accordion";
import faq_contact_split from "./faq_contact_split";
import feature_grid from "./feature_grid";
import marquee_strip from "./marquee_strip";
import pdp_direct_order from "./pdp_direct_order";
import pdp_info_tabs from "./pdp_info_tabs";
import pillars_grid from "./pillars_grid";
import policy_content from "./policy_content";
import trust_badge_row from "./trust_badge_row";
import trust_strip from "./trust_strip";
import { fixtureTenant, productCtx, saleProduct } from "./_pdp-fixtures";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import type { Tenant } from "./types";

type Commerce = Pick<StoreCommerceConfig, "shipping" | "returns_policy" | "delivery_promise">;

const ON: Commerce = { returns_policy: { inspect_before_paying: true } };
const OFF: Commerce = { returns_policy: { inspect_before_paying: false } };
/** A shop that set a delivery time: two days to every governorate. */
const TIMED: Commerce = { shipping: { default_rate: { fee_iqd: 5000, eta_hours: 48 } } };

const DOOR_LABEL = { ar: "افتح وتأكد قبل ما تدفع", en: "Check before you pay" };
const TIME_LABEL = { ar: "مدة التوصيل", en: "Delivery time" };
const COD = { ar: "الدفع عند الاستلام", en: "Cash on delivery" };
const EVERYWHERE = { ar: "توصيل لكل المحافظات", en: "Delivery to every governorate" };

function tenantWith(commerce: Commerce | undefined): Tenant {
  return { ...fixtureTenant, store_config_v2: commerce ? { commerce, enabled_locales: ["ar", "en"] } : null };
}

function ctxWith(commerce: Commerce | undefined, page: "home" | "product" = "home"): SectionRenderContext {
  return {
    tenant: tenantWith(commerce),
    runtime: {
      page_id: page,
      breakpoint: "mobile",
      locale: "ar",
      audience_segments: [],
      ab_test_arms: {},
      now: new Date("2026-09-10T00:00:00Z"),
    },
    products: [],
    categories: [],
    product: page === "product" ? saleProduct : undefined,
  };
}

function render<P>(def: SectionDefinition<P>, props: Partial<P>, commerce: Commerce | undefined, page?: "home" | "product"): string {
  const Render = def.render;
  return renderToStaticMarkup(
    <StoreBaseProvider base="/s/fixture-store">
      <Render props={{ ...def.defaultProps, ...props }} ctx={ctxWith(commerce, page)} />
    </StoreBaseProvider>,
  );
}

describe("trust_strip — pills", () => {
  const pills = [
    { bg: "mint" as const, icon: "payments", label_i18n: COD },
    { bg: "sky" as const, icon: "visibility", label_i18n: DOOR_LABEL },
    { bg: "lilac" as const, icon: "local_shipping", label_i18n: TIME_LABEL },
    { bg: "butter" as const, icon: "map", label_i18n: EVERYWHERE },
  ];

  it("door check off and no time set: the two promise pills are gone, the rest keep their fields", () => {
    const html = render(trust_strip, { pills }, OFF);
    expect(html).not.toContain(DOOR_LABEL.ar);
    expect(html).not.toContain(TIME_LABEL.ar);
    expect(html).toContain('data-i18n-field="pills[0].label_i18n"');
    expect(html).toContain('data-i18n-field="pills[3].label_i18n"');
    expect(html).not.toContain('data-i18n-field="pills[1].label_i18n"');
  });

  it("door check on: the door-check pill is said, editable in place", () => {
    const html = render(trust_strip, { pills }, ON);
    expect(html).toContain(DOOR_LABEL.ar);
    expect(html).toContain('data-i18n-field="pills[1].label_i18n"');
  });

  it("a time set: the delivery-time pill says it, not editable in place", () => {
    const html = render(trust_strip, { pills }, TIMED);
    expect(html).toContain("يوصلك الطلب خلال يومين");
    expect(html).not.toContain(TIME_LABEL.ar);
    expect(html).not.toContain('data-i18n-field="pills[2].label_i18n"');
  });

  it("nothing left to say: no strip at all", () => {
    expect(render(trust_strip, { pills: pills.slice(1, 2) }, OFF)).toBe("");
  });
});

describe("trust_badge_row — badges", () => {
  const items = [
    { icon_url: "", label_i18n: DOOR_LABEL },
    { icon_url: "", label_i18n: COD },
  ];

  it("shows the door-check badge only while the door check is on", () => {
    expect(render(trust_badge_row, { items }, OFF)).not.toContain(DOOR_LABEL.ar);
    expect(render(trust_badge_row, { items }, undefined)).not.toContain(DOOR_LABEL.ar);
    const on = render(trust_badge_row, { items }, ON);
    expect(on).toContain(DOOR_LABEL.ar);
    expect(on).toContain('data-i18n-field="items[0].label_i18n"');
  });

  it("keeps the other badges' fields where they are stored", () => {
    const html = render(trust_badge_row, { items }, OFF);
    expect(html).toContain('data-i18n-field="items[1].label_i18n"');
    expect(html).not.toContain('data-i18n-field="items[0].label_i18n"');
  });
});

describe("marquee_strip and announcement_bar — messages", () => {
  const messages_i18n = [COD, DOOR_LABEL, TIME_LABEL];

  const sections: [string, (commerce: Commerce | undefined) => string][] = [
    ["marquee_strip", (commerce) => render(marquee_strip, { messages_i18n }, commerce)],
    ["announcement_bar", (commerce) => render(announcement_bar, { messages_i18n }, commerce)],
  ];

  for (const [type, html] of sections) {
    it(`${type}: the door check only while on, the delivery time only as the shop set it`, () => {
      const off = html(OFF);
      expect(off).toContain(COD.ar);
      expect(off).not.toContain(DOOR_LABEL.ar);
      expect(off).not.toContain(TIME_LABEL.ar);
      expect(html(ON)).toContain(DOOR_LABEL.ar);
      const timed = html(TIMED);
      expect(timed).toContain("يوصلك الطلب خلال يومين");
      expect(timed).not.toContain(TIME_LABEL.ar);
    });
  }
});

describe("pillars_grid and feature_grid — promise cards", () => {
  const door = { title_i18n: { ar: "تجرّب قبل ما تدفع", en: "Try before you pay" }, body_i18n: { ar: "تفتح الطلب وتجرّب القطعة." } };
  const time = { title_i18n: TIME_LABEL, body_i18n: {} };
  const plain = { title_i18n: { ar: "قياسات واضحة" }, body_i18n: { ar: "نكتب الطول والعرض." } };

  it("pillars: a door-check pillar only while on, the delivery-time pillar only with a time", () => {
    const items = [door, time, plain].map((p) => ({ icon_url: "", ...p }));
    const off = render(pillars_grid, { items }, OFF);
    expect(off).not.toContain("تجرّب قبل ما تدفع");
    expect(off).not.toContain(TIME_LABEL.ar);
    expect(off).toContain("md:mx-auto md:max-w-md md:grid-cols-1"); // one pillar, no empty columns
    expect(off).toContain('data-i18n-field="items[2].body_i18n"');

    const on = render(pillars_grid, { items }, { ...ON, ...TIMED });
    expect(on).toContain("تجرّب قبل ما تدفع");
    expect(on).toContain("يوصلك الطلب خلال يومين.");
    expect(on).toContain("md:grid-cols-3");
    // The settings' words are not the merchant's text.
    expect(on).not.toContain('data-i18n-field="items[1].body_i18n"');
  });

  it("feature grid: the same cards, and never more columns than cards", () => {
    const items = [door, time, plain].map((p) => ({ icon: "verified", ...p }));
    const off = render(feature_grid, { items, columns: 3 }, OFF);
    expect(off).not.toContain("تجرّب قبل ما تدفع");
    expect(off).toContain("قياسات واضحة");
    expect(off).not.toContain("sm:grid-cols-2");
    const on = render(feature_grid, { items, columns: 3 }, { ...ON, ...TIMED });
    expect(on).toContain("تجرّب قبل ما تدفع");
    expect(on).toContain("يوصلك الطلب خلال يومين.");
    expect(on).toContain("lg:grid-cols-3");
  });
});

describe("faq_accordion and faq_contact_split — answers from the settings", () => {
  const items = [
    { q_i18n: { ar: "شكد يطول التوصيل؟" }, a_i18n: {} },
    { q_i18n: { ar: "الإرجاع" }, a_i18n: {} },
    { q_i18n: { ar: "تبيعون أصلي؟" }, a_i18n: { ar: "كل منتج أصلي." } },
  ];

  const accordion = (commerce: Commerce | undefined) => render(faq_accordion, { items }, commerce);
  const split = (commerce: Commerce | undefined) => render(faq_contact_split, { items }, commerce);
  const WINDOW: Commerce = { ...TIMED, returns_policy: { window_days: 7 } };

  it("no time set: the delivery question is not shown; the returns question says how a problem is sorted", () => {
    for (const html of [accordion(undefined), split(undefined)]) {
      expect(html).not.toContain("شكد يطول التوصيل؟");
      expect(html).toContain("تبيعون أصلي؟");
    }
    // The accordion keeps closed answers out of the markup; the split keeps them.
    expect(split(undefined)).toContain("راسلنا ونتفاهم وياك على الحل");
  });

  it("faq_accordion: the first question shown opens, answered from the settings", () => {
    const html = accordion(WINDOW);
    expect(html).toContain("شكد يطول التوصيل؟");
    expect(html).toContain("يوصلك الطلب خلال يومين.");
    expect(html).not.toContain('data-i18n-field="items[0].a_i18n"');
  });

  it("faq_contact_split: a time and a window set, both answered from the settings", () => {
    const html = split(WINDOW);
    expect(html).toContain("يوصلك الطلب خلال يومين.");
    expect(html).toContain("تكدر ترجّع طلبك خلال 7 أيام من يوم ما يوصلك.");
    expect(html).not.toContain('data-i18n-field="items[0].a_i18n"');
    expect(html).toContain('data-i18n-field="items[2].a_i18n"');
  });

  it("the merchant's own answer under a promise question stays theirs", () => {
    const own = [{ q_i18n: { ar: "شكد يطول التوصيل؟" }, a_i18n: { ar: "نوصل بغداد بيومها." } }];
    const html = render(faq_contact_split, { items: own }, undefined);
    expect(html).toContain("نوصل بغداد بيومها.");
    expect(html).toContain('data-i18n-field="items[0].a_i18n"');
  });
});

describe("accordion_richtext — titled panels", () => {
  const items = [
    { title_i18n: { ar: "الشحن" }, body_i18n: {} },
    { title_i18n: { ar: "الإرجاع" }, body_i18n: {} },
    { title_i18n: { ar: "المكونات" }, body_i18n: { ar: "زيوت طبيعية." } },
  ];

  it("writes the delivery and returns panels from the settings, not editable in place", () => {
    const none = render(accordion_richtext, { items }, undefined, "product");
    expect(none).toContain("تطلعلك أجرة التوصيل بالسلة قبل ما تأكد طلبك.");
    expect(none).toContain("راسلنا ونتفاهم وياك على الحل");
    const timed = render(accordion_richtext, { items }, { ...TIMED, returns_policy: { window_days: 14 } }, "product");
    expect(timed).toContain("يوصلك الطلب خلال يومين. تطلعلك أجرة التوصيل بالسلة قبل ما تأكد طلبك.");
    expect(timed).toContain("تكدر ترجّع طلبك خلال 14 يوم من يوم ما يوصلك.");
  });

  it("the quiet and guarantee layouts read the same panels", () => {
    for (const layout of ["quiet", "guarantee_card"] as const) {
      const html = render(accordion_richtext, { items, layout }, TIMED, "product");
      expect(html).toContain("يوصلك الطلب خلال يومين.");
      expect(html).not.toContain('data-i18n-field="items[0].body_i18n"');
      expect(html).toContain('data-i18n-field="items[2].body_i18n"');
    }
  });
});

describe("pdp_info_tabs — the shipping and returns tabs", () => {
  it("a shipping tab left empty says the time when set and where the fee shows", () => {
    const tabs = [{ key: "shipping", label_i18n: { ar: "الشحن" }, body_i18n: {} }];
    expect(render(pdp_info_tabs, { tabs }, TIMED, "product")).toContain(
      "يوصلك الطلب خلال يومين. تطلعلك أجرة التوصيل بالسلة قبل ما تأكد طلبك.",
    );
    const none = render(pdp_info_tabs, { tabs }, undefined, "product");
    expect(none).toContain("تطلعلك أجرة التوصيل بالسلة قبل ما تأكد طلبك.");
    expect(none).not.toContain("يوصلك الطلب خلال");
  });

  it("a returns tab left empty says the window only when the shop set one", () => {
    const tabs = [{ key: "returns", label_i18n: { ar: "الإرجاع" }, body_i18n: {} }];
    expect(render(pdp_info_tabs, { tabs }, { returns_policy: { window_days: 7 } }, "product")).toContain(
      "تكدر ترجّع طلبك خلال 7 أيام من يوم ما يوصلك.",
    );
    expect(render(pdp_info_tabs, { tabs }, undefined, "product")).not.toContain("خلال 7 أيام");
  });
});

describe("a returns answer asks a shopper to message only a shop they can reach", () => {
  // The store answers a returns question or panel left empty from its
  // settings: with no window, how a problem is sorted out by messaging a
  // shop with a number or an email (canReachShop, as its policy pages
  // decide it), else what the shopper can still do.
  const AT_CONFIRM = "تكدر تغيّر طلبك أو تلغيه لما نتواصل وياك حتى نأكد الطلب، قبل ما يطلع ويا المندوب.";
  const PROBLEM = "إذا وصلك طلب بيه مشكلة أو مو مثل ما طلبت، راسلنا ونتفاهم وياك على الحل.";
  const noWay: Tenant = { ...fixtureTenant, store_config: null };
  const emailOnly: Tenant = {
    ...noWay,
    store_config_v2: { commerce: { socials: { email: "hi@shop.iq" } }, enabled_locales: ["ar", "en"] },
  };

  function renderFor<P>(def: SectionDefinition<P>, props: Partial<P>, tenant: Tenant): string {
    const Render = def.render;
    return renderToStaticMarkup(
      <StoreBaseProvider base="/s/fixture-store">
        <Render props={{ ...def.defaultProps, ...props }} ctx={{ ...ctxWith(undefined, "product"), tenant }} />
      </StoreBaseProvider>,
    );
  }
  const answers = (tenant: Tenant) => [
    renderFor(faq_contact_split, { items: [{ q_i18n: { ar: "الإرجاع" }, a_i18n: {} }] }, tenant),
    renderFor(accordion_richtext, { items: [{ title_i18n: { ar: "الإرجاع" }, body_i18n: {} }] }, tenant),
    renderFor(pdp_info_tabs, { tabs: [{ key: "returns", label_i18n: { ar: "الإرجاع" }, body_i18n: {} }] }, tenant),
  ];

  it("no number and no email: the order is changed or cancelled when it is confirmed", () => {
    for (const html of answers(noWay)) {
      expect(html).toContain(AT_CONFIRM);
      expect(html).not.toMatch(/(?<![ء-ي])راسلنا(?![ء-ي])/);
    }
  });

  it("a number or an email: how a problem is sorted out", () => {
    for (const tenant of [fixtureTenant, emailOnly]) {
      for (const html of answers(tenant)) expect(html).toContain(PROBLEM);
    }
  });
});

describe("pdp_buy_box's cash-on-delivery card", () => {
  const card = (settings: Commerce | undefined) => renderToStaticMarkup(<CodCard locale="ar" settings={settings} />);

  it("says the door check only while it is on", () => {
    expect(card(ON)).toContain("افتح الطلب وتأكد قبل ما تدفع");
    expect(card(OFF)).not.toContain("افتح الطلب وتأكد قبل ما تدفع");
    expect(card(undefined)).not.toContain("افتح الطلب وتأكد قبل ما تدفع");
  });

  it("says a delivery time only as the shop set it", () => {
    expect(card(undefined)).not.toContain("٢٤");
    expect(card(undefined)).not.toContain("يوصلك الطلب خلال");
    expect(card(TIMED)).toContain("يوصلك الطلب خلال يومين");
  });
});

describe("pdp_direct_order — chips and the reassurance", () => {
  const seededReassurance = { ar: "تفتح وتتأكد قبل ما تدفع — الدفع عند الاستلام" };
  const chips = [
    { icon: "payments", label_i18n: COD },
    { icon: "visibility", label_i18n: DOOR_LABEL },
    { icon: "map", label_i18n: EVERYWHERE },
  ];
  const renderPdp = (props: Record<string, unknown>, commerce: Commerce | undefined) =>
    renderToStaticMarkup(
      <StoreBaseProvider base="/s/fixture-store">
        <pdp_direct_order.render
          props={{ ...pdp_direct_order.defaultProps, ...props }}
          ctx={productCtx(saleProduct, { tenant: tenantWith(commerce) })}
        />
      </StoreBaseProvider>,
    );

  for (const layout of ["classic", "express"] as const) {
    it(`${layout}: a door-check chip only while on, the others keep their stored index`, () => {
      const off = renderPdp({ layout, trust_chips: chips }, OFF);
      expect(off).not.toContain(DOOR_LABEL.ar);
      expect(off).toContain('data-i18n-field="trust_chips[2].label_i18n"');
      expect(off).not.toContain('data-i18n-field="trust_chips[1].label_i18n"');
      expect(renderPdp({ layout, trust_chips: chips }, ON)).toContain('data-i18n-field="trust_chips[1].label_i18n"');
    });

    it(`${layout}: the seeded reassurance only while on; the merchant's own as written`, () => {
      expect(renderPdp({ layout, reassurance_i18n: seededReassurance }, OFF)).not.toContain(seededReassurance.ar);
      expect(renderPdp({ layout, reassurance_i18n: seededReassurance }, ON)).toContain(seededReassurance.ar);
      const own = renderPdp({ layout, reassurance_i18n: { ar: "نغلّف كل طلب بكيس مختوم" } }, OFF);
      expect(own).toContain("نغلّف كل طلب بكيس مختوم");
      expect(own).toContain('data-i18n-field="reassurance_i18n"');
    });
  }

  it("express with no reassurance: the platform's door-check line while on, not editable in place", () => {
    const on = renderPdp({ layout: "express", reassurance_i18n: undefined }, ON);
    expect(on).toContain("افتح الطلب وتأكد قبل ما تدفع");
    expect(on).not.toContain('data-i18n-field="reassurance_i18n"');
    expect(renderPdp({ layout: "express", reassurance_i18n: undefined }, OFF)).not.toContain("افتح الطلب وتأكد قبل ما تدفع");
  });

  it("express band: the delivery time is the merchant's words, else the time the shop set, else none", () => {
    const band = { layout: "express", promise_layout: "band" };
    const own = renderPdp({ ...band, delivery_sla_i18n: { ar: "نوصل بغداد بيومها" } }, TIMED);
    expect(own).toContain('data-i18n-field="delivery_sla_i18n">نوصل بغداد بيومها<');
    const fromSettings = renderPdp({ ...band, delivery_sla_i18n: undefined }, TIMED);
    expect(fromSettings).toContain("يوصلك الطلب خلال يومين");
    expect(fromSettings).not.toContain('data-i18n-field="delivery_sla_i18n"');
    expect(renderPdp({ ...band, delivery_sla_i18n: undefined }, undefined)).not.toContain("يوصلك الطلب خلال");
  });

  it("classic: the merchant's delivery time in the cash-on-delivery card, editable in place", () => {
    const own = renderPdp({ layout: "classic", delivery_sla_i18n: { ar: "نوصل بغداد بيومها" } }, undefined);
    expect(own).toContain("نوصل بغداد بيومها");
    expect(own).toContain('data-i18n-field="delivery_sla_i18n"');
    expect(renderPdp({ layout: "classic", delivery_sla_i18n: undefined }, undefined)).not.toContain("يوصلك الطلب خلال");
  });
});

describe("one delivery time on every page: the store-wide time the shop set, ahead of its rates' times", () => {
  /** A shop that set its times on Delivery fees («وقت التوصيل») and still
   *  holds the times its rates carried before the store had that setting. */
  const BOTH: Commerce = {
    shipping: { default_rate: { fee_iqd: 5000, eta_hours: 24 }, rates: { BA: { fee_iqd: 6000, eta_hours: 6 } } },
    delivery_promise: { baghdad_hours: 12, provinces_hours: 72 },
  };
  const LINE = "بغداد خلال 12 ساعة، وباقي المحافظات خلال 3 أيام";
  /** The rates' times, in the words a page would say them. */
  const RATE_WORDS = ["6 ساعات", "يوم واحد"];

  const pages: [string, string][] = [
    ["trust_strip", render(trust_strip, { pills: [{ bg: "lilac", icon: "local_shipping", label_i18n: TIME_LABEL }] }, BOTH)],
    ["faq_contact_split", render(faq_contact_split, { items: [{ q_i18n: { ar: "شكد يطول التوصيل؟" }, a_i18n: {} }] }, BOTH)],
    ["pdp_buy_box cash-on-delivery card", renderToStaticMarkup(<CodCard locale="ar" settings={BOTH} />)],
  ];

  for (const [where, html] of pages) {
    it(`${where} says the store-wide times`, () => {
      expect(html).toContain(LINE);
      for (const words of RATE_WORDS) expect(html).not.toContain(words);
    });
  }

  it("the product page and the cart state the same times as a range before a governorate is picked", () => {
    const pdp = renderToStaticMarkup(
      <StoreBaseProvider base="/s/fixture-store">
        <pdp_direct_order.render
          props={{ ...pdp_direct_order.defaultProps, layout: "classic" }}
          ctx={productCtx(saleProduct, { tenant: tenantWith(BOTH) })}
        />
      </StoreBaseProvider>,
    );
    const cart = render(cart_summary, {}, BOTH);
    for (const html of [pdp, cart]) {
      expect(html).toContain("التوصيل خلال 12 ساعة – 3 أيام");
      for (const words of RATE_WORDS) expect(html).not.toContain(words);
    }
  });

  it("the shipping policy page names the same times", () => {
    const ctx = ctxWith(BOTH);
    const html = renderToStaticMarkup(
      <StoreBaseProvider base="/s/fixture-store">
        <policy_content.render
          props={policy_content.defaultProps}
          ctx={{ ...ctx, runtime: { ...ctx.runtime, page_id: "policy_shipping" } }}
        />
      </StoreBaseProvider>,
    );
    expect(html).toContain("خلال 12 ساعة");
    expect(html).toContain("خلال 3 أيام");
    for (const words of RATE_WORDS) expect(html).not.toContain(words);
  });
});
