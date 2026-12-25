"use client";

import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { DragHint, HeroWords } from "../hero";
import { buzz, clamp, ease, useFrames, useStill } from "../press";
import { Art } from "../scene";

/* Where the foam lies on its photo: 22 rows of 24 cells, one bit a cell. */
const FOAM = [
  0, 0, 0, 0, 0x080000, 0x1c0038, 0x1f0078, 0x1fc1f8, 0x1ffff8, 0x1ffff8, 0x1ffff8, 0x0ffff8, 0x0ffff8, 0x07fff0,
  0x07fff0, 0x03fff0, 0x03ffe0, 0x01ffc0, 0x00ff80, 0, 0, 0,
];
const COLUMNS = 24;
const ALL = FOAM.reduce((sum, row) => sum + row.toString(2).replaceAll("0", "").length, 0);
/** Share of the foam that has to go before he counts as shaved. */
const ENOUGH = 0.8;
/** The blade is this wide, as a share of the foam photo. */
const BLADE = 0.42;

interface Spot {
  /** Both as shares of the foam photo: 0 is its left or top edge, 1 the other. */
  x: number;
  y: number;
  /** Lean of the razor, in degrees. */
  lean: number;
}
interface Move extends Spot {
  ms: number;
  cut: boolean;
}

/** Where the razor waits: under the chin on a phone, beside the face on a wide photo. */
const REST: Spot = { x: 1.12, y: 1.02, lean: -14 };
const REST_WIDE: Spot = { x: 1.5, y: 0.5, lean: -14 };

/** How far the edge of a stroke strays, as a share of the blade: foam parts in small waves, never along a ruler. */
const stray = (walked: number, side: number) =>
  0.045 * (Math.sin(walked * 21 + side) * 0.5 + Math.sin(walked * 47 + side * 3) * 0.3 + Math.sin(walked * 109 + side * 7) * 0.2);

export interface ShaveProps {
  razor: string;
  /** The clean face, then the foam laid over it. */
  face: ReactNode;
  foam: ReactNode;
  heading: string;
  doneHeading: string;
  faceLabel: string;
  againLabel: string;
  hint: string;
  cta: string;
  href: string;
  rtl: boolean;
}

/**
 * Shave the man in the photo. Drag the razor, or tap the foam and it takes a
 * stroke by itself. When most of the foam is gone the title wishes him well.
 */
