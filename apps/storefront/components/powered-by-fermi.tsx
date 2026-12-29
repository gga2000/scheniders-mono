// The "Powered by Fermi" band under every store's footer: who made the store
// and how to reach us. One component for every template and the default one,
// so it is rendered by the page shell (v2-page.tsx), not by a footer section.
// Server component: no state, nothing to hydrate.

import type { LocaleCode } from "@scheniders/shared";

export const FERMI_WHATSAPP = "9647746128551";
export const FERMI_WHATSAPP_LABEL = "0774 612 8551";
export const FERMI_SITE = "usefermi.com";

const COPY = {
  ar: {
    label: "يشتغل بنظام فيرمي",
    sub: "فيرمي نظام طلبات للمتاجر الإلكترونية بالعراق: ما ينسى طلب، ما يغلط، ما يكرر. تريد متجر مثل هذا؟ راسلنا.",
    whatsapp: "واتساب",
    wa_text: "مرحبا، شفت متجر يشتغل بفيرمي وأريد أعرف أكثر",
  },
  en: {
    label: "Powered by Fermi",
    sub: "Fermi is the order system for online stores in Iraq: it never forgets an order, never gets one wrong, never repeats one. Want a store like this? Message us.",
    whatsapp: "WhatsApp",
    wa_text: "Hello, I saw a store powered by Fermi and I'd like to know more",
  },
  ku: {
    label: "بە سیستەمی فێرمی کار دەکات",
    sub: "فێرمی سیستەمی داواکارییە بۆ فرۆشگا ئۆنلاینەکانی عێراق: هیچ داواکارییەک لەبیر ناکات، هەڵە ناکات، دووبارەی ناکاتەوە. فرۆشگایەکی وەک ئەمەت دەوێت؟ نامەمان بۆ بنێرە.",
    whatsapp: "واتسئاپ",
    wa_text: "سڵاو، فرۆشگایەکم بینی بە فێرمی کار دەکات و دەمەوێت زیاتر بزانم",
  },
} as const satisfies Record<LocaleCode, Record<"label" | "sub" | "whatsapp" | "wa_text", string>>;

export function PoweredByFermi({ locale, storeSlug }: { locale: LocaleCode; storeSlug?: string }) {
  const c = COPY[locale];
  const rtl = locale !== "en";
  const utm = new URLSearchParams({ utm_source: "store", utm_medium: "powered-by", ...(storeSlug ? { utm_content: storeSlug } : {}) });
  const chip =
    "inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold text-[color:var(--bk-ink,#16171a)] underline-offset-4 hover:underline";
  return (
    <aside
      data-powered-by-fermi
      lang={locale}
      className={`border-t border-[color:var(--bk-divider,rgb(0_0_0/0.1))] bg-[color:var(--bk-surface,transparent)] px-5 pb-[calc(5rem+env(safe-area-inset-bottom,0px))] pt-7 text-center sm:pb-8${rtl ? " [direction:rtl]" : ""}`}
    >
      <div className="mx-auto flex max-w-md flex-col items-center gap-2.5">
        <p className="flex items-center gap-2 text-[15px] font-semibold text-[color:var(--bk-ink,#16171a)]">
          {/* Decorative: the words beside it say the same. */}
          {/* eslint-disable-next-line @next/next/no-img-element -- a 2 KB static SVG */}
          <img src="/brand/fermi-symbol.svg" alt="" width={22} height={19} className="h-[19px] w-[22px]" />
          <span data-i18n-field>{c.label}</span>
        </p>
        <p data-i18n-field className="text-[13px] leading-[1.9] text-[color:var(--bk-ink-soft,#5d5f66)]">
          {c.sub}
        </p>
        <p className="flex flex-wrap items-center justify-center gap-x-1 gap-y-0.5">
          <a
            className={chip}
            href={`https://wa.me/${FERMI_WHATSAPP}?text=${encodeURIComponent(c.wa_text)}`}
            target="_blank"
            rel="noopener"
          >
            <span data-i18n-field>{c.whatsapp}</span>
            {/* The number reads left to right in either language. */}
            <bdi dir="ltr">
              {FERMI_WHATSAPP_LABEL}
            </bdi>
          </a>
          <a className={chip} href={`https://${FERMI_SITE}/?${utm.toString()}`} target="_blank" rel="noopener">
            <bdi dir="ltr">{FERMI_SITE}</bdi>
          </a>
        </p>
      </div>
    </aside>
  );
}
