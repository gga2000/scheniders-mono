"use client";

// The desk of Night desk's opening and the strip of light under it. The photos
// are drawn on the server: the desk in the dark, the same desk lit in white, and
// only its lamps. The colour of the light lies between the last two, so one flat
// layer is all that changes while a finger moves along the strip. A tap on the
// desk itself takes the light one colour on, like the button of a real one.

import { useEffect, useRef, type ReactNode } from "react";
import { buzz, ease, useFrames, useStill } from "../../t5/press";
import { isNight, lightAt, lightOf, placeOf, roundFrom, wordsAt } from "./light";

/** The light on its way round: how far, and how long that takes, in milliseconds. */
interface Way {
  from: number;
  by: number;
  time: number;
  passed: number;
  /** Ends on the shop's own colour. */
  home: boolean;
}
/** Once the desk is lit the colours go round and come back: the strip shows by
 *  itself what it does. */
const SHOW = { by: 1, time: 3200, passed: -2400, home: true };
const TAP = { by: 1 / 6, time: 420, passed: 0, home: false };
/** Places on the strip between two small knocks under the finger. */
const KNOCK = 0.06;

export function DeskLight({ dark, lit, lamps, label, strip, children }: { dark: ReactNode; lit: ReactNode; lamps: ReactNode; label: string; strip: boolean; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const lamp = useRef<HTMLDivElement>(null);
  const slider = useRef<HTMLInputElement>(null);
  /** The shop's own colour: its place on the strip, the light it gives, and
   *  whether a button in it shows in the dark room. */
  const own = useRef({ at: 0, light: "", shows: true });
  const place = useRef(0);
  const knocked = useRef(0);
  const way = useRef<Way | null>(null);
  const still = useStill();

  /** Lights the desk. The button takes the light's colour too, until the light
   *  is the shop's own again (`home`). */
  const paint = (at: number, light: string, home = false) => {
    place.current = at;
    if (slider.current) slider.current.value = String(at);
    const style = box.current?.style;
    style?.setProperty("--light", light);
    style?.setProperty("--pick", home ? "" : light);
    style?.setProperty("--on-pick", home ? "" : wordsAt(at));
  };

  const wake = useFrames(box, (elapsed) => {
    const on = way.current;
    if (!on) return false;
    on.passed += elapsed;
    if (on.passed <= 0) return true;
    const at = roundFrom(on.from, on.by * ease(on.passed / on.time));
    const there = on.passed >= on.time;
    if (there) way.current = null;
    if (there && on.home) paint(own.current.at, own.current.light, own.current.shows);
    else paint(at, lightAt(at));
    return !there;
  });

  // The lights go on once there is a lit desk to show.
  useEffect(() => {
    const photo = lamp.current?.querySelector("img");
    if (!photo || !lamp.current) return;
    if (!own.current.light) {
      const colour = getComputedStyle(lamp.current).color;
      own.current = { at: placeOf(colour), light: lightOf(colour), shows: !isNight(colour) };
      paint(own.current.at, own.current.light, own.current.shows);
    }
    const on = () => {
      if (!box.current || photo.naturalWidth === 0) return;
      box.current.dataset.on = "";
      if (!strip || still) return;
      way.current = { from: own.current.at, ...SHOW };
      wake.current();
    };
    if (photo.complete) on();
    else photo.addEventListener("load", on, { once: true });
    return () => {
      way.current = null;
      photo.removeEventListener("load", on);
    };
  }, [strip, still, wake]);

  const pick = (value: string) => {
    way.current = null;
    const at = Number(value);
    paint(at, lightAt(at));
    if (Math.abs(at - knocked.current) < KNOCK) return;
    knocked.current = at;
    buzz(5);
  };

  const next = () => {
    if (!strip) return;
    buzz(12);
    const from = place.current;
    way.current = still ? null : { from, ...TAP };
    if (still) paint(roundFrom(from, TAP.by), lightAt(roundFrom(from, TAP.by)));
    else wake.current();
  };

  return (
    <div ref={box} className="contents">
      <div aria-hidden="true" className="nd-room" onClick={next}>
        {dark}
        <div ref={lamp} className="nd-lamp">
          {lit}
          <span className="nd-colour" />
          {lamps}
        </div>
      </div>
      {children}
      {strip && (
        <label className="nd-strip">
          <span className="shrink-0">{label}</span>
          <input ref={slider} type="range" min={0} max={1} step={0.002} defaultValue={0} onChange={(e) => pick(e.target.value)} />
        </label>
      )}
    </div>
  );
}
