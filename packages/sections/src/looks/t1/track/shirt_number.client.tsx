"use client";

import { memo, useEffect, useRef, useState, type CSSProperties } from "react";
import Image from "next/image";
import type { LocaleCode } from "@scheniders/shared";
import { FitLines, posterLines } from "../../../helpers/fit";
import { isOptimizableImageHost } from "../../../helpers/image";
import { motionSpeed } from "../../../helpers/motion-speed";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { rememberSize, useMySize } from "../../t7/my-size";
import type { Piece } from "../piece";
import { Money, QuickAdd } from "../pick.client";
import type { Kit, Team } from "./shirts";
import { holdOf } from "./spots";
import { useTurn } from "./use-turn";
import { pitchWord } from "./words";

/** The title stands left and right of his head: letters in a line there, and
 *  in one of a title too long for it, on a phone and on a computer. */
const BESIDE = 8;
const TALL_LINE = 14;
const WIDE_LINE = 20;
/** Letters in a line of the name on his shoulders, of a size on his back and of
 *  a name on a board. */
const CLUB_LINE = 16;
const NUMBER_LINE = 5;
const BOARD_LINE = 7;

/** The title in two halves of as many lines each, one for either side of his
 *  head; nothing when it is one word, or too long. */
function besideHead(title: string): { lines: string[]; rows: number } | null {
  const halves = posterLines(title, title.length / 2, 2);
  if (halves.length < 2) return null;
  for (const rows of [1, 2]) {
    const lines = halves.map((half) => posterLines(half, half.length / rows, rows));
    if (lines.every((l) => l.length === rows) && lines.flat().every((l) => l.length <= BESIDE)) return { lines: lines.flat(), rows };
  }
  return null;
}

/** Digits and Latin letters are printed in the face for figures. */
const inFigures = (label: string) => /^[\x20-\x7e]+$/.test(label);

/** A piece that is in stock in the number he wears. */
const Mine = memo(function Mine({ piece, kit, fresh, locale }: { piece: Piece; kit: Kit; fresh: boolean; locale: LocaleCode }) {
  // It walks in when the number brought it, not when the page did.
  const [enters] = useState(fresh);
  const board = !holdOf(piece.image);
  const axis = piece.options.find((o) => o.isSize)?.name;
  return (
    <li className="t1k-mine" data-board={board || undefined} data-enters={enters || undefined}>
      <StoreLink href={piece.href} aria-hidden="true" tabIndex={-1} className={cn("t1k-mine-photo", board && "t1k-mine-board")}>
        {piece.image ? (
          <Image src={piece.image} alt="" fill sizes="(min-width:1024px) 20vw, 45vw" unoptimized={!isOptimizableImageHost(piece.image)} />
        ) : (
          <span className="t1k-named font-bk-display">
            <FitLines lines={posterLines(piece.name, BOARD_LINE, 4)} ghost />
          </span>
        )}
      </StoreLink>
      <StoreLink href={piece.href} data-i18n-field className="t1k-mine-name">
        {piece.name}
      </StoreLink>
      <Money amount={kit.price} locale={locale} className="t1k-mine-price font-bk-display" />
      <QuickAdd key={kit.size} piece={piece} made={axis && kit.size ? { [axis]: kit.size } : undefined} locale={locale} className="t1k-mine-plus" />
    </li>
  );
});

interface ShirtNumberProps {
  title: string;
  /** The name on his shoulders. */
  club: string;
  team: Team;
  tenantId: string;
  locale: LocaleCode;
}

