"use client";

import { memo, useRef, useState, type CSSProperties } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { useEarlyTap } from "../../../helpers/use-early-tap";
import { cn } from "../../../helpers/utils";
import { isCutOut } from "../cutout";
import { Money, PickSheet, usePicks } from "../pick.client";
import type { Piece } from "../piece";
import { kitWord } from "../words";
import { Hung } from "./hung";
import { around, hangers, loops, spotOf } from "./spots";
import { RailTitle } from "./title";
import { useRail } from "./use-rail";

/** The piece in front and the ones waiting beside it are sharp; the rest are
 *  seen edge on and in the shade, so a smaller file will do. */
const SHARP = { cut: "(min-width:1024px) 31vw, 100vw", print: "(min-width:1024px) 25vw, 64vw" };
const PLAIN = { cut: "(min-width:1024px) 24vw, 45vw", print: "(min-width:1024px) 16vw, 45vw" };

/** Letters of a name that stands in two lines at full size. */
const LONG_NAME = 28;

/** A hanger as the page arrives, before its code has: for both layouts, and
 *  in either reading direction. */
function standing(o: number, side: 1 | -1): CSSProperties {
  const phone = spotOf(o, false);
  const wide = spotOf(o, true);
  return {
    "--x": side * phone.x,
    "--x-wide": side * wide.x,
    "--turn": `${side * phone.turn}deg`,
    "--dark": phone.dark,
    zIndex: phone.layer,
  } as CSSProperties;
}

interface HangerProps {
  piece: Piece;
  /** Where it hangs when the page opens. */
  o: number;
  side: 1 | -1;
  sharp: boolean;
  /** The same piece once more, on a rail that goes round. */
  again: boolean;
}

const Hanger = memo(function Hanger({ piece, o, side, sharp, again }: HangerProps) {
  const kind = isCutOut(piece.image) ? "cut" : "print";
  return (
    <li aria-hidden={again || undefined} data-far={!spotOf(o, true).seen || undefined} className="t1r-place" style={standing(o, side)}>
      <StoreLink href={piece.href} aria-label={piece.name} tabIndex={again ? -1 : undefined} draggable={false} className="t1r-hanger">
        <Hung name={piece.name} image={piece.image} sizes={(sharp ? SHARP : PLAIN)[kind]} first={o === 0} dims />
      </StoreLink>
    </li>
  );
});

/** Name, price and the button of the piece in front. */
function InFront({ piece, cta, locale }: { piece: Piece; cta: string; locale: LocaleCode }) {
  const picks = usePicks([piece]);
  const [sheet, setSheet] = useState(false);
  const add = () => (picks.asks ? setSheet(true) : picks.add());
  const earlyTap = useEarlyTap(add);
  return (
    <>
      <div aria-live="polite" className="t1r-who">
        <StoreLink href={piece.href} data-i18n-field data-long={piece.name.length > LONG_NAME || undefined} className="t1r-name font-bk-display">
          {piece.name}
        </StoreLink>
        <Money amount={piece.price} locale={locale} className="t1r-price font-bk-display" />
      </div>
      {piece.soldOut || piece.onPage ? (
        <StoreLink href={piece.href} className="t1r-go">
          {kitWord(piece.soldOut ? "sold_out" : "on_page", locale, undefined, true)}
        </StoreLink>
      ) : picks.added ? (
        <StoreLink href="/cart" className="t1r-go">
          <MaterialIcon name="check" className="text-2xl" />
          <span role="status">{kitWord("to_cart", locale, undefined, true)}</span>
        </StoreLink>
      ) : (
        <button type="button" data-rail-add={piece.id} {...earlyTap} onClick={add} className="t1r-go">
          {cta}
        </button>
      )}
      {sheet && <PickSheet piece={piece} picks={picks} locale={locale} her onClose={() => setSheet(false)} />}
    </>
  );
}

/** `start`: the piece in front as the page opens. */
export function ClothesRailClient({ pieces, start, title, cta, locale }: { pieces: Piece[]; start: number; title: string; cta: string; locale: LocaleCode }) {
  const room = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLUListElement>(null);
  const [on, setOn] = useState(start);
  /** The piece the rail stands still at. */
  const [rest, setRest] = useState(start);
  const rtl = readsRtl(locale);
  const round = loops(pieces.length);
  useRail({ room, line }, { pieces: pieces.length, start, rtl }, setOn, setRest);
  const front = pieces[on] ?? pieces[0];
  const count = hangers(pieces.length);

  return (
    <section
      data-clothes-rail={pieces.length}
      data-prints={pieces.every((p) => !isCutOut(p.image)) || undefined}
      aria-label={title || undefined}
      className={cn("t1r-open font-bk-body", rtl ? "[direction:rtl]" : "[direction:ltr]")}
    >
      {title && <RailTitle as="h1" title={title} field="headline_i18n" className="t1r-title" />}
      <div ref={room} className="t1r-room">
        <div className="t1r-scene">
          <span aria-hidden="true" className="t1r-rod">
            <i data-end={rtl ? "right" : "left"} />
          </span>
          <ul ref={line} className="t1r-line">
            {Array.from({ length: count }, (_, i) => {
              const at = i % pieces.length;
              return (
                <Hanger
                  key={i}
                  piece={pieces[at]}
                  o={round ? around(start - i, count) : start - i}
                  side={rtl ? 1 : -1}
                  sharp={!round || Math.abs(around(rest - at, pieces.length)) <= 1}
                  again={i >= pieces.length}
                />
              );
            })}
          </ul>
        </div>
      </div>
      <div className="t1r-buy">
        <InFront key={front.id} piece={front} cta={cta} locale={locale} />
      </div>
    </section>
  );
}
