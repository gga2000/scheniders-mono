"use client";

// The goal on the thank-you page. The ball that ran along the order button
// rolls in from where reading begins and goes into the net by itself: the
// page's own title is the shout, and what was ordered hangs there. After that
// the ball is the shopper's. An order that still has to be confirmed on the
// phone is not in yet: there the ball waits on its spot for them.

import { useEffect, useRef } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { motionSpeed } from "../../../helpers/motion-speed";
import { goalIn } from "./goal";
import { holdOf } from "./spots";
import { pitchWord } from "./words";

/** The longest the ball waits for the photos once it has rolled in (ms). */
const WAITS = 1200;

/** Where a photo is kept, also when the store sends a smaller copy of it. */
const keptAt = ({ src }: HTMLImageElement) => new URL(src, location.href).searchParams.get("url") ?? src;

export function ThanksGoal({ locale }: { locale: LocaleCode }) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const room = box.current?.closest<HTMLElement>("[data-order-stage]");
    const title = room?.querySelector("h1");
    const ball = room?.querySelector("[data-goal=ball]");
    if (!room || !title || !ball) return;

    const play = goalIn(room, {
      places: () => [...room.querySelectorAll<HTMLElement>("[data-thanks-pieces]>span")],
      hold: (place) => {
        const photo = place.querySelector("img");
        return photo ? holdOf(keptAt(photo)) : undefined;
      },
      large: 1,
      next: (chosen, of) => (chosen + 1) % of,
      chose: () => {},
      shouts: () => {
        room.dataset.in = "";
        return true;
      },
      shout: title,
    });
    if (!play) return;

    let gone = false;
    let opened = false;
    const opens = async () => {
      // The page knows what was ordered only once it runs in the browser.
      if (opened || !room.querySelector("[data-thanks-pieces],[data-order-parcel]>*")) return;
      opened = true;
      if (!motionSpeed() || title.dataset.i18nField !== "heading_i18n") return;
      await Promise.allSettled(ball.getAnimations().map((a) => a.finished));
      const photos = Promise.allSettled([...room.querySelectorAll("img")].map((photo) => photo.decode()));
      await Promise.race([photos, new Promise((done) => window.setTimeout(done, WAITS))]);
      if (!gone && room.dataset.in === undefined) play.kickAt(0);
    };
    const comes = new MutationObserver(() => {
      play.tie();
      void opens();
    });
    comes.observe(room, { childList: true, subtree: true });
    void opens();

    const stop = new AbortController();
    const tap = (e: MouseEvent) => {
      const piece = play.pieceOf(e.target);
      if (piece >= 0) play.kickAt(piece);
    };
    room.addEventListener("click", tap, { signal: stop.signal });

    return () => {
      gone = true;
      comes.disconnect();
      stop.abort();
      play.stop();
    };
  }, []);

  return (
    <>
      <div ref={box} data-goal="box" className="t1k-goal">
        <i aria-hidden="true" className="t1k-net" />
        <canvas aria-hidden="true" data-goal="net" className="t1k-cords" />
        <i aria-hidden="true" data-goal="frame" className="t1k-frame" />
        <canvas aria-hidden="true" data-goal="ties" className="t1k-cords" />
      </div>
      <i aria-hidden="true" data-goal="shadow" className="t1k-ball-shadow" />
      <button type="button" data-goal="ball" aria-label={pitchWord("shoot", locale)} className="t1k-ball">
        <i aria-hidden="true" />
      </button>
    </>
  );
}
