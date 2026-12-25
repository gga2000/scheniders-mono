// The little WebGL the t9 openings share: a program whose uniforms are set by
// name, pictures as textures, and sheets to paint on off screen. Everything is
// drawn in pixels with y pointing down, like the page itself.

export type Gl = WebGL2RenderingContext;

/** No WebGL (an old phone, a blocked page): the caller keeps its still photo.
 *  `solid` is for things that lie over and under each other. */
export function openGl(canvas: HTMLCanvasElement, see_through: boolean, solid = false): Gl | null {
  return canvas.getContext("webgl2", { alpha: see_through, antialias: solid, depth: solid, stencil: false, premultipliedAlpha: true });
}

export interface Program {
  use(): void;
  /** One to four numbers. */
  set(name: string, ...v: number[]): void;
  /** Puts a texture on a slot and points the sampler at it. */
  read(name: string, slot: number, texture: WebGLTexture): void;
  at(name: string): number;
}

/** Turns pixels into the drawing space; every vertex shader starts with it. */
export const PIXELS = `#version 300 es
precision highp float;
uniform vec2 u_size;
vec4 px(vec2 p){return vec4(p.x/u_size.x*2.-1.,1.-p.y/u_size.y*2.,0.,1.);}
`;

export const FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2D;
out vec4 o;
`;

export function program(gl: Gl, vertex: string, fragment: string): Program {
  const made = gl.createProgram();
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(kind);
    if (!shader) throw new Error("no shader");
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? "shader");
    gl.attachShader(made, shader);
  }
  gl.linkProgram(made);
  if (!gl.getProgramParameter(made, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(made) ?? "program");
  const places = new Map<string, WebGLUniformLocation | null>();
  const place = (name: string) => {
    if (!places.has(name)) places.set(name, gl.getUniformLocation(made, name));
    return places.get(name) ?? null;
  };
  return {
    use: () => gl.useProgram(made),
    set: (name, ...v) => {
      const to = place(name);
      if (v.length === 1) gl.uniform1f(to, v[0] ?? 0);
      else if (v.length === 2) gl.uniform2f(to, v[0] ?? 0, v[1] ?? 0);
      else if (v.length === 3) gl.uniform3f(to, v[0] ?? 0, v[1] ?? 0, v[2] ?? 0);
      else gl.uniform4f(to, v[0] ?? 0, v[1] ?? 0, v[2] ?? 0, v[3] ?? 0);
    },
    read: (name, slot, texture) => {
      gl.activeTexture(gl.TEXTURE0 + slot);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(place(name), slot);
    },
    at: (name) => gl.getAttribLocation(made, name),
  };
}

export function texture(gl: Gl, how: { repeat?: boolean; small?: boolean }): WebGLTexture {
  const made = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, made);
  const wrap = how.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, how.small ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  return made;
}

/** A photo or a drawn canvas; `small` keeps it clean when it is drawn smaller. */
export function photo(gl: Gl, source: TexImageSource, how: { repeat?: boolean; small?: boolean } = {}): WebGLTexture {
  const made = texture(gl, how);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  if (how.small) gl.generateMipmap(gl.TEXTURE_2D);
  return made;
}

/** Soft random grey that repeats, the same every time. */
export function noise(gl: Gl): WebGLTexture {
  const size = 256;
  const grey = new Uint8Array(size * size);
  let seed = 20261225;
  for (let i = 0; i < grey.length; i++) {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
    grey[i] = seed >> 16;
  }
  const made = texture(gl, { repeat: true, small: true });
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, size, size, 0, gl.RED, gl.UNSIGNED_BYTE, grey);
  gl.generateMipmap(gl.TEXTURE_2D);
  return made;
}

export interface Sheet {
  texture: WebGLTexture;
  w: number;
  h: number;
  /** Everything drawn from here on lands on this sheet. */
  open(): void;
  clear(): void;
}

export function sheet(gl: Gl, w: number, h: number): Sheet {
  const made = texture(gl, {});
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  const frame = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, made, 0);
  const open = () => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.viewport(0, 0, w, h);
  };
  const clear = () => {
    open();
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  };
  clear();
  return { texture: made, w, h, open, clear };
}

/** One rectangle over the whole sheet: `v` runs 0..1 from the top left. */
export const WHOLE = `#version 300 es
precision highp float;
in vec2 a_corner;
out vec2 v;
void main(){v=a_corner;gl_Position=vec4(a_corner.x*2.-1.,1.-a_corner.y*2.,0.,1.);}
`;

export function corners(gl: Gl): WebGLBuffer {
  const made = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, made);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  return made;
}

export function drawWhole(gl: Gl, p: Program, buffer: WebGLBuffer): void {
  const at = p.at("a_corner");
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.enableVertexAttribArray(at);
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}

export type Rgb = [number, number, number];

/** "#c4122a" as three numbers from 0 to 1. */
export function rgb(hex: string): Rgb {
  const n = Number.parseInt(hex.replace("#", ""), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function loadPhoto(src: string): Promise<HTMLImageElement> {
  return new Promise((done, failed) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => done(img);
    img.onerror = () => failed(new Error(src));
    img.src = src;
  });
}

export const quiet = (): boolean => window.matchMedia("(prefers-reduced-motion:reduce)").matches;
