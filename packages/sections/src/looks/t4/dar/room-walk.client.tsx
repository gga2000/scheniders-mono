"use client";

import { useEffect, useRef, useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { LookStyle } from "../shell/look-style";
import { Price } from "../shell/price";
import type { ProductTile } from "../shell/product-tile";
import { t4String } from "../shell/strings";
import { Title } from "../shell/title";
import { ROOM_WALK_CSS } from "./room-walk.styles";
import { RoomPhoto } from "./room-photo";
import { useWall, type Wall } from "./wall-store";

export interface WalkRoom {
  title: string;
  name: string;
  tall: string;
  wide: string;
  wall: Wall;
  /** The empty side of the wide photo. */
  side: "left" | "right";
  href: string;
  linkLabel: string;
  pieces: ProductTile[];
}

/** The part of each screen of scrolling spent standing still in a room. */
const STAY = 0.3;

/** How open the door to the next room is: it opens as a narrow door on the
 *  back wall first (width), then the shopper walks through (both). */
function door(progress: number): { w: number; h: number } {
  const t = Math.min(1, Math.max(0, (progress - STAY) / (1 - STAY)));
  const opening = Math.min(1, t / 0.25);
  const walking = Math.max(0, (t - 0.25) / 0.75);
  const ease = walking * walking * (3 - 2 * walking);
  return { w: opening * 0.24 + ease * 0.76, h: t === 0 ? 0 : 0.42 + ease * 0.58 };
}

/** A house in one screen: scrolling opens a door in the wall and the next
 *  room comes through it, while the plan in the corner says where you are. */
export function RoomWalkClient({ rooms, locale }: { rooms: WalkRoom[]; locale: LocaleCode }) {
  const root = useRef<HTMLElement | null>(null);
  const [current, setCurrent] = useState(0);
  const [ahead, setAhead] = useState(0);
  const setWall = useWall((s) => s.set);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const calm =
      window.matchMedia("(prefers-reduced-motion: reduce)").matches || el.closest('[data-bk-motion="reduce"]') !== null;
    const panels = [...el.querySelectorAll<HTMLElement>("[data-room]")];
    let frame = 0;
    const draw = () => {
      frame = 0;
      const box = el.getBoundingClientRect();
      const screen = window.innerHeight;
      const walked = Math.max(0, -box.top / screen);
      let facing = 0;
      panels.forEach((panel, i) => {
        const raw = door(walked - (i - 1));
        // Without motion the door is either shut or open.
        const { w, h } = calm ? (raw.w > 0.5 ? { w: 1, h: 1 } : { w: 0, h: 0 }) : raw;
        panel.style.setProperty("--w", w.toFixed(4));
        panel.style.setProperty("--h", h.toFixed(4));
        panel.style.setProperty("--z", door(walked - i).w.toFixed(4));
        // A door that has risen past the header puts its own wall behind it.
        if (h > 0.975) facing = i;
      });
      const at = Math.min(rooms.length - 1, Math.max(0, Math.floor(walked + 0.32)));
      setCurrent(at);
      setWall(box.bottom > 80 && box.top < screen ? (rooms[facing]?.wall ?? null) : null);
    };
    const onScroll = () => {
      frame ||= requestAnimationFrame(draw);
    };
    draw();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [rooms, setWall]);

  // To the browser a room behind a shut door is out of sight, so its photo
  // would only be asked for once the door is open. Once the page is there,
  // the next room's comes while the shopper is still in this one.
  useEffect(() => {
    const ask = () => setAhead((had) => Math.max(had, current + 1));
    if (document.readyState === "complete") {
      const soon = requestAnimationFrame(ask);
      return () => cancelAnimationFrame(soon);
    }
    window.addEventListener("load", ask, { once: true });
    return () => window.removeEventListener("load", ask);
  }, [current]);

  const goTo = (i: number) => {
    const el = root.current;
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY + i * window.innerHeight, behavior: "smooth" });
  };

  return (
    <section
      ref={root}
      data-t4-rooms
      data-side={rooms[current]?.side}
      className={cn("t4rw", readsRtl(locale) && "[direction:rtl]")}
      style={{ height: `${rooms.length * 100}svh` }}
    >
      <LookStyle id="room-walk" css={ROOM_WALK_CSS} />
      <div className="t4rw-stage">
        {rooms.map((room, i) => {
          return (
            <div
              key={`${room.name}-${i}`}
              data-room
              data-wall={room.wall}
              data-side={room.side}
              className="t4rw-room"
              // A room behind a shut door cannot be tabbed into.
              inert={i !== current}
              style={{ "--w": i === 0 ? 1 : 0, "--h": i === 0 ? 1 : 0 } as React.CSSProperties}
            >
              <RoomPhoto tall={room.tall} wide={room.wide} alt={room.name} turn={i === 0 ? "first" : i <= ahead ? "next" : "later"} />
              <div className="t4rw-words">
                <Title as={i === 0 ? "h1" : "h2"} text={room.title} />
                {room.linkLabel && <StoreLink href={room.href}>{room.linkLabel}</StoreLink>}
              </div>
              {room.pieces.length > 0 && (
                <div className="t4rw-foot">
                  <ul>
                    {room.pieces.map((p) => (
                      <li key={p.id}>
                        <StoreLink href={p.href}>
                          <span>{p.name}</span>
                          <Price price={p.price} compareAt={p.compareAt} locale={locale} />
                        </StoreLink>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          );
        })}
        {rooms.length > 1 && (
          <div className="t4rw-plan" data-n={rooms.length} role="group" aria-label={t4String("room_plan", locale)}>
            {rooms.map((room, i) => (
              <button
                key={`${room.name}-${i}`}
                type="button"
                onClick={() => goTo(i)}
                aria-label={room.name}
                aria-current={i === current || undefined}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
