"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { pixelContentsFromItems, resolveTierPrice, type LocaleCode } from "@scheniders/shared";
import { groupBasketPath, groupTitle, type GroupSummary } from "@scheniders/shared/group-basket";
import { boxBuilderPath, isBoxProduct } from "../helpers/box";
import { MAX_LINE_QUANTITY, loadSavedCart, useCart } from "../helpers/cart-store";
import { menuString } from "../helpers/menu-strings";
import { trackPixel } from "../helpers/pixels";
import { MaterialIcon } from "../helpers/primitives";
import { readingRowClass, readsRtl } from "../helpers/reading";
import { useReserveBottom } from "../helpers/reserve-bottom";
import { StoreLink } from "../helpers/store-context";
import { useEarlyTap } from "../helpers/use-early-tap";
import { cn } from "../helpers/utils";
import { focusVariantPicker, stockLeftFor, useSelectedVariant } from "../helpers/variant-store";
import { useVoice } from "../helpers/voice";
import { cartQuantityOf, expressCartLine } from "../pdp_express/cart-line";
import type { Product } from "../types";
import { Faces } from "./faces";
import { useGroupPieces, useGroupStore, type GroupClosed } from "./store";
import { groupPieces, gs } from "./strings";

/** How long the button says that the piece went in. */
const ADDED_MS = 1600;

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-on-secondary";
const ACTION =
  "flex shrink-0 items-center gap-1.5 rounded-[14px] bg-bk-primary px-[18px] py-[13px] font-bk-body text-base font-bold leading-[1.4] text-bk-on-primary transition-transform duration-bk-fast active:scale-[0.97] disabled:bg-bk-on-secondary/15 disabled:text-bk-on-secondary/80 disabled:active:scale-100 motion-reduce:transition-none";
/** Text on the reading side whatever script a name is in. */
const words = (locale: LocaleCode) => (readsRtl(locale) ? "text-right [direction:rtl]" : "text-left");

