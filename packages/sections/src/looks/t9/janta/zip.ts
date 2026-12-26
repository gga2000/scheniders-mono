// A real zip down the middle of a sheet of leather. One photograph of its left
// side (leather, stitches, tape and brass teeth) is laid down the page; the
// right side is the same one turned over, half a tooth lower, so the teeth
// lock into each other. Above the slider both sides bend away and show what is
// in the bag. The word is pressed into the leather and tears apart with it.

import { corners, drawWhole, FRAGMENT, noise, openGl, photo, program, texture, WHOLE, type Gl } from "../gl";

export interface ZipPlan {
  /** Stage in css pixels. */
  w: number;
  h: number;
  /** Where the zip runs, across. */
  x: number;
  /** One photo of the strip: its width on the page, and how it is cut. */
  strip: number;
  /** How far each side opens at most, and how soon. */
  opens: number;
  soon: number;
  /** Of the word pressed into the leather. */
  ink: string;
}

/** The word in its two halves, where the page itself has written them. */
export interface PressedWord {
  right: string;
  left: string;
  rtl: boolean;
  /** Letter size, the middle of their line down the stage, and how far each
   *  half stays from the zip. */
  size: number;
  middle: number;
  hole: number;
}

/** Facts of the strip photo, in parts of its width: the tape and teeth are the
 *  last bit, the teeth's middle line sits `lock` before the edge. */
export interface Strip {
  picture: HTMLImageElement;
  /** Height over width of the photo; it repeats. */
  ratio: number;
  /** Teeth down one photo. */
  teeth: number;
  tape: number;
  lock: number;
}

export interface Zip {
  /** Where the slider is (css pixels from the top) and how wide it is opened, 0 to 1. */
  at(y: number, wide: number): void;
  say(word: PressedWord): void;
  free(): void;
}

