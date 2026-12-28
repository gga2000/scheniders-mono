// =====================================================================
// SchneidersPreviewBridge
// =====================================================================
// Click-to-edit bridge between the storefront `/_preview` iframe and the
// parent editor frame (apps/platform store-builder-v2). When rendered,
// the bridge:
//
//   - intercepts hover + click on any element with a `data-section-id`
//     ancestor, suppresses default link navigation, and forwards a
//     structured `postMessage` to `window.parent`.
//   - announces `ready` on mount and `scrolled` on window scroll.
//   - listens for inbound `schn-editor` messages (`scroll_to_section`,
//     `ping`) and reacts accordingly.
//
// SECURITY NOTE
// -------------
// Origin checks are intentionally permissive in dev (the bridge accepts
// inbound messages from any origin and posts outbound with `"*"`). For
// production, allow-list the parent origin via
// `process.env.NEXT_PUBLIC_PLATFORM_ORIGIN` (e.g.
// "https://platform.scheniders.com") and switch the outbound `"*"` to
// that origin so a hostile parent frame can't impersonate the editor.
//
// Agent J references this component name. Do not rename without
// updating the platform side.
// =====================================================================

"use client";

import { useEffect } from "react";
import {
  isAllowedParentOrigin,
  platformTargetOrigin,
  SAFE_PARENT_ORIGINS,
} from "@/lib/preview-origin";
import { draftViewUrlForPreviewLink } from "@/lib/preview-link";
import {
  TYPED_LINE_EVENT,
  createInlineTextEditor,
  type InlineEditMessage,
  type InlineEditOpen,
} from "@/lib/inline-text-edit";

// Re-exported for back-compat — the allow-list now lives in lib/preview-origin.
export { SAFE_PARENT_ORIGINS };

/* ─────────────────────────────────────────────────────────────────── */
/* Message types                                                       */
/* ─────────────────────────────────────────────────────────────────── */

export type PreviewOutboundMessage =
  | { source: "schn-preview"; type: "ready"; url: string }
  | { source: "schn-preview"; type: "scrolled"; y: number }
  | {
      source: "schn-preview";
      type: "section_hovered";
      section_id: string;
      rect: DOMRectInit;
    }
  | { source: "schn-preview"; type: "section_unhovered" }
  | {
      source: "schn-preview";
      type: "section_clicked";
      section_id: string;
      section_type: string;
      rect: DOMRectInit;
      /** The section is still empty (PreviewUnfilledSection). */
      unfilled: boolean;
    }
  | {
      source: "schn-preview";
      type: "rect_update";
      section_id: string;
      rect: DOMRectInit | null;
    }
  // Writing on the page itself: see lib/inline-text-edit. The editor pauses
  // its config push between `begin` and `end`, so a re-render never moves the
  // caret, and applies each `commit` to the config.
  | InlineEditMessage
  // All section rects in document order — the editor derives insert-`+` gap
  // positions and spacing-drag handles from these.
  | {
      source: "schn-preview";
      type: "all_rects";
      rects: { section_id: string; rect: DOMRectInit }[];
    }
  // Right-click on a section — the editor renders the context menu over the
  // iframe at these iframe-local coords.
  | {
      source: "schn-preview";
      type: "section_context_menu";
      section_id: string;
      x: number;
      y: number;
    }
  | { source: "schn-preview"; type: "pong" };

export type PreviewInboundMessage =
  | { source: "schn-editor"; type: "scroll_to_section"; section_id: string }
  | { source: "schn-editor"; type: "request_rect"; section_id: string }
  | { source: "schn-editor"; type: "ping" }
  // Selection sync — sets `data-selected-section`. `null` clears it.
  | {
      source: "schn-editor";
      type: "set_selected_section";
      section_id: string | null;
    }
  // The texts of the line just tapped, for the merchant to type over.
  | ({ source: "schn-editor"; type: "inline_edit_open" } & InlineEditOpen)
  // Ask for every section's rect (insert gaps + spacing handles).
  | { source: "schn-editor"; type: "request_all_rects" }
  // Live-render messages — consumed by `SchneidersPreviewLiveRenderer`,
  // which installs its own `message` listener. Declared here for contract
  // completeness; the bridge itself falls through to `default` for these.
  | { source: "schn-editor"; type: "page_config_update"; payload: unknown }
  | { source: "schn-editor"; type: "runtime_update"; payload: unknown }
  | { source: "schn-editor"; type: "page_id_change"; next_url: string };

/**
 * Serialize a DOMRect to a plain object. `DOMRect.toJSON` exists in
 * browsers but is missing from jsdom, so we hand-roll a stable shape.
 */
function rectToJSON(r: DOMRect): DOMRectInit {
  return {
    x: r.x,
    y: r.y,
    width: r.width,
    height: r.height,
  };
}

