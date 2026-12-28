"use client";

// The shop's tools on a steel wall. The page opens on their painted places, and
// the tools land there one after another; the first comes half off again and
// shows what is behind it. A tap takes a tool into the hand: its place stays
// empty and the button under the wall says its name and price; a second tap
// opens it. A tap on another tool, or on the wall, hangs it back. What lies in
// the cart has a tag on its hook that says so, and a tool itself is not on the
// wall then: its place is empty. On a phone the wall slides sideways under the
// finger.

import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { useCart, useCartHydrated } from "../../../helpers/cart-store";
import { formatPriceParts } from "../../../helpers/format";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { buzz } from "../../t5/press";
import { T2Icon } from "../icons";
import { t2String } from "../kit";
import { Holds, Hung } from "./hung";
import { heldTool, PRINT_HOOK, type Spot } from "./tools";

export interface WallTool {
  id: string;
  name: string;
  href: string;
  src: string;
  price: number;
}

const TAKEN = 14;
const HUNG_BACK = [10, 40, 22];
/** The first tool goes home after this long, and the next ones follow. */
const HOME = { after: 420, step: 130 };

const vars = (v: Record<string, string | number>) => v as CSSProperties;

export function ToolWall({ tools, spots, cta, locale }: { tools: WallTool[]; spots: readonly Spot[]; cta: { label: string; href: string }; locale: LocaleCode }) {
  const [up, setUp] = useState<string | null>(null);
  /** Tools that have been in the hand: they go home at once, not in the opening's
   *  order. From the first of them on, every tool hangs at home. */
  const [moved, setMoved] = useState<readonly string[]>([]);
  const wall = useRef<HTMLDivElement | null>(null);
  const cartLoaded = useCartHydrated();
  const cart = useCart((s) => s.items);
  const inHand = tools.find((t) => t.id === up);

  // A tool that slides out of sight goes back on its hook.
  useEffect(() => {
    const item = up && wall.current?.querySelector(".is-up");
    if (!item) return;
    const watch = new IntersectionObserver(([seen]) => !seen.isIntersecting && setUp(null), { threshold: 0.3 });
    watch.observe(item);
    return () => watch.disconnect();
  }, [up]);

  const take = (e: MouseEvent, id: string) => {
    // Enter on the link, and a second tap, open the product.
    if (e.detail === 0 || e.metaKey || e.ctrlKey || up === id) return;
    e.preventDefault();
    buzz(TAKEN);
    setUp(id);
    setMoved((ids) => (ids.includes(id) ? ids : [...ids, id]));
  };
  const hangBack = (e: MouseEvent) => {
    if (!up || (e.target as Element).closest("a")) return;
    buzz(HUNG_BACK);
    setUp(null);
  };

  const price = inHand && formatPriceParts(inHand.price, locale);
  return (
    <>
      <div ref={wall} className="ws-rack" onClick={hangBack} hidden={tools.length === 0}>
        <div className="ws-sheet">
          {tools.map((tool, i) => {
            const held = heldTool(tool.src);
            const [left, top, size] = spots[i];
            const pins = held?.pins ?? [PRINT_HOOK];
            const hook = pins[Math.floor(pins.length / 2)];
            const isUp = up === tool.id;
            const inCart = !isUp && cartLoaded && cart.some((item) => item.product_id === tool.id);
            const isOff = i === 0 && moved.length === 0;
            // The first tool, when another one was taken before it.
            const wasOff = i === 0 && !isOff && !moved.includes(tool.id);
            return (
              <StoreLink
                key={tool.id}
                href={tool.href}
                aria-label={inCart ? `${tool.name}${locale === "en" ? ", " : "، "}${t2String("in_cart", locale)}` : tool.name}
                data-tool={tool.id}
                data-takes-shape={held ? undefined : ""}
                draggable={false}
                onClick={(e) => take(e, tool.id)}
                className={cn("ws-item", held ? "is-tool" : "is-print", top > 40 && "is-low", isUp ? "is-up" : inCart && held ? "is-gone" : isOff ? "is-off" : "is-home")}
                style={vars({ "--x": `${left}%`, "--y": `${top}%`, "--size": size / 100, ...(held && { "--from": held.from, "--wide": held.to - held.from }), "--turn": `${(i % 2 ? 1 : -1) * (held ? 13 : 8)}deg`, "--after": wasOff || moved.includes(tool.id) ? "0s" : `${HOME.after + i * HOME.step}ms`, ...(wasOff && { "--start": "var(--off)" }), ...(held && { "--shape": `url(${held.place})` }) })}
              >
                <span className="ws-square">
                  <span aria-hidden="true" className="ws-place" />
                  <span className="ws-tool">
                    <span aria-hidden="true" className="ws-shade">
                      <span />
                    </span>
                    <Hung src={tool.src} priority={i < 2} sizes="(max-width:1023px) 88vw, 34vw" />
                  </span>
                  {inCart && (
                    <span className="ws-taken" style={vars({ "--at": `${hook[0]}%`, "--down": `${hook[1]}%` })}>
                      <span className="ws-tag flex items-center gap-1.5 whitespace-nowrap font-bk-body font-bold text-bk-ink">
                        <T2Icon name="check" className="h-[1.2em] w-[1.2em] shrink-0 [stroke-width:2.6]" />
                        {t2String("in_cart", locale)}
                      </span>
                    </span>
                  )}
                  <Holds src={tool.src} />
                </span>
              </StoreLink>
            );
          })}
        </div>
      </div>
      {(cta.label || inHand) && (
        <div className="ws-act">
          <StoreLink
            key={inHand?.id ?? "all"}
            href={inHand?.href ?? cta.href}
            className={cn("ws-button flex h-16 w-full items-center gap-4 bg-bk-primary px-5 font-bk-display text-bk-on-primary transition-transform duration-bk-fast active:scale-[0.98] motion-reduce:transition-none lg:h-[76px] lg:px-7", inHand && "ws-turned")}
          >
            {inHand && price ? (
              <>
                <span className="min-w-0 flex-1 truncate text-[17px] font-extrabold leading-[1.5] lg:text-[20px]">{inHand.name}</span>
                <span className="shrink-0 whitespace-nowrap text-[23px] font-black leading-none lg:text-[28px]">
                  <bdi>{price.amount}</bdi> <span className="font-bk-body text-[12px] font-medium">{price.currency}</span>
                </span>
              </>
            ) : (
              <span data-i18n-field="cta_label_i18n" className="flex-1 text-[21px] font-black lg:text-[25px]">
                {cta.label}
              </span>
            )}
            <T2Icon name={locale === "en" ? "forward" : "back"} className="h-6 w-6 shrink-0" />
          </StoreLink>
        </div>
      )}
    </>
  );
}
