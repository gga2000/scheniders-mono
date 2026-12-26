// Live water over a photo of a pool's floor. A small wave simulation runs on
// the graphics chip and bends everything seen through it: the tiles, the sun
// on them, the words painted there and the watch that sinks. Lengths are in
// scenes: one scene is as wide as a phone, and a computer shows a few.

import { program } from "../../t7/gl";

const VERTEX = `#version 300 es
in vec2 p;out vec2 at;void main(){at=p*.5+.5;gl_Position=vec4(p,0.,1.);}`;

/** One step of the waves. Red is the water's height, green its speed. */
const WAVES = `#version 300 es
precision highp float;
in vec2 at;out vec4 o;
uniform sampler2D waves;uniform vec2 px,size;uniform int count;uniform vec4 drops[12];
void main(){
  vec4 c=texture(waves,at);
  float around=(texture(waves,at+vec2(px.x,0.)).r+texture(waves,at-vec2(px.x,0.)).r+texture(waves,at+vec2(0.,px.y)).r+texture(waves,at-vec2(0.,px.y)).r)*.25;
  c.g+=(around-c.r)*1.9;c.g*=.9885;c.r+=c.g;c.r*=.9985;
  for(int i=0;i<count;i++){float k=max(0.,1.-length((at-drops[i].xy)*size)/drops[i].z);c.r+=(.5-cos(k*3.14159)*.5)*drops[i].w;}
  o=c;
}`;

