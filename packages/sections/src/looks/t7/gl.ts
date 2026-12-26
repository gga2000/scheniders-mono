// What the drawn openings of these looks share: a small WebGL program, and
// the page's own words drawn on a sheet, so leather or silk can carry them.

type Gl = WebGLRenderingContext | WebGL2RenderingContext;

/** A corner to corner drawing; `at` runs over it from the top left, 0 to 1. */
export const WHOLE = `attribute vec2 p;varying vec2 at;void main(){at=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}`;

/** Null when this phone's graphics refuse it. */
export function program(gl: Gl, vertex: string, fragment: string): WebGLProgram | null {
  const made = gl.createProgram();
  if (!made) return null;
  for (const [kind, code] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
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

/** Lays the one triangle that `WHOLE` draws with. */
export function layWhole(gl: Gl, drawn: WebGLProgram) {
  const spot = gl.getAttribLocation(drawn, "p");
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(spot);
  gl.vertexAttribPointer(spot, 2, gl.FLOAT, false, 0, 0);
}

/** The shop's own letters are here before a word is drawn with them. */
export function lettersOf(title: HTMLElement): Promise<unknown> {
  const style = getComputedStyle(title);
  return document.fonts.load(`${style.fontWeight} 100px ${style.fontFamily}`, title.textContent ?? "").catch(() => []);
}

/** The title as it stands on the page, letter for letter. Every piece that
 *  stays on one line is marked `data-line`. */
export function printed(title: HTMLElement, room: DOMRect, density: number): HTMLCanvasElement {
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
