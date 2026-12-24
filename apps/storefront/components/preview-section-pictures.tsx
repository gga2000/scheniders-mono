"use client";

// =====================================================================
// PreviewSectionPictures — the "add section" window's pictures
// =====================================================================
// The editor lays this see-through frame over its section cards and says
// where each card's picture goes; the real sections are drawn there, in the
// shop's colours, fonts, photos and language, at phone width and scaled
// down. One frame draws them all, a few at a time.
//
//   in   { type: "section_pictures", items: [{ id, section, x, y, w, h, r, dim }] }
//   out  { type: "pictures_ready" }                 the frame listens
//        { type: "picture_drawn", id, drawn }       a section drew, or drew nothing
// =====================================================================

import { Component, memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { RuntimeContext, SectionInstance } from "@scheniders/shared";
import { RenderSection, type SectionRenderContext } from "@scheniders/sections";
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
  x: number;
  y: number;
  w: number;
  h: number;
  /** The card's rounded top corners. */
  r?: number;
  /** Not for the page being edited: shown faint, as its card is. */
  dim?: boolean;
}

function readItems(data: unknown): PictureItem[] | null {
  const d = data as { source?: string; type?: string; items?: unknown } | null;
  if (!d || d.source !== "schn-editor" || d.type !== "section_pictures" || !Array.isArray(d.items)) return null;
  return d.items.filter(
    (i): i is PictureItem =>
      !!i && typeof i.id === "string" && !!i.section?.type && [i.x, i.y, i.w, i.h].every((n) => Number.isFinite(n)),
  );
}

/** A section that cannot draw with sample content leaves its own spot empty. */
class OneSection extends Component<{ onFail: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }
  componentDidCatch(): void {
    this.props.onFail();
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
  tell,
}: {
  item: PictureItem;
  runtime: RuntimeContext;
  renderCtx: Omit<SectionRenderContext, "runtime">;
  samples: readonly SampleProduct[];
  tell: (id: string, drawn: boolean) => void;
}) {
  const inner = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  const { id, section, x, y, w, h, r = 0, dim } = item;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- a section is dressed once; moves send new objects
  const dressed = useMemo(() => dressForPicture(section, samples), [section.type, samples]);

  useLayoutEffect(() => {
    const el = inner.current;
    if (!el) return;
    const measure = new ResizeObserver(() => setHeight(el.offsetHeight));
    measure.observe(el);
    return () => measure.disconnect();
  }, []);
  useEffect(() => {
    // Long enough for a section that draws after its first effect.
    const timer = setTimeout(() => tell(id, height > 24), height > 24 ? 0 : 1500);
    return () => clearTimeout(timer);
  }, [id, height, tell]);

  // As wide as the spot, or smaller when the section is tall, so more of it
  // shows; a low one sits in the middle.
  const shown = Math.min(height, SHOWN_HEIGHT);
  const scale = Math.min(w / PHONE_WIDTH, shown > 0 ? Math.max(h / shown, (w / PHONE_WIDTH) * 0.62) : 1);
  const left = (w - PHONE_WIDTH * scale) / 2;
  const top = Math.max(0, (h - height * scale) / 2);
  return (
    <div
      data-section-picture={id}
      style={{
        position: "absolute",
        left: x,
        top: y,
        width: w,
        height: h,
        overflow: "hidden",
        borderRadius: `${r}px ${r}px 0 0`,
        contain: "strict",
        background: "var(--bk-surface, #fff7ed)",
        color: "var(--bk-ink, #1a1a1a)",
        opacity: dim ? 0.45 : 1,
        visibility: height > 24 ? "visible" : "hidden",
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
        <OneSection onFail={() => tell(id, false)}>
          <RenderSection instance={dressed} runtime={runtime} renderCtx={renderCtx} />
        </OneSection>
      </div>
    </div>
  );
});

export function PreviewSectionPictures({
  runtime,
  renderCtx,
}: {
  runtime: RuntimeContext;
  renderCtx: Omit<SectionRenderContext, "runtime">;
}): React.ReactElement {
  const [items, setItems] = useState<PictureItem[]>([]);
  const [drawn, setDrawn] = useState(STEP);

  const samples = useMemo(
    () =>
      renderCtx.products.flatMap((p): SampleProduct[] => {
        const photo = p.image_url || p.images?.[0];
        return photo ? [{ id: p.id, photo }] : [];
      }),
    [renderCtx.products],
  );

  const tell = useMemo(() => {
    const origin = platformTargetOrigin();
    return (id: string, ok: boolean): void => {
      if (origin) window.parent.postMessage({ source: "schn-preview", type: "picture_drawn", id, drawn: ok }, origin);
    };
  }, []);

  useEffect(() => {
    const origin = platformTargetOrigin();
    if (window.parent === window || !origin) return;
    const onMessage = (e: MessageEvent): void => {
      if (!isAllowedParentOrigin(e.origin)) return;
      const next = readItems(e.data);
      if (next) setItems(next);
    };
    window.addEventListener("message", onMessage);
    window.parent.postMessage({ source: "schn-preview", type: "pictures_ready" }, origin);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  useEffect(() => {
    if (drawn >= items.length) return;
    const timer = setTimeout(() => setDrawn((n) => n + STEP), 60);
    return () => clearTimeout(timer);
  }, [drawn, items.length]);

  return (
    <>
      {items.slice(0, drawn).map((item) => (
        <Picture key={item.id} item={item} runtime={runtime} renderCtx={renderCtx} samples={samples} tell={tell} />
      ))}
    </>
  );
}