/** Escape a string for use inside an attribute-value CSS selector. */
function cssEscape(s: string): string {
  if (typeof CSS !== "undefined" && typeof CSS.escape === "function") {
    return CSS.escape(s);
  }
  // jsdom (and old browsers) — escape backslash, quote, and control chars.
  return s.replace(/["\\]/g, "\\$&");
}

/**
 * Walks up the DOM until it finds an element with `data-section-id`.
 * Returns null if no section ancestor exists (e.g. click on header/footer).
 */
function findSection(el: EventTarget | null): HTMLElement | null {
  let cur = el as HTMLElement | null;
  while (cur && cur !== document.body) {
    if (cur.dataset?.sectionId) return cur;
    cur = cur.parentElement;
  }
  return null;
}

/** Goes to a section: into the middle of the screen, or to the start of one
 *  taller than what the pinned header leaves of it. The middle of a long
 *  section shows neither its title nor where it begins. */
function bringIntoView(node: Element): void {
  const { top, height } = node.getBoundingClientRect();
  const header = document.querySelector("[data-section-chrome]")?.getBoundingClientRect().height ?? 0;
  if (height > window.innerHeight - header) window.scrollBy({ top: top - header, behavior: "smooth" });
  else node.scrollIntoView({ behavior: "smooth", block: "center" });
}

/** The shortest time between two rounds of rects sent without being asked. */
const RECTS_INTERVAL_MS = 200;

export function SchneidersPreviewBridge(): null {
  useEffect(() => {
    if (typeof window === "undefined") return;
    // Only bridge when actually loaded in an iframe.
    if (window.parent === window) return;

    // EC25: locked to the trusted editor's origin so section data can't leak
    // to a hostile embedder. No trusted embedder → nothing is posted.
    const target_origin = platformTargetOrigin();
    const post = (msg: PreviewOutboundMessage): void => {
      if (!target_origin) return;
      try {
        window.parent.postMessage(msg, target_origin);
      } catch {
        /* cross-origin best-effort */
      }
    };

    /* ───── Selection + writing on the page ─────
       Kept in closures (not React state) so the listener set is installed
       once and never tears down. Inbound messages mutate these. */
    const inline = createInlineTextEditor(post, (line) =>
      window.dispatchEvent(new CustomEvent(TYPED_LINE_EVENT, { detail: line })),
    );

    const applySelected = (id: string | null): void => {
      document
        .querySelectorAll('[data-selected-section="true"]')
        .forEach((el) => el.removeAttribute("data-selected-section"));
      if (!id) return;
      const node = document.querySelector(
        `[data-section-id="${cssEscape(id)}"]`,
      );
      if (node instanceof HTMLElement) {
        node.setAttribute("data-selected-section", "true");
      }
    };

    /* ───── Outbound: clicks ───── */

    /**
     * Store links in the preview point at `/_preview/<tenant>/...`, which
     * only works inside the editor iframe. A link opened in a new tab goes
     * to the real store page rendered from the draft instead; a plain click
     * on a link outside any section stays on the editor page.
     */
    function interceptStoreLink(e: MouseEvent, newTab: boolean): boolean {
      const link = (e.target as Element | null)?.closest?.("a[href]");
      const href = link?.getAttribute("href");
      if (!href) return false;
      const slug = document
        .querySelector("[data-tenant-slug]")
        ?.getAttribute("data-tenant-slug");
      const target = draftViewUrlForPreviewLink(href, window.location, slug);
      if (!target) return false;
      e.preventDefault();
      if (newTab) window.open(target, "_blank", "noopener");
      return true;
    }

    function onAuxClick(e: MouseEvent): void {
      if (e.button === 1) interceptStoreLink(e, true);
    }

    function onClickCapture(e: MouseEvent): void {
      // A click on the line being typed on only moves its caret: the link or
      // button the line sits in must not act on it. The line's bar works.
      const own = inline.owns(e.target);
      if (own === "line") {
        e.preventDefault();
        e.stopPropagation();
      }
      if (own) return;
      const newTab = e.metaKey || e.ctrlKey;
      const section = findSection(e.target);
      if (!section || !section.dataset.sectionId) {
        interceptStoreLink(e, newTab);
        return;
      }
      if (newTab) interceptStoreLink(e, true);
      const sectionId = section.dataset.sectionId;
      // A tap on a line of text starts typing there, in any section; the
      // same tap selects its section below.
      if (!newTab) inline.tap(e.target, sectionId, e.clientX, e.clientY);
      // Suppress navigation only when ctrl/cmd not held: cmd-click still
      // opens a link in a new tab (store links via draft view, above).
      if (!e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        e.stopPropagation();
      }
      post({
        source: "schn-preview",
        type: "section_clicked",
        section_id: sectionId,
        section_type: section.dataset.sectionType ?? "",
        rect: rectToJSON(section.getBoundingClientRect()),
        unfilled: (e.target as Element).closest("[data-unfilled]") !== null,
      });
    }

    /* ───── Outbound: right-click → context menu ───── */

    function onContextMenu(e: MouseEvent): void {
      const section = findSection(e.target);
      const sectionId = section?.dataset.sectionId;
      if (!sectionId) return;
      e.preventDefault();
      // iframe-local viewport coords; the editor offsets by the iframe bounds.
      post({
        source: "schn-preview",
        type: "section_context_menu",
        section_id: sectionId,
        x: e.clientX,
        y: e.clientY,
      });
    }

    /* ───── Outbound: hover ───── */

    function onMouseOver(e: MouseEvent): void {
      const section = findSection(e.target);
      if (!section || !section.dataset.sectionId) return;
      post({
        source: "schn-preview",
        type: "section_hovered",
        section_id: section.dataset.sectionId,
        rect: rectToJSON(section.getBoundingClientRect()),
      });
    }

    function onMouseLeave(): void {
      post({ source: "schn-preview", type: "section_unhovered" });
    }

    /* ───── Outbound: ready + scroll ───── */

    post({
      source: "schn-preview",
      type: "ready",
      url: window.location.href,
    });

    function onScroll(): void {
      post({
        source: "schn-preview",
        type: "scrolled",
        y: window.scrollY,
      });
    }

    function postAllRects(): void {
      const rects = Array.from(document.querySelectorAll<HTMLElement>("[data-section-id]")).flatMap((n) => {
        const id = n.dataset.sectionId;
        return id ? [{ section_id: id, rect: rectToJSON(n.getBoundingClientRect()) }] : [];
      });
      post({ source: "schn-preview", type: "all_rects", rects });
    }

    // The page grows and shrinks after the editor asked for the rects: photos
    // arrive, a section opens, the frame is loaded again. The editor hears the
    // new places by itself, a few times a second at most.
    let rectsTimer: ReturnType<typeof setTimeout> | null = null;
    const pageSize =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => {
            rectsTimer ??= setTimeout(() => {
              rectsTimer = null;
              postAllRects();
            }, RECTS_INTERVAL_MS);
          });
    pageSize?.observe(document.body);

    /* ───── Inbound: editor → preview ───── */

    // A section just added is drawn a moment after the editor asks to go to
    // it, so an absent one is looked for a little longer (2 seconds).
    let looking = 0;
    function scrollTo(id: string, looks: number): void {
      const node = document.querySelector(`[data-section-id="${cssEscape(id)}"]`);
      if (node) bringIntoView(node);
      else if (looks > 0) looking = window.setTimeout(() => scrollTo(id, looks - 1), 100);
    }

    function onMessage(e: MessageEvent): void {
      // EC25: only the trusted editor origin may drive the bridge — otherwise a
      // hostile frame could scroll the preview or exfiltrate section rects.
      if (!isAllowedParentOrigin(e.origin)) return;
      const data = e.data as PreviewInboundMessage | null | undefined;
      if (!data || data.source !== "schn-editor") return;
      switch (data.type) {
        case "scroll_to_section": {
          window.clearTimeout(looking);
          scrollTo(data.section_id, 20);
          break;
        }
        case "request_rect": {
          const id = data.section_id;
          if (!id) return;
          const node = document.querySelector(
            `[data-section-id="${cssEscape(id)}"]`,
          );
          if (node instanceof HTMLElement) {
            post({
              source: "schn-preview",
              type: "rect_update",
              section_id: id,
              rect: rectToJSON(node.getBoundingClientRect()),
            });
          } else {
            post({
              source: "schn-preview",
              type: "rect_update",
              section_id: id,
              rect: null,
            });
          }
          break;
        }
        case "set_selected_section": {
          const next = data.section_id ?? null;
          // Switching selection away from an active edit commits it first.
          const typingIn = inline.sectionId();
          if (typingIn !== null && typingIn !== next) inline.close(false);
          applySelected(next);
          break;
        }
        case "inline_edit_open":
          inline.open(data);
          break;
        case "request_all_rects":
          postAllRects();
          break;
        case "ping":
          post({ source: "schn-preview", type: "pong" });
          break;
        default: {
          /* unknown — ignore */
        }
      }
    }

    document.addEventListener("click", onClickCapture, true);
    document.addEventListener("auxclick", onAuxClick, true);
    document.addEventListener("contextmenu", onContextMenu, true);
    document.addEventListener("mouseover", onMouseOver, true);
    document.addEventListener("mouseleave", onMouseLeave, true);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("message", onMessage);

    return () => {
      window.clearTimeout(looking);
      if (rectsTimer) clearTimeout(rectsTimer);
      pageSize?.disconnect();
      inline.dispose();
      document.removeEventListener("click", onClickCapture, true);
      document.removeEventListener("auxclick", onAuxClick, true);
      document.removeEventListener("contextmenu", onContextMenu, true);
      document.removeEventListener("mouseover", onMouseOver, true);
      document.removeEventListener("mouseleave", onMouseLeave, true);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("message", onMessage);
    };
  }, []);

  return null;
}
