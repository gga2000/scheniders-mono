// =====================================================================
// Section — faq_contact_split
// =====================================================================
// Two-column FAQ band: an accordion of questions (60%) beside a contact
// card with a WhatsApp CTA (40%); stacked on mobile. Centered eyebrow
// chip + title + optional sub line above. The accordion is native
// `<details name="…">` — closed answers stay in the DOM (FAQ rich
// results, find-in-page), the shared `name` gives exclusive-open, and
// the section needs no client JS. The WhatsApp number resolves through
// the canonical tenant contact helper with an optional per-section
// override; the CTA is the shared `WhatsAppButton` primitive. The card is
// there to offer that WhatsApp: without a number the shop can answer on,
// every layout leaves it out and the questions stand alone. A question
// that asks for a service promise is answered from the store's settings
// when the merchant left it unanswered (helpers/faq-items); the first
// question shown opens.
// =====================================================================

import Image from "next/image";
import { useId } from "react";
import { z } from "zod";
import { parseStoreContact, resolveI18n } from "@scheniders/shared";
import {
  CenteredSectionHeader,
  MaterialIcon,
  Section,
  WhatsAppButton,
} from "./helpers/primitives";
import { shownFaqItems } from "./helpers/faq-items";
import { promiseSettingsOf } from "./helpers/promise-settings";
import { resolveTenantWhatsapp, whatsappDigits } from "./helpers/whatsapp";
import { cn } from "./helpers/utils";
import { i18nStringSchema, i18nStringOptional } from "./_schema";
import { withPromiseCopy } from "./helpers/promise-copy";
import { registerSection } from "./_registry";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import { displayNameOf } from "./pdp_express/identity-label";
import { FaqContactCompact } from "./faq_contact_split.compact";
import { narrowColumnClass } from "./helpers/buy-column";
import { FaqProductView, resolveProductFaq, type ContactRowData } from "./faq_contact_split.product";
import { FAQ_STRINGS, fs } from "./faq_contact_split.strings";

