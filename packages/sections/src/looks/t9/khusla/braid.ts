// Three strands that braid. Loose they hang side by side; as the braid is
// woven down, each strand in turn comes from its side over the middle, and
// the loose ends below swing over each other the way they do in the hand.
// One photograph of straight hair is on all of them.

import { FRAGMENT, noise, openGl, photo, PIXELS, program, quiet } from "../gl";

export interface Braid {
  /** How much of it is woven: 0 = three loose strands, 1 = down to the tie. */
  weave(to: number): void;
  free(): void;
}

export interface BraidPlan {
  /** The line it hangs on, in css pixels: from its root to its last hair. */
  from: { x: number; y: number };
  to: { x: number; y: number };
  /** Half its width where it is woven. */
  half: number;
  /** Where the tie goes, as a part of the line. */
  tie: number;
}

/** Each strand is drawn as this many locks beside each other. */
const LOCKS = 5;
const RIBBONS = 3 * LOCKS;
/** Single hairs that stand off the braid. */
const STRAY = 54;
const FINE = 300;

const VERTEX = `${PIXELS}
in vec3 a_at;
uniform vec2 u_from;uniform vec2 u_down;uniform vec2 u_long;uniform float u_half;uniform float u_woven;uniform float u_tied;uniform float u_sway;uniform vec2 u_deep;uniform float u_thin;
uniform sampler2D u_noise;
out vec2 v_uv;out vec3 v_along;out vec4 v_more;
const float TURN=6.28318530718;
float own(float k){return textureLod(u_noise,vec2(k*.0371+.21,k*.0193+.4),0.).r;}
float near(float s,float w){return exp(-pow((s-u_long.y)/w,2.));}
/* Where a point of strand i is: across the braid, and over or under. */
vec2 strand(float s,float i){
  float a=u_half*.52,soft=a*1.1,past=(s-u_woven)/soft;
  float late=past>20.?past*soft:log(1.+exp(past))*soft;
  float loose=smoothstep(0.,a*8.,s-u_woven);
  float turn=TURN*((s-late*.95)/(a*8.8)+i/3.);
  float tie=u_tied*near(s,a*1.5);
  float out_=a*mix(1.,2.75,loose)*(1.-.74*tie)*(1.-.45*u_tied*smoothstep(u_long.y,u_long.y+a*4.,s));
  float wave=sin(s/a*.55+own(i*7.)*TURN)*a*.22*loose;
  return vec2(out_*sin(turn)+wave+u_sway*pow(s/u_long.x,2.)*a,-sin(turn*2.)*a*mix(.92,.5,loose)*(1.-.5*tie));
}
void main(){
  bool stray=a_at.x>=${RIBBONS.toFixed(1)};
  float n=stray?a_at.x-${RIBBONS.toFixed(1)}:0.;
  float i=stray?mod(n,3.):floor(a_at.x/${LOCKS.toFixed(1)}),j=stray?(own(n*3.+9.)>.5?1.:-1.):(a_at.x-i*${LOCKS.toFixed(1)})/${((LOCKS - 1) / 2).toFixed(1)}-1.;
  float end=u_long.x*mix(.88,1.,own(a_at.x*5.+2.));
  float s=a_at.y*end;
  if(stray)s=min(end,(own(n*11.+5.)*1.04-.02+a_at.y*mix(.05,.16,own(n*13.+1.)))*u_long.x);
  float e=u_half*.05,a=u_half*.52;
  vec2 at=strand(s,i),up=strand(s-e,i),dn=strand(s+e,i);
  vec3 along=normalize(vec3(dn.x-up.x,2.*e,dn.y-up.y));
  vec2 side=normalize(vec2(along.y,-along.x));
  float loose=smoothstep(0.,a*8.,s-u_woven),tie=u_tied*near(s,a*1.4);
  float round_=a*.94*mix(1.,1.06,loose)*(1.-.42*tie);
  float wide=round_*${(1.45 / LOCKS).toFixed(3)}*sqrt(clamp((end-s)/(u_half*1.7),0.,1.));
  float over=stray?round_*j*(.95+sin(a_at.y*3.1416)*mix(.12,.55,own(n*17.+3.))):j*round_*.8;
  float where_=over+a_at.z*(stray?u_thin*(1.-a_at.y*.7):wide);
  float u=clamp(where_/round_,-1.,1.);
  float high=at.y+a*.78*sqrt(1.-u*u);
  vec2 p=vec2(at.x,s)+side*where_;
  gl_Position=px(u_from+u_down*p.y-vec2(-u_down.y,u_down.x)*p.x+u_deep);
  gl_Position.z=-(high+(stray?a*.3:0.))/(u_half*6.);
  v_uv=vec2((a_at.x+.5+a_at.z*.5)/${RIBBONS.toFixed(1)}*.92+.04,.40+.09*(1.-abs(fract(s/(u_half*17.)+own(a_at.x+40.))*2.-1.)));
  v_along=along;
  v_more=vec4(a_at.z,at.y/a,u,stray?1.:0.);
}`;

