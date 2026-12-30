"use client";

// Adding pieces to the bag, shared by the five looks. A piece without options
// goes straight in. One with a colour or a size is never added blind: its real
// choices open in a sheet, and where the size is the only question the answer
// adds it. Each look sets the colours and the corners (`--t1-go` and friends).
//
// The button is one line at every width: its price takes what the line leaves
// it. That is the button's width (`--wide`), less the paddings and what stands
// next to it (`--beside`), less the words (`--words` letters of `--letter` em
// at the size `--say`), at most `--price`.

import Image from "next/image";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { pixelContentsFromItems, type LocaleCode } from "@scheniders/shared";
import { SheetDialog } from "../../helpers/bottom-sheet";
import { useCart } from "../../helpers/cart-store";
import { chromeString } from "../../helpers/chrome-strings";
import { formatPriceParts } from "../../helpers/format";
import { isOptimizableImageHost } from "../../helpers/image";
import { chosenVariant, valueAvailable, type KidsOption } from "../../helpers/kids-items";
import { motionSpeed } from "../../helpers/motion-speed";
import { trackPixel } from "../../helpers/pixels";
import { MaterialIcon } from "../../helpers/primitives";
import { readsRtl } from "../../helpers/reading";
import { StoreLink } from "../../helpers/store-context";
import { useEarlyTap } from "../../helpers/use-early-tap";
import { cn } from "../../helpers/utils";
import { isCutOut } from "./cutout";
import { labelled } from "./figures";
import type { Piece } from "./piece";
import { digit } from "./title-face";
import { kitWord } from "./words";

/** The sizes of a piece in the sheet when there are so many of them: the lines
 *  are cut so that none ends with a single size. */
const sizes = (...counts: number[]) => `.t1-opts:not([data-wide]):has(>:is(${counts.map((n) => `:nth-child(${n})`).join()}):last-child)`;

/** How long a sheet takes to leave the screen. */
const LEAVES_MS = 240;

