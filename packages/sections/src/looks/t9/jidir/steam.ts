// Steam off a hot pot. One photograph of a puff of steam, drawn many times over
// itself: each puff is born at the pot's mouth, grows, turns, breaks up and
// thins out as it rises. It is soft, so it is drawn small and stretched.

import { FRAGMENT, noise, openGl, photo, PIXELS, program } from "../gl";

export interface Mouth {
  /** Centre and half sizes of the pot's opening, in css pixels of the stage. */
  x: number;
  y: number;
  rx: number;
  ry: number;
}

export interface Steam {
  /** How much comes up out of the open pot, 0 to 1. */
  heat(much: number): void;
  /** One hiss out of the side of the lid: -1 left, 1 right. */
  hiss(side: -1 | 1, strong: number): void;
  /** Something moved through it. */
  push(x: number, y: number, vx: number, vy: number): void;
  free(): void;
}

const MOST = 72;
/** Numbers kept for each puff on the card: place, size, turn, strength, seed, tear. */
const WIDE = 8;

const VERTEX = `${PIXELS}
in vec2 a_corner;in vec4 a_place;in vec4 a_more;
out vec2 v_uv;out vec4 v_more;
void main(){
  vec2 c=a_corner-.5;float s=sin(a_place.w),k=cos(a_place.w);
  gl_Position=px(a_place.xy+vec2(c.x*k-c.y*s,c.x*s+c.y*k)*a_place.z);
  v_uv=a_corner;v_more=a_more;
}`;

const PUFF = `${FRAGMENT}
in vec2 v_uv;in vec4 v_more;
uniform sampler2D u_puff;uniform sampler2D u_noise;uniform float u_time;
void main(){
  float strong=v_more.x,seed=v_more.y,tear=v_more.z;
  vec2 warp=vec2(texture(u_noise,v_uv*.045+vec2(seed,u_time*.006)).r,texture(u_noise,v_uv*.045+vec2(u_time*.007,seed+.37)).r)-.5;
  vec2 uv=v_uv+warp*(.10+tear*.16);
  float lit=texture(u_puff,uv).r;
  float grain=texture(u_noise,v_uv*.11+vec2(seed*3.1,-u_time*.012)).r;
  float a=lit*smoothstep(tear*1.05-.35,tear*1.05+.35,lit*.75+grain*.45);
  vec2 far=abs(v_uv-.5)*2.;a*=1.-smoothstep(.78,1.,max(far.x,far.y));
  a*=strong;
  vec3 c=mix(vec3(.36,.55,1.),vec3(1.),smoothstep(.08,.62,lit));
  o=vec4(c*a,a);
}`;

interface Puff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  grow: number;
  turn: number;
  spin: number;
  age: number;
  life: number;
  strong: number;
  seed: number;
}

