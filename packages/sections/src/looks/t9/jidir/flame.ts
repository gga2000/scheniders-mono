// The fire of one gas burner: a ring of small flames out of its holes. Each
// leaves its hole outwards, bends up and thins to a point that is never still.
// They only add light, so the photo under them is lit and not covered.

import { FRAGMENT, noise, openGl, PIXELS, program, quiet } from "../gl";

export interface Flame {
  /** How far the gas is open: 0 = off, 1 = all the way. */
  heat(to: number): void;
  free(): void;
}

/** The ring of holes, in css pixels: its middle and its half sizes. */
export interface Ring {
  x: number;
  y: number;
  rx: number;
  ry: number;
}

const FLAMES = 38;
const STEPS = 10;

const VERTEX = `${PIXELS}
in vec2 a_at;in float a_id;
uniform vec4 u_ring;uniform float u_time;uniform float u_heat;uniform float u_lit;
uniform sampler2D u_noise;
out vec2 v_uv;out vec3 v_more;
const float TURN=6.28318530718;
float own(vec2 p){return textureLod(u_noise,p,0.).r;}
void main(){
  float phi=TURN*(a_id+.5)/${FLAMES.toFixed(1)},v=a_at.y;
  vec2 way=vec2(cos(phi),sin(phi)),flat_=vec2(1.,u_ring.w/u_ring.z);
  /* It catches at the back and runs round both ways to the front. */
  float from=abs(mod(phi/TURN+.25,1.)-.5)*2.;
  float lit=smoothstep(0.,.22,u_lit*1.25-(1.-from));
  float seed=own(vec2(a_id*.137,.31));
  float lick=own(vec2(a_id*.083+u_time*.010,u_time*.031+seed));
  float tall=u_ring.z*lit*(.10+.10*u_heat+.92*u_heat*u_heat)*(.55+.55*lick+.35*seed);
  float out_=u_ring.z*lit*(.10+.13*u_heat)*(.8+.4*seed);
  float sway=(own(vec2(u_time*.017+a_id*.21,seed))-.5)*tall*.55+sin(u_time*1.3)*tall*.05;
  vec2 mid=u_ring.xy+way*u_ring.zw+way*flat_*out_*(1.-(1.-v)*(1.-v))+vec2(sway*v*v,-tall*pow(v,1.15));
  float wide=u_ring.z*(.064+.075*u_heat)*lit;
  vec2 p=mid+vec2(a_at.x*wide,0.);
  gl_Position=px(p);
  v_uv=a_at;v_more=vec3(seed,lick,lit);
}`;

const FIRE = `${FRAGMENT}
in vec2 v_uv;in vec3 v_more;
uniform float u_heat;uniform float u_time;uniform sampler2D u_noise;
void main(){
  float v=v_uv.y,x=abs(v_uv.x);
  float torn=texture(u_noise,vec2(v_uv.x*.05+v_more.x,v*.11-u_time*.05)).r;
  float wide=pow(smoothstep(-.06,.34,v),.7)*pow(max(0.,1.-v),.72);
  float in_=1.-x/max(wide,.001);
  if(in_<=0.)discard;
  /* A pale skin around a clear cone at its foot; the blue mantle over it goes
     violet, and at full gas a little orange, where it breaks up. */
  float mantle=smoothstep(0.,.95,in_)*(1.-smoothstep(.35,1.,v))*(.75+.5*torn);
  float cone=smoothstep(.50,.12,v)*smoothstep(0.,.30,in_)*(1.-.62*smoothstep(.30,.9,in_));
  vec3 c=mix(vec3(.05,.36,1.),vec3(.34,.26,.95),smoothstep(.25,.85,v))*mantle*(.95-.25*u_heat);
  c+=vec3(.36,.78,1.)*cone*(.95-.42*u_heat);
  c+=vec3(1.,.44,.12)*smoothstep(.30,.75,v)*(1.-smoothstep(.75,1.,v))*smoothstep(.1,.9,in_)*smoothstep(.4,1.,u_heat)*(.2+1.1*torn)*.8;
  float on=v_more.z*(.80+.36*torn);
  o=vec4(c*on,cone*.25*on);
}`;

