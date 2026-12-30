// =====================================================================
// <RenderSection /> + <RenderPage />
// =====================================================================
// Bridges store-config-v2 instances and the section registry. The
// resolver in `@scheniders/shared` applies variants to produce a flat
// props object, then we validate that object against the section's Zod
// schema. Failures degrade silently in production (so a misconfigured
// instance never blows up the storefront) and log a warning in dev.
//
// This module has NO "use client" directive on purpose: on the storefront
// it runs as a server component, so lookup + resolve + validate happen on
// the server and the 30-odd server-safe sections render there too — none
// of that code ships to the browser. The interactive sections keep their
// own "use client" component modules (`*.client.tsx`); a server component
// rendering a client component is the normal RSC boundary. The same module
// also works when imported from a client component (the editor's live
// preview): it uses nothing server-only (no `next/headers`, no
// `server-only`, no async components).
//
// Registry population is the barrel's job (`index.ts` imports every
// section definition). Import `RenderPage`/`RenderSection` from
// `@scheniders/sections`, not from this file, so the registry your
// module graph sees is populated.
// =====================================================================

import * as React from "react";
import { isSectionEnabled, resolveSection } from "@scheniders/shared";
import type {
  LocaleCode,
  PageConfig,
  RuntimeContext,
  SectionInstance,
} from "@scheniders/shared";
import { sayAll, sayShipped, speaker, type Voice } from "@scheniders/shared/voice";
import { getSection } from "./_registry";
import { isAutoSection } from "./default-pages";
import { EAGER_SECTION_COUNT, LazySection } from "./_lazy-section";
import { parseSectionProps } from "./_parse-props";
import { reportSectionDrop } from "./_report";
import { SectionErrorBoundary } from "./_section-error-boundary";
import type { AnySectionDefinition, SectionRenderContext } from "./_types";

interface RenderSectionProps {
  instance: SectionInstance;
  runtime: RuntimeContext;
  renderCtx: Omit<SectionRenderContext, "runtime">;
  /** The store shows this section on a page the merchant left empty
   *  (withDefaultSections); it is not in the page config. Its wrapper then
   *  carries no `data-section-id`, the hook the editor preview selects,
   *  inline-edits, moves and deletes sections by: none of those has a
   *  section in the config to change, so the editor would drop them. */
  standIn?: boolean;
  /** Keeps the place of a section that draws nothing, on the editor's canvas
   *  (NEEDS_FILLING). It sits beside whatever the section draws, and shows
   *  itself only when that is nothing (`:only-child`). */
  whenEmpty?: React.ComponentType<{ type: string; locale: LocaleCode }>;
  /** Where RenderPage puts the section: on the page's first screens
   *  ("eager") or below them ("lazy"); it decides the box around the
   *  section. The header, the footer and the editor's preview draw their
   *  sections with no box. */
  place?: "eager" | "lazy";
}

/** An instance's props as its section takes them. A store keeps the copy it was
 *  seeded with: text still exactly as the platform once shipped it reads as
 *  today's words, the merchant's own as stored (the section's withCurrentCopy).
 *  The editor's form and the template upgrade planner read a stored base the
 *  same way. In a shop whose look has a voice, a section the store or the
 *  merchant put on the page with its own words says them in it. */
function readProps(def: AnySectionDefinition, instance: SectionInstance, runtime: RuntimeContext, voice?: Voice) {
  const resolved = resolveSection<Record<string, unknown>>(instance, runtime);
  const words = def.withCurrentCopy ? def.withCurrentCopy(resolved) : resolved;
  if (!voice) return parseSectionProps(def.schema, words);
  const say = speaker(voice);
  return parseSectionProps(def.schema, isAutoSection(instance) ? sayAll(words, say) : sayShipped(words, def.defaultProps, say));
}

/** The site header or a search bar that travels with the page. */
const STICKY_CHROME: React.CSSProperties = { position: "sticky", top: 0, zIndex: 40 };

