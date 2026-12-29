"use client";

// Livery's shelf once the shopper has written their car: what fits stands
// first, or goes up under the plate (answer.ts). Before that, on a page without
// the plate and on the server it is the plain grid. The cards themselves are
// drawn on the server.

import { Fragment, useEffect, useId, useMemo, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { joinShelf, useCarAnswer } from "./answer";

export function CarShelf({ ids, cards, className }: { ids: string[]; cards: ReactNode[]; className: string }) {
  const id = useId();
  const { fits, from, wall } = useCarAnswer();
  useEffect(() => joinShelf(id, { ids, className }), [id, ids, className]);
  const { first, rest } = useMemo(() => {
    const card = (product: string) => <Fragment key={product}>{cards[ids.indexOf(product)]}</Fragment>;
    return { first: fits.filter((product) => ids.includes(product)).map(card), rest: ids.filter((product) => !fits.includes(product)).map(card) };
  }, [fits, ids, cards]);
  const up = from === id && wall;
  return (
    <>
      {up && createPortal(first, wall)}
      <div data-layer="cards" data-layer-label="Product cards" className={className}>
        {!up && first}
        {rest}
      </div>
    </>
  );
}
