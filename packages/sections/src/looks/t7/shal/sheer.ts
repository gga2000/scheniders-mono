// Cloths on a line in the sun, and a hand behind them. Pull the line and a
// cloth comes over the hand; where the line stands still, the hand goes along
// behind it. What a cloth lets through is the shop's own number for it.
//
// The page's own boxes say where everything stands: `[data-cloth]` for each
// cloth with its words, `[data-arm]` for the arm. So the drawing and the plain
// page under it are one.

import { DYED, dyeOf, lightness, rgbOf, type Dye, type Rgb } from "../dye";
import { layWhole, lettersOf, printed, program } from "../gl";
import { inkOn } from "./silk";

/** What white cloth turns in this wall's shade. */
const SHADE = "#a996c4";
/** The most cloths one line holds. */
export const MOST = 6;
/** Where the middle of the palm is, across the arm's picture. */
export const PALM = 0.519;

export interface Sheer {
  /** Brings this cloth and the hand together: on a phone the line moves, on a
   *  wide page, where every cloth is in view, the hand does. */
  go(i: number): void;
  /** A finger pulls this far sideways from where it came down, and lets go
   *  this fast. CSS pixels, and pixels a second. */
  pull(by: number): void;
  drop(speed: number): void;
  /** A mouse stands here, from the section's left edge. */
  point(x: number): void;
  /** The section changed its size. */
  fit(): void;
  free(): void;
}

export interface Cloth {
  hex: string;
  /** 0 lets nothing through, 1 nearly everything. */
  shows: number;
}

