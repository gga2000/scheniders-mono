"use client";

// The car in the opening. Its lights blink like a car that has just been
// unlocked: once when the page has opened, and each time the shopper has said
// which car is theirs, and then they stay on. A tap on the car does it too.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "../../../helpers/utils";
import { buzz, useStill } from "../../t5/press";
import { onCarSaid, savedCar } from "./use-car";

/** Two blinks, and then as they were: on or off. */
const BLINK: Keyframe[] = [
  { opacity: 0, offset: 0 },
  { opacity: 1, offset: 0.08 },
  { opacity: 1, offset: 0.24 },
  { opacity: 0, offset: 0.34 },
  { opacity: 0, offset: 0.46 },
  { opacity: 1, offset: 0.54 },
  { opacity: 1, offset: 0.78 },
];
const BLINK_MS = 1100;
/** The photo of the lights waits for the first screen to be there. */
const LIGHTS_AFTER = 400;

export function Road({
  photo,
  lamps,
  words,
}: {
  photo: ReactNode;
  /** The same road, only what the lights add to it. */
  lamps: ReactNode;
  words: { on: string; off: string };
}) {
  const still = useStill();
  const layer = useRef<HTMLSpanElement | null>(null);
  const [fetched, setFetched] = useState(false);
  const [lit, setLit] = useState(false);

  useEffect(() => {
    const wait = window.setTimeout(() => setFetched(true), LIGHTS_AFTER);
    return () => window.clearTimeout(wait);
  }, []);

  useEffect(() => {
    if (!fetched) return;
    let gone = false;
    const blink = () => {
      if (!still) layer.current?.animate(BLINK, BLINK_MS);
    };
    const image = layer.current?.querySelector("img");
    // The greeting: only once the lights can really be drawn.
    image?.decode().then(
      () => {
        if (gone) return;
        blink();
        setLit(savedCar().name.trim() !== "");
      },
      () => {},
    );
    const stop = onCarSaid((name) => {
      if (name) blink();
      setLit(name !== "");
    });
    return () => {
      gone = true;
      stop();
    };
  }, [fetched, still]);

  return (
    <>
      <div className="lv-shot">
        {photo}
        <span ref={layer} className={cn("lv-lamps", lit && "is-lit")}>
          {fetched && lamps}
        </span>
      </div>
      <button
        type="button"
        aria-label={lit ? words.off : words.on}
        onClick={() => {
          buzz(12);
          setFetched(true);
          setLit(!lit);
        }}
        className="lv-car"
      />
    </>
  );
}