export function ShirtNumberClient({ title, club, team: { by, shirts, pieces, first }, tenantId, locale }: ShirtNumberProps) {
  const back = useRef<HTMLDivElement>(null);
  const ladder = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLUListElement>(null);
  const rtl = readsRtl(locale);
  const known = useMySize(tenantId);
  const before = by === "size" ? shirts.findIndex((s) => s.label === known) : -1;
  const [worn, setWorn] = useState<number | null>(null);
  const on = worn ?? (before < 0 ? first : before);
  const shirt = shirts[on];

  const wear = (at: number) => {
    setWorn(at);
    row.current?.scrollTo({ left: 0 });
    if (by === "size") rememberSize(tenantId, shirts[at].label);
  };
  useTurn(back, { at: on, of: shirts.length, rtl }, wear);

  // His number keeps to the middle of the ladder.
  useEffect(() => {
    const box = ladder.current;
    const rung = box?.children[on];
    if (!box || !(rung instanceof HTMLElement)) return;
    box.scrollTo({ left: rung.offsetLeft - (box.clientWidth - rung.offsetWidth) / 2, behavior: motionSpeed() > 0 ? "smooth" : "auto" });
  }, [on]);

  const seeNext = () => {
    const box = row.current;
    if (!box) return;
    const left = box.scrollWidth - box.clientWidth - Math.abs(box.scrollLeft);
    const by = left < 8 ? -box.scrollWidth : box.clientWidth;
    box.scrollBy({ left: rtl ? -by : by, behavior: motionSpeed() > 0 ? "smooth" : "auto" });
  };

  const beside = besideHead(title);
  const tall = posterLines(title, TALL_LINE);
  const wide = posterLines(title, WIDE_LINE, 2);
  const name = posterLines(by === "size" ? club : shirt.label, CLUB_LINE, 2);
  return (
    <section
      data-shirt-number={shirts.length}
      aria-label={title || undefined}
      className={cn("t1k-team font-bk-body", rtl ? "[direction:rtl]" : "[direction:ltr]")}
      style={{ "--side": rtl ? 1 : -1 } as CSSProperties}
    >
      {title && (
        <h2 data-beside={beside?.rows} className="t1k-ask font-bk-display" style={{ "--rows": beside?.rows ?? tall.length, "--wide": wide.length } as CSSProperties}>
          <FitLines lines={beside?.lines ?? tall} field="heading_i18n" className={beside ? undefined : "t1k-ask-tall"} />
          {!beside && <FitLines lines={wide} ghost className="t1k-ask-wide" />}
        </h2>
      )}
      <div className="t1k-scene">
        <div aria-hidden="true" className="t1k-man">
          <i className="t1k-man-shade" />
          <Image src="/looks/t1/player.webp" alt="" width={1120} height={1688} sizes="(min-width:1024px) 48vw, 130vw" draggable={false} />
          <div className="t1k-print">
            <span data-lines={name.length} className="t1k-club font-bk-display">
              <FitLines lines={name} ghost />
            </span>
            <div ref={back} className="t1k-back">
              <div data-strip className="t1k-strip" style={{ "--at": on } as CSSProperties}>
                {shirts.map((s, i) => {
                  const lines = by === "size" ? posterLines(s.label, NUMBER_LINE, 2) : [String(i + 1)];
                  return (
                    <span key={s.label} data-letters={lines.length > 1 ? undefined : lines[0].length} className={cn("t1k-num", inFigures(lines.join("")) ? "t1k-fig" : "font-bk-display")}>
                      <FitLines lines={lines} ghost />
                    </span>
                  );
                })}
              </div>
            </div>
          </div>
          <i className="t1k-man-light" />
        </div>
      </div>
      <div className="t1k-lines">
        <div ref={ladder} role="group" aria-label={pitchWord(by === "size" ? "pick_size" : "pick_department", locale)} className="t1k-ladder">
          {shirts.map((s, i) => (
            <button key={s.label} type="button" aria-pressed={i === on} onClick={() => wear(i)} className={cn("t1k-rung", inFigures(s.label) ? "t1k-fig" : "font-bk-display")}>
              <bdi>{s.label}</bdi>
            </button>
          ))}
        </div>
      </div>
      <div className="t1k-stock">
        <p role="status" className={by === "size" ? "t1k-in" : "sr-only"}>
          {by === "size" ? pitchWord("in_size", locale, shirt.label) : shirt.label}
        </p>
        <ul ref={row} data-few={shirt.kits.length < 3 ? shirt.kits.length : undefined}>
          {shirt.kits.map((kit) => (
            <Mine key={pieces[kit.at].id} piece={pieces[kit.at]} kit={kit} fresh={worn !== null} locale={locale} />
          ))}
          {shirt.more && (
            <li className="t1k-rest">
              <StoreLink href="/products">{pitchWord("all", locale)}</StoreLink>
            </li>
          )}
        </ul>
        <button type="button" onClick={seeNext} aria-label={pitchWord("next", locale)} className="t1k-next">
          <MaterialIcon name={rtl ? "arrow_back" : "arrow_forward"} className="text-3xl" />
        </button>
      </div>
    </section>
  );
}
