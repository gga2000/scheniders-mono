// Silk that answers a finger. A photo of satin is laid over a net of points
// (see ./cloth): pull it and the folds bend, gather and spring back. The
// title is dyed into it and rides on its folds, and a new colour runs out
// through the cloth from the place it was touched.

import { DYED, dyeOf, lightness, rgbOf, type Dye } from "../dye";
import { lettersOf, printed, program } from "../gl";
import { cloth, type Cloth, type Hold } from "./cloth";

/** The colour the silk was photographed in. In it, the photo shows as it is. */
export const OWN = "#a98bd0";
/** The title is dyed in one of these, whichever stands out. */
export const DEEP = "#2b0c4d";
export const PALE = "#fbf7ff";
/** How the photo itself goes from its deepest fold to its brightest edge. */
const OWN_DYE: Dye = { dark: [0.17, 0.08, 0.34], even: [0.66, 0.55, 0.82], bright: [0.95, 0.88, 0.99] };
/** What white cloth turns in this room's shade. */
const SHADE = "#b3a2c2";

/** The title on a cloth of this colour. */
export const inkOn = (hex: string) => (lightness(rgbOf(hex)) > 0.42 ? DEEP : PALE);

/** The two ends of the top, where the shop's name and its menu lie. */
export type End = "left" | "right";

export interface Silk {
  /** A finger comes down here, goes there, and leaves. CSS pixels of the section. */
  press(x: number, y: number): void;
  pull(x: number, y: number): void;
  leave(): void;
  /** A mouse passes over it: from here, this fast. */
  pass(x: number, y: number, vx: number, vy: number): void;
  /** This colour runs out from here. */
  dye(hex: string, x: number, y: number): void;
  /** The section changed its size, or its words. */
  fit(): void;
  free(): void;
}

const VERTEX = `#version 300 es
layout(location=0) in vec2 still;
layout(location=1) in vec3 moved;
uniform vec2 room;
out vec2 q;
out float lit;
void main(){
  q=still;
  lit=moved.z;
  vec2 p=(still+moved.xy)/room*2.-1.;
  // What is pulled further lies on top.
  gl_Position=vec4(p.x,-p.y,-min(length(moved.xy)/500.,.98),1.);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 q;
in float lit;
uniform sampler2D silk,word;
uniform vec2 room,photo,corner,grip,way;
uniform vec4 run;
uniform float strain,wide,haze,step_,taut_;
uniform vec3 darkA,evenA,brightA,darkB,evenB,brightB,inkDarkA,inkEvenA,inkBrightA,inkDarkB,inkEvenB,inkBrightB;
uniform vec2 own;
out vec4 colour;
const vec3 EYE=vec3(.299,.587,.114);
${DYED}
vec2 place(vec2 p){vec2 u=(p-corner)/photo;return 1.-abs(1.-mod(u,2.));}
float soft(vec2 p){return dot(textureLod(silk,place(p),haze).rgb,EYE);}
// Pulled taut along the top, where the shop's name and menu lie on it: the
// folds there stay shallow, light under dark words and dark under light ones.
float level(float l,vec3 ink){
  float even=dot(ink,EYE)>.5?.5:.7;
  return mix(l,even+.24*(l-even),.94*(1.-smoothstep(taut_*.72,taut_*1.75,q.y)));
}
void main(){
  vec3 seen=texture(silk,place(q)).rgb;
  float still_=clamp((dot(seen,EYE)-.1)/.82,0.,1.),l=still_;
  // Creases run to the finger from the cloth it pulls taut, and the slack
  // in front of it gathers in arcs.
  vec2 v=q-grip;
  float r=length(v)+.001,far=r/wide,with_=dot(v/r,way);
  float taut=smoothstep(.35,-.8,with_)*smoothstep(.25,.8,far)*exp(-far*.75);
  float slack=smoothstep(.1,.9,with_)*smoothstep(.5,1.,far)*exp(-far*1.15);
  float turn=atan(v.y,v.x);
  vec2 across=vec2(-v.y,v.x)/r;
  float rays=.62*sin(turn*7.+2.6*sin(turn*2.+.7)+far*.5)+.38*sin(turn*17.+2.*sin(turn*5.)-far*.4);
  float folds=taut*rays*dot(across,vec2(-.55,-.8))*1.5;
  folds+=slack*sin(far*6.-.9*sin(turn*3.+.5))*dot(v/r,vec2(-.55,-.8))*1.5;
  float light=lit/(.85+.95*abs(lit))+folds*strain;
  l=clamp(l*(1.+.62*min(light,0.))+max(light,0.)*(.1+.42*l),0.,1.);
  // The word rides on the photographed folds.
  vec2 lean=vec2(soft(q+vec2(step_,0.))-soft(q-vec2(step_,0.)),soft(q+vec2(0.,step_))-soft(q-vec2(0.,step_)));
  float ink=texture(word,(q+lean*step_*1.35)/room).a;
  // The colour creeps along the folds, wet at its edge.
  vec2 z=q/run.w;
  float d=distance(q,run.xy)+run.w*((soft(q)-.55)*1.7+.1*sin(z.x*3.1+z.y*1.3)*sin(z.y*3.7-z.x));
  float dyed_=run.z<=0.?0.:smoothstep(run.z,run.z-run.w*.55,d);
  float wet=run.z<=0.?0.:smoothstep(run.z+run.w*.05,run.z-run.w*.12,d)*smoothstep(run.z-run.w*1.1,run.z-run.w*.2,d);
  l*=1.-.22*wet;
  // In its own colour the photo shows as it is; only what moved is dyed.
  float la=level(l,inkEvenA),lb=level(l,inkEvenB);
  vec3 a=dyed(la,darkA,evenA,brightA),b=dyed(lb,darkB,evenB,brightB);
  a+=own.x*(seen-dyed(still_,darkA,evenA,brightA));
  b+=own.y*(seen-dyed(still_,darkB,evenB,brightB));
  a=mix(a,dyed(l,inkDarkA,inkEvenA,inkBrightA),ink);
  b=mix(b,dyed(l,inkDarkB,inkEvenB,inkBrightB),ink);
  colour=vec4(clamp(mix(a,b,dyed_),0.,1.),1.);
}`;

