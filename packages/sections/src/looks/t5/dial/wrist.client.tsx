"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import type { Choice } from "../facts";
import { wayOf } from "../hero";
import { buzz } from "../press";
import { Art } from "../scene";
import { StillHands } from "./hands";

/** A size to try on, and the product behind it when it leads somewhere. */
export interface WristWatch extends Partial<Choice> {
  id: string;
  /** Width of the case in millimetres. */
  mm: number;
}

/** The wrist in the photo is drawn as one of 17 cm, with a watch of 40 mm at its natural size. */
const WRIST = 17;
const CASE = 40;
/** A wrist is oval: its flat top is about a third of the way round. */
const TOP_SHARE = 0.345;

export interface WristProps {
  watches: WristWatch[];
  small: string;
  right: string;
  big: string;
  sizesLabel: string;
  wristLabel: string;
  cm: string;
  mm: string;
  note: string;
  art: { head: string; strap: string };
  rtl: boolean;
  /** The arm, then the title. */
  arm: ReactNode;
  children: ReactNode;
}

/** Shows each watch of the shop at its real size on a wrist as thick as yours. */
export function Wrist({ watches, small, right, big, sizesLabel, wristLabel, cm, mm, note, art, rtl, arm, children }: WristProps) {
  const [chosen, setChosen] = useState(() => Math.floor((watches.length - 1) / 2));
  const [wrist, setWrist] = useState(WRIST);
  const watch = watches[chosen];
  if (!watch) return null;
  const share = watch.mm / (wrist * 10 * TOP_SHARE);
  const word = share < 0.58 ? small : share > 0.725 ? big : right;
  const scale = (watch.mm / CASE) * (WRIST / wrist);

  return (
    <>
      {arm}
      <div className="bk-wr-on" style={{ "--k": scale.toFixed(3) } as CSSProperties} aria-hidden="true">
        <div className="bk-wr-strap" style={{ backgroundImage: `url(${art.strap})` }} />
        <div className="bk-wr-head">
          <Art tall={art.head} vw={[40, 16]} />
          <StillHands minutes={609} />
        </div>
      </div>
      <div className={cn("bk-s5-ui", wayOf(rtl))}>
        {children}
        <div className="bk-wr-panel">
          <div className="bk-wr-line">
            <strong key={word}>{word}</strong>
            {watch.href ? (
              <StoreLink href={watch.href}>
                {watch.image && <Art tall={watch.image} vw={[12, 4]} />}
                <span>
                  {watch.title}
                  {watch.price && (
                    <b>
                      <bdi>{watch.price}</bdi>
                    </b>
                  )}
                </span>
              </StoreLink>
            ) : (
              <small>
                {watch.mm} {mm}
              </small>
            )}
          </div>
          {watches.length > 1 && (
            <div className="bk-wr-sizes" role="group" aria-label={sizesLabel}>
              {watches.map((item, i) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={i === chosen}
                  aria-label={`${item.mm} ${mm}`}
                  onClick={() => {
                    setChosen(i);
                    buzz(8);
                  }}
                >
                  {item.mm}
                </button>
              ))}
            </div>
          )}
          <label className="bk-wr-tape">
            <span>
              {wristLabel} <b>{wrist}</b> {cm}
            </span>
            <input
              className="bk-s5-range"
              type="range"
              dir="ltr"
              min={13}
              max={21}
              step={0.5}
              value={wrist}
              onChange={(event) => setWrist(Number(event.target.value))}
            />
          </label>
          {note && <p className="bk-wr-note">{note}</p>}
        </div>
      </div>
    </>
  );
}
