// A lipstick on a wall. It writes the shop's word by itself, then it is the
// shopper's: every drag leaves a thick stroke in the shade that is chosen.
// Drawn in WebGL; React only tells it the word and the shade.

import { BAND, PAINT, SHADE, STICK, STICK_PHOTO, WALL } from "./shaders";
import { corners, drawWhole, noise, openGl, photo, program, quiet, rgb, sheet, WHOLE, type Program, type Rgb, type Sheet } from "../gl";
import { linesOf } from "./writing";

export interface Shade {
  wall: string;
  ink: string;
}

export interface Wall {
  /** Changes the wall, the word and the lipstick, softly. */
  wear(shade: Shade): void;
  /** Wipes the wall and writes the word again. */
  again(): void;
  down(x: number, y: number): void;
  move(x: number, y: number): void;
  up(): void;
  free(): void;
}

export interface WallPlan {
  /** Where the word goes, in css pixels of the stage. */
  word: { x: number; y: number; w: number; h: number };
  /** Half the width of a shopper's stroke. */
  half: number;
  /** Where the tip waits when nobody holds the lipstick. */
  rest: { x: number; y: number };
}

/** The cut out photo: where its tip touches, and how wide its cream is. */
const PHOTO = { w: 1133, h: 1500, tip: [0.075, 0.046], cream: 205 } as const;
/** A stroke of the word, against the size of its letters. */
const PEN = 0.2;
/** A hand with a lipstick writes taller than the font. */
const TALL = 1.22;
const TURN = 0.05;

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

interface Written {
  /** Points in canvas pixels, one array for each line. */
  lines: { points: Float32Array; length: number; dot: boolean }[];
  half: number;
}

/** The word as large as its box allows, as the lines a hand would draw. */
function plot(word: string, box: WallPlan["word"], dpr: number, family: string, rtl: boolean): Written | null {
  const cells = 300;
  const page = document.createElement("canvas");
  const pen = page.getContext("2d", { willReadFrequently: true });
  if (!pen || !word) return null;
  const set = (px: number) => {
    pen.font = `400 ${px}px ${family}`;
    pen.direction = rtl ? "rtl" : "ltr";
    pen.textAlign = "center";
    return pen.measureText(word);
  };
  const m = set(100);
  const wide = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
  const high = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  // The pen is wider than the font's own line, by about this much of a letter.
  const spare = 100 * (PEN - 0.07);
  const size = 100 * Math.min(box.w / (wide + spare), box.h / (high * TALL + spare));
  const cell = Math.max(0.5, (wide * size) / 100 / cells);
  const px = size / cell;
  const pad = 4;
  page.width = Math.ceil((wide * px) / 100) + pad * 2;
  page.height = Math.ceil((high * px) / 100) + pad * 2;
  const fit = set(px);
  pen.fillText(word, pad + fit.actualBoundingBoxLeft, pad + fit.actualBoundingBoxAscent);
  const { width: w, height: h } = page;
  const seen = pen.getImageData(0, 0, w, h).data;
  const ink = new Uint8Array(w * h);
  for (let i = 0; i < ink.length; i++) ink[i] = (seen[i * 4 + 3] ?? 0) > 110 ? 1 : 0;
  const x0 = box.x + (box.w - w * cell) / 2;
  const y0 = box.y + (box.h - h * cell * TALL) / 2;
  const lines = linesOf(ink, w, h, (PEN * size) / cell, rtl).map((line) => ({
    ...line,
    length: line.length * cell * dpr,
    points: line.points.map((v, i) => (i % 2 ? y0 + (v + 0.5) * cell * TALL : x0 + (v + 0.5) * cell) * dpr),
  }));
  return { lines, half: (PEN * size * dpr) / 2 };
}

/** One stroke of cream, laid down piece by piece as the tip moves. */
class Stroke {
  points: number[] = [];
  private last: { x: number; y: number; dx: number; dy: number; along: number } | null = null;
  constructor(
    readonly half: number,
    readonly seed: number,
  ) {}

