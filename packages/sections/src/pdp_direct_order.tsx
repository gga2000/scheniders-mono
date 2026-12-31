// =====================================================================
// Section — pdp_direct_order
// =====================================================================
// LightFunnels-style inline COD order form for product pages — a
// single-product checkout embedded directly in the PDP (the classic
// Iraqi funnel "buy box"):
//   • rating chip + product title + price row (sale + struck compare +
//     % chip)
//   • step 01 — delivery details (name, phone, alt phone, governorate,
//     address) with visible labels, trailing icons and inline errors
//   • step 02 — quantity stepper
//   • highlighted Cash-on-Delivery payment card
//   • total row (incl. per-governorate delivery fee) + big primary
//     submit + WhatsApp order alternative
//   • stock urgency line, optional description block, trust chips
//
// Submits to the SAME `/api/checkout/orders` endpoint as the
// `checkout_form` section, with an identical payload shape — the only
// differences are that `items` is a single line built from `ctx.product`
// + the chosen quantity instead of the cart store, and the optional
// structured `alt_phone`. Validation, labels, governorate placeholder and
// the 422 self-heal mirror checkout_form so both COD forms behave alike.
// Success behaves exactly like checkout_form: stash the recap in
// sessionStorage, fire the Purchase pixel, redirect to `/checkout/success`.
// =====================================================================

import { z } from "zod";
import { i18nStringSchema, i18nStringOptional } from "./_schema";
import { withPromiseCopy } from "./helpers/promise-copy";
import { registerSection } from "./_registry";
import type { SectionDefinition } from "./_types";
import { PdpDirectOrderRender } from "./pdp_direct_order.lazy";
import { withClientContext } from "./helpers/client-context";
import { COUNTDOWN_MODES } from "./helpers/countdown";

import { DEFAULT_DECK_ROTATE_MS, DEFAULT_URGENCY_MAX_STOCK } from "./pdp_constants";
export { DEFAULT_DECK_ROTATE_MS, DEFAULT_URGENCY_MAX_STOCK };
const DEFAULT_MAX_QTY = 10;

/** Payment methods a merchant can announce as "coming soon" in the express
 *  layout. Shown as non-selectable chips — the order still posts
 *  `payment_method: "cod"`. */
export const SOON_PAYMENT_METHODS = ["qi_card", "zain_cash"] as const;

