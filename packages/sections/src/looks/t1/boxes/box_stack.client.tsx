"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import type { LocaleCode } from "@scheniders/shared";
import { Fit, hangs, posterLines } from "../../../helpers/fit";
import { glide } from "../../../helpers/glide";
import { isOptimizableImageHost } from "../../../helpers/image";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { isCutOut, isWideCutOut } from "../cutout";
import { Money } from "../pick.client";
import type { Piece } from "../piece";
import { BoxLabel } from "./box-label.client";
import { boxTone } from "./box-parts";

/** Letters in one line of the title: one line where the screen is short or
 *  wide, a stack of short lines on a tall phone. */
const LONG_LINE = 15;
const SHORT_LINE = 7;

/** How far each closed box is pushed out of the tower's line (px). */
const PUSH = [7, -6, 4, -9, 3];

/** A box, and the name and price printed on it, keep their names through a
 *  move, so the browser carries them across. */
const boxName = (i: number) => ({ viewTransitionName: `t1b-${i}`, "--says": `t1b-says-${i}`, "--costs": `t1b-costs-${i}` }) as CSSProperties;

export function BoxStackClient({ boxes, heading, hint, cta, locale }: { boxes: Piece[]; heading: string; hint: string; cta: string; locale: LocaleCode }) {
  const root = useRef<HTMLElement>(null);
  // Which box stands where: the first is open, the others are the tower.
  const [order, setOrder] = useState(() => boxes.map((_, i) => i));
  const [near, setNear] = useState(false);
  // The place in the tower that last gave its box and took the open one.
  const [gave, setGave] = useState(0);
  const [open, ...tower] = order;

  // What is in the closed boxes loads once the first screen is done, so no
  // box opens on nothing.
  useEffect(() => {
    const id = window.setTimeout(() => setNear(true), 1500);
    return () => window.clearTimeout(id);
  }, []);

  // The open box may have scrolled away under the tower.
  const show = () => {
    const box = root.current;
    if (!box || box.getBoundingClientRect().top >= -80) return;
    box.scrollIntoView({ block: "start", behavior: typeof document.startViewTransition === "function" ? "instant" : "smooth" });
  };

  // The box comes forward and the open one goes back in its place.
  const pull = (at: number) => (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    flushSync(() => setGave(at));
    glide(() => setOrder((o) => o.map((i, k) => (k === 0 ? o[at] : k === at ? o[0] : i))), show);
  };

  const long = posterLines(heading, LONG_LINE, 2);
  const short = posterLines(heading, SHORT_LINE, 3);

  return (
    <section
      ref={root}
      data-box-stack={boxes.length}
      aria-label={heading || undefined}
      className={cn("t1b-stack font-bk-body", readsRtl(locale) ? "[direction:rtl]" : "[direction:ltr]")}
      style={{ "--n": tower.length, "--long": long.length, "--short": short.length } as CSSProperties}
    >
      <div className="t1b-stage" data-carried={gave > 0 || undefined}>
        {heading && (
          <h1 className="t1b-title font-bk-display">
            <span className="t1b-title-long">
              {long.map((line, i) => (
                <Fit key={i} text={line} field={long.length === 1 ? "heading_i18n" : undefined} />
              ))}
            </span>
            <span className="t1b-title-short">
              {short.map((line, i) => (
                <Fit key={i} text={line} ghost className={i > 0 && hangs(short[i - 1]) ? "fit-marked" : undefined} />
              ))}
            </span>
          </h1>
        )}
        <div className="t1b-in">
          <i key={open} aria-hidden="true" className="t1b-paper" data-tone={boxTone(open)} />
          {boxes.map(
            (p, i) =>
              p.image && (
                // The label below names the same link.
                <StoreLink
                  key={p.id}
                  href={p.href}
                  tabIndex={-1}
                  aria-hidden="true"
                  data-pair
                  data-on={i === open || undefined}
                  data-cut={isCutOut(p.image) || undefined}
                  data-wide={isWideCutOut(p.image) || undefined}
                  className="t1b-pair"
                >
                  <span>
                    <Image
                      src={p.image}
                      alt=""
                      fill
                      loading={i === 0 || near ? "eager" : "lazy"}
                      fetchPriority={i === 0 ? "high" : undefined}
                      sizes="(min-width: 1024px) 48vw, 100vw"
                      unoptimized={!isOptimizableImageHost(p.image)}
                    />
                  </span>
                </StoreLink>
              ),
          )}
          <i key={`nest-${open}`} aria-hidden="true" className="t1b-nest" />
        </div>
        <div className="t1b-front t1b-open" data-tone={boxTone(open)} style={boxName(open)}>
          <i key={open} aria-hidden="true" className="t1b-lid t1b-off" />
          <BoxLabel key={boxes[open].id} piece={boxes[open]} cta={cta} locale={locale} />
        </div>
      </div>
      {tower.length > 0 && (
        <div className="t1b-tower">
          {hint && (
            <p data-i18n-field="hint_i18n" className="t1b-hint">
              {hint}
            </p>
          )}
          <ul>
            {tower.map((i, at) => (
              <li key={at} data-gave={at + 1 === gave || undefined} style={{ "--at": at, "--push": `${PUSH[at % PUSH.length]}px` } as CSSProperties}>
                <StoreLink href={boxes[i].href} onClick={pull(at + 1)} data-box={boxes[i].id} data-tone={boxTone(i)} className="t1b-box" style={boxName(i)}>
                  <span className="t1b-lid" />
                  <span className="t1b-front">
                    <span className="t1b-tag">
                      <span data-i18n-field className="t1b-tag-name">
                        {boxes[i].name}
                      </span>
                      <Money amount={boxes[i].price} locale={locale} className="t1b-tag-price font-bk-display" />
                    </span>
                  </span>
                </StoreLink>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
