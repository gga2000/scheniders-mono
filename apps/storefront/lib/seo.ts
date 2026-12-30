// =====================================================================
// SEO helpers — request origin resolution + JSON-LD builders.
// Multi-tenant aware: a tenant is reachable via /s/<slug>, a subdomain,
// or a custom domain, so the public base URL is derived from the live
// request (proxy headers) rather than a single env var.
// =====================================================================

import { headers } from "next/headers";
import { getSection, promiseSettingsOf, shownFaqItems, type FaqItemText, type SectionTenant } from "@scheniders/sections";
import { isBuilderConfig, type LocaleCode, type PageConfig, type StoreConfigV2 } from "@scheniders/shared";
import { withRoadNow } from "@scheniders/shared/road-notice";
import { returnWindowDays, type PromiseSettings } from "@scheniders/shared/service-promises";
import { speaker, type Voice } from "@scheniders/shared/voice";

/**
 * BCP-47 value for `<html lang>` (EC15). The root layout can't see the tenant,
 * so it renders a static `ar`; the tenant subtree corrects it from the store's
 * default locale. LTR-only project — only `lang` is ever set, never `dir`.
 */
export function htmlLangFor(locale: LocaleCode | null | undefined): string {
  return locale ?? "ar";
}

/** OpenGraph `locale` (language_TERRITORY) for a tenant locale (EC15) — so an
 *  en/ku store no longer advertises `ar_IQ` to crawlers and social cards. */
export function ogLocaleFor(locale: LocaleCode | null | undefined): string {
  return `${locale ?? "ar"}_IQ`;
}

/** Absolute origin (proto + host) of the current request, from proxy headers. */
export async function getRequestOrigin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host) return "";
  const proto =
    h.get("x-forwarded-proto") ??
    (host.startsWith("localhost") || host.startsWith("127.0.0.1")
      ? "http"
      : "https");
  return `${proto}://${host}`;
}

/**
 * Resolves the public base URL for a tenant storefront:
 *   - `origin`    — proto + host
 *   - `storeBase` — "" for subdomain / custom-domain mode, "/s/<slug>" for
 *                   path mode (mirrors the `x-store-base` header convention
 *                   used by the tenant layout)
 *   - `baseUrl`   — origin + storeBase, no trailing slash
 */
export async function getStorefrontBase(tenantParam: string): Promise<{
  origin: string;
  storeBase: string;
  baseUrl: string;
}> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const origin = host
    ? `${
        h.get("x-forwarded-proto") ??
        (host.startsWith("localhost") || host.startsWith("127.0.0.1")
          ? "http"
          : "https")
      }://${host}`
    : "";
  const storeBase = h.get("x-store-base") ?? `/s/${tenantParam}`;
  const baseUrl = `${origin}${storeBase}`.replace(/\/+$/, "");
  return { origin, storeBase, baseUrl };
}

/**
 * The store's name as its shoppers know it: the builder's brand name
 * (brand_kit.identity.name, e.g. «شنايدر»), else the legal business name.
 * Tab titles, og:site_name and structured data use this, so a store branded
 * in Arabic is not suffixed with an English registration name.
 */
export function storeDisplayName(tenant: {
  business_name: string;
  store_config_v2?: { brand_kit?: { identity?: { name?: string } } } | null;
}): string {
  return tenant.store_config_v2?.brand_kit?.identity?.name?.trim() || tenant.business_name;
}

/**
 * The store-wide link-preview image: the brand kit's share image, else the
 * legacy `store_config.seo` one, else the home page's own SEO image. Pages
 * that set their own `openGraph` replace the layout's (Next does not merge
 * it), so they must re-apply this or the share card loses its picture.
 */
export function storeOgImage(tenant: {
  store_config?: { seo?: { og_image_url?: string | null } | null } | null;
  store_config_v2?: {
    brand_kit?: { identity?: { og_image_url?: string | null } };
    pages?: unknown;
  } | null;
}): string | undefined {
  const v2 = tenant.store_config_v2;
  const pages = isBuilderConfig(v2) ? v2.pages : [];
  const homeImage = pages.find((p) => p.page_id === "home")?.meta?.og_image_url;
  const url =
    v2?.brand_kit?.identity?.og_image_url?.trim() ||
    tenant.store_config?.seo?.og_image_url?.trim() ||
    homeImage?.trim();
  return url || undefined;
}

