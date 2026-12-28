"use client";

// The shop's categories as folders on a phone's home screen. A tap opens one
// the way a phone does: its little pictures fly out to their places and grow
// into products to tap, the rest of the screen goes soft behind them. Until
// this code runs a folder is a plain link to its category.

import { useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { nameWidth } from "../../../helpers/name-width";
import { readingTextClass } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { useStill } from "../../t5/press";
import { T2Icon } from "../icons";
import { flow, longLine, t2String } from "../kit";
import { isCutOut, Pic } from "../pic";
import type { LocaleCode } from "@scheniders/shared";

export interface FolderGood {
  id: string;
  name: string;
  image: string | null;
  href: string;
  amount: string;
  currency: string;
  soldOut: boolean;
}

export interface Folder {
  key: string;
  label: string;
  /** The field its name is written in, for the store editor. */
  field?: string;
  href: string;
  /** One photo over the whole folder: the merchant's own, or that of a page with no products of its own. */
  photo: string | null;
  /** What it opens on; with none, a tap goes straight to `href`. */
  goods: FolderGood[];
  /** Products in the whole category. */
  count: number;
}

/** Our own is the land alone, cut along its crest: the sky over it is drawn. */
export interface Wallpaper {
  tall: string;
  /** The same for a wide screen; empty = the one photo everywhere. */
  wide: string;
  /** The shop's photo: it covers the whole screen in its own colours, and the title over it is white. */
  own: boolean;
}

/** Labels are one size, small enough for the longest up to this many ems; a longer one is cut. */
const LONGEST_LABEL = 7.5;
/** A folder shows four little pictures, or three and a cluster of the next four. */
const FACE = 4;
/** How large a picture is in a folder; alone in it, it is as large as four. */
const LITTLE = "(max-width:1024px) 64px, 90px";
const ALONE = "(max-width:1024px) 130px, 170px";
const littleOf = (goods: readonly FolderGood[]): string => (goods.length === 1 ? ALONE : LITTLE);
const FLIGHT = { duration: 440, easing: "cubic-bezier(.22,.9,.24,1)" };
const WORDS = { duration: 240, delay: 150, easing: "ease-out", fill: "backwards" } as const;

/** Plays `el` from where `from` stands to its own place, in the colour of `from`
 *  at first and with corners as round as its corners. */
function fly(el: Element, from: Element): Animation {
  const a = from.getBoundingClientRect();
  const b = el.getBoundingClientRect();
  const wide = a.width / b.width;
  const high = a.height / b.height;
  const { borderTopLeftRadius: round, backgroundColor } = getComputedStyle(from);
  const corner = (Number.parseFloat(round) || 0) * (round.endsWith("%") ? a.width / 100 : 1);
  return el.animate(
    [
      { transformOrigin: "0 0", transform: `translate(${a.left - b.left}px,${a.top - b.top}px) scale(${wide},${high})`, borderRadius: `${corner / wide}px / ${corner / high}px`, backgroundColor },
      { transformOrigin: "0 0", transform: "none" },
    ],
    FLIGHT,
  );
}

const appear = (el: Element): Animation => el.animate([{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], WORDS);

/** A product's picture, as a phone draws an app. `before`: the size it had in the
 *  folder; that file is there already and stands in until the larger one is. */
function Tile({ good, sizes, before }: { good: FolderGood; sizes: string; before?: string }) {
  const room = cn(isCutOut(good.image) && "p-[11%]");
  return (
    <span className="vh-tile vh-round relative block aspect-square overflow-hidden">
      {before && <Pic src={good.image} alt="" sizes={before} className={room} />}
      <Pic src={good.image} alt="" name={good.name} sizes={sizes} className={room} />
    </span>
  );
}

function Face({ folder }: { folder: Folder }) {
  const { goods, photo, label } = folder;
  if (photo || goods.length === 0) {
    return (
      <span className="vh-tile absolute inset-0 overflow-hidden rounded-[inherit]">
        <Pic src={photo} alt="" name={label} mode={isCutOut(photo) ? "cut" : "fill"} sizes="(max-width:1024px) 44vw, 264px" className={cn(isCutOut(photo) && "p-[12%]")} />
      </span>
    );
  }
  const packed = goods.length > FACE;
  const large = packed ? goods.slice(0, FACE - 1) : goods;
  return (
    <span data-face={Math.min(goods.length, FACE)} className="vh-face absolute">
      {large.map((g, k) => (
        <span key={g.id} data-mini={k} className="vh-round block">
          <Tile good={g} sizes={littleOf(goods)} />
        </span>
      ))}
      {packed && (
        <span className="vh-cluster grid grid-cols-2">
          {goods.slice(FACE - 1, FACE * 2 - 1).map((g, k) => (
            <span key={g.id} data-mini={FACE - 1 + k} className="vh-round block">
              <Tile good={g} sizes={LITTLE} />
            </span>
          ))}
        </span>
      )}
    </span>
  );
}

function OpenFolder({ folder, onShut, locale }: { folder: Folder; onShut: () => void; locale: LocaleCode }) {
  const { goods, count } = folder;
  return (
    <div className="absolute inset-0 z-10 grid overflow-y-auto overscroll-contain p-3 lg:p-8">
      <button type="button" tabIndex={-1} aria-hidden="true" onClick={onShut} className="absolute inset-0 cursor-default" />
      <div role="dialog" aria-label={folder.label} tabIndex={-1} data-sheet="" data-goods={goods.length} className="vh-sheet relative isolate m-auto p-3.5 outline-none lg:p-7">
        <span data-sheet-ground="" aria-hidden="true" className="vh-ground absolute inset-0 -z-10" />
        <div data-words="" className="mb-3.5 flex items-center justify-between gap-4 ps-1.5 lg:mb-6 lg:ps-0">
          <h3 className="min-w-0 font-bk-display text-[28px] font-bold leading-[1.45] lg:text-[44px]">{folder.label}</h3>
          <button type="button" onClick={onShut} aria-label={t2String("close", locale)} className="vh-shut grid h-12 w-12 shrink-0 place-items-center rounded-full">
            <T2Icon name="close" className="h-5 w-5" />
          </button>
        </div>
        <ul className="vh-goods grid" style={{ "--count": goods.length } as CSSProperties}>
          {goods.map((g, k) => (
            <li key={g.id} className="min-w-0 [container-type:inline-size]">
              <StoreLink href={g.href} className={cn("block", g.soldOut && "opacity-60")}>
                <span data-good={k} className="vh-round block">
                  <Tile good={g} sizes="(max-width:1024px) 144px, 260px" before={littleOf(goods)} />
                </span>
                <span data-words="" className="mt-2 block">
                  <span className={cn("line-clamp-2 text-balance pb-[.1em] font-bk-body text-[13px] font-medium leading-[1.5] lg:text-[16px]", readingTextClass(locale))}>{g.name}</span>
                  {g.soldOut ? (
                    <b className="block font-bk-body text-[13px]">{t2String("sold_out", locale)}</b>
                  ) : (
                    <span className="block whitespace-nowrap font-bk-body text-[11px]">
                      <bdi
                        className="font-bk-display text-[14px] text-[length:min(17px,calc((100cqi_-_22px)/var(--ems)))] font-bold lg:text-[length:min(24px,calc((100cqi_-_26px)/var(--ems)))]"
                        style={{ "--ems": (nameWidth(g.amount) * 1.2).toFixed(2) } as CSSProperties}
                      >
                        {g.amount}
                      </bdi>{" "}
                      {g.currency}
                    </span>
                  )}
                </span>
              </StoreLink>
            </li>
          ))}
        </ul>
        {count > goods.length && (
          <StoreLink data-words="" href={folder.href} className="vh-all mt-4 flex min-h-[52px] items-center justify-center gap-2.5 rounded-[22px] px-6 font-bk-body text-[16px] font-bold lg:mx-auto lg:mt-6 lg:w-fit lg:min-w-[320px]">
            {t2String("see_all", locale)} <bdi className="tabular-nums">{count}</bdi>
          </StoreLink>
        )}
      </div>
    </div>
  );
}

export function Folders({ folders, heading, wallpaper, locale }: { folders: Folder[]; heading: string; wallpaper: Wallpaper; locale: LocaleCode }) {
  const [open, setOpen] = useState<number | null>(null);
  const [shutting, setShutting] = useState(false);
  const screen = useRef<HTMLDivElement>(null);
  const moves = useRef<Animation[]>([]);
  const last = useRef<HTMLElement | null>(null);
  const still = useStill();

  useLayoutEffect(() => {
    if (open === null) {
      // Back on the folder it came out of, which can be reached again only now.
      last.current?.focus({ preventScroll: true });
      last.current = null;
      return;
    }
    const folder = screen.current?.querySelector<HTMLElement>(`[data-folder="${open}"]`) ?? null;
    const sheet = screen.current?.querySelector<HTMLElement>("[data-sheet]");
    if (!sheet) return;
    last.current = folder;
    sheet.focus({ preventScroll: true });
    sheet.scrollIntoView({ block: "nearest", behavior: still ? "auto" : "smooth" });
    if (still) return;
    const ground = sheet.querySelector("[data-sheet-ground]");
    const flights = [...sheet.querySelectorAll("[data-good]")].map((el) => {
      const mini = folder?.querySelector(`[data-mini="${el.getAttribute("data-good")}"]`);
      return mini ? fly(el, mini) : appear(el);
    });
    moves.current = [...(folder && ground ? [fly(ground, folder)] : []), ...flights, ...[...sheet.querySelectorAll("[data-words]")].map(appear)];
  }, [open, still]);

  const show = (i: number) => (e: MouseEvent) => {
    // A new tab, as with any link.
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    setOpen(i);
  };

  /** The same way back, from wherever it is. */
  const shut = async () => {
    if (open === null || shutting) return;
    setShutting(true);
    for (const move of moves.current) move.reverse();
    await Promise.all(moves.current.map((move) => move.finished));
    moves.current = [];
    setOpen(null);
    setShutting(false);
  };

  const away = open !== null;
  const label = Math.min(LONGEST_LABEL, Math.max(...folders.map((f) => nameWidth(f.label))) * 1.12);
  return (
    <section className={cn("px-2 py-1.5 lg:px-4 lg:py-2", flow(locale))}>
      <div
        ref={screen}
        data-open={(away && !shutting) || undefined}
        data-wall={wallpaper.own ? "own" : undefined}
        data-rows={Math.ceil(folders.length / 3)}
        className="vh-screen volt-rise relative isolate mx-auto flex max-w-[92rem] flex-col justify-between gap-5 overflow-hidden rounded-[28px] p-4 lg:gap-8 lg:p-10"
      >
        <span aria-hidden="true" className="vh-wall absolute inset-0 -z-10">
          <span className="vh-land absolute inset-x-0 bottom-0">
            <Pic src={wallpaper.tall} alt="" mode="fill" sizes="(max-width:767px) 130vw, 96vw" className={cn("vh-sharp", wallpaper.wide && "md:hidden")} />
            {wallpaper.wide && <Pic src={wallpaper.wide} alt="" mode="fill" sizes="96vw" className="vh-sharp max-md:hidden" />}
            {/* The screen behind an open folder: a very small copy, drawn large. */}
            <Pic src={wallpaper.tall} alt="" mode="fill" sizes="64px" className="vh-soft" />
          </span>
        </span>
        <div inert={away} className="vh-rest flex min-w-0 px-2 pt-2 lg:px-0 lg:pt-0">
          {heading && (
            <h2
              data-i18n-field="heading_i18n"
              className="vh-heading min-w-0 text-balance font-bk-display text-[length:calc(var(--k)*clamp(48px,16.5vw,76px))] font-bold leading-[max(1.24,var(--t2-lead,0))] lg:text-[length:calc(var(--k-lg)*clamp(84px,9vw,148px))]"
              style={longLine(heading, 10, 5, 9)}
            >
              {heading}
            </h2>
          )}
        </div>
        <ul inert={away} className="vh-rest vh-grid grid" style={{ "--n": folders.length, "--ems": label } as CSSProperties} data-folders={folders.length}>
          {folders.map((f, i) => (
            <li key={f.key} className="min-w-0 [container-type:inline-size]">
              <StoreLink
                href={f.href}
                data-folder={i}
                onClick={f.goods.length > 0 ? show(i) : undefined}
                aria-haspopup={f.goods.length > 0 ? "dialog" : undefined}
                className={cn("vh-folder vh-round relative block aspect-square outline-offset-4", open === i && "invisible")}
              >
                <Face folder={f} />
                <span className="sr-only">{f.label}</span>
              </StoreLink>
              <span aria-hidden="true" className="vh-label mt-1.5 block text-center font-bk-body text-[length:clamp(12px,calc(100cqi/var(--ems)),17px)] font-bold leading-[1.5] lg:mt-2.5 lg:text-[21px]">
                <span data-i18n-field={f.field} className="line-clamp-1">{f.label}</span>
              </span>
            </li>
          ))}
        </ul>
        {open !== null && <OpenFolder folder={folders[open]} onShut={shut} locale={locale} />}
      </div>
    </section>
  );
}
