"use client";

// The order button from the tap to the thank-you page: it says the order is on
// its way while a ring turns and the button slowly fills, and when the order is
// saved the ring closes around a tick, green opens from it over the button, and
// the order number stands there. One body for every order form's button, which
// keeps its own look at rest.
//
// Nothing waits for it: the thank-you page is already loading when the green
// opens. The button stays shut until it comes, because a shopper who sees it
// open again after the order was saved taps a second time.

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { motionSpeed } from "./motion-speed";
import { cn } from "./utils";

export interface OrderPress {
  stage: "sending" | "placed";
  /** What the button says now. */
  says: string;
  /** The saved order's number, with the words in front of it. */
  number?: { label: string; value: string };
}

/** What the button itself needs while it answers: the fill and the green stay inside it. */
export const ORDER_PRESS = "relative isolate overflow-hidden cursor-progress";

/** The chunky button has no disc of its own: the ring takes the place of its arrow, one line high. */
export const CHUNKY_PRESS = { discClass: "h-7 w-6" };

/** Two marks of the same path length, so the styles can draw both in percent. */
const LENGTH = 100;

const CSS = `
@keyframes bk-press-in { from { opacity: 0; transform: translateY(0.6em); } }
@keyframes bk-press-out { from { opacity: 1; transform: none; } to { opacity: 0; transform: translateY(-0.6em); } }
@keyframes bk-press-turn { to { transform: rotate(1turn); } }
@keyframes bk-press-fill { to { transform: scaleX(0.94); } }
.bk-press-line { grid-area: 1 / 1; animation: bk-press-in var(--bk-duration-base) cubic-bezier(.2,.8,.2,1) 70ms backwards; }
.bk-press-left { opacity: 0; animation: bk-press-out var(--bk-duration-fast) cubic-bezier(.4,0,1,1); }
.bk-press-arc {
  stroke-dasharray: 28 ${LENGTH};
  transform-origin: 12px 12px;
  transition: stroke-dasharray var(--bk-duration-base) cubic-bezier(.3,0,.2,1);
}
.bk-press-tick { stroke-dasharray: ${LENGTH}; stroke-dashoffset: ${LENGTH}; opacity: 0; }
[data-order-press="placed"] .bk-press-arc { stroke-dasharray: ${LENGTH} ${LENGTH}; }
[data-order-press="placed"] .bk-press-tick {
  stroke-dashoffset: 0;
  opacity: 1;
  transition: stroke-dashoffset var(--bk-duration-base) cubic-bezier(.3,0,.2,1) 170ms, opacity 1ms linear 170ms;
}
.bk-press-fill { transform: scaleX(0); }
@media (prefers-reduced-motion: no-preference) {
  .bk-press-arc { animation: bk-press-turn 0.9s linear infinite; }
  /* Quick at first, then ever slower: nobody knows how long a phone's internet takes. */
  .bk-press-fill { animation: bk-press-fill 14s cubic-bezier(.1,.7,.1,1) 120ms forwards; }
}
[data-bk-motion="reduce"] :is(.bk-press-arc, .bk-press-fill) { animation: none; }
`;

/** The words and the disc, as two children of the button's own row. */
export function OrderPressBody({
  press,
  from,
  rtl,
  textClass,
  atEdge = false,
  discClass,
  discTint,
  centered = false,
  labelClass,
}: {
  press: OrderPress;
  /** What the button showed when it was tapped; it leaves as the first words come in. */
  from: ReactNode;
  rtl: boolean;
  textClass?: string;
  /** The words begin at the button's edge, not in the middle of their room. */
  atEdge?: boolean;
  /** Size and shape of the disc the ring turns in. */
  discClass: string;
  /** Its colours while sending. Without them the ring stands on the button itself. */
  discTint?: string;
  /** The label stood alone in the middle, with no arrow beside it: as much room on its other side keeps the words there. */
  centered?: boolean;
  /** For a narrow button whose label stood alone: gives the leaving label back the room the disc took, so it does not break into two lines on its way out. */
  labelClass?: string;
}) {
  const placed = press.stage === "placed";
  // What it said before stays in the same place, so each line leaves as the next one comes in.
  const [said, setSaid] = useState([press.says]);
  if (said[said.length - 1] !== press.says) setSaid([...said, press.says]);

  const green = useRef<HTMLSpanElement>(null);
  const disc = useRef<HTMLSpanElement>(null);
  /** Where the disc stood beside the words before. */
  const stood = useRef<number>(undefined);
  useLayoutEffect(() => {
    if (!disc.current) return;
    const stands = disc.current.getBoundingClientRect().x;
    if (stood.current !== undefined) glide(disc.current, stood.current - stands);
    stood.current = stands;
    if (green.current) openFrom(disc.current, green.current);
  }, [press.says, placed]);

  return (
    <>
      <style href="bk-order-press" precedence="bk-sections">
        {CSS}
      </style>
      {centered && <span aria-hidden="true" className={cn("shrink-0", discClass)} />}
      <span
        className={cn(
          "grid min-w-0 items-center",
          !atEdge ? "justify-items-center text-center" : rtl ? "justify-items-end text-right" : "justify-items-start text-left",
        )}
        data-order-press={press.stage}
      >
        {/* The label keeps its room after it left. It alone sets the height, whatever is said over it: the button never jumps. */}
        <span className={cn("bk-press-line bk-press-left", labelClass)} aria-hidden="true">
          {typeof from === "string" ? <span className={cn("block text-center", textClass)}>{from}</span> : from}
        </span>
        {said.map((words, i) => {
          const now = i === said.length - 1;
          return (
            <span
              key={i}
              aria-hidden={now ? undefined : true}
              className={cn("bk-press-line -my-12 leading-tight", !now && "bk-press-left", now && placed && "text-bk-ink-on-success")}
            >
              <Words textClass={textClass} onItsWay={!(now && placed)}>{words}</Words>
              {now && placed && press.number && <OrderNumber {...press.number} rtl={rtl} atEdge={atEdge} />}
            </span>
          );
        })}
      </span>
      <span
        ref={disc}
        aria-hidden="true"
        data-order-press={press.stage}
        className={cn(
          "flex shrink-0 items-center justify-center transition-colors duration-bk-fast",
          discClass,
          placed ? cn("text-bk-ink-on-success", discTint && "bg-bk-ink-on-success/15") : discTint,
        )}
      >
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <circle className="bk-press-arc" cx="12" cy="12" r="9.4" pathLength={LENGTH} />
          <path className="bk-press-tick" d="M7.9 12.5l2.8 2.7 5.4-5.9" pathLength={LENGTH} />
        </svg>
      </span>
      <span
        aria-hidden="true"
        className="bk-press-fill absolute inset-0 -z-10 bg-bk-primary-active"
        style={{ transformOrigin: rtl ? "right" : "left" }}
      />
      {placed && <span ref={green} aria-hidden="true" className="absolute inset-0 -z-10 bg-bk-success" />}
    </>
  );
}

