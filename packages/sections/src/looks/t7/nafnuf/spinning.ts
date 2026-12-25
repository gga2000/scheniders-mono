// The dress that turns. One sheet of moments from a single filmed twirl, a
// sharp photo of the same dress hanging still, and a finger. The finger turns
// it a moment at a time; let go and it finishes the twirl by itself, flares
// and settles back into the still photo. It is drawn as light and dyed on the
// way (see ../dye), so each turn can bring it round in another colour.

import { DYED, dyeOf, rgbOf, type Dye } from "../dye";
import { AT_REST, CLIP, MOMENTS, SHEET, SOFT } from "./moments";

/** The part of the clip the canvas shows: the whole skirt at its widest, and
 *  room for the shadow. In the clip's own pixels. */
export const VIEW = { left: 100, top: 40, w: 800, h: 670 };

const LAST = MOMENTS.length + 1;
/** Moments a second when it turns by itself. */
const PACE = 19.5;
/** Held by the finger it goes no further than the widest skirt. */
const HELD_MOST = LAST * 0.6;
/** Over these moments the new colour runs down the dress. */
const DYES_FROM = LAST * 0.1;
const DYES_TO = LAST * 0.4;
const STILL_WIDTH = AT_REST[2] - AT_REST[0];
const WIDEST = Math.max(...MOMENTS.map(([, , l, , r]) => r - l));

export interface TurningDress {
  /** The finger is on it. */
  hold(): void;
  /** How far the finger went since then, in canvas widths; its sign is the way it turns. */
  turn(by: number): void;
  /** Let go at this speed, in canvas widths a second. */
  let_go(speed: number): void;
  /** One twirl by itself, into this colour. */
  twirl(colour?: string): void;
  free(): void;
}

export interface DressEvents {
  /** How wide the skirt stands: 0 hanging, 1 at its widest. */
  onFlare: (open: number) => void;
  /** A twirl by the finger is on its way, and it may come round in another colour. */
  nextColour: () => string;
  /** The twirl ended and it hangs still in this colour. */
  onRest: (colour: string) => void;
}

const VERTEX = `attribute vec2 p;varying vec2 at;void main(){at=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}`;

// `at` runs over the canvas; everything is looked up in the clip's pixels.
const FRAGMENT = `precision highp float;
varying vec2 at;
uniform sampler2D sheet,rest,soft;
uniform vec4 view,boxA,boxB;
uniform vec3 cellA,cellB;
uniform vec2 softA,softB;
uniform float blend,way,run;
uniform vec3 darkA,evenA,brightA,darkB,evenB,brightB,shade;
vec2 look(vec2 q,vec4 box,vec3 cell){
  vec2 u=(q-box.xy)/(box.zw-box.xy);
  if(u.x<0.||u.y<0.||u.x>1.||u.y>1.)return vec2(0.);
  if(cell.z<.5){vec4 c=texture2D(rest,u);return vec2(dot(c.rgb,vec3(.7192,.319,.319))-.0314*c.a,c.a);}
  vec2 t=1./vec2(${SHEET.w}.,${SHEET.h}.),k=cell.xy+(q-box.xy)*${(SHEET.scale).toFixed(4)}*t;
  vec4 c=.25*(texture2D(sheet,k+t*vec2(.7,.3))+texture2D(sheet,k+t*vec2(-.3,.7))+texture2D(sheet,k+t*vec2(-.7,-.3))+texture2D(sheet,k+t*vec2(.3,-.7)));
  return vec2(c.r,c.a);
}
float falls(vec2 q,vec2 cell){
  vec2 u=clamp(q/vec2(${CLIP.w}.,${CLIP.h}.),.02,.98);
  return texture2D(soft,(cell+u)*vec2(${SOFT.cell[0]}.,${SOFT.cell[1]}.)/vec2(${SOFT.w}.,${SOFT.h}.)).r;
}
${DYED}
void main(){
  vec2 q=view.xy+at*view.zw;
  vec2 m=vec2(way<0.?${(AT_REST[0] + AT_REST[2]).toFixed(1)}-q.x:q.x,q.y);
  vec2 A=look(m,boxA,cellA),B=look(m,boxB,cellB);
  float a=mix(A.y,B.y,blend);
  float l=clamp(mix(A.x,B.x,blend)/max(a,.004),0.,1.);
  float down=(q.y-${AT_REST[1]}.)/${AT_REST[3] - AT_REST[1]}.;
  float dye=smoothstep(0.,.22,run*1.3-down-.04*sin(q.x*.05));
  vec3 c=mix(dyed(l,darkA,evenA,brightA),dyed(l,darkB,evenB,brightB),dye);
  vec2 w=vec2(q.x-92.,q.y-18.);w.x=way<0.?${(AT_REST[0] + AT_REST[2]).toFixed(1)}-w.x:w.x;
  float s=mix(falls(w,softA),falls(w,softB),blend)*.74*(1.-smoothstep(560.,650.,q.y));
  vec2 f=vec2(m.x-10.*way,654.-(q.y-650.)*5.);
  float g=q.y>612.?mix(falls(f,softA),falls(f,softB),blend)*.85*smoothstep(612.,652.,q.y)*(1.-smoothstep(676.,708.,q.y)):0.;
  s=max(s,g)*smoothstep(0.,.05,at.x)*smoothstep(1.,.86,at.x);
  gl_FragColor=vec4(c*a+shade*s*(1.-a),a+s*(1.-a));
}`;

