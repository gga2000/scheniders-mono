"use client";

import type { CSSProperties, ReactNode } from "react";
import { cn } from "../../../helpers/utils";
import type { Choice } from "../facts";
import { wayOf } from "../hero";
import { clamp } from "../press";
import { Scene } from "../scene";
import { BigWord, Picks } from "../stage";
import { useStops } from "../stops";

export interface HourStop {
  /** The hour itself, 5 for five in the morning. */
  hour: number;
  name: string;
  items: Choice[];
  photo: { tall: string; wide: string };
}

export interface HourProps {
  stops: HourStop[];
  sliderLabel: string;
  rtl: boolean;
  children: ReactNode;
}

/** The time between two stops, to the nearest five minutes: 6:35. */
function timeAt(stops: HourStop[], at: number): string {
  const from = stops[Math.floor(at)]?.hour ?? 0;
  const to = stops[Math.ceil(at)]?.hour ?? from;
  const minutes = Math.round((from + (to - from) * (at % 1)) * 12) * 5;
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}

/** An egg yolk is the morning's sun: slide it, and the wall behind the rooster
 *  goes from night to noon. */
export function Hour({ stops, sliderLabel, rtl, children }: HourProps) {
  const { at, stop: chosen, input } = useStops(stops.length, 0);
  const stop = stops[chosen];
  if (!stop) return null;
  const time = timeAt(stops, at);

  return (
    <div className="bk-wh-day" data-noon={at > stops.length - 1.5 || undefined}>
      {stops.map(({ hour, photo }, i) => (
        <div key={hour} className="bk-wh-photo" style={{ opacity: i === 0 ? 1 : clamp(at - i + 1, 0, 1) }}>
          <Scene {...photo} />
        </div>
      ))}
      <div className={cn("bk-s5-ui", wayOf(rtl))}>
        <div>
          {children}
          <BigWord>{stop.name}</BigWord>
        </div>
        <div className="bk-s5-foot">
          <Picks key={stop.hour} items={stop.items} />
          <div className="bk-wh-sky" style={{ "--at": at / (stops.length - 1) } as CSSProperties}>
            <span className="bk-wh-hours" aria-hidden="true">
              {stops.map(({ hour }) => (
                <span key={hour}>{hour}</span>
              ))}
            </span>
            <input {...input} className="bk-s5-range" aria-label={sliderLabel} aria-valuetext={`${time}, ${stop.name}`} />
            <span className="bk-wh-egg" aria-hidden="true">
              <b>{time}</b>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
