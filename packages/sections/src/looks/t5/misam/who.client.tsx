"use client";

import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { cn } from "../../../helpers/utils";
import type { Choice } from "../facts";
import { wayOf } from "../hero";
import { buzz } from "../press";
import { Art } from "../scene";
import { Picks, SeeAll } from "../stage";

export interface Person {
  name: string;
  photo: string;
  items: Choice[];
}

export interface WhoProps {
  people: Person[];
  seeAll: string;
  rtl: boolean;
  children: ReactNode;
}

/** How long a strip stays open before a finger sliding past opens the next. */
const REST = 260;

/** Four hands go up. The one that is touched gets the room, its name and two
 *  watches; a finger can slide over all four. */
export function Who({ people, seeAll, rtl, children }: WhoProps) {
  const box = useRef<HTMLDivElement>(null);
  const changed = useRef(0);
  const [open, setOpen] = useState<number | null>(null);

  // All four stand side by side at first. Then the first one is answered.
  useEffect(() => {
    if (!box.current) return;
    let id = 0;
    const watcher = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        watcher.disconnect();
        id = window.setTimeout(() => setOpen((now) => now ?? 0), 900);
      },
      { threshold: 0.5 },
    );
    watcher.observe(box.current);
    return () => {
      watcher.disconnect();
      window.clearTimeout(id);
    };
  }, []);

  const choose = (i: number, at: number) => {
    if (i === open) return;
    changed.current = at;
    buzz(6);
    setOpen(i);
  };

  const slide = (event: PointerEvent) => {
    if (event.buttons === 0 || event.timeStamp - changed.current < REST) return;
    const under = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-strip]");
    if (under && box.current?.contains(under)) choose(Number(under.dataset.strip), event.timeStamp);
  };

  const person = people[open ?? 0];
  if (!person) return null;
  return (
    <div ref={box} className="bk-ww-room" data-open={open ?? undefined}>
      <div className={cn("bk-ww-row", wayOf(rtl))} onPointerMove={slide}>
        {people.map(({ name, photo }, i) => (
          <button
            key={photo}
            type="button"
            className="bk-ww-strip"
            data-strip={i}
            aria-pressed={i === open}
            onPointerDown={(event) => event.currentTarget.releasePointerCapture(event.pointerId)}
            onClick={(event) => choose(i, event.timeStamp)}
          >
            <Art tall={photo} vw={[115, 48]} />
            <span>{name}</span>
          </button>
        ))}
      </div>
      <div className={cn("bk-s5-ui", wayOf(rtl))}>
        {children}
        <div key={open} className="bk-ww-picks" data-off={open === null || undefined} aria-live="polite">
          {person.items.length > 0 ? <Picks items={person.items} /> : <SeeAll>{seeAll}</SeeAll>}
        </div>
      </div>
    </div>
  );
}