const scene = (watch: PoolWatch | undefined) => `#version 300 es
precision highp float;
${watch ? "#define WATCH" : ""}
in vec2 at;out vec4 o;
uniform sampler2D waves,tiles,watch,words;
uniform vec2 px,size,cover;uniform float time,ink;
uniform vec4 pose;uniform float height,seconds;
const float TAU=6.28318;

// the bright net the sun throws on the floor of a pool
float net(vec2 u,float t){
  vec2 p=mod(u*TAU,TAU)-250.;vec2 i=p;float c=1.;
  for(int n=0;n<5;n++){float q=t*(1.-(3.5/float(n+1)));i=p+vec2(cos(q-i.x)+sin(q+i.y),sin(q-i.y)+cos(q+i.x));c+=1./length(vec2(p.x/(sin(i.x+q)/.005),p.y/(cos(i.y+q)/.005)));}
  c/=5.;c=1.17-pow(c,1.4);return pow(abs(c),8.);
}
// small ripples of the wind that never stop
vec2 breeze(vec2 u){
  vec2 g=vec2(.8,.6)*cos(dot(u,vec2(.8,.6))*17.+time*1.3)*.32;
  g+=vec2(-.5,.86)*cos(dot(u,vec2(-.5,.86))*23.-time*1.7)*.26;
  g+=vec2(.96,-.28)*cos(dot(u,vec2(.96,-.28))*31.+time*2.1+sin(u.y*9.))*.18;
  return g+vec2(.2,.98)*cos(dot(u,vec2(.2,.98))*41.-time*2.6+sin(u.x*7.))*.12;
}
#ifdef WATCH
// p runs from the middle of the watch
vec2 laid(vec2 p){float c=cos(pose.w),n=sin(pose.w);return mat2(c,n,-n,c)*p/pose.z;}
vec4 body(vec2 p,float blur){
  vec2 u=laid(p)/vec2(1.,${glsl(watch ? watch.image.naturalHeight / watch.image.naturalWidth : 1)})+.5;
  if(u.x<0.||u.x>1.||u.y<0.||u.y>1.)return vec4(0.);
  return texture(watch,vec2(u.x,1.-u.y),blur);
}
float secondHand(vec2 p){
  const float R=${glsl(watch?.radius ?? 1)};
  p=laid(p)-vec2(${glsl(watch?.dial[0] ?? 0)},${glsl(watch?.dial[1] ?? 0)});
  float a=seconds*TAU/60.;p=mat2(cos(a),sin(a),-sin(a),cos(a))*p;
  float q=p.y/R,e=.004*R+.0012,w=mix(.012,.006,clamp(q,0.,1.))*R;
  float line=(1.-smoothstep(w,w+e,abs(p.x)))*step(-.24,q)*step(q,.92);
  float ball=1.-smoothstep(.052*R,.052*R+e,length(p-vec2(0.,.56*R)));
  return max(line,max(ball,1.-smoothstep(.05*R,.05*R+e,length(p))));
}
vec4 whole(vec2 p){vec4 w=body(p,0.);w.rgb=mix(w.rgb,vec3(.97),secondHand(p)*step(.5,w.a));return w;}
#endif

void main(){
  vec2 u=at*size;
  float l=texture(waves,at-vec2(px.x,0.)).r,r=texture(waves,at+vec2(px.x,0.)).r,b=texture(waves,at-vec2(0.,px.y)).r,e=texture(waves,at+vec2(0.,px.y)).r,m=texture(waves,at).r;
  vec2 slope=vec2(r-l,e-b);
  vec2 g=slope*2.1/(1.+length(slope)*21.)+breeze(u)*.0105;
  vec2 bend=-g*.42,through=u+bend;

  vec2 f=(through/size-.5)*cover+.5;
  vec3 col=texture(tiles,vec2(f.x,1.-f.y)).rgb;
  float lum=dot(col,vec3(.33));
  float word=texture(words,vec2(through.x/size.x,1.-through.y/size.y)).a*ink;
  vec2 sun=through*1.55+g*1.9;
  vec3 light=vec3(net(sun+.006,time*.42),net(sun,time*.42),net(sun-.006,time*.42));
  float focus=clamp(1.-(l+r+b+e-4.*m)*15.,.4,2.6);

  float dark=0.;
#ifdef WATCH
  // its shadow: far and soft while it hangs, near and dark once it lies there
  float up=max(height,0.),down=clamp(-height,0.,1.);
  vec2 from=through-pose.xy-vec2(.03+.17*up+.03*(1.-down),-(.035+.2*up+.03*(1.-down)));
  for(int i=0;i<8;i++){float a=float(i)*.785;dark+=body(from+vec2(cos(a),sin(a))*(.008+.03*up),mix(3.2,5.6,up)).a;}
  dark*=mix(.62,.5,up)/8.;
#endif
  col=pow(col,vec3(1.35))*vec3(.50,.98,1.06);
  col=col*(.60+.34*focus*(1.-dark))*(1.-dark*.45)+light*vec3(1.,1.,.94)*focus*(1.-dark)*(.10+col)*.85;
  col=mix(col,vec3(.0,.44,.56),.14);
  // the words are painted on the tiles, so sun and shadow fall on them too
  col=mix(col,vec3(.93,.985,.99)*(.80+.10*lum+.14*focus)*(1.-dark*.5)+light*.30*(1.-dark),word*.96);

#ifdef WATCH
  if(height<=.02){
    vec4 w=whole(u+bend*(.22+.42*down)-pose.xy);
    float glint=net((u+bend*.6)*1.55+g*1.6+.31,time*.42);
    vec3 wet=w.rgb*mix(vec3(1.),vec3(.66,.93,1.),.35+.65*down)*(.8+.22*focus)+w.a*vec3(.9,1.,1.)*glint*.5*(.25+w.rgb)*down;
    wet=mix(wet,vec3(.0,.42,.5)*w.a,.10*down);
    col=mix(col,wet+col*(1.-w.a),smoothstep(.02,-.06,height));
  }
#endif
  // the surface itself: the sky in it, the sun on it, a lit and a dark side to each ring
  vec3 n=normalize(vec3(-g*3.2,1.));
  col=mix(col,vec3(.80,.95,1.),clamp(pow(1.-n.z,1.2)*1.5,0.,.5));
  col*=1.+clamp(dot(slope/(1.+length(slope)*14.),vec2(-.55,.83))*8.,-.36,.5);
  col+=pow(max(dot(reflect(-normalize(vec3(-.42,.55,.72)),n),vec3(0.,0.,1.)),0.),90.)*vec3(1.,.99,.94)*1.1;
#ifdef WATCH
  if(height>-.06){vec4 w=whole(u-pose.xy);col=mix(col,w.rgb+col*(1.-w.a),smoothstep(-.06,.02,height));}
#endif
  col*=1.-.22*smoothstep(.35,1.,length((at-vec2(.42,.6))*vec2(.9,.8)));
  o=vec4(col,1.);
}`;

const glsl = (n: number) => n.toFixed(5);

export interface PoolWatch {
  image: HTMLImageElement;
  /** Its size, in scenes across the picture. */
  scale: number;
  /** How it leans in the air, and how it comes to lie on the floor. */
  turn: number;
  rest: number;
  /** The middle and the half width of its dial, in widths of the picture. */
  dial: readonly [x: number, y: number];
  radius: number;
}

export interface PoolOptions {
  floor: HTMLImageElement;
  /** How many points of the page one scene is wide. */
  sceneOf: (width: number, height: number) => number;
  watch?: PoolWatch;
  /** The watch has touched the water. */
  onLand?: () => void;
}

type Mode = "hang" | "fall" | "sink" | "lift";

/** Cells of water across one scene. */
const CELLS = 200;
/** Steps of the waves in one sixtieth of a second. */
const STEPS = 3;

