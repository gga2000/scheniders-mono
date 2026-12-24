"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { LookStyle } from "../shell/look-style";
import { t4String } from "../shell/strings";
import { inkPoint, type InkPoint, type Tool } from "./ink";
import { PEN_TEST_CSS } from "./pen-test.styles";

const TOOLS: { id: Tool; label: "tool_pen" | "tool_pencil" | "tool_marker" }[] = [
  { id: "pen", label: "tool_pen" },
  { id: "pencil", label: "tool_pencil" },
  { id: "marker", label: "tool_marker" },
];
const INKS = ["primary", "secondary", "accent", "ink"] as const;
type Ink = (typeof INKS)[number];

interface Stroke {
  tool: Tool;
  colour: string;
  points: InkPoint[];
}

/** Draws the stroke's newest piece, from the middle of one step to the
 *  middle of the next, so the line has no corners. */
function drawLast(g: CanvasRenderingContext2D, { tool, colour, points }: Stroke) {
  const n = points.length;
  const [a, b, c] = [points[n - 3] ?? points[n - 2] ?? points[n - 1], points[n - 2] ?? points[n - 1], points[n - 1]];
  g.strokeStyle = colour;
  g.lineWidth = c.w;
  g.lineCap = "round";
  g.globalAlpha = tool === "pencil" ? 0.72 : 1;
  // A marker's colour never hides the ink under it.
  g.globalCompositeOperation = tool === "marker" ? "darken" : "source-over";
  g.beginPath();
  g.moveTo((a.x + b.x) / 2, (a.y + b.y) / 2);
  g.quadraticCurveTo(b.x, b.y, (b.x + c.x) / 2, (b.y + c.y) / 2);
  g.stroke();
}

/** The scrap of paper every stationer keeps by the pens. It is quiet until
 *  tapped, so a thumb scrolling the page passes over it. */
export function PenTestClient({
  heading,
  body,
  ctaLabel,
  ctaHref,
  locale,
}: {
  heading: string;
  body: string;
  ctaLabel: string;
  ctaHref: string;
  locale: LocaleCode;
}) {
  const [tool, setTool] = useState<Tool>("pen");
  const [ink, setInk] = useState<Ink>("primary");
  const [writing, setWriting] = useState(false);
  const paper = useRef<HTMLDivElement | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const swatch = useRef<HTMLButtonElement | null>(null);
  const strokes = useRef<Stroke[]>([]);
  const live = useRef<Stroke | null>(null);

  /** Sizes the canvas to the paper and puts back what was drawn on it. */
  const redraw = useCallback(() => {
    const el = canvas.current;
    const g = el?.getContext("2d");
    if (!el || !g) return;
    const sharp = Math.min(3, window.devicePixelRatio || 1);
    el.width = Math.round(el.clientWidth * sharp);
    el.height = Math.round(el.clientHeight * sharp);
    g.scale(sharp, sharp);
    for (const s of strokes.current) {
      for (let i = 1; i <= s.points.length; i++) drawLast(g, { ...s, points: s.points.slice(Math.max(0, i - 3), i) });
    }
  }, []);

  useEffect(() => {
    const el = paper.current;
    if (!el) return;
    const size = new ResizeObserver(redraw);
    size.observe(el);
    // Out of sight, the paper goes quiet again.
    const sight = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) setWriting(false);
    });
    sight.observe(el);
    return () => {
      size.disconnect();
      sight.disconnect();
    };
  }, [redraw]);

  const mark = (e: React.PointerEvent, first = false) => {
    const stroke = live.current;
    const el = canvas.current;
    const g = el?.getContext("2d");
    if (!stroke || !el || !g) return;
    const box = el.getBoundingClientRect();
    const steps = first ? [e.nativeEvent] : (e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent]);
    for (const step of steps.length > 0 ? steps : [e.nativeEvent]) {
      const last = stroke.points[stroke.points.length - 1];
      stroke.points.push(inkPoint(last, step.clientX - box.left, step.clientY - box.top, step.timeStamp, stroke.tool));
      drawLast(g, stroke);
    }
  };
  const down = (e: React.PointerEvent) => {
    if (!swatch.current || !canvas.current) return;
    canvas.current.setPointerCapture(e.pointerId);
    live.current = { tool, colour: getComputedStyle(swatch.current, "::before").backgroundColor, points: [] };
    strokes.current.push(live.current);
    mark(e, true);
  };
  const wipe = () => {
    strokes.current = [];
    redraw();
    setWriting(false);
  };

  return (
    <section className={cn("t4pt", readsRtl(locale) && "[direction:rtl]")}>
      <LookStyle id="pen-test" css={PEN_TEST_CSS} />
      <div className="t4pt-words">
        {heading && <h2 data-i18n-field="heading_i18n">{heading}</h2>}
        {body && <p data-i18n-field="body_i18n">{body}</p>}
      </div>
      <div className="t4pt-pad" ref={paper} data-tool={tool} data-ink={ink}>
        {!writing && (
          <svg viewBox="0 0 340 190" aria-hidden="true">
            <path
              pathLength="1"
              d="M22 92C30 52 58 46 56 82S28 128 40 98 82 48 80 84 54 128 66 98 108 48 106 84 80 128 92 98 134 48 132 84 106 128 118 98 160 50 158 84 136 122 150 104 192 62 214 74 250 60 262 72 300 54 322 66M46 150C76 142 88 158 118 150S160 142 190 151 236 144 268 149"
            />
          </svg>
        )}
        <canvas
          ref={canvas}
          data-writing={writing || undefined}
          onPointerDown={down}
          onPointerMove={(e) => live.current && mark(e)}
          onPointerUp={() => (live.current = null)}
          onPointerCancel={() => (live.current = null)}
        />
        {writing ? (
          <button type="button" className="t4pt-wipe" onClick={wipe}>
            {t4String("wipe", locale)}
          </button>
        ) : (
          // A finger taps first, so the page can still be scrolled over the
          // paper; a mouse or a stylus writes from its first line.
          <button
            type="button"
            className="t4pt-start"
            onClick={() => setWriting(true)}
            onPointerDown={(e) => {
              if (e.pointerType === "touch") return;
              setWriting(true);
              down(e);
            }}
          >
            <span>{t4String("write_here", locale)}</span>
          </button>
        )}
      </div>
      <div className="t4pt-box">
        <div className="t4pt-tools" role="group">
          {TOOLS.map(({ id, label }) => (
            <button key={id} type="button" data-tool={id} aria-pressed={id === tool} onClick={() => setTool(id)}>
              <i aria-hidden="true" />
              {t4String(label, locale)}
            </button>
          ))}
        </div>
        <div className="t4pt-inks" role="group" aria-label={t4String("ink", locale)}>
          {INKS.map((id, i) => (
            <button
              key={id}
              ref={id === ink ? swatch : undefined}
              type="button"
              data-ink={id}
              aria-pressed={id === ink}
              aria-label={`${t4String("ink", locale)} ${i + 1}`}
              onClick={() => setInk(id)}
            />
          ))}
        </div>
        {ctaLabel && (
          <StoreLink href={ctaHref || "/products"} className="t4pt-go" data-i18n-field="cta_label_i18n">
            {ctaLabel}
          </StoreLink>
        )}
      </div>
    </section>
  );
}
