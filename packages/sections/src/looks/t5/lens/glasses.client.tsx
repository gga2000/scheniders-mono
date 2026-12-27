"use client";

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { inEditorPreview } from "../../../helpers/editor-preview";
import { clamp, ease, useFrames, useStill } from "../press";
import { Art } from "../scene";

export interface LensTint {
  id: string;
  label: string;
  /** Top and bottom of the lens, light to lighter: the photo is multiplied by them. */
  from: string;
  to: string;
  dot: string;
}

export interface GlassesProps {
  frame: string;
  tints: readonly LensTint[];
  tintsLabel: string;
  hint: ReactNode;
  /** What the eye sees through the lenses: the clear photo and the same words. */
  children: ReactNode;
}

/**
 * A pair of sunglasses over a sun-bleached scene. Where the lenses are, the
 * scene is clear. A finger drags them; on a computer they follow the mouse.
 */
export function Glasses({ frame, tints, tintsLabel, hint, children }: GlassesProps) {
  const root = useRef<HTMLDivElement>(null);
  const [tint, setTint] = useState(0);
  const at = useRef({ x: 0, y: 0, a: 0, toX: 0, toY: 0, grabX: 0, grabY: 0, held: false, follow: false, born: 0 });
  const still = useStill();
  const chosen = tints[tint] ?? tints[0];

  const section = () => root.current?.closest<HTMLElement>("[data-sun-glasses]") ?? null;

  const wake = useFrames(root, (elapsed, now) => {
    const p = at.current;
    const pair = root.current;
    const stage = section();
    if (!pair || !stage) return false;
    if (p.born === 0) p.born = now;
    const arrived = still ? 1 : clamp((now - p.born) / 900, 0, 1);

    const pull = 1 - Math.pow(p.held ? 0.55 : p.follow ? 0.88 : 0.9, elapsed / 16);
    const lastX = p.x;
    p.x += (p.toX - p.x) * pull;
    p.y += (p.toY - p.y) * pull;
    p.a += (clamp((p.x - lastX) * 0.55, -7, 7) - p.a) * 0.18;

    // They come down from the top of the screen, as if somebody put them on.
    const drop = (1 - ease(arrived)) * -stage.clientHeight * 0.7;
    stage.style.setProperty("--x", `${p.x.toFixed(2)}px`);
    stage.style.setProperty("--y", `${(p.y + drop).toFixed(2)}px`);
    stage.style.setProperty("--a", `${(p.a + (1 - ease(arrived)) * -9).toFixed(3)}deg`);
    const resting = Math.abs(p.toX - p.x) + Math.abs(p.toY - p.y) + Math.abs(p.a) < 0.08;
    return arrived < 1 || p.held || !resting;
  });

  // Keeps the bridge of the glasses inside the picture.
  const aim = (x: number, y: number) => {
    const pair = root.current;
    const stage = section();
    if (!pair || !stage) return;
    const p = at.current;
    const left = pair.offsetLeft;
    const top = pair.offsetTop;
    p.toX = clamp(x, -left - pair.offsetWidth * 0.3, stage.clientWidth - left - pair.offsetWidth * 0.7);
    p.toY = clamp(y, -top - pair.offsetHeight * 0.1, stage.clientHeight - top - pair.offsetHeight * 0.95);
    wake.current();
  };

  useEffect(() => {
    const stage = section();
    // In the store editor the mouse is there to pick the title and type.
    if (!stage || inEditorPreview()) return;
    const follow = (event: globalThis.PointerEvent) => {
      const pair = root.current;
      if (event.pointerType !== "mouse" || at.current.held || !pair) return;
      // Stay off the buttons, so a click lands on what it was aimed at.
      if (event.target instanceof Element && event.target.closest("a,button")) return;
      const box = stage.getBoundingClientRect();
      at.current.follow = true;
      aim(
        event.clientX - box.left - pair.offsetLeft - pair.offsetWidth / 2,
        event.clientY - box.top - pair.offsetTop - pair.offsetHeight / 2,
      );
    };
    const leave = (event: globalThis.PointerEvent) => {
      if (event.pointerType !== "mouse" || at.current.held) return;
      at.current.follow = false;
      aim(0, 0);
    };
    stage.addEventListener("pointermove", follow);
    stage.addEventListener("pointerleave", leave);
    return () => {
      stage.removeEventListener("pointermove", follow);
      stage.removeEventListener("pointerleave", leave);
    };
  });

  const press = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    const p = at.current;
    p.held = true;
    p.grabX = event.clientX - p.x;
    p.grabY = event.clientY - p.y;
    section()?.setAttribute("data-played", "");
    wake.current();
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const p = at.current;
    if (p.held) aim(event.clientX - p.grabX, event.clientY - p.grabY);
  };
  const release = () => {
    at.current.held = false;
    wake.current();
  };

  const colours = { "--from": chosen?.from, "--to": chosen?.to } as CSSProperties;

  return (
    <>
      <div
        ref={root}
        className="bk-sg-pair"
        style={colours}
        onPointerDown={press}
        onPointerMove={move}
        onPointerUp={release}
        onPointerCancel={release}
      >
        <div className="bk-sg-lens" aria-hidden="true">
          <div className="bk-sg-view">{children}</div>
          <div className="bk-sg-tint" />
          <div className="bk-sg-shine" />
        </div>
        <Art className="bk-sg-frame" tall={frame} vw={[94, 46]} eager />
      </div>
      <div className="bk-sg-hint">{hint}</div>
      <div className="bk-sg-dots" role="group" aria-label={tintsLabel}>
        {tints.map((one, index) => (
          <button
            key={one.id}
            type="button"
            aria-pressed={index === tint}
            aria-label={one.label}
            style={{ "--dot": one.dot } as CSSProperties}
            onClick={() => setTint(index)}
          />
        ))}
      </div>
    </>
  );
}