const GLOW = `${PIXELS}
in vec2 a_corner;uniform vec4 u_box;out vec2 v_uv;
void main(){v_uv=a_corner*2.-1.;gl_Position=px(u_box.xy+v_uv*u_box.zw);}`;

const SHINE = `${FRAGMENT}
in vec2 v_uv;uniform float u_heat;uniform vec3 u_ink;
void main(){float r=dot(v_uv,v_uv);o=vec4(u_ink*u_heat*pow(max(0.,1.-r),2.2),0.);}`;

export function flameOn(canvas: HTMLCanvasElement, ring: Ring, dpr: number): Flame | null {
  const gl = openGl(canvas, true);
  if (!gl) return null;
  const fire = program(gl, VERTEX, FIRE);
  const glow = program(gl, GLOW, SHINE);
  const grey = noise(gl);

  const strip: number[] = [];
  for (let id = 0; id < FLAMES; id++) {
    for (let i = 0; i <= STEPS; i++) {
      const v = i / STEPS;
      if (i === 0) strip.push(-1, v, id);
      strip.push(-1, v, id, 1, v, id);
      if (i === STEPS) strip.push(1, v, id);
    }
  }
  const flames = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, flames);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(strip), gl.STATIC_DRAW);
  const square = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, square);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);

  const [x, y, rx, ry] = [ring.x, ring.y, ring.rx, ring.ry].map((n) => n * dpr);
  let goal = 0;
  let heat = 0;
  let lit = 0;
  let clock = 0;
  let last = 0;
  let frame = 0;

  const shine = (box: [number, number, number, number], ink: [number, number, number], much: number) => {
    glow.use();
    glow.set("u_size", canvas.width, canvas.height);
    glow.set("u_box", ...box);
    glow.set("u_ink", ...ink);
    glow.set("u_heat", much);
    const at = glow.at("a_corner");
    gl.bindBuffer(gl.ARRAY_BUFFER, square);
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  const burn = () => {
    fire.use();
    fire.set("u_size", canvas.width, canvas.height);
    fire.set("u_ring", x, y, rx, ry);
    fire.set("u_time", clock);
    fire.set("u_heat", heat);
    fire.set("u_lit", lit);
    fire.read("u_noise", 0, grey);
    gl.bindBuffer(gl.ARRAY_BUFFER, flames);
    const [at, id] = [fire.at("a_at"), fire.at("a_id")];
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 12, 0);
    gl.enableVertexAttribArray(id);
    gl.vertexAttribPointer(id, 1, gl.FLOAT, false, 12, 8);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, strip.length / 3);
  };

  const draw = () => {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (lit < 0.01) return;
    const beat = 0.93 + 0.07 * Math.sin(clock * 9.1) * Math.sin(clock * 5.3);
    const much = lit * (0.25 + 0.75 * heat) * beat;
    shine([x, y - ry * 1.6, rx * 4.2, rx * 2.6], [0.02, 0.14, 0.38], much);
    shine([x, y, rx * 1.9, ry * 2.6], [0.03, 0.18, 0.42], much);
    // Its light on the front of the stove, under the edge.
    shine([x, y + ry * 6, rx * 1.5, ry * 3], [0.02, 0.15, 0.4], much);
    burn();
  };
  const step = (now: number) => {
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
    last = now;
    clock += dt;
    heat += (goal - heat) * (1 - Math.exp(-dt * 6));
    lit = goal > 0 ? Math.min(1, lit + dt * 2.6) : Math.max(0, lit - dt * 5);
    draw();
    frame = goal > 0 || lit > 0 ? requestAnimationFrame(step) : 0;
  };
  draw();

  return {
    heat(to) {
      goal = to;
      if (quiet()) {
        heat = to;
        lit = to > 0 ? 1 : 0;
        draw();
      } else if (!frame) {
        last = 0;
        frame = requestAnimationFrame(step);
      }
    },
    free() {
      cancelAnimationFrame(frame);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
