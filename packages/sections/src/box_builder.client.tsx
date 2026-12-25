"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  boxContents,
  boxLineKey,
  dropPiece,
  emptyBox,
  filledCount,
  finishBox,
  isBoxFull,
  pixelContentsFromItems,
  removeAt,
  type LocaleCode,
} from "@scheniders/shared";
import { BOX_BUILDER_ANCHOR, BOX_QUERY_KEY } from "./helpers/box";
import { useCart } from "./helpers/cart-store";
import { isOptimizableImageHost } from "./helpers/image";
import { menuString, piecesLabel } from "./helpers/menu-strings";
import { trackPixel } from "./helpers/pixels";
import { readsRtl } from "./helpers/reading";
import { cn, PRESSABLE } from "./helpers/utils";
import { formatPriceParts } from "./helpers/format";

export interface BoxPiece {
  id: string;
  name: string;
  image: string | null;
  soldOut: boolean;
}

export interface BoxSize {
  id: string;
  name: string;
  slots: number;
  price: number;
  image: string | null;
  soldOut: boolean;
  pieces: BoxPiece[];
}

function calm(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** The box gives a little shake: when it fills, and when a piece will not fit. */
function wiggle(el: HTMLElement | null): void {
  if (!el || calm()) return;
  el.animate(
    [
      { transform: "none" },
      { transform: "rotate(-3deg) scale(1.03)", offset: 0.2 },
      { transform: "rotate(2.5deg) scale(1.03)", offset: 0.5 },
      { transform: "rotate(-1deg)", offset: 0.8 },
      { transform: "none" },
    ],
    { duration: 700, easing: "cubic-bezier(.34,1.56,.64,1)" },
  );
}

/** A piece falls into its slot. */
function dropIn(el: HTMLElement | null): void {
  if (!el || calm()) return;
  el.animate(
    [{ transform: "translateY(-26px) scale(1.25) rotate(-14deg)", opacity: 0 }, { transform: "none", opacity: 1 }],
    { duration: 500, easing: "cubic-bezier(.34,1.56,.64,1)" },
  );
}

function PieceImage({ src, sizes, className }: { src: string | null; sizes: string; className?: string }) {
  if (!src) return null;
  return (
    <Image src={src} alt="" fill sizes={sizes} unoptimized={!isOptimizableImageHost(src)} className={cn("object-contain", className)} />
  );
}

function Price({ amount, locale, className }: { amount: number; locale: LocaleCode; className?: string }) {
  const p = formatPriceParts(amount, locale);
  return (
    <b dir="ltr" className={cn("whitespace-nowrap font-bold tabular-nums [unicode-bidi:isolate]", className)}>
      {p.amount}
      <small className="ms-1 font-bk-body text-[0.72em] font-medium">{p.currency}</small>
    </b>
  );
}

export function BoxBuilderClient({
  sizes,
  heading,
  sub,
  showFinish,
  locale,
}: {
  sizes: BoxSize[];
  heading: string;
  sub: string;
  showFinish: boolean;
  locale: LocaleCode;
}) {
  const addItem = useCart((s) => s.addItem);
  const firstOpen = Math.max(0, sizes.findIndex((s) => !s.soldOut));
  const [sizeIdx, setSizeIdx] = useState(firstOpen);
  // The document is LTR in every locale: the builder takes the reader's
  // direction, so the box fills from its top right in Arabic, the pieces
  // start on the right, and each label sits before its price.
  const rtl = readsRtl(locale);
  const size = sizes[sizeIdx] ?? sizes[0];
  const [slots, setSlots] = useState<Array<string | null>>(() => emptyBox(size?.slots ?? 0));

  // A box's own page (or its card) links here with that box chosen
  // (helpers/box): open on it once, before the shopper has put anything in.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    const wanted = new URLSearchParams(window.location.search).get(BOX_QUERY_KEY);
    const i = wanted ? sizes.findIndex((s) => s.id === wanted) : -1;
    const next = sizes[i];
    if (!next || next.soldOut) return;
    setSizeIdx(i);
    setSlots(emptyBox(next.slots));
  }, [sizes]);
  const [justAdded, setJustAdded] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const [droppedAt, setDroppedAt] = useState<number | null>(null);

  const pieceById = useMemo(() => new Map((size?.pieces ?? []).map((p) => [p.id, p])), [size]);
  const available = useMemo(() => (size?.pieces ?? []).filter((p) => !p.soldOut).map((p) => p.id), [size]);
  if (!size) return null;

  const filled = filledCount(slots);
  const full = isBoxFull(slots);
  const left = slots.length - filled;
  const cols = Math.min(6, Math.ceil(Math.sqrt(size.slots)));
  const nextSlot = slots.indexOf(null);

  const chooseSize = (i: number) => {
    const next = sizes[i];
    if (!next || next.soldOut || i === sizeIdx) return;
    // The pieces already in carry over, as many as the new box holds, if
    // the new box takes them.
    const keep = new Set(next.pieces.filter((p) => !p.soldOut).map((p) => p.id));
    let box = emptyBox(next.slots);
    for (const id of slots) if (id !== null && keep.has(id)) box = dropPiece(box, id);
    setSizeIdx(i);
    setSlots(box);
    setJustAdded(false);
  };

  const put = (id: string) => {
    if (full) {
      wiggle(boxRef.current);
      return;
    }
    const next = dropPiece(slots, id);
    setDroppedAt(nextSlot);
    setSlots(next);
    setJustAdded(false);
    if (isBoxFull(next)) wiggle(boxRef.current);
  };

  const takeOut = (i: number) => {
    setSlots(removeAt(slots, i));
    setJustAdded(false);
  };

  const finish = () => {
    setDroppedAt(null);
    const next = finishBox(slots, available);
    setSlots(next);
    if (isBoxFull(next)) wiggle(boxRef.current);
  };

  const add = () => {
    if (!full || size.soldOut) return;
    const ids = slots.filter((s): s is string => s !== null);
    addItem({
      product_id: size.id,
      variant_id: null,
      name: size.name,
      variant_name: null,
      price: size.price,
      quantity: 1,
      image_url: size.image,
      box_pieces: ids.map((id) => ({ product_id: id, name: pieceById.get(id)?.name ?? "" })),
      line_key: boxLineKey(size.id, boxContents(slots)),
    });
    trackPixel("AddToCart", pixelContentsFromItems([{ product_id: size.id, price: size.price, quantity: 1 }]));
    setSlots(emptyBox(size.slots));
    setJustAdded(true);
  };

  const counts = new Map<string, number>();
  for (const s of slots) if (s !== null) counts.set(s, (counts.get(s) ?? 0) + 1);

  return (
    <section data-box-builder id={BOX_BUILDER_ANCHOR} className="scroll-mt-32 px-bk-md pt-bk-lg">
      <div className={cn("mx-auto max-w-3xl", rtl ? "[direction:rtl]" : "[direction:ltr]")}>
        {heading && <h2 className="font-bk-display text-3xl font-black text-bk-ink text-balance">{heading}</h2>}
        {sub && <p className="mt-1 font-bk-body text-[15px] leading-relaxed text-bk-ink-soft">{sub}</p>}

        {/* One column on a phone; on a wide screen the box sits beside the
            pieces, so neither is drawn the width of the page. */}
        <div className="mt-bk-sm rounded-[2.25rem] bg-bk-surface-alt px-4 pb-4 pt-5 md:grid md:grid-cols-2 md:items-start md:gap-x-6 md:p-6">
          <div data-box-side>
            {sizes.length > 1 && (
              <div role="group" aria-label={menuString("box_size", locale)} className="grid grid-cols-2 gap-2">
                {sizes.map((s, i) => {
                  const on = i === sizeIdx;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      aria-pressed={on}
                      disabled={s.soldOut}
                      data-box-size={s.slots}
                      onClick={() => chooseSize(i)}
                      className={cn(
                        "flex min-h-12 items-center justify-between gap-2 rounded-[1.125rem] px-3 py-2.5 font-bk-body text-[15px] font-semibold transition-colors duration-300",
                        on ? "bg-bk-ink text-bk-surface" : "bg-bk-surface text-bk-ink",
                        s.soldOut && "opacity-50",
                        PRESSABLE,
                      )}
                    >
                      <span data-i18n-field>{piecesLabel(s.slots, locale)}</span>
                      <Price amount={s.price} locale={locale} className="text-[13.5px]" />
                    </button>
                  );
                })}
              </div>
            )}

            <div
              ref={boxRef}
              data-box-slots={size.slots}
              className="mx-auto mt-4 grid w-[88%] gap-[3%] rounded-[2rem] bg-bk-surface p-[6%] shadow-bk-card md:w-full"
              style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
            >
              {slots.map((id, i) => {
                const piece = id ? pieceById.get(id) : undefined;
                const isNext = i === nextSlot;
                return (
                  <button
                    key={i}
                    type="button"
                    data-slot={i}
                    data-filled={id ? "true" : "false"}
                    disabled={!id}
                    aria-label={
                      piece
                        ? menuString("take_out", locale, { name: piece.name, n: i + 1 })
                        : menuString("slot", locale, { n: i + 1 })
                    }
                    onClick={() => takeOut(i)}
                    className={cn(
                      "relative grid aspect-square min-w-0 place-items-center rounded-[22%] transition-shadow",
                      isNext ? "bg-bk-primary/10 ring-2 ring-inset ring-bk-primary" : "bg-bk-ink/5 ring-1 ring-inset ring-bk-ink/10",
                    )}
                  >
                    {piece ? (
                      <span
                        key={`${i}:${piece.id}`}
                        ref={droppedAt === i ? dropIn : undefined}
                        className="absolute inset-[6%] drop-shadow-[0_4px_4px_rgb(59_36_22/0.25)]"
                      >
                        <PieceImage src={piece.image} sizes="64px" />
                      </span>
                    ) : (
                      <span aria-hidden className="font-bk-body text-lg font-semibold text-bk-ink/25">
                        +
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="mt-4 flex items-center gap-2.5 font-bk-body text-[13px] font-semibold text-bk-ink">
              <span data-box-meter data-i18n-field aria-live="polite" className="tabular-nums">
                {menuString("filled", locale, { n: filled, total: slots.length })}
              </span>
              <span className="flex h-2 flex-1 overflow-hidden rounded-full bg-bk-surface">
                <i
                  className="block h-full rounded-full bg-bk-primary transition-[width] duration-500"
                  style={{ width: `${slots.length ? (filled / slots.length) * 100 : 0}%` }}
                />
              </span>
              {showFinish && !full && available.length > 0 && (
                <button
                  type="button"
                  data-box-finish
                  onClick={finish}
                  className="min-h-11 px-1 text-[13px] font-semibold text-bk-primary-text underline underline-offset-[3px]"
                >
                  {menuString("finish", locale)}
                </button>
              )}
            </div>

          </div>

          <div data-box-pieces>
            <div className="mt-3.5 grid grid-cols-3 gap-2 md:mt-0">
              {size.pieces.map((p) => {
                const n = counts.get(p.id) ?? 0;
                return (
                  <button
                    key={p.id}
                    type="button"
                    data-piece={p.id}
                    disabled={p.soldOut}
                    aria-label={p.soldOut ? `${p.name} (${menuString("sold_out", locale)})` : menuString("put_in", locale, { name: p.name })}
                    onClick={() => put(p.id)}
                    className={cn(
                      "group relative flex min-h-11 flex-col items-center rounded-[1.375rem] bg-bk-surface px-1 pb-2 pt-2.5 text-center font-bk-body text-[12.5px] font-semibold leading-normal text-bk-ink",
                      p.soldOut ? "opacity-45" : PRESSABLE,
                    )}
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "absolute start-2 top-1.5 h-[22px] min-w-[22px] rounded-full bg-bk-primary px-1 text-[12px] font-bold leading-[22px] text-bk-on-primary tabular-nums transition-transform duration-300",
                        n > 0 ? "scale-100" : "scale-0",
                      )}
                    >
                      {n}
                    </span>
                    <span className="relative mb-1 block size-[58px] drop-shadow-[0_6px_5px_rgb(59_36_22/0.2)] transition-transform duration-300 group-active:-rotate-[10deg] group-active:scale-110">
                      <PieceImage src={p.image} sizes="58px" />
                    </span>
                    <span data-i18n-field className="line-clamp-2">
                      {p.name}
                    </span>
                    {p.soldOut && <span className="text-[11px] font-medium text-bk-ink-soft">{menuString("sold_out", locale)}</span>}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              data-box-add
              disabled={!full || size.soldOut}
              onClick={add}
              className={cn(
                "mt-3.5 flex h-[58px] w-full items-center justify-between rounded-full px-6 font-bk-display text-lg font-bold transition-colors duration-300",
                full && !size.soldOut ? cn("bg-bk-primary text-bk-on-primary", PRESSABLE) : "cursor-default bg-bk-surface text-bk-ink-soft",
              )}
            >
              <span data-i18n-field aria-live="polite">
                {justAdded
                  ? menuString("added", locale)
                  : full
                    ? menuString("add_box", locale)
                    : menuString("left", locale, { pieces: piecesLabel(left, locale) })}
              </span>
              <Price amount={size.price} locale={locale} />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
