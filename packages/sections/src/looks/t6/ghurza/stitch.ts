// Satin stitch, drawn pixel by pixel. Given the shape of a word it works
// out which way the thread lies (across each stroke, as a hand would sew
// it), smears grain along that direction into strands, and lights them as
// thread: matt on the turns, shining where they lie flat to the sun, dark
// where they dive into the cloth. The sun is the one in the hoop's photo,
// from the top left.

export interface Sewn {
  w: number;
  h: number;
  /** The pixels that hold thread or its shadow. */
  at: Int32Array;
  /** For each of them: how much thread, how much shadow, 0–1. */
  thread: Float32Array;
  shadow: Float32Array;
  /** Light on the thread, before its colour, and its shine. */
  light: Float32Array;
  shine: Float32Array;
  /** A strand's own height, so the sewing edge is ragged. */
  strand: Float32Array;
}

const clamp = (v: number, low: number, high: number) => (v < low ? low : v > high ? high : v);

/** A box blur, `passes` times: two are close to a soft lens. */
function blur(src: Float32Array, w: number, h: number, r: number, passes = 2): Float32Array {
  let from = src;
  const k = 1 / (2 * r + 1);
  for (let pass = 0; pass < passes; pass++) {
    const across = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      const row = y * w;
      let sum = from[row] * (r + 1);
      for (let x = 1; x <= r; x++) sum += from[row + Math.min(x, w - 1)];
      for (let x = 0; x < w; x++) {
        across[row + x] = sum * k;
        sum += from[row + Math.min(x + r + 1, w - 1)] - from[row + Math.max(x - r, 0)];
      }
    }
    const down = new Float32Array(w * h);
    const sums = new Float32Array(w);
    for (let x = 0; x < w; x++) sums[x] = across[x] * (r + 1);
    for (let y = 1; y <= r; y++) {
      const row = Math.min(y, h - 1) * w;
      for (let x = 0; x < w; x++) sums[x] += across[row + x];
    }
    for (let y = 0; y < h; y++) {
      const row = y * w;
      const next = Math.min(y + r + 1, h - 1) * w;
      const last = Math.max(y - r, 0) * w;
      for (let x = 0; x < w; x++) {
        down[row + x] = sums[x] * k;
        sums[x] += across[next + x] - across[last + x];
      }
    }
    from = down;
  }
  return from;
}

function halved(src: Float32Array, w: number, h: number): Float32Array {
  const W = w >> 1;
  const H = h >> 1;
  const out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * 2 * w + x * 2;
      out[y * W + x] = (src[i] + src[i + 1] + src[i + w] + src[i + w + 1]) / 4;
    }
  }
  return out;
}

/** How thick the strokes are: twice the ink over the length of its edge. */
function strokeWidth(word: Float32Array, w: number, h: number): number {
  let ink = 0;
  let edge = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      ink += word[i];
      edge += Math.hypot(word[i + 1] - word[i - 1], word[i + w] - word[i - w]) / 2;
    }
  }
  return edge > 0 ? clamp((2 * ink) / edge, 4, h / 2) : 4;
}

/** The slant a hand gives its stitches, and the lean of a dot, which has no
 *  direction of its own. */
const SLANT = 0.24;
const LEAN = -1.05;

/**
 * @param word the word's shape, 0–1 per pixel, with a margin around it
 * @param unit pixels to one CSS pixel, so thread looks as thick on any screen
 */
