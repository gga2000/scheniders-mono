"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { HeroWords, TwoTitles } from "../hero";
import { buzz } from "../press";

/** Seconds into the film: he crows, and the sun comes up behind him. */
const CROWS = 1.85;

export interface RoosterProps {
  film: string;
  /** Him asleep: the first picture of the film. */
  asleep: ReactNode;
  /** Runs the wall into the bar above it. */
  melt: ReactNode;
  heading: string;
  doneHeading: string;
  /** What touching him does, for those who hear the page. */
  wakeLabel: string;
  hint: string;
  cta: string;
  href: string;
  rtl: boolean;
}

/**
 * A rooster asleep in his watch. Touch him and he wakes, looks at you and
 * crows with his own voice, and the sun comes up on the wall. Touch him again
 * and he does it again.
 */
export function Rooster({ film, asleep, melt, heading, doneHeading, wakeLabel, hint, ...words }: RoosterProps) {
  const reel = useRef<HTMLVideoElement>(null);
  /** The film stands in for the photo once it has a picture to show. */
  const [rolling, setRolling] = useState(false);
  const [awake, setAwake] = useState(false);
  const [touched, setTouched] = useState(false);

  // The film comes after the page itself, so a touch finds it ready.
  useEffect(() => {
    const load = () => {
      if (reel.current) reel.current.preload = "auto";
    };
    const id = window.setTimeout(load, 900);
    return () => window.clearTimeout(id);
  }, []);

  const wake = () => {
    const video = reel.current;
    if (!video || (!video.paused && !video.ended)) return;
    setTouched(true);
    setAwake(false);
    buzz(10);
    video.currentTime = 0;
    // A phone that saves its battery may refuse the film: he still wakes up.
    video.play().catch(() => setAwake(true));
  };

  return (
    <>
      <div className="bk-wr-sun" data-up={awake || undefined} aria-hidden="true" />
      <div className="bk-wr-scene" data-touched={touched || undefined}>
        <div className="bk-wr-bird">
          {asleep}
          <video
            ref={reel}
            src={film}
            playsInline
            preload="none"
            aria-hidden="true"
            tabIndex={-1}
            data-rolling={rolling || undefined}
            onTimeUpdate={(event) => {
              setRolling(true);
              if (event.currentTarget.currentTime > CROWS) setAwake(true);
            }}
            onError={() => setAwake(touched)}
          />
        </div>
      </div>
      {melt}
      <button type="button" className="bk-wr-touch" aria-label={wakeLabel} onClick={wake} />
      <HeroWords {...words} heading={<TwoTitles heading={heading} doneHeading={doneHeading} done={awake} />}>
        <p className="bk-h5-hint bk-wr-hint" data-off={touched || undefined}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 13V5.6a1.6 1.6 0 0 1 3.2 0V11l4.6.9a2.2 2.2 0 0 1 1.8 2.5l-.6 4a2.4 2.4 0 0 1-2.4 2h-4.1a2.4 2.4 0 0 1-1.9-.9l-3.7-4.6a1.5 1.5 0 0 1 2.2-2z" />
          </svg>
          {hint}
        </p>
      </HeroWords>
    </>
  );
}
