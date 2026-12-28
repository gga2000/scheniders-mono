"use client";

// The desk of Night desk's opening and the strip of light under it. The photos
// are drawn on the server: the desk in the dark, the same desk lit in white, and
// only its lamps. The colour of the light lies between the last two, so one flat
// layer is all that changes while a finger moves along the strip. A tap on the
// desk itself takes the light one colour on, like the button of a real one. The
// colour the shopper leaves it on lights the rest of the shop too (room.ts).
// A tap on a thing the shop sells takes the light to that one alone, and the
// button under the desk says its name and price; a second tap opens it, one
// beside it turns the room on again.

import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { formatPriceParts } from "../../../helpers/format";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { buzz, ease, useFrames, useStill } from "../../t5/press";
import { T2Icon } from "../icons";
import { isCutOut, Pic } from "../pic";
import { isNight, lightAt, lightOf, placeOf, roundFrom, wayBetween, wordsAt } from "./light";
import { isShopLit, lightTheShop } from "./room";
import type { Thing, ThingKey } from "./things";

/** The light on its way round: how far, and how long that takes, in milliseconds. */
interface Way {
  from: number;
  by: number;
  time: number;
  passed: number;
  /** Ends on the shop's own colour. */
  home: boolean;
  /** Nobody asked for it: the strip shows by itself what it does. */
  byItself: boolean;
}
/** Once the desk is lit the colours go round and come back. */
const SHOW = { by: 1, time: 3200, passed: -2400, home: true, byItself: true };
const TAP = { by: 1 / 6, time: 420, passed: 0, home: false, byItself: false };
/** How far down the page the next part of the shop, in the shop's own light,
 *  stands beside the desk, in pixels. */
const SCROLLED = 40;
/** Places on the strip between two small knocks under the finger. */
const KNOCK = 0.06;
/** How long the finger rests before the rest of the shop takes the light, in milliseconds. */
const REST = 200;

interface DeskLightProps {
  /** The desk in the dark, the same desk lit, its lamps alone, and what stands on its screen. */
  dark: ReactNode;
  lit: ReactNode;
  lamps: ReactNode;
  sign: ReactNode;
  label: string;
  strip: boolean;
  /** The light goes on through the whole shop. */
  carries: boolean;
  /** What the shop sells of the things on the desk. */
  things: readonly Thing[];
  locale: LocaleCode;
  /** The ways in: the opening's own button and link. */
  ways: ReactNode;
  children: ReactNode;
}

/** The thing the light stands on, in the place of the ways in. */
function Held({ thing, locale }: { thing: Thing; locale: LocaleCode }) {
  const { amount, currency } = formatPriceParts(thing.price, locale);
  return (
    <StoreLink href={thing.href} className="nd-cta nd-held flex min-h-14 items-center gap-3 pe-4 transition-transform duration-bk-fast active:scale-[0.98] motion-reduce:transition-none">
      <span className={cn("relative block size-14 shrink-0 overflow-hidden", isCutOut(thing.src) && "nd-hue")}>
        <Pic src={thing.src} alt="" mode="fill" sizes="72px" className={cn(isCutOut(thing.src) && "scale-125")} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-bk-body text-[14px] font-medium leading-[1.5]">{thing.name}</span>
        <span className="block whitespace-nowrap font-bk-display text-[20px] font-bold leading-none">
          <bdi>{amount}</bdi> <span className="font-bk-body text-[12px] font-medium">{currency}</span>
        </span>
      </span>
      <T2Icon name={locale === "en" ? "forward" : "back"} className="h-5 w-5 shrink-0" />
    </StoreLink>
  );
}

