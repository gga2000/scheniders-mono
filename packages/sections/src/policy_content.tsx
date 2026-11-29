// =====================================================================
// Section — policy_content
// =====================================================================
// Long-form policy / legal content block. Renders a tiny subset of
// markdown — paragraphs, headings (## ), unordered lists (- ), inline
// bold (**…**) and inline links ([text](url)). No external markdown
// library — keeps the dependency surface tight and the output
// deterministic. The section owns the page's h1: policy pages render
// nothing else above it.
//
// On the four policy pages, a section with no text of the merchant's own
// shows the policy written from the shop's settings (shared/policy-pages):
// its delivery fees, cash on delivery, its door check and contact numbers,
// per page, with no promise the shop never made. Text the merchant wrote
// always wins, and the copy the platform once seeded on every store
// («سياستنا») counts as none of theirs.
// =====================================================================

import { Fragment } from "react";
import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import type { LocaleCode } from "@scheniders/shared";
import {
  buildPolicyPage,
  isShippedPolicyText,
  merchantPolicyText,
  policyKindForPage,
  type PolicyFacts,
} from "@scheniders/shared/policy-pages";
import { CenteredSectionHeader, Section } from "./helpers/primitives";
import { StoreLink } from "./helpers/store-context";
import { resolveTenantPhone, resolveTenantWhatsapp } from "./helpers/whatsapp";
import { i18nStringSchema, i18nStringOptional } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition, SectionRenderContext } from "./_types";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  body_md_i18n: i18nStringSchema,
  last_updated_label_i18n: i18nStringOptional,
  /** Small chip above the h1 ("Policies"). */
  eyebrow_i18n: i18nStringOptional,
  /** ISO date (YYYY-MM-DD). The "last updated" line only renders when set —
   *  a label with no date was printing "آخر تحديث" and nothing else. */
  last_updated: z.string().optional().describe("date"),
  /** When the merchant read the policy written from their settings and
   *  accepted it (ISO time), stamped by the editor's review card. The launch
   *  checklist counts the page as done from then on. Never typed by hand
   *  ("system": the form leaves it out); a bad stored value reads as unset. */
  reviewed_at: z.string().optional().catch(undefined).describe("system"),
});

type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  // Empty on purpose: a policy page with no text of the merchant's own
  // shows the policy written from the shop's settings (see the header).
  heading_i18n: {},
  eyebrow_i18n: { en: "Policies", ar: "السياسات" },
  body_md_i18n: {},
  last_updated_label_i18n: { en: "Last updated", ar: "آخر تحديث" },
};

const POLICY_TEXT_FIELDS = ["heading_i18n", "body_md_i18n"] as const;
const POLICY_LOCALES = ["ar", "en", "ku"] as const;

/**
 * The props as the section reads them (its `withCurrentCopy`): a heading
 * or body language holding no text of the merchant's (empty, or the
 * «سياستنا» copy every store was once seeded with) is left out, the way
 * merchantPolicyText reads it. So the editor shows no seeded text in the
 * fields, and the template planner does not take a page nobody touched
 * for one the merchant wrote. Returns `props` itself when nothing changes.
 */
function withCurrentPolicyCopy(props: Props): Props {
  if (typeof props !== "object" || props === null) return props;
  let next: Props | null = null;
  for (const field of POLICY_TEXT_FIELDS) {
    const stored = props[field];
    if (typeof stored !== "object" || stored === null || Array.isArray(stored)) continue;
    const shipped = POLICY_LOCALES.filter((locale) => locale in stored && isShippedPolicyText(stored[locale]));
    if (shipped.length === 0) continue;
    const kept = { ...stored };
    for (const locale of shipped) delete kept[locale];
    next = { ...(next ?? props), [field]: kept };
  }
  return next ?? props;
}

/** What the policy written from the shop's settings may say, read from the
 *  tenant the way the rest of the storefront reads it: the shop name the
 *  header shows, the delivery fees checkout charges, the WhatsApp and call
 *  numbers the footer shows, and whether /contact is the store's own page. */
