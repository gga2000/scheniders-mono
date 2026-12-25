// The jacket that opens. The leather is one photo with a zip down its middle;
// this draws it as two halves that fall apart above the slider: the edges
// leave the zip in a curve, their teeth run along them, the leather turns
// over at the neck and shows its lining, and it throws its shadow on what is
// inside. What is inside is the page itself: the canvas is clear there.

import { LEATHER_FROM, PITCH, STRIP, STRIP_AT } from "./zip";

export interface Jacket {
  /** The slider stands at `pull` px from the top. The halves leave it at this slope, and far above it each has moved `gap` px. */
  show(pull: number, gap: number, steep: number): void;
  /** The section or the photo in it changed its size. */
  fit(): void;
  free(): void;
}

const VERTEX = `attribute vec2 p;varying vec2 at;void main(){at=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}`;

const f = (n: number) => n.toFixed(5);
// Everything is in CSS pixels of the section, y down; `one` is a photo pixel
// and `dot` a screen dot. The two halves mirror each other, so the sums are
// done on one side: `a` is how far a point is from the middle, `h` how far
// it is above the slider.
const FRAGMENT = `precision highp float;
varying vec2 at;
uniform sampler2D leather,word,teeth,lining;
uniform vec2 room,photo,corner;
uniform float pull,wide,steep,turn,one,dot_;
float gapAt(float h){return h<=0.?0.:wide*(1.-exp(-h*steep/wide));}
float leanAt(float h){return h<=0.?0.:steep*exp(-h*steep/wide);}
float turned(float g){return turn*(1.-exp(-max(0.,g-26.*one)*.62/turn));}
vec4 over(vec4 a,vec4 b){return a+b*(1.-a.a);}
vec4 zip(float out_,float down,float side){
  vec2 u=vec2(${f(STRIP.middle)}-out_/(${f(STRIP_AT)}*one),down/(${f(STRIP_AT)}*one)-(side>0.?${f(STRIP.h / STRIP.teeth / 2)}:0.));
  if(u.x>${f(STRIP.w - 1)})return vec4(0.);
  return texture2D(teeth,vec2(max(u.x,.5)/${f(STRIP.w)},u.y/${f(STRIP.h)}));
}
void main(){
  vec2 p=at*room;
  float x=p.x-room.x*.5,side=x<0.?-1.:1.,a=abs(x),h=pull-p.y;
  float B=gapAt(h),k=leanAt(h),L=turned(B),d=a-B;
  // The leather: rows slide outward, and further from the zip the pull is
  // felt a little below the slider too, as cloth does.
  float b=.55*max(0.,d),hs=.5*(h+sqrt(h*h+b*b)),G=gapAt(hs),am=a-G+turned(G);
  vec2 m=vec2(side*am+room.x*.5,p.y);
  vec3 c=texture2D(leather,(m-corner)/photo).rgb;
  float l=dot(c,vec3(.3,.59,.11));
  // The word is printed on it: white that keeps the folds and the grain.
  float ink=texture2D(word,m/room).a*smoothstep(${f(LEATHER_FROM)}*one,${f(LEATHER_FROM + 2)}*one,am);
  c=mix(c,vec3(.93,.94,.97)*clamp(.8+1.1*(l-.1),.58,1.08),ink);
  // Pulled leather folds towards the slider.
  float strain=(G-gapAt(h))/(b+one)*step(0.,d);
  c*=1.+.5*strain*(side<0.?-1.:.8);
  vec4 front=vec4(c,1.);
  if(h>0.){
    float c2=1./(1.+k*k),hf=h+d*c2*k,out_=d*sqrt(c2)+turned(gapAt(hf));
    vec4 z=zip(out_,pull-hf-corner.y,side);
    float edge=smoothstep(${f(LEATHER_FROM - 1)}*one-dot_,${f(LEATHER_FROM - 1)}*one,out_);
    z.rgb*=mix(1.,.3,smoothstep(${f(LEATHER_FROM - 22)}*one,${f(LEATHER_FROM)}*one,out_));
    front=over(front*edge,z);
    float t=clamp(d/(30.*one),0.,1.),round_=sqrt(t*(2.-t)),full=clamp(L/(18.*one),0.,1.);
    // The left edge turns away from the sun, the right one faces it.
    front.rgb*=mix(1.,mix(side<0.?.25:1.9,1.,round_),full);
    front*=mix(1.,smoothstep(-.5*dot_,.5*dot_,d),clamp(L/(4.*one),0.,1.));
    // What is turned over: the lining, its tape and the teeth from behind.
    if(L>one){
      float kl=k*(1.+(B>26.*one?.62*exp(-(B-26.*one)*.62/turn):0.)),c3=1./(1.+kl*kl),e=d-L;
      float in_=-e*sqrt(c3),he=h+e*c3*kl;
      float far=max(0.,e);
      front.rgb*=1.-full*(side>0.?.78*exp(-far/(26.*one)):.6*exp(-far/(9.*one)));
      if(e<16.*one){
        vec4 zl=zip(in_,pull-he-corner.y,side);
        float from=60.*one,la=smoothstep(from-dot_,from,in_);
        vec3 li=texture2D(lining,vec2(in_*side+room.x*.5,pull-he)/room.x*vec2(1.,.5614)).rgb;
        li*=mix(.42,1.16,smoothstep(from,from+22.*one,in_));
        li*=side<0.?mix(1.5,1.,smoothstep(0.,.8,t)):mix(1.25,.94,smoothstep(0.,1.,t));
        vec4 under=over(vec4(li,1.)*la,zl)*smoothstep(-.5*dot_,.5*dot_,d);
        front=over(under,front);
      }
    }
  }
  // The shadow the left half throws inside, and the dark along the right one.
  float s=.72*smoothstep(34.*one,-60.*one,x-74.*one+gapAt(h+58.*one));
  s=max(s,.5*exp(-max(0.,B-x)/(22.*one)));
  gl_FragColor=over(front,vec4(vec3(0.,.012,.1)*s,s));
}`;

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