const HAIR = `${FRAGMENT}
in vec2 v_uv;in vec3 v_along;in vec4 v_more;
uniform sampler2D u_photo;uniform sampler2D u_noise;uniform float u_dark;
void main(){
  if(u_dark>0.){o=vec4(0.,0.,0.,u_dark*(1.-v_more.w*.7));return;}
  float strand=texture(u_noise,vec2(v_uv.x*2.1,v_uv.y*.12)).r,fine=texture(u_noise,vec2(v_uv.x*5.7,v_uv.y*.31+.4)).r;
  vec3 c=pow(texture(u_photo,v_uv).rgb,vec3(.9));
  float u=v_more.z;
  vec3 T=normalize(v_along+vec3(0.,0.,(strand-.5)*.62+(fine-.5)*.34));
  vec3 L=normalize(vec3(-.42,-.62,.66)),H=normalize(L+vec3(0.,0.,1.));
  float th=dot(T,H),tl=dot(T,L),t2=dot(normalize(T+vec3(0.,0.,.22)),H);
  float shine=pow(max(0.,1.-th*th),22.),glow=pow(max(0.,1.-t2*t2),6.);
  float body=.40+.72*sqrt(max(0.,1.-tl*tl))*sqrt(max(0.,1.-u*u*.82))-.20*u;
  float deep=mix(.16,1.06,smoothstep(-.9,.62,v_more.y));
  float edge=1.-abs(v_more.x);
  float lock=mix(.80,1.,smoothstep(0.,.35,edge));
  vec3 lit=c*1.62*body*deep*lock*(.80+.40*strand);
  lit+=vec3(.80,.47,.26)*(shine*.42+glow*.20)*deep*(.25+fine*1.05)*sqrt(max(0.,1.-u*u*.9))*lock;
  o=mix(vec4(lit,1.),vec4(c*1.9,1.)*.8,v_more.w);
}`;

export function braidOf(canvas: HTMLCanvasElement, hair: HTMLImageElement, plan: BraidPlan, dpr: number, tied: (on: boolean) => void): Braid | null {
  const gl = openGl(canvas, true, true);
  if (!gl) return null;
  const p = program(gl, VERTEX, HAIR);
  const picture = photo(gl, hair, { small: true });
  const grey = noise(gl);
  const mesh: number[] = [];
  for (let k = 0; k < RIBBONS + STRAY; k++) {
    const steps = k < RIBBONS ? FINE : 26;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      if (i === 0) mesh.push(k, t, -1);
      mesh.push(k, t, -1, k, t, 1);
      if (i === steps) mesh.push(k, t, 1);
    }
  }
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh), gl.STATIC_DRAW);

  const [dx, dy] = [plan.to.x - plan.from.x, plan.to.y - plan.from.y];
  const long = Math.hypot(dx, dy);
  let goal = 0;
  let woven = 0;
  let speed = 0;
  let knot = 0;
  let said = false;
  let sway = 0;
  let push = 0;
  let frame = 0;
  let before = 0;

  const draw = () => {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    p.use();
    p.read("u_photo", 0, picture);
    p.read("u_noise", 1, grey);
    p.set("u_size", canvas.width, canvas.height);
    p.set("u_from", plan.from.x * dpr, plan.from.y * dpr);
    p.set("u_down", dx / long, dy / long);
    p.set("u_long", long * dpr, plan.tie * long * dpr);
    p.set("u_half", plan.half * dpr);
    p.set("u_woven", woven * plan.tie * long * dpr);
    p.set("u_tied", knot);
    p.set("u_sway", sway);
    p.set("u_thin", 0.55 * dpr);
    const slot = p.at("a_at");
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(slot);
    gl.vertexAttribPointer(slot, 3, gl.FLOAT, false, 0, 0);
    // Its shadow on the wall, one even dark wherever locks lie on each other.
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.MAX);
    p.set("u_deep", plan.half * 0.24 * dpr, plan.half * 0.34 * dpr);
    p.set("u_dark", 0.2);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, mesh.length / 3);
    gl.blendEquation(gl.FUNC_ADD);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.DEPTH_TEST);
    p.set("u_deep", 0, 0);
    p.set("u_dark", 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, mesh.length / 3);
  };

  const settle = () => {
    const done = goal >= 1 && woven > 0.985;
    if (done === said) return;
    said = done;
    tied(done);
  };
  const step = (now: number) => {
    const dt = Math.min(0.034, (now - before) / 1000 || 0.016);
    before = now;
    const want = Math.max(-0.42, Math.min(0.42, (goal - woven) * 3.4));
    speed += (want - speed) * (1 - Math.exp(-dt * 7));
    woven = Math.max(0, Math.min(1, woven + speed * dt));
    knot += ((said ? 1 : 0) - knot) * (1 - Math.exp(-dt * 10));
    push += (-sway * 26 - push * 2.6 + speed * 9 * Math.sin(woven * 60)) * dt;
    sway += push * dt;
    settle();
    draw();
    const still = Math.abs(goal - woven) < 0.0006 && Math.abs(sway) + Math.abs(push) < 0.004 && Math.abs((said ? 1 : 0) - knot) < 0.004;
    frame = still ? 0 : requestAnimationFrame(step);
  };
  draw();

  return {
    weave(to) {
      goal = to;
      if (quiet()) {
        woven = to;
        settle();
        knot = said ? 1 : 0;
        draw();
      } else if (!frame) {
        before = 0;
        frame = requestAnimationFrame(step);
      }
    },
    free() {
      cancelAnimationFrame(frame);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
