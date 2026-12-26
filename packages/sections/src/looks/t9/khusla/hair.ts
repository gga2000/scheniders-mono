// A curtain of hair that hangs in front of the shop. One photograph of hair is
// cut into locks; each lock hangs from the top like a string, gives way to the
// finger and swings back. The locks in the middle part and frame what is
// behind them, the way hair parted in the middle frames a face.

import { FRAGMENT, noise, openGl, photo, PIXELS, program, quiet, texture } from "../gl";

export type Curl = "straight" | "wavy" | "curly";

export interface Hair {
  /** Parted from the top down to this part of the height; past 1, all of it. */
  part(depth: number): void;
  curl(how: Curl): void;
  comb(x: number, y: number): void;
  letGo(): void;
  free(): void;
}

export interface HairPlan {
  /** Stage in css pixels. */
  w: number;
  h: number;
  /** Where the hair is parted, and how far each side opens, in parts of the width. */
  at: number;
  opens: number;
  /** Where the parting begins: over it the hair stays closed. */
  top: number;
  locks: number;
}

/** Points down one lock. */
const ROWS = 22;
/** How fast a push runs along a lock. */
const STRING = 1500;
/** Drawn steps down one lock: enough for the tightest curl. */
const FINE = 150;

/** How each kind of hair lies: how far it swings out, how often, how evenly. */
const KINDS: Record<Curl, { out: number; turns: number; own: number }> = {
  straight: { out: 0, turns: 3.4, own: 0 },
  wavy: { out: 1.5, turns: 4.4, own: 0.22 },
  curly: { out: 1.15, turns: 12.5, own: 1 },
};

const VERTEX = `${PIXELS}
in vec3 a_at;
uniform sampler2D u_locks;uniform sampler2D u_noise;
uniform vec4 u_hang;uniform vec3 u_curl;uniform vec2 u_deep;uniform float u_time;
out vec2 v_uv;out vec4 v_more;
float lane(float k,float t){
  float r=t*${(ROWS - 1).toFixed(1)},i=floor(r),f=r-i;
  float a=texelFetch(u_locks,ivec2(int(k),int(max(0.,i-1.))),0).r,b=texelFetch(u_locks,ivec2(int(k),int(i)),0).r;
  float c=texelFetch(u_locks,ivec2(int(k),int(min(${(ROWS - 1).toFixed(1)},i+1.))),0).r,d=texelFetch(u_locks,ivec2(int(k),int(min(${(ROWS - 1).toFixed(1)},i+2.))),0).r;
  return .5*(2.*b+(c-a)*f+(2.*a-5.*b+4.*c-d)*f*f+(3.*b-a-3.*c+d)*f*f*f);
}
float own(float k){return textureLod(u_noise,vec2(k*.0371+.21,k*.0193+.4),0.).r;}
void main(){
  float k=a_at.x,t=a_at.y,side=a_at.z;
  float w=u_hang.y;
  float o=own(k);
  float from=smoothstep(.02,.30,t);
  float two=own(k+91.);
  float phase=6.2832*(t*u_curl.y*(1.+(o-.5)*.30*u_curl.z)+(two+t*(o-.5))*u_curl.z*1.6)+k*.07*(1.-u_curl.z);
  float wave=sin(phase)*u_curl.x*from*mix(1.,.55+two*.8,u_curl.z);
  float x=lane(k,t)+wave*w;
  float e=.012;
  float slope=(lane(k,min(1.,t+e))-lane(k,max(0.,t-e)))/(u_size.y*2.*e);
  float gap=k+1.<u_hang.x?lane(k+1.,t)-lane(k,t):w;
  float back=k>0.?lane(k,t)-lane(k-1.,t):w;
  float hw=w*(1.02-.10*t)*mix(1.,.80+.45*abs(cos(phase)),u_curl.z*from);
  gl_Position=px(vec2(x+side*hw+u_deep.x,t*u_size.y*1.02+u_deep.y));
  v_uv=vec2((k+.5+side*hw/w)*u_hang.z+u_hang.w,t);
  v_more=vec4(side,slope+cos(phase)*u_curl.x*w*6.2832*u_curl.y/u_size.y*from*.55,min(gap,back)/w,sin(phase)*min(1.,u_curl.x*2.)*from);
}`;

