// Express add to cart (`add_to_cart`, slice 1g): the «أضف للسلة» tile that
// sits between the WhatsApp tile and the submit, and the line under the
// order buttons that confirms an add and links to the cart.
// `useExpressCartAdd` is the one add path: the tile here and the dock's
// cart segment (`cta_layout: "dock"`, slice 1i) both call it.
//
// The tile is a `type="button"` inside the order form: it never submits
// the order and never runs the form's validation. It adds what the form
// would order — the chosen variant and the stepper's quantity at the
// receipt's unit price — or, while a variant is still owed, asks for it
// exactly as a submit would. The cart never holds more of the line than
// the stepper allows (stock and max_qty, `m.maxQty`): a tap adds only what
// is left, and with nothing left it adds nothing and says so. The cart
// store's own merge is uncapped for its other callers. The AddToCart pixel
// fires as on
// pdp_add_to_cart; in draft view no pixel and no funnel sink is installed
// (storefront layout / v2-page), so the call records nothing there.
//
// Colours (D4): the tile is an ink outline on the surface — yellow fills
// stay on the order actions; the confirmation's check is the success green.

import { cn, pixelContentsFromItems } from "@scheniders/shared";
import type { LocaleCode } from "@scheniders/shared";
import { loadSavedCart, useCart } from "../helpers/cart-store";
import { trackPixel } from "../helpers/pixels";
import { MaterialIcon } from "../helpers/primitives";
import { useEarlyTap } from "../helpers/use-early-tap";
import { StoreLink } from "../helpers/store-context";
import { cartQuantityOf, expressCartLine } from "./cart-line";
import type { ExpressModel } from "./model";
import { readsRtl, xs } from "./text";

/** What a tap did: `inCart` is how many of the line the cart now holds. */
export type CartAddOutcome = { added: boolean; inCart: number };

/** The confirmation's state; `seq` counts taps so each one re-announces. */
export type CartNote = CartAddOutcome & { seq: number };

/** The «أضف للسلة» tap, shared by the row's tile and the dock's segment
 *  (`cta_layout: "dock"`). While a variant is owed it asks for it, exactly
 *  as a submit would. It adds what the form would order, capped at what is
 *  left of `m.maxQty` (nothing left → nothing added, and the outcome says
 *  so), and fires AddToCart like pdp_add_to_cart. */
export function useExpressCartAdd(
  m: ExpressModel,
  onAdded: (outcome: CartAddOutcome) => void,
): () => void {
  const addItem = useCart((s) => s.addItem);

  return function add() {
    if (m.chosen.needsVariant) {
      m.focusVariantChoice();
      return;
    }
    const variant = m.chosen.variant;
    loadSavedCart();
    const inCart = cartQuantityOf(useCart.getState().items, m.product.id, variant?.id ?? null);
    const qty = Math.min(m.qty, m.maxQty - inCart);
    if (qty <= 0) {
      onAdded({ added: false, inCart });
      return;
    }
    const line = expressCartLine({
      product: m.product,
      variant,
      qty,
      price: m.price,
      unitPrice: m.unitPrice,
    });
    addItem(line);
    trackPixel(
      "AddToCart",
      pixelContentsFromItems([{ product_id: line.product_id, price: line.price, quantity: line.quantity }]),
    );
    onAdded({ added: true, inCart: inCart + qty });
  };
}

export function CartTile({
  m,
  locale,
  onAdded,
}: {
  m: ExpressModel;
  locale: LocaleCode;
  /** Called after each tap that is not asking for a variant, for the
   *  confirmation line. */
  onAdded: (outcome: CartAddOutcome) => void;
}) {
  const add = useExpressCartAdd(m, onAdded);
  const earlyTap = useEarlyTap(add);

  return (
    <button
      type="button"
      onClick={add}
      disabled={m.press !== null}
      data-cart-add=""
      {...earlyTap}
      className="flex w-[84px] shrink-0 flex-col items-center justify-center gap-1 rounded-bk-input border-bk border-bk-ink bg-bk-surface px-1.5 text-bk-ink transition-[transform,background-color] duration-bk-fast hover:bg-bk-surface-alt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none"
    >
      <MaterialIcon name="shopping_bag" className="text-[22px] leading-none" />
      <span className="text-center font-bk-body text-xs font-bold leading-tight">{xs("addToCart", locale)}</span>
    </button>
  );
}

/** The confirmation under the order buttons: the add and how many of the
 *  line the cart now holds, or that it already holds the most. The live
 *  region is always in the row (a region inserted with its text is often
 *  not announced); the text is keyed by the tap count so each tap is
 *  announced again. */
export function CartAddedStatus({ note, locale }: { note: CartNote | null; locale: LocaleCode }) {
  const rtl = readsRtl(locale);
  return (
    <p role="status" data-cart-status="" className="basis-full font-bk-body text-[13px] text-bk-ink">
      {note && (
        <span key={note.seq} className={cn("flex items-center justify-center gap-1.5", rtl && "flex-row-reverse")}>
          {note.added ? (
            <MaterialIcon name="check_circle" className="text-base text-bk-success" />
          ) : (
            <MaterialIcon name="info" className="text-base text-bk-ink-soft" />
          )}
          <span className="font-bold">
            {note.added ? xs("addedToCart", locale, { count: note.inCart }) : xs("cartAtMax", locale)}
          </span>
          <StoreLink
            href="/cart"
            className="inline-flex min-h-11 items-center px-1 font-bold text-bk-ink underline underline-offset-4"
          >
            {xs("viewCart", locale)}
          </StoreLink>
        </span>
      )}
    </p>
  );
}
