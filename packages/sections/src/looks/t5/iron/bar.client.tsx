"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { formatPrice } from "../../../helpers/format";
import { cn } from "../../../helpers/utils";
import type { ProductTile } from "../../t4/shell/product-tile";
import { useAddAll } from "../../t4/shell/use-add-all";
import { HeroWords, wayOf } from "../hero";
import { buzz, useStill } from "../press";

/** The bar and the plates of the photo, as the shop sells them. */
export interface ForSale {
  bar: ProductTile | null;
  /** In the order they go on the bar; one tap buys two of each. */
  plates: readonly ProductTile[];
  buy: string;
  bought: string;
  locale: LocaleCode;
}

export interface BarProps {
  /** The bar alone, in kilos. */
  bar: number;
  /** One side of the bar, biggest plate first. Each counts twice. */
  plates: readonly number[];
  unit: string;
  addLabel: string;
  removeLabel: string;
  /** The photo of the empty bar, then the shadow, then one cut-out for each plate. */
  base: ReactNode;
  shadow: ReactNode;
  discs: readonly ReactNode[];
  heading: string;
  cta: string;
  href: string;
  rtl: boolean;
  /** Set when every piece can be bought. */
  forSale?: ForSale;
}

/** Total on the bar after `loaded` plates went on each side. */
export function kilosOn(bar: number, plates: readonly number[], loaded: number): number {
  return plates.slice(0, loaded).reduce((sum, plate) => sum + plate * 2, bar);
}

/**
 * An empty bar that loads itself once when it comes into view, then belongs
 * to the visitor: plus puts the next plate on, minus takes the last one off,
 * and the button buys what is on the bar. The number stands between the title
 * and the bar, so a silent copy of the title keeps its place on the wall.
 */
export function Bar({ bar, plates, unit, addLabel, removeLabel, base, shadow, discs, forSale, ...words }: BarProps) {
  const root = useRef<HTMLDivElement>(null);
  const number = useRef<HTMLSpanElement>(null);
  const shown = useRef(bar);
  const [loaded, setLoaded] = useState(0);
  const [mine, setMine] = useState(false);
  const [bought, setBought] = useState(false);
  const addAll = useAddAll();
  const still = useStill();
  const total = kilosOn(bar, plates, loaded);
  const most = kilosOn(bar, plates, plates.length);

  // The first load happens by itself, one plate after the other.
  useEffect(() => {
    const element = root.current;
    if (!element || mine || loaded >= plates.length) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const watcher = new IntersectionObserver(
      ([entry]) => {
        clearTimeout(timer);
        if (entry?.isIntersecting) timer = setTimeout(() => setLoaded(loaded + 1), still ? 0 : loaded === 0 ? 700 : 620);
      },
      { threshold: 0.4 },
    );
    watcher.observe(element);
    return () => {
      clearTimeout(timer);
      watcher.disconnect();
    };
  }, [loaded, mine, plates.length, still]);

  // The number climbs while the plate slides, and lands with it.
  useEffect(() => {
    const from = shown.current;
    if (from === total) return;
    const start = performance.now();
    let id = requestAnimationFrame(function climb(now: number) {
      const t = still ? 1 : Math.min(1, (now - start) / 380);
      shown.current = Math.round((from + (total - from) * t) / 5) * 5;
      if (t >= 1) shown.current = total;
      if (number.current) number.current.textContent = String(shown.current);
      if (t < 1) id = requestAnimationFrame(climb);
    });
    return () => cancelAnimationFrame(id);
  }, [total, still]);

  const change = (step: 1 | -1) => {
    setMine(true);
    setBought(false);
    setLoaded((now) => Math.min(plates.length, Math.max(0, now + step)));
    buzz(step > 0 ? [0, 0, 260, 22] : 12);
    root.current?.closest("section")?.setAttribute("data-played", "");
  };

  const pieces = forSale
    ? [...(forSale.bar ? [{ item: forSale.bar, qty: 1 }] : []), ...forSale.plates.slice(0, loaded).map((item) => ({ item, qty: 2 }))]
    : [];
  const price = forSale && formatPrice(pieces.reduce((sum, { item, qty }) => sum + item.price * qty, 0), forSale.locale);
  const buyButton = forSale && mine && loaded > 0 && (
    <button
      type="button"
      className="bk-h5-cta bk-lb-buy"
      aria-label={`${bought ? forSale.bought : forSale.buy} ${price}: ${pieces.map(({ item, qty }) => `${qty} × ${item.name}`).join(words.rtl ? "، " : ", ")}`}
      onClick={() => {
        if (bought) return;
        addAll(pieces);
        setBought(true);
      }}
    >
      <span aria-live="polite">{bought ? forSale.bought : forSale.buy}</span>
      <small>
        <bdi>{price}</bdi>
      </small>
    </button>
  );

  return (
    <>
      <div className="bk-lb-scene" ref={root} data-loaded={loaded}>
        {base}
        <div className={cn("bk-lb-wall", wayOf(words.rtl))} aria-hidden="true">
          <p className="bk-h5-title">{words.heading}</p>
          <div className="bk-lb-room">
            <p className="bk-lb-kilos" data-ltr={words.rtl ? undefined : ""} style={{ "--digits": most > 99 ? 0.66 : 1 } as CSSProperties}>
              <span ref={number}>{bar}</span>
              <small>{unit}</small>
            </p>
          </div>
        </div>
        <p className="sr-only" aria-live="polite">
          {total} {unit}
        </p>
        <div className="bk-lb-shadow" data-on={loaded > 0 || undefined}>
          {shadow}
        </div>
        {discs.slice(0, plates.length).map((disc, index) => (
          <div key={index} className={cn("bk-lb-disc", `bk-lb-disc${index + 1}`)} data-on={index < loaded || undefined}>
            {disc}
          </div>
        ))}
        {loaded > 0 ? <span key={loaded} className="bk-lb-chalk" aria-hidden="true" /> : null}
      </div>
      <HeroWords
        {...words}
        action={buyButton || undefined}
        beside={
          <>
            <button type="button" className="bk-lb-hand" aria-label={removeLabel} disabled={loaded === 0} onClick={() => change(-1)}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M5 12h14" />
              </svg>
            </button>
            <button
              type="button"
              className="bk-lb-hand"
              aria-label={addLabel}
              disabled={loaded === plates.length}
              onClick={() => change(1)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </button>
          </>
        }
      />
    </>
  );
}
