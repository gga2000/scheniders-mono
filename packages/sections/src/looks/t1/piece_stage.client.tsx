"use client";

// The product page's live parts: the photos, which follow the colour the
// shopper picks, and the buying side with the one bar that never leaves the
// screen. They meet in the shared variant store, so any other section on the
// page sees the same choice.

import Image from "next/image";
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { boutiqueString } from "../../helpers/boutique-strings";
import { SheetDialog } from "../../helpers/bottom-sheet";
import { boxBuilderPath, isBoxProduct } from "../../helpers/box";
import { chromeString } from "../../helpers/chrome-strings";
import { ClipStage } from "../../helpers/clip-mark";
import type { ShownPanel } from "../../helpers/faq-items";
import { formatPrice, formatPriceParts, formatSavings } from "../../helpers/format";
import { isOptimizableImageHost } from "../../helpers/image";
import { menuString } from "../../helpers/menu-strings";
import { MaterialIcon, WhatsAppIcon } from "../../helpers/primitives";
import { keepPlus } from "../../helpers/product-name";
import { readsRtl } from "../../helpers/reading";
import { isBuyable } from "../../helpers/stock";
import { StoreLink } from "../../helpers/store-context";
import { useAxisPicks } from "../../helpers/use-axis-picks";
import { useBuy } from "../../helpers/use-buy";
import { useEarlyTap } from "../../helpers/use-early-tap";
import { cn } from "../../helpers/utils";
import { optionRows, productAxes } from "../../helpers/variant-axes";
import { stockLeftFor, useVariantStore, variantPickerAnchor } from "../../helpers/variant-store";
import { whatsappOrderLink } from "../../helpers/whatsapp";
import { ZoomDialog } from "../../helpers/zoom-dialog";
import type { Product } from "../../types";
import { isCutOut, isSlimCutOut, isTallCutOut, isWideCutOut } from "./cutout";
import { labelled } from "./figures";
import { Fit, FitLines, hangs as reachesDown, posterLines } from "../../helpers/fit";
import { Glass } from "./lapis/glass.lazy";
import { Hung } from "./rail/hung";
import { Sway } from "./rail/sway.lazy";
import { Money, needsRoom, PickSheet, PickStyle, usePicks, type Choice } from "./pick.client";
import type { Piece } from "./piece";
import { Named } from "./track/named";
import { holdOf } from "./track/spots";
import { StageGoal } from "./track/stage_goal.lazy";
import { kitWord } from "./words";

const wide = () => window.matchMedia("(min-width: 1024px)").matches;
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The name in the picture's own type on a phone: at most two lines of about
 *  this many letters. A piece that lies wide leaves more of the wall free. */
const PHONE_LINE = 9;
const PHONE_LINE_FREE = 5;
/** Longer lines than this are too small to be read through the goal's net:
 *  they stand before it. */
const THROUGH_NET = 18;

/** How a look sets the name on a computer: letters in one line, and lines.
 *  Then the letters in one of the phone's lines, where they are not the usual. */
export type PosterLines = readonly [letters: number, most: number, onPhone?: number];

/** What every photo hangs from, side by side. */
export type Hangs = "rail" | "goal";

/** Arabic letters that end a word far below its line. */
const HANGS = /[جحخچعغىيیېێ]$/;

/** A line under dots and tails: a look with tight lines gives it a gap (`--t1s-gap`). */
const isUnder = (lines: string[], i: number): boolean => i > 0 && reachesDown(lines[i - 1] ?? "");

/** The product's name as the picture's own type. The page's title is in the
 *  panel, so this one is only drawn. */