function policyFacts(ctx: SectionRenderContext): PolicyFacts {
  return {
    shopName: ctx.tenant.business_name ?? "",
    commerce: ctx.tenant.store_config_v2?.commerce,
    whatsapp: resolveTenantWhatsapp(ctx.tenant),
    phone: resolveTenantPhone(ctx.tenant),
    contactPage: ctx.tenant.has_contact_page === true,
  };
}

/** Only these link targets render as anchors — a merchant-authored
 *  `[x](javascript:…)` must never become a live link. */
const SAFE_HREF = /^(https?:\/\/|mailto:|tel:|\/|#)/i;

const INLINE_TOKEN = /(\*\*[^*]+\*\*|\[[^\]]+\]\([^)\s]+\))/g;
const LINK_TOKEN = /^\[([^\]]+)\]\(([^)\s]+)\)$/;

/** Render a paragraph string: `**bold**` → <strong>, `[text](url)` → <a>. */
function renderInline(text: string): React.ReactNode {
  const parts = text.split(INLINE_TOKEN);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={i}>{part.slice(2, -2)}</strong>;
    }
    const link = LINK_TOKEN.exec(part);
    if (link) {
      const [, label, href] = link;
      if (!SAFE_HREF.test(href)) return <Fragment key={i}>{label}</Fragment>;
      const external = /^https?:\/\//i.test(href);
      // before: layer stretches the 24px text line to a 44px tap target
      // without changing the paragraph's line height.
      const className =
        "relative font-bold underline underline-offset-4 before:absolute before:inset-x-0 before:-inset-y-[10px] before:content-['']";
      const style = { color: "var(--bk-ink, #1a1a1a)" };
      // A page of this store («/track», «/contact») keeps the store's base,
      // so it stays inside the store on a /s/{slug} address.
      if (href.startsWith("/") && !href.startsWith("//")) {
        return (
          <StoreLink key={i} href={href} className={className} style={style}>
            {label}
          </StoreLink>
        );
      }
      return (
        <a
          key={i}
          href={href}
          className={className}
          style={style}
          {...(external
            ? { target: "_blank", rel: "noopener noreferrer" }
            : {})}
        >
          {label}
        </a>
      );
    }
    return <Fragment key={i}>{part}</Fragment>;
  });
}

/** Parse a tiny markdown subset and render to JSX. */
function renderMarkdown(md: string): React.ReactNode {
  const lines = md.split(/\r?\n/);
  const out: React.ReactNode[] = [];
  let listBuffer: string[] = [];
  let paraBuffer: string[] = [];

  function flushPara() {
    if (paraBuffer.length === 0) return;
    const text = paraBuffer.join(" ").trim();
    if (text)
      out.push(
        <p
          key={`p-${out.length}`}
          className="font-body text-base leading-relaxed text-bk-ink-soft"
        >
          {renderInline(text)}
        </p>,
      );
    paraBuffer = [];
  }

  function flushList() {
    if (listBuffer.length === 0) return;
    out.push(
      <ul
        key={`ul-${out.length}`}
        className="list-disc ps-6 space-y-bk-2xs font-body text-base text-bk-ink-soft"
      >
        {listBuffer.map((item, i) => (
          <li key={i}>{renderInline(item)}</li>
        ))}
      </ul>,
    );
    listBuffer = [];
  }

  for (const raw of lines) {
    const line = raw.trimEnd();
    if (line.startsWith("## ")) {
      flushPara();
      flushList();
      // `## ` is one level under the section's h1 — so h2, not the h3 the
      // old scribble-h2 lockup forced.
      out.push(
        <h2
          key={`h-${out.length}`}
          className="font-display font-black text-bk-h3 text-bk-ink mt-bk-lg first:mt-0"
        >
          {renderInline(line.slice(3).trim())}
        </h2>,
      );
      continue;
    }
    if (line.startsWith("- ")) {
      flushPara();
      listBuffer.push(line.slice(2).trim());
      continue;
    }
    if (line.trim() === "") {
      flushPara();
      flushList();
      continue;
    }
    flushList();
    paraBuffer.push(line.trim());
  }
  flushPara();
  flushList();
  return out;
}