function RenderSectionImpl({
  instance,
  runtime,
  renderCtx,
  standIn = false,
  whenEmpty: WhenEmpty,
  place,
}: RenderSectionProps) {
  const def = getSection(instance.type);
  if (!def) {
    reportSectionDrop("unknown_type", instance.type);
    return null;
  }

  const parsed = readProps(def, instance, runtime, renderCtx.voice);
  if (!parsed.success) {
    reportSectionDrop("schema_invalid", instance.type, parsed.error.format());
    return null;
  }

  const Render = def.render as React.ComponentType<{
    props: unknown;
    ctx: SectionRenderContext;
  }>;
  // Chrome that anchors to the viewport needs the sticky on the wrapper —
  // see SectionDefinition.stickyWrapper for why the inner element cannot
  // hold it. Everything else keeps the plain relative box.
  const stickyChrome = def.stickyWrapper?.(parsed.data) === true;
  const wrapperStyle: React.CSSProperties = stickyChrome ? { ...STICKY_CHROME } : { position: "relative" };
  if (instance.spacing) {
    if (typeof instance.spacing.top_px === "number") {
      wrapperStyle.marginTop = `${instance.spacing.top_px}px`;
    }
    if (typeof instance.spacing.bottom_px === "number") {
      wrapperStyle.marginBottom = `${instance.spacing.bottom_px}px`;
    }
  }
  const section = (
    <div
      className="schn-section"
      data-section-id={standIn ? undefined : instance.id}
      data-section-stand-in={standIn ? "true" : undefined}
      data-section-type={instance.type}
      data-section-enabled={instance.enabled ? "true" : "false"}
      data-section-overlay={def.overlay ? "true" : undefined}
      data-section-pinned-part={def.pinnedPart ? "true" : undefined}
      data-section-chrome={stickyChrome ? "true" : undefined}
      style={wrapperStyle}
    >
      <SectionErrorBoundary sectionType={instance.type}>
        <Render props={parsed.data} ctx={{ ...renderCtx, runtime }} />
      </SectionErrorBoundary>
      {WhenEmpty && <WhenEmpty type={instance.type} locale={runtime.locale} />}
    </div>
  );
  if (!place) return section;
  // The box RenderPage puts around the section is exactly as tall as the
  // section, so sticky chrome could not travel inside it: the box itself
  // is the sticky one.
  if (stickyChrome) return <div style={STICKY_CHROME}>{section}</div>;
  // Above-fold sections render eagerly so initial paint hits LCP fast.
  // Below-fold sections wrap in a `content-visibility: auto` boundary so the
  // browser can skip their layout/paint cost until they near the viewport.
  // SSR emits the full HTML either way: this is purely a paint-side
  // optimization and keeps SEO crawlers happy.
  // A section that draws something fixed to the screen (a bar, a modal) is
  // never lazy-wrapped: `content-visibility: auto` implies containment, which
  // would turn the wrapper into the containing block for `position: fixed`
  // and pin the bar inside the section's box instead of the viewport.
  if (place === "eager" || def.overlay || def.pinnedPart) return <div>{section}</div>;
  return (
    <LazySection sectionId={instance.id} intrinsicSize={`auto ${estimateSectionHeight(instance.type)}px`}>
      {section}
    </LazySection>
  );
}

/**
 * EC27: memoized for the client-side caller. A re-render of the editor's
 * live preview — one keystroke produces a new `pages` array — would
 * otherwise re-run `resolveSection` + the Zod `safeParse` for EVERY
 * section. With shallow prop memoization, only the section whose
 * `instance` ref actually changed re-runs; unchanged sections (stable
 * `instance`/`runtime`/`renderCtx` refs) skip. On the storefront this runs
 * as a server component, where `memo` is a no-op: each section renders
 * once per request anyway.
 */
export const RenderSection = React.memo(RenderSectionImpl);

/**
 * Pre-render height estimates (px) for `content-visibility` reservation,
 * keyed by section type. Only the FIRST paint uses these — `contain-intrinsic-
 * size: auto` then remembers each section's real height. Rough is fine; the
 * goal is a believable initial scrollbar (no phantom void, no big jump).
 */
