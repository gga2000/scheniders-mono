// =====================================================================
// Section — site_header  (global)
// =====================================================================
// Persistent storefront header in the Candy Bento lockup: a circular
// bento menu/back button, a centered butter "logo chip" wordmark, and a
// mint cart pill with a live item count. Lives in globals.header and
// ships by default on every V2 page (see StorefrontGlobals). On sub-pages
// the left control becomes a circular back button; on the home page it is
// the menu toggle that opens the mobile category/nav drawer.
//
// The header also owns the language switcher (P1-6): a segmented control
// in the desktop bar and a row in the mobile menu sheet, fed by the
// store's `enabled_locales` (read off the tenant in ctx) and the runtime
// locale. Single-locale stores render no switcher.
// =====================================================================

import { z } from "zod";
import { i18nStringSchema, i18nStringOptional } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import { SiteHeaderRender } from "./site_header.client";
import { buildDrawerCategories, DRAWER_CATEGORY_LIMIT, drawerRows } from "./site_header.drawer-data";
import { toClientContext } from "./helpers/client-context";
import { headerOverHero, lookHeader, menuCategories } from "./looks";

const navLinkSchema = z.object({
  label_i18n: i18nStringSchema,
  href: z.string(),
});

const schema = z.object({
  /** Header lockup: "bento" = classic Candy Bento bar (default, unchanged
   *  for existing stores); "floating_pill" = fully-rounded surface pill
   *  floating with a margin from the page edges. */
  layout: z.enum(["bento", "floating_pill"]).optional(),
  /** Override the store name shown as the wordmark (defaults to business_name). */
  wordmark_i18n: i18nStringOptional,
  /** "pill" = butter logo chip (default); "plain" = square + wordmark. */
  wordmark_style: z.enum(["pill", "plain"]).optional(),
  /** Logo image for the floating_pill lockup (falls back to tenant branding). */
  logo_image_url: z.string().describe("image").optional(),
  nav_links: z.array(navLinkSchema),
  show_search: z.boolean(),
  show_cart: z.boolean(),
  /** Stick to the top of the viewport on scroll. */
  sticky: z.boolean(),
  /** floating_pill only. "overlay" = the header takes no space and floats
   *  as two glass chips (menu, wordmark) over a page whose first section
   *  is a full-bleed hero, turning solid once the hero scrolls away. Pages
   *  without a hero mark render it solid. Absent = "solid" (unchanged). */
  surface: z.enum(["solid", "overlay"]).optional().catch(undefined),
  /** overlay surface only: a glass cart chip — the bag and the live item
   *  count — beside the menu chip, linking to the cart; the count pops when
   *  the shopper adds something. Needs show_cart too. Absent = no cart chip
   *  (the overlay never had one), byte-identical. */
  overlay_cart: z.boolean().optional().catch(undefined),
  /** floating_pill solid only: a small «اسألنا» pill that opens the store's
   *  WhatsApp with a question typed in (the product's name on a product
   *  page). Shown only when the store has a WhatsApp number. Absent = no
   *  pill, byte-identical. */
  ask_label_i18n: i18nStringOptional.catch(undefined),
  /** floating_pill (solid) only: a small chip at the inline-start edge, e.g.
   *  «الدفع عند الاستلام» on a one-product page that has no menu, search or
   *  cart. Empty = no chip (unchanged). */
  badge_i18n: i18nStringOptional.catch(undefined),
  /** A store template's own drawing of this section (looks/). Set by the
   *  template; an unknown id draws the section's own layout. */
  look_id: z.string().optional().catch(undefined),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  wordmark_style: "pill",
  nav_links: [
    { label_i18n: { ar: "الرئيسية", en: "Home", ku: "سەرەکی" }, href: "/" },
    { label_i18n: { ar: "المنتجات", en: "Shop", ku: "بەرهەمەکان" }, href: "/products" },
    { label_i18n: { ar: "تتبّع الطلب", en: "Track order", ku: "شوێنکەوتنی داواکاری" }, href: "/track" },
  ],
  show_search: true,
  show_cart: true,
  sticky: true,
};

/** Server half of the render: the overlay header's drawer lists categories
 *  with a photo and a count, read off the catalogue here so that only those
 *  few rows (never the product records) reach the browser. */
function SiteHeader({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const Look = lookHeader(props.look_id);
  if (Look) {
    // Every page loads its own products; a menu built from those would list
    // the categories on the home page and none on a product's.
    const covers = ctx.category_covers;
    const limit = menuCategories(props.look_id) ?? DRAWER_CATEGORY_LIMIT;
    return (
      <Look
        props={props}
        ctx={toClientContext(ctx)}
        overHero={ctx.runtime.page_id === "home" && headerOverHero(props, ctx.runtime.page_section_types)}
        categories={
          covers
            ? drawerRows(ctx.categories, (id) => covers[id], limit)
            : buildDrawerCategories(ctx.categories, ctx.products, ctx.category_product_ids, limit)
        }
      />
    );
  }
  const overlay = (props.layout ?? "bento") === "floating_pill" && props.surface === "overlay";
  const drawerCategories = overlay
    ? buildDrawerCategories(ctx.categories, ctx.products, ctx.category_product_ids)
    : [];
  return (
    <SiteHeaderRender props={props} ctx={toClientContext(ctx)} drawerCategories={drawerCategories} />
  );
}

const definition: SectionDefinition<Props> = {
  type: "site_header",
  category: "page",
  name: { en: "Site header", ar: "ترويسة المتجر" },
  description: {
    en: "Persistent header: logo / store name, nav, search and cart.",
    ar: "ترويسة ثابتة: الشعار أو اسم المتجر، التنقّل، البحث والسلة.",
  },
  thumbnail: "/sections/site_header.svg",
  // Global section — lives in globals.header, never placed on a page.
  valid_on: [],
  schema,
  defaultProps,
  // The wrapper carries the sticky, not the <header> inside it: a sticky
  // element cannot travel outside its parent's box, and that box is exactly
  // the header's own height.
  stickyWrapper: (props) => props.sticky === true,
  render: SiteHeader,
};

registerSection(definition);
export default definition;