const VERTEX = `#version 300 es
in vec2 p;out vec2 at;void main(){at=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 at;
uniform sampler2D wall,arm,weave,words,line;
uniform vec2 room,photo,corner;
uniform vec4 reach,cloth;
uniform vec3 sway;
uniform float pitch,count,time,wind,rope,dots,crisp,said;
uniform float shows[${MOST}];
uniform vec3 dark[${MOST}],even[${MOST}],bright[${MOST}],inks[${MOST}];
out vec4 colour;
${DYED}
// The line gives a little under its cloths.
float sag(float x){float u=x/room.x*2.-1.;return (1.-u*u)*(3.+room.x*.008);}
vec3 stone(vec2 q,float haze){return textureLod(wall,(q-corner)/photo,haze).rgb;}
vec4 hand(vec2 q,float haze){
  vec2 u=(q-reach.xy)/reach.zw;
  u.x-=sway.z*pow(clamp(1.-u.y,0.,1.),1.7);
  if(u.x<0.||u.x>1.||u.y<0.)return vec4(0.);
  return textureLod(arm,u,haze);
}
// Across the cloth, down it, which one it is, and how far inside its edge;
// low is how far above its foot.
float low;
vec4 lies(vec2 q){
  float down=(q.y-cloth.y-sag(q.x))/cloth.w,d=clamp(down,0.,1.1);
  float hang=2.*sway.x*d*(1.-d)+sway.y*d*d;
  hang+=wind*cloth.z*.022*d*(sin(time*1.35+d*2.6+q.x*.006)+.5*sin(time*2.3+d*5.+q.x*.013));
  float x=q.x-hang-cloth.x,i=floor(x/pitch+.5),f=(x-i*pitch)/cloth.z+.5;
  f+=.006*sin(d*8.+i*2.4)*d;
  float foot=1.+.011*sin(f*9.4+i*2.1+wind*sin(time*1.1))+.006*sin(f*23.+i);
  low=(foot-down)*cloth.w;
  float inside=min(min(f,1.-f)*cloth.z,min(down*cloth.w+rope*.5,low));
  return vec4(f,down,i,i<0.||i>count-1.?-99.:inside);
}
float fold(vec2 u){return texture(weave,u).r;}
// The peg lies on its side in its picture.
vec4 peg(vec2 on){
  vec2 u=vec2(on.y/6.4+.5,on.x/1.19+.5);
  if(u.x<0.||u.x>1.||u.y<0.||u.y>1.)return vec4(0.);
  return texture(line,vec2(u.x*216./256.,(28.+u.y*40.)/70.));
}
void main(){
  vec2 q=at*room;
  vec4 c=lies(q);
  float hem=low/cloth.z,cover=clamp(c.w*dots+.5,0.,1.);
  int i=int(clamp(c.z,0.,count-1.));
  // Where the sun does not reach the wall, it does not reach the cloth.
  float sun=smoothstep(.5,.74,dot(stone(q,crisp+4.5),vec3(.299,.587,.114)));
  vec3 cool=mix(vec3(.7,.66,.86),vec3(1.),sun);

  // The wall with the shade of the arm, the line and the cloths on it.
  float armShade=hand(q-vec2(.2,.035)*reach.z,3.6).a*.62*mix(.35,1.,sun);
  vec2 fall=vec2(.05,.045)*cloth.z;
  vec4 s=lies(q-fall);
  float clothShade=smoothstep(-.05,.04,s.w/cloth.z)*(1.-.7*shows[int(clamp(s.z,0.,count-1.))])*.5*mix(.4,1.,sun);
  float ry=cloth.y+sag(q.x)-q.y;
  float lineShade=.3*sun*(1.-smoothstep(rope*.3,rope*1.1,abs(ry+fall.y*.8)));
  vec3 dim=mix(vec3(1.),vec3(.56,.47,.74),max(max(armShade,clothShade),lineShade));
  vec4 h=hand(q,0.);
  vec3 back=stone(q,0.)*dim;
  back=back*(1.-h.a)+h.rgb*cool*mix(vec3(1.),vec3(.62,.55,.76),clothShade*1.2);
  // The line itself, where nothing hangs over it.
  float along=(q.x-cloth.x)/rope*24./256.;
  float v=.5-ry/rope;
  if(v>0.&&v<1.){vec4 r=texture(line,vec2(1.-abs(1.-mod(along,2.)),v*24./70.));back=back*(1.-r.a)+r.rgb*cool;}

  vec3 seen=back;
  if(cover>0.){
    float lets=shows[i],odd=mod(c.z,2.);
    // Its folds, each cloth its own, leaning and breathing with it.
    vec2 u=vec2(mix(c.x,1.-c.x,odd)*.86+.07,.03+clamp(c.y,0.,1.)*.86);
    u.x+=wind*.012*sin(time*1.2+c.y*4.+c.z*1.9)*c.y+(sway.y/cloth.z)*.1*c.y*sin(c.x*9.);
    float l=fold(u);
    // The hand leans on the cloth from behind.
    float e=reach.z*.045;
    vec2 g=vec2(hand(q+vec2(e,0.),4.6).a-hand(q-vec2(e,0.),4.6).a,hand(q+vec2(0.,e),4.6).a-hand(q-vec2(0.,e),4.6).a);
    l+=dot(g,vec2(.5,.7))*.2;
    // Laid over the line: a round edge, then two layers, then one.
    float top=c.y*cloth.w/cloth.z;
    float flap=.13+.004*sin(c.x*14.+c.z);
    l+=.16*(1.-smoothstep(0.,.03,top))-.1*(1.-smoothstep(0.,.012,abs(top-flap-.008)));
    float two=1.-smoothstep(flap-.004,flap+.004,top);
    // The hem, turned up and stitched.
    l-=.12*(1.-smoothstep(.003,.01,abs(hem-.04)));
    two=max(two,1.-smoothstep(.036,.042,hem));
    l=clamp(l,0.,1.);
    float t=pow(lets,.8)*mix(.42,1.12,smoothstep(.15,.72,l))*(1.-.5*two);
    t=clamp(t,0.,.93);
    float haze=mix(3.4,1.1,lets);
    vec4 hb=hand(q,haze);
    vec3 far=stone(q,crisp+haze)*mix(vec3(1.),vec3(.6,.52,.76),armShade);
    far=far*(1.-hb.a)+hb.rgb*cool;
    vec3 own=dyed(l,dark[i],even[i],bright[i]);
    vec3 through=far*mix(vec3(1.),min(even[i]*1.3,vec3(1.)),.6)+own*.1;
    vec3 cloth_=mix(own,through,t);
    float lean=fold(u+vec2(.02,0.))-fold(u-vec2(.02,0.));
    float w=c.y/said;
    if(w>0.&&w<1.){
      float ink=texture(words,vec2(c.x+lean*.012,(float(i)+w)/count)).a;
      cloth_=mix(cloth_,inks[i]*(.72+.42*l),ink*.95);
    }
    seen=mix(back,cloth_*cool,cover);
  }
  // Two pegs hold every cloth.
  if(abs(ry)<rope*5.&&c.z>=0.&&c.z<count){
    float across=q.x-cloth.x-c.z*pitch;
    vec2 on=vec2(abs(across)-.37*cloth.z,-ry)/rope;
    if(across<0.)on.x=-on.x;
    if(c.w>0.)seen*=1.-.36*sun*peg(on-vec2(.55,.75)).a;
    vec4 near=peg(on);
    seen=seen*(1.-near.a)+near.rgb*cool;
  }
  colour=vec4(seen,1.);
}`;