function NamePoster({ name, wide: [letters, most, onPhone = PHONE_LINE], free }: { name: string; wide: PosterLines; free?: boolean }) {
  const lines = posterLines(name, free ? PHONE_LINE_FREE : onPhone, 2);
  const stack = posterLines(name, letters, most);
  const hangs = stack[stack.length - 1]?.split(" ").some((word) => HANGS.test(word));
  return (
    <span aria-hidden="true" data-hangs={hangs || undefined} data-low={reachesDown(lines[lines.length - 1] ?? "") || undefined} className="t1s-poster font-bk-display" style={{ "--rows": lines.length, "--stack": stack.length, "--gaps": stack.filter((_, i) => isUnder(stack, i)).length } as CSSProperties}>
      <span className="t1s-poster-lines">
        {lines.map((line, i) => (
          <Fit key={i} text={line} ghost className={isUnder(lines, i) ? "t1s-under" : undefined} />
        ))}
      </span>
      <span className="t1s-poster-stack">
        {stack.map((line, i) => (
          <Fit key={i} text={line} ghost className={isUnder(stack, i) ? "t1s-under" : undefined} />
        ))}
      </span>
    </span>
  );
}

/** One photo in the look's room. The page's own opens large on a tap; without
 *  `onOpen` it is only drawn, as the magnifying glass shows it. */
function StageCell({
  src,
  at,
  name,
  poster,
  posed,
  alt = "",
  sizes,
  onOpen,
  children,
}: {
  src: string;
  /** Its place in the row. */
  at: number;
  name: string;
  poster: PosterLines;
  posed: boolean;
  alt?: string;
  sizes: string;
  onOpen?: (e: MouseEvent<HTMLButtonElement>) => void;
  children?: ReactNode;
}) {
  const cut = isCutOut(src);
  const print = posed && at === 0 && !cut;
  const wideCut = isWideCutOut(src);
  const photo = (
    <Image
      src={src}
      alt={alt}
      fill
      loading={at === 0 ? "eager" : "lazy"}
      fetchPriority={at === 0 ? "high" : undefined}
      draggable={false}
      sizes={sizes}
      // Under the glass the sharper file takes the place of the first one
      // while it is looked at: read on the side, it would leave the glass empty.
      decoding={onOpen ? "async" : "sync"}
      unoptimized={!isOptimizableImageHost(src)}
      className={cut ? "object-contain" : "object-cover"}
    />
  );
  return (
    <div data-at={at} data-cut={cut || undefined} data-wide={wideCut || undefined} data-tall={isTallCutOut(src) || undefined} data-slim={isSlimCutOut(src) || undefined} data-print={print || undefined} className="t1s-cell">
      {(cut || print) && <NamePoster name={name} wide={poster} free={wideCut} />}
      {onOpen ? (
        <button type="button" onClick={onOpen} className="t1s-photo">
          {photo}
        </button>
      ) : (
        <span className="t1s-photo">{photo}</span>
      )}
      {children}
    </div>
  );
}

/** One photo as it hangs from the rail of the abaya shop. */
function HungCell({ src, at, name, alt, onOpen, children }: { src: string; at: number; name: string; alt: string; onOpen: (e: MouseEvent<HTMLButtonElement>) => void; children?: ReactNode }) {
  const cut = isCutOut(src);
  return (
    <div data-at={at} data-cut={cut || undefined} data-print={!cut || undefined} className="t1s-cell">
      <button type="button" onClick={onOpen} className="t1s-photo">
        <Hung name={name} image={src} sizes={cut ? "(min-width: 1024px) 38vw, 105vw" : "(min-width: 1024px) 32vw, 86vw"} alt={alt} first={at === 0} waits={at > 0} />
      </button>
      {children}
    </div>
  );
}

/** One photo as it is tied in the goal of the sport shop: the look's own
 *  goods by themselves, any other on a board, and a board with the name where
 *  there is none. */
function TiedCell({ src, at, name, alt, onOpen, children }: { src: string; at: number; name: string; alt: string; onOpen?: (e: MouseEvent<HTMLButtonElement>) => void; children?: ReactNode }) {
  const hold = holdOf(src);
  const look = cn("t1s-photo", !hold && "t1k-board");
  return (
    <div data-at={at} data-hold={hold} className="t1s-cell">
      <div className="t1k-tied">
        {onOpen ? (
          <button type="button" onClick={onOpen} className={look}>
            <Image
              src={src}
              alt={alt}
              fill
              loading={at < 2 ? "eager" : "lazy"}
              fetchPriority={at === 0 ? "high" : undefined}
              draggable={false}
              sizes={hold ? "(min-width: 1024px) 36vw, 92vw" : "(min-width: 1024px) 32vw, 74vw"}
              unoptimized={!isOptimizableImageHost(src)}
            />
          </button>
        ) : (
          <span aria-hidden="true" className={look}>
            <Named name={name} />
          </span>
        )}
        {children}
      </div>
    </div>
  );
}

