"use client";

import { useId, useState, type CSSProperties } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { LookStyle } from "../shell/look-style";
import { Price } from "../shell/price";
import { ProductPhoto } from "../shell/product-photo";
import { t4String } from "../shell/strings";
import { Title } from "../shell/title";
import { spaceLeft, standAt, startWall, wallHeight, WALL_MAX, WALL_MIN, type FitPiece } from "./fit";
import { ROOM_FIT_CSS } from "./room-fit.styles";

const PAINTS = ["accent", "dark", "light"] as const;
export type Paint = (typeof PAINTS)[number];

/** Most pieces that stand on one wall at a time. */
const MAX_PIECES = 4;

/** A wall drawn to scale: the shopper sets how wide theirs is, stands the
 *  shop's pieces against it, and reads what is left to the centimetre. */
export function RoomFitClient({
  heading,
  pieces,
  start,
  paint: firstPaint,
  currentId,
  locale,
}: {
  heading: string;
  pieces: FitPiece[];
  /** The pieces already standing there. */
  start: string[];
  paint: Paint;
  /** On a product's own page: its id, which needs no link to itself. */
  currentId: string | null;
  locale: LocaleCode;
}) {
  const [ids, setIds] = useState(start);
  const standing = ids.flatMap((id) => pieces.find((p) => p.id === id) ?? []);
  const [wall, setWall] = useState(() => startWall(standing));
  const [paint, setPaint] = useState<Paint>(firstPaint);
  const sliderId = useId();

  const left = spaceLeft(wall, standing);
  const at = standAt(wall, standing);
  const verdict =
    standing.length === 0
      ? t4String("pick_a_piece", locale)
      : left === 0
        ? t4String("fits_exactly", locale)
        : t4String(left > 0 ? "fits" : "too_wide", locale, { n: Math.abs(left) });

  const toggle = (id: string) =>
    setIds((now) => (now.includes(id) ? now.filter((x) => x !== id) : [...now, id].slice(-MAX_PIECES)));

  return (
    <section className={cn("t4rf", readsRtl(locale) && "[direction:rtl]")} data-paint={paint} style={{ "--wall": wall, "--tall": wallHeight(standing) } as CSSProperties}>
      <LookStyle id="room-fit" css={ROOM_FIT_CSS} />
      {heading && <Title text={heading} field="heading_i18n" />}
      <div className="t4rf-stage" aria-hidden="true">
        <div className="t4rf-room">
          <div className="t4rf-back">
            <i style={{ "--y": 200 } as CSSProperties}>200</i>
            <i style={{ "--y": 100 } as CSSProperties}>100</i>
          </div>
          {standing.map((p, i) => (
            <div
              key={p.id}
              className={cn("t4rf-piece", left < 0 && "t4rf-over")}
              style={{ "--x": at[i], "--w": p.w, "--h": p.h } as CSSProperties}
            >
              <div className="t4rf-photo">
                <ProductPhoto of={p} sizes="(max-width: 899px) 60vw, 30vw" />
              </div>
              <span>{p.w}</span>
            </div>
          ))}
          <div className="t4rf-tape">
            <bdi>{t4String("cm", locale, { n: wall })}</bdi>
          </div>
        </div>
      </div>
      <div className="t4rf-panel">
        <p className="t4rf-verdict" role="status" data-over={left < 0 || undefined}>
          {verdict}
        </p>
        <div className="t4rf-slide">
          <label htmlFor={sliderId}>{t4String("wall_width", locale)}</label>
          <bdi className="tabular-nums">{t4String("cm", locale, { n: wall })}</bdi>
          <input
            id={sliderId}
            type="range"
            min={WALL_MIN}
            max={WALL_MAX}
            step={5}
            value={wall}
            onChange={(e) => setWall(Number(e.target.value))}
            style={{ "--p": (wall - WALL_MIN) / (WALL_MAX - WALL_MIN) } as CSSProperties}
          />
        </div>
        <div className="t4rf-paints" role="group" aria-label={t4String("wall_colour", locale)}>
          {PAINTS.map((p, i) => (
            <button
              key={p}
              type="button"
              data-swatch={p}
              aria-pressed={p === paint}
              aria-label={`${t4String("wall_colour", locale)} ${i + 1}`}
              onClick={() => setPaint(p)}
            />
          ))}
        </div>
        <ul className="t4rf-picks">
          {pieces.map((p) => {
            const on = ids.includes(p.id);
            return (
              <li key={p.id} data-on={on || undefined}>
                <button type="button" aria-pressed={on} onClick={() => toggle(p.id)}>
                  <span className="t4rf-thumb">
                    <ProductPhoto of={p} sizes="96px" />
                    <MaterialIcon name={on ? "check" : "add"} className="text-lg" />
                  </span>
                  <span>{p.name}</span>
                </button>
                {p.id === currentId ? null : (
                  <StoreLink href={p.href}>
                    <Price price={p.price} locale={locale} />
                  </StoreLink>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
