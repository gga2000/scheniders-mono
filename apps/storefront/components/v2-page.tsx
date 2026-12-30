import type { ReactNode } from "react";
import { cookies, headers } from "next/headers";
import { RenderPage, pageRuntime, shownSections, toSectionTenant, withFindingSections, withOfferPicture } from "@scheniders/sections";
import { ClipPlayerLoader } from "@scheniders/sections/helpers/clip-player-loader";
import { GroupLayer } from "@scheniders/sections/group-basket/layer";
import { VoiceProvider } from "@scheniders/sections/helpers/voice";
import { resolveTenantWhatsapp } from "@scheniders/sections/helpers/whatsapp";
import { resolveGovernorate } from "@scheniders/shared/governorates";
import {
  assignAbArm,
  evaluateSegments,
  resolveVisitorLocale,
  LOCALE_COOKIE,
  SEEN_COOKIE,
  findingSettings,
  isBookableService,
  listArticleSummaries,
} from "@scheniders/shared";
import { StorefrontGlobals } from "./storefront-globals";
import { headerOverHero } from "@scheniders/sections/looks";
import { EmptyCartOffer } from "./empty-cart-offer.lazy";
import { ExperimentBeacon } from "./experiment-beacon";
import { CartSignal } from "./cart-signal";
import { RoadNotice } from "@scheniders/sections/helpers/road-notice";
import { BlocksBeacon } from "./blocks-beacon";
import { FunnelBeacon } from "./funnel-beacon";
import { PagePlace } from "./page-place";
import { SeenRecorder } from "./seen-recorder";
import { SpeedBeacon } from "./speed-beacon";
import { findingFor } from "@/lib/finding";
import { globalSlotInstance, shopVoice } from "@/lib/global-slots";
import { memberBasket } from "@/lib/group-basket";
import { loadPickedProducts, menuCovers } from "@/lib/page-data";
import { lastOrder } from "@/lib/reorder";
import { speedPageOf } from "@/lib/store-speed";
import { ReorderCard } from "./reorder/reorder-card";
import { SectionReveal } from "./section-reveal";
import { PoweredByFermi } from "./powered-by-fermi";
import { isDraftViewRequest, isQuietViewRequest } from "@/lib/draft-view";
import { FIRST_SEEN_COOKIE, FIRST_VISIT_HEADER } from "@/lib/first-visit";
import type {
  StoreConfigV2,
  PageConfig,
  RuntimeContext,
  SegmentEvalContext,
} from "@scheniders/shared";
import type { SectionRenderContext } from "@scheniders/sections";

const SAYS_ROAD_ITSELF: ReadonlySet<string> = new Set(["checkout", "track"]);
/** Pages with a last step of their own, where a shared basket's bar would stand in its way. */
const OWN_LAST_STEP: ReadonlySet<string> = new Set(["cart", "checkout", "checkout_success", "track"]);

/** Where a customer who comes back starts, or finds nothing in the cart. */
const REORDER_PAGES: ReadonlySet<string> = new Set(["home", "cart", "checkout"]);

/** Renders a v2 page body wrapped by the global promo/header (top) and footer
 *  (bottom). Caller resolves the page via pickV2Page and builds runtime + renderCtx.
 *
 *  This is an async server component so it can read visitor cookies and compute:
 *  - per-visitor A/B arm assignments (assignAbArm)
 *  - audience segment membership (evaluateSegments)
 *
 *  Signals collected from cookies:
 *  - sb_first: first-visit timestamp (proxy-set); the proxy's header says
 *    whether this page is that first visit
 *  - sb_ordered: set on first order — has_ordered_before signal
 *  - sb_src: first-touch traffic source
 *  - sb_cart: cart total + timestamp, written client-side by <CartSignal>
 *  - sb_gov: governorate from last placed order (set by checkout orders route)
 *  - breakpoint: from runtime context
 *
 *  `lead` renders between the header chrome and the page body, with the
 *  locale-resolved runtime — for route-owned content that is not a section
 *  (the catalogue page's h1, the 404 fallback copy). */