const PICK_CSS = `
.t1-plus{z-index:2;flex:none;display:grid;place-items:center;width:2.75rem;height:2.75rem;border-radius:var(--t1-r,0);background:var(--t1-plus,transparent);color:var(--t1-on-plus,currentColor);transition:background-color .2s,color .2s,scale .2s}
.t1-plus:active{scale:.92}
.t1-plus[data-done]{background:var(--t1-go);color:var(--t1-on-go)}
.t1-swift{display:none}
@media (max-width:1023px){dialog.t1-sheet{max-height:max(85dvh,100dvh - 5.75rem)}}
.t1-sheet{border-radius:var(--t1-r-sheet,0) var(--t1-r-sheet,0) 0 0!important;background:var(--t1-sheet,var(--bk-surface))!important}
dialog.t1-sheet::backdrop{background:color-mix(in srgb,var(--t1-veil,var(--bk-ink,#000)) 55%,transparent)}
.t1-sheet>div{direction:ltr;padding:0;min-height:100%;display:flex;flex-direction:column}
.t1-sheet>div>:first-child{padding:.625rem .5rem .375rem 1.125rem}
.t1-sheet>div>.flex-row-reverse:first-child{padding:.625rem 1.125rem .375rem .5rem}
.t1-sheet h2{font-size:1.5rem!important;font-weight:var(--t1-title-weight,800);line-height:1.35}
.t1-sheet>div>:last-child{flex:1;margin:0;display:flex;flex-direction:column}
.t1-sheet>div>:last-child>:has(>.t1-pieces){flex:1;display:flex;flex-direction:column}
.t1-sheet .t1-go{position:sticky;bottom:0;z-index:1;container-type:scroll-state}
@container scroll-state(stuck:bottom){.t1-sheet .t1-go::before{content:"";position:absolute;inset:auto 0 100%;height:2rem;background:linear-gradient(to top,var(--t1-sheet,var(--bk-surface)),transparent);pointer-events:none}}
.t1-pieces{flex:1;padding-inline:1.125rem}
.t1-piece{display:grid;grid-template-columns:5.75rem minmax(0,1fr);gap:.25rem 1rem;padding-block:1rem;align-content:start}
.t1-piece+.t1-piece{border-top:1px solid var(--bk-divider)}
.t1-piece-photo{position:relative;grid-row:span 3;aspect-ratio:3/4;align-self:start;overflow:hidden;border-radius:var(--t1-r-photo,0);background:var(--t1-photo,var(--bk-surface-alt))}
.t1-piece p{unicode-bidi:isolate}
.t1-piece-name{font-size:1rem;font-weight:600;line-height:1.45}
.t1-piece-price{font-size:1.25rem;font-weight:800;line-height:1.5}
.t1-piece-link{display:inline-flex;align-items:center;min-height:2.75rem;font-size:.9375rem;text-decoration:underline;text-underline-offset:.3em}
.t1-opts{display:grid;grid-template-columns:repeat(auto-fill,minmax(3.5rem,1fr));gap:.375rem;margin-top:.5rem}
.t1-opts[data-wide]{grid-template-columns:repeat(auto-fill,minmax(6.5rem,1fr))}
.t1-piece ${sizes(5, 6, 9)}{grid-template-columns:repeat(3,minmax(0,1fr))}
.t1-piece ${sizes(4)}{grid-template-columns:repeat(4,minmax(0,1fr))}
.t1-piece:not([data-alone]) ${sizes(4)}>.t1-opt{padding-inline:0;font-size:min(1rem,(100vw - 10.5rem)/(var(--chars,2)*2.72))}
.t1-opts[data-want]{outline:3px solid var(--t1-go);outline-offset:4px;border-radius:var(--t1-r,0)}
.t1-opt{display:flex;align-items:center;justify-content:center;gap:.5rem;min-height:3rem;padding-inline:.5rem;border-radius:var(--t1-r,0);background:var(--t1-opt,var(--bk-surface-alt));font-size:1rem;font-weight:700;line-height:1.3;transition:background-color .15s,color .15s}
.t1-opt i{flex:none;width:1.125rem;height:1.125rem;border-radius:var(--t1-r-dot,0);box-shadow:inset 0 0 0 1px rgb(0 0 0/.18)}
.t1-opt[aria-pressed=true]{background:var(--t1-on,var(--bk-ink));color:var(--t1-on-text,var(--bk-surface))}
.t1-opt:disabled{color:var(--bk-ink-faint);font-weight:500;text-decoration:line-through}
.t1-opt:focus-visible,.t1-plus:focus-visible{outline:3px solid var(--t1-focus,var(--bk-ink));outline-offset:2px}
.t1-piece[data-alone]{grid-template-columns:8.5rem minmax(0,1fr)}
.t1-piece[data-alone] .t1-piece-photo{grid-row:span 2}
.t1-piece[data-alone] .t1-piece-name{align-self:end;font-size:1.125rem}
.t1-piece[data-alone] .t1-piece-price{align-self:start;font-size:1.5rem}
.t1-piece[data-alone] .t1-piece-asks{grid-column:1/-1;margin-top:.75rem}
.t1-piece[data-alone] .t1-opts{grid-template-columns:repeat(auto-fit,minmax(4rem,1fr))}
.t1-piece[data-alone] .t1-opts[data-wide]{grid-template-columns:repeat(auto-fit,minmax(7rem,1fr))}
.t1-piece[data-alone] ${sizes(5, 9, 10)}{grid-template-columns:repeat(5,minmax(0,1fr))}
.t1-piece[data-alone] ${sizes(6, 11, 12)}{grid-template-columns:repeat(6,minmax(0,1fr))}
.t1-piece[data-alone] ${sizes(7, 8)}{grid-template-columns:repeat(4,minmax(0,1fr))}
@media (max-width:359px){.t1-piece[data-alone] ${sizes(6, 11, 12)}{grid-template-columns:repeat(3,minmax(0,1fr))}}
.t1-piece[data-alone] .t1-opt{min-height:3.5rem;font-size:1.125rem}
.t1-asks-name{padding-top:.5rem;font-size:.875rem;font-weight:500}
.t1-piece-chosen{font-size:.9375rem;font-weight:500}
.t1-cod{display:flex;align-items:center;gap:.5rem;padding:.25rem 1.125rem 1rem;font-size:.875rem}
.t1-go{--wide:100vw;--beside:3.5rem;--say:1.125rem;--letter:.56;--price:1.5rem;display:flex;width:100%;min-height:4.25rem;align-items:center;justify-content:space-between;gap:1rem;padding:.5rem 1.25rem calc(.5rem + env(safe-area-inset-bottom,0px));background:var(--t1-go);color:var(--t1-on-go);font-size:var(--say);font-weight:800;line-height:1.3;text-align:start;transition:background-color .15s}
.t1-go:hover{background:color-mix(in srgb,var(--t1-go) 88%,black)}
.t1-go:focus-visible{outline:3px solid currentColor;outline-offset:-7px}
.t1-go bdi{font-size:clamp(.875rem,calc((var(--wide) - var(--beside) - min(var(--words,11),18)*var(--letter)*var(--say))/(var(--chars,6)*var(--digit,${digit(0.5)}) + 1.83)),var(--price));font-weight:900}
.t1-sheet{--t1-off:0 100%;animation:none!important}
.t1-sheet:not([open]){pointer-events:none}
@media (prefers-reduced-motion:no-preference){
.t1-plus[data-done] span{animation:t1-done .4s cubic-bezier(.3,1.6,.5,1)}
.t1-sheet{translate:var(--t1-off);transition:translate ${LEAVES_MS}ms cubic-bezier(.4,0,1,1),overlay ${LEAVES_MS}ms allow-discrete,display ${LEAVES_MS}ms allow-discrete}
.t1-sheet[open]{translate:none;animation:t1-sheet .44s cubic-bezier(.2,.85,.25,1)!important}
dialog.t1-sheet::backdrop{opacity:0;transition:opacity ${LEAVES_MS}ms,overlay ${LEAVES_MS}ms allow-discrete,display ${LEAVES_MS}ms allow-discrete}
dialog.t1-sheet[open]::backdrop{opacity:1;animation:t1-veil .3s}
}
@keyframes t1-done{from{transform:scale(.3)}}
@keyframes t1-sheet{from{translate:var(--t1-off)}}
@keyframes t1-veil{from{opacity:0}}
@media (min-width:1024px){
.t1-sheet{--t1-off:100% 0;margin:0 0 0 auto;width:28rem;height:100dvh;max-height:none;border-radius:0!important}
.t1-sheet[data-rtl],.t1-sheet:has([data-rtl]){--t1-off:-100% 0;margin:0 auto 0 0}
.t1-sheet>div>:first-child,.t1-sheet>div>.flex-row-reverse:first-child{padding:1.5rem 2rem .75rem}
.t1-pieces,.t1-cod{padding-inline:2rem}
.t1-go{--wide:28rem;--beside:5rem;min-height:5rem;padding-inline:2rem}
.t1-piece[data-alone]{grid-template-columns:11rem minmax(0,1fr)}
}
@media (min-width:1024px) and (hover:hover){
.t1-swift{position:absolute;inset:auto 0 var(--t1-swift-at,0);z-index:2;display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);background:var(--t1-sheet,var(--bk-surface));opacity:0;translate:0 .75rem;transition:opacity .2s,translate .35s cubic-bezier(.2,.7,.2,1)}
.t1-swift button{height:3.25rem;font-size:.9375rem;font-weight:700;transition:background-color .15s,color .15s}
.t1-swift button:hover{background:var(--t1-on,var(--bk-ink));color:var(--t1-on-text,var(--bk-surface))}
.t1-swift button:disabled{background:none;color:var(--bk-ink-faint);font-weight:500;text-decoration:line-through;cursor:not-allowed}
.t1-swift [data-done],.t1-swift [data-done]:hover{background:var(--t1-go);color:var(--t1-on-go)}
:hover>.t1-swift{opacity:1;translate:none}
}
`.replace(/\n/g, "");