  private pair(x: number, y: number, dx: number, dy: number, along: number, bend: number, dry: number) {
    const out = this.half * 1.06;
    for (const side of [-1, 1]) this.points.push(x - dy * side * out, y + dx * side * out, along, side * 1.06, dx, dy, bend, dry);
  }

  private dry(along: number) {
    return Math.min(0.62, Math.max(0, (along - 15) / 36));
  }

  to(x: number, y: number) {
    const { last, half } = this;
    if (!last) {
      this.last = { x, y, dx: 0, dy: 0, along: 0 };
      return;
    }
    const gap = Math.hypot(x - last.x, y - last.y);
    if (gap < half * 0.05) return;
    let dx = (x - last.x) / gap;
    let dy = (y - last.y) / gap;
    let bend = 0;
    if (last.along === 0) {
      this.pair(last.x - dx * half * 0.9, last.y - dy * half * 0.9, dx, dy, -0.9, 0, 0);
      this.pair(last.x, last.y, dx, dy, 0, 0, 0);
    } else {
      const turn = Math.min(1, gap / (half * 0.5));
      const cross = last.dx * dy - last.dy * dx;
      dx = last.dx + (dx - last.dx) * turn;
      dy = last.dy + (dy - last.dy) * turn;
      const one = Math.hypot(dx, dy) || 1;
      dx /= one;
      dy /= one;
      bend = Math.max(-0.6, Math.min(0.6, (-cross * half * 0.4) / gap));
    }
    const along = last.along + gap / half;
    this.pair(x, y, dx, dy, along, bend, this.dry(along));
    this.last = { x, y, dx, dy, along };
  }

  /** The tip leaves the wall: a streaky tail, or a round end inside a word. */
  end(tail: number) {
    if (!this.last || this.last.along === 0) return;
    const { x, y, dx, dy, along } = this.last;
    const dry = this.dry(along);
    for (let i = 1; i <= 10; i++) this.pair(x + dx * this.half * tail * (i / 10), y + dy * this.half * tail * (i / 10), dx, dy, along + tail * (i / 10), 0, dry + (1.05 - dry) * (i / 10));
    this.last = null;
  }

  /** What is new since the last time, joined to what was there. */
  take(): Float32Array | null {
    if (this.points.length < 32) return null;
    const now = new Float32Array(this.points);
    this.points = this.points.slice(-16);
    return now;
  }
}

