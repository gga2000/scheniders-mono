// =====================================================================
// SchneidersPreviewLiveRenderer
// =====================================================================
// Client-side renderer for the `/_preview/[tenant]/[page_id]` route.
// Hydrates with the server-rendered config + runtime, then listens for
// `schn-editor` postMessage updates from the parent (the platform's
// store-builder-v2 editor) and re-renders in place — no iframe reload.
//
// Message contract (inbound from `schn-editor`):
//   { source: "schn-editor", type: "page_config_update", payload: PageConfig }
//   { source: "schn-editor", type: "runtime_update",     payload: RuntimeContext }
//   { source: "schn-editor", type: "commerce_update",    payload: commerce settings }
//   { source: "schn-editor", type: "page_id_change",     next_url: string }
//
// The bridge (`schneiders-preview-bridge.tsx`) also installs a `message`
// listener — both coexist on `window`. Each filters by `data.source` so
// they don't see each other's messages.
//
// Pairs with the editor side in:
//   apps/platform/components/store-builder-v2/editor-shell.tsx
//   apps/platform/hooks/use-iframe-bridge.ts
// =====================================================================

"use client";

import { useEffect, useMemo, useState } from "react";
import { flushSync } from "react-dom";
import { findingSettings, isSectionEnabled, parseFieldPath, readAtPath, setAtPath } from "@scheniders/shared";
import type {
  GlobalSections,
  PageConfig,
  RuntimeContext,
  SectionInstance,
  StoreConfigV2,
} from "@scheniders/shared";
import {
  RenderSection,
  getSection,
  isAutoSection,
  pageContexts,
  pageRuntime,
  withDefaultSections,
  withFindingSections,
  withOfferPicture,
} from "@scheniders/sections";
import type { SectionRenderContext } from "@scheniders/sections";
import { ClipPlayerLoader } from "@scheniders/sections/helpers/clip-player-loader";
import { VoiceProvider } from "@scheniders/sections/helpers/voice";
import { NEEDS_FILLING } from "@scheniders/sections/needs-filling";
import { PreviewUnfilledSection } from "@/components/preview-unfilled-section";
import { isAllowedParentOrigin, isSafePreviewNavUrl } from "@/lib/preview-origin";
import { globalSlotInstance, shopVoice, type GlobalSlot } from "@/lib/global-slots";
import { useEditorPicks } from "@/lib/use-editor-picks";
import { TYPED_LINE_EVENT, type TypedLine } from "@/lib/inline-text-edit";
import { HtmlLang } from "@/components/html-lang";

export interface SchneidersPreviewLiveRendererProps {
  /** Server-rendered initial config (used until the parent sends an update). */
  initialPageConfig: PageConfig;
  /** Runtime context derived server-side. */
  initialRuntime: RuntimeContext;
  /** Render context (tenant, products, categories — passed verbatim from server). */
  renderCtx: Omit<SectionRenderContext, "runtime">;
  /** Where a product picked in the editor after the page loaded is read
   *  (/api/preview-products with the store and the token filled in). */
  productsUrl: string;
  /** Site-wide sections (promo bar, header, footer) drawn around the page,
   *  as on the live store. Omitted → the page renders alone. */
  initialGlobals?: GlobalSections;
}

const TOP_SLOTS: GlobalSlot[] = ["promo_bar", "header"];
const BOTTOM_SLOTS: GlobalSlot[] = ["footer"];

function coerceGlobals(input: unknown): GlobalSections | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  return input as GlobalSections;
}

/** The shop's fees, points and codes as the editor holds them, not saved yet. */
function coerceCommerce(input: unknown): NonNullable<StoreConfigV2["commerce"]> | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  return input;
}

/**
 * `RuntimeContext.now` is typed as `Date`, but postMessage clones via
 * structured-clone which preserves Date — however when an editor posts a
 * plain object, `now` may arrive as an ISO string. Coerce defensively so
 * downstream code that treats it as a Date doesn't blow up.
 */