export async function V2Page({
  v2,
  page: builtPage,
  runtime,
  renderCtx,
  lead,
}: {
  v2: StoreConfigV2;
  page: PageConfig;
  runtime: RuntimeContext;
  renderCtx: Omit<SectionRenderContext, "runtime">;
  lead?: (runtime: RuntimeContext) => ReactNode;
}) {
  const c = await cookies();
  const page = withOfferPicture(withFindingSections(builtPage, findingSettings(v2.commerce)), v2.commerce?.bundles, runtime.product_id);

  // Read the stable visitor key written by middleware. Falls back to "anon"
  // when the cookie is absent (e.g. bot traffic that bypassed the middleware
  // path, or a direct server render without cookies).
  const visitorKey = c.get("sb_vid")?.value ?? "anon";

  // Compute arm assignments for every running experiment in one pass.
  const abArms: Record<string, string> = {};
  for (const exp of v2.experiments ?? []) {
    const arm = assignAbArm(exp, visitorKey);
    if (arm) abArms[exp.id] = arm;
  }
  // A draft-view session still renders its assigned arm (the merchant sees
  // what a shopper would) but never records an exposure, so previewing does
  // not skew the experiment's results. `renderCtx.tenant` is typed as the
  // sections' tenant, which has no `is_draft_view`, so re-check the same
  // gate `withDraftView` used rather than widening that shared type.
  // The hub's live preview (quiet view) is the merchant too: same silence.
  const quietView = await isQuietViewRequest();
  const draftView = quietView || (await isDraftViewRequest(renderCtx.tenant.id));

  // Build the segment evaluation context from cookies set by the proxy. The
  // first page already reads the sb_first its own answer sets, so the
  // proxy's header says whether the visitor came with it.
  const firstVisit = (await headers()).get(FIRST_VISIT_HEADER) === "1";
  const firstRaw = firstVisit ? undefined : c.get(FIRST_SEEN_COOKIE)?.value;
  const isReturning = Boolean(firstRaw);
  const minutesSinceFirst = firstRaw
    ? Math.max(0, Math.floor((Date.now() - Number(firstRaw)) / 60000))
    : 0;
  const trafficSource = c.get("sb_src")?.value as
    | SegmentEvalContext["traffic_source"]
    | undefined;

  // cart signal (written client-side by <CartSignal>)
  let cartTotal = 0;
  let minutesSinceCart = Number.POSITIVE_INFINITY;
  const cartRaw = c.get("sb_cart")?.value;
  if (cartRaw) {
    try {
      const parsed = JSON.parse(decodeURIComponent(cartRaw)) as {
        total?: number;
        ts?: number;
      };
      if (typeof parsed.total === "number") cartTotal = parsed.total;
      if (typeof parsed.ts === "number")
        minutesSinceCart = Math.max(
          0,
          Math.floor((Date.now() - parsed.ts) / 60000),
        );
    } catch {
      /* malformed cookie — ignore, keep defaults */
    }
  }
  const govRaw = c.get("sb_gov")?.value;

  const segmentCtx: SegmentEvalContext = {
    minutes_since_first_visit: minutesSinceFirst,
    is_returning: isReturning,
    has_ordered_before: Boolean(c.get("sb_ordered")?.value),
    cart_total_iqd: cartTotal,
    minutes_since_cart_activity: minutesSinceCart,
    traffic_source: trafficSource,
    ...(govRaw
      ? { governorate: govRaw as SegmentEvalContext["governorate"] }
      : {}),
    breakpoint: runtime.breakpoint,
  };

  const audienceSegments = evaluateSegments(v2.segments ?? [], segmentCtx);

  // EC13: resolve the locale to actually render for THIS visitor — explicit
  // switcher cookie, else Accept-Language, else the store default — constrained
  // to the store's enabled_locales. The page passed `runtime.locale` (the store
  // default) as the floor. Without this, enabled en/ku content is unreachable.
  const resolvedLocale = resolveVisitorLocale({
    enabledLocales: v2.enabled_locales,
    defaultLocale: v2.default_locale ?? runtime.locale,
    cookieLocale: c.get(LOCALE_COOKIE)?.value,
    acceptLanguage: (await headers()).get("accept-language"),
  });

  // Who the shop's own words speak to, where its look says so.
  const voice = shopVoice(v2.globals, resolvedLocale);

  // Sections only ever see the pruned tenant. `renderCtx.tenant` arrives as
  // the full storefront row (store_config, store_config_v2, draft…); every
  // client section's `ctx` is serialised into the RSC payload, so handing it
  // the whole row would ship the entire page tree to the browser on every
  // request. `toSectionTenant` keeps exactly the fields sections read.
  const pageId = String(runtime.page_id);
  const [finding, category_covers, picked_products, inBasket, last] = await Promise.all([
    findingFor({
      tenantId: renderCtx.tenant.id,
      v2,
      page,
      products: renderCtx.products,
      productId: runtime.product_id,
      seenCookie: c.get(SEEN_COOKIE)?.value,
    }),
    menuCovers(renderCtx.tenant.id, v2),
    renderCtx.picked_products ?? loadPickedProducts(renderCtx.tenant.id, page.sections, renderCtx.products, v2.commerce, renderCtx),
    // Read only for a phone whose cookie names a shared basket.
    quietView ? null : memberBasket(renderCtx.tenant.id),
    // And this one only for a phone that placed an order here.
    quietView || !REORDER_PAGES.has(pageId) || !findingSettings(v2.commerce).reorder ? null : lastOrder({ id: renderCtx.tenant.id, store_config_v2: v2 }),
  ]);
  const sectionCtx: Omit<SectionRenderContext, "runtime"> = {
    ...renderCtx,
    finding,
    category_covers,
    picked_products,
    tenant: toSectionTenant(renderCtx.tenant, v2.brand_kit?.identity),
    // Published guides, resolved once here rather than at each of the ~19
    // routes. Summaries only, for the same reason the tenant is pruned: a
    // guides list must not serialise the section tree of every guide it
    // links to into the payload of the page doing the listing.
    articles: listArticleSummaries(v2.custom_pages, { now: new Date() }),
    ...(voice ? { voice } : {}),
  };

  const { product } = renderCtx;
  const basketBar =
    OWN_LAST_STEP.has(String(runtime.page_id)) || (product && isBookableService(product)) ? null : product ? "add" : "link";

  const { shipping, delivery_promise, road_now } = sectionCtx.tenant.store_config_v2?.commerce ?? {};
  const road = govRaw && road_now ? { shipping, delivery_promise, road_now } : null;

  const enrichedRuntime: RuntimeContext = {
    ...runtime,
    locale: resolvedLocale,
    ab_test_arms: abArms,
    audience_segments: audienceSegments,
    // The remembered governorate (sb_gov cookie, set at checkout) is the only
    // prefill the COD forms use — the select otherwise starts empty so a
    // shopper outside Baghdad can't submit with the wrong fee by default.
    ...(govRaw ? { governorate: govRaw as RuntimeContext["governorate"] } : {}),
  };

  // In a basket with others the next order is that one.
  const again = last && !inBasket && (
    <ReorderCard
      tenant={sectionCtx.tenant}
      last={last}
      governorate={resolveGovernorate(govRaw ?? "")?.code ?? null}
      whatsapp={resolveTenantWhatsapp(renderCtx.tenant)}
      locale={resolvedLocale}
      className={pageId === "home" ? "px-4 pb-3 pt-3.5" : "pt-3.5"}
    />
  );
  const onTop = again && pageId === "home" ? again : null;
  // The header knows what the page shows: it may lie on the page's opening.
  const topRuntime = pageRuntime(enrichedRuntime, shownSections(page, enrichedRuntime));
  const body = (
    <RenderPage
      page={page}
      runtime={enrichedRuntime}
      renderCtx={sectionCtx}
      guest={onTop}
      guestAfter={onTop && headerOverHero(globalSlotInstance(v2.globals, "header")?.base, topRuntime.page_section_types) ? 1 : 0}
    />
  );

  const everything = (
    <>
      <PagePlace />
      <CartSignal />
      {/* Draft view is the merchant, not a shopper: its page views stay out
          of the funnel exactly as its purchases do (checkout route). */}
      {!draftView && (
        <>
          <FunnelBeacon
            tenantId={renderCtx.tenant.id}
            pageId={String(runtime.page_id)}
            productId={runtime.product_id}
          />
          <BlocksBeacon
            tenantId={renderCtx.tenant.id}
            pageId={String(runtime.page_id)}
            blockIds={page.sections.map((s) => s.id)}
          />
          {runtime.product_id ? <SeenRecorder productId={runtime.product_id} /> : null}
          <SpeedBeacon page={speedPageOf(String(runtime.page_id))} />
        </>
      )}
      <SectionReveal />
      {/* A shopper who ordered before is remembered by governorate, so the
          late road is said the moment they arrive. The checkout says it
          under the governorate they pick; the order page on the order. The
          thank-you page may be opened again days later, so it names no day. */}
      {road && !SAYS_ROAD_ITSELF.has(String(runtime.page_id)) ? (
        <RoadNotice settings={road} governorate={govRaw} locale={resolvedLocale} ordered={runtime.page_id === "checkout_success"} bar />
      ) : null}
      {[renderCtx.product, ...renderCtx.products, ...picked_products].some((p) => p?.clip) && <ClipPlayerLoader />}
      {Object.keys(abArms).length > 0 && !draftView && (
        <ExperimentBeacon tenantId={renderCtx.tenant.id} arms={abArms} />
      )}
      <StorefrontGlobals
        globals={v2.globals}
        runtime={topRuntime}
        renderCtx={sectionCtx}
        slots={["promo_bar", "header"]}
      />
      {/* The landmark a screen reader jumps to. `contents`: it draws no box,
          so every section lays out as a direct child of the store root
          (globals.css puts the cart and checkout sections on its grid). */}
      <main id="main" className="contents">
        {lead ? lead(enrichedRuntime) : null}
        {again && !onTop ? <EmptyCartOffer offer={again}>{body}</EmptyCartOffer> : body}
      </main>
      <StorefrontGlobals
        globals={v2.globals}
        runtime={enrichedRuntime}
        renderCtx={sectionCtx}
        slots={["footer"]}
      />
      <PoweredByFermi locale={resolvedLocale} storeSlug={renderCtx.tenant.slug} />
      {/* Sticky bottom bar — fixed-position, so DOM order after the footer is
          fine. Renders only when a tenant configures the slot; page-specific
          sticky CTAs (PDP add-to-cart, category ORDER NOW) live in their own
          sections. */}
      <StorefrontGlobals
        globals={v2.globals}
        runtime={enrichedRuntime}
        renderCtx={sectionCtx}
        slots={["sticky_bottom_bar"]}
      />
      {/* A merchant in draft view tries the store as a shopper does. */}
      {!quietView && (
        <GroupLayer
          served={inBasket}
          tenantId={renderCtx.tenant.id}
          locale={resolvedLocale}
          bar={basketBar}
          product={basketBar === "add" ? product : undefined}
        />
      )}
    </>
  );
  return voice ? <VoiceProvider voice={voice}>{everything}</VoiceProvider> : everything;
}
