"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import type { Choice } from "../facts";
import { wayOf } from "../hero";
import { buzz, useStill } from "../press";
import { Art } from "../scene";
import { Picks } from "../stage";

export interface Muscle {
  id: string;
  name: string;
  /** Red light on this muscle, laid over the statue. */
  tall: string;
  wide: string;
  /** Where its button stands, in percent of the lit area. */
  x: number;
  y: number;
  items: Choice[];
}

export interface MusclesProps {
  muscles: Muscle[];
  /** Leads to the whole shelf from a muscle with no product of its own. */
  seeAll: string;
  rtl: boolean;
  photo: ReactNode;
  children: ReactNode;
}

/** Touch a muscle on the statue: it lights up, and the iron that trains it comes forward. */
export function Muscles({ muscles, seeAll, rtl, photo, children }: MusclesProps) {
  const root = useRef<HTMLDivElement>(null);
  const [chosen, setChosen] = useState(0);
  const touched = useRef(false);
  const still = useStill();
  const muscle = muscles[chosen];

  // Until someone touches the statue it shows its muscles one after the other, once.
  useEffect(() => {
    const element = root.current;
    if (!element || still || muscles.length < 2) return;
    let id: ReturnType<typeof setInterval> | undefined;
    const watcher = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        watcher.disconnect();
        let step = 0;
        id = setInterval(() => {
          step += 1;
          if (touched.current || step > muscles.length) return clearInterval(id);
          setChosen(step % muscles.length);
        }, 1500);
      },
      { threshold: 0.6 },
    );
    watcher.observe(element);
    return () => {
      watcher.disconnect();
      clearInterval(id);
    };
  }, [muscles.length, still]);

  if (!muscle) return null;
  return (
    <div className="bk-mm-all" ref={root}>
      <div className="bk-mm-scene">
        {photo}
        <div className="bk-mm-body">
          {muscles.map((item, i) => (
            <Art key={item.id} className={cn("bk-mm-lit", i === chosen && "bk-mm-on")} tall={item.tall} wide={item.wide} vw={[75, 37]} />
          ))}
          {muscles.map((item, i) => (
            <button
              key={item.id}
              type="button"
              aria-label={item.name}
              aria-pressed={i === chosen}
              style={{ left: `${item.x}%`, top: `${item.y}%` }}
              onClick={() => {
                touched.current = true;
                setChosen(i);
                buzz(10);
              }}
            />
          ))}
        </div>
      </div>
      <div className={cn("bk-s5-ui", wayOf(rtl))}>
        <div>
          {children}
          <p className="bk-mm-name" key={muscle.id} aria-live="polite">
            {muscle.name}
          </p>
        </div>
        <div key={muscle.id}>
          {muscle.items.length > 0 ? (
            <Picks items={muscle.items} />
          ) : (
            seeAll && (
              <StoreLink className="bk-mm-all-link" href="/products">
                {seeAll}
              </StoreLink>
            )
          )}
        </div>
      </div>
    </div>
  );
}