/**
 * A page description for search results and link previews: one line, at most
 * `max` characters, cut at a word boundary. Product descriptions are long,
 * multi-paragraph stories; search engines show ~160 characters and a share
 * card even less, so the full text there is cut mid-word by the reader.
 */
export function metaDescription(text: string | null | undefined, max = 160): string | undefined {
  const flat = (text ?? "").replace(/\s+/g, " ").trim();
  if (!flat) return undefined;
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max / 2 ? cut.slice(0, space) : cut).replace(/[\s،,.:;-]+$/, "")}…`;
}

/** Cart / checkout / search: no search value, but links out (products) still count. */
export const NOINDEX_FOLLOW = { robots: { index: false, follow: true } } as const;

type JsonLdObject = Record<string, unknown>;

export function organizationJsonLd(opts: {
  name: string;
  url: string;
  logo?: string | null;
  phone?: string | null;
  /** The store's own social pages (`storeSocialProfiles`). */
  profiles?: string[];
}): JsonLdObject {
  return {
    "@context": "https://schema.org",
    // Google asks for the most specific type that is true: these sell online.
    "@type": "OnlineStore",
    name: opts.name,
    url: opts.url,
    ...(opts.logo ? { logo: opts.logo } : {}),
    ...(opts.profiles?.length ? { sameAs: opts.profiles } : {}),
    ...(opts.phone
      ? {
          contactPoint: {
            "@type": "ContactPoint",
            telephone: opts.phone,
            contactType: "customer service",
            areaServed: "IQ",
          },
        }
      : {}),
  };
}

/**
 * The store's own social pages, from the links its footer shows. Only full
 * web addresses: a handle or a half-typed link names no page.
 */
export function storeSocialProfiles(v2: StoreConfigV2 | null | undefined): string[] {
  const links = (v2?.globals?.footer?.base as { social_links?: unknown } | undefined)?.social_links;
  if (typeof links !== "object" || links === null) return [];
  const urls = Object.values(links)
    .filter((v): v is string => typeof v === "string")
    .map((v) => v.trim())
    .filter((v) => URL.canParse(v) && new URL(v).protocol === "https:");
  return [...new Set(urls)];
}

export function websiteJsonLd(opts: { name: string; url: string }): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: opts.name,
    url: opts.url,
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${opts.url}/search?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}

/**
 * `offers.shippingDetails` from the store's REAL shipping configuration.
 * Returns undefined when there is nothing true to say, so the offer simply
 * omits the field rather than advertising a rate the checkout won't charge.
 *
 * A store with per-governorate rates gets a min/max MonetaryAmount, which is
 * exactly what a shopper sees on the product page.
 */
export function shippingDetailsJsonLd(opts: {
  minFeeIqd: number;
  maxFeeIqd: number;
  /** Real published ETA in hours — a range, because rates may differ by
   *  governorate. Null/absent when the merchant published none. */
  etaHours?: { min: number; max: number } | null;
}): JsonLdObject | undefined {
  if (!Number.isFinite(opts.minFeeIqd) || opts.minFeeIqd < 0) return undefined;
  // The max was never checked, so a non-finite one serialised as
  // `"maxValue": null` — a malformed Offer that Google reads as a broken
  // shipping rate rather than a missing one. A max that is not a usable
  // number means there is no range to state, so state the min alone.
  const maxUsable =
    Number.isFinite(opts.maxFeeIqd) && opts.maxFeeIqd >= opts.minFeeIqd;
  const sameRate = !maxUsable || opts.minFeeIqd === opts.maxFeeIqd;
  const eta =
    opts.etaHours && opts.etaHours.min > 0 && opts.etaHours.max > 0 ? opts.etaHours : null;
  return {
    "@type": "OfferShippingDetails",
    shippingRate: {
      "@type": "MonetaryAmount",
      currency: "IQD",
      ...(sameRate
        ? { value: opts.minFeeIqd }
        : { minValue: opts.minFeeIqd, maxValue: opts.maxFeeIqd }),
    },
    shippingDestination: { "@type": "DefinedRegion", addressCountry: "IQ" },
    // Only when the merchant published an ETA. Hours round up to whole days,
    // which is the unit Google reads; no ETA means no deliveryTime at all.
    ...(eta
      ? {
          deliveryTime: {
            "@type": "ShippingDeliveryTime",
            transitTime: {
              "@type": "QuantitativeValue",
              minValue: Math.max(1, Math.ceil(eta.min / 24)),
              maxValue: Math.max(1, Math.ceil(eta.max / 24)),
              unitCode: "DAY",
            },
          },
        }
      : {}),
  };
}

/**
 * `offers.hasMerchantReturnPolicy` from the store's real returns window: the
 * one its policy pages, checkout and product page name (returnWindowDays,
 * whole days). Undefined while the shop names none — an invented return
 * window is a promise they would have to honour.
 *
 * Return fees and method are deliberately absent: we know the window, not who
 * pays the courier.
 */
export function returnPolicyJsonLd(settings: PromiseSettings): JsonLdObject | undefined {
  const days = returnWindowDays(settings);
  if (days === null) return undefined;
  return {
    "@type": "MerchantReturnPolicy",
    applicableCountry: "IQ",
    returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
    merchantReturnDays: days,
  };
}

export function productJsonLd(opts: {
  name: string;
  url: string;
  image?: string | string[] | null;
  description?: string | null;
  price: number;
  /** The price it was, shown struck through. Emitted only above `price`. */
  listPrice?: number | null;
  inStock: boolean;
  brand: string;
  /** The store that sells it: never the brand, which another company owns. */
  seller: string;
  /** Real approved-review aggregates — emitted only when count > 0. */
  ratingAverage?: number | null;
  ratingCount?: number | null;
  /** The merchant's own stock-keeping unit, when they set one. */
  sku?: string | null;
  /** From `shippingDetailsJsonLd` / `returnPolicyJsonLd`; omitted when unknown. */
  shippingDetails?: JsonLdObject;
  returnPolicy?: JsonLdObject;
}): JsonLdObject {
  const hasImage =
    opts.image && (Array.isArray(opts.image) ? opts.image.length > 0 : true);
  const hasRating =
    typeof opts.ratingCount === "number" &&
    opts.ratingCount > 0 &&
    typeof opts.ratingAverage === "number";
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: opts.name,
    ...(hasImage ? { image: opts.image } : {}),
    ...(opts.description ? { description: opts.description } : {}),
    ...(hasRating
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: Number(opts.ratingAverage!.toFixed(2)),
            reviewCount: opts.ratingCount,
          },
        }
      : {}),
    brand: { "@type": "Brand", name: opts.brand },
    ...(opts.sku ? { sku: opts.sku } : {}),
    offers: {
      "@type": "Offer",
      url: opts.url,
      // Iraq market: prices are IQD, no tax/VAT.
      priceCurrency: "IQD",
      price: opts.price,
      ...(typeof opts.listPrice === "number" && opts.listPrice > opts.price
        ? {
            priceSpecification: {
              "@type": "UnitPriceSpecification",
              priceType: "https://schema.org/StrikethroughPrice",
              price: opts.listPrice,
              priceCurrency: "IQD",
            },
          }
        : {}),
      availability: opts.inStock
        ? "https://schema.org/InStock"
        : "https://schema.org/OutOfStock",
      seller: { "@type": "Organization", name: opts.seller },
      // Google also reads `priceValidUntil` and `itemCondition`. Neither is
      // emitted: the merchant sets no price expiry, and a store may sell
      // open-box or used goods — a blanket "new" would be a claim we cannot
      // stand behind. A missing recommended field is a warning; a wrong one
      // is a lie in a search result.
      ...(opts.shippingDetails ? { shippingDetails: opts.shippingDetails } : {}),
      ...(opts.returnPolicy ? { hasMerchantReturnPolicy: opts.returnPolicy } : {}),
    },
  };
}

/**
 * `ItemList` for a merchandising grid (home best-sellers, a category page).
 *
 * Each entry points at the product's own page, where the full `Product`
 * markup already lives — the list says "these products, in this order", it
 * does not restate them. A second copy of every Product on a listing page
 * is what gets structured data flagged as mismatched.
 *
 * Returns null for an empty list: a schema block describing nothing is
 * worse than no schema block.
 */
export function itemListJsonLd(opts: {
  name: string;
  items: { name: string; url: string }[];
}): JsonLdObject | null {
  if (!opts.items.length) return null;
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: opts.name,
    numberOfItems: opts.items.length,
    itemListElement: opts.items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      url: item.url,
    })),
  };
}

/**
 * `FAQPage` from the questions actually rendered on the page.
 *
 * On expectations: Google restricted FAQ rich results to government and
 * health sites in 2023, so this will NOT put an accordion under the blue
 * links for a shop. It is still worth emitting — answer engines read it
 * and it costs nothing — but it is not a rankings play.
 *
 * A pair is dropped unless BOTH question and answer carry text, so the
 * markup can never describe a question the page does not answer.
 */
export function faqJsonLd(
  items: { question: string; answer: string }[],
): JsonLdObject | null {
  const usable = items.filter((i) => i.question.trim() && i.answer.trim());
  if (!usable.length) return null;
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: usable.map((i) => ({
      "@type": "Question",
      name: i.question,
      acceptedAnswer: { "@type": "Answer", text: i.answer },
    })),
  };
}

export function breadcrumbJsonLd(
  items: { name: string; url: string }[],
): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: it.name,
      item: it.url,
    })),
  };
}

/**
 * The merchant's own questions, pulled out of whichever FAQ section they
 * placed on the page. Section props are the source — never a hardcoded list —
 * read the way the section reads them: copy the platform once shipped as
 * today's words (the section's `withCurrentCopy`), and a promise question
 * answered from the store's settings (`shownFaqItems`, the section's own
 * reader, with the settings the section reads: `promiseSettingsOf`). So
 * the rich result always matches what the page actually says.
 *
 * @param tenant the store the page renders for, with the commerce settings
 *   of the config being rendered.
 */
export function faqItemsFromPage(
  page: PageConfig | null | undefined,
  locale: LocaleCode,
  tenant: SectionTenant | null | undefined,
  voice?: Voice,
): { question: string; answer: string }[] {
  const settings = withRoadNow(promiseSettingsOf(tenant), new Date());
  const out: { question: string; answer: string }[] = [];
  for (const section of page?.sections ?? []) {
    if (section.enabled === false) continue;
    if (section.type !== "faq_accordion" && section.type !== "faq_contact_split") continue;
    const base = getSection(section.type)?.withCurrentCopy?.(section.base) ?? section.base;
    const items = (base as { items?: unknown } | null)?.items;
    if (!Array.isArray(items)) continue;
    // Stored data, not yet validated: a non-object entry has no question.
    const texts = items.map((raw): FaqItemText => (typeof raw === "object" && raw !== null ? raw : {}));
    for (const { question, answer } of shownFaqItems(texts, settings, locale, speaker(voice))) {
      if (question.trim() && answer.text.trim()) out.push({ question, answer: answer.text });
    }
  }
  return out;
}

/**
 * An `Article` for a merchant-authored guide.
 *
 * Every field is omitted rather than guessed. Google warns about a missing
 * recommended field and penalises a wrong one, and the fields most tempting
 * to invent here are exactly the ones that would be lies: an author the
 * merchant never named, a publish date for a guide they never dated, an
 * image that is really the store's logo. Undefined when there is not even a
 * headline to describe.
 */
export function articleJsonLd(opts: {
  headline: string;
  url: string;
  description?: string;
  imageUrl?: string;
  datePublished?: string;
  dateModified?: string;
  author?: string;
  publisherName?: string;
  publisherLogoUrl?: string;
}): JsonLdObject | undefined {
  const headline = opts.headline.trim();
  if (!headline) return undefined;

  const description = opts.description?.trim();
  const author = opts.author?.trim();
  const publisher = opts.publisherName?.trim();

  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline,
    mainEntityOfPage: { "@type": "WebPage", "@id": opts.url },
    url: opts.url,
    ...(description ? { description } : {}),
    ...(opts.imageUrl ? { image: [opts.imageUrl] } : {}),
    ...(opts.datePublished ? { datePublished: opts.datePublished } : {}),
    ...(opts.dateModified ? { dateModified: opts.dateModified } : {}),
    ...(author ? { author: { "@type": "Person", name: author } } : {}),
    ...(publisher
      ? {
          publisher: {
            "@type": "Organization",
            name: publisher,
            ...(opts.publisherLogoUrl
              ? { logo: { "@type": "ImageObject", url: opts.publisherLogoUrl } }
              : {}),
          },
        }
      : {}),
  };
}