export type Pool = NonNullable<ReturnType<typeof fillPool>>;

/** Null when this device cannot draw water. */
export function fillPool(canvas: HTMLCanvasElement, { floor, sceneOf, watch, onLand }: PoolOptions) {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "low-power" });
  if (!gl || !(gl.getExtension("EXT_color_buffer_float") ?? gl.getExtension("EXT_color_buffer_half_float"))) return null;
  const waves = program(gl, VERTEX, WAVES);
  const draw = program(gl, VERTEX, scene(watch));
  if (!waves || !draw) return null;

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  for (const drawn of [waves, draw]) {
    const spot = gl.getAttribLocation(drawn, "p");
    gl.enableVertexAttribArray(spot);
    gl.vertexAttribPointer(spot, 2, gl.FLOAT, false, 0, 0);
  }
  const placesOf = (drawn: WebGLProgram) => {
    const places = new Map<string, WebGLUniformLocation | null>();
    return (name: string) => {
      if (!places.has(name)) places.set(name, gl.getUniformLocation(drawn, name));
      return places.get(name) ?? null;
    };
  };
  const inWaves = placesOf(waves);
  const inDraw = placesOf(draw);

  const picture = (source: HTMLImageElement | HTMLCanvasElement, cutOut: boolean) => {
    const made = gl.createTexture();
    const edge = cutOut ? gl.CLAMP_TO_EDGE : gl.MIRRORED_REPEAT;
    gl.bindTexture(gl.TEXTURE_2D, made);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, cutOut);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, edge);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, edge);
    return made;
  };
  const still = (width: number, height: number) => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null);
    for (const key of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, key, gl.LINEAR);
    for (const key of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, key, gl.CLAMP_TO_EDGE);
    const frame = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    return { texture, frame };
  };

  const blank = document.createElement("canvas");
  blank.width = blank.height = 1;
  const tiles = picture(floor, false);
  const cutOut = watch ? picture(watch.image, true) : null;
  let words = picture(blank, true);
  let next: HTMLCanvasElement | null = null;
  let ink = 0;

  let sheets = [still(4, 4), still(4, 4)] as const;
  let cells = { width: 4, height: 4 };
  /** The whole picture, in scenes. */
  const size = { x: 1, y: 1 };
  /** Points of the canvas to one of the page; fewer on a slow phone. */
  let density = Math.min(1.6, window.devicePixelRatio || 1);
  let slow = 0;

  const fit = () => {
    const { width, height } = canvas.getBoundingClientRect();
    const [w, h] = [Math.round(width * density), Math.round(height * density)];
    if (w === 0 || h === 0 || (w === canvas.width && h === canvas.height)) return;
    canvas.width = w;
    canvas.height = h;
    const one = sceneOf(width, height);
    size.x = width / one;
    size.y = height / one;
    const grid = { width: Math.round(size.x * CELLS), height: Math.round(size.y * CELLS) };
    if (grid.width === cells.width && grid.height === cells.height) return;
    cells = grid;
    for (const old of sheets) {
      gl.deleteTexture(old.texture);
      gl.deleteFramebuffer(old.frame);
    }
    sheets = [still(grid.width, grid.height), still(grid.width, grid.height)];
  };
  fit();

  let clock = 3;
  let speed = 0;
  let left = true;
  let mode: Mode = "hang";
  let rain: number[][] = [];
  let later: { ms: number; x: number; y: number; radius: number; push: number }[] = [];
  const pose = { x: size.x / 2, y: size.y / 2, turn: watch?.turn ?? 0, height: 1 };

  const drop = (x: number, y: number, radius: number, push: number) => rain.push([x / size.x, y / size.y, radius, push]);
  /** A point on the watch: along its strap, and across it. */
  const onWatch = (along: number, across = 0): [number, number] => {
    const [c, n] = [Math.cos(pose.turn), Math.sin(pose.turn)];
    return [pose.x - n * along + c * across, pose.y + c * along + n * across];
  };

  const land = () => {
    for (let i = -4; i <= 4; i++) drop(...onWatch(i * 0.062), 0.1, -0.85);
    for (let i = -2; i <= 2; i++) {
      const [x, y] = onWatch(0, i * 0.05);
      later.push({ ms: 130, x, y, radius: 0.11, push: 0.8 }, { ms: 330, x, y, radius: 0.12, push: -0.55 });
    }
    // what it threw up comes down around it, and its air comes up
    for (let i = 0; i < 16; i++) {
      const way = Math.random() * Math.PI * 2;
      const far = 0.22 + Math.random() * 0.42;
      later.push({
        ms: 90 + far * 620 + Math.random() * 160,
        x: pose.x + Math.cos(way) * far,
        y: pose.y + Math.sin(way) * far * 1.1,
        radius: 0.022 + Math.random() * 0.02,
        push: -0.07 - Math.random() * 0.08,
      });
    }
    for (let i = 0; i < 9; i++) {
      later.push({
        ms: 260 + i * 150 + Math.random() * 90,
        x: pose.x + (Math.random() - 0.5) * 0.24,
        y: pose.y + (Math.random() - 0.5) * 0.36,
        radius: 0.02 + Math.random() * 0.015,
        push: 0.04 + Math.random() * 0.04,
      });
    }
    onLand?.();
  };

  const run = (ms: number) => {
    clock += ms / 1000;
    if (mode === "fall") {
      speed -= ms * 0.0000105;
      pose.height += speed * ms;
      if (pose.height <= 0) {
        pose.height = -0.001;
        mode = "sink";
        land();
      }
    } else if (mode === "sink") {
      pose.height += (-1 - pose.height) * (1 - Math.exp(-ms / 420));
      pose.turn += ((watch?.rest ?? 0) - pose.turn) * (1 - Math.exp(-ms / 600));
    } else if (mode === "lift") {
      pose.height += (1 - pose.height) * (1 - Math.exp(-ms / 130));
      if (!left && pose.height > 0) {
        left = true;
        for (let i = -3; i <= 3; i++) drop(...onWatch(i * 0.0765), 0.09, -0.16);
      }
    }
    later = later.filter((due) => {
      due.ms -= ms;
      if (due.ms <= 0) drop(due.x, due.y, due.radius, due.push);
      return due.ms > 0;
    });
    // one title sinks away before the next comes up
    if (next) {
      ink -= ms / 220;
      if (ink <= 0) {
        gl.deleteTexture(words);
        words = picture(next, true);
        next = null;
        ink = 0;
      }
    } else if (ink < 1) ink = Math.min(1, ink + ms / 380);
  };

  const paint = (ms: number) => {
    fit();
    // Three slow seconds in a row, and it is drawn with fewer points.
    slow = ms > 27 ? slow + ms : Math.max(0, slow - ms * 2);
    if (slow > 3000 && density > 0.7) {
      density *= 0.75;
      slow = 0;
    }
    gl.useProgram(waves);
    gl.viewport(0, 0, cells.width, cells.height);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(inWaves("waves"), 0);
    gl.uniform2f(inWaves("px"), 1 / cells.width, 1 / cells.height);
    gl.uniform2f(inWaves("size"), size.x, size.y);
    const steps = Math.min(6, Math.max(1, Math.round((ms / 16.7) * STEPS)));
    for (let i = 0; i < steps; i++) {
      const falling = i === 0 ? rain.splice(0, 12) : [];
      gl.uniform1i(inWaves("count"), falling.length);
      if (falling.length > 0) gl.uniform4fv(inWaves("drops"), falling.flat());
      gl.bindFramebuffer(gl.FRAMEBUFFER, sheets[1].frame);
      gl.bindTexture(gl.TEXTURE_2D, sheets[0].texture);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      sheets = [sheets[1], sheets[0]];
    }

    gl.useProgram(draw);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    [sheets[0].texture, tiles, words, cutOut].forEach((texture, i) => {
      if (!texture) return;
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(inDraw(["waves", "tiles", "words", "watch"][i] ?? ""), i);
    });
    const shape = size.x / size.y / (floor.naturalWidth / floor.naturalHeight);
    gl.uniform2f(inDraw("px"), 1 / cells.width, 1 / cells.height);
    gl.uniform2f(inDraw("size"), size.x, size.y);
    gl.uniform2f(inDraw("cover"), Math.min(1, shape), Math.min(1, 1 / shape));
    gl.uniform1f(inDraw("time"), clock);
    gl.uniform1f(inDraw("ink"), ink);
    if (watch) {
      gl.uniform4f(inDraw("pose"), pose.x, pose.y, watch.scale * (1 + pose.height * (pose.height > 0 ? 0.16 : 0.1)), pose.turn);
      gl.uniform1f(inDraw("height"), pose.height);
      gl.uniform1f(inDraw("seconds"), Math.floor(clock * 8) / 8 + 19);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  return {
    size,
    pose,
    drop,
    run,
    paint,
    /** Paints words on the floor: a sheet as large as the picture. */
    say: (sheet: HTMLCanvasElement) => {
      next = sheet;
    },
    let: () => {
      mode = "fall";
      speed = 0;
    },
    lift: () => {
      left = pose.height > 0;
      mode = "lift";
    },
    get mode() {
      return mode;
    },
  };
}