const LEATHER = `${FRAGMENT}
in vec2 v;
uniform sampler2D u_strip;uniform sampler2D u_word;uniform sampler2D u_noise;
uniform vec2 u_size;uniform vec4 u_zip;uniform vec4 u_open;uniform vec4 u_cut;uniform vec4 u_word_at;uniform vec3 u_ink;
// How far one side has moved from the middle, and how steeply, at this height.
// Far from the teeth the leather bends softly, some way below the slider too.
vec2 gap(float y,float soft){
  float t=u_open.x-y,k=1.;
  float w=max(u_zip.y*.012,soft);
  float s=t/w;
  if(s>30.)k=1.;else{float e=exp(s);t=w*log(1.+e);k=e/(1.+e);}
  float e=exp(-t/u_open.z);
  return vec2(u_open.y*(1.-e),-u_open.y*e/u_open.z*k);
}
vec4 cloth(vec2 q,float turn,out float inside){
  // q.x: 0 at the teeth's lock line, below 0 into the leather. q.y: down the zip.
  float u=1.-u_cut.y+q.x/u_zip.y;
  float v=(q.y+turn*u_zip.y*u_cut.x*.5/u_cut.z)/(u_zip.y*u_cut.x);
  inside=u;
  // Past the photo's own edge the leather goes on, turned over and over.
  float un=u;
  if(u<.03){un=.03+.55*abs(mod((u-.03)/.55+1.,2.)-1.);v+=.37*floor((u-.03)/1.1);}
  if(u>1.)return vec4(0.);
  return textureGrad(u_strip,vec2(un,v),vec2(dFdx(q.x),dFdy(q.x))/u_zip.y,vec2(dFdx(q.y),dFdy(q.y))/(u_zip.y*u_cut.x));
}
vec4 flap(vec2 p,float side){
  float X=(p.x-u_zip.x)*side;
  float y=p.y;
  vec2 tight=gap(y,0.);
  float into=max(0.,-(X+tight.x)-u_zip.y*u_cut.w*.55);
  vec2 k=gap(y,min(into*.45,u_zip.y*.34));
  vec2 q=vec2(X+k.x,y);
  // The tape turns with its edge, so the teeth stand square to it.
  float y0=y;
  for(int i=0;i<3;i++){vec2 c=gap(y0,0.);vec2 d=vec2(X+c.x,y-y0),T=vec2(-c.y,1.);y0+=dot(d,T)/dot(T,T);}
  vec2 c0=gap(y0,0.),T=normalize(vec2(-c0.y,1.));
  float n=dot(vec2(X+c0.x,y-y0),vec2(T.y,-T.x));
  float near=smoothstep(-u_zip.y*u_cut.w*.92,-u_zip.y*u_cut.w*.42,n);
  q=vec2(mix(q.x,n,near),mix(q.y,y0,near));
  float u;
  vec4 c=cloth(q,side<0.?1.:0.,u);
  if(c.a<.004)return vec4(0.);
  c.rgb/=max(c.a,.004);
  // The word, pressed in: dark, with the light catching its lower edge.
  float lea=smoothstep(1.-u_cut.w-.012,1.-u_cut.w-.03,u);
  vec2 at=vec2(u_zip.x+q.x*side,q.y);
  vec2 w=(at-u_word_at.xy)/u_word_at.zw;
  vec2 e=vec2(-.9,-1.3)*u_open.w/u_word_at.zw;
  float ink=texture(u_word,w).a,up=texture(u_word,w+e).a;
  float in_box=step(0.,w.x)*step(w.x,1.)*step(0.,w.y)*step(w.y,1.)*lea;
  ink*=in_box;
  vec3 pressed=u_ink*(.72+.5*dot(c.rgb,vec3(.33)));
  c.rgb=mix(c.rgb,pressed,ink*.96);
  c.rgb+=in_box*(1.-ink)*clamp(up-ink,0.,1.)*.22;
  c.rgb*=1.-in_box*ink*clamp(1.-up,0.,1.)*.45;
  // The sun comes from the left and high; a side that bends up turns to or from it.
  float bend=clamp(-k.y,0.,1.)*exp(-max(0.,-q.x)/(u_zip.y*.20));
  vec3 sun=mix(vec3(1.07,1.06,1.),vec3(.93,.83,.62),smoothstep(-.05,1.05,p.x/u_size.x+(p.y/u_size.y-.5)*.12));
  float cloud=texture(u_noise,p/u_size.y*.018).r;
  sun*=.96+cloud*.08;
  sun*=side>0.?1.-bend*.42:1.+bend*.16;
  float open=smoothstep(0.,u_zip.y*.10,k.x);
  sun*=1.-open*.10*smoothstep(-u_zip.y*.5,0.,q.x);
  return vec4(min(vec3(1.),c.rgb*sun),c.a);
}
void main(){
  vec2 p=v*u_size;
  vec2 g=gap(p.y,0.);
  vec4 L=flap(p,1.),R=flap(p,-1.);
  // Inside the bag it is darker by the edges, most under the left side.
  float X=p.x-u_zip.x;
  float l=X+g.x,r=g.x-X;
  float in_gap=smoothstep(u_zip.y*.02,u_zip.y*.05,g.x);
  float shade=in_gap*((.74*exp(-max(0.,l)/(u_zip.y*.13))+.30*exp(-max(0.,r)/(u_zip.y*.05)))+.35*exp(-max(0.,u_open.x-p.y)/(u_zip.y*.16)));
  vec4 c=vec4(0.,0.,0.,clamp(shade,0.,.86));
  // Where the teeth lock there is dark metal behind them, never the photo.
  c=mix(c,vec4(.16,.10,.02,1.),(1.-smoothstep(u_zip.y*.014,u_zip.y*.03,g.x))*(1.-smoothstep(u_zip.y*.05,u_zip.y*.07,abs(X))));
  c=vec4(R.rgb*R.a,R.a)+c*(1.-R.a);
  c=vec4(L.rgb*L.a,L.a)+c*(1.-L.a);
  o=c;
}`;

/** Where to cut a word for the zip to run through it, as [right half, left
 *  half]: between two words, else over the stroke that joins two Arabic
 *  letters, so both halves keep their joined shapes. */
const ENDS_A_JOIN = /[اأإآدذرزژڕوۆؤىةءە\s]/;
const ARABIC = /[\u0620-\u06d5]/;
const JOINER = "\u200d";
const long = (text: string) => text.replace(JOINER, "").length;

