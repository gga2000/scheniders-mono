"use client";

// The outfit's one button. Pieces without options go straight in the bag;
// otherwise it opens a sheet with one row of real choices per piece. The sheet
// goes as they are added, so they are seen flying from the figure to the bag,
// and the button leads there.

import type { LocaleCode } from "@scheniders/shared";
import { useEffect, useRef, type CSSProperties } from "react";
import { BottomSheet } from "../../../helpers/bottom-sheet";
import { chromeString } from "../../../helpers/chrome-strings";
import { StoreLink } from "../../../helpers/store-context";
import { Money, PickBody, usePicks } from "../pick.client";
import type { Piece } from "../piece";
import { kitWord } from "../words";

export function OutfitAdd({ pieces, label, locale }: { pieces: Piece[]; label: string; locale: LocaleCode }) {
  const picks = usePicks(pieces, [], true, () => document.querySelector<HTMLDialogElement>("dialog[open]")?.close());
  const toBag = useRef<HTMLAnchorElement>(null);
  // The button that was pressed is gone: whoever moves by keyboard goes on here.
  useEffect(() => {
    if (picks.added) toBag.current?.focus({ preventScroll: true });
  }, [picks.added]);
  const face = (
    <span className="t1o-face" style={{ "--words": label.length } as CSSProperties}>
      <span data-i18n-field="add_label_i18n">{label}</span>
      <Money amount={picks.total} locale={locale} className="t1o-total font-bk-display" />
    </span>
  );

  const added = picks.added && (
    <StoreLink ref={toBag} href="/cart" data-outfit-added className="t1o-add font-bk-body">
      <span role="status">{kitWord("added", locale)}</span>
      <span>{kitWord("to_cart", locale)}</span>
    </StoreLink>
  );

  if (!picks.asks) {
    return (
      added || (
        <button type="button" data-outfit-add onClick={() => picks.add()} className="t1o-add font-bk-body">
          {face}
        </button>
      )
    );
  }

  return (
    <>
      {added}
      <BottomSheet
        trigger={face}
        triggerClassName="t1o-add font-bk-body"
        title={kitWord(pieces.length > 1 ? "pick_all" : "add_one", locale)}
        closeLabel={chromeString("close", locale)}
        locale={locale}
        className="t1-sheet"
      >
        {/* On its way out the sheet still says what it asked. */}
        <PickBody pieces={pieces} picks={{ ...picks, added: false }} locale={locale} />
      </BottomSheet>
    </>
  );
}
