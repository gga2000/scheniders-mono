"use client";

// A word sewn onto the linen in front of the shopper. Typing sews on from
// the letters that are already there; another yarn dyes what is sewn.

import { useEffect, useRef } from "react";
import { cn } from "../../../helpers/utils";
import { dye, inLight, sew, type Sewn } from "./stitch";

type Light = [number, number, number];

/** What is on the cloth now. */
interface Cloth {
  word: string;
  sewn: Sewn;
  x: number;
  y: number;
  fromRight: boolean;
  image: ImageData;
  colour: Light;
  done: number;
}

const ARABIC = /[\u0600-\u06ff]/;
const quiet = () => window.matchMedia("(prefers-reduced-motion:reduce)").matches;

/** Cuts the word's shape, as large as the cloth allows. */
function shapeOf(word: string, canvas: HTMLCanvasElement, family: string, unit: number) {
  const fromRight = ARABIC.test(word);
  const margin = Math.ceil(unit * 7);
  const font = (size: number) => `800 ${size}px ${family}`;
  const pen = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (!pen) return null;
  const set = (size: number) => {
    pen.font = font(size);
    pen.direction = fromRight ? "rtl" : "ltr";
    pen.textAlign = "left";
    const m = pen.measureText(word);
    return { left: m.actualBoundingBoxLeft, right: m.actualBoundingBoxRight, up: m.actualBoundingBoxAscent, down: m.actualBoundingBoxDescent };
  };
  const trial = set(100);
  const wide = Math.max(1, trial.left + trial.right);
  const tall = Math.max(1, trial.up + trial.down);
  const size = 100 * Math.min((canvas.width - 2 * margin) / wide, (canvas.height - 2 * margin) / tall);
  const box = set(size);
  const w = Math.ceil(box.left + box.right) + 2 * margin;
  const h = Math.ceil(box.up + box.down) + 2 * margin;
  pen.canvas.width = w;
  pen.canvas.height = h;
  set(size);
  pen.fillText(word, margin + box.left, margin + box.up);
  const pixels = pen.getImageData(0, 0, w, h).data;
  const shape = new Float32Array(w * h);
  for (let i = 0; i < shape.length; i++) shape[i] = pixels[i * 4 + 3] / 255;
  return { shape, w, h, fromRight, share: (part: string) => (part ? pen.measureText(part).width / Math.max(1, pen.measureText(word).width) : 0) };
}

export function SewnWord({ word, colour, className }: { word: string; colour: string; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const cloth = useRef<Cloth | null>(null);
  const frame = useRef(0);
  const wanted = useRef(colour);

  const paint = () => {
    const now = cloth.current;
    const pen = ref.current?.getContext("2d");
    if (!now || !pen) return;
    dye(now.sewn, now.colour, now.done, now.fromRight, now.image);
    pen.clearRect(0, 0, pen.canvas.width, pen.canvas.height);
    pen.putImageData(now.image, now.x, now.y);
  };

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let alive = true;

    /** @param again the same word on a cloth of another size: no sewing. */
    const start = async (again: boolean) => {
      const { fontFamily: family } = getComputedStyle(canvas);
      await document.fonts?.load(`800 96px ${family}`, word).catch(() => undefined);
      if (!alive) return;
      const seen = canvas.getBoundingClientRect();
      if (seen.width === 0) return;
      const unit = Math.min(Math.max(window.devicePixelRatio, 1.5), 2.4, 860 / seen.width);
      canvas.width = Math.round(seen.width * unit);
      canvas.height = Math.round(seen.height * unit);
      const cut = shapeOf(word, canvas, family, unit);
      if (!cut) return;
      const old = cloth.current;
      const kept = old && word.startsWith(old.word) ? cut.share(old.word) * 0.92 : 0;
      cloth.current = {
        word,
        sewn: sew(cut.shape, cut.w, cut.h, unit),
        x: Math.round((canvas.width - cut.w) / 2),
        y: Math.round((canvas.height - cut.h) / 2),
        fromRight: cut.fromRight,
        image: new ImageData(cut.w, cut.h),
        colour: inLight(wanted.current),
        done: again || quiet() ? 1 : kept,
      };
      cancelAnimationFrame(frame.current);
      const from = cloth.current.done;
      const time = 380 + word.length * (1 - from) * 150;
      const began = performance.now();
      const step = (t: number) => {
        const now = cloth.current;
        if (!alive || !now) return;
        now.done = Math.min(1, from + ((1 - from) * (t - began)) / time);
        paint();
        if (now.done < 1) frame.current = requestAnimationFrame(step);
      };
      step(began);
    };

    const first = cloth.current === null;
    const timer = setTimeout(() => void start(false), first ? 250 : 120);
    let width = canvas.clientWidth;
    const watch = new ResizeObserver(() => {
      if (canvas.clientWidth === width) return;
      width = canvas.clientWidth;
      void start(true);
    });
    watch.observe(canvas);
    return () => {
      alive = false;
      clearTimeout(timer);
      watch.disconnect();
      cancelAnimationFrame(frame.current);
    };
  }, [word]);

  useEffect(() => {
    if (wanted.current === colour) return;
    wanted.current = colour;
    const from = cloth.current?.colour;
    if (!from) return;
    const to = inLight(colour);
    const began = performance.now();
    const time = quiet() ? 1 : 420;
    let ticking = 0;
    const step = (t: number) => {
      const now = cloth.current;
      if (!now) return;
      const k = Math.min(1, Math.max(0, (t - began) / time));
      now.colour = [0, 1, 2].map((i) => from[i] + (to[i] - from[i]) * k) as Light;
      paint();
      if (k < 1) ticking = requestAnimationFrame(step);
    };
    ticking = requestAnimationFrame(step);
    return () => cancelAnimationFrame(ticking);
  }, [colour]);

  return <canvas ref={ref} role="img" aria-label={word} className={cn("font-bk-display", className)} />;
}
