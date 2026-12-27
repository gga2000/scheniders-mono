// A heap of clothes to dig through. Every piece is a photo on a small net:
// taken by a sleeve it stretches, turns and trails after the finger, slides
// over the others and lies still. The piece at the bottom is the find; once
// enough of it is bare it comes up by itself, and its paper tag swings.
//
// The page's own pictures say what lies where: `[data-piece]`, the lowest
// first, `[data-find]` for the find and `[data-tag]` for its tag.

import { program } from "../gl";

/** Points of a piece's net, both ways. */
const NET = 9;
const POINTS = NET * NET;
/** A piece's shape for a finger, coarse. */
const MASK = 32;

export interface Heap {
  /** A finger comes down here. False when nothing is in its reach. */
  press(x: number, y: number): boolean;
  pull(x: number, y: number): void;
  /** It lets go; a touch without a pull throws a piece aside. */
  leave(tapped?: boolean): void;
  /** One more piece off the find, by itself. */
  toss(): void;
  /** The find stirs, to be noticed. */
  stir(): void;
  /** Everything slides back over the find. */
  bury(): void;
  /** Another find lies at the bottom now. */
  replace(): Promise<void>;
  /** The section changed its size. */
  fit(): void;
  free(): void;
}

interface Piece {
  el: HTMLElement;
  picture: WebGLTexture | null;
  mask: Uint8Array;
  wide: number;
  long: number;
  /** The net at rest around the piece's middle, and where it is now. */
  rest: Float32Array;
  at: Float32Array;
  speed: Float32Array;
  light: Float32Array;
  x: number;
  y: number;
  turn: number;
  /** Where it lies in the heap, and whether it is on its way there. */
  home: { x: number; y: number; turn: number };
  homing: boolean;
  depth: number;
  size: number;
  toSize: number;
  lift: number;
  /** Cloth gives, a printed photo hardly. */
  stiff: number;
  awake: boolean;
}

const VERTEX = `#version 300 es
layout(location=0) in vec2 place;
layout(location=1) in vec3 now;
uniform vec2 room,shift,middle;
uniform float grow;
out vec2 uv;
out float lit;
void main(){
  uv=place;
  lit=now.z;
  vec2 p=(middle+(now.xy-middle)*grow+shift)/room*2.-1.;
  gl_Position=vec4(p.x,-p.y,0.,1.);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 uv;
in float lit;
uniform sampler2D picture;
uniform vec4 shade;
uniform vec3 grip;
uniform vec2 shape;
out vec4 colour;
void main(){
  if(shade.a>0.){
    float a=textureLod(picture,uv,shade.r).a*shade.a;
    colour=vec4(vec3(.01,.12,.05)*a,a);
    return;
  }
  vec4 c=texture(picture,uv);
  float l=lit/(.75+abs(lit));
  // Creases run to where it is held.
  vec2 v=(uv-grip.xy)*shape;
  float r=length(v)+.001;
  float turn=atan(v.y,v.x);
  float rays=sin(turn*7.+2.4*sin(turn*2.+.8)+r*9.)*.65+sin(turn*15.-r*14.)*.35;
  l+=grip.z*rays*smoothstep(.02,.12,r)*exp(-r*5.)*.75;
  c.rgb*=1.+.55*min(l,0.)+.42*max(l,0.);
  colour=min(c,vec4(c.a));
}`;

const NAMES = ["room", "shift", "middle", "grow", "shade", "grip", "shape"] as const;