const schema = z.object({
  eyebrow_i18n: i18nStringSchema,
  eyebrow_icon_url: z.string().describe("image").optional(),
  title_i18n: i18nStringSchema,
  sub_i18n: i18nStringOptional,
  /** Small icon rendered at the start of every accordion row. */
  row_icon_url: z.string().describe("image").optional(),
  /**
   * "cards" (the default, and what every existing config renders) gives each
   * question its own raised plate. "ledger" sets the questions as one
   * hairline-ruled editorial list — the same move the pillars took, for the
   * same reason: six identical floating plates read as a machine's output,
   * and a row that opens should feel like it belongs to a document.
   */
  layout: z.enum(["cards", "ledger"]).optional(),
  /**
   * Opt-in compact presentation for the product page: a start-aligned
   * heading, one hairline-ruled list of closed native rows, and the contact
   * card folded into one tinted row ending in the WhatsApp pill (see
   * `./faq_contact_split.compact.tsx`). It overrides `layout`; the eyebrow
   * and the three icon images are not drawn, and the sub line only under
   * the title of /faq or /contact, where the list leads the page. Unset (every
   * existing config) renders exactly as before; a malformed value parses to
   * undefined instead of dropping the section.
   */
  compact: z.boolean().optional().catch(undefined),
  /** With `compact`: on a wide screen the list keeps to the buy box's
   *  centred column instead of the page's full width. Absent = full width,
   *  byte-identical. */
  column: z.boolean().optional().catch(undefined),
  /**
   * Opt-in product FAQ (spec §1.7): questions about THIS product, each
   * answered from its own data or a merchant text; shown only when at
   * least `min_answered` (default 2) resolve. When set, it replaces
   * `items` (kept in config) and every other layout. An `attribute`
   * answer reads a text/enum attribute; a `size_ml` answer reads
   * products.size_ml into «القنينة {value} مل». Empty = unanswered.
   * On a page with no product (the home) the questions answered by a
   * text show the same way, without the jump to an order form.
   */
  product_faq: z
    .object({
      title_i18n: i18nStringOptional,
      min_answered: z.number().int().min(1).max(10).optional().catch(undefined),
      items: z
        .array(
          z.object({
            q_i18n: i18nStringSchema,
            answer: z.discriminatedUnion("kind", [
              z.object({ kind: z.literal("text"), a_i18n: i18nStringSchema }),
              z.object({
                kind: z.literal("attribute"),
                key: z.string().min(1),
                template_i18n: i18nStringOptional,
              }),
              z.object({ kind: z.literal("size_ml"), template_i18n: i18nStringOptional }),
            ]),
          }),
        )
        .min(1)
        .max(8),
    })
    .optional()
    .catch(undefined),
  /** With `product_faq`: "row" = one row with «اتصل بينا» + «راسلنا
   *  واتساب» under the questions (title and sub from `contact`); absent
   *  or "card" = the compact WhatsApp row. Other layouts ignore it. */
  contact_style: z.enum(["card", "row"]).optional().catch(undefined),
  /** "chapter": the product FAQ's and the compact layout's heading at the
   *  chapter scale. The cards/ledger header (eyebrow, centred title, sub)
   *  keeps its own; a compact list that leads its page always takes the
   *  chapter scale. */
  heading_style: z.enum(["section", "chapter"]).optional().catch(undefined),
  items: z
    .array(
      z.object({
        q_i18n: i18nStringSchema,
        a_i18n: i18nStringSchema,
      }),
    )
    .min(1)
    .max(10),
  contact: z.object({
    icon_url: z.string().describe("image").optional(),
    title_i18n: i18nStringSchema,
    sub_i18n: i18nStringSchema,
    cta_label_i18n: i18nStringSchema,
    /** Explicit WhatsApp number for this card. Empty = inherit the
     *  store-wide `store_config.contact.whatsapp_number`. */
    whatsapp_number: z.string(),
  }),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  eyebrow_i18n: { en: "Questions & answers", ar: "أسئلة وأجوبة", ku: "پرسیار و وەڵام" },
  eyebrow_icon_url: undefined,
  title_i18n: {
    en: "Frequently asked questions",
    ar: "الأسئلة الأكثر شيوعاً",
    ku: "پرسیارە باوەکان",
  },
  sub_i18n: {
    en: "Answers to the questions our team hears the most.",
    ar: "أجوبة أكثر الأسئلة اللي توصلنا",
    ku: "وەڵامی ئەو پرسیارانەی زۆر پێمان دەگەن",
  },
  row_icon_url: undefined,
  // The questions in the shopper's own words, as the templates ask them.
  items: [
    {
      q_i18n: {
        en: "Can I pay on delivery?",
        ar: "أكدر أدفع عند الاستلام؟",
        ku: "دەتوانم لە کاتی وەرگرتن پارە بدەم؟",
      },
      a_i18n: {
        en: "Yes — cash on delivery is available across all of Iraq.",
        ar: "إي، تدفع نقداً للمندوب لما يوصلك الطلب، بكل محافظات العراق.",
        ku: "بەڵێ، لە هەموو پارێزگاکانی عێراق، کاتێک داواکارییەکەت گەیشت بە کاش پارە بە گەیەنەر دەدەیت.",
      },
    },
    {
      q_i18n: {
        en: "How long does shipping take?",
        ar: "شكد يطول التوصيل؟",
        ku: "گەیاندن چەند دەخایەنێت؟",
      },
      // The store answers from the delivery times the shop set, and
      // leaves the question out until it sets one.
      a_i18n: {},
    },
    {
      q_i18n: {
        en: "Can I exchange or return my order?",
        ar: "أكدر أبدّل أو أرجّع الطلب؟",
        ku: "دەتوانم داواکارییەکەم بگۆڕمەوە یان بیگەڕێنمەوە؟",
      },
      // The store answers from its settings (returnsLine): the return
      // window the shop set, else what the shopper can do without one.
      a_i18n: {},
    },
  ],
  contact: {
    icon_url: undefined,
    title_i18n: { en: "Have a question?", ar: "عندك سؤال؟", ku: "پرسیارت هەیە؟" },
    sub_i18n: {
      en: "Send us your question on WhatsApp",
      ar: "اكتبلنا سؤالك على واتساب",
      ku: "پرسیارەکەت لە واتسئاپ بۆمان بنووسە",
    },
    // One name for messaging the shop (COPY_ACTIONS.whatsapp): the product
    // FAQ's contact row says the same.
    cta_label_i18n: FAQ_STRINGS.whatsapp,
    whatsapp_number: "",
  },
};

/** Soft-fallback card shadow — the brand kit's `--bk-shadow-card` wins. */
const CARD_SHADOW =
  "var(--bk-shadow-card, 0 16px 40px -20px rgb(26 26 26 / 0.18))";

/** The ledger's rule: ink at low opacity, so it tracks the brand kit. */
const HAIRLINE = "color-mix(in srgb, var(--bk-ink, #1a1a1a) 12%, transparent)";


function FaqContactSplit({
  props,
  ctx,
}: {
  props: Props;
  ctx: SectionRenderContext;
}) {
  const locale = ctx.runtime.locale;
  // One `name` per section instance so two FAQ blocks on a page don't
  // collapse each other's rows.
  const groupName = `faq-${useId()}`;

  const eyebrow = resolveI18n(props.eyebrow_i18n, locale);
  const title = resolveI18n(props.title_i18n, locale);
  const sub = resolveI18n(props.sub_i18n, locale);
  const contactTitle = resolveI18n(props.contact.title_i18n, locale);
  const contactSub = resolveI18n(props.contact.sub_i18n, locale);
  const ctaLabel = resolveI18n(props.contact.cta_label_i18n, locale);

  // Explicit per-section number wins when plausible; otherwise fall back
  // to the store-wide tenant WhatsApp contact (same resolver as every
  // other WhatsApp CTA). No usable number → no button.
  const waNumber = resolveTenantWhatsapp(
    ctx.tenant,
    props.contact.whatsapp_number,
  );
  const waHref = waNumber ? `https://wa.me/${whatsappDigits(waNumber)}` : null;

  if (!props.items.length) return null;

  // Rows keep their item's stored index: it names the fields inline
  // editing writes back.
  const rows = shownFaqItems(props.items, promiseSettingsOf(ctx.tenant), locale).map(({ i, question, answer }) => ({
    i,
    question,
    answer: answer.text,
    answerOwn: answer.own,
  }));
  // On /faq and /contact this section leads the page and owns its h1.
  const headingAs =
    ctx.runtime.page_id === "faq" || ctx.runtime.page_id === "contact"
      ? "h1"
      : "h2";

  if (props.product_faq) {
    const product = ctx.product;
    const dial = parseStoreContact(ctx.tenant.store_config_v2?.commerce?.contact)?.call_number;
    const ask = product ? fs("askAbout", locale, { product: displayNameOf(product) }) : "";
    const contactRow: ContactRowData | null =
      props.contact_style === "row" && (dial || waNumber)
        ? {
            title: contactTitle,
            sub: contactSub,
            callHref: dial ? `tel:+${whatsappDigits(dial)}` : null,
            whatsappHref: waNumber
              ? `https://wa.me/${whatsappDigits(waNumber)}${ask ? `?text=${encodeURIComponent(ask)}` : ""}`
              : null,
          }
        : null;
    return (
      <FaqProductView
        title={resolveI18n(props.product_faq.title_i18n, locale) || title}
        chapter={props.heading_style === "chapter"}
        groupName={groupName}
        rows={resolveProductFaq(props.product_faq, product, locale)}
        locale={locale}
        orderJump={Boolean(product)}
        contactRow={contactRow}
        whatsappCard={
          props.contact_style !== "row" && waHref && ctaLabel
            ? { title: contactTitle, sub: contactSub, ctaLabel, href: waHref }
            : null
        }
      />
    );
  }

  if (!rows.length) return null;

  if (props.compact) {
    return (
      <FaqContactCompact
        title={title}
        sub={sub}
        column={props.column === true ? narrowColumnClass(ctx.runtime) : undefined}
        headingAs={headingAs}
        groupName={groupName}
        rows={rows}
        contact={
          waHref && ctaLabel
            ? { title: contactTitle, sub: contactSub, ctaLabel, href: waHref }
            : null
        }
        locale={locale}
        chapter={props.heading_style === "chapter"}
      />
    );
  }

  const ledger = props.layout === "ledger";
  // The card offers the shop's WhatsApp, so it shows only with a number
  // to answer on, as in the compact layout: its title and sub over no
  // button would send the shopper to a chat the shop does not have.
  const card = waHref && ctaLabel ? { href: waHref, label: ctaLabel } : null;

  return (
    <Section>
      <CenteredSectionHeader
        eyebrow={
          eyebrow ? (
            <>
              {props.eyebrow_icon_url && (
                <Image
                  src={props.eyebrow_icon_url}
                  alt=""
                  width={16}
                  height={16}
                  unoptimized
                  className="h-4 w-4 object-contain"
                />
              )}
              {eyebrow}
            </>
          ) : undefined
        }
        glyph={props.eyebrow_icon_url ? "none" : "sparkle"}
        as={headingAs}
        title={title}
        subtitle={sub}
        eyebrowField="eyebrow_i18n"
        titleField="title_i18n"
        subtitleField="sub_i18n"
      />

      {/* 60/40 split on desktop, stacked on mobile; without the card the
          questions keep one readable column. */}
      <div
        className={cn(
          "mx-auto grid",
          card ? "max-w-5xl" : "max-w-3xl",
          "grid-cols-1 items-start gap-bk-md",
          card && "lg:grid-cols-5 lg:gap-bk-lg",
        )}
      >
        {/* Accordion column. */}
        <div
          className={cn(!ledger && "space-y-bk-sm", card && "lg:col-span-3")}
          style={ledger ? { borderBottom: `1px solid ${HAIRLINE}` } : undefined}
        >
          {rows.map(({ i, question: q, answer: a, answerOwn }, row) => {
            const answerField = answerOwn ? `items[${i}].a_i18n` : undefined;
            if (ledger) {
              return (
                <details
                  key={`${i}-${q}`}
                  name={groupName}
                  open={row === 0}
                  className="group"
                  style={{ borderTop: `1px solid ${HAIRLINE}` }}
                >
                  <summary className="flex w-full cursor-pointer list-none items-baseline gap-4 py-5 text-start [&::-webkit-details-marker]:hidden">
                    {/* The rule grows when the row opens: the only moving
                        part, and it marks which row you are reading. */}
                    <span
                      aria-hidden="true"
                      className="mt-[0.6em] h-0.5 w-5 shrink-0 transition-[width] duration-200 group-open:w-9 motion-reduce:transition-none"
                      style={{ backgroundColor: "var(--bk-accent, #ffd84a)" }}
                    />
                    <span
                      data-i18n-field={`items[${i}].q_i18n`}
                      className="flex-1 font-display text-[1.0625rem] font-bold leading-snug text-balance sm:text-xl"
                      style={{
                        color: "var(--bk-ink, #1a1a1a)",
                        fontFamily: "var(--bk-font-display, inherit)",
                      }}
                    >
                      {q}
                    </span>
                    <MaterialIcon
                      name="expand_more"
                      className="shrink-0 text-xl transition-transform duration-200 motion-reduce:transition-none group-open:rotate-180"
                    />
                  </summary>
                  {/* Indented to the question's text column, and held to a
                      readable measure instead of the full 60% column. */}
                  <div
                    data-i18n-field={answerField}
                    className="max-w-[62ch] pb-6 ps-9 font-body text-sm leading-relaxed text-pretty sm:text-base"
                    style={{
                      color: "var(--bk-ink-soft, rgb(26 26 26 / 0.65))",
                      fontFamily: "var(--bk-font-body, inherit)",
                    }}
                  >
                    {a}
                  </div>
                </details>
              );
            }
            return (
              <details
                key={`${i}-${q}`}
                name={groupName}
                open={row === 0}
                className="group overflow-hidden"
                style={{
                  backgroundColor: "var(--bk-surface, #ffffff)",
                  borderRadius: "var(--bk-radius-card, 1rem)",
                  boxShadow: CARD_SHADOW,
                }}
              >
                <summary className="flex w-full cursor-pointer list-none items-center gap-3 px-5 py-4 text-start transition-opacity duration-bk-fast motion-reduce:transition-none active:opacity-70 [&::-webkit-details-marker]:hidden">
                  {props.row_icon_url ? (
                    <Image
                      src={props.row_icon_url}
                      alt=""
                      width={20}
                      height={20}
                      unoptimized
                      className="h-5 w-5 shrink-0 object-contain"
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="h-5 w-1.5 shrink-0 rounded-full"
                      style={{
                        backgroundColor: "var(--bk-accent, #ffd84a)",
                      }}
                    />
                  )}
                  <span
                    data-i18n-field={`items[${i}].q_i18n`}
                    className="flex-1 font-display text-base font-bold leading-tight text-balance"
                    style={{
                      color: "var(--bk-ink, #1a1a1a)",
                      fontFamily: "var(--bk-font-display, inherit)",
                    }}
                  >
                    {q}
                  </span>
                  <MaterialIcon
                    name="expand_more"
                    className="shrink-0 text-xl transition-transform duration-bk-base motion-reduce:transition-none group-open:rotate-180"
                  />
                </summary>
                <div
                  data-i18n-field={answerField}
                  className="px-5 pb-5 font-body text-sm leading-relaxed text-pretty sm:text-base"
                  style={{
                    color: "var(--bk-ink-soft, rgb(26 26 26 / 0.65))",
                    fontFamily: "var(--bk-font-body, inherit)",
                  }}
                >
                  {a}
                </div>
              </details>
            );
          })}
        </div>

        {/* Contact card column. */}
        {card && (
          <div
            className={
              ledger
                ? "lg:col-span-2 lg:sticky lg:top-24"
                : "pt-5 lg:col-span-2 lg:sticky lg:top-24"
            }
          >
            <div
              className={
                ledger
                  ? "relative flex flex-col items-start gap-3 px-6 pb-8 pt-8 text-start"
                  : "relative flex flex-col items-center gap-3 px-6 pb-8 pt-10 text-center"
              }
              style={
                ledger
                  ? {
                      // Flush with the ledger: a tinted panel under a rule,
                      // not a plate floating over the page.
                      backgroundColor:
                        "color-mix(in srgb, var(--bk-accent, #ffd84a) 8%, var(--bk-surface-alt, #faf7f0))",
                      borderRadius: "var(--bk-radius-card, 1.25rem)",
                      borderTop: "2px solid var(--bk-accent, #ffd84a)",
                    }
                  : {
                      backgroundColor: "var(--bk-surface, #ffffff)",
                      borderRadius: "var(--bk-radius-card, 1.25rem)",
                      boxShadow: CARD_SHADOW,
                    }
              }
            >
              {/* CSS "pin" hanging over the card's top edge — the cards
                  layout's one piece of whimsy. The ledger carries a rule
                  instead, so nothing overhangs the list's left edge. */}
              {!ledger && (
                <span
                  aria-hidden="true"
                  className="absolute -top-4 left-1/2 h-10 w-4 -translate-x-1/2 rounded-full"
                  style={{ backgroundColor: "var(--bk-accent, #ffd84a)" }}
                />
              )}
              {props.contact.icon_url && (
                <Image
                  src={props.contact.icon_url}
                  alt=""
                  width={40}
                  height={40}
                  unoptimized
                  className="h-10 w-10 object-contain"
                />
              )}
              {contactTitle && (
                <h3
                  // Straight under the page's h1 on /faq and /contact. The level
                  // changes, not the tag: a look may dress h2 and h3 differently.
                  aria-level={headingAs === "h1" ? 2 : undefined}
                  data-i18n-field="contact.title_i18n"
                  className="font-display text-bk-h3 font-black text-balance"
                  style={{
                    color: "var(--bk-ink, #1a1a1a)",
                    fontFamily: "var(--bk-font-display, inherit)",
                  }}
                >
                  {contactTitle}
                </h3>
              )}
              {contactSub && (
                <p
                  data-i18n-field="contact.sub_i18n"
                  className="font-body text-sm leading-relaxed text-pretty sm:text-base"
                  style={{
                    color: "var(--bk-ink-soft, rgb(26 26 26 / 0.65))",
                    fontFamily: "var(--bk-font-body, inherit)",
                  }}
                >
                  {contactSub}
                </p>
              )}
              <WhatsAppButton
                href={card.href}
                tone="solid"
                className="mt-2"
                data-i18n-field="contact.cta_label_i18n"
              >
                {card.label}
              </WhatsAppButton>
            </div>
          </div>
        )}
      </div>
    </Section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "faq_contact_split",
  category: "content",
  name: { en: "FAQ + contact split", ar: "أسئلة شائعة مع بطاقة تواصل" },
  description: {
    en: "Two-column FAQ accordion beside a WhatsApp contact card.",
    ar: "عمودين: أسئلة شائعة تنفتح وتنسد، ويمها بطاقة تواصل واتساب.",
  },
  thumbnail: "/sections/faq_contact_split.svg",
  valid_on: ["home", "faq", "about", "product", "contact"],
  schema,
  defaultProps,
  render: FaqContactSplit,
  withCurrentCopy: withPromiseCopy<Props>("faq_contact_split"),
  promiseFields: { "items[].a_i18n": { kind: "answer", question: "q_i18n" } },
};

registerSection(definition);
export default definition;
