"use client";

import type { ReactNode } from "react";
import { cn } from "../../../helpers/utils";
import type { Choice } from "../facts";
import { wayOf } from "../hero";
import { clamp } from "../press";
import { Art } from "../scene";
import { BigWord, Picks, SeeAll } from "../stage";
import { useStops } from "../stops";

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
  const { at: length, stop: chosen, held, input } = useStops(stops.length, 2);
  const stop = stops[chosen];
  if (!stop) return null;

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
          <BigWord>{stop.name}</BigWord>
        </div>
        <div className="bk-s5-foot">
          <div key={stop.id}>
            {stop.items.length > 0 ? <Picks items={stop.items} /> : <SeeAll>{seeAll}</SeeAll>}
          </div>
          <input {...input} className="bk-s5-range" aria-label={sliderLabel} aria-valuetext={stop.name} />
        </div>
      </div>
    </>
  );
}