export function PickStyle() {
  return (
    <style href="bk-t1-pick" precedence="bk-sections">
      {PICK_CSS}
    </style>
  );
}

/** A price. `--chars` is the length of its number, so that a narrow card can
 *  size it to the room it has. */
export function Money({ amount, locale, className, beside }: {
  amount: number;
  locale: LocaleCode;
  className?: string;
  /** The words in the same button: the price leaves them room on its one line. */
  beside?: string;
}) {
  const p = formatPriceParts(amount, locale);
  return (
    <bdi className={cn("whitespace-nowrap tabular-nums", className)} style={{ "--chars": p.amount.length, "--words": beside?.length } as CSSProperties}>
      {p.amount}
      <small className="ms-1 text-[0.62em]">{p.currency}</small>
    </bdi>
  );
}

export type Choice = Record<string, string>;

/** An option with one value is no question; every other starts empty. */
const startChoice = (p: Piece): Choice =>
  Object.fromEntries(p.options.flatMap((o) => (o.values.length === 1 ? [[o.name, o.values[0]]] : [])));

/** The choices for one or more pieces, and putting them in the bag. `made`
 *  holds what the shopper has already chosen on the page. `answerAdds`: off
 *  where the choices are in sight before anyone asked to buy, so that looking
 *  at a size never puts it in the bag. `first` runs just before they go in. */