const HAIR = `${FRAGMENT}
in vec2 v_uv;in vec4 v_more;
uniform sampler2D u_photo;uniform sampler2D u_noise;uniform float u_dark;uniform float u_round;
float band(float t){return exp(-pow((t-.20)/.10,2.))+.55*exp(-pow((t-.66)/.13,2.));}
void main(){
  float side=v_more.x,edge=1.-abs(side);
  float strand=texture(u_noise,vec2(v_uv.x*2.3+side*.02,v_uv.y*.02)).r;
  float a=smoothstep(.02,.34,edge+(strand-.5)*.42);
  if(a<.01)discard;
  if(u_dark>0.){o=vec4(0.,0.,0.,a*u_dark);return;}
  vec3 c=texture(u_photo,v_uv).rgb;
  c=pow(c,vec3(.92))*1.10;
  float slope=clamp(v_more.y,-1.2,1.2);
  float lit=1.+.85*(band(v_uv.y+slope*.32)-band(v_uv.y))+slope*-.18;
  float close=1.-clamp(v_more.z,0.,1.);
  lit*=mix(1.,mix(.42,1.12,smoothstep(0.,.75,edge)),clamp(close*.85+u_round,0.,.9));
  lit*=1.+v_more.w*side*.34;
  o=vec4(c*lit,1.)*a;
}`;

