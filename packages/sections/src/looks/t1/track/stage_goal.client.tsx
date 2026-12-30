"use client";

// The goal on a piece's own page. Its photos slide past before the net: while
// one moves nothing holds it, and where it stops the cords are tied to it.
// The ball sends the photo that hangs there away and the next one comes; when
// the piece goes in the bag, the ball goes in the net, and that is a goal:
// here no copy of the photo flies to the bag as well.

import { useEffect, useRef, type RefObject } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { cartFlight } from "../../../helpers/cart-bump";
import { onCartAdd } from "../../../helpers/cart-store";
import { Fit } from "../../../helpers/fit";
import { motionSpeed } from "../../../helpers/motion-speed";
import { type Goal, goalIn } from "./goal";
import { pitchWord } from "./words";

/** A photo that moved less than this ago is still moving (ms). */
const RESTS = 110;
/** How long the hit is seen before the next photo comes (ms). */
const LOOKS = 520;
/** How hard a photo that has just come swings on its cords. */
const ARRIVES = 0.5;
/** How long the goal is shouted over the photo (ms). */
const SHOUTS = 1150;
/** So much of the goal must be on the screen for a ball to be worth it (px). */
const SEEN = 160;

export function StageGoal({
  productId,
  track,
  photos,
  onward,
  locale,
}: {
  productId: string;
  /** The row the photos stand in. */
  track: RefObject<HTMLElement | null>;
  /** The photos in their order now. */
  photos: string;
  /** Brings the next photo. */
  onward: () => void;
  locale: LocaleCode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const goal = useRef<Goal | null>(null);
  const next = useRef(onward);
  useEffect(() => {
    next.current = onward;
  });

  useEffect(() => {
    const row = track.current;
    const room = row?.parentElement;
    const net = box.current;
    if (!row || !room || !net) return;

    let scores = false;
    let rests = 0;
    let comes = 0;
    const play = goalIn(room, {
      // The photos whose middle is in the goal: one on a phone, two on a computer.
      places: () => {
        const { left, right, bottom } = net.getBoundingClientRect();
        return ([...row.children] as HTMLElement[]).filter((cell) => {
          const at = cell.getBoundingClientRect();
          const x = at.left + at.width / 2;
          return x > left && x < right && at.top + at.height / 2 < bottom;
        });
      },
      large: 1,
      next: (chosen, of) => (chosen + 1) % of,
      chose: () => {
        if (scores) return;
        window.clearTimeout(comes);
        comes = window.setTimeout(() => next.current(), LOOKS * motionSpeed());
      },
      shouts: () => {
        const shout = scores;
        scores = false;
        return shout;
      },
      stays: SHOUTS,
    });
    if (!play) return;
    goal.current = play;

    let was = row.scrollLeft;
    const slides = () => {
      room.dataset.loose = "";
      window.clearTimeout(rests);
      rests = window.setTimeout(() => {
        const way = Math.sign(row.scrollLeft - was);
        was = row.scrollLeft;
        play.tie(way * ARRIVES);
        delete room.dataset.loose;
      }, RESTS);
    };
    row.addEventListener("scroll", slides, { passive: true });
    // The name above them takes another height when its letters arrive.
    const size = new ResizeObserver(() => play.tie());
    size.observe(row);
    const answers = (id: string) => {
      const { top, bottom } = net.getBoundingClientRect();
      return id === productId && bottom >= SEEN && top <= window.innerHeight - SEEN;
    };
    cartFlight.answered = answers;
    const unheard = onCartAdd((item) => {
      if (!answers(item.product_id)) return;
      scores = true;
      play.kickAt(play.chosen());
    });

    return () => {
      window.clearTimeout(rests);
      window.clearTimeout(comes);
      row.removeEventListener("scroll", slides);
      size.disconnect();
      if (cartFlight.answered === answers) cartFlight.answered = null;
      unheard();
      play.stop();
      goal.current = null;
    };
  }, [track, productId]);

  // Another colour brings another photo to the front.
  useEffect(() => goal.current?.tie(), [photos]);

  return (
    <>
      <div ref={box} data-goal="box" className="t1k-goal">
        <p aria-hidden="true" data-goal="shout" className="t1k-shout font-bk-display">
          <Fit text={pitchWord("goal", locale)} ghost />
        </p>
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