export function halves(text: string): { right: string; left: string; rtl: boolean } {
  const letters = [...text.trim().replace(/\s+/g, " ")];
  const cut = (at: number): { first: string; last: string; kind: "space" | "join" | "plain" } => {
    const [before = "", after = ""] = [letters[at - 1], letters[at]];
    const [first, last] = [letters.slice(0, at).join("").trim(), letters.slice(at).join("").trim()];
    if (before === " ") return { first, last, kind: "space" };
    const joined = ARABIC.test(before) && ARABIC.test(after) && !ENDS_A_JOIN.test(before) && after !== "ء" && !(before === "ل" && /[اأإآ]/.test(after));
    return joined ? { first: first + JOINER, last: JOINER + last, kind: "join" } : { first, last, kind: "plain" };
  };
  const cuts = letters.slice(1).map((_, i) => cut(i + 1));
  const pick = (["space", "join", "plain"] as const).map((kind) => cuts.filter((c) => c.kind === kind)).find((some) => some.length > 0) ?? [];
  const most = (c: (typeof cuts)[number]) => Math.max(long(c.first), long(c.last));
  const best = pick.reduce<(typeof cuts)[number] | undefined>((a, c) => (a && most(a) <= most(c) ? a : c), undefined);
  const { first, last } = best ?? { first: letters.join(""), last: "" };
  const rtl = ARABIC.test(text);
  return rtl ? { right: first, left: last, rtl } : { right: last, left: first, rtl };
}

export function zipOpening(canvas: HTMLCanvasElement, strip: Strip, plan: ZipPlan, dpr: number): Zip | null {
  const opened = openGl(canvas, true);
  if (!opened) return null;
  const gl: Gl = opened;
  canvas.width = Math.round(plan.w * dpr);
  canvas.height = Math.round(plan.h * dpr);
  const drawn = program(gl, WHOLE, LEATHER);
  const corner = corners(gl);
  const cloth = photo(gl, strip.picture, { repeat: true, small: true });
  const grain = noise(gl);
  const word = texture(gl, {});
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  const ink = Number.parseInt(plan.ink.slice(1), 16);
  const box = { x: 0, y: 0, w: 1, h: 1 };
  const now = { y: 0, wide: 0 };
  let frame = 0;

  const draw = () => {
    frame = 0;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    drawn.use();
    drawn.set("u_size", canvas.width, canvas.height);
    drawn.set("u_zip", plan.x * dpr, plan.strip * dpr, 0, 0);
    drawn.set("u_open", now.y * dpr, plan.opens * now.wide * dpr, plan.soon * dpr, dpr);
    drawn.set("u_cut", strip.ratio, strip.lock, strip.teeth, strip.tape);
    drawn.set("u_word_at", box.x * dpr, box.y * dpr, box.w * dpr, box.h * dpr);
    drawn.set("u_ink", ((ink >> 16) & 255) / 255, ((ink >> 8) & 255) / 255, (ink & 255) / 255);
    drawn.read("u_strip", 0, cloth);
    drawn.read("u_word", 1, word);
    drawn.read("u_noise", 2, grain);
    drawWhole(gl, drawn, corner);
  };
  const wake = () => {
    if (!frame) frame = requestAnimationFrame(draw);
  };

  return {
    at: (y, wide) => {
      now.y = y;
      now.wide = wide;
      wake();
    },
    say: ({ right, left, rtl, size, middle, hole }) => {
      const paper = document.createElement("canvas");
      const pen = paper.getContext("2d");
      if (!pen) return;
      const { fontWeight, fontFamily } = getComputedStyle(canvas);
      const letters = `${fontWeight} ${size * dpr}px ${fontFamily}`;
      pen.font = letters;
      const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = pen.measureText(right);
      const base = middle + (up - down) / 2 / dpr;
      const tall = size * 1.9;
      const top = base - tall * 0.66;
      paper.width = canvas.width;
      paper.height = Math.round(tall * dpr);
      pen.font = letters;
      pen.direction = rtl ? "rtl" : "ltr";
      pen.textBaseline = "alphabetic";
      const line = (base - top) * dpr;
      pen.textAlign = "left";
      pen.fillText(right, (plan.x + hole) * dpr, line);
      pen.textAlign = "right";
      pen.fillText(left, (plan.x - hole) * dpr, line);
      Object.assign(box, { x: 0, y: top, w: plan.w, h: tall });
      gl.bindTexture(gl.TEXTURE_2D, word);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paper);
      wake();
    },
    free: () => {
      cancelAnimationFrame(frame);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