/** Smaller than this share of their size the words would be hard to read. */
const SMALLEST = 0.7;

/**
 * As large as the room beside the disc allows: on one line, or on two where one
 * line would make the words clearly smaller and the button is high enough.
 */
function fit(words: HTMLElement, size: number): void {
  const line = words.closest<HTMLElement>(".bk-press-line");
  const button = words.closest("button");
  if (!line?.parentElement || !button) return;
  const set = (share: number, wraps: boolean) => {
    words.style.fontSize = `${size * share}em`;
    words.style.whiteSpace = wraps ? "normal" : "nowrap";
  };
  set(1, false);
  // Read while the words are at their widest: they push the row out to all the room there is.
  const room = line.parentElement.clientWidth;
  const fits = () => words.offsetWidth <= room && line.offsetHeight <= button.clientHeight - 6;
  if (room === 0 || fits()) return;
  const oneLine = Math.min(1, (room - 1) / words.offsetWidth);
  if (oneLine < 0.8) {
    for (let share = 1; share > Math.max(oneLine, SMALLEST); share -= 0.05) {
      set(share, true);
      if (fits()) return;
    }
  }
  set(Math.max(oneLine, SMALLEST), oneLine < SMALLEST);
}

/**
 * What the button says. <bdi>: the page is left to right, and the words end in
 * "…" or "!". On its way they are a little smaller than the button's own label.
 */
function Words({ textClass, onItsWay, children }: { textClass?: string; onItsWay: boolean; children: ReactNode }) {
  const size = onItsWay ? 0.88 : 1;
  const words = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    if (words.current) fit(words.current, size);
  }, [size]);
  return (
    <bdi className={cn("block", textClass)}>
      <span ref={words} className="inline-block text-balance" style={{ fontSize: `${size}em`, whiteSpace: "nowrap" }}>
        {children}
      </span>
    </bdi>
  );
}

/** One line high whatever the room: in a narrow button the words in front fall away, never the number. */
function OrderNumber({ label, value, rtl, atEdge }: { label: string; value: string; rtl: boolean; atEdge: boolean }) {
  return (
    <span
      className={cn(
        "flex h-[1.3em] flex-wrap gap-x-1.5 overflow-hidden font-bk-body text-[13px] font-bold leading-[1.3] tracking-normal",
        atEdge ? "justify-end" : "justify-center",
        !rtl && "flex-row-reverse",
      )}
    >
      <bdi className="tabular-nums">{value}</bdi>
      <span>{label}</span>
    </span>
  );
}

/** Wider words push the disc aside: it glides there instead of jumping. */
function glide(disc: HTMLElement, from: number): void {
  const speed = motionSpeed();
  if (speed === 0 || Math.abs(from) < 1) return;
  disc.animate({ transform: [`translateX(${from}px)`, "none"] }, { duration: 320 * speed, easing: "cubic-bezier(.3,0,.2,1)" });
}

/** Green opens from the disc until it covers the button, which gives a little. */
function openFrom(disc: HTMLElement, green: HTMLElement): void {
  const speed = motionSpeed();
  if (speed === 0) return;
  const from = disc.getBoundingClientRect();
  const over = green.getBoundingClientRect();
  const x = from.x + from.width / 2 - over.x;
  const y = from.y + from.height / 2 - over.y;
  const reach = Math.hypot(Math.max(x, over.width - x), Math.max(y, over.height - y));
  green.animate(
    { clipPath: [`circle(${from.width / 2}px at ${x}px ${y}px)`, `circle(${reach}px at ${x}px ${y}px)`] },
    { duration: 420 * speed, easing: "cubic-bezier(.4,0,.2,1)" },
  );
  green.closest("button")?.animate({ scale: ["1", "1.02", "1"] }, { duration: 380 * speed, delay: 120 * speed, easing: "ease-out" });
}

/**
 * The browser's back button can bring this page back exactly as it was left,
 * with the placed order still on its button. `ready` makes it a button for the
 * next order.
 */
export function useReadyOnReturn(ready: () => void): void {
  const latest = useRef(ready);
  useEffect(() => {
    latest.current = ready;
  });
  useEffect(() => {
    const shown = (event: PageTransitionEvent) => {
      if (event.persisted) latest.current();
    };
    window.addEventListener("pageshow", shown);
    return () => window.removeEventListener("pageshow", shown);
  }, []);
}
