"use client";

import { useState, type ReactNode } from "react";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import type { Choice } from "../facts";
import { wayOf } from "../hero";
import { buzz, clamp } from "../press";
import { Art } from "../scene";
import { Picks } from "../stage";

export interface BeardStop {
  id: string;
  name: string;
  items: Choice[];
}

export interface BeardProps {
  stops: BeardStop[];
  beards: { tall: string; wide: string }[];
  king: string;
  kingWide: string;
  sliderLabel: string;
  /** Leads to the whole shelf from a length with no product of its own. */
  seeAll: string;
  rtl: boolean;
  photo: ReactNode;
  children: ReactNode;
}

/** Slide, and his beard grows from a clean chin to the curls of an Assyrian king. */
export function Beard({ stops, beards, king, kingWide, sliderLabel, seeAll, rtl, photo, children }: BeardProps) {
  const last = stops.length - 1;
  const [length, setLength] = useState(2);
  const [held, setHeld] = useState(false);
  const stop = stops[Math.round(length)];
  if (!stop) return null;

  const settle = () => {
    setHeld(false);
    setLength((now) => Math.round(now));
  };

  return (
    <>
      <div className="bk-bl-scene" data-held={held || undefined}>
        {photo}
        <div className="bk-bl-chin">
          {beards.map((beard, i) => (
            <div key={beard.tall} style={{ opacity: clamp(length - i, 0, 1) }}>
              <Art tall={beard.tall} wide={beard.wide} vw={[60, 25]} />
            </div>
          ))}
        </div>
        <div className="bk-bl-king" style={{ opacity: clamp(length - beards.length, 0, 1) }}>
          <Art tall={king} wide={kingWide} vw={[125, 134]} />
        </div>
      </div>
      <div className={cn("bk-s5-ui", wayOf(rtl))}>
        <div>
          {children}
          <p className="bk-bl-name" key={stop.id} aria-live="polite">
            {stop.name}
          </p>
        </div>
        <div className="bk-s5-foot">
          <div key={stop.id}>
            {stop.items.length > 0 ? (
              <Picks items={stop.items} />
            ) : (
              <StoreLink className="bk-bl-all" href="/products">
                {seeAll}
              </StoreLink>
            )}
          </div>
          <input
            className="bk-s5-range"
            type="range"
            dir="ltr"
            aria-label={sliderLabel}
            aria-valuetext={stop.name}
            min={0}
            max={last}
            step={0.01}
            value={length}
            onPointerDown={() => setHeld(true)}
            onPointerUp={settle}
            onPointerCancel={settle}
            onBlur={settle}
            onKeyDown={(event) => {
              const way = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key];
              if (!way) return;
              event.preventDefault();
              setLength((now) => clamp(Math.round(now) + way, 0, last));
            }}
            onChange={(event) => {
              const next = Number(event.target.value);
              if (Math.round(next) !== Math.round(length)) buzz(8);
              setLength(next);
            }}
          />
        </div>
      </div>
    </>
  );
}