/** The dark strip at the end of the screen. The page's own bars give way to it (globals.css). */
function Bar({ locale, slim = false, children }: { locale: LocaleCode; slim?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useReserveBottom(ref, true);
  return (
    <div
      ref={ref}
      data-group-bar=""
      className={cn(
        "fixed inset-x-0 bottom-0 z-40 rounded-t-[22px] bg-bk-secondary px-4 text-bk-on-secondary shadow-[0_-8px_30px_rgb(0_0_0/0.18)]",
        slim ? "pb-[max(12px,env(safe-area-inset-bottom))] pt-2.5" : "pb-[max(20px,env(safe-area-inset-bottom))] pt-3.5",
      )}
    >
      <div className={cn("mx-auto flex max-w-3xl items-center justify-between gap-3", readingRowClass(locale))}>{children}</div>
    </div>
  );
}

/** Whose basket the shopper adds to and how much is in it, and on a product's page the button that adds it. */
export function GroupBar({ group, product, locale }: { group: GroupSummary; product?: Product; locale: LocaleCode }) {
  const rtl = readsRtl(locale);
  const count = useGroupPieces(group);
  const pieces = groupPieces(count, locale);
  const voice = useVoice();
  const row = readingRowClass(locale);
  return (
    <Bar locale={locale} slim={!product}>
      <StoreLink href={groupBasketPath(group.code)} className={cn("flex min-w-0 items-center gap-2.5 rounded-xl", !product && "min-h-11 flex-1", row, FOCUS)}>
        {/* Beside the button there is room for the words first: faces that do not fit wrap out of sight. */}
        <Faces names={group.names} rtl={rtl} ring="border-bk-secondary" className="h-9 min-w-9 shrink-[9999] flex-wrap overflow-hidden" />
        <span className={cn("min-w-0", !product && "flex-1", words(locale))}>
          <span className="block truncate font-bk-display text-[17px] font-bold leading-[1.3]">{groupTitle(group.owner, locale)}</span>
          <span className={cn("block truncate font-bk-body text-[13px] opacity-90", product && "underline underline-offset-4")}>
            {count === 0 ? gs("empty", locale) : voice(gs(product ? "inItSee" : "inIt", locale, { pieces }))}
          </span>
        </span>
        {product ? null : <MaterialIcon name={rtl ? "chevron_left" : "chevron_right"} className="text-2xl" />}
      </StoreLink>
      {!product ? null : isBoxProduct(product) ? (
        <StoreLink href={boxBuilderPath(product.id)} className={cn(ACTION, row, FOCUS)}>
          <MaterialIcon name="grid_view" className="text-xl leading-none" />
          {menuString("fill_box", locale)}
        </StoreLink>
      ) : (
        <AddIt product={product} locale={locale} />
      )}
    </Bar>
  );
}

/** One more of the page's product, into this phone's cart: its part of the basket. */
function AddIt({ product, locale }: { product: Product; locale: LocaleCode }) {
  const { variant, needsVariant, soldOut } = useSelectedVariant(product);
  const inCart = useCart((s) => cartQuantityOf(s.items, product.id, variant?.id ?? null));
  // Until a size is picked nothing says how many there are.
  const most = needsVariant ? MAX_LINE_QUANTITY : Math.min(MAX_LINE_QUANTITY, stockLeftFor(product, variant));
  const [added, setAdded] = useState(0);
  useEffect(() => {
    if (added === 0) return;
    const timer = setTimeout(() => setAdded(0), ADDED_MS);
    return () => clearTimeout(timer);
  }, [added]);

  function add() {
    if (needsVariant) return focusVariantPicker(product.id);
    loadSavedCart();
    if (cartQuantityOf(useCart.getState().items, product.id, variant?.id ?? null) >= most) return;
    const price = variant?.price ?? product.price;
    const line = expressCartLine({ product, variant, qty: 1, price, unitPrice: resolveTierPrice(product.price_tiers, 1, price) });
    useCart.getState().addItem(line);
    trackPixel("AddToCart", pixelContentsFromItems([{ product_id: line.product_id, price: line.price, quantity: 1 }]));
    setAdded((taps) => taps + 1);
  }
  const earlyTap = useEarlyTap(add);

  const gone = soldOut || most <= 0;
  const all = !gone && inCart >= most;
  const label = useVoice()(gs(gone ? "soldOut" : all && !added ? "noMore" : "add", locale));
  return (
    <>
      <button type="button" onClick={add} disabled={gone || (all && !added)} {...earlyTap} className={cn(ACTION, readingRowClass(locale), FOCUS)}>
        {gone ? null : <MaterialIcon name={added ? "check" : "add"} className="text-xl leading-none" />}
        {/* Both in one place, so the button keeps its width. */}
        <span className="grid text-center">
          <span className={cn("[grid-area:1/1]", added && "opacity-0")}>{label}</span>
          {added ? <span aria-hidden="true" className="[grid-area:1/1]">{gs("added", locale)}</span> : null}
        </span>
      </button>
      <span role="status" className="sr-only">{added ? gs("added", locale) : null}</span>
    </>
  );
}

/** Said once, on whichever page they are: the basket was ordered, or its time is over. */
export function GroupNotice({ over: { group, why }, locale }: { over: GroupClosed; locale: LocaleCode }) {
  const ordered = why === "ordered";
  const voice = useVoice();
  return (
    <Bar locale={locale}>
      <MaterialIcon name={ordered ? "check_circle" : "schedule"} className="shrink-0 text-[28px]" />
      <div role="status" className={cn("min-w-0 flex-1", words(locale))}>
        <span className="block font-bk-display text-[17px] font-bold leading-[1.3]">{gs(ordered ? "went" : "over", locale, { basket: groupTitle(group.owner, locale) })}</span>
        {ordered ? (
          <StoreLink href={groupBasketPath(group.code)} className={cn("-my-3 inline-flex min-h-11 items-center rounded font-bk-body text-[13px] underline underline-offset-4 opacity-90", FOCUS)}>
            {voice(gs("wentSee", locale))}
          </StoreLink>
        ) : (
          <span className="block font-bk-body text-[13px] opacity-90">{voice(gs("overBody", locale))}</span>
        )}
      </div>
      <button type="button" aria-label={voice(gs("close", locale))} onClick={() => useGroupStore.setState({ over: null })} className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-full", FOCUS)}>
        <MaterialIcon name="close" className="text-2xl" />
      </button>
    </Bar>
  );
}
