// =====================================================================
// The order pages of a look
// =====================================================================
// The cart, the checkout and the thank-you page hold the shop's money rules,
// so a look never draws its own. It dresses the shared ones: the look's
// stylesheet is printed beside the section, and the section's browser half,
// still holding its `look_id`, marks its parts (`data-dressed`) for that
// stylesheet to lay out. With no look, or one this deploy does not know, the
// section draws itself as in every other store.
//
// An empty cart shows a few of the shop's pieces in the look's own card, one
// tap from the cart they fill. They are drawn here, on the server, because
// the browser half never receives the catalogue. So is what a look adds to the
// opening of the thank-you page and of the tracker.
// =====================================================================

import type { ComponentType, ReactNode } from "react";
import type { ClientSectionContext, SectionRenderContext } from "../_types";
import { toClientContext, withClientContext } from "../helpers/client-context";
import { editorialUnitsLeft } from "../helpers/editorial-card";
import { lookGrid, lookLinePhotos, lookOrders, lookScene, lookTrackTitle } from "./index";
import type { LinePhotoSizes, OrderScene } from "./types";

/** Pieces an empty cart shows. */
const MOST_PIECES = 4;
/** Two in a row, an odd last one alone in its row; three beside each other
 *  where a computer has the room. */
const pieceSizes = (count: number, i: number): string => {
  const alone = count % 2 === 1 && i === count - 1;
  return `(min-width:1280px) ${count === 3 ? 24 : 36}vw, (min-width:1024px) ${alone ? 67 : 34}vw, ${alone ? 100 : 50}vw`;
};

function piecesOf(look: string | undefined, ctx: SectionRenderContext): ReactNode {
  const Card = lookGrid(look)?.Card;
  const shown = ctx.products.filter((p) => p.image_url && editorialUnitsLeft(p) > 0).slice(0, MOST_PIECES);
  if (!Card || shown.length === 0) return undefined;
  return (
    <div data-empty-pieces={shown.length}>
      {shown.map((product, i) => (
        <Card key={product.id} product={product} locale={ctx.runtime.locale} index={i} priority={false} sizes={pieceSizes(shown.length, i)} />
      ))}
    </div>
  );
}

/** Whether a page with these sections shows the shop's pieces while the cart
 *  is empty, so the page has to load a few. */
export const emptyCartShowsPieces = (sections: readonly { type: string; base?: Record<string, unknown> | null }[]): boolean =>
  sections.some(({ type, base }) => {
    const look = type === "cart_line_items" ? base?.look_id : undefined;
    return typeof look === "string" && lookOrders(look) !== null && lookGrid(look) !== null;
  });

export function withOrderLook<P extends { look_id?: string }>(
  Render: ComponentType<{ props: P; ctx: ClientSectionContext; pieces?: ReactNode; scene?: ReactNode; linePhotos?: LinePhotoSizes; titleShape?: number }>,
  { pieces: wantsPieces = false, scene }: { pieces?: boolean; scene?: OrderScene } = {},
): ComponentType<{ props: P; ctx: SectionRenderContext }> {
  const Shared = withClientContext(Render);
  return function OrderSection({ props, ctx }: { props: P; ctx: SectionRenderContext }) {
    const Dress = lookOrders(props.look_id);
    if (!Dress) return <Shared props={props.look_id === undefined ? props : { ...props, look_id: undefined }} ctx={ctx} />;
    const pieces = wantsPieces ? piecesOf(props.look_id, ctx) : undefined;
    const Scene = scene ? lookScene(scene, props.look_id) : null;
    return (
      <>
        <Dress cards={pieces !== undefined} />
        <Render
          props={props}
          ctx={toClientContext(ctx)}
          pieces={pieces}
          scene={Scene ? <Scene locale={ctx.runtime.locale} /> : undefined}
          linePhotos={wantsPieces ? lookLinePhotos(props.look_id) : undefined}
          titleShape={scene === "track" ? lookTrackTitle(props.look_id) : undefined}
        />
      </>
    );
  };
}
