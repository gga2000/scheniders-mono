// Store health tells the merchant whether shoppers can reach the shop from
// the contact page (contact_page_populated) and whether the footer shows a
// call number (contact_phone_set). Both must say what the storefront
// shows: this renders /contact (its sections, the store's own when it has
// none, then the footer) for each way a store can be set up, and holds each
// check to the WhatsApp and call links in that page. The header's number
// sits in its menu drawer, which opens on a tap and so is not in this
// markup; the rule tests in packages/shared cover it.

import { describe, expect, it } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  emptyStoreConfigV2,
  type PageConfig,
  type SectionInstance,
  type StoreConfigV2,
} from "@scheniders/shared";
import { runHealthChecks } from "@scheniders/shared/health-rules";

import { RenderPage } from "./RenderSection";
import { StoreBaseProvider } from "./helpers/store-context";
import { withDefaultSections } from "./default-pages";
import { resolveTenantPhone, resolveTenantWhatsapp } from "./helpers/whatsapp";
import { PACKS } from "./looks";
import faq_contact_split from "./faq_contact_split";
import site_footer from "./site_footer";
import trust_badge_row from "./trust_badge_row";

const runtime = {
  page_id: "contact" as const,
  breakpoint: "mobile" as const,
  locale: "ar" as const,
  audience_segments: [],
  ab_test_arms: {},
  now: new Date("2026-11-30T09:00:00Z"),
};

const REAL = "07712345678";
const PLACEHOLDER = "07700000000";

interface Store {
  /** commerce.whatsapp_number, the number the builder keeps. */
  whatsapp?: string;
  /** The signup / Settings call number. */
  contactPhone?: string;
  /** The store's own footer; none shows the default one. */
  footer?: SectionInstance;
  /** The contact page's sections; none shows the store's own questions. */
  contact?: SectionInstance[];
}

function footer(base: Record<string, unknown>, enabled = true): SectionInstance {
  return { id: "ftr", type: "site_footer", enabled, base: { ...site_footer.defaultProps, ...base } };
}

function card(contact: Record<string, unknown>, items = faq_contact_split.defaultProps.items): SectionInstance {
  return {
    id: "card",
    type: "faq_contact_split",
    enabled: true,
    base: {
      ...faq_contact_split.defaultProps,
      items,
      contact: { ...faq_contact_split.defaultProps.contact, ...contact },
    },
  };
}

const trustRow: SectionInstance = {
  id: "trust",
  type: "trust_badge_row",
  enabled: true,
  base: trust_badge_row.defaultProps as Record<string, unknown>,
};

/** What a shopper finds at /contact, and what store health says of it. */
function visit(store: Store) {
  const cfg: StoreConfigV2 = emptyStoreConfigV2();
  cfg.default_locale = "ar";
  cfg.commerce = store.whatsapp === undefined ? {} : { whatsapp_number: store.whatsapp };
  const contact = cfg.pages.find((p) => p.page_id === "contact");
  if (!contact) throw new Error("no contact page");
  contact.sections = store.contact ?? [];
  cfg.globals = store.footer ? { footer: store.footer } : {};

  const tenant = {
    id: "t1",
    business_name: "متجر",
    contact_phone: store.contactPhone ?? null,
    store_config: null,
    store_config_v2: { commerce: cfg.commerce },
  };
  // The numbers the platform hands the checks (healthContextFor).
  const report = runHealthChecks(cfg, {
    whatsapp: resolveTenantWhatsapp(tenant),
    phone: resolveTenantPhone(tenant),
  });
  const status = (id: string) => report.checks.find((c) => c.id === id)?.status;

  const renderCtx = { tenant, runtime, products: [], categories: [] } as never;
  const render = (page: PageConfig) =>
    renderToStaticMarkup(
      <StoreBaseProvider base="/s/shop">
        <RenderPage page={page} runtime={runtime} renderCtx={renderCtx} />
      </StoreBaseProvider>,
    );
  const page = render(withDefaultSections(contact));
  // The footer the store shows (StorefrontGlobals): its own, else the default.
  const shownFooter = store.footer ?? footer({});
  const footerHtml = render({ page_id: "contact", sections: [shownFooter] });

  return {
    page,
    reachable: /href="(?:tel:|https:\/\/wa\.me\/)/.test(page + footerHtml),
    footerCalls: /href="tel:/.test(footerHtml),
    contactPage: status("contact_page_populated"),
    footerPhone: status("contact_phone_set"),
  };
}

