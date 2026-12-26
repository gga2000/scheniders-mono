// How a hand writes a word that a font has drawn. The letters are thinned to
// their middle lines, and each line is walked the way a pen would go: from the
// end where reading starts, straight on where lines meet, round a loop and out
// of it again. First the letters, then their dots.

export interface Line {
  /** x, y, x, y … in cells. */
  points: Float32Array;
  length: number;
  /** One touch of the tip, not a line. */
  dot: boolean;
}

/** Zhang and Suen: takes the edge off, layer by layer, until one cell is left. */
export function thin(ink: Uint8Array, w: number, h: number): Uint8Array {
  const line = ink.slice();
  for (let i = 0; i < line.length; i++) {
    const x = i % w;
    if (x === 0 || x === w - 1 || i < w || i >= w * (h - 1)) line[i] = 0;
  }
  const around = [-w, -w + 1, 1, w + 1, w, w - 1, -1, -w - 1];
  let gone: number[] = [];
  do {
    gone = [];
    for (const turn of [0, 1]) {
      const off: number[] = [];
      for (let i = w + 1; i < line.length - w - 1; i++) {
        if (!line[i]) continue;
        const n = around.map((step) => line[i + step] ?? 0);
        const near = n.reduce((sum, v) => sum + v, 0);
        if (near < 2 || near > 6) continue;
        let edges = 0;
        for (let k = 0; k < 8; k++) if (!n[k] && n[(k + 1) % 8]) edges++;
        if (edges !== 1) continue;
        const [up, , right, , down, , left] = n;
        if (turn === 0 ? up && right && down : up && right && left) continue;
        if (turn === 0 ? right && down && left : up && down && left) continue;
        off.push(i);
      }
      for (const i of off) line[i] = 0;
      gone.push(...off);
    }
  } while (gone.length > 0);
  return line;
}

/** The pieces that hang together: a body of joined letters, or a dot. */
function pieces(on: Uint8Array, w: number, h: number): number[][] {
  const seen = new Uint8Array(on.length);
  const found: number[][] = [];
  for (let start = 0; start < on.length; start++) {
    if (!on[start] || seen[start]) continue;
    const cells = [start];
    seen[start] = 1;
    for (const at of cells) {
      const x = at % w;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const next = at + dy * w + dx;
          if (x + dx < 0 || x + dx >= w || next < 0 || next >= w * h || seen[next] || !on[next]) continue;
          seen[next] = 1;
          cells.push(next);
        }
      }
    }
    found.push(cells);
  }
  return found;
}

/**
 * @param pen how wide a stroke will be, in cells
 */
export function linesOf(ink: Uint8Array, w: number, h: number, pen: number, rtl: boolean): Line[] {
  const middle = thin(ink, w, h);
  const bodies: { x: number; lines: Line[] }[] = [];
  const dots: { x: number; line: Line }[] = [];
  for (const cells of pieces(ink, w, h)) {
    if (cells.length < 5) continue;
    const xs = cells.map((at) => at % w);
    const ys = cells.map((at) => Math.floor(at / w));
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const x = rtl ? -x1 : x0;
    if (Math.max(x1 - x0, y1 - y0) < pen * 1.35) {
      const cx = (x0 + x1) / 2;
      const cy = (y0 + y1) / 2;
      const way = rtl ? -1 : 1;
      dots.push({ x, line: { points: new Float32Array([cx - way * pen * 0.16, cy - pen * 0.06, cx, cy, cx + way * pen * 0.16, cy + pen * 0.06]), length: pen * 0.34, dot: true } });
      continue;
    }
    bodies.push({ x, lines: walk(cells.filter((at) => middle[at]), w, pen, rtl) });
  }
  bodies.sort((a, b) => a.x - b.x);
  dots.sort((a, b) => a.x - b.x);
  return [...bodies.flatMap((b) => b.lines), ...dots.map((d) => d.line)];
}