export function DeskLight({ dark, lit, lamps, sign, label, strip, carries, things, locale, ways, children }: DeskLightProps) {
  const box = useRef<HTMLDivElement>(null);
  const lamp = useRef<HTMLDivElement>(null);
  const slider = useRef<HTMLInputElement>(null);
  /** The shop's own colour: its place on the strip, the light it gives, and
   *  whether a button in it shows in the dark room. */
  const own = useRef({ at: 0, light: "", shows: true });
  const place = useRef(0);
  const knocked = useRef(0);
  const way = useRef<Way | null>(null);
  const rest = useRef<number | undefined>(undefined);
  const still = useStill();
  /** The thing the light stands on, or stood on last, so it goes out where it was. */
  const [touched, setTouched] = useState<ThingKey>();
  const [holds, setHolds] = useState(false);
  const held = holds ? things.find((thing) => thing.key === touched) : undefined;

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

  /** The shopper chose this light: the rest of the shop takes it. */
  const carry = () => {
    if (!carries) return;
    window.clearTimeout(rest.current);
    rest.current = window.setTimeout(() => lamp.current && lightTheShop(getComputedStyle(lamp.current).color, wordsAt(place.current)), REST);
  };
  useEffect(() => () => window.clearTimeout(rest.current), []);

  const wake = useFrames(box, (elapsed) => {
    // Whoever scrolls on sees one light in the whole shop: the show goes home, or never begins.
    if (way.current?.byItself && window.scrollY > SCROLLED) {
      const from = place.current;
      way.current = way.current.passed > 0 ? { from, by: wayBetween(from, own.current.at), time: TAP.time, passed: 0, home: true, byItself: false } : null;
    }
    const on = way.current;
    if (!on) return false;
    on.passed += elapsed;
    if (on.passed <= 0) return true;
    const at = roundFrom(on.from, on.by * ease(on.passed / on.time));
    const there = on.passed >= on.time;
    if (there) way.current = null;
    if (there && on.home) paint(own.current.at, own.current.light, own.current.shows);
    else paint(at, lightAt(at));
    if (there && !on.home) carry();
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
      if (!strip || still || isShopLit()) return;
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
    carry();
    if (Math.abs(at - knocked.current) < KNOCK) return;
    knocked.current = at;
    buzz(5);
  };

  const touch = (e: MouseEvent, key: ThingKey) => {
    // Enter on the link, and a second tap, open the product.
    if (e.detail === 0 || e.metaKey || e.ctrlKey || held?.key === key) return;
    e.preventDefault();
    buzz(12);
    setTouched(key);
    setHolds(true);
  };

  const next = () => {
    if (held) {
      buzz(5);
      return setHolds(false);
    }
    if (!strip) return;
    buzz(12);
    const from = place.current;
    way.current = still ? null : { from, ...TAP };
    if (!still) return wake.current();
    paint(roundFrom(from, TAP.by), lightAt(roundFrom(from, TAP.by)));
    carry();
  };

  return (
    <div ref={box} data-touched={touched} data-held={held && ""} className="contents">
      <div aria-hidden="true" className="nd-room" onClick={next}>
        {dark}
        <div ref={lamp} className="nd-lamp">
          {lit}
          <span className="nd-colour" />
          {lamps}
          {sign}
        </div>
      </div>
      {things.length > 0 && (
        <div className="nd-spots">
          {things.map((thing) => {
            const { amount, currency } = formatPriceParts(thing.price, locale);
            return (
              <StoreLink
                key={thing.key}
                href={thing.href}
                data-thing={thing.key}
                aria-label={`${thing.name}${locale === "en" ? ", " : "، "}${amount} ${currency}`}
                aria-current={held === thing || undefined}
                draggable={false}
                onPointerDown={() => !held && setTouched(thing.key)}
                onClick={(e) => touch(e, thing.key)}
                className="nd-spot"
              />
            );
          })}
        </div>
      )}
      {children}
      <div className="nd-ways flex min-h-14 flex-wrap items-center gap-x-[min(28px,6vw)] gap-y-2">
        {ways}
        {held && <Held key={held.key} thing={held} locale={locale} />}
      </div>
      {strip && (
        <label className="nd-strip">
          <span className="shrink-0">{label}</span>
          <span className="nd-track">
            <input ref={slider} type="range" min={0} max={1} step={0.002} defaultValue={0} onChange={(e) => pick(e.target.value)} />
          </span>
        </label>
      )}
    </div>
  );
}