async function photo(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}

/** The word as it stands on the page, letter for letter, for printing on the leather. */
function printed(title: HTMLElement, room: DOMRect, density: number): HTMLCanvasElement {
  const sheet = document.createElement("canvas");
  sheet.width = Math.round(room.width * density);
  sheet.height = Math.round(room.height * density);
  const ctx = sheet.getContext("2d");
  if (!ctx) return sheet;
  ctx.scale(density, density);
  for (const line of title.querySelectorAll<HTMLElement>("[data-line]")) {
    const style = getComputedStyle(line);
    const box = line.getBoundingClientRect();
    ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    ctx.direction = style.direction === "rtl" ? "rtl" : "ltr";
    ctx.textAlign = "center";
    const text = line.textContent ?? "";
    const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = ctx.measureText(text);
    ctx.fillText(text, box.left - room.left + box.width / 2, box.top - room.top + (box.height - up - down) / 2 + up);
  }
  return sheet;
}

/** Null when the phone cannot draw it, or when the section left the page
 *  meanwhile. `leather` is the photo already on the page. */
export async function openingJacket(
  canvas: HTMLCanvasElement,
  { section, leather, title, teeth, lining, left }: { section: HTMLElement; leather: HTMLImageElement; title: HTMLElement; teeth: string; lining: string; left: AbortSignal },
): Promise<Jacket | null> {
  const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return null;
  const drawn = program(gl);
  if (!drawn) return null;
  const style = getComputedStyle(title);
  const [strip, inside] = await Promise.all([
    photo(teeth),
    photo(lining),
    leather.decode(),
    // The word must be printed in the shop's own letters.
    document.fonts.load(`${style.fontWeight} 100px ${style.fontFamily}`, title.textContent ?? "").catch(() => []),
  ]);
  if (left.aborted || gl.isContextLost()) return null;

  gl.useProgram(drawn);
  const at = (name: string) => gl.getUniformLocation(drawn, name);
  const spot = gl.getAttribLocation(drawn, "p");
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(spot);
  gl.vertexAttribPointer(spot, 2, gl.FLOAT, false, 0, 0);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const names = ["leather", "word", "teeth", "lining"] as const;
  const kept = names.map((name, i) => {
    const made = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, made);
    const wrap = name === "teeth" ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, name === "teeth" ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    gl.uniform1i(at(name), i);
    return made;
  });
  const send = (name: (typeof names)[number], source: TexImageSource, kind: number = gl.RGBA) => {
    gl.activeTexture(gl.TEXTURE0 + names.indexOf(name));
    gl.texImage2D(gl.TEXTURE_2D, 0, kind, kind, gl.UNSIGNED_BYTE, source);
  };
  send("teeth", strip);
  gl.generateMipmap(gl.TEXTURE_2D);
  send("lining", inside, gl.RGB);

  const spots = Object.fromEntries(["room", "photo", "corner", "pull", "wide", "steep", "turn", "one", "dot_"].map((n) => [n, at(n)]));
  let sent = "";
  const fit = () => {
    const room = section.getBoundingClientRect();
    const dots = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(room.width * dots);
    canvas.height = Math.round(room.height * dots);
    gl.viewport(0, 0, canvas.width, canvas.height);
    if (sent !== leather.currentSrc) {
      send("leather", leather, gl.RGB);
      sent = leather.currentSrc;
    }
    send("word", printed(title, room, Math.min(1.5, dots)), gl.ALPHA);
    // The photo covers the section from its top, as the one on the page does.
    const shape = leather.naturalWidth / leather.naturalHeight;
    const w = Math.max(room.width, room.height * shape);
    const one = w / (shape < 1 ? 1536 : 2736);
    gl.uniform2f(spots.room, room.width, room.height);
    gl.uniform2f(spots.photo, w, w / shape);
    gl.uniform2f(spots.corner, (room.width - w) / 2, 0);
    gl.uniform1f(spots.one, one);
    gl.uniform1f(spots.dot_, 1 / dots);
    gl.uniform1f(spots.turn, Math.min(room.width * 0.15, 150));
  };
  fit();
  return {
    show(pull, gap, steep) {
      gl.uniform1f(spots.pull, pull);
      gl.uniform1f(spots.steep, steep);
      gl.uniform1f(spots.wide, Math.max(1, gap));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    fit,
    free() {
      kept.forEach((t) => gl.deleteTexture(t));
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
