"use client";

// The label on an open box: the piece's name and price, its real sizes and
// colours to pick from, and the button that puts it in the bag. A label has
// room for two short questions; a piece that asks more opens the sheet.

import { useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { MaterialIcon } from "../../../helpers/primitives";
import { StoreLink } from "../../../helpers/store-context";
import { useEarlyTap } from "../../../helpers/use-early-tap";
import { Money, Options, PickSheet, PickStyle, usePicks } from "../pick.client";
import type { Piece } from "../piece";
import { kitWord } from "../words";

const MOST_QUESTIONS = 2;
const MOST_VALUES = 12;

export function BoxLabel({ piece, cta, locale }: { piece: Piece; cta: string; locale: LocaleCode }) {
  const picks = usePicks([piece], [], false);
  const [sheet, setSheet] = useState(false);
  const questions = piece.options.filter((o) => o.values.length > 1);
  const printed = !piece.onPage && questions.length <= MOST_QUESTIONS && questions.every((o) => o.values.length <= MOST_VALUES);
  const add = () => (printed ? picks.confirm() : setSheet(true));
  const earlyTap = useEarlyTap(add);
  const { gap, wanted, added } = picks;

  return (
    <div data-box-label={piece.id} className="t1b-tag t1b-label">
      <PickStyle />
      <div aria-live="polite" className="t1b-who">
        <StoreLink href={piece.href} data-i18n-field className="t1b-name font-bk-display">
          {piece.name}
        </StoreLink>
        <Money amount={picks.priceOf(piece, 0)} locale={locale} className="t1b-price font-bk-display" />
      </div>
      {printed && !piece.soldOut && questions.length > 0 && (
        <div className="t1b-asks font-bk-display">
          {questions.map((o) => (
            <Options key={o.name} piece={piece} option={o} picks={picks} />
          ))}
        </div>
      )}
      {piece.soldOut || piece.onPage ? (
        <StoreLink href={piece.href} className="t1b-add">
          {piece.soldOut ? kitWord("sold_out", locale) : cta}
        </StoreLink>
      ) : added ? (
        <StoreLink href="/cart" data-box-added className="t1b-add">
          <MaterialIcon name="check" className="text-2xl" />
          <span role="status">{kitWord("to_cart", locale)}</span>
        </StoreLink>
      ) : (
        <button type="button" data-box-add={piece.id} {...earlyTap} onClick={add} className="t1b-add">
          {printed && wanted && gap ? kitWord("pick", locale, { option: gap.o.name }) : kitWord("add_one", locale)}
        </button>
      )}
      {sheet && <PickSheet piece={piece} picks={picks} locale={locale} onClose={() => setSheet(false)} />}
    </div>
  );
}
