"use client";

import { useEffect, useRef, type PointerEvent, type ReactNode } from "react";
import { cn } from "../../../helpers/utils";
import { wayOf } from "../hero";
import { buzz, clamp, useFrames, useStill } from "../press";

export interface PetProps {
  /** Starts the purr, such as «خر». Its last letter grows with the stroking. */
  purr: string;
  label: string;
  rtl: boolean;
  /** The pet cut out of its photo, and the patch with its eyes shut. */
  children: ReactNode;
}

const LONGEST = 7;

/**
 * Stroke the pet from side to side: its eyes shut, it leans into the hand and
 * the purr grows behind it. Scrolling up and down still scrolls the page.
 */
export function Pet({ purr, label, rtl, children }: PetProps) {
  const root = useRef<HTMLDivElement>(null);
  const word = useRef<HTMLSpanElement>(null);
  const mood = useRef({ joy: 0, target: 0, lean: 0, side: 0, x: 0, y: 0, touched: 0, buzzed: 0, letters: 0, inside: false });
  const still = useStill();
  const last = purr.slice(-1);

  const wake = useFrames(root, (elapsed, now) => {
    const m = mood.current;
    const scene = root.current;
    if (!scene) return false;
    if (now - m.touched > 450) m.target = Math.max(0, m.target - elapsed / 1500);
    m.joy += (m.target - m.joy) * (1 - Math.pow(0.86, elapsed / 16));
    m.lean += ((now - m.touched > 260 ? 0 : m.side) - m.lean) * (1 - Math.pow(0.92, elapsed / 16));
    scene.style.setProperty("--joy", m.joy.toFixed(3));
    scene.style.setProperty("--lean", still ? "0" : m.lean.toFixed(3));
    scene.toggleAttribute("data-happy", m.joy > 0.16);
    const letters = Math.round(clamp(m.joy * 1.15, 0, 1) * LONGEST);
    if (letters !== m.letters && word.current) {
      m.letters = letters;
      word.current.textContent = purr + last.repeat(letters);
    }
    return m.joy > 0.004 || m.target > 0;
  });

  const please = (amount: number) => {
    const m = mood.current;
    m.target = clamp(m.target + amount, 0, 1);
    m.touched = performance.now();
    wake.current();
  };

  useEffect(() => {
    if (still) return;
    // Now and then the pet blinks slowly, which is how a cat says it trusts you.
    const shut = () => {
      const scene = root.current;
      if (!scene) return;
      scene.setAttribute("data-blink", "");
      setTimeout(() => scene.removeAttribute("data-blink"), 420);
    };
    const first = setTimeout(shut, 1300);
    const again = setInterval(shut, 5200);
    return () => {
      clearTimeout(first);
      clearInterval(again);
    };
  }, [still]);

  const enter = (event: PointerEvent<HTMLButtonElement>) => {
    const m = mood.current;
    m.x = event.clientX;
    m.y = event.clientY;
    m.inside = true;
  };
  const stroke = (event: PointerEvent<HTMLButtonElement>) => {
    const m = mood.current;
    if (!m.inside) return enter(event);
    const across = event.clientX - m.x;
    const way = Math.hypot(across, event.clientY - m.y);
    m.x = event.clientX;
    m.y = event.clientY;
    if (way < 1) return;
    m.side = clamp(m.side * 0.7 + Math.sign(across) * Math.min(1, Math.abs(across) / 9) * 0.3, -1, 1);
    please(way / 620);
    root.current?.closest("section")?.setAttribute("data-played", "");
    const now = performance.now();
    if (event.pointerType === "touch" && now - m.buzzed > 110) {
      m.buzzed = now;
      buzz(9);
    }
  };
  const leave = () => {
    mood.current.inside = false;
  };

  return (
    <div className="bk-sp-pet" ref={root}>
      <span className={cn("bk-sp-purr", wayOf(rtl))} aria-hidden="true">
        <span ref={word}>{purr}</span>
      </span>
      {children}
      <button
        type="button"
        className="bk-sp-hand"
        aria-label={label}
        onPointerDown={(event) => {
          enter(event);
          please(0.12);
        }}
        onPointerMove={stroke}
        onPointerLeave={leave}
        onPointerCancel={leave}
        onClick={() => please(0.45)}
      />
    </div>
  );
}