function coerceRuntime(input: unknown): RuntimeContext | null {
  if (!input || typeof input !== "object") return null;
  const r = input as Partial<RuntimeContext> & { now?: unknown };
  const now = r.now instanceof Date
    ? r.now
    : typeof r.now === "string" || typeof r.now === "number"
      ? new Date(r.now)
      : new Date();
  return {
    page_id: r.page_id ?? "home",
    breakpoint: r.breakpoint ?? "desktop",
    locale: r.locale ?? "en",
    audience_segments: Array.isArray(r.audience_segments) ? r.audience_segments : [],
    ab_test_arms: r.ab_test_arms ?? {},
    governorate: r.governorate,
    product_id: r.product_id,
    category_id: r.category_id,
    now,
  };
}

function coercePageConfig(input: unknown): PageConfig | null {
  if (!input || typeof input !== "object") return null;
  const p = input as Partial<PageConfig>;
  if (!p.page_id || !Array.isArray(p.sections)) return null;
  return p as PageConfig;
}

/** The section with the words just typed on the page, on top of the copy it
 *  shows (its `withCurrentCopy`), as the editor saves them. */
function withTypedLine<T extends SectionInstance | null | undefined>(section: T, line: TypedLine): T {
  if (section?.id !== line.section_id) return section;
  const base = getSection(section.type)?.withCurrentCopy?.(section.base) ?? section.base;
  const path = parseFieldPath(line.field_path);
  const words = { ...(readAtPath(base, path) as object | undefined), ...line.values };
  return { ...section, base: setAtPath(base, path, words) };
}