const NAMES = ["room", "photo", "corner", "reach", "cloth", "sway", "pitch", "count", "time", "wind", "rope", "dots", "crisp", "said"] as const;
/** Seconds the air goes on moving after the last touch. */
const BREEZE = 9;

/** In the sun a fold never goes black: the wall throws its lilac into it, and
 *  onto the edges of a dark cloth. */
function sunned(hex: string): Dye {
  const dye = dyeOf(hex, SHADE);
  const wall = rgbOf(SHADE);
  const dark = Math.max(0, Math.min(1, 1.5 - lightness(dye.even) * 6));
  const each = (of: (i: 0 | 1 | 2) => number): Rgb => [of(0), of(1), of(2)];
  return {
    dark: each((i) => dye.even[i] * wall[i] * 0.72),
    even: dye.even,
    bright: each((i) => dye.bright[i] * (1 - dark) + (dye.even[i] + wall[i] * 0.3) * dark),
  };
}

const loaded = (src: string) => {
  const img = new window.Image();
  img.src = src;
  return img.decode().then(() => img);
};

/** Null when this phone cannot draw it: the plain page stays. */
export async function hangSheer(
  canvas: HTMLCanvasElement,
  options: {
    section: HTMLElement;
    photo: HTMLImageElement;
    cloths: readonly Cloth[];
    /** Their folder. */
    photos: string;
    /** The cloth the hand is behind first. */
    start: number;
    /** Nothing moves by itself. */
    calm: boolean;
    /** Another cloth is over the hand now. */
    onCloth: (i: number) => void;
    left: AbortSignal;
  },
): Promise<Sheer | null> {
  const { section, photo, cloths, photos, left } = options;
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false });
  if (!gl) return null;
  const drawn = program(gl, VERTEX, FRAGMENT);
  if (!drawn) return null;
  const boxes = [...section.querySelectorAll<HTMLElement>("[data-cloth]")];
  const armBox = section.querySelector<HTMLElement>("[data-arm]");
  if (boxes.length !== cloths.length || !armBox) return null;
  const [arm, weave, line] = await Promise.all([loaded(`${photos}/arm.webp`), loaded(`${photos}/weave.webp`), loaded(`${photos}/line.webp`), photo.decode(), lettersOf(boxes[0])]);
  if (left.aborted || gl.isContextLost()) return null;

  gl.useProgram(drawn);
  layWhole(gl, drawn);
  const at = Object.fromEntries(NAMES.map((n) => [n, gl.getUniformLocation(drawn, n)])) as Record<(typeof NAMES)[number], WebGLUniformLocation | null>;
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const sheet = (unit: number, name: string, from: TexImageSource | null) => {
    const made = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, made);
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, name === "words" || name === "line" ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR);
    gl.uniform1i(gl.getUniformLocation(drawn, name), unit);
    if (!from) return made;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, from);
    gl.generateMipmap(gl.TEXTURE_2D);
    return made;
  };
  const sheets = [sheet(0, "wall", null), sheet(1, "arm", arm), sheet(2, "weave", weave), sheet(3, "line", line), sheet(4, "words", null)];

  const dyes = cloths.map((c) => sunned(c.hex));
  const flat = (all: readonly Rgb[]) => new Float32Array(all.flatMap((c) => [...c]));
  gl.uniform1fv(gl.getUniformLocation(drawn, "shows"), new Float32Array(cloths.map((c) => c.shows)));
  gl.uniform3fv(gl.getUniformLocation(drawn, "dark"), flat(dyes.map((d) => d.dark)));
  gl.uniform3fv(gl.getUniformLocation(drawn, "even"), flat(dyes.map((d) => d.even)));
  gl.uniform3fv(gl.getUniformLocation(drawn, "bright"), flat(dyes.map((d) => d.bright)));
  gl.uniform3fv(gl.getUniformLocation(drawn, "inks"), flat(cloths.map((c) => rgbOf(inkOn(c.hex)))));
  gl.uniform1f(at.count, cloths.length);

  let room = section.getBoundingClientRect();
  let sent = "";
  /** Read off the page: the first cloth while the line stands at 0, and the way to the next. */
  let first = { x: 0, y: 0, wide: 1, long: 1 };
  let pitch = 1;
  let reach = { x: 0, y: 0, wide: 1, long: 1 };
  /** On a wide page every cloth is in view: the line stands, the hand moves. */
  let stands = false;
  const belt = { now: 0, to: 0, fast: 0, held: false };
  /** The middle and the foot of the cloths, which come after the line. */
  const lag = { mid: 0, midFast: 0, foot: 0, footFast: 0 };
  const palm = { now: 0, to: 0, fast: 0 };
  let over = options.start;
  /** Where the line, or the hand, was when a finger took hold. */
  let grip: number | null = null;
  let time = 0;
  let rest = options.calm ? BREEZE : 0;
  let air = 0;
  let frame = 0;
  let before = 0;
  let freed = false;
  /** Dots to a pixel, fewer once this phone has shown it cannot keep up. */
  let fine = 2;
  let slow = 0;

  const draw = () => {
    const shift = -belt.now * pitch;
    gl.uniform4f(at.cloth, first.x + shift, first.y, first.wide, first.long);
    gl.uniform4f(at.reach, palm.now - reach.wide * PALM, reach.y, reach.wide, reach.long);
    const most = first.wide * 0.45;
    const held = (v: number) => Math.max(-most, Math.min(most, v));
    gl.uniform3f(at.sway, held(lag.mid - shift), held(lag.foot - shift), Math.max(-0.3, Math.min(0.3, palm.fast / reach.wide / 26)) + 0.012 * Math.sin(time * 1.7));
    gl.uniform1f(at.time, time);
    gl.uniform1f(at.wind, air);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const step = (now: number) => {
    frame = 0;
    if (freed) return;
    const took = (now - before) / 1000 || 0.016;
    let dt = Math.min(0.05, took);
    before = now;
    slow = took > 0.045 ? slow + 1 : 0;
    if (slow > 10 && fine > 1) {
      fine *= 0.7;
      slow = 0;
      sized();
    }
    time += dt;
    rest += dt;
    air += ((rest < BREEZE ? 1 : 0) - air) * Math.min(1, dt * 1.4);
    for (; dt > 0; dt -= 1 / 180) {
      const t = Math.min(dt, 1 / 180);
      if (belt.held) belt.now += (belt.to - belt.now) * Math.min(1, t * 42);
      else {
        belt.fast += ((belt.to - belt.now) * 74 - belt.fast * 13.5) * t;
        belt.now += belt.fast * t;
      }
      const shift = -belt.now * pitch;
      lag.midFast += ((shift - lag.mid) * 190 - lag.midFast * 13) * t;
      lag.mid += lag.midFast * t;
      lag.footFast += ((lag.mid - lag.foot) * 120 - lag.footFast * 7.5) * t;
      lag.foot += lag.footFast * t;
      palm.fast += ((palm.to - palm.now) * 60 - palm.fast * 14) * t;
      palm.now += palm.fast * t;
    }
    draw();
    const here = Math.max(0, Math.min(cloths.length - 1, Math.round((palm.now - first.x) / pitch + belt.now)));
    if (here !== over) options.onCloth((over = here));
    const still = !belt.held && rest >= BREEZE && air < 0.01 && Math.abs(belt.to - belt.now) < 0.001 && Math.abs(lag.foot + belt.now * pitch) < 0.3 && Math.abs(palm.to - palm.now) < 0.3;
    if (!still) wake();
  };
  const wake = () => {
    if (!frame && !freed) frame = requestAnimationFrame(step);
  };
  const stir = () => {
    if (!frame) before = performance.now();
    if (!options.calm) rest = 0;
    wake();
  };

  const sized = () => {
    const dots = Math.min(fine, window.devicePixelRatio || 1);
    canvas.width = Math.round(room.width * dots);
    canvas.height = Math.round(room.height * dots);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform1f(at.dots, dots);
  };

  const fit = () => {
    room = section.getBoundingClientRect();
    // A page kept out of sight, such as the one just left, has no room to draw in.
    if (!room.width) return;
    const dots = Math.min(2, window.devicePixelRatio || 1);
    sized();
    if (sent !== photo.currentSrc) {
      gl.activeTexture(gl.TEXTURE0);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, photo);
      gl.generateMipmap(gl.TEXTURE_2D);
      sent = photo.currentSrc;
    }
    // The page keeps every cloth's box where the line's first place puts it.
    const spots = boxes.map((b) => ({ x: b.offsetLeft + b.offsetWidth / 2, y: b.offsetTop, wide: b.offsetWidth, long: b.offsetHeight }));
    first = spots[0];
    pitch = spots.length > 1 ? spots[1].x - spots[0].x : first.wide * 1.2;
    reach = { x: armBox.offsetLeft + armBox.offsetWidth * PALM, y: armBox.offsetTop, wide: armBox.offsetWidth, long: armBox.offsetHeight };
    // The cloth that was with the hand stays with it.
    stands = window.matchMedia("(min-width:1024px)").matches;
    belt.now = belt.to = stands ? 0 : over;
    palm.now = palm.to = stands ? first.x + over * pitch : reach.x;
    belt.fast = palm.fast = 0;
    belt.held = false;
    grip = null;
    lag.mid = lag.foot = -belt.now * pitch;
    lag.midFast = lag.footFast = 0;

    // Every cloth's words on one sheet, as deep as the lowest of them.
    const deep = Math.min(first.long, 6 + Math.max(...boxes.flatMap((b) => [...b.querySelectorAll<HTMLElement>("[data-line]")].map((l) => l.offsetTop + l.offsetHeight))));
    gl.uniform1f(at.said, deep / first.long);
    const page = document.createElement("canvas");
    page.width = Math.round(first.wide * dots);
    page.height = Math.round(deep * dots) * boxes.length;
    const ctx = page.getContext("2d");
    boxes.forEach((b, i) => {
      const box = b.getBoundingClientRect();
      ctx?.drawImage(printed(b, new DOMRect(box.x, box.y, box.width, deep), dots), 0, (page.height / boxes.length) * i);
    });
    gl.activeTexture(gl.TEXTURE4);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, page);

    // The wall lies on the section the way the page lays its photo there.
    const shape = photo.naturalWidth / photo.naturalHeight;
    const w = Math.max(room.width, room.height * shape);
    gl.uniform2f(at.room, room.width, room.height);
    gl.uniform2f(at.photo, w, w / shape);
    gl.uniform2f(at.corner, (room.width - w) / 2, (room.height - w / shape) / 2);
    gl.uniform1f(at.crisp, Math.max(0, Math.log2(photo.naturalWidth / w)));
    gl.uniform1f(at.pitch, pitch);
    gl.uniform1f(at.rope, stands ? 10 : 8);
    draw();
  };

  canvas.addEventListener("webglcontextlost", () => cancelAnimationFrame(frame), { once: true });
  fit();
  const last = cloths.length - 1;
  const within = (v: number) => Math.max(0, Math.min(last, v));
  if (!options.calm) {
    // The hand waits bare, and the first cloth is on its way.
    if (stands) palm.now = palm.to = first.x - pitch * 0.62;
    else belt.now = belt.to = options.start - 0.94;
    lag.mid = lag.foot = -belt.now * pitch;
    draw();
  }
  return {
    go(i) {
      if (stands) palm.to = first.x + within(i) * pitch;
      else belt.to = within(i);
      stir();
    },
    pull(by) {
      grip ??= stands ? palm.now : belt.now;
      if (stands) palm.to = grip + by;
      else {
        // Past the last cloth the line gives only a little.
        const to = grip - by / pitch;
        belt.to = within(to) + (to - within(to)) * 0.3;
        belt.held = true;
      }
      stir();
    },
    drop(speed) {
      grip = null;
      if (stands) return;
      belt.held = false;
      belt.fast = -speed / pitch;
      belt.to = within(Math.round(belt.now + belt.fast * 0.2));
      stir();
    },
    point(x) {
      if (stands) palm.to = x;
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