const schema = z.object({
  /** Optional social-proof chip above the title. A `{count}` token in the
   *  text is replaced with the product's REAL approved-review count, and the
   *  star row beside it renders the real average rating. The chip only
   *  renders when the product has at least one approved review — it never
   *  fabricates a claim. */
  rating_chip_i18n: i18nStringOptional,
  show_price_row: z.boolean(),
  /** Step 01 heading. */
  form_title_i18n: i18nStringSchema,
  /** Step 02 heading. */
  qty_title_i18n: i18nStringSchema,
  payment_title_i18n: i18nStringSchema,
  submit_label_i18n: i18nStringSchema,
  whatsapp_label_i18n: i18nStringSchema,
  show_whatsapp: z.boolean(),
  /** Urgency line under the CTAs. A `{count}` token is replaced with the
   *  LIVE remaining stock; when the token is present but stock is not
   *  positive, the line is hidden (never claims fake scarcity). */
  stock_urgency_i18n: i18nStringOptional,
  /** Render `product.description` below the form. */
  show_description: z.boolean(),
  /** Upper bound for the quantity stepper (live stock still caps it). An
   *  out-of-range editor value (0, 25…) falls back to 10 instead of
   *  dropping the whole buy box. */
  max_qty: z.number().int().min(1).max(20).catch(DEFAULT_MAX_QTY),
  /** The `{count}` urgency line only renders while remaining stock is at
   *  or below this number — "hurry, only 51 left" is the opposite of
   *  urgency. `0` never shows it. Omitted = 10. */
  urgency_max_stock: z.number().int().min(0).max(1000).optional(),
  /** Funnel layout: render the product image as a sticky column beside the
   *  order card on large screens (the classic two-column funnel PDP). When
   *  the product carries `gallery_urls` photos, the column becomes a real
   *  gallery: main image + tappable thumbnail strip.
   *  Off by default so existing single-column stacks are unchanged. */
  show_gallery: z.boolean().optional(),
  /** Per-product promo notice chip under the price row, sourced from the
   *  product's short_description (dynamic — hidden when the merchant sets
   *  none). Defaults on. */
  show_notice: z.boolean().optional(),
  /** Heading over the per-product feature cards (products.feature_cards);
   *  the block only renders for products that carry cards. Neutral by
   *  default — vertical-specific copy ("what makes this scent special?")
   *  belongs to the template, not the section. */
  feature_cards_title_i18n: i18nStringOptional,
  /** Express layout: heading over the description when the product names
   *  none of its own. Absent = «عن العطر», the perfume store's. */
  description_title_i18n: i18nStringOptional.catch(undefined),
  /** One reassurance line under the submit CTA (e.g. "open and try it
   *  before you pay"). Empty = hidden. */
  reassurance_i18n: i18nStringOptional,
  /** Delivery promise shown inside the COD card (e.g. "delivered within
   *  24–48 h"). A merchant commitment, so empty = hidden. */
  delivery_sla_i18n: i18nStringOptional,
  /** Trust chips under the card. Merchant-editable — "original products" /
   *  "quality guarantee" are business claims the section must not force on
   *  every tenant. Icon is a Material Symbols name. */
  trust_chips: z
    .array(
      z.object({
        icon: z.string(),
        label_i18n: i18nStringSchema,
      }),
    )
    .max(6)
    .optional(),

  // ── Express layout (opt-in) ─────────────────────────────────────────
  // Every field below is optional and `.catch`-guarded: a malformed stored
  // value degrades to the classic layout (or drops one element) instead of
  // failing the parse, which would silently remove the whole buy box.
  /** "express" = the compact first-screen funnel (hero stage, identity
   *  label, price plate, offer clock, progressive form). Absent/"classic" =
   *  the classic layout, byte-identical for every existing config. */
  layout: z.enum(["classic", "express"]).optional().catch(undefined),
  /** Express: the product's real price breaks as big tappable cards above
   *  the form (pieces, price each, total, saving), instead of only the
   *  stepper. Reads `price_tiers` through the same ladder the checkout
   *  re-derives prices with; renders nothing when the product has none. */
  offer_cards: z.boolean().optional().catch(undefined),
  /** Express: the offer clock strip under the price plate. Renders only
   *  while the product is genuinely discounted. */
  offer_clock: z
    .object({
      mode: z.enum(COUNTDOWN_MODES),
      ends_at: z.string().describe("datetime").optional(),
      duration_minutes: z.number().int().min(1).max(1440).optional(),
      label_i18n: i18nStringSchema,
    })
    .optional()
    .catch(undefined),
  /** Express: payment methods announced as "coming soon" (not selectable). */
  payment_soon: z
    .array(z.enum(SOON_PAYMENT_METHODS))
    .max(SOON_PAYMENT_METHODS.length)
    .optional()
    .catch(undefined),
  /** Express: label beside the struck price (e.g. "price before the
   *  discount"). A merchant claim about the struck price, so empty = none. */
  compare_label_i18n: i18nStringOptional.catch(undefined),
  /** Express: label beside the price the shopper pays. Empty = none. */
  price_label_i18n: i18nStringOptional.catch(undefined),
  /** Express: show the concrete "you save X" amount. Off unless the merchant
   *  confirms the struck prices are real regular prices. */
  show_savings: z.boolean().optional().catch(undefined),
  /** Express: ms each extra photo leads the hero's thumbnail deck. */
  deck_rotate_ms: z.number().int().min(1500).max(20000).optional().catch(undefined),
  /** Express form heading. Empty = the generic chrome heading. */
  express_form_title_i18n: i18nStringOptional.catch(undefined),
  /** Express greeting after the name is entered; `{name}` = first name. */
  greeting_i18n: i18nStringOptional.catch(undefined),
  /** Express address prompt; `{name}` = first name once known. */
  address_prompt_i18n: i18nStringOptional.catch(undefined),
  /** Express: where the trust chips render. "under_cta" = one compact strip
   *  directly under the submit button / reassurance line, and the
   *  bottom-of-section chips block is dropped. Absent = the bottom block,
   *  byte-identical for every existing config. Classic ignores it. */
  trust_chips_placement: z.enum(["bottom", "under_cta"]).optional().catch(undefined),
  /** Express: the floating "scroll down to order" pill shown over the
   *  bottom of the first screen until the shopper first scrolls. On by
   *  default in express (express itself is the opt-in); `false` turns it
   *  off. Classic never renders it. */
  show_scroll_hint: z.boolean().optional().catch(undefined),
  /** Express: the product's name row (name, brand, rating) over the form.
   *  `false` drops it, for a page whose opening already shows the name
   *  (the Rihla look's scroll journey). Absent = shown, as before. */
  show_identity: z.boolean().optional().catch(undefined),
  /** Express: the scroll hint's text. Empty = the generic chrome line. */
  scroll_hint_i18n: i18nStringOptional.catch(undefined),

  // ── Half-filled phone capture (opt-in, both layouts) ─────────────────
  /** When true, a consent line renders under the phone field. Only then is
   *  a valid phone the shopper typed kept as a lead (with the exact line
   *  they saw) if they leave without ordering. Staff see it in the orders
   *  «متروكة» tab. Absent/false = no line and no capture, byte-identical
   *  for every existing config. */
  show_capture_consent: z.boolean().optional().catch(undefined),
  /** The consent line. Empty = the default chrome line
   *  («ممكن نراسلك واتساب بخصوص طلبك»). Editing it changes the
   *  consent_text_version recorded with each new capture. */
  capture_consent_i18n: i18nStringOptional.catch(undefined),
  /** "Who contacts you" line under the submit, in both layouts: the call
   *  number (and, when set, the call hours) from the store's
   *  `commerce.contact`. Hidden when the store has no usable contact
   *  config. Absent = no line, byte-identical for every existing config. */
  show_contact_line: z.boolean().optional().catch(undefined),

  // ── Lower scent area (opt-in, express only) ─────────────────────────
  /** Express: how the per-product feature cards (products.feature_cards)
   *  render. "row" = one compact horizontal snap row — image, name, one
   *  line; a tap shows that card's whole line. Absent/"stack" = the
   *  vertical stack, byte-identical for every existing config. Classic
   *  ignores it. */
  feature_cards_layout: z.enum(["stack", "row"]).optional().catch(undefined),
  /** Express: the «رحلة العطر» block above the feature cards, read from the
   *  product's own merchant-defined attributes (Products → Attributes).
   *  `pyramid_key` names a group_list attribute (its groups are the stages,
   *  e.g. top/heart/base); `chip_keys` name enum or group_list attributes
   *  shown as chip rows (e.g. occasions, season); `note_key` names a text
   *  attribute shown as one plain staying-power line. Nothing is derived
   *  and numeric ranges are never drawn: a product without those values
   *  renders no block. Absent = no block, byte-identical for every
   *  existing config. Classic ignores it. */
  scent_journey: z
    .object({
      pyramid_key: z.string().min(1),
      chip_keys: z.array(z.string().min(1)).max(4).optional(),
      note_key: z.string().min(1).optional(),
      /** Block heading. Empty = the chrome «رحلة العطر». */
      title_i18n: i18nStringOptional,
    })
    .optional()
    .catch(undefined),

  // ── Lower-page redesign (opt-in, express only) ──────────────────────
  // Each one is optional and `.catch`-guarded; absent renders today's
  // markup byte-identically. Classic ignores all of them.
  /** Express: "chapter" renders the lower blocks' headings (about the
   *  scent, the scent journey, the feature cards) as `ChapterHeading`.
   *  Absent/"section" = today's `text-lg` headings. */
  heading_style: z.enum(["section", "chapter"]).optional().catch(undefined),
  /** Express: "summary_link" shows the real rating in the identity row
   *  whenever the product has reviews (no `rating_chip_i18n` needed), as a
   *  link to the reviews summary that never opens the review form.
   *  Absent/"chip" = today's `rating_chip_i18n`-gated tag. */
  identity_rating: z.enum(["chip", "summary_link"]).optional().catch(undefined),
  /** Express: keep yellow fills for the order actions only (D4). The paid
   *  price and the free-delivery words move to ink, and the seal, the
   *  clock digits, dot and bar to the espresso partner colour. */
  color_lock: z.boolean().optional().catch(undefined),
  /** Express: "statement" prints the payment method as plain text
   *  («الدفع: كاش عند الاستلام») with no menu, and `payment_soon` is not
   *  shown. Absent/"menu" = today's tag that opens the methods panel. */
  payment_tag: z.enum(["menu", "statement"]).optional().catch(undefined),
  /** Express: true adds a small button once the form has opened past the
   *  phone, to fold name and address away and keep only the number showing
   *  (and open them again). Absent/false = no button, byte-identical. */
  collapsible_fields: z.boolean().optional().catch(undefined),
  /** Express receipt: an «الوصول المتوقع» row — the Baghdad day an order
   *  placed now arrives, from the shipping config's ETA. No ETA, no row. */
  show_arrival_day: z.boolean().optional().catch(undefined),
  /** Express receipt: a gift that ships with every order («تيستر هدية × 1»),
   *  as one row marked free. Only for a gift the store really sends. */
  receipt_gift_i18n: i18nStringOptional.catch(undefined),
  /** Express: a «191 طلب هذا الأسبوع» pill under the price — the store's
   *  real count of placed orders in the last 7 days (tenant_public_stats).
   *  Hidden below `orders_proof_min` or when the count is stale. */
  orders_proof: z.enum(["week"]).optional().catch(undefined),
  orders_proof_min: z.number().int().min(1).optional().catch(undefined),
  /** Express: "band" replaces the reassurance line, the contact line and
   *  the trust chips with one espresso promise band under the order
   *  status messages (try before you pay, delivery, who calls + save our
   *  number). `trust_chips` stays in config, unrendered. */
  promise_layout: z.enum(["chips", "band"]).optional().catch(undefined),
  /** Express band, row 1: the return line under the reassurance title.
   *  A merchant claim, so empty = no line. */
  return_promise_i18n: i18nStringOptional.catch(undefined),
  /** Express band, row 1: the in-page id of the guarantee terms. Set =
   *  a «الشروط» link to `#{id}`; the merchant sets the same id on the
   *  section that carries the terms. */
  guarantee_anchor_id: z
    .string()
    .regex(/^[a-z][a-z0-9-]{0,40}$/)
    .optional()
    .catch(undefined),
  /** Express: "card" renders the one «بصمة العطر» card (lead line, the
   *  note pyramid with the note photos, facts, a customer's staying-power
   *  quote, the story sheet) in place of «عن العطر», «رحلة العطر» and the
   *  note cards — only together with `scent_card`. Absent/"journey" =
   *  today's blocks. */
  scent_layout: z.enum(["journey", "card"]).optional().catch(undefined),
  /** Express scent card: which product attributes it reads. Nothing is
   *  derived: a meter renders only from a range value the merchant
   *  entered, a chip or note line only from a stored value. */
  scent_card: z
    .object({
      /** group_list attribute whose groups are the pyramid tiers. */
      pyramid_key: z.string().min(1),
      /** enum / group_list attributes shown as chip rows (season, occasions). */
      chip_keys: z.array(z.string().min(1)).max(4).optional(),
      /** text attribute shown as one staying-power line. */
      note_key: z.string().min(1).optional(),
      /** range attributes drawn as segment meters (longevity, sillage). */
      meter_keys: z.array(z.string().min(1)).max(3).optional(),
      /** range attributes drawn as two-ended feel bars («منعش ↔ دافي»).
       *  The ends are the merchant's words; the knob sits at the product's
       *  stored value. A product without the value draws no bar. */
      feel_bars: z
        .array(
          z.object({
            key: z.string().min(1),
            low_i18n: i18nStringSchema,
            high_i18n: i18nStringSchema,
          }),
        )
        .max(4)
        .optional()
        .catch(undefined),
      /** text attribute holding the one-line lead. */
      lead_key: z.string().min(1).optional(),
      /** Words that make a review clause a staying-power quote (folded
       *  substring match). */
      quote_terms: z.array(z.string().min(2)).max(8).optional(),
      /** The source tag beside the meters (e.g. «حسب تجربتنا»). */
      facts_source_i18n: i18nStringOptional,
      /** The merchant's pick of the quote, per product. Shown only while
       *  the review is approved, rated 4★ or more and still contains the
       *  text word for word; otherwise the card picks one itself. */
      quote_picks: z
        .array(
          z.object({
            product_id: z.uuid(),
            review_id: z.string().min(1).max(64),
            text: z.string().min(3).max(200),
          }),
        )
        .max(40)
        .optional()
        .catch(undefined),
      /** Draft-period copy that must not reach published data (spec D9).
       *  Removed on publish day by packages/supabase/go-live/
       *  scheniders-iraq-pdp-redesign.sql. */
      product_copy: z
        .array(
          z.object({
            product_id: z.uuid(),
            lead_i18n: i18nStringOptional,
            story_i18n: i18nStringOptional,
          }),
        )
        .max(40)
        .optional()
        .catch(undefined),
    })
    .optional()
    .catch(undefined),

  // ── Add to cart (opt-in, express only) ──────────────────────────────
  /** Express: a «أضف للسلة» tile between the WhatsApp tile and the submit.
   *  It puts the chosen variant and quantity in the store's cart (the
   *  AddToCart pixel fires, as on pdp_add_to_cart), confirms under the
   *  buttons with a «شوف السلة» link, and never submits the order.
   *  Absent = today's row, byte-identical. Classic ignores it. */
  add_to_cart: z.boolean().optional().catch(undefined),

  // ── Order-button layout (opt-in, express only) ──────────────────────
  /** Express: "dock" puts the order buttons in one espresso capsule (Ali's
   *  concept A «الكبسولة», 2026-10-30): «ثبّت طلبي» as a yellow pill with
   *  an espresso arrow disc, then «أضف للسلة» (with add_to_cart) and
   *  WhatsApp as cream icon-over-label segments; an add slides the
   *  confirmation drawer out from under it. Same submit, same cart tap,
   *  same WhatsApp link. Absent/"row" = today's row, byte-identical.
   *  Classic ignores it. */
  cta_layout: z.enum(["row", "dock"]).optional().catch(undefined),

  // ── Promise and proof (opt-in, express only) ────────────────────────
  /** Express: one promise line under the product name (what the scent
   *  does for the buyer). A merchant claim, so empty = no line. Absent
   *  renders today's identity block byte-identically. */
  tagline_i18n: i18nStringOptional.catch(undefined),
  /** Express: one real customer quote between the receipt and the order
   *  buttons, with where it was said. Merchant-picked words from a real
   *  customer, never written by the store. Absent = today's markup. */
  cta_proof: z
    .object({
      quote_i18n: i18nStringSchema,
      source_i18n: i18nStringOptional,
    })
    .optional()
    .catch(undefined),

  // ── Dated deal (opt-in, express only) ───────────────────────────────
  /** Express: a dated deal (e.g. «عرض نهاية السنة») drawn as one
   *  brand-yellow sale poster in place of the price plate and the offer
   *  clock: the deal's name and tag, the struck and paid prices, a tilted
   *  discount sticker, the saving (with `show_savings`) and an espresso
   *  strip with a days-to-seconds clock to `ends_at`. Draws only while the product is genuinely discounted and
   *  `ends_at` is a real date; once it passes, the page shows today's
   *  plate again. Absent = today's markup, byte-identical. Classic
   *  ignores it. */
  deal_spotlight: z
    .object({
      title_i18n: i18nStringSchema,
      /** Short tag beside the title (e.g. «لحد ٣١ كانون الأول»). Empty = none. */
      tag_i18n: i18nStringOptional,
      ends_at: z.string().describe("datetime"),
      /** Beside the clock. Empty = «العرض يخلص بعد». */
      clock_label_i18n: i18nStringOptional,
      /** Beside the struck price. Empty = «كان». */
      compare_label_i18n: i18nStringOptional,
    })
    .optional()
    .catch(undefined),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  // On unless turned off (render reads `!== false`); listed so the
  // editor shows these switches as on while they are unset. show_gallery
  // is left out: classic reads it as off-when-unset, express as on.
  show_notice: true,
  show_scroll_hint: true,
  show_price_row: true,
  form_title_i18n: {
    en: "Fill in your details below to reserve your order:",
    ar: "حتى نثبّت طلبك، اكتب معلوماتك هنا:",
  },
  qty_title_i18n: { en: "Choose the quantity", ar: "اختار الكمية" },
  payment_title_i18n: { en: "Payment method", ar: "طريقة الدفع" },
  submit_label_i18n: {
    en: "Click here to confirm your order",
    ar: "ثبّت طلبي",
  },
  whatsapp_label_i18n: {
    en: "Click here to order via WhatsApp",
    ar: "اطلب عبر واتساب",
  },
  show_whatsapp: true,
  stock_urgency_i18n: {
    en: "Hurry — only {count} left in stock!",
    ar: "لحّق! باقي {count} بس",
  },
  show_description: true,
  max_qty: DEFAULT_MAX_QTY,
  urgency_max_stock: DEFAULT_URGENCY_MAX_STOCK,
  feature_cards_title_i18n: {
    en: "Product highlights",
    ar: "مميزات المنتج",
  },
  // Cash on delivery only: every order on this form is paid on arrival.
  // Original products, a quality guarantee or a customer service team are
  // the merchant's to claim (helpers/promise-copy reads the chips stores
  // were seeded with as gone).
  trust_chips: [
    {
      icon: "payments",
      label_i18n: { en: "Cash on delivery", ar: "الدفع عند الاستلام" },
    },
  ],
};

const definition: SectionDefinition<Props> = {
  type: "pdp_direct_order",
  anchor: "direct-order",
  category: "page",
  name: { en: "Direct order form", ar: "نموذج الطلب المباشر" },
  description: {
    en: "Funnel-style inline COD order form on the product page: details, quantity, COD, total, submit + WhatsApp.",
    ar: "نموذج طلب مباشر داخل صفحة المنتج: المعلومات، الكمية، الدفع عند الاستلام، الإجمالي، التأكيد + واتساب.",
  },
  thumbnail: "/sections/pdp_direct_order.svg",
  valid_on: ["product"],
  schema,
  defaultProps,
  render: withClientContext(PdpDirectOrderRender),
  withCurrentCopy: withPromiseCopy<Props>("pdp_direct_order"),
  promiseFields: {
    "trust_chips[].label_i18n": { kind: "label" },
    reassurance_i18n: { kind: "door_check_slot" },
    delivery_sla_i18n: { kind: "own_delivery_time" },
  },
  // Classic shows the gallery only when asked; express shows it unless
  // turned off (express-view reads `!== false`).
  unsetReads: (props) => ({ show_gallery: props.layout === "express" }),
};

registerSection(definition);
export default definition;
