"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { isOptimizableImageHost } from "../../../helpers/image";
import { StoreLink } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { useLoupe, ZOOM } from "./use-loupe";
import { trayArea, trayPlanVars } from "./tray-layout";

export interface TrayPiece {
  id: string;
  href: string;
  name: string;
  image: string;
  price: { amount: string; currency: string };
}

const SIZES = "(max-width: 767px) 60vw, 34vw";
const SIZES_CLOSE = "(max-width: 767px) 130vw, 75vw";

function PiecePhoto({ src, first = false, close = false }: { src: string; first?: boolean; close?: boolean }) {
  return (
    <Image
      src={src}
      alt=""
      fill
      draggable={false}
      priority={first}
      sizes={close ? SIZES_CLOSE : SIZES}
      unoptimized={!isOptimizableImageHost(src)}
      className="object-cover"
    />
  );
}

/** The tray again, ZOOM times larger, seen through the glass. The sharp photo
 *  of a piece is fetched only once the loupe has been over it. */
function Loupe({ pieces, seen, lens, copy }: { pieces: TrayPiece[]; seen: ReadonlySet<number>; lens: RefObject<HTMLDivElement | null>; copy: RefObject<HTMLDivElement | null> }) {
  return (
    <div ref={lens} data-loupe aria-hidden="true" className="lz-loupe">
      <div className="lz-loupe-glass">
        <div ref={copy} className="lz-loupe-copy lz-tray-grid" style={{ "--k": ZOOM } as CSSProperties}>
          {pieces.map((p, i) => (
            <span key={p.id} className="lz-well" style={{ gridArea: trayArea(i) }}>
              <PiecePhoto src={p.image} />
              {seen.has(i) && <PiecePhoto src={p.image} close />}
            </span>
          ))}
        </div>
      </div>
      <div className="lz-loupe-rim" />
    </div>
  );
}

export function JewelTrayClient({ pieces, loupe, cta, note }: { pieces: TrayPiece[]; loupe: boolean; cta: string; note: string }) {
  const grid = useRef<HTMLDivElement>(null);
  const lens = useRef<HTMLDivElement>(null);
  const copy = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [seen, setSeen] = useState<ReadonlySet<number>>(() => new Set([0]));
  // The loupe is drawn only in the browser: without JavaScript nothing lies
  // over the links.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(loupe), [loupe]);

  const show = (i: number) => {
    setActive(i);
    setSeen((s) => (s.has(i) ? s : new Set(s).add(i)));
  };
  const restOn = useLoupe({ on: mounted, grid, lens, copy, onPiece: show });
  const piece = pieces[active] ?? pieces[0];

  return (
    <>
      <div className="lz-tray" style={trayPlanVars(pieces.length) as CSSProperties}>
        <div ref={grid} className="lz-tray-grid">
          {pieces.map((p, i) => (
            <StoreLink
              key={p.id}
              href={p.href}
              data-place={i}
              aria-label={`${p.name} ${p.price.amount} ${p.price.currency}`}
              onFocus={() => {
                show(i);
                restOn(i);
              }}
              draggable={false}
              className="lz-well lz-place"
              style={{ gridArea: trayArea(i) }}
            >
              <PiecePhoto src={p.image} first={i === 0} />
            </StoreLink>
          ))}
          {mounted && <Loupe pieces={pieces} seen={seen} lens={lens} copy={copy} />}
        </div>
      </div>

      <div data-readout={piece.id} className="mt-5 flex min-h-[4.5rem] items-center justify-between gap-4 px-2 md:mt-7 md:px-0">
        <div key={piece.id} className="lz-readout min-w-0 md:flex md:items-baseline md:gap-6">
          <p className="line-clamp-2 font-bk-body text-lg font-semibold leading-[1.65] text-bk-ink md:text-2xl md:leading-[1.65]">{piece.name}</p>
          <p className="mt-0.5 whitespace-nowrap font-bk-body text-base tabular-nums text-bk-ink-soft md:text-lg">
            <bdi>{piece.price.amount}</bdi> <span className="text-[0.8em]">{piece.price.currency}</span>
          </p>
        </div>
        <StoreLink
          href={piece.href}
          className={cn("inline-flex min-h-12 shrink-0 items-center rounded-bk-input bg-bk-primary px-5 font-bk-body text-[0.9375rem] font-semibold text-bk-on-primary md:px-8 md:text-base", PRESSABLE)}
        >
          {cta}
        </StoreLink>
      </div>
      {note && (
        <p data-i18n-field="note_i18n" className="mt-3 px-2 font-bk-body text-sm leading-relaxed text-bk-ink-soft md:px-0">
          {note}
        </p>
      )}
    </>
  );
}
