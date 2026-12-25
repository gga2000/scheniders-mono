"use client";

// The outfit's one button. Pieces without options go straight in the bag;
// a piece with a colour or a size is never added blind, so the button then
// opens a sheet with one row of real choices per piece.

import Image from "next/image";
import { useState } from "react";
import { pixelContentsFromItems, type LocaleCode } from "@scheniders/shared";
import { BottomSheet } from "../../../helpers/bottom-sheet";
import { useCart } from "../../../helpers/cart-store";
import { chromeString } from "../../../helpers/chrome-strings";
import { formatPriceParts } from "../../../helpers/format";
import { isOptimizableImageHost } from "../../../helpers/image";
import { chosenVariant, valueAvailable } from "../../../helpers/kids-items";
import { trackPixel } from "../../../helpers/pixels";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import type { Piece } from "./pieces";
import { outfitString } from "./strings";

export function Money({ amount, locale, className }: { amount: number; locale: LocaleCode; className?: string }) {
  const p = formatPriceParts(amount, locale);
  return (
    <bdi className={cn("whitespace-nowrap tabular-nums", className)}>
      {p.amount}
      <small className="ms-1 text-[0.62em]">{p.currency}</small>
    </bdi>
  );
}

type Choice = Record<string, string>;

/** An option with one value is no question; every other starts empty. */
const startChoice = (p: Piece): Choice =>
  Object.fromEntries(p.options.flatMap((o) => (o.values.length === 1 ? [[o.name, o.values[0]]] : [])));

export function OutfitAdd({ pieces, label, locale }: { pieces: Piece[]; label: string; locale: LocaleCode }) {
  const rtl = readsRtl(locale);
  const addItem = useCart((s) => s.addItem);
  const [choices, setChoices] = useState<Choice[]>(() => pieces.map(startChoice));
  const [nudge, setNudge] = useState(false);
  const [added, setAdded] = useState(false);

  const here = pieces.map((p, i) => ({ p, i })).filter(({ p }) => !p.onPage);
  const priceOf = (p: Piece, i: number) => chosenVariant(p, choices[i] ?? {})?.price ?? p.price;
  const total = pieces.reduce((sum, p, i) => sum + priceOf(p, i), 0);
  // What the sheet can add: a piece that sells on its own page is not in it.
  const addable = here.reduce((sum, { p, i }) => sum + priceOf(p, i), 0);
  const gap = here.flatMap(({ p, i }) => p.options.filter((o) => !choices[i]?.[o.name]).map((o) => ({ p, i, o })))[0];
  const asks = pieces.some((p) => p.onPage || p.options.some((o) => o.values.length > 1));

  const add = () => {
    const lines = here.map(({ p, i }) => {
      const variant = p.options.length > 0 ? chosenVariant(p, choices[i] ?? {}) : null;
      const price = variant?.price ?? p.price;
      return {
        product_id: p.id,
        variant_id: variant?.id ?? null,
        name: p.name,
        variant_name: variant?.name ?? null,
        price,
        quantity: 1,
        image_url: p.image,
        base_price: price,
        ...(p.priceTiers ? { price_tiers: p.priceTiers } : {}),
      };
    });
    if (lines.length === 0) return;
    lines.forEach(addItem);
    trackPixel("AddToCart", pixelContentsFromItems(lines));
    setAdded(true);
  };

  const face = (text: string, amount = total) => (
    <>
      <span data-i18n-field="add_label_i18n">{text}</span>
      <Money amount={amount} locale={locale} className="t1o-total font-bk-display" />
    </>
  );

  if (!asks) {
    return added ? (
      <StoreLink href="/cart" data-outfit-added className="t1o-add font-bk-body">
        <span role="status">{outfitString("added", locale)}</span>
        <span>{outfitString("to_cart", locale)}</span>
      </StoreLink>
    ) : (
      <button type="button" data-outfit-add onClick={add} className="t1o-add font-bk-body">
        {face(label)}
      </button>
    );
  }

  return (
    <BottomSheet
      trigger={face(label)}
      triggerClassName="t1o-add font-bk-body"
      title={outfitString(added ? "added" : "pick_title", locale)}
      closeLabel={chromeString("close", locale)}
      locale={locale}
      onOpen={() => {
        setAdded(false);
        setNudge(false);
      }}
      className={cn("t1o-sheet", rtl && "t1o-sheet-rtl")}
    >
      <div data-outfit-sheet className={rtl ? "[direction:rtl]" : "[direction:ltr]"}>
        {pieces.map((p, i) => (
          <div key={p.id} data-sheet-piece={p.id} className="t1o-pick">
            <span className="relative block aspect-[3/4] w-[92px] shrink-0 self-start">
              <Image src={p.image} alt="" fill sizes="92px" unoptimized={!isOptimizableImageHost(p.image)} className="object-cover" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex items-baseline justify-between gap-3 font-bk-body text-[15px] font-medium leading-normal">
                <span data-i18n-field className="line-clamp-2 pb-1 t1o-side">
                  {p.name}
                </span>
                <Money amount={priceOf(p, i)} locale={locale} />
              </p>
              {!added && p.onPage && (
                <StoreLink href={p.href} className="mt-1 inline-flex min-h-11 items-center font-bk-body text-sm underline underline-offset-4">
                  {outfitString("on_page", locale)}
                </StoreLink>
              )}
              {added
                ? p.options.length > 0 && <p className="mt-1 font-bk-body text-sm t1o-side">{Object.values(choices[i] ?? {}).join("، ")}</p>
                : p.options
                    .filter((o) => o.values.length > 1)
                    .map((o) => {
                      const want = nudge && gap?.i === i && gap.o.name === o.name;
                      return (
                        <div key={o.name} role="group" aria-label={`${o.name}: ${p.name}`} className="t1o-opts" data-want={want || undefined}>
                          {o.values.map((v) => {
                            const on = choices[i]?.[o.name] === v;
                            const hex = p.hexes[v];
                            const open = valueAvailable(p, choices[i] ?? {}, o.name, v);
                            return (
                              <button
                                key={v}
                                type="button"
                                aria-pressed={on}
                                disabled={!open}
                                data-value={v}
                                onClick={() => setChoices((c) => c.map((x, k) => (k === i ? { ...x, [o.name]: v } : x)))}
                                className="t1o-opt font-bk-body"
                              >
                                {hex && !o.isSize && <i aria-hidden="true" style={{ backgroundColor: hex }} />}
                                <bdi>{v}</bdi>
                              </button>
                            );
                          })}
                        </div>
                      );
                    })}
            </div>
          </div>
        ))}
        <p className="flex items-center gap-2 py-4 font-bk-body text-sm">
          <MaterialIcon name="payments" className="text-xl" />
          {outfitString("cod", locale)}
        </p>
        {added ? (
          <StoreLink href="/cart" data-outfit-added className="t1o-add font-bk-body">
            {face(outfitString("to_cart", locale), addable)}
          </StoreLink>
        ) : (
          here.length > 0 && (
            <button type="button" data-outfit-confirm onClick={() => (gap ? setNudge(true) : add())} className="t1o-add font-bk-body">
              {face(gap ? outfitString("missing", locale, { option: gap.o.name, name: gap.p.name }) : outfitString("add_all", locale), addable)}
            </button>
          )
        )}
      </div>
    </BottomSheet>
  );
}