export function SchneidersPreviewLiveRenderer({
  initialPageConfig,
  initialRuntime,
  renderCtx: loadedCtx,
  productsUrl,
  initialGlobals,
}: SchneidersPreviewLiveRendererProps): React.ReactElement {
  const [pageConfig, setPageConfig] = useState<PageConfig>(initialPageConfig);
  const [runtime, setRuntime] = useState<RuntimeContext>(initialRuntime);
  const [globals, setGlobals] = useState<GlobalSections | null>(initialGlobals ?? null);
  const [commerce, setCommerce] = useState<StoreConfigV2["commerce"] | null>(null);
  const loaded = useMemo(() => [...loadedCtx.products, ...(loadedCtx.picked_products ?? [])], [loadedCtx]);
  const newPicks = useEditorPicks({
    url: productsUrl,
    sections: pageConfig.sections,
    commerce: commerce ?? loadedCtx.tenant.store_config_v2?.commerce,
    shelves: loadedCtx,
    loaded,
  });
  const voice = shopVoice(globals, runtime.locale);
  const renderCtx = useMemo(() => {
    const v2 = loadedCtx.tenant.store_config_v2;
    return {
      ...loadedCtx,
      ...(voice ? { voice } : {}),
      ...(newPicks.length > 0 ? { picked_products: [...(loadedCtx.picked_products ?? []), ...newPicks] } : {}),
      ...(commerce && v2 ? { tenant: { ...loadedCtx.tenant, store_config_v2: { ...v2, commerce } } } : {}),
    };
  }, [loadedCtx, newPicks, commerce, voice]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    // Only listen when actually loaded inside an iframe. When opened
    // directly for smoke testing the live path is irrelevant.
    if (window.parent === window) return;

    function onMessage(e: MessageEvent): void {
      // EC25: only the trusted editor origin may push config/runtime/navigation
      // into the preview — without this any frame could replace the page config
      // or navigate the iframe via page_id_change.
      if (!isAllowedParentOrigin(e.origin)) return;
      const data = e.data as
        | { source?: string; type?: string; payload?: unknown; next_url?: string }
        | null
        | undefined;
      if (!data || data.source !== "schn-editor") return;
      switch (data.type) {
        case "page_config_update": {
          const next = coercePageConfig(data.payload);
          if (next) setPageConfig(next);
          break;
        }
        case "globals_update": {
          const next = coerceGlobals(data.payload);
          if (next) setGlobals(next);
          break;
        }
        case "commerce_update": {
          const next = coerceCommerce(data.payload);
          if (next) setCommerce(next);
          break;
        }
        case "runtime_update": {
          const next = coerceRuntime(data.payload);
          if (next) setRuntime(next);
          break;
        }
        case "page_id_change": {
          // An editor opened before it moved the frame to another page itself
          // still asks for it here.
          // EC25: only navigate to a same-origin /_preview/ URL — never an
          // arbitrary attacker-supplied target.
          const url = typeof data.next_url === "string" ? data.next_url : null;
          if (url && isSafePreviewNavUrl(url)) window.location.replace(url);
          break;
        }
        default: {
          /* unknown — ignore (the bridge handles its own message types) */
        }
      }
    }

    // Words typed on the page are this copy's at once, before the editor
    // sends them back: a later config that says something else (an undo there)
    // then changes the line. In one go with the end of the typing, or the
    // old words would flash.
    function onTypedLine(e: Event): void {
      const line = (e as CustomEvent<TypedLine>).detail;
      flushSync(() => {
        setPageConfig((page) => ({ ...page, sections: page.sections.map((s) => withTypedLine(s, line)) }));
        setGlobals(
          (all) =>
            all && {
              ...all,
              promo_bar: withTypedLine(all.promo_bar, line),
              header: withTypedLine(all.header, line),
              footer: withTypedLine(all.footer, line),
            },
        );
      });
    }

    window.addEventListener("message", onMessage);
    window.addEventListener(TYPED_LINE_EVENT, onTypedLine);
    return () => {
      window.removeEventListener("message", onMessage);
      window.removeEventListener(TYPED_LINE_EVENT, onTypedLine);
    };
  }, []);

  const chrome = (slots: GlobalSlot[]): SectionInstance[] =>
    globals
      ? slots
          .map((slot) => globalSlotInstance(globals, slot))
          .filter((inst): inst is SectionInstance => inst !== null && isSectionEnabled(inst, runtime))
      : [];

  // The editor posts the page as the merchant built it. A page left with no
  // sections shows shoppers the sections the store fills it with (the
  // policy built from the shop's settings, the default order confirmation:
  // withDefaultSections), so the preview shows them too, as stand-ins. They
  // are not in the config, so the editor must not select or edit them: an
  // edit would have no section to land in. The editor's empty-page card
  // adds them to the page instead. The page's own sections render as the
  // live page renders them (RenderPage), knowing what else is on the page,
  // and so does the header; the footer with the plain runtime, as v2-page
  // renders it.
  const pageIsEmpty = pageConfig.sections.length === 0;
  // The finding sections the store places by itself are stand-ins too.
  const pageSections = withOfferPicture(
    withFindingSections(withDefaultSections(pageConfig), findingSettings(renderCtx.tenant.store_config_v2?.commerce)),
    renderCtx.tenant.store_config_v2?.commerce?.bundles,
    runtime.product_id,
  ).sections.filter((s) => s.enabled);
  const sectionRuntime = pageRuntime(runtime, pageSections);
  const contexts = pageContexts(pageSections, sectionRuntime, renderCtx);
  const render = (instance: SectionInstance, sectionOf: RuntimeContext, standIn: boolean, ctx = renderCtx): React.ReactElement => (
    <RenderSection
      key={instance.id}
      instance={instance}
      runtime={sectionOf}
      renderCtx={ctx}
      standIn={standIn}
      whenEmpty={!standIn && NEEDS_FILLING.has(instance.type) ? PreviewUnfilledSection : undefined}
    />
  );

  // Boxed as the live page boxes them (v2-page and RenderPage): the page's
  // sections in a <main> that draws no box, each in a wrapper of its own.
  // The looks lay a page out by those wrappers, so without them the canvas
  // shows a product page in one column that shoppers see in two.
  const page = (
    <>
      <HtmlLang lang={runtime.locale} />
      {[renderCtx.product, ...loaded, ...newPicks].some((p) => p?.clip) && <ClipPlayerLoader />}
      {chrome(TOP_SLOTS).map((instance) => render(instance, sectionRuntime, false))}
      <main id="main" className="contents">
        {pageSections.map((instance, i) => (
          <div key={instance.id}>{render(instance, sectionRuntime, pageIsEmpty || isAutoSection(instance), contexts[i])}</div>
        ))}
      </main>
      {chrome(BOTTOM_SLOTS).map((instance) => render(instance, runtime, false))}
    </>
  );
  return voice ? <VoiceProvider voice={voice}>{page}</VoiceProvider> : page;
}