export function hairCurtain(canvas: HTMLCanvasElement, strands: HTMLImageElement, plan: HairPlan, dpr: number): Hair | null {
  const gl = openGl(canvas, true);
  if (!gl) return null;
  const K = plan.locks;
  const W = canvas.width;
  const H = canvas.height;
  const lock = (plan.w * 1.1 * dpr) / K;
  const from = -0.05 * plan.w * dpr;
  const p = program(gl, VERTEX, HAIR);
  const picture = photo(gl, strands, { small: true });
  const grey = noise(gl);

  // The mesh never changes: which lock, how far down, which side of it. The
  // outer locks are drawn first, the ones that frame the opening last.
  const order = Array.from({ length: K }, (_, k) => k).sort((a, b) => Math.abs(b + 0.5 - plan.at * K) - Math.abs(a + 0.5 - plan.at * K));
  const mesh: number[] = [];
  for (const k of order) {
    for (let i = 0; i <= FINE; i++) {
      const t = i / FINE;
      if (i === 0) mesh.push(k, t, -1);
      mesh.push(k, t, -1, k, t, 1);
      if (i === FINE) mesh.push(k, t, 1);
    }
  }
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh), gl.STATIC_DRAW);
  const lanes = texture(gl, {});
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);

  const home = (k: number) => from + (k + 0.5) * lock;
  const x = new Float32Array(K * ROWS);
  const v = new Float32Array(K * ROWS);
  for (let j = 0; j < ROWS; j++) for (let k = 0; k < K; k++) x[j * K + k] = home(k);
  let open = 0;
  let opening = 0;
  let calm = 0;
  const curl = { ...KINDS.straight };
  let kind = KINDS.straight;
  const finger = { on: false, x: 0, y: 0, vx: 0, vy: 0, was: 0, lastX: 0, lastY: 0 };

  /** Where a lock hangs by itself: straight down, or drawn to its side. */
  const rest = (k: number, j: number): number => {
    const here = home(k);
    const t = j / (ROWS - 1);
    const past = t - plan.top / plan.h;
    const far = Math.min(1, (open - t) / 0.22);
    if (past <= 0 || far <= 0) return here;
    const middle = plan.at * W;
    const side = here < middle ? -1 : 1;
    const outer = side < 0 ? from : from + K * lock;
    const wide = plan.opens * W * far * far * (3 - 2 * far) * (1 - Math.exp(-past / 0.08)) * (1 - 0.12 * Math.max(0, t - 0.55));
    const share = (Math.abs(middle - outer) - wide) / Math.abs(middle - outer);
    return outer + (here - outer) * share;
  };

  const move = (dt: number) => {
    const pull = finger.on ? 5 : 5 + 22 * calm;
    const drag = Math.exp(-dt * 6.5);
    const reachX = Math.max(34, plan.w * 0.085) * dpr;
    const reachY = plan.h * 0.1 * dpr;
    for (let j = 1; j < ROWS; j++) {
      const y = (j / (ROWS - 1)) * H;
      const near = finger.on ? Math.exp(-(((y - finger.y) / reachY) ** 2)) : 0;
      for (let k = 0; k < K; k++) {
        const i = j * K + k;
        const here = (x[i] ?? 0) - rest(k, j);
        const above = (x[i - K] ?? 0) - rest(k, j - 1);
        const below = j < ROWS - 1 ? (x[i + K] ?? 0) - rest(k, j + 1) : here;
        let force = -pull * here + STRING * (above + below - 2 * here);
        if (near > 0.02) {
          const d = ((x[i] ?? 0) - finger.x) / reachX;
          const touch = Math.exp(-d * d) * near;
          force += (Math.sign(d) || 1) * touch * 9000 * dpr;
          force += (finger.vx - (v[i] ?? 0)) * touch * 40;
        }
        v[i] = ((v[i] ?? 0) + force * dt) * drag;
      }
    }
    for (let i = K; i < x.length; i++) x[i] = (x[i] ?? 0) + (v[i] ?? 0) * dt;
    // Locks lie on each other but never swap places.
    const least = lock * 0.1;
    for (let j = 1; j < ROWS; j++) {
      for (let k = 1; k < K; k++) {
        const i = j * K + k;
        const short = least - ((x[i] ?? 0) - (x[i - 1] ?? 0));
        if (short > 0) {
          x[i] = (x[i] ?? 0) + short / 2;
          x[i - 1] = (x[i - 1] ?? 0) - short / 2;
        }
      }
    }
  };

  let frame = 0;
  let before = 0;
  let visible = true;
  const draw = () => {
    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    p.use();
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, lanes);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, K, ROWS, 0, gl.RED, gl.FLOAT, x);
    p.read("u_photo", 0, picture);
    p.read("u_noise", 1, grey);
    p.read("u_locks", 2, lanes);
    p.set("u_size", W, H);
    p.set("u_hang", K, lock, 0.98 / K, 0.01);
    p.set("u_curl", curl.out, curl.turns, curl.own);
    p.set("u_round", Math.min(0.5, curl.out * 0.8));
    const slot = p.at("a_at");
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(slot);
    gl.vertexAttribPointer(slot, 3, gl.FLOAT, false, 0, 0);
    p.set("u_deep", 10 * dpr, 12 * dpr);
    p.set("u_dark", 0.16);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, mesh.length / 3);
    p.set("u_deep", 0, 0);
    p.set("u_dark", 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, mesh.length / 3);
  };

  const step = (now: number) => {
    frame = requestAnimationFrame(step);
    if (!visible) return;
    const dt = Math.min(0.034, (now - before) / 1000 || 0.016);
    before = now;
    calm = finger.on ? 0 : Math.min(1, calm + dt / 1.1);
    open += (opening - open) * (1 - Math.exp(-dt * 9));
    const morph = 1 - Math.exp(-dt * 4);
    curl.out += (kind.out - curl.out) * morph;
    curl.turns += (kind.turns - curl.turns) * morph;
    curl.own += (kind.own - curl.own) * morph;
    if (finger.on) {
      finger.vx += ((finger.x - finger.lastX) / dt - finger.vx) * 0.4;
      finger.lastX = finger.x;
    }
    const steps = Math.ceil(dt * 120);
    for (let i = 0; i < steps; i++) move(dt / steps);
    draw();
  };
  const watch = new IntersectionObserver((seen) => {
    visible = seen.some((s) => s.isIntersecting);
  });
  watch.observe(canvas);
  frame = requestAnimationFrame(step);

  return {
    part(to) {
      opening = to;
      if (!quiet()) return;
      open = to;
      for (let j = 0; j < ROWS; j++) for (let k = 0; k < K; k++) x[j * K + k] = rest(k, j);
    },
    curl(how) {
      kind = KINDS[how];
    },
    comb(px, py) {
      finger.x = px * dpr;
      finger.y = py * dpr;
      if (!finger.on) {
        finger.lastX = finger.x;
        finger.vx = 0;
      }
      finger.on = true;
    },
    letGo() {
      finger.on = false;
    },
    free() {
      cancelAnimationFrame(frame);
      watch.disconnect();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