const sizesOf = (src: string) => (isCutOut(src) ? "(min-width: 1024px) 50vw, 100vw" : "(min-width: 1024px) 36vw, 100vw");
/** The same photo as large as the glass draws it. */
const CLOSE_SIZES = "(min-width: 1024px) 110vw, 220vw";

export function StagePhotos({
  product,
  photos,
  hasWords,
  poster,
  posed,
  glass,
  hangs,
  locale,
}: {
  product: Product;
  photos: string[];
  /** The shop's words follow as one more tile. */
  hasWords: boolean;
  poster: PosterLines;
  /** The look poses an ordinary first photo too: it stands in the room as a
   *  print, with the name in large type, like a cut-out piece. */
  posed: boolean;
  /** The magnifying glass lies on the photos. */
  glass?: boolean;
  /** The photos hang side by side. */
  hangs?: Hangs;
  locale: LocaleCode;
}) {
  const { id } = product;
  const name = keepPlus(product.name);
  const preview = useVariantStore((s) => s.preview[id] ?? null);
  const chosen = useVariantStore((s) => s.selected[id] ?? null);
  // The colour picked beside the photos leads them with its own.
  const lead = product.variants?.find((v) => v.id === chosen)?.image_url ?? preview;
  const list = lead ? [lead, ...photos.filter((u) => u !== lead)] : photos;
  const [at, setAt] = useState(0);
  const [zoom, setZoom] = useState<{ src: string; x: number; y: number } | null>(null);
  const track = useRef<HTMLDivElement>(null);
  const rtl = readsRtl(locale);

  useEffect(() => {
    const root = track.current;
    if (!lead || !root) return;
    const behavior = calm() ? "auto" : "smooth";
    if (wide()) root.firstElementChild?.scrollIntoView({ block: "nearest", behavior });
    else root.scrollTo({ left: 0, behavior });
  }, [lead]);

  useEffect(() => {
    const root = track.current;
    if (!root || hangs === "rail" || list.length < 2) return;
    const io = new IntersectionObserver(
      (entries) => {
        const on = entries.find((e) => e.isIntersecting)?.target;
        if (on instanceof HTMLElement) setAt(Number(on.dataset.at));
      },
      { root, threshold: 0.6 },
    );
    root.querySelectorAll("[data-at]").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [list.length, lead, hangs]);

  const go = (i: number) => {
    const root = track.current;
    const cell = root?.querySelector<HTMLElement>(`[data-at="${i}"]`);
    if (!root || !cell) return;
    const spare = rtl ? root.clientWidth - cell.offsetWidth : 0;
    root.scrollTo({ left: cell.offsetLeft - spare, behavior: calm() ? "auto" : "smooth" });
  };
  const next = () => {
    if (!wide() && list.length > 1) go((at + 1) % list.length);
  };

  // The enlarged photo opens on the spot that was touched. A keyboard's
  // press has no spot, so it opens in the middle.
  const enlarge = (src: string) => (e: MouseEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const spot = e.detail > 0;
    setZoom({ src, x: spot ? (e.clientX - r.left) / r.width : 0.5, y: spot ? (e.clientY - r.top) / r.height : 0.5 });
  };

  if (list.length === 0) {
    if (hangs === "goal") {
      return (
        <div className="t1s-photos">
          <div ref={track} className="t1s-track">
            <TiedCell src="" at={0} name={name} alt="" />
          </div>
          <StageGoal productId={id} track={track} photos="" onward={next} locale={locale} />
        </div>
      );
    }
    return (
      <div className="t1s-photos">
        <div className="t1s-track">
          <div data-bare className="t1s-cell">
            {hangs ? (
              <span aria-hidden="true" className="t1s-photo">
                <Hung name={name} image="" sizes="" />
              </span>
            ) : (
              <NamePoster name={name} wide={poster} />
            )}
          </div>
        </div>
      </div>
    );
  }
  // On a computer the photos stand two to a row. A posed piece has the first
  // row to itself; beside an ordinary photo stands its name, unless that would
  // leave a place empty with no words to fill it. On a rail and in a goal the
  // first two hang together; the shop's words hang on the rail too, beside a
  // photo that has no other, while a goal is all for the pieces.
  const whole = hangs ? list.length === 1 && (hangs === "goal" || !hasWords) : posed || isCutOut(list[0]);
  const named = !hangs && !whole && (hasWords || list.length % 2 === 1);
  const tiles = list.length + (whole ? -1 : named ? 1 : 0);
  const altOf = (i: number) => (i === 0 ? name : `${name}, ${kitWord("photo", locale, { n: String(i + 1) })}`);
  const clip = (src: string) => src === photos[0] && isBuyable(product) && <ClipStage product={product} locale={locale} />;
  // A piece that lies wide leaves room for its name in larger letters.
  const lies = hangs === "goal" && isWideCutOut(photos[0] ?? "");
  const over = hangs ? posterLines(name, lies ? PHONE_LINE : (poster[2] ?? PHONE_LINE), 2) : [];
  const Hanging = hangs === "goal" ? TiedCell : HungCell;
  return (
    <div data-odd={tiles % 2 === 1 || undefined} data-led={lead !== null || undefined} data-lies={lies || undefined} className="t1s-photos">
      {hangs && (
        <span data-small={over.some((line) => line.length > THROUGH_NET) || undefined} className="t1s-over font-bk-display" style={{ "--rows": over.length } as CSSProperties}>
          <FitLines lines={over} ghost />
        </span>
      )}
      <div ref={track} className="t1s-track">
        {list.map((src, i) =>
          hangs ? (
            <Hanging key={src} src={src} at={i} name={name} alt={altOf(i)} onOpen={enlarge(src)}>
              {clip(src)}
            </Hanging>
          ) : (
            <StageCell
              key={src}
              src={src}
              at={i}
              name={name}
              poster={poster}
              posed={posed}
              alt={altOf(i)}
              sizes={sizesOf(src)}
              onOpen={enlarge(src)}
            >
              {clip(src)}
            </StageCell>
          ),
        )}
        {named && (
          <div className="t1s-title">
            <NamePoster name={name} wide={poster} />
          </div>
        )}
      </div>
      {hangs === "rail" && <Sway track={track} />}
      {hangs === "goal" && <StageGoal productId={id} track={track} photos={list.join()} onward={next} locale={locale} />}
      {list.length > 1 && hangs !== "rail" && (
        <div className="t1s-marks">
          {list.map((src, i) => (
            <button key={src} type="button" aria-label={kitWord("photo", locale, { n: String(i + 1) })} aria-current={i === at || undefined} onClick={() => go(i)}>
              <i />
            </button>
          ))}
        </div>
      )}
      {glass && (
        <Glass label={kitWord("glass", locale)} ltr={!rtl} track={track}>
          {(close) => (
            <div className="t1s-track">
              {list.map((src, i) => (
                <StageCell key={src} src={src} at={i} name={name} poster={poster} posed={posed} sizes={close ? CLOSE_SIZES : sizesOf(src)} />
              ))}
            </div>
          )}
        </Glass>
      )}
      <ZoomDialog
        src={zoom?.src ?? list[0]}
        alt={name}
        at={zoom ?? undefined}
        open={zoom !== null}
        onClose={() => setZoom(null)}
        closeLabel={chromeString("close", locale)}
      />
    </div>
  );
}

/** Dark or light words on a flat colour, whichever reads. */
function wordsOn(hex: string): string {
  const full = hex.length < 7 ? hex.replace(/[0-9a-f]/gi, "$&$&") : hex;
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(full.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.2 ? "#1f1a1b" : "#fff";
}

export interface SizeLine {
  /** Empty for a line that speaks of no one size. */
  size: string;
  value: string;
}

const noSubscription = () => () => {};

/** Where this page is, once the browser has it: the server does not know. */
const usePageUrl = () =>
  useSyncExternalStore(
    noSubscription,
    () => `${window.location.origin}${window.location.pathname}`,
    () => "",
  );

/** What the bar must not cover: a section with a buy button of its own, and
 *  the end of the page. */
const CLEAR_OF = "[data-outfit-builder],[data-section-type=length_guide],[data-section-type=site_footer]";

/** An option with one value needs no asking. */
const settled = (product: Product): Choice =>
  Object.fromEntries(optionRows(product, {}).flatMap((r) => (r.values.length === 1 && r.values[0].available ? [[r.name, r.values[0].label]] : [])));

function AskSheet({ piece, made, locale, her, onClose }: { piece: Piece; made: Choice; locale: LocaleCode; her?: boolean; onClose: () => void }) {
  const picks = usePicks([piece], [made]);
  return <PickSheet piece={piece} picks={picks} locale={locale} her={her} onClose={onClose} />;
}

export function StagePanel({
  product,
  piece,
  sign,
  made,
  line,
  addLabel,
  lowStockThreshold,
  sizeGuide,
  notes,
  wears,
  whatsapp,
  pinned,
  her,
  locale,
}: {
  product: Product;
  /** The same product as the sheet adds it; null when it cannot be added. */
  piece: Piece | null;
  /** Letters in one line of a title as large as its box; without it the title
   *  is set in one size. */
  sign?: number;
  /** What it is made of, beside the price. */
  made: { key: string; text: string }[];
  line: string;
  addLabel: string;
  lowStockThreshold: number;
  sizeGuide: SizeLine[];
  /** Payment, delivery, returns: a title each, and its answer. */
  notes: ShownPanel[];
  wears: string;
  /** The shop's number; empty for no button. */
  whatsapp: string;
  /** False where the page has an order bar of its own. */
  pinned: boolean;
  /** The shop speaks to women. */
  her?: boolean;
  locale: LocaleCode;
}) {
  const [start] = useState(() => settled(product));
  const { rows, picks, pick, chosen, chosenLeft } = useAxisPicks(product, start);
  const { chosen: bought, unitPrice, soldOut, needsVariant, add } = useBuy(product);
  const [wanted, setWanted] = useState(false);
  const [asking, setAsking] = useState(false);
  const [paper, setPaper] = useState<ShownPanel | "guide" | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  const [away, setAway] = useState(false);
  const asks = useRef<HTMLDivElement>(null);
  const go = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const url = usePageUrl();
  const side = readsRtl(locale) ? "[direction:rtl]" : "[direction:ltr]";

  const box = isBoxProduct(product);
  const sizeName = productAxes(product).size?.name;
  const questions = rows.filter((r) => r.values.length > 1);
  const known = rows.filter((r) => r.values.length === 1);
  // Variants saved without options are told apart by their names alone.
  const names = rows.length === 0 && !box ? bought.variants : [];
  const missing = questions.find((r) => !picks[r.name])?.name ?? (names.length > 0 ? kitWord("kind", locale) : undefined);
  const left = chosen ? chosenLeft : names.length > 0 && bought.variant ? stockLeftFor(product, bought.variant) : rows.length + names.length === 0 ? stockLeftFor(product, null) : 0;
  const low = !soldOut && left > 0 && left <= lowStockThreshold;
  // A piece just added stays "in the bag" until another choice is made.
  const key = bought.variant?.id ?? product.id;
  const inBag = added === key;

  useEffect(() => {
    if (!pinned) return;
    const over = new Set<Element>();
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => (e.isIntersecting ? over.add(e.target) : over.delete(e.target)));
        setAway(over.size > 0);
      },
      { rootMargin: "0px 0px -72px 0px" },
    );
    document.querySelectorAll(CLEAR_OF).forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [pinned]);

  const press = () => {
    if (needsVariant) {
      if (!wide() && piece) return setAsking(true);
      setWanted(true);
      asks.current?.querySelector<HTMLElement>("[data-open] button:not(:disabled)")?.focus();
      return;
    }
    if (add()) setAdded(key);
  };
  const earlyTap = useEarlyTap(press);

  const show = (what: ShownPanel | "guide") => (e: MouseEvent<HTMLButtonElement>) => {
    opener.current = e.currentTarget;
    setPaper(what);
  };

  const shown = keepPlus(product.name);
  const was = product.compare_at_price ?? 0;
  const saved = formatSavings(was, unitPrice, locale);
  const label = soldOut ? kitWord("sold_out", locale) : needsVariant && missing ? kitWord("pick", locale, { option: missing }, her) : addLabel;
  const order = whatsappOrderLink(whatsapp, { name: product.name, price: formatPrice(unitPrice, locale), variant: bought.variant?.name, url }, locale);

  return (
    <div className="t1s-panel">
      <PickStyle />
      <div className="t1s-panel-in">
        <div className="t1s-say">
          <div className="t1s-top">
            <h1 className="t1s-name font-bk-display">
              <span data-i18n-field>{shown}</span>
              {sign && <FitLines lines={posterLines(shown, sign, 3)} ghost className="t1s-sign" />}
            </h1>
            <p className="t1s-price">
              <Money amount={unitPrice} locale={locale} />
              {saved && (
                <>
                  <s>
                    <bdi>{formatPriceParts(was, locale).amount}</bdi>
                  </s>
                  <span className="t1s-saved">{kitWord("save", locale, { amount: saved }, her)}</span>
                </>
              )}
            </p>
            {made.length > 0 && (
              <p className="t1s-made">
                {made.map((d) => (
                  <bdi key={d.key} data-detail={d.key}>
                    {d.text}
                  </bdi>
                ))}
              </p>
            )}
          </div>
          {line && (
            <p data-i18n-field className="t1s-line">
              {line}
            </p>
          )}
          {notes.length > 0 && (
            <div className="t1s-notes">
              <ul>
                {notes.map((n) => (
                  <li key={n.i}>
                    <button type="button" aria-haspopup="dialog" onClick={show(n)}>
                      <span data-i18n-field={`items[${n.i}].title_i18n`}>{n.title}</span>
                      <MaterialIcon name="add" className="text-2xl" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div ref={asks} className="t1s-asks" {...(rows.length > 0 && variantPickerAnchor(product.id))}>
            {questions.map((row) => {
              const picked = picks[row.name];
              const pictured = row.kind === "colour" && row.values.every((v) => v.image);
              return (
                <div key={row.name} className="t1s-ask" data-open={!picked || undefined} data-want={(wanted && !picked) || undefined}>
                  <p className="t1s-ask-name">
                    <b>{row.name}</b>
                    {picked && <bdi>{picked}</bdi>}
                    {low && row === questions[questions.length - 1] && <span className="t1s-left">{kitWord("left", locale, { count: String(left) })}</span>}
                    {row.name === sizeName && sizeGuide.length > 0 && (
                      <button type="button" aria-haspopup="dialog" onClick={show("guide")} className="t1s-guide">
                        <MaterialIcon name="straighten" className="text-xl" />
                        <span>{kitWord("size_guide", locale)}</span>
                      </button>
                    )}
                  </p>
                  <div
                    role="group"
                    aria-label={row.name}
                    className={row.kind === "colour" ? "t1s-colours" : "t1-opts"}
                    data-pictured={pictured || undefined}
                    data-wide={(row.kind !== "colour" && needsRoom(row.values.map((v) => v.label))) || undefined}
                    {...labelled(row.values.map((v) => v.label))}
                  >
                    {row.values.map((v) => {
                      const flat = row.kind === "colour" && !pictured && v.hex?.startsWith("#") ? v.hex : null;
                      return (
                        <button
                          key={v.label}
                          type="button"
                          data-value={v.label}
                          aria-pressed={picked === v.label}
                          aria-label={v.available ? v.label : boutiqueString("unavailable", locale, { label: v.label })}
                          disabled={!v.available}
                          onClick={() => pick(row, v)}
                          className={row.kind === "colour" ? "t1s-colour" : "t1-opt"}
                          style={flat ? { backgroundColor: flat, color: wordsOn(flat) } : undefined}
                        >
                          {pictured && v.image && <Image src={v.image} alt="" fill sizes="96px" unoptimized={!isOptimizableImageHost(v.image)} className="object-cover" />}
                          <bdi>{v.label}</bdi>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
            {names.length > 0 && (
              <div className="t1s-ask" data-open={!bought.variant || undefined} data-want={(wanted && !bought.variant) || undefined}>
                <p className="t1s-ask-name">
                  <b>{kitWord("kind", locale)}</b>
                  {low && <span className="t1s-left">{kitWord("left", locale, { count: String(left) })}</span>}
                </p>
                <div role="group" aria-label={kitWord("kind", locale)} className="t1-opts" data-wide>
                  {names.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      data-value={v.name}
                      aria-pressed={bought.variant?.id === v.id}
                      disabled={stockLeftFor(product, v) <= 0}
                      onClick={() => bought.select(v.id)}
                      className="t1-opt"
                    >
                      <bdi>{v.name}</bdi>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {(known.length > 0 || wears || (low && questions.length + names.length === 0)) && (
              <p className="t1s-known">
                {known.map((r) => (
                  <span key={r.name}>
                    <b>{r.name}</b> <bdi>{r.values[0].label}</bdi>
                  </span>
                ))}
                {wears && <span>{wears}</span>}
                {low && questions.length + names.length === 0 && <span className="t1s-left">{kitWord("left", locale, { count: String(left) })}</span>}
              </p>
            )}
          </div>
        </div>
        <div data-stage-bar data-pinned={pinned || undefined} data-away={away || undefined} className="t1s-bar">
          {box ? (
            <StoreLink href={boxBuilderPath(product.id)} className="t1-go">
              <span>{menuString("fill_box", locale)}</span>
              <Money amount={unitPrice} locale={locale} beside={menuString("fill_box", locale)} />
            </StoreLink>
          ) : inBag ? (
            <StoreLink href="/cart" data-added className="t1-go">
              <span role="status" className="t1s-in">
                <MaterialIcon name="check" className="text-[28px]" />
                {kitWord("added", locale)}
              </span>
              <span>{kitWord("to_cart", locale, undefined, her)}</span>
            </StoreLink>
          ) : (
            <button ref={go} type="button" {...earlyTap} disabled={soldOut} onClick={press} className="t1-go">
              <span key={label} className="t1s-label">
                {label}
              </span>
              <Money amount={unitPrice} locale={locale} beside={label} />
            </button>
          )}
          {order && (
            <a href={order} target="_blank" rel="noopener noreferrer" aria-label={kitWord("whatsapp", locale, undefined, her)} className="t1s-wa">
              <WhatsAppIcon shadow={false} className="h-7 w-7" />
            </a>
          )}
        </div>
      </div>
      {asking && piece && (
        <AskSheet
          piece={piece}
          made={Object.fromEntries(Object.entries(picks).flatMap(([k, v]) => (v ? [[k, v]] : [])))}
          locale={locale}
          her={her}
          onClose={() => {
            setAsking(false);
            go.current?.focus();
          }}
        />
      )}
      <SheetDialog
        open={paper !== null}
        onClose={() => {
          setPaper(null);
          opener.current?.focus();
        }}
        title={paper === null || paper === "guide" ? kitWord("size_guide", locale) : paper.title}
        closeLabel={chromeString("close", locale)}
        locale={locale}
        className="t1-sheet t1s-paper"
      >
        {paper === "guide" ? (
          <ul className={cn("t1s-sizes", side)}>
            {sizeGuide.map((l, i) => (
              <li key={i}>
                {l.size && (
                  <b>
                    <bdi>{l.size}</bdi>
                  </b>
                )}
                <span>{l.value}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p data-i18n-field={paper?.body.own ? `items[${paper.i}].body_i18n` : undefined} className={cn("t1s-answer", side)}>
            {paper?.body.text}
          </p>
        )}
      </SheetDialog>
    </div>
  );
}