const STORES: Array<[string, Store]> = [
  ["a WhatsApp, the store's own questions, the default footer", { whatsapp: REAL }],
  [
    "a real call number behind a placeholder WhatsApp, the default footer",
    { whatsapp: PLACEHOLDER, contactPhone: REAL },
  ],
  [
    "no number, a Light panel footer with a placeholder phone of its own",
    { footer: footer({ layout: "info_panel", contact: { phone: "0770000000" } }) },
  ],
  ["a WhatsApp, a contact page with a trust row only", { whatsapp: REAL, contact: [trustRow] }],
  [
    "no store number, the contact card's own WhatsApp, a Light panel footer",
    { contact: [card({ whatsapp_number: REAL })], footer: footer({ layout: "info_panel" }) },
  ],
  ["a WhatsApp, a contact card without a button label", { whatsapp: REAL, contact: [card({ cta_label_i18n: {} })] }],
  [
    "a WhatsApp, a contact card asking only a question the shop has no answer to",
    {
      whatsapp: REAL,
      contact: [card({}, [{ q_i18n: { ar: "شكد يطول التوصيل؟", en: "How long does shipping take?" }, a_i18n: {} }])],
    },
  ],
  ["a call number, a Light panel footer", { contactPhone: REAL, footer: footer({ layout: "info_panel" }) }],
  ["a WhatsApp, a Boutique footer", { whatsapp: REAL, footer: footer({ layout: "boutique" }) }],
  [
    "a call number, a hidden Light panel footer, a trust row only",
    { contactPhone: REAL, footer: footer({ layout: "info_panel" }, false), contact: [trustRow] },
  ],
  [
    "no store number, a Light panel footer with its own phone, a trust row only",
    { footer: footer({ layout: "info_panel", contact: { phone: REAL } }), contact: [trustRow] },
  ],
  ["no number at all", {}],
  // A look draws its own footer over whatever layout is stored.
  ...PACKS.flatMap((pack) => Object.keys(pack.footers ?? {})).map((look_id): [string, Store] => [
    `a call number, the footer of the ${look_id} look, a trust row only`,
    { contactPhone: REAL, footer: footer({ look_id, layout: "bento" }), contact: [trustRow] },
  ]),
];

describe("store health on reaching the shop says what /contact shows", () => {
  it.each(STORES)("%s", (_name, store) => {
    const seen = visit(store);
    expect(seen.contactPage).toBe(seen.reachable ? "pass" : "warn");
    expect(seen.footerPhone).toBe(seen.footerCalls ? "pass" : "warn");
  });

  it("covers both outcomes of each check", () => {
    // A table where every store passed (or failed) would hold nothing.
    const seen = STORES.map(([, store]) => visit(store));
    expect(new Set(seen.map((s) => s.reachable))).toEqual(new Set([true, false]));
    expect(new Set(seen.map((s) => s.footerCalls))).toEqual(new Set([true, false]));
  });
});

describe("/contact asks a shopper to message only a shop they can reach", () => {
  // The store's own questions answer the returns question from its
  // settings: how a problem is sorted out by messaging a shop with a
  // number or an email, as its policy pages decide it (canReachShop), else
  // what the shopper can still do.
  const ASK = /(?<![ء-ي])راسلنا(?![ء-ي])/;

  it("a store with no number and no email: the order is changed or cancelled when it is confirmed", () => {
    const { page } = visit({});
    expect(page).toContain("أكدر أبدّل أو أرجّع الطلب؟");
    expect(page).toContain("تكدر تغيّر طلبك أو تلغيه لما نتواصل وياك حتى نأكد الطلب، قبل ما يطلع ويا المندوب.");
    expect(page).not.toMatch(ASK);
    // A placeholder number reaches nobody either.
    expect(visit({ whatsapp: PLACEHOLDER }).page).not.toMatch(ASK);
  });

  it("a store with a WhatsApp or a call number keeps the ask", () => {
    for (const store of [{ whatsapp: REAL }, { contactPhone: REAL }]) {
      expect(visit(store).page).toContain("إذا وصلك طلب بيه مشكلة أو مو مثل ما طلبت، راسلنا ونتفاهم وياك على الحل.");
    }
  });
});