export function sew(word: Float32Array, w: number, h: number, unit: number): Sewn {
  const n = w * h;
  const stroke = strokeWidth(word, w, h);
  const shape = blur(word, w, h, Math.max(1, Math.round(unit * 0.5)));
  const near = blur(word, w, h, Math.max(2, Math.round(unit * 1.6)), 1);

  // The direction of the edges around each point, at half size: the thread
  // lies across them.
  const W = w >> 1;
  const H = h >> 1;
  const small = halved(word, w, h);
  const soft = blur(small, W, H, Math.max(1, Math.round(stroke * 0.07)));
  const xx = new Float32Array(W * H);
  const xy = new Float32Array(W * H);
  const yy = new Float32Array(W * H);
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      const gx = soft[i + 1] - soft[i - 1];
      const gy = soft[i + W] - soft[i - W];
      xx[i] = gx * gx;
      xy[i] = gx * gy;
      yy[i] = gy * gy;
    }
  }
  const reach = Math.max(2, Math.round(stroke * 0.21));
  const sxx = blur(xx, W, H, reach);
  const sxy = blur(xy, W, H, reach);
  const syy = blur(yy, W, H, reach);
  const pull = 0.002;
  const lx = Math.cos(LEAN);
  const ly = Math.sin(LEAN);
  const dx = new Float32Array(W * H);
  const dy = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) {
    const angle = 0.5 * Math.atan2(2 * (sxy[i] + pull * lx * ly), sxx[i] + pull * lx * lx - syy[i] - pull * ly * ly) + SLANT;
    dx[i] = Math.cos(angle);
    dy[i] = Math.sin(angle);
  }
  const half = (y: number, x: number) => Math.min(H - 1, y >> 1) * W + Math.min(W - 1, x >> 1);

  // Grain, smeared along the thread, is strands.
  let seed = 1234567;
  const noise = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    noise[i] = ((seed >>> 8) & 0xffff) / 65535;
  }
  const grain = blur(noise, w, h, Math.max(1, Math.round(unit * 0.32)), 1);
  const length = Math.round(stroke);
  const smear = new Float32Array(n);
  const inside = new Float32Array(n);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (near[i] < 0.02) continue;
      let sum = grain[i];
      let count = 1;
      const start = half(y, x);
      for (let way = 1; way >= -1; way -= 2) {
        let px = x + 0.5;
        let py = y + 0.5;
        let vx = dx[start] * way;
        let vy = dy[start] * way;
        for (let step = 0; step < length; step++) {
          px += vx;
          py += vy;
          if (px < 0 || py < 0 || px >= w - 1 || py >= h - 1) break;
          sum += grain[(py | 0) * w + (px | 0)];
          count++;
          const j = half(py | 0, px | 0);
          const same = dx[j] * vx + dy[j] * vy < 0 ? -1 : 1;
          vx = dx[j] * same;
          vy = dy[j] * same;
        }
      }
      smear[i] = sum / count;
      inside[i] = 1;
    }
  }
  // Each strand against its neighbours, so the contrast is even.
  const around = Math.max(2, Math.round(unit * 1.7));
  const level = blur(smear, w, h, around, 1);
  const weight = blur(inside, w, h, around, 1);
  const strands = new Float32Array(n);
  let spread = 0;
  let count = 0;
  for (let i = 0; i < n; i++) {
    if (!inside[i]) continue;
    strands[i] = smear[i] - level[i] / weight[i];
    spread += strands[i] * strands[i];
    count++;
  }
  spread = Math.sqrt(spread / Math.max(1, count)) || 1;
  for (let i = 0; i < n; i++) strands[i] = clamp(strands[i] / spread, -2, 2);

  // The sun, and the half-way line between it and the eye.
  const sun = [-0.5, -0.58, 0.643];
  const long = Math.hypot(sun[0], sun[1], sun[2] + 1);
  const glint = [sun[0] / long, sun[1] / long, (sun[2] + 1) / long];
  const padding = blur(small, W, H, Math.max(1, Math.round(stroke * 0.17)));
  const swell = 2.3 * stroke * 0.12;
  const cast = blur(word, w, h, Math.max(1, Math.round(unit * 1.3)));
  const fallX = Math.round(unit * 2.2);
  const fallY = Math.round(unit * 2);

  const at: number[] = [];
  const thread: number[] = [];
  const shadow: number[] = [];
  const light: number[] = [];
  const shine: number[] = [];
  const strand: number[] = [];
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const fallen = y >= fallY && x >= fallX ? cast[(y - fallY) * w + x - fallX] * 0.46 : 0;
      const close = near[i] * 0.34;
      const dark = fallen + close - fallen * close;
      const v = strands[i];
      const cover = inside[i] ? clamp((shape[i] + v * 0.09 - 0.44) / 0.16, 0, 1) : 0;
      if (cover === 0 && dark < 0.004) continue;
      let lit = 0;
      let gloss = 0;
      if (cover > 0) {
        const j = clamp(y >> 1, 1, H - 2) * W + clamp(x >> 1, 1, W - 2);
        // The stuffing under the thread rounds the stroke.
        let nx = -(padding[j + 1] - padding[j - 1]) * swell;
        let ny = -(padding[j + W] - padding[j - W]) * swell;
        let size = Math.hypot(nx, ny, 1);
        nx /= size;
        ny /= size;
        const nz = 1 / size;
        // Each strand is round itself, across the way it lies.
        const px = -dy[j];
        const py = dx[j];
        const one = strands[clamp((y + py * 1.5) | 0, 0, h - 1) * w + clamp((x + px * 1.5) | 0, 0, w - 1)];
        const two = strands[clamp(Math.ceil(y - py * 1.5), 0, h - 1) * w + clamp(Math.ceil(x - px * 1.5), 0, w - 1)];
        const round = clamp((two - one) * 0.36, -1, 1) * 1.15;
        let mx = nx + px * round;
        let my = ny + py * round;
        size = Math.hypot(mx, my, nz);
        mx /= size;
        my /= size;
        const flat = Math.max(0, mx * sun[0] + my * sun[1] + (nz / size) * sun[2]);
        // Thread shines where it runs square to the light.
        const lean = dx[j] * nx + dy[j] * ny;
        let tx = dx[j] - lean * nx;
        let ty = dy[j] - lean * ny;
        let tz = -lean * nz;
        size = Math.hypot(tx, ty, tz);
        tx /= size;
        ty /= size;
        tz /= size;
        const along = tx * glint[0] + ty * glint[1] + tz * glint[2];
        const dive = 1 - clamp((0.86 - shape[i]) / 0.5, 0, 1) * 0.36;
        lit = (0.37 + 0.93 * flat) * dive * (0.84 + 0.16 * clamp(v, -1.4, 1.1));
        gloss = Math.max(0, 1 - along * along) ** 24 * clamp(0.5 + v * 0.42, 0, 1.3) * 0.42 * dive;
      }
      at.push(i);
      thread.push(cover);
      shadow.push(dark);
      light.push(lit);
      shine.push(gloss);
      strand.push(v);
    }
  }
  return {
    w,
    h,
    at: Int32Array.from(at),
    thread: Float32Array.from(thread),
    shadow: Float32Array.from(shadow),
    light: Float32Array.from(light),
    shine: Float32Array.from(shine),
    strand: Float32Array.from(strand),
  };
}