const SECTION_INTRINSIC_PX: Record<string, number> = {
  product_grid: 1100,
  search_results_grid: 1100,
  pdp_related_products: 700,
  image_gallery: 620,
  instagram_grid: 620,
  category_grid: 520,
  delivery_promise: 520,
  faq_accordion: 520,
  feature_grid: 480,
  brand_story: 460,
  testimonials_carousel: 440,
  about_block: 440,
  newsletter_inline: 340,
  cta_banner: 320,
  site_footer: 360,
  product_questions: 260,
  ad_products: 300,
  seen_lately: 240,
  trust_strip: 120,
  marquee_strip: 90,
};

function estimateSectionHeight(type: string): number {
  return SECTION_INTRINSIC_PX[type] ?? 600;
}

interface RenderPageProps {
  page: PageConfig;
  runtime: RuntimeContext;
  renderCtx: Omit<SectionRenderContext, "runtime">;
  /** Something of the store's own near the top, that is no block of the page. */
  guest?: React.ReactNode;
  /** How many blocks stand above it. */
  guestAfter?: number;
}

/** The sections of the page this visitor sees. Honours both the `enabled`
 *  flag and the `visibility` rules. EC7: tolerates a malformed `sections`
 *  (non-array) rather than throwing the whole page. */
export function shownSections(page: PageConfig, runtime: RuntimeContext): SectionInstance[] {
  return Array.isArray(page?.sections) ? page.sections.filter((s) => isSectionEnabled(s, runtime)) : [];
}

/** The runtime a page's sections render with: the types of the sections
 *  shown on the page added (`RuntimeContext.page_section_types`), so a
 *  section can tell on the server what sits beside it; the header renders
 *  with it too. The editor's live preview does the same. */
export function pageRuntime(runtime: RuntimeContext, sections: readonly SectionInstance[]): RuntimeContext {
  return { ...runtime, page_section_types: [...new Set(sections.map((s) => s.type))] };
}

/** The context each of a page's sections renders with. Below a section that
 *  says which products it shows, the rest of the page knows them
 *  (`SectionRenderContext.shown_above`). Whatever draws a page's sections one
 *  by one, or reads what they draw, takes their contexts from here. */
export function pageContexts(
  sections: readonly SectionInstance[],
  runtime: RuntimeContext,
  renderCtx: Omit<SectionRenderContext, "runtime">,
): Omit<SectionRenderContext, "runtime">[] {
  let ctx = renderCtx;
  return sections.map((instance) => {
    const own = ctx;
    const shown = shownBy(instance, runtime, own);
    if (shown.length > 0) ctx = { ...renderCtx, shown_above: new Set([...(own.shown_above ?? []), ...shown]) };
    return own;
  });
}

function shownBy(instance: SectionInstance, runtime: RuntimeContext, renderCtx: Omit<SectionRenderContext, "runtime">): readonly string[] {
  const def = getSection(instance.type);
  if (!def?.shows) return [];
  const parsed = readProps(def, instance, runtime);
  return parsed.success ? def.shows(parsed.data, { ...renderCtx, runtime }) : [];
}

export function RenderPage({ page, runtime, renderCtx, guest, guestAfter = 0 }: RenderPageProps) {
  const visible = shownSections(page, runtime);
  // Each section learns what else is on the page (see RuntimeContext).
  const sectionRuntime = pageRuntime(runtime, visible);
  const contexts = pageContexts(visible, sectionRuntime, renderCtx);
  return (
    <>
      {visible.map((s, idx) => (
        <React.Fragment key={s.id}>
          {idx === guestAfter ? guest : null}
          <RenderSection instance={s} runtime={sectionRuntime} renderCtx={contexts[idx]} place={idx < EAGER_SECTION_COUNT ? "eager" : "lazy"} />
        </React.Fragment>
      ))}
      {visible.length <= guestAfter ? guest : null}
    </>
  );
}