export function usePicks(pieces: Piece[], made: Choice[] = [], answerAdds = true, first?: () => void) {
  const addItem = useCart((s) => s.addItem);
  const [choices, setChoices] = useState<Choice[]>(() => pieces.map((p, i) => ({ ...startChoice(p), ...made[i] })));
  // One piece with one question open: its answer adds the piece.
  const [asking] = useState(() => {
    const open = pieces.flatMap((p, i) => p.options.filter((o) => o.values.length > 1 && !made[i]?.[o.name]));
    return answerAdds && pieces.length === 1 && open.length === 1 ? open[0].name : null;
  });
  const [nudge, setNudge] = useState(false);
  const [added, setAdded] = useState(false);

  // A piece that sells on its own page is not added here.
  const here = pieces.flatMap((p, i) => (p.onPage ? [] : [{ p, i }]));
  const questions = here.flatMap(({ p, i }) => p.options.filter((o) => o.values.length > 1).map((o) => ({ p, i, o })));
  const gap = questions.find(({ i, o }) => !choices[i]?.[o.name]);
  const priceOf = (p: Piece, i: number) => chosenVariant(p, choices[i] ?? {})?.price ?? p.price;

  const add = (now: Choice[] = choices) => {
    const lines = here.map(({ p, i }) => {
      const variant = p.options.length > 0 ? chosenVariant(p, now[i] ?? {}) : null;
      const price = variant?.price ?? p.price;
      return {
        product_id: p.id,
        variant_id: variant?.id ?? null,
        name: p.name,
        variant_name: variant?.name ?? null,
        price,
        quantity: 1,
        image_url: p.image || null,
        base_price: price,
        ...(p.priceTiers ? { price_tiers: p.priceTiers } : {}),
      };
    });
    if (lines.length === 0) return;
    first?.();
    lines.forEach(addItem);
    trackPixel("AddToCart", pixelContentsFromItems(lines));
    setAdded(true);
  };

  return {
    choices,
    gap,
    added,
    /** The question the shopper skipped, once they tried to add without it. */
    wanted: nudge ? gap : undefined,
    asks: questions.length > 0 || here.length < pieces.length,
    canAdd: here.length > 0,
    priceOf,
    total: pieces.reduce((sum, p, i) => sum + priceOf(p, i), 0),
    addable: here.reduce((sum, { p, i }) => sum + priceOf(p, i), 0),
    choose: (i: number, option: string, value: string) => {
      const next = choices.map((c, k) => (k === i ? { ...c, [option]: value } : c));
      setChoices(next);
      if (option === asking) add(next);
    },
    confirm: () => (gap ? setNudge(true) : add()),
    add,
    again: () => {
      setAdded(false);
      setNudge(false);
    },
  };
}
export type Picks = ReturnType<typeof usePicks>;