const GAMMA = 2.2;
const toScreen = Uint8ClampedArray.from({ length: 1025 }, (_, i) => 255 * (i / 1024) ** (1 / GAMMA));
const screen = (v: number) => toScreen[clamp(v * 1024, 0, 1024) | 0];

/** "#rrggbb" as amounts of light. */
export const inLight = (hex: string): [number, number, number] => {
  const part = (from: number) => (parseInt(hex.slice(from, from + 2), 16) / 255) ** GAMMA;
  return [part(1), part(3), part(5)];
};

/**
 * Paints the sewn word in one colour.
 * @param done how much of it is sewn, from its first letter, 0–1
 */
export function dye(sewn: Sewn, colour: readonly [number, number, number], done: number, fromRight: boolean, into: ImageData): void {
  const { w, at, thread, shadow, light, shine, strand } = sewn;
  const [r, g, b] = colour;
  const data = into.data;
  data.fill(0);
  for (let k = 0; k < at.length; k++) {
    const i = at[k];
    const x = i % w;
    const place = (fromRight ? w - x : x) / w;
    const laid = done >= 1 ? 1 : clamp((done * 1.04 - place + strand[k] * 0.008) / 0.02, 0, 1);
    if (laid === 0) continue;
    const top = thread[k] * laid;
    const under = shadow[k] * laid * (1 - top);
    const all = top + under;
    if (all <= 0) continue;
    const mine = top / all;
    const cloth = under / all;
    const o = i * 4;
    const lit = light[k];
    const s = shine[k];
    data[o] = screen(r * lit + s * (0.35 + 0.65 * r)) * mine + 58 * cloth;
    data[o + 1] = screen(g * lit + s * (0.35 + 0.65 * g)) * mine + 44 * cloth;
    data[o + 2] = screen(b * lit + s * (0.35 + 0.65 * b)) * mine + 30 * cloth;
    data[o + 3] = all * 255;
  }
}