export function lipstickWall(
  { canvas, stick, plaster }: { canvas: HTMLCanvasElement; stick: HTMLImageElement; plaster: HTMLImageElement },
  plan: WallPlan,
  word: string,
  shade: Shade,
  opts: { rtl: boolean; dpr: number; onWritten?: () => void },
): Wall | null {
  const gl = openGl(canvas, false);
  if (!gl) return null;
  const { dpr } = opts;
  const W = canvas.width;
  const H = canvas.height;
  const half = plan.half * dpr;
  const square = corners(gl);
  const grey = noise(gl);
  const p = {
    paint: program(gl, BAND, PAINT),
    shade: program(gl, BAND, SHADE),
    wall: program(gl, WHOLE, WALL),
    stick: program(gl, STICK, STICK_PHOTO),
  };
  const letters = sheet(gl, W, H);
  const strokes = sheet(gl, W, H);
  const shades = sheet(gl, W, H);
  const stickPhoto = photo(gl, stick, { small: true });
  const plasterPhoto = photo(gl, plaster);
  const written = plot(word, plan.word, dpr, getComputedStyle(canvas).fontFamily, opts.rtl);

  // Colours glide from what they were to what was chosen.
  let from = { wall: rgb(shade.wall), ink: rgb(shade.ink) };
  let to = from;
  let changed = -1e9;
  const colours = (now: number) => {
    const t = ease(Math.min(1, (now - changed) / 620));
    return { wall: mix(from.wall, to.wall, t), ink: mix(from.ink, to.ink, t) };
  };

  const band = gl.createBuffer();
  const lay = (stroke: Stroke, on: Sheet, ink: Rgb | null) => {
    const points = stroke.take();
    if (!points) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, band);
    gl.bufferData(gl.ARRAY_BUFFER, points, gl.DYNAMIC_DRAW);
    const bind = (q: Program) => {
      q.use();
      q.set("u_size", W, H);
      for (const [i, name] of ["a_p", "a_at", "a_dir", "a_more"].entries()) {
        const slot = q.at(name);
        if (slot < 0) continue;
        gl.enableVertexAttribArray(slot);
        gl.vertexAttribPointer(slot, 2, gl.FLOAT, false, 32, i * 8);
      }
    };
    gl.enable(gl.BLEND);
    shades.open();
    gl.blendEquation(gl.MAX);
    gl.blendFunc(gl.ONE, gl.ONE);
    bind(p.shade);
    p.shade.set("u_shift", stroke.half * 0.13, stroke.half * 0.18);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, points.length / 8);
    gl.blendEquation(gl.FUNC_ADD);
    on.open();
    bind(p.paint);
    p.paint.set("u_shift", 0, 0);
    p.paint.set("u_seed", stroke.seed);
    p.paint.read("u_noise", 0, grey);
    p.paint.set("u_plain", ink ? 0 : 1);
    if (ink) p.paint.set("u_ink", ...ink);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, points.length / 8);
  };

  // The hand that writes the word: which line, and how far along it.
  const speed = written ? Math.max(half * 26, written.lines.reduce((sum, l) => sum + l.length, 0) / 2.1) : 1;
  let writing: { line: number; at: number; gone: number; air: number; stroke: Stroke } | null = null;
  const begin = () => {
    writing = written && written.lines.length > 0 ? { line: 0, at: 0, gone: 0, air: 0.35, stroke: new Stroke(written.half, 0.17) } : null;
  };
  /** Writes on for `dt` seconds; the tip is where the line has come to. */
  const write = (dt: number) => {
    if (!writing || !written) return;
    const line = written.lines[writing.line];
    if (!line) {
      writing = null;
      return;
    }
    if (writing.air > 0) {
      writing.air -= dt;
      goal.x = line.points[0] ?? 0;
      goal.y = line.points[1] ?? 0;
      goal.lift = 1;
      return;
    }
    const steps = line.points.length / 2;
    // Slower into a curve and at both ends, as a hand is.
    let run = speed * dt * (line.dot ? 0.5 : 1);
    while (run > 0 && writing.at < steps - 1) {
      const i = writing.at;
      const [ax, ay, bx, by] = [line.points[i * 2] ?? 0, line.points[i * 2 + 1] ?? 0, line.points[i * 2 + 2] ?? 0, line.points[i * 2 + 3] ?? 0];
      writing.stroke.to(ax, ay);
      run -= Math.hypot(bx - ax, by - ay);
      writing.at++;
      hand.x = bx;
      hand.y = by;
    }
    goal.x = hand.x;
    goal.y = hand.y;
    goal.lift = 0;
    hand.lift = Math.min(hand.lift, 0.2);
    if (writing.at >= steps - 1) {
      writing.stroke.to(hand.x, hand.y);
      writing.stroke.end(line.dot ? 0.75 : 0.55);
      lay(writing.stroke, letters, null);
      const next = writing.line + 1;
      writing = next < written.lines.length ? { line: next, at: 0, gone: 0, air: 0.11, stroke: new Stroke(written.half * (written.lines[next]?.dot ? 0.92 : 1), (next * 0.317) % 1) } : null;
      return;
    }
    lay(writing.stroke, letters, null);
  };

  // The tip runs after its goal, and the lipstick leans into it.
  const hand = { x: plan.rest.x * dpr, y: plan.rest.y * dpr, lift: 1, lean: TURN };
  const goal = { x: hand.x, y: hand.y, lift: 1 };
  let held: Stroke | null = null;
  let seed = 0.13;
  let told = false;
  let frame = 0;
  let before = 0;
  let visible = true;

  const draw = (now: number) => {
    const { wall, ink } = colours(now);
    if (held) lay(held, strokes, ink);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    p.wall.use();
    p.wall.read("u_plaster", 0, plasterPhoto);
    p.wall.read("u_paint", 1, strokes.texture);
    p.wall.read("u_shade", 2, shades.texture);
    p.wall.read("u_noise", 3, grey);
    p.wall.read("u_word", 4, letters.texture);
    p.wall.set("u_full", W, H);
    p.wall.set("u_wall", ...wall);
    p.wall.set("u_ink", ...ink);
    drawWhole(gl, p.wall, square);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const scale = (half * 1.86) / PHOTO.cream;
    p.stick.use();
    p.stick.set("u_size", W, H);
    p.stick.read("u_photo", 0, stickPhoto);
    p.stick.set("u_tip", hand.x, hand.y);
    p.stick.set("u_hold", PHOTO.tip[0], PHOTO.tip[1]);
    p.stick.set("u_long", PHOTO.w * scale, PHOTO.h * scale);
    p.stick.set("u_turn", Math.cos(hand.lean), Math.sin(hand.lean));
    p.stick.set("u_ink", ...ink);
    const air = half * (0.34 + hand.lift * 0.62);
    p.stick.set("u_shift", air * 0.75, air);
    p.stick.set("u_soft", 0.016 + hand.lift * 0.02);
    p.stick.set("u_dark", 0.5 - hand.lift * 0.14);
    drawWhole(gl, p.stick, square);
    p.stick.set("u_shift", 0, -hand.lift * half * 0.1);
    p.stick.set("u_dark", 0);
    drawWhole(gl, p.stick, square);
  };

  const step = (now: number) => {
    frame = requestAnimationFrame(step);
    if (!visible) return;
    const dt = Math.min(0.05, (now - before) / 1000 || 0.016);
    before = now;
    if (!held) {
      if (writing) write(dt);
      else {
        if (!told) {
          told = true;
          opts.onWritten?.();
        }
        goal.x = plan.rest.x * dpr;
        goal.y = plan.rest.y * dpr + Math.sin(now / 1100) * half * 0.08;
        goal.lift = 1;
      }
    }
    const wasX = hand.x;
    const run = 1 - Math.exp(-dt * (held ? 32 : writing ? 18 : 5));
    hand.x += (goal.x - hand.x) * run;
    hand.y += (goal.y - hand.y) * run;
    hand.lift += (goal.lift - hand.lift) * (1 - Math.exp(-dt * 18));
    const lean = TURN + Math.max(-0.2, Math.min(0.2, ((hand.x - wasX) / dt / half) * -0.012));
    hand.lean += (lean - hand.lean) * (1 - Math.exp(-dt * 7));
    if (held && hand.lift < 0.5) held.to(hand.x, hand.y);
    draw(now);
  };

  /** The word all at once, for somebody who wants no motion. */
  const writeAll = () => {
    for (const [i, line] of (written?.lines ?? []).entries()) {
      const stroke = new Stroke((written?.half ?? half) * (line.dot ? 0.92 : 1), (0.17 + i * 0.317) % 1);
      for (let k = 0; k < line.points.length; k += 2) stroke.to(line.points[k] ?? 0, line.points[k + 1] ?? 0);
      stroke.end(line.dot ? 0.75 : 0.55);
      lay(stroke, letters, null);
    }
  };
  const start = () => {
    told = false;
    if (quiet()) writeAll();
    else begin();
  };

  const watch = new IntersectionObserver((seen) => {
    visible = seen.some((s) => s.isIntersecting);
  });
  watch.observe(canvas);
  start();
  frame = requestAnimationFrame(step);

  return {
    wear(next) {
      from = colours(performance.now());
      to = { wall: rgb(next.wall), ink: rgb(next.ink) };
      changed = performance.now();
    },
    again() {
      for (const one of [letters, strokes, shades]) one.clear();
      start();
    },
    down(x, y) {
      goal.x = x * dpr;
      goal.y = y * dpr;
      goal.lift = 0;
      // It lands where it is put; it does not smear its way there.
      hand.x = goal.x;
      hand.y = goal.y;
      held = new Stroke(half, (seed = (seed + 0.377) % 1));
    },
    move(x, y) {
      if (!held) return;
      goal.x = x * dpr;
      goal.y = y * dpr;
    },
    up() {
      if (!held) return;
      held.end(1.7);
      lay(held, strokes, colours(performance.now()).ink);
      held = null;
    },
    free() {
      cancelAnimationFrame(frame);
      watch.disconnect();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
