"use client";

// =====================================================================
// PreviewSectionPictures — the "add section" window's pictures
// =====================================================================
// The editor lays this see-through frame over its section cards and says
// where each card's picture goes; the real sections are drawn there, in the
// shop's colours, fonts, photos and language, at phone width and scaled
// down. One frame draws them all, a few at a time. A section that draws
// nothing leaves its spot see-through, over the card's own drawing.
//
//   in   { type: "section_pictures", items: PictureItem[] }
//   out  { type: "pictures_ready" }    the frame listens
// =====================================================================

import { Component, memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { PageId, RuntimeContext, SectionInstance } from "@scheniders/shared";
import { RenderSection, type SectionRenderContext } from "@scheniders/sections";
import { keepPhoneScreen } from "@/lib/phone-screen-units";
import { isAllowedParentOrigin, platformTargetOrigin } from "@/lib/preview-origin";
import { dressForPicture, type SampleProduct } from "@/lib/section-picture-samples";

/** The width a section is drawn at: a phone, where shoppers see it. */
const PHONE_WIDTH = 390;
/** A section is shown down to this height; a longer one is cut there. */
const SHOWN_HEIGHT = 440;
/** How many more sections are drawn each step, so the window opens at once. */
const STEP = 3;

interface PictureItem {
  id: string;
  section: SectionInstance;
  /** The page the section is drawn for. */
  page: PageId;
  x: number;
  y: number;
  w: number;
  h: number;
  /** The card's rounded top corners. */
  r?: number;
  /** Not for the page being edited: shown faint on this colour, as its card is. */
  faint_on?: string;
}

function readItems(data: unknown): PictureItem[] | null {
  const d = data as { source?: string; type?: string; items?: unknown } | null;
  if (!d || d.source !== "schn-editor" || d.type !== "section_pictures" || !Array.isArray(d.items)) return null;
  return d.items.filter(
    (i): i is PictureItem =>
      !!i &&
      typeof i.id === "string" &&
      typeof i.page === "string" &&
      !!i.section?.type &&
      [i.x, i.y, i.w, i.h].every((n) => Number.isFinite(n)),
  );
}

/** A section that cannot draw with sample content leaves its own spot empty. */
class OneSection extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }
  render(): ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}

const Picture = memo(function Picture({
  item,
  runtime,
  renderCtx,
  samples,
}: {
  item: PictureItem;
  runtime: RuntimeContext;
  renderCtx: Omit<SectionRenderContext, "runtime">;
  samples: readonly SampleProduct[];
}) {
  const inner = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  const { id, section, page, x, y, w, h, r = 0, faint_on } = item;
  const { locale } = runtime;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- a section is dressed once; moves send new objects
  const dressed = useMemo(() => dressForPicture(section, samples, locale), [section.type, samples, locale]);
  const onPage = useMemo(() => ({ ...runtime, page_id: page }), [runtime, page]);
  // Only a product's page tells its sections which product it shows.
  const ctx = useMemo(() => (page === "product" ? renderCtx : { ...renderCtx, product: undefined }), [renderCtx, page]);

  useLayoutEffect(() => {
    const el = inner.current;
    if (!el) return;
    const measure = new ResizeObserver(() => setHeight(el.offsetHeight));
    measure.observe(el);
    return () => measure.disconnect();
  }, []);

  // Drawn in whole pixels, then brought to its exact spot by a transform. The
  // editor enlarges this page, and the browser rounds edges before it does: a
  // line of the drawing underneath would show beside the picture.
  const width = Math.max(1, Math.round(w));
  const depth = Math.max(1, Math.round(h));
  // As wide as the spot, or smaller when the section is tall, so more of it
  // shows; a low one sits in the middle.
  const shown = Math.min(height, SHOWN_HEIGHT);
  const scale = Math.min(width / PHONE_WIDTH, shown > 0 ? Math.max(depth / shown, (width / PHONE_WIDTH) * 0.62) : 1);
  const left = (width - PHONE_WIDTH * scale) / 2;
  const top = Math.max(0, (depth - height * scale) / 2);
  return (
    <div
      data-section-picture={id}
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        width,
        height: depth,
        transform: `translate(${x}px, ${y}px) scale(${w / width}, ${h / depth})`,
        transformOrigin: "0 0",
        overflow: "hidden",
        borderRadius: `${r}px ${r}px 0 0`,
        contain: "strict",
        background: faint_on,
        visibility: height > 24 ? "visible" : "hidden",
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: "var(--bk-surface, #fff7ed)",
          color: "var(--bk-ink, #1a1a1a)",
          opacity: faint_on ? 0.45 : 1,
        }}
      >
        <div
          ref={inner}
          inert
          style={{
            position: "absolute",
            left,
            top,
            width: PHONE_WIDTH,
            transform: `scale(${scale})`,
            transformOrigin: "top left",
          }}
        >
          <OneSection>
            <RenderSection instance={dressed} runtime={onPage} renderCtx={ctx} />
          </OneSection>
        </div>
      </div>
    </div>
  );
});

export function PreviewSectionPictures({
  runtime,
  renderCtx,
  samples,
}: {
  runtime: RuntimeContext;
  /** With the product a product's page would show. */
  renderCtx: Omit<SectionRenderContext, "runtime">;
  samples: readonly SampleProduct[];
}): React.ReactElement {
  const [items, setItems] = useState<PictureItem[]>([]);
  // The pictures drawn so far. When the cards change, those that stay move at
  // once; the new ones come a few at a time and keep nobody waiting.
  const [drawn, setDrawn] = useState<ReadonlySet<string>>(new Set());

  useEffect(keepPhoneScreen, []);

  useEffect(() => {
    const origin = platformTargetOrigin();
    if (window.parent === window || !origin) return;
    const onMessage = (e: MessageEvent): void => {
      if (!isAllowedParentOrigin(e.origin)) return;
      const next = readItems(e.data);
      if (!next) return;
      setItems(next);
      setDrawn((before) => new Set(next.filter((i) => before.has(i.id)).map((i) => i.id)));
    };
    window.addEventListener("message", onMessage);
    window.parent.postMessage({ source: "schn-preview", type: "pictures_ready" }, origin);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  useEffect(() => {
    const next = items.filter((i) => !drawn.has(i.id)).slice(0, STEP);
    if (next.length === 0) return;
    const timer = setTimeout(() => setDrawn((before) => new Set([...before, ...next.map((i) => i.id)])), 60);
    return () => clearTimeout(timer);
  }, [items, drawn]);

  return (
    <>
      {items
        .filter((item) => drawn.has(item.id))
        .map((item) => (
          <Picture key={item.id} item={item} runtime={runtime} renderCtx={renderCtx} samples={samples} />
        ))}
    </>
  );
}