/** Names too long for a small square ("XXXL" still fits one) get wide tiles. */
export const needsRoom = (labels: string[]) => labels.some((label) => label.length > 5);

/** One question about a piece: its real values, what is gone struck through. */
export function Options({ piece, at = 0, option, picks }: { piece: Piece; at?: number; option: KidsOption; picks: Picks }) {
  const choice = picks.choices[at] ?? {};
  const isGap = picks.gap?.i === at && picks.gap.o.name === option.name;
  return (
    <div
      role="group"
      aria-label={`${option.name}: ${piece.name}`}
      className="t1-opts"
      data-wide={!option.isSize || needsRoom(option.values) || undefined}
      data-gap={isGap || undefined}
      data-want={(isGap && picks.wanted !== undefined) || undefined}
      {...labelled(option.values)}
    >
      {option.values.map((v) => (
        <button
          key={v}
          type="button"
          aria-pressed={choice[option.name] === v}
          disabled={!valueAvailable(piece, choice, option.name, v)}
          data-value={v}
          onClick={() => picks.choose(at, option.name, v)}
          className="t1-opt"
        >
          {piece.hexes[v] && !option.isSize && <i aria-hidden="true" style={{ backgroundColor: piece.hexes[v] }} />}
          <bdi>{v}</bdi>
        </button>
      ))}
    </div>
  );
}

/** What stands in the sheet: each piece with its real choices, then the button. */
export function PickBody({ pieces, picks, locale, her }: { pieces: Piece[]; picks: Picks; locale: LocaleCode; her?: boolean }) {
  const alone = pieces.length === 1;
  const { added, gap } = picks;
  const body = useRef<HTMLDivElement>(null);
  const press = () => {
    picks.confirm();
    // On a short phone the missing question can lie under the sheet's edge.
    body.current?.querySelector("[data-gap]")?.scrollIntoView?.({ block: "center", behavior: motionSpeed() ? "smooth" : "auto" });
  };
  const toCart = kitWord("to_cart", locale, undefined, her);
  // The button names the choice that is still missing, or says "add".
  const missing = gap && (alone ? kitWord("pick", locale, { option: gap.o.name }, her) : kitWord("missing", locale, { option: gap.o.name, name: gap.p.name }));
  const says = missing || kitWord(alone ? "add_one" : "add_all", locale, undefined, her);
  return (
    <div ref={body} data-pick-sheet data-rtl={readsRtl(locale) || undefined} className={cn("font-bk-body", readsRtl(locale) ? "[direction:rtl]" : "[direction:ltr]")}>
      <PickStyle />
      <div className="t1-pieces">
        {pieces.map((p, i) => (
          <div key={p.id} data-sheet-piece={p.id} data-alone={alone || undefined} className="t1-piece">
            <span className="t1-piece-photo">
              {p.image && (
                <Image src={p.image} alt="" fill sizes="180px" unoptimized={!isOptimizableImageHost(p.image)} className={isCutOut(p.image) ? "object-contain" : "object-cover"} />
              )}
            </span>
            <p data-i18n-field className="t1-piece-name">
              {p.name}
            </p>
            <p className="t1-piece-price">
              <Money amount={picks.priceOf(p, i)} locale={locale} />
            </p>
            <div className="t1-piece-asks">
              {p.onPage && (
                <StoreLink href={p.href} className="t1-piece-link">
                  {kitWord("on_page", locale, undefined, her)}
                </StoreLink>
              )}
              {added && !p.onPage && <p className="t1-piece-chosen">{Object.values(picks.choices[i] ?? {}).join("، ")}</p>}
              {!added &&
                !p.onPage &&
                p.options
                  .filter((o) => o.values.length > 1)
                  .map((o) => (
                    <div key={o.name}>
                      {alone && <p className="t1-asks-name">{o.name}</p>}
                      <Options piece={p} at={i} option={o} picks={picks} />
                    </div>
                  ))}
            </div>
          </div>
        ))}
      </div>
      <p className="t1-cod">
        <MaterialIcon name="payments" className="text-xl" />
        {kitWord("cod", locale)}
      </p>
      {added ? (
        <StoreLink href="/cart" data-pick-added className="t1-go">
          <span role="status">{toCart}</span>
          <Money amount={picks.addable} locale={locale} beside={toCart} />
        </StoreLink>
      ) : (
        picks.canAdd && (
          <button type="button" data-pick-confirm onClick={press} className="t1-go">
            <span>{says}</span>
            <Money amount={picks.addable} locale={locale} beside={says} />
          </button>
        )
      )}
    </div>
  );
}