export function steamOver(canvas: HTMLCanvasElement, picture: HTMLImageElement, size: { w: number; h: number }, mouth: Mouth, scale: number): Steam | null {
  const gl = openGl(canvas, true);
  if (!gl) return null;
  canvas.width = Math.round(size.w * scale);
  canvas.height = Math.round(size.h * scale);
  const drawn = program(gl, VERTEX, PUFF);
  const puffPhoto = photo(gl, picture, { small: true });
  const grain = noise(gl);
  const corner = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, corner);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  const each = gl.createBuffer();
  const sheet = new Float32Array(MOST * WIDE);
  gl.bindBuffer(gl.ARRAY_BUFFER, each);
  gl.bufferData(gl.ARRAY_BUFFER, sheet.byteLength, gl.DYNAMIC_DRAW);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  let puffs: Puff[] = [];
  let heat = 0;
  let owed = 0;
  let clock = 0;
  let last = 0;
  let frame = 0;
  const wide = mouth.rx * 2;

  const add = (p: Partial<Puff> & Pick<Puff, "x" | "y" | "vx" | "vy" | "size" | "life" | "strong">) => {
    if (puffs.length >= MOST) puffs.shift();
    puffs.push({ grow: wide * 0.42, turn: Math.random() * 6.28, spin: (Math.random() - 0.5) * 0.5, age: 0, seed: Math.random(), ...p });
    wake();
  };

  const born = () => {
    const at = (Math.random() + Math.random() - 1) * 0.72;
    add({
      x: mouth.x + at * mouth.rx,
      y: mouth.y + (Math.random() - 0.35) * mouth.ry * 0.7,
      vx: at * wide * 0.12,
      vy: -wide * (0.55 + Math.random() * 0.5) * (0.6 + heat * 0.6),
      size: wide * (0.42 + Math.random() * 0.3),
      life: 1.9 + Math.random() * 1.5,
      strong: 0.3 + 0.4 * heat,
    });
  };

  const draw = () => {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (!puffs.length) return;
    puffs.forEach((p, i) => {
      const t = p.age / p.life;
      const show = Math.min(1, p.age / 0.22) * (1 - t) ** 1.25;
      sheet.set([p.x * scale, p.y * scale, p.size * scale, p.turn, p.strong * show, p.seed, t * 0.85, 0], i * WIDE);
    });
    drawn.use();
    drawn.set("u_size", canvas.width, canvas.height);
    drawn.set("u_time", clock);
    drawn.read("u_puff", 0, puffPhoto);
    drawn.read("u_noise", 1, grain);
    const at = drawn.at("a_corner");
    gl.bindBuffer(gl.ARRAY_BUFFER, corner);
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, each);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, sheet, 0, puffs.length * WIDE);
    ["a_place", "a_more"].forEach((name, i) => {
      const to = drawn.at(name);
      gl.enableVertexAttribArray(to);
      gl.vertexAttribPointer(to, 4, gl.FLOAT, false, WIDE * 4, i * 16);
      gl.vertexAttribDivisor(to, 1);
    });
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, puffs.length);
  };

  const step = (now: number) => {
    frame = 0;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
    last = now;
    clock += dt;
    owed += heat * 17 * dt;
    while (owed > 1) {
      owed -= 1;
      born();
    }
    for (const p of puffs) {
      p.age += dt;
      const sway = Math.sin(p.y / (wide * 0.55) + clock * 0.9 + p.seed * 6) * wide * 0.16;
      p.vx += (sway - p.vx) * Math.min(1, dt * 1.5);
      p.vy += (-wide * 0.62 - p.vy) * Math.min(1, dt * 1.1);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.size += p.grow * dt;
      p.turn += p.spin * dt;
    }
    puffs = puffs.filter((p) => p.age < p.life);
    draw();
    if (puffs.length || heat > 0) wake();
    else last = 0;
  };
  const wake = () => {
    if (!frame) frame = requestAnimationFrame(step);
  };

  return {
    heat: (much) => {
      heat = much;
      if (much > 0) wake();
    },
    hiss: (side, strong) => {
      for (let i = 0; i < 3; i++)
        add({
          x: mouth.x + side * mouth.rx * (0.9 + Math.random() * 0.12),
          y: mouth.y + (Math.random() - 0.5) * mouth.ry * 0.3,
          vx: side * wide * (0.5 + Math.random() * 0.5) * strong,
          vy: -wide * (0.18 + Math.random() * 0.2),
          size: wide * (0.1 + Math.random() * 0.06),
          grow: wide * (0.34 + Math.random() * 0.2),
          life: 0.8 + Math.random() * 0.6,
          strong: 0.55 * strong,
        });
    },
    push: (x, y, vx, vy) => {
      const reach = wide * 0.6;
      for (const p of puffs) {
        const near = Math.exp(-(((p.x - x) / reach) ** 2) - ((p.y - y) / reach) ** 2);
        p.vx += (vx - p.vx) * near * 0.12;
        p.vy += (vy - p.vy) * near * 0.12;
      }
    },
    free: () => {
      cancelAnimationFrame(frame);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