export function Shave({ razor, face, foam, heading, doneHeading, faceLabel, againLabel, hint, ...words }: ShaveProps) {
  const scene = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const tool = useRef<HTMLDivElement>(null);
  const [done, setDone] = useState(false);
  const still = useStill();
  const work = useRef({
    at: { ...REST },
    from: { ...REST },
    moves: [] as Move[],
    started: 0,
    last: null as Spot | null,
    held: false,
    grab: { x: 0, y: 0 },
    /** How far the blade has gone through the foam, in blade widths. */
    walked: 0,
    clean: new Uint32Array(FOAM.length),
    gone: 0,
    done: false,
    shown: false,
  });

  const rest = (): Spot => {
    const box = scene.current;
    if (box && box.offsetWidth > box.offsetHeight) return REST_WIDE;
    // The cart's bar pushes the button up; the razor's head stays above it.
    const sheet = canvas.current;
    const button = box?.closest("section")?.querySelector(".bk-h5-cta");
    if (!sheet || !button || !tool.current) return REST;
    const room = button.getBoundingClientRect().top - sheet.getBoundingClientRect().top - tool.current.offsetHeight * 0.14 - 8;
    return { ...REST, y: Math.min(REST.y, room / sheet.offsetHeight) };
  };

  const lay = () => {
    const sheet = canvas.current;
    const image = layer.current?.querySelector("img");
    const pen = sheet?.getContext("2d");
    if (!sheet || !image || !pen || !image.complete || image.naturalWidth === 0) return;
    const sharp = Math.min(2, window.devicePixelRatio || 1);
    sheet.width = Math.round(sheet.offsetWidth * sharp);
    sheet.height = Math.round(sheet.offsetHeight * sharp);
    pen.drawImage(image, 0, 0, sheet.width, sheet.height);
    work.current.clean.fill(0);
    work.current.gone = 0;
    work.current.last = null;
    layer.current?.setAttribute("data-drawn", "");
  };

  const place = () => {
    const sheet = canvas.current;
    const razorBox = tool.current;
    if (!sheet || !razorBox) return;
    const { at } = work.current;
    const x = sheet.offsetLeft + at.x * sheet.offsetWidth - razorBox.offsetWidth / 2;
    const y = sheet.offsetTop + at.y * sheet.offsetHeight - razorBox.offsetHeight * 0.12;
    razorBox.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) rotate(${at.lean.toFixed(2)}deg)`;
  };

  const cut = (to: Spot) => {
    const w = work.current;
    const sheet = canvas.current;
    const pen = sheet?.getContext("2d");
    if (!sheet || !pen || w.done) return;
    const from = w.last ?? to;
    const way = Math.hypot((to.x - from.x) * sheet.width, (to.y - from.y) * sheet.height);
    const steps = Math.max(1, Math.ceil(way / 4));
    const blade = BLADE * sheet.width;
    pen.globalCompositeOperation = "destination-out";
    pen.lineCap = "round";
    pen.lineWidth = blade * 0.08;
    for (let i = 1; i <= steps; i++) {
      const x = from.x + ((to.x - from.x) * i) / steps;
      const y = from.y + ((to.y - from.y) * i) / steps;
      w.walked += way / steps / blade;
      pen.beginPath();
      pen.moveTo(x * sheet.width - blade * (0.46 + stray(w.walked, 1)), y * sheet.height);
      pen.lineTo(x * sheet.width + blade * (0.46 + stray(w.walked, 2)), y * sheet.height);
      pen.stroke();
      const row = Math.floor(y * FOAM.length);
      const here = FOAM[row];
      if (here === undefined) continue;
      const first = clamp(Math.round((x - BLADE / 2) * COLUMNS), 0, COLUMNS);
      const end = clamp(Math.round((x + BLADE / 2) * COLUMNS), 0, COLUMNS);
      for (let column = first; column < end; column++) {
        const bit = 1 << (COLUMNS - 1 - column);
        if (here & bit && !((w.clean[row] ?? 0) & bit)) {
          w.clean[row] = (w.clean[row] ?? 0) | bit;
          w.gone++;
        }
      }
    }
    w.last = { ...to };
    if (w.gone >= ALL * ENOUGH) finish();
  };

  const finish = () => {
    const w = work.current;
    w.done = true;
    w.held = false;
    w.moves = [{ ...rest(), x: 1.8, ms: 500, cut: false }];
    w.started = 0;
    setDone(true);
    buzz([14, 70, 14]);
    wake.current();
  };

  const go = (moves: Move[]) => {
    const w = work.current;
    w.moves = moves;
    w.from = { ...w.at };
    w.started = 0;
    w.last = null;
    wake.current();
  };

  const wake = useFrames(scene, (_, now) => {
    const w = work.current;
    if (!w.shown) {
      // Shows how: one stroke down the cheek, soon after he comes into view.
      w.shown = true;
      place();
      if (!still) setTimeout(() => !w.held && !w.done && w.gone === 0 && go(strokeAt(0.86)), 1000);
    }
    const move = w.moves[0];
    if (!move || w.held) return false;
    if (w.started === 0) {
      w.started = now;
      w.from = { ...w.at };
      w.last = null;
    }
    const t = still ? 1 : clamp((now - w.started) / move.ms, 0, 1);
    const k = ease(t);
    w.at = {
      x: w.from.x + (move.x - w.from.x) * k,
      y: w.from.y + (move.y - w.from.y) * k,
      lean: w.from.lean + (move.lean - w.from.lean) * k,
    };
    if (move.cut) cut(w.at);
    place();
    if (t >= 1) {
      w.moves.shift();
      w.started = 0;
    }
    return w.moves.length > 0;
  });

  const strokeAt = (x: number): Move[] => [
    { x, y: 0.14, lean: (x - 0.5) * -10, ms: 340, cut: false },
    { x: x + (0.5 - x) * 0.16, y: 0.93, lean: (x - 0.5) * -16, ms: 620, cut: true },
    { ...rest(), ms: 520, cut: false },
  ];

  useEffect(() => {
    const image = layer.current?.querySelector("img");
    const sheet = canvas.current;
    if (!image || !sheet) return;
    lay();
    if (work.current.gone === 0 && !work.current.held) work.current.at = rest();
    place();
    image.addEventListener("load", lay);
    let width = sheet.offsetWidth;
    const resized = new ResizeObserver(() => {
      if (Math.abs(sheet.offsetWidth - width) >= 2) {
        width = sheet.offsetWidth;
        if (!work.current.done) lay();
      }
      if (!work.current.held && work.current.moves.length === 0) work.current.at = rest();
      place();
    });
    resized.observe(sheet);
    const words = sheet.closest("section")?.querySelector(".bk-h5-ui");
    if (words) resized.observe(words);
    return () => {
      image.removeEventListener("load", lay);
      resized.disconnect();
    };
  }, []);

  const played = () => scene.current?.closest("section")?.setAttribute("data-played", "");

  const spot = (event: PointerEvent): { x: number; y: number } | null => {
    const box = canvas.current?.getBoundingClientRect();
    if (!box || box.width === 0) return null;
    return { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height };
  };

  const steer = (x: number, y: number) => {
    const w = work.current;
    const lean = clamp((x - w.at.x) * 260, -16, 16);
    w.at = { x, y, lean: w.at.lean * 0.8 + lean * 0.2 };
    cut(w.at);
    place();
  };

  const move = (event: PointerEvent<HTMLDivElement>) => {
    const w = work.current;
    const here = spot(event);
    if (!here || w.done) return;
    if (w.held) return steer(here.x - w.grab.x, here.y - w.grab.y);
    if (event.pointerType !== "mouse") return;
    // A mouse holds the razor as soon as it comes near his face.
    if (here.x > -0.35 && here.x < 1.35 && here.y > -0.35 && here.y < 1.3) {
      if (w.moves.length > 0 || w.last === null) w.last = null;
      w.moves = [];
      played();
      steer(here.x, here.y);
    } else if (w.moves.length === 0 && w.at.x !== rest().x) {
      go([{ ...rest(), ms: 420, cut: false }]);
    }
  };

  const take = (event: PointerEvent<HTMLDivElement>) => {
    const w = work.current;
    const here = spot(event);
    if (!here || w.done) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    w.held = true;
    w.moves = [];
    w.last = null;
    w.grab = { x: here.x - w.at.x, y: here.y - w.at.y };
    played();
    buzz(8);
  };
  const drop = () => {
    const w = work.current;
    if (!w.held) return;
    w.held = false;
    go([{ ...w.at, ms: 700, cut: false }, { ...rest(), ms: 520, cut: false }]);
  };

  const again = () => {
    work.current.done = false;
    setDone(false);
    lay();
    go([{ ...rest(), ms: 400, cut: false }]);
  };

  return (
    <>
      <div className="bk-fs-scene" ref={scene} data-done={done || undefined} onPointerMove={move}>
        {face}
        <div className="bk-fs-foam" ref={layer}>
          {foam}
        </div>
        <canvas className="bk-fs-foam" ref={canvas} aria-hidden="true" />
        <button
          type="button"
          className="bk-fs-foam bk-fs-face"
          aria-label={faceLabel}
          disabled={done}
          onClick={(event) => {
            const here = event.currentTarget.getBoundingClientRect();
            const x = event.detail === 0 ? 0.5 : (event.clientX - here.left) / here.width;
            played();
            go(strokeAt(clamp(x, 0.24, 0.8)));
          }}
        />
        <div
          className="bk-fs-razor"
          ref={tool}
          onPointerDown={take}
          onPointerUp={drop}
          onPointerCancel={drop}
          aria-hidden="true"
        >
          <Art tall={razor} vw={[26, 11]} eager />
        </div>
      </div>
      <HeroWords
        {...words}
        heading={
          <span className="bk-fs-say" data-done={done || undefined}>
            <span aria-hidden={done} data-i18n-field="heading_i18n">
              {heading}
            </span>
            <span aria-hidden={!done} data-i18n-field="done_heading_i18n">
              {doneHeading}
            </span>
          </span>
        }
        beside={
          done ? (
            <button type="button" className="bk-fs-again" aria-label={againLabel} onClick={again}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M20 11a8 8 0 1 0-2.3 6.2M20 4v7h-7" />
              </svg>
            </button>
          ) : null
        }
      >
        <DragHint>{hint}</DragHint>
      </HeroWords>
    </>
  );
}
