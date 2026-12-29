"use client";

import { useState, type CSSProperties } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { MaterialIcon } from "../../helpers/primitives";
import { StoreLink } from "../../helpers/store-context";
import { useEarlyTap } from "../../helpers/use-early-tap";
import { Money, PickSheet, usePicks } from "./pick.client";
import type { Piece } from "./piece";
import { kitWord } from "./words";

/** Letters of a name that stands in two lines at full size. */
const LONG_NAME = 28;

/** Name, price and the button of the piece a scene has in front. `look` is what
 *  the look's own classes begin with; its sheet can size the name by its
 *  `--letters`. Give it the piece's id as its key. */
export function InFront({ piece, cta, look, her, locale }: { piece: Piece; cta: string; look: string; her?: boolean; locale: LocaleCode }) {
  const picks = usePicks([piece]);
  const [sheet, setSheet] = useState(false);
  const add = () => (picks.asks ? setSheet(true) : picks.add());
  const earlyTap = useEarlyTap(add);
  return (
    <>
      <div aria-live="polite" className={`${look}-who`} style={{ "--letters": piece.name.length } as CSSProperties}>
        <StoreLink href={piece.href} data-i18n-field data-long={piece.name.length > LONG_NAME || undefined} className={`${look}-name font-bk-display`}>
          {piece.name}
        </StoreLink>
        <Money amount={piece.price} locale={locale} className={`${look}-price font-bk-display`} />
      </div>
      {piece.soldOut || piece.onPage ? (
        <StoreLink href={piece.href} className={`${look}-go`}>
          {kitWord(piece.soldOut ? "sold_out" : "on_page", locale, undefined, her)}
        </StoreLink>
      ) : picks.added ? (
        <StoreLink href="/cart" className={`${look}-go`}>
          <MaterialIcon name="check" className="text-2xl" />
          <span role="status">{kitWord("to_cart", locale, undefined, her)}</span>
        </StoreLink>
      ) : (
        <button type="button" data-front-add={piece.id} {...earlyTap} onClick={add} className={`${look}-go`}>
          {cta}
        </button>
      )}
      {sheet && <PickSheet piece={piece} picks={picks} locale={locale} her={her} onClose={() => setSheet(false)} />}
    </>
  );
}