/** Null when the phone cannot draw it: the photo and the words stay. */
export async function movingSilk(
  canvas: HTMLCanvasElement,
  { section, photo, title, hex, onTop, left }: { section: HTMLElement; photo: HTMLImageElement; title: HTMLElement; hex: string; onTop: (end: End, hex: string) => void; left: AbortSignal },
): Promise<Silk | null> {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: true, depth: true });
  if (!gl) return null;
  const drawn = program(gl, VERTEX, FRAGMENT);
  if (!drawn) return null;
  await Promise.all([photo.decode(), lettersOf(title)]);
  if (left.aborted || gl.isContextLost()) return null;

  gl.useProgram(drawn);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  const names = ["room", "photo", "corner", "grip", "way", "run", "strain", "wide", "haze", "step_", "taut_", "own"] as const;
  const at = Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(drawn, n)])) as Record<(typeof names)[number], WebGLUniformLocation | null>;
  const sheets = (["silk", "word"] as const).map((name, i) => {
    const made = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, made);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, name === "silk" ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(gl.getUniformLocation(drawn, name), i);
    return made;
  });
  const [stillAt, movedAt, order] = [gl.createBuffer(), gl.createBuffer(), gl.createBuffer()];

  const pour = (side: "A" | "B", colour: string) => {
    const set = (name: string, d: Dye) => {
      for (const part of ["dark", "even", "bright"] as const) {
        const full = name ? `ink${part[0].toUpperCase()}${part.slice(1)}${side}` : `${part}${side}`;
        gl.uniform3f(gl.getUniformLocation(drawn, full), ...d[part]);
      }
    };
    set("", colour === OWN ? OWN_DYE : dyeOf(colour, SHADE));
    set("ink", dyeOf(inkOn(colour), SHADE));
  };

  let net: Cloth = cloth(1, 1);
  let room = section.getBoundingClientRect();
  let sent = "";
  let colour = hex;
  /** The colour on its way: from where, and how far it has come, 0 to 1. */
  let coming: { hex: string; x: number; y: number; far: number; most: number; ends: [End, number][] } | null = null;
  let next: { hex: string; x: number; y: number } | null = null;
  let finger: Hold | null = null;
  /** What the last pull was, for the creases that die down after it. */
  let last = { x: 0, y: 0 };
  let frame = 0;
  let before = 0;
  let freed = false;

  const draw = () => {
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.bindBuffer(gl.ARRAY_BUFFER, movedAt);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, net.moved);
    // The creases follow what the cloth under the grip really does.
    const [dx, dy] = net.at(last.x, last.y);
    const pulled = Math.hypot(dx, dy);
    gl.uniform2f(at.grip, last.x, last.y);
    if (pulled > 0.5) gl.uniform2f(at.way, dx / pulled, dy / pulled);
    gl.uniform1f(at.strain, Math.min(1, pulled / (net.grip * 1.5)));
    gl.uniform4f(at.run, coming?.x ?? 0, coming?.y ?? 0, coming ? coming.most * coming.far : 0, Math.min(room.width, room.height) * 0.22);
    gl.uniform2f(at.own, colour === OWN ? 1 : 0, coming?.hex === OWN ? 1 : 0);
    gl.drawElements(gl.TRIANGLES, (net.cols - 1) * (net.rows - 1) * 6, gl.UNSIGNED_SHORT, 0);
  };

  const start = (to: { hex: string; x: number; y: number }) => {
    const most = Math.max(...[0, room.width].flatMap((x) => [0, room.height].map((y) => Math.hypot(x - to.x, y - to.y)))) + Math.min(room.width, room.height) * 0.6;
    const reaches = (share: number) => (Math.hypot(room.width * share - to.x, to.y - 48) + Math.min(room.width, room.height) * 0.07) / most;
    coming = { ...to, far: 0, most, ends: [["left", reaches(0.18)], ["right", reaches(0.82)]] };
    pour("B", to.hex);
  };

  const step = (now: number) => {
    frame = 0;
    if (freed) return;
    const dt = Math.min(0.05, (now - before) / 1000 || 0.016);
    before = now;
    const alive = net.step(dt);
    if (coming) {
      // It runs fast at first and slower as it spreads; one more waiting hurries it.
      const was = coming.far;
      coming.far += dt * (next ? 2.6 : 0.95) * (1.12 - was * 0.62);
      for (const [end, at_] of coming.ends) if (was < at_ && coming.far >= at_) onTop(end, coming.hex);
      if (coming.far >= 1) {
        colour = coming.hex;
        pour("A", colour);
        coming = null;
        if (next) start(next);
        next = null;
      }
    }
    draw();
    if (alive || coming) wake();
  };
  const wake = () => {
    if (frame || freed) return;
    frame = requestAnimationFrame(step);
  };
  const stir = () => {
    if (!frame) before = performance.now();
    wake();
  };

  const fit = () => {
    room = section.getBoundingClientRect();
    if (!room.width) return;
    const dots = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(room.width * dots);
    canvas.height = Math.round(room.height * dots);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    if (sent !== photo.currentSrc) {
      gl.activeTexture(gl.TEXTURE0);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, photo);
      gl.generateMipmap(gl.TEXTURE_2D);
      sent = photo.currentSrc;
    }
    gl.activeTexture(gl.TEXTURE1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, printed(title, room, dots));
    net = cloth(room.width, room.height);
    finger = null;
    gl.bindBuffer(gl.ARRAY_BUFFER, stillAt);
    gl.bufferData(gl.ARRAY_BUFFER, net.still, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, movedAt);
    gl.bufferData(gl.ARRAY_BUFFER, net.moved, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, order);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, corners(net.cols, net.rows), gl.STATIC_DRAW);
    // Laid over the section the way the page lays the photo under it.
    const shape = photo.naturalWidth / photo.naturalHeight;
    const w = Math.max(room.width, room.height * shape);
    gl.uniform2f(at.room, room.width, room.height);
    gl.uniform2f(at.photo, w, w / shape);
    const [across, down] = getComputedStyle(photo).objectPosition.split(" ").map((n) => parseFloat(n) / 100);
    gl.uniform2f(at.corner, (room.width - w) * across, (room.height - w / shape) * down);
    gl.uniform1f(at.wide, net.grip);
    // Folds are read through a haze this many pixels wide.
    const haze = Math.min(26, Math.max(11, Math.min(room.width, room.height) * 0.032));
    gl.uniform1f(at.step_, haze);
    gl.uniform1f(at.taut_, room.width < 1024 ? 72 : 112);
    gl.uniform1f(at.haze, Math.log2((haze * photo.naturalWidth) / w));
    gl.uniform2f(at.way, 1, 0);
    draw();
  };

  canvas.addEventListener("webglcontextlost", () => cancelAnimationFrame(frame), { once: true });
  pour("A", colour);
  pour("B", colour);
  fit();
  const most = () => Math.min(room.width, room.height) * 0.4;
  return {
    press(x, y) {
      const from = net.under(x, y);
      finger = { x: from.x, y: from.y, dx: x - from.x, dy: y - from.y, press: 1 };
      net.hold = finger;
      last = { x: from.x, y: from.y };
      stir();
    },
    pull(x, y) {
      if (!finger) return;
      finger.dx = x - finger.x;
      finger.dy = y - finger.y;
      // Pulled too far, it slips through the fingers.
      const over = Math.hypot(finger.dx, finger.dy) / most();
      if (over > 1) {
        finger.x += finger.dx * (1 - 1 / over);
        finger.y += finger.dy * (1 - 1 / over);
        finger.dx /= over;
        finger.dy /= over;
      }
      last = { x: finger.x, y: finger.y };
      stir();
    },
    leave() {
      finger = null;
      net.hold = null;
      stir();
    },
    pass(x, y, vx, vy) {
      const fast = Math.min(1, 900 / (Math.hypot(vx, vy) || 1));
      net.push(x, y, vx * fast * 0.16, vy * fast * 0.16, net.grip * 1.2);
      stir();
    },
    dye(to, x, y) {
      if (coming) next = to === coming.hex ? null : { hex: to, x, y };
      else if (to !== colour) start({ hex: to, x, y });
      stir();
    },
    fit,
    free() {
      freed = true;
      cancelAnimationFrame(frame);
      sheets.forEach((t) => gl.deleteTexture(t));
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}

/** The net's squares as pairs of triangles. */
function corners(cols: number, rows: number): Uint16Array {
  const out = new Uint16Array((cols - 1) * (rows - 1) * 6);
  let k = 0;
  for (let j = 0; j < rows - 1; j++)
    for (let i = 0; i < cols - 1; i++) {
      const a = j * cols + i;
      out.set([a, a + 1, a + cols, a + 1, a + cols + 1, a + cols], k);
      k += 6;
    }
  return out;
}
