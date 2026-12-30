"use client";

// The outfit's one button. Pieces without options go straight in the bag;
// otherwise it opens a sheet with one row of real choices per piece.

import type { LocaleCode } from "@scheniders/shared";
import type { CSSProperties } from "react";
import { BottomSheet } from "../../../helpers/bottom-sheet";
import { chromeString } from "../../../helpers/chrome-strings";
import { StoreLink } from "../../../helpers/store-context";
import { Money, PickBody, usePicks } from "../pick.client";
import type { Piece } from "../piece";
import { kitWord } from "../words";

export function OutfitAdd({ pieces, label, locale }: { pieces: Piece[]; label: string; locale: LocaleCode }) {
  const picks = usePicks(pieces);
  const face = (
    <span className="t1o-face" style={{ "--words": label.length } as CSSProperties}>
      <span data-i18n-field="add_label_i18n">{label}</span>
      <Money amount={picks.total} locale={locale} className="t1o-total font-bk-display" />
    </span>
  );

  if (!picks.asks) {
    return picks.added ? (
      <StoreLink href="/cart" data-outfit-added className="t1o-add font-bk-body">
        <span role="status">{kitWord("added", locale)}</span>
        <span>{kitWord("to_cart", locale)}</span>
      </StoreLink>
    ) : (
      <button type="button" data-outfit-add onClick={() => picks.add()} className="t1o-add font-bk-body">
        {face}
      </button>
    );
  }

  return (
    <BottomSheet
      trigger={face}
      triggerClassName="t1o-add font-bk-body"
      title={kitWord(picks.added ? "added" : pieces.length > 1 ? "pick_all" : "add_one", locale)}
      closeLabel={chromeString("close", locale)}
      locale={locale}
      onOpen={picks.again}
      className="t1-sheet"
    >
      <PickBody pieces={pieces} picks={picks} locale={locale} />
    </BottomSheet>
  );
}