/** Long date in the page's language with Latin digits — Arabic locales
 *  default to Arabic-Indic numerals, which the storefront never uses (prices
 *  are Latin). Kurdish falls back to Arabic like the rest of the ku chain. */
function formatLastUpdated(iso: string, locale: LocaleCode): string | null {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return null;
  return new Intl.DateTimeFormat(locale === "en" ? "en" : "ar-u-nu-latn", {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(ms));
}

function PolicyContentRender({
  props,
  ctx,
}: {
  props: Props;
  ctx: SectionRenderContext;
}) {
  const locale = ctx.runtime.locale;
  const kind = policyKindForPage(ctx.runtime.page_id);
  const ownHeading = merchantPolicyText(props.heading_i18n, locale);
  const ownBody = merchantPolicyText(props.body_md_i18n, locale);
  // Built only on a policy page; about/contact show the merchant's text or
  // nothing, as before.
  const built = kind ? buildPolicyPage(kind, policyFacts(ctx), locale) : null;
  const heading = ownHeading || (built?.heading ?? "");
  const body = ownBody || (built?.body_md ?? "");
  const eyebrow = resolveI18n(props.eyebrow_i18n, locale);
  const lastUpdatedLabel = resolveI18n(props.last_updated_label_i18n, locale);
  const lastUpdated = props.last_updated
    ? formatLastUpdated(props.last_updated, locale)
    : null;
  if (!body) return null;

  return (
    <Section>
      <div className="mx-auto max-w-3xl">
        {heading ? (
          <CenteredSectionHeader
            // The policy pages are a single section, so this is their h1. On
            // a page that already has one (the contact page leads with
            // faq_contact_split) a second h1 would be wrong, so the level
            // follows the page rather than the section.
            as={ctx.runtime.page_id === "contact" ? "h2" : "h1"}
            align="start"
            eyebrow={eyebrow || undefined}
            eyebrowField="eyebrow_i18n"
            title={heading}
            // Like the body: a built heading is not stored text. Click-to-
            // edit writes the element's text back into the field on leaving
            // it, edited or not, which would save the platform's heading as
            // the merchant's own in this language.
            titleField={ownHeading ? "heading_i18n" : undefined}
          />
        ) : null}
        <article
          className="p-bk-lg sm:p-bk-xl"
          style={{
            backgroundColor: "var(--bk-surface, #ffffff)",
            border:
              "var(--bk-border-thickness, 3px) solid var(--bk-ink, #1a1a1a)",
            borderRadius: "var(--bk-radius-card, 1rem)",
            boxShadow: "var(--bk-shadow-card, 4px 4px 0px 0px #1a1a1a)",
          }}
        >
          <div
            className="space-y-bk-sm font-body"
            // Click-to-edit writes the element's plain text back into the
            // field, which would flatten the built policy into one line: the
            // built text is edited from the section panel instead.
            data-i18n-field={ownBody ? "body_md_i18n" : undefined}
          >
            {renderMarkdown(body)}
          </div>
          {lastUpdated && lastUpdatedLabel && (
            <p className="mt-bk-lg font-label text-xs bk-caps tracking-[0.2em] text-bk-ink-faint">
              {lastUpdatedLabel}{" "}
              <time dateTime={props.last_updated}>{lastUpdated}</time>
            </p>
          )}
        </article>
      </div>
    </Section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "policy_content",
  category: "page",
  name: { en: "Policy content", ar: "محتوى السياسة" },
  description: {
    en: "Long-form policy text — supports paragraphs, headings, bold, links, and bullets.",
    ar: "نص سياسة طويل — يدعم الفقرات والعناوين والخط الغامق والروابط والنقاط.",
  },
  thumbnail: "/sections/policy_content.svg",
  valid_on: [
    "policy_shipping",
    "policy_returns",
    "policy_privacy",
    "policy_terms",
    "about",
    "contact",
  ],
  schema,
  defaultProps,
  render: PolicyContentRender,
  withCurrentCopy: withCurrentPolicyCopy,
};

registerSection(definition);
export default definition;