/** One body of letters, as few long lines as it takes. */
function walk(cells: number[], w: number, pen: number, rtl: boolean): Line[] {
  const left = new Set(cells);
  const X = (at: number) => at % w;
  const Y = (at: number) => Math.floor(at / w);
  const near = (at: number) => [-w, -w + 1, 1, w + 1, w, w - 1, -1, -w - 1].map((step) => at + step).filter((next) => left.has(next) && Math.abs(X(next) - X(at)) <= 1);
  const first = (list: number[]) => list.reduce<number | null>((best, at) => (best === null || (rtl ? X(at) > X(best) : X(at) < X(best)) ? at : best), null);
  const lines: Line[] = [];
  const done: number[] = [];

  while (left.size > 0) {
    // A line begins where the ink ends; a later one also where it leaves a
    // line that is already written.
    const all = [...left];
    const ends = all.filter((at) => near(at).length <= 1);
    const start = first(ends.length > 0 ? ends : all);
    if (start === null) break;
    const path = [start];
    left.delete(start);
    let at = start;
    for (;;) {
      const back = path[Math.max(0, path.length - 1 - Math.round(pen * 0.7))] ?? at;
      const dx = X(at) - X(back);
      const dy = Y(at) - Y(back);
      const long = Math.hypot(dx, dy);
      const straight = (next: number) => {
        const nx = X(next) - X(at);
        const ny = Y(next) - Y(at);
        return long === 0 ? 0 : (nx * dx + ny * dy) / (Math.hypot(nx, ny) * long);
      };
      let next = near(at).sort((a, b) => straight(b) - straight(a))[0];
      if (next === undefined && long > 0) {
        // Round a loop and back where it began: on across the line it met.
        let best = Number.POSITIVE_INFINITY;
        for (const far of left) {
          const gap = Math.hypot(X(far) - X(at), Y(far) - Y(at));
          if (gap > pen * 0.95 || straight(far) < 0.15) continue;
          const cost = gap * (1.6 - straight(far));
          if (cost < best) {
            best = cost;
            next = far;
          }
        }
      }
      if (next === undefined) break;
      left.delete(next);
      path.push(next);
      at = next;
    }
    // A short leftover is a corner the thinning left behind.
    const reaches = path.length;
    if (reaches >= pen * (lines.length === 0 ? 0.3 : 0.75)) lines.push(calm(join(path, done, w, pen), w));
    done.push(...path);
  }
  return lines;
}

/** A branch starts and ends on the line it belongs to, not beside it. */
function join(path: number[], done: number[], w: number, pen: number): number[] {
  const reach = (from: number | undefined) => {
    if (from === undefined) return [];
    let best: number | null = null;
    let least = pen * 0.6;
    for (const at of done) {
      const gap = Math.hypot((at % w) - (from % w), Math.floor(at / w) - Math.floor(from / w));
      if (gap < least && gap > 0) {
        least = gap;
        best = at;
      }
    }
    return best === null ? [] : [best];
  };
  return [...reach(path[0]), ...path, ...reach(path.at(-1))];
}

/** The steps of the cells smoothed away, the way a hand moves. */
function calm(path: number[], w: number): Line {
  let xs = path.map((at) => at % w);
  let ys = path.map((at) => Math.floor(at / w));
  const soften = (v: number[]) => v.map((here, i) => (i === 0 || i === v.length - 1 ? here : ((v[i - 1] ?? here) + here * 2 + (v[i + 1] ?? here)) / 4));
  for (let pass = 0; pass < 14; pass++) {
    xs = soften(xs);
    ys = soften(ys);
  }
  const points = new Float32Array(xs.length * 2);
  let length = 0;
  xs.forEach((x, i) => {
    points[i * 2] = x;
    points[i * 2 + 1] = ys[i] ?? 0;
    if (i > 0) length += Math.hypot(x - (xs[i - 1] ?? x), (ys[i] ?? 0) - (ys[i - 1] ?? 0));
  });
  return { points, length, dot: false };
}