async function photo(src: string): Promise<TexImageSource> {
  if (typeof createImageBitmap === "function") {
    const reply = await fetch(src);
    if (!reply.ok) throw new Error(`${src}: ${reply.status}`);
    return createImageBitmap(await reply.blob(), { premultiplyAlpha: "premultiply" });
  }
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}

function program(gl: WebGLRenderingContext): WebGLProgram | null {
  const made = gl.createProgram();
  if (!made) return null;
  for (const [kind, code] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const s = gl.createShader(kind);
    if (!s) return null;
    gl.shaderSource(s, code);
    gl.compileShader(s);
    gl.attachShader(made, s);
  }
  gl.linkProgram(made);
  return gl.getProgramParameter(made, gl.LINK_STATUS) ? made : null;
}

/** Null when the phone cannot draw it: the still photo stays. */
export async function turningDress(
  canvas: HTMLCanvasElement,
  photos: { sheet: string; rest: string; soft: string },
  look: { colour: string; onWhite: string; shade: string },
  events: DressEvents,
): Promise<TurningDress | null> {
  const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return null;
  const drawn = program(gl);
  if (!drawn || gl.getParameter(gl.MAX_TEXTURE_SIZE) < SHEET.w) return null;
  const [sheet, rest, soft] = await Promise.all([photo(photos.sheet), photo(photos.rest), photo(photos.soft)]);
  if (gl.isContextLost()) return null;

  gl.useProgram(drawn);
  const at = (name: string) => gl.getUniformLocation(drawn, name);
  const spot = gl.getAttribLocation(drawn, "p");
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(spot);
  gl.vertexAttribPointer(spot, 2, gl.FLOAT, false, 0, 0);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  [sheet, rest, soft].forEach((source, i) => {
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    // The sheet is grey: two channels are half the memory of four.
    const kind = i === 0 ? gl.LUMINANCE_ALPHA : gl.RGBA;
    gl.texImage2D(gl.TEXTURE_2D, 0, kind, kind, gl.UNSIGNED_BYTE, source);
    for (const [k, v] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ])
      gl.texParameteri(gl.TEXTURE_2D, k, v);
    if (typeof ImageBitmap !== "undefined" && source instanceof ImageBitmap) source.close();
  });
  gl.uniform1i(at("sheet"), 0);
  gl.uniform1i(at("rest"), 1);
  gl.uniform1i(at("soft"), 2);
  gl.uniform4f(at("view"), VIEW.left, VIEW.top, VIEW.w, VIEW.h);
  gl.uniform3f(at("shade"), ...rgbOf(look.shade));

  const spots = Object.fromEntries(
    ["boxA", "boxB", "cellA", "cellB", "softA", "softB", "blend", "way", "run", "darkA", "evenA", "brightA", "darkB", "evenB", "brightB"].map((n) => [n, at(n)]),
  );
  const paint = (side: "A" | "B", d: Dye) => {
    gl.uniform3f(spots[`dark${side}`], ...d.dark);
    gl.uniform3f(spots[`even${side}`], ...d.even);
    gl.uniform3f(spots[`bright${side}`], ...d.bright);
  };
  /** Moment 0 and the one after the last are the still photo. */
  const show = (side: "A" | "B", i: number) => {
    const m = i > 0 && i < LAST ? MOMENTS[i - 1] : null;
    const cell = m ? i - 1 : MOMENTS.length;
    gl.uniform4f(spots[`box${side}`], ...(m ? ([m[2], m[3], m[4], m[5]] as const) : AT_REST));
    gl.uniform3f(spots[`cell${side}`], m ? m[0] / SHEET.w : 0, m ? m[1] / SHEET.h : 0, m ? 1 : 0);
    gl.uniform2f(spots[`soft${side}`], cell % SOFT.across, Math.floor(cell / SOFT.across));
  };

  let colour = look.colour;
  let next = look.colour;
  let place = 0;
  let speed = 0;
  let way = 1;
  let held: { from: number; to: number } | null = null;
  let frame = 0;
  let before = 0;
  /** Asked for while it was turning: once more when it lands, into this colour. */
  let after: { into?: string } | null = null;
  let freed = false;
  paint("A", dyeOf(colour, look.onWhite));
  paint("B", dyeOf(next, look.onWhite));

  const draw = () => {
    const i = Math.min(LAST - 1, Math.floor(place));
    show("A", i);
    show("B", i + 1);
    // Mostly one moment or the other: half of each reads as two dresses.
    const between = Math.min(1, Math.max(0, (place - i - 0.22) / 0.56));
    gl.uniform1f(spots.blend, between);
    gl.uniform1f(spots.way, way);
    gl.uniform1f(spots.run, next === colour ? 0 : Math.min(1, Math.max(0, (place - DYES_FROM) / (DYES_TO - DYES_FROM))));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const wide = (n: number) => (n > 0 && n < LAST ? MOMENTS[n - 1][4] - MOMENTS[n - 1][2] : STILL_WIDTH);
    const w = wide(i) + (wide(i + 1) - wide(i)) * (place - i);
    events.onFlare(Math.max(0, (w - STILL_WIDTH * 1.12) / (WIDEST - STILL_WIDTH * 1.12)));
  };

  const start = (into: string) => {
    next = into;
    paint("B", dyeOf(next, look.onWhite));
  };

  const settle = () => {
    colour = next;
    paint("A", dyeOf(colour, look.onWhite));
    place = 0;
    speed = 0;
  };

  const step = (now: number) => {
    frame = 0;
    if (freed) return;
    const dt = Math.min(0.05, (now - before) / 1000 || 0.016);
    before = now;
    if (held) {
      place += (held.to - place) * (1 - Math.exp(-dt * 16));
      if (Math.abs(held.to - place) < 0.01) place = held.to;
    } else {
      // Thrown hard it turns faster, and falls back to its own pace.
      speed += (PACE - speed) * (1 - Math.exp(-dt * 1.6));
      place += speed * dt;
      if (place >= LAST) {
        settle();
        draw();
        events.onRest(colour);
        const more = after;
        after = null;
        if (more) twirl(more.into);
        return;
      }
    }
    draw();
    if (!held || place !== held.to) wake();
  };
  const wake = () => {
    if (!frame && !freed) frame = requestAnimationFrame(step);
  };

  const twirl = (into?: string) => {
    if (place > 0) {
      after = { into };
      speed = Math.max(speed, PACE * 1.7);
      return;
    }
    start(into ?? events.nextColour());
    before = performance.now();
    place = 0.01;
    speed = PACE * 1.25;
    wake();
  };

  canvas.addEventListener("webglcontextlost", () => cancelAnimationFrame(frame), { once: true });
  draw();
  return {
    hold() {
      // Caught while it settles, it starts from the still again.
      if (place > LAST * 0.86) settle();
      if (place === 0) start(events.nextColour());
      held = { from: place, to: place };
      before = performance.now();
    },
    turn(by) {
      if (!held) return;
      if (held.from === 0 && place < 1 && by !== 0) way = by > 0 ? 1 : -1;
      const to = held.from + by * way * LAST * 0.5;
      held.to = Math.round(Math.min(Math.max(to, 0), Math.max(HELD_MOST, held.from)));
      wake();
    },
    let_go(fast) {
      if (!held) return;
      held = null;
      if (place < 0.4 && Math.abs(fast) < 0.2) {
        next = colour;
        place = 0;
        draw();
        return;
      }
      speed = Math.min(PACE * 2.6, Math.max(PACE, Math.abs(fast) * LAST * 0.5));
      before = performance.now();
      wake();
    },
    twirl,
    free() {
      freed = true;
      cancelAnimationFrame(frame);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
