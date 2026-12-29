"use client";

import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { isCutOut } from "../cutout";
import { Money } from "../pick.client";
import type { Piece } from "../piece";
import { openOnPiece } from "./finest";
import { Lying } from "./lying";
import { GoldTitle } from "./title";
import { useLens, ZOOM } from "./use-lens";

/** The glass brings a shop's own photo closer than our cut-outs. */
const sizesOf = (image: string) => (isCutOut(image) ? "(min-width: 1024px) 40vw, 75vw" : "(min-width: 1024px) 50vw, 100vw");

export function JewelTrayClient({ pieces, title, cta, locale }: { pieces: Piece[]; title: string; cta: string; locale: LocaleCode }) {
  const scene = useRef<HTMLDivElement>(null);
  const room = useRef<HTMLElement>(null);
  const lens = useRef<HTMLDivElement>(null);
  const copy = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(0);
  const moveTo = useLens({ scene, room, lens, copy }, setOn);
  const piece = pieces[on] ?? pieces[0];

  useEffect(() => {
    const stop = new AbortController();
    for (const photo of copy.current?.querySelectorAll<HTMLImageElement>(".t1l-lies:not([data-cut]) img") ?? []) {
      if (photo.complete) openOnPiece(photo);
      else photo.addEventListener("load", () => openOnPiece(photo), { once: true, signal: stop.signal });
    }
    return () => stop.abort();
  }, [pieces]);

  // A piece beside the glass is first looked at; under the glass it opens.
  const look = (i: number) => (e: MouseEvent) => {
    if (i === on || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    moveTo(i);
  };

  return (
    <section
      data-jewel-tray={pieces.length}
      data-ltr={!readsRtl(locale) || undefined}
      aria-label={title || undefined}
      className={cn("t1l-tray font-bk-body", readsRtl(locale) ? "[direction:rtl]" : "[direction:ltr]")}
      style={{ "--z": ZOOM } as CSSProperties}
    >
      <div ref={scene} className="t1l-scene">
        {title && <GoldTitle as="h1" title={title} className="t1l-title" />}
        {pieces.map((p, i) => (
          <StoreLink
            key={p.id}
            href={p.href}
            data-place={i}
            data-on={i === on || undefined}
            draggable={false}
            aria-label={p.name}
            onClick={look(i)}
            onFocus={(e) => e.currentTarget.matches(":focus-visible") && moveTo(i)}
            className="t1l-piece"
          >
            <Lying name={p.name} image={p.image} sizes={sizesOf(p.image)} first={i === 0} />
          </StoreLink>
        ))}
        <i ref={room} aria-hidden="true" className="t1l-room" />
        <div ref={lens} className="t1l-lens">
          <div aria-hidden="true" data-turns="" className="t1l-lens-shade" />
          <div className="t1l-lens-in">
            <div aria-hidden="true" className="t1l-glass">
              <div ref={copy} className="t1l-copy">
                {title && <GoldTitle as="span" title={title} ghost className="t1l-title" />}
                {pieces.map((p, i) => (
                  <span key={p.id} data-place={i} className="t1l-piece">
                    <Lying name={p.name} image={p.image} sizes={sizesOf(p.image)} first={i === 0} />
                  </span>
                ))}
              </div>
            </div>
            <i aria-hidden="true" data-turns="" className="t1l-grip" />
            {/* The button below names the same link. */}
            <StoreLink href={piece.href} tabIndex={-1} aria-hidden="true" draggable={false} className="t1l-open" />
            <i aria-hidden="true" data-turns="" className="t1l-rim" />
          </div>
        </div>
      </div>
      <div className="t1l-buy">
        <div key={piece.id} className="t1l-who">
          <p data-i18n-field className="t1l-name font-bk-display">
            {piece.name}
          </p>
          <Money amount={piece.price} locale={locale} className="t1l-price" />
        </div>
        <StoreLink href={piece.href} className="t1l-go">
          {cta}
        </StoreLink>
      </div>
    </section>
  );
}