/** Null when this phone cannot draw it: the pictures on the page stay. */
export async function heapOf(
  canvas: HTMLCanvasElement,
  options: {
    section: HTMLElement;
    /** Enough of the find is bare. */
    onFound: () => void;
    /** Everything lies over it again. */
    onBuried: () => void;
    left: AbortSignal;
  },
): Promise<Heap | null> {
  const { section, left } = options;
  const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return null;
  const drawn = program(gl, VERTEX, FRAGMENT);
  if (!drawn) return null;
  const els = [...section.querySelectorAll<HTMLElement>("[data-piece]")];
  await Promise.all(els.flatMap((el) => imagesIn(el).map((i) => i.decode())));
  if (left.aborted || gl.isContextLost()) return null;

  gl.useProgram(drawn);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const at = Object.fromEntries(NAMES.map((n) => [n, gl.getUniformLocation(drawn, n)])) as Record<(typeof NAMES)[number], WebGLUniformLocation | null>;
  const [placeAt, nowAt, order] = [gl.createBuffer(), gl.createBuffer(), gl.createBuffer()];
  const now = new Float32Array(POINTS * 3);
  gl.bindBuffer(gl.ARRAY_BUFFER, placeAt);
  gl.bufferData(gl.ARRAY_BUFFER, Float32Array.from({ length: POINTS * 2 }, (_, k) => (k % 2 ? Math.floor(k / 2 / NET) : (k / 2) % NET) / (NET - 1)), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, nowAt);
  gl.bufferData(gl.ARRAY_BUFFER, now, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
  const corners: number[] = [];
  for (let j = 0; j < NET - 1; j++)
    for (let i = 0; i < NET - 1; i++) {
      const a = j * NET + i;
      corners.push(a, a + 1, a + NET, a + 1, a + NET + 1, a + NET);
    }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, order);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(corners), gl.STATIC_DRAW);

  let room = section.getBoundingClientRect();
  let pieces: Piece[] = [];
  let top = 0;
  let found = false;
  let burying = 0;
  /** What a finger holds, by which spot of it, where that spot is pulled to,
   *  and how far beside the finger it is. */
  let held: { piece: Piece; u: number; v: number; x: number; y: number; far: number; fromX: number; fromY: number; offX: number; offY: number } | null = null;
  const tag = { turn: -1.1, fast: 0, size: 0, x: 0, y: 0, vx: 0, vy: 0 };
  let frame = 0;
  let before = 0;
  let beat = 0;
  let freed = false;

  const paint = (el: HTMLElement) => {
    const from = pictureOf(el);
    const picture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, picture);
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, from);
    gl.generateMipmap(gl.TEXTURE_2D);
    return { picture, mask: maskOf(from) };
  };
  /** Where the page lays it. */
  const homeOf = (el: HTMLElement) => ({
    x: el.offsetLeft + el.offsetWidth / 2,
    y: el.offsetTop + el.offsetHeight / 2,
    turn: (parseFloat(getComputedStyle(el).getPropertyValue("--turn")) * Math.PI) / 180 || 0,
  });
  const lay = (el: HTMLElement, depth: number): Piece => {
    const [wide, long] = [el.offsetWidth, el.offsetHeight];
    const home = homeOf(el);
    const rest = Float32Array.from({ length: POINTS * 2 }, (_, k) => (k % 2 ? (Math.floor(k / 2 / NET) / (NET - 1) - 0.5) * long : (((k / 2) % NET) / (NET - 1) - 0.5) * wide));
    const piece: Piece = { el, ...paint(el), wide, long, rest, at: new Float32Array(POINTS * 2), speed: new Float32Array(POINTS * 2), light: new Float32Array(POINTS), ...home, home, homing: false, depth, size: 1, toSize: 1, lift: 0, stiff: el instanceof HTMLImageElement ? 1 : 3.2, awake: false };
    settle(piece);
    return piece;
  };
  const isFind = (p: Piece) => p.el.dataset.find !== undefined;
  const find = () => pieces.find(isFind);
  const byDepth = () => [...pieces].sort((a, b) => a.depth - b.depth);

  /** Does this piece cover this spot? */
  const covers = (p: Piece, x: number, y: number) => {
    const [u, v] = onto(p, x, y);
    return u >= 0 && u < 1 && v >= 0 && v < 1 && p.mask[Math.floor(v * MASK) * MASK + Math.floor(u * MASK)] > 90;
  };
  /** How much of the find still lies under the others, 0 to 1. */
  const hidden = () => {
    const f = find();
    if (!f) return 0;
    let all = 0;
    let under = 0;
    for (let k = 0; k < POINTS; k++) {
      const m = Math.min(MASK - 1, Math.floor((Math.floor(k / NET) / NET + 0.05) * MASK)) * MASK + Math.min(MASK - 1, Math.floor(((k % NET) / NET + 0.05) * MASK));
      if (f.mask[m] < 90) continue;
      all++;
      if (pieces.some((p) => p.depth > f.depth && covers(p, f.at[k * 2], f.at[k * 2 + 1]))) under++;
    }
    return all ? under / all : 0;
  };

  const draw = () => {
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(at.room, room.width, room.height);
    for (const p of byDepth()) {
      if (p.x < -p.wide || p.x > room.width + p.wide || p.y < -p.long || p.y > room.height + p.long) continue;
      for (let k = 0; k < POINTS; k++) {
        now[k * 3] = p.at[k * 2];
        now[k * 3 + 1] = p.at[k * 2 + 1];
        now[k * 3 + 2] = p.light[k];
      }
      gl.bindTexture(gl.TEXTURE_2D, p.picture);
      gl.bindBuffer(gl.ARRAY_BUFFER, nowAt);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, now);
      gl.uniform2f(at.middle, p.x, p.y);
      gl.uniform1f(at.grow, 1 + p.lift * 0.05);
      gl.uniform2f(at.shape, 1, p.long / p.wide);
      const mine = held?.piece === p ? held : null;
      gl.uniform3f(at.grip, mine?.u ?? 0, mine?.v ?? 0, mine ? p.lift : 0);
      // The sun stands at the upper left: what is lifted throws its shade further.
      const far = p.wide * (0.02 + 0.055 * p.lift);
      gl.uniform2f(at.shift, far, far * 1.15);
      gl.uniform4f(at.shade, 2.6 + p.lift * 0.9, 0, 0, 0.55 - 0.16 * p.lift);
      gl.drawElements(gl.TRIANGLES, corners.length, gl.UNSIGNED_SHORT, 0);
      gl.uniform2f(at.shift, 0, 0);
      gl.uniform4f(at.shade, 0, 0, 0, 0);
      gl.drawElements(gl.TRIANGLES, corners.length, gl.UNSIGNED_SHORT, 0);
    }
  };

  const hangTag = () => {
    const el = section.querySelector<HTMLElement>("[data-tag]");
    if (el) el.style.transform = `translate(${tag.x.toFixed(1)}px,${tag.y.toFixed(1)}px) rotate(${tag.turn.toFixed(4)}rad) scale(${tag.size.toFixed(3)})`;
  };

  /** One small beat of every piece that moves. */
  const move = (p: Piece, dt: number) => {
    const { at: a, speed: s, rest } = p;
    const mine = held?.piece === p ? held : null;
    p.size += (p.toSize - p.size) * Math.min(1, dt * 7);
    p.lift += ((mine ? 1 : 0) - p.lift) * Math.min(1, dt * (mine ? 14 : 7));
    // Its middle and its turn, as the net lies now.
    let x = 0;
    let y = 0;
    let vx = 0;
    let vy = 0;
    for (let k = 0; k < POINTS * 2; k += 2) {
      x += a[k];
      y += a[k + 1];
      vx += s[k];
      vy += s[k + 1];
    }
    x /= POINTS;
    y /= POINTS;
    vx /= POINTS;
    vy /= POINTS;
    let along = 0;
    let across = 0;
    let spin = 0;
    let weight = 0;
    for (let k = 0; k < POINTS * 2; k += 2) {
      const [dx, dy] = [a[k] - x, a[k + 1] - y];
      along += dx * rest[k] + dy * rest[k + 1];
      across += dy * rest[k] - dx * rest[k + 1];
      spin += dx * (s[k + 1] - vy) - dy * (s[k] - vx);
      weight += dx * dx + dy * dy;
    }
    p.x = x;
    p.y = y;
    p.turn = Math.atan2(across, along);
    spin /= weight || 1;
    const [c, n] = [Math.cos(p.turn) * p.size, Math.sin(p.turn) * p.size];
    const slows = Math.exp(-(mine ? 3.4 : p.homing ? 0 : 4.4) * dt);
    const pull = 460 * p.stiff;
    const grip = mine ? [(mine.u - 0.5) * p.wide, (mine.v - 0.5) * p.long] : null;
    const reach = p.wide * 0.2;
    const h = p.homing ? p.home : null;
    const [hc, hn] = h ? [Math.cos(h.turn) * p.toSize, Math.sin(h.turn) * p.toSize] : [0, 0];
    let fast = 0;
    for (let k = 0; k < POINTS * 2; k += 2) {
      const [rx, ry] = [rest[k], rest[k + 1]];
      const [gx, gy] = [rx * c - ry * n, rx * n + ry * c];
      let ax = (x + gx - a[k]) * pull - (s[k] - vx + spin * gy) * 13;
      let ay = (y + gy - a[k + 1]) * pull - (s[k + 1] - vy - spin * gx) * 13;
      if (h) {
        ax += (h.x + rx * hc - ry * hn - a[k]) * 95 - s[k] * 16;
        ay += (h.y + rx * hn + ry * hc - a[k + 1]) * 95 - s[k + 1] * 16;
      }
      if (mine && grip) {
        const w = Math.exp(-((rx - grip[0]) ** 2 + (ry - grip[1]) ** 2) / (reach * reach));
        const [ox, oy] = [(rx - grip[0]) * c - (ry - grip[1]) * n, (rx - grip[0]) * n + (ry - grip[1]) * c];
        ax += w * ((mine.x + ox - a[k]) * 3000 - s[k] * 95);
        ay += w * ((mine.y + oy - a[k + 1]) * 3000 - s[k + 1] * 95);
      }
      s[k] = (s[k] + ax * dt) * slows;
      s[k + 1] = (s[k + 1] + ay * dt) * slows;
      fast = Math.max(fast, Math.abs(s[k]) + Math.abs(s[k + 1]));
    }
    for (let k = 0; k < POINTS * 2; k++) a[k] += s[k] * dt;
    p.awake = !!mine || fast > 5 || p.lift > 0.01 || Math.abs(p.toSize - p.size) > 0.003;
    if (h && !p.awake) p.homing = false;
  };

  /** Folds show where the net is pushed out of its shape. */
  const light = (p: Piece) => {
    const [c, n] = [Math.cos(p.turn) * p.size, Math.sin(p.turn) * p.size];
    const off = (k: number) => {
      const [rx, ry] = [p.rest[k * 2], p.rest[k * 2 + 1]];
      return Math.hypot(p.at[k * 2] - p.x - rx * c + ry * n, p.at[k * 2 + 1] - p.y - rx * n - ry * c);
    };
    for (let k = 0; k < POINTS; k++) {
      const [i, j] = [k % NET, Math.floor(k / NET)];
      const dx = off(k + (i < NET - 1 ? 1 : 0)) - off(k - (i > 0 ? 1 : 0));
      const dy = off(k + (j < NET - 1 ? NET : 0)) - off(k - (j > 0 ? NET : 0));
      p.light[k] = ((dx * 0.55 + dy * 0.83) / p.wide) * 14;
    }
  };

  const step = (time: number) => {
    frame = 0;
    if (freed) return;
    let dt = Math.min(0.05, (time - before) / 1000 || 0.016);
    before = time;
    beat += dt;
    const spent = dt;
    for (; dt > 0; dt -= 1 / 150) for (const p of pieces) if (p.awake) move(p, Math.min(dt, 1 / 150));
    for (const p of pieces) if (p.awake) light(p);
    if (burying > 0 && (burying -= spent) <= 0) options.onBuried();
    if (!found && burying <= 0 && beat > 0.12) {
      beat = 0;
      const f = find();
      // Bare enough, or pulled out by its own sleeve.
      if (f && (hidden() < 0.34 || Math.hypot(f.x - f.home.x, f.y - f.home.y) > f.wide * 0.32)) come(f);
    }
    if (found) swing(spent);
    draw();
    if (pieces.some((p) => p.awake) || burying > 0 || (found && (Math.abs(tag.fast) > 0.02 || Math.abs(tag.turn) > 0.01 || tag.size < 0.995))) wake();
  };
  const wake = () => {
    if (!frame && !freed) frame = requestAnimationFrame(step);
  };
  const start = () => {
    if (!frame) before = performance.now();
    wake();
  };

  /** The find comes up, and the heap makes room for it. */
  const come = (f: Piece) => {
    found = true;
    f.depth = ++top;
    const place = section.querySelector<HTMLElement>("[data-place]");
    const spot = place ? { x: place.offsetLeft, y: place.offsetTop } : { x: room.width / 2, y: room.height * 0.55 };
    f.home = { ...spot, turn: -0.07 };
    // Still in a hand, it goes to its place when it is let go.
    f.homing = held?.piece !== f;
    f.toSize = place ? Math.min(1.35, place.offsetWidth / f.wide, (place.offsetHeight || Infinity) / f.long) : 1.1;
    f.awake = true;
    for (const p of pieces) {
      if (p === f) continue;
      const [dx, dy] = [p.x - spot.x, p.y - spot.y];
      const d = Math.hypot(dx, dy) || 1;
      if (d < f.wide * 0.8) shove(p, dx / d, dy / d, room.width * 0.12 + f.wide * 1.5 * (1 - d / f.wide));
    }
    Object.assign(tag, { turn: -1.15, fast: 0, size: 0, vx: 0, vy: 0 }, pinOf(f));
    options.onFound();
  };
  const pinOf = (f: Piece) => {
    const [u, v] = (f.el.dataset.pin ?? "0.5,0.1").split(",").map(Number);
    return spotOf(f, u, v);
  };
  /** The tag hangs from the find and swings as it moves. */
  const swing = (dt: number) => {
    const f = find();
    if (!f) return;
    const pin = pinOf(f);
    const [vx, vy] = [(pin.x - tag.x) / dt, (pin.y - tag.y) / dt];
    const [ax, ay] = [(vx - tag.vx) / dt, (vy - tag.vy) / dt].map((a) => Math.max(-6000, Math.min(6000, a)));
    const long = f.wide * 0.55;
    tag.fast += (-((2300 + ay * 0.25) / long) * Math.sin(tag.turn) - (ax * 0.35 * Math.cos(tag.turn)) / long - tag.fast * 1.5) * dt;
    tag.turn = Math.max(-1.5, Math.min(1.5, tag.turn + tag.fast * dt));
    tag.size += (1 - tag.size) * Math.min(1, dt * 9);
    Object.assign(tag, pin, { vx, vy });
    hangTag();
  };

  /** Thrown this way, and turning as it goes. */
  const shove = (p: Piece, dx: number, dy: number, far: number) => {
    const fast = far * 4.4;
    const spin = (dx > 0 ? 1 : -1) * (1.4 + ((p.depth * 7) % 5) * 0.35);
    for (let k = 0; k < POINTS; k++) {
      const [x, y] = [p.at[k * 2] - p.x, p.at[k * 2 + 1] - p.y];
      // The near side goes first and the rest of the cloth after it.
      const first = 1 + (0.7 * (x * dx + y * dy)) / p.wide;
      p.speed[k * 2] += dx * fast * first - y * spin;
      p.speed[k * 2 + 1] += dy * fast * first + x * spin;
    }
    p.homing = false;
    p.awake = true;
  };
  const aside = (p: Piece) => {
    const f = find();
    const [dx, dy] = f ? [p.x - f.x || 1, p.y - f.y] : [1, 0];
    // Sideways rather than up or down, off the find and out of the way.
    const d = Math.hypot(dx * 1.7, dy) || 1;
    shove(p, (dx * 1.7) / d, dy / d, Math.max(room.width * 0.42, p.wide * 0.95));
  };

  const toss = () => {
    const f = find();
    if (!f || found) return;
    const over = byDepth()
      .reverse()
      .find((p) => p.depth > f.depth && !p.homing && f.at.some((_, k) => k % 6 === 0 && covers(p, f.at[k], f.at[k + 1])));
    if (over) aside(over);
    start();
  };
  /** The point of a piece that lies nearest to a finger, if one is in reach. */
  const nearest = (x: number, y: number) => {
    let best: { piece: Piece; x: number; y: number } | null = null;
    let least = Math.min(140, room.width * 0.3);
    for (const p of pieces)
      for (let k = 0; k < POINTS * 2; k += 2) {
        const far = Math.hypot(p.at[k] - x, p.at[k + 1] - y);
        if (far < least && covers(p, p.at[k], p.at[k + 1])) [least, best] = [far, { piece: p, x: p.at[k], y: p.at[k + 1] }];
      }
    return best;
  };

  const spread = () => {
    pieces.forEach((p) => gl.deleteTexture(p.picture));
    pieces = [...section.querySelectorAll<HTMLElement>("[data-piece]")].filter((el) => el.offsetWidth > 0).map(lay);
    top = pieces.length;
  };
  const fit = () => {
    room = section.getBoundingClientRect();
    if (!room.width) return;
    const dots = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(room.width * dots);
    canvas.height = Math.round(room.height * dots);
    gl.viewport(0, 0, canvas.width, canvas.height);
    held = null;
    const was = found;
    found = false;
    spread();
    draw();
    const f = find();
    if (was && f) {
      come(f);
      start();
    }
  };

  canvas.addEventListener("webglcontextlost", () => cancelAnimationFrame(frame), { once: true });
  fit();
  return {
    press(x, y) {
      if (burying > 0) return false;
      const by = byDepth()
        .reverse()
        .find((p) => covers(p, x, y));
      // The whole screen is a heap: between the pieces the nearest is taken.
      const taken = by ? { piece: by, x, y } : nearest(x, y);
      if (!taken) return false;
      const { piece } = taken;
      const [u, v] = onto(piece, taken.x, taken.y);
      // What is taken comes to the top.
      if (piece.depth !== top) piece.depth = ++top;
      piece.homing = false;
      piece.awake = true;
      held = { piece, u, v, x: taken.x, y: taken.y, fromX: x, fromY: y, offX: taken.x - x, offY: taken.y - y, far: 0 };
      start();
      return true;
    },
    pull(x, y) {
      if (!held) return;
      held.far = Math.max(held.far, Math.hypot(x - held.fromX, y - held.fromY));
      held.x = x + held.offX;
      held.y = y + held.offY;
      start();
    },
    leave(tapped = false) {
      const piece = held?.piece;
      const still = (held?.far ?? 0) < 9;
      held = null;
      if (piece && found && isFind(piece)) piece.homing = true;
      else if (tapped && still && (!piece || isFind(piece))) toss();
      else if (tapped && still && piece) aside(piece);
      start();
    },
    toss,
    stir() {
      const f = find();
      if (!f) return;
      for (let k = 0; k < POINTS; k++) if (k % NET > NET * 0.6) f.speed[k * 2 + 1] -= f.wide * 1.9 * (((k % NET) / NET) * 2.5 - 1.5);
      f.awake = true;
      start();
    },
    bury() {
      found = false;
      held = null;
      pieces.forEach((p) => {
        p.home = homeOf(p.el);
        p.depth = isFind(p) ? -1 : p.depth;
        p.toSize = 1;
        p.homing = p.awake = true;
      });
      burying = 0.75;
      start();
    },
    async replace() {
      const el = section.querySelector<HTMLElement>("[data-find]");
      const old = find();
      if (!el || !old) return;
      await Promise.all(imagesIn(el).map((i) => i.decode()));
      if (freed) return;
      gl.deleteTexture(old.picture);
      pieces = pieces.map((p) => (p === old ? lay(el, -1) : p));
      start();
    },
    fit,
    free() {
      freed = true;
      cancelAnimationFrame(frame);
      pieces.forEach((p) => gl.deleteTexture(p.picture));
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}

/** Lays a piece's net flat where it belongs. */
function settle(p: Piece) {
  const [c, n] = [Math.cos(p.turn), Math.sin(p.turn)];
  for (let k = 0; k < POINTS * 2; k += 2) {
    p.at[k] = p.x + p.rest[k] * c - p.rest[k + 1] * n;
    p.at[k + 1] = p.y + p.rest[k] * n + p.rest[k + 1] * c;
  }
}

/** A spot of the page on the piece's own picture, 0 to 1. */
function onto(p: Piece, x: number, y: number): [number, number] {
  const [dx, dy] = [x - p.x, y - p.y];
  const [c, n] = [Math.cos(p.turn) / p.size, Math.sin(p.turn) / p.size];
  return [(dx * c + dy * n) / p.wide + 0.5, (dy * c - dx * n) / p.long + 0.5];
}

/** And the other way: where a spot of the picture lies on the page. */
function spotOf(p: Piece, u: number, v: number): { x: number; y: number } {
  const i = Math.round(u * (NET - 1));
  const j = Math.round(v * (NET - 1));
  const k = (j * NET + i) * 2;
  return { x: p.at[k], y: p.at[k + 1] };
}

const imagesIn = (el: HTMLElement) => (el instanceof HTMLImageElement ? [el] : [...el.querySelectorAll("img")]);

/** The piece as one picture: the cut-out itself, or a photo in its white
 *  frame, the way the page draws it. */
function pictureOf(el: HTMLElement): HTMLImageElement | HTMLCanvasElement {
  if (el instanceof HTMLImageElement) return el;
  const card = document.createElement("canvas");
  const scale = Math.min(3, 640 / el.offsetWidth);
  card.width = Math.round(el.offsetWidth * scale);
  card.height = Math.round(el.offsetHeight * scale);
  const ctx = card.getContext("2d");
  if (!ctx) return card;
  ctx.scale(scale, scale);
  const style = getComputedStyle(el);
  ctx.fillStyle = style.backgroundColor;
  ctx.beginPath();
  ctx.roundRect(1, 1, el.offsetWidth - 2, el.offsetHeight - 2, parseFloat(style.borderTopLeftRadius) || 0);
  ctx.fill();
  const img = el.querySelector("img");
  const box = img?.parentElement;
  if (!img || !box) return card;
  const [x, y, w, h] = [box.offsetLeft, box.offsetTop, box.offsetWidth, box.offsetHeight];
  const fill = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, parseFloat(getComputedStyle(box).borderTopLeftRadius) || 0);
  ctx.clip();
  ctx.drawImage(img, x + (w - img.naturalWidth * fill) / 2, y + (h - img.naturalHeight * fill) / 2, img.naturalWidth * fill, img.naturalHeight * fill);
  return card;
}

function maskOf(from: HTMLImageElement | HTMLCanvasElement): Uint8Array {
  const small = document.createElement("canvas");
  small.width = small.height = MASK;
  const ctx = small.getContext("2d", { willReadFrequently: true });
  if (!ctx) return new Uint8Array(MASK * MASK).fill(255);
  ctx.drawImage(from, 0, 0, MASK, MASK);
  const { data } = ctx.getImageData(0, 0, MASK, MASK);
  return Uint8Array.from({ length: MASK * MASK }, (_, i) => data[i * 4 + 3]);
}