/** The sheet for one piece, drawn while it is asked for. `her`: the shop speaks
 *  to women. `onClose` runs once the sheet has left the screen. */
export function PickSheet({ piece, picks, locale, her, onClose }: { piece: Piece; picks: Picks; locale: LocaleCode; her?: boolean; onClose: () => void }) {
  const [leaves, setLeaves] = useState(false);
  useEffect(() => {
    if (!leaves) return;
    const id = window.setTimeout(onClose, LEAVES_MS);
    return () => window.clearTimeout(id);
  }, [leaves, onClose]);
  return (
    <SheetDialog
      open={!leaves}
      onClose={() => setLeaves(true)}
      title={kitWord(picks.added ? "added" : "add_one", locale, undefined, her)}
      closeLabel={chromeString("close", locale)}
      locale={locale}
      className="t1-sheet"
    >
      <PickBody pieces={[piece]} picks={picks} locale={locale} her={her} />
    </SheetDialog>
  );
}

/** How long a card says "it is in". */
const DONE_MS = 1600;

/** The + on a product card. With a mouse, a piece that only asks for a size
 *  shows its sizes over the photo and one click adds it. `made`: what the
 *  shopper has already chosen where the card stands, so it is not asked again;
 *  give the button that choice as its key. */
export function QuickAdd({ piece, made, locale, her, className }: { piece: Piece; made?: Choice; locale: LocaleCode; her?: boolean; className?: string }) {
  const picks = usePicks([piece], made ? [made] : []);
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const plus = useRef<HTMLButtonElement>(null);
  const questions = piece.options.filter((o) => o.values.length > 1 && !made?.[o.name]);
  const asks = questions.length > 0 || piece.onPage;
  const swift = questions.length === 1 && questions[0].isSize && !piece.onPage ? questions[0] : null;

  useEffect(() => {
    if (done === null) return;
    const id = window.setTimeout(() => setDone(null), DONE_MS);
    return () => window.clearTimeout(id);
  }, [done]);

  const press = () => {
    picks.again();
    if (asks) return setOpen(true);
    picks.add();
    setDone("");
  };
  const earlyTap = useEarlyTap(press);

  return (
    <>
      <PickStyle />
      {swift && (
        // The mouse's shortcut only: the button beside it does the same for
        // everyone else, so a keyboard and a screen reader meet one control.
        <span aria-hidden="true" className="t1-swift font-bk-body">
          {swift.values.map((v) => (
            <button
              key={v}
              type="button"
              tabIndex={-1}
              disabled={!valueAvailable(piece, picks.choices[0] ?? {}, swift.name, v)}
              data-done={done === v || undefined}
              onClick={() => {
                picks.choose(0, swift.name, v);
                setDone(v);
              }}
            >
              {done === v ? <MaterialIcon name="check" className="text-xl" /> : <bdi>{v}</bdi>}
            </button>
          ))}
        </span>
      )}
      <button
        ref={plus}
        type="button"
        data-quick-add={piece.id}
        data-done={done !== null || undefined}
        {...earlyTap}
        onClick={press}
        aria-label={kitWord("add_named", locale, { name: piece.name }, her)}
        aria-haspopup={asks ? "dialog" : undefined}
        className={cn("t1-plus", className)}
      >
        <MaterialIcon name={done !== null ? "check" : "add"} className="text-[28px]" />
      </button>
      {open && (
        <PickSheet
          piece={piece}
          picks={picks}
          locale={locale}
          her={her}
          onClose={() => {
            setOpen(false);
            plus.current?.focus();
          }}
        />
      )}
    </>
  );
}
