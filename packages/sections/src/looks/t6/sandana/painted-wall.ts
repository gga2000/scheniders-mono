// The opening's wall, drawn by the graphics chip: the clip of the growing
// plant, and one word painted on the plaster behind it. The letters take
// the wall's own light and grain, and the leaves pass in front of them.

/** A box on the photo, in shares of its width and height. */
export interface Place {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface WallPainter {
  /** Puts up the next word; the last one stays until `turn` washes it off. */
  write(word: TexImageSource): void;
  /** Draws the wall. With no frame it draws the last one again. */
  paint(frame: TexImageSource | null, turn: number): void;
  free(): void;
}

const VERTEX = "attribute vec2 a;varying vec2 p;void main(){p=vec2(a.x+1.,1.-a.y)*.5;gl_Position=vec4(a,0.,1.);}";

const FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 p;
uniform sampler2D scene,was,now;
uniform vec4 place;
uniform vec2 grain;
uniform float turn;
float light(vec2 q){return dot(texture2D(scene,q).rgb,vec3(.3,.45,.25));}
void main(){
  vec3 wall=texture2D(scene,p).rgb;
  vec2 q=(p-place.xy)/place.zw;
  vec2 inside=step(vec2(0.),q)*step(q,vec2(1.));
  // Water runs down the word: the old one goes, the next one comes out.
  float wet=smoothstep(0.,.35,turn*1.35-q.y);
  float ink=mix(texture2D(was,q).a,texture2D(now,q).a,wet)*inside.x*inside.y;
  // Leaves and flowers are not pink, so they stand in front.
  ink*=1.-smoothstep(.4,.56,wall.g/max(wall.r,.04));
  float here=light(p);
  float around=.25*(light(p+grain)+light(p-grain)+light(p+grain*vec2(1.,-1.))+light(p-grain*vec2(1.,-1.)));
  float sun=smoothstep(.26,.5,here);
  vec3 paint=mix(vec3(.84,.5,.62),vec3(1.,.957,.918),sun)+(here-around)*1.6;
  gl_FragColor=vec4(mix(wall,paint,ink),1.);
}`;

function build(gl: WebGLRenderingContext): WebGLProgram | null {
  const program = gl.createProgram();
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(kind);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

/** Null where the browser cannot: the page then keeps its plain words. */
export function wallPainter(canvas: HTMLCanvasElement, place: Place): WallPainter | null {
  const gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false });
  const program = gl && !gl.isContextLost() ? build(gl) : null;
  if (!gl || !program) return null;
  gl.useProgram(program);

  const corners = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, corners);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(program, "a");
  gl.enableVertexAttribArray(a);
  gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);

  const sheet = (unit: number) => {
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    return texture;
  };
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const scene = sheet(0);
  // Two sheets for the words: the one showing, and the one coming.
  const words = [sheet(1), sheet(2)];
  let front = 1;
  gl.uniform1i(uniform("scene"), 0);
  gl.uniform4f(uniform("place"), place.x, place.y, place.w, place.h);

  const load = (unit: number, texture: WebGLTexture, source: TexImageSource) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  };

  return {
    write(word) {
      front = 1 - front;
      load(1 + front, words[front], word);
      gl.uniform1i(uniform("now"), 1 + front);
      gl.uniform1i(uniform("was"), 2 - front);
    },
    paint(frame, turn) {
      if (frame) load(0, scene, frame);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform1f(uniform("turn"), turn);
      gl.uniform2f(uniform("grain"), 3.5 / canvas.width, 3.5 / canvas.height);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    free() {
      for (const t of [scene, ...words]) gl.deleteTexture(t);
      gl.deleteBuffer(corners);
      gl.deleteProgram(program);
    },
  };
}

/** The word cut out as large as its place allows, on a clear sheet. */
export function cutWord(word: string, width: number, height: number, family: string): HTMLCanvasElement {
  const sheet = document.createElement("canvas");
  sheet.width = Math.max(1, Math.round(width));
  sheet.height = Math.max(1, Math.round(height));
  const pen = sheet.getContext("2d");
  if (!pen) return sheet;
  pen.direction = /[\u0590-\u08ff]/.test(word) ? "rtl" : "ltr";
  pen.textAlign = "left";
  const measure = (size: number) => {
    pen.font = `700 ${size}px ${family}`;
    const m = pen.measureText(word);
    return { left: m.actualBoundingBoxLeft, right: m.actualBoundingBoxRight, up: m.actualBoundingBoxAscent, down: m.actualBoundingBoxDescent };
  };
  const trial = measure(100);
  const size = 100 * 0.985 * Math.min(sheet.width / Math.max(1, trial.left + trial.right), sheet.height / Math.max(1, trial.up + trial.down));
  const box = measure(size);
  pen.fillText(word, (sheet.width - box.left - box.right) / 2 + box.left, (sheet.height - box.up - box.down) / 2 + box.up);
  return sheet;
}
