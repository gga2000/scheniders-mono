"use client";

// The moving half of `clothes_rail`: which piece faces the shopper. On a
// phone the scroll position does the turning in CSS and this only notices
// the piece in the middle, so it can settle on its hanger; on a computer
// the pointer, the focus or the arrows choose it.

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { MaterialIcon } from "../../../helpers/primitives";
import { cn } from "../../../helpers/utils";

export interface RailItem {
  id: string;
  node: ReactNode;
}

interface Props {
  items: RailItem[];
  /** The piece that faces the shopper first. */
  start: number;
  rtl: boolean;
  /** Hangers without a garment, before and after the pieces. */
  before: ReactNode;
  after: ReactNode;
  headline: ReactNode;
  labels: { prev: string; next: string };
}

/** Where a place on the rail falls in the left-to-right turning list. */
const place = (i: number, rtl: boolean) => ({ "--o": rtl ? -i : i }) as CSSProperties;

const scrolls = (list: HTMLElement) => getComputedStyle(list).overflowX === "auto";
const pieces = (list: HTMLElement) => Array.from(list.querySelectorAll<HTMLElement>("[data-piece]"));

function centre(list: HTMLElement, item: HTMLElement, behavior: ScrollBehavior) {
  const l = list.getBoundingClientRect();
  const i = item.getBoundingClientRect();
  list.scrollBy({ left: i.left + i.width / 2 - (l.left + l.width / 2), behavior });
}

export function ClothesRailClient({ items, start, rtl, before, after, headline, labels }: Props) {
  const list = useRef<HTMLUListElement>(null);
  const [on, setOn] = useState(start);

  useEffect(() => {
    const el = list.current;
    if (!el || !scrolls(el)) return;
    const all = pieces(el);
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setOn(all.indexOf(e.target as HTMLElement));
      },
      { root: el, rootMargin: "0px -49% 0px -49%" },
    );
    for (const p of all) io.observe(p);
    // The turning list opens one piece past the first facing one and glides
    // back to it, which shows that it moves. Only that list shows hangers.
    const turning = el.querySelector<HTMLElement>(".ra-bare")?.offsetParent != null;
    if (turning) {
      centre(el, all[Math.min(start + 1, all.length - 1)], "instant");
      centre(el, all[start], "smooth");
    }
    return () => io.disconnect();
  }, [start]);

  const face = (i: number) => {
    if (i < 0 || i >= items.length) return;
    setOn(i);
    const el = list.current;
    if (el && scrolls(el)) centre(el, pieces(el)[i], "smooth");
  };

  const arrow = (step: -1 | 1) => {
    const off = on + step < 0 || on + step >= items.length;
    // Forward along the rail is the reading way: left in Arabic.
    const left = (step === 1) === rtl;
    return (
      <button
        type="button"
        onClick={() => face(on + step)}
        disabled={off}
        aria-label={step === 1 ? labels.next : labels.prev}
        className="inline-flex h-12 w-12 items-center justify-center border border-bk-primary/40 text-bk-primary transition-colors duration-bk-fast hover:bg-bk-primary hover:text-bk-on-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bk-primary disabled:pointer-events-none disabled:opacity-35"
      >
        <MaterialIcon name={left ? "arrow_back" : "arrow_forward"} className="text-[22px]" />
      </button>
    );
  };

  return (
    <>
      <div className={cn("mx-auto flex max-w-[calc(var(--look-room,80rem)+2rem)] items-end justify-between gap-6 px-5 lg:px-8", rtl ? "[direction:rtl] text-right" : "text-left")}>
        {headline}
        {items.length > 1 && (
          <div className="hidden shrink-0 gap-2 pb-2 lg:flex">
            {arrow(-1)}
            {arrow(1)}
          </div>
        )}
      </div>
      <div className="ra-stage">
        <span aria-hidden="true" className="ra-rail" />
        <ul ref={list} className={cn("ra-list", rtl ? "[direction:rtl] text-right" : "text-left")}>
          {before}
          {items.map((item, i) => (
            <li
              key={item.id}
              data-piece
              data-enter={i === Math.min(start + 1, items.length - 1) ? "" : undefined}
              className={cn("ra-i", rtl && "[direction:rtl]")}
              style={place(i, rtl)}
              data-side={i < on ? "before" : i === on ? "on" : "after"}
              onPointerEnter={(e) => {
                if (e.pointerType === "mouse" && list.current && !scrolls(list.current)) setOn(i);
              }}
              onFocus={(e) => {
                if (i !== on && e.target.matches(":focus-visible")) face(i);
              }}
              onClickCapture={(e) => {
                // A turned piece first comes round to face you; the next tap opens it.
                if (i === on) return;
                e.preventDefault();
                e.stopPropagation();
                face(i);
              }}
            >
              {item.node}
            </li>
          ))}
          {after}
        </ul>
      </div>
    </>
  );
}
