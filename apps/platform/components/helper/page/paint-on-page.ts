import { PIECE_SHADER, SHARPEST, startShader } from "@/components/helper/bimo-paint";
import { BODY_PIECES, emptyPageDrawing, EYE_PIECES, type PageDrawing } from "@/lib/helper/bimo/page/rig";

/**
 * Two layers of the same liquid: his body, and on it his face and the marks on
 * what he holds. What is on him has the colour of his eyes; a drop that leaves
 * him has his own. Above `reach.x` and under `reach.y` he is behind something.
 */
const FRAGMENT = `uniform float height,sharp,melt;
uniform vec2 reach;
uniform vec3 skin,eyes;
uniform vec4 boxes[${BODY_PIECES + EYE_PIECES}],shapes[${BODY_PIECES + EYE_PIECES}],forms[${BODY_PIECES + EYE_PIECES}];
${PIECE_SHADER}
void main(){
  vec2 p=vec2(gl_FragCoord.x,height-gl_FragCoord.y)/sharp;
  float body=1e3,face=1e3;
  for(int i=0;i<${BODY_PIECES};i++)if(shapes[i].x>.12)body=join(body,piece(p,boxes[i],shapes[i],vec4(forms[i].xy,0.,0.)),max(forms[i].w,.01));
  for(int i=${BODY_PIECES};i<${BODY_PIECES + EYE_PIECES};i++)if(shapes[i].x>.12)face=join(face,piece(p,boxes[i],shapes[i],forms[i]),melt);
  float ink=inkOf(join(body,face,3.),sharp);
  ink*=clamp((p.y-reach.x)*sharp+.5,0.,1.)*clamp((reach.y-p.y)*sharp+.5,0.,1.);
  gl_FragColor=vec4(mix(skin,eyes,inkOf(face,sharp)*inkOf(body,sharp))*ink,ink);
}`;

const BLACK = [0.067, 0.067, 0.067] as const;
const NEON = [0.937, 1, 0] as const;

/** The smallest canvas. It only grows for a long string or a high jump. Much bigger than he is, because it stays where it is until he comes to its edge: moving it costs the browser more than drawing him. */
const ROOM = { width: 200, height: 200 };
/** Air around him inside it. */
const AIR = 6;

/** Left, top, right and bottom of everything that shows. */
function around({ boxes, shapes, forms, from, to }: PageDrawing): [number, number, number, number] {
    let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < boxes.length; i += 4) {
        if (shapes[i] <= 0.12) continue;
        const reach = Math.hypot(boxes[i + 2], boxes[i + 3]) + shapes[i] * 1.3 + (i < BODY_PIECES * 4 ? forms[i + 3] / 4 : 1);
        left = Math.min(left, boxes[i] - reach);
        top = Math.min(top, boxes[i + 1] - reach);
        right = Math.max(right, boxes[i] + reach);
        bottom = Math.max(bottom, boxes[i + 1] + reach);
    }
    return [left, Math.max(top, from), right, Math.min(bottom, to)];
}

export type PageBrush = {
    /** Draws him where he is on the page. `dark`: the page is. `room`: the page's size; the canvas never sticks out of it to the right or at the bottom, or the page could be scrolled there. */
    paint: (him: { write: (into: PageDrawing) => void }, dark: boolean, room?: { width: number; height: number }) => void;
    end: () => void;
};

/**
 * Paints Bimo on a page with a small canvas that goes where he goes: the canvas
 * lies in the page, positioned from the same corner his pixels count from. Null
 * where the browser can't.
 */
export function pageBrushFor(canvas: HTMLCanvasElement, sharpest = SHARPEST): PageBrush | null {
    const shader = startShader(canvas, FRAGMENT);
    if (!shader || shader.gl.getParameter(shader.gl.MAX_FRAGMENT_UNIFORM_VECTORS) < 3 * (BODY_PIECES + EYE_PIECES) + 8) return null;
    const { gl, at } = shader;
    const uniform = { height: at("height"), sharp: at("sharp"), melt: at("melt"), reach: at("reach"), skin: at("skin"), eyes: at("eyes"), boxes: at("boxes"), shapes: at("shapes"), forms: at("forms") };
    const drawing = emptyPageDrawing();
    const moved = new Float32Array(drawing.boxes.length);
    const size = { width: 0, height: 0 };
    /** Where the canvas lies. */
    const spot = { x: NaN, y: NaN };
    return {
        paint(him, dark, room) {
            him.write(drawing);
            const [left, top, right, bottom] = around(drawing);
            if (!(right > left && bottom > top)) {
                canvas.style.visibility = "hidden";
                return;
            }
            canvas.style.visibility = "";
            const dots = Math.min(window.devicePixelRatio || 1, sharpest);
            // Whole dots, for the size and for the place: anything between them would blur him.
            const width = Math.round(Math.max(ROOM.width, Math.ceil((right - left + 2 * AIR) / 50) * 50) * dots);
            const height = Math.round(Math.max(ROOM.height, Math.ceil((bottom - top + 2 * AIR) / 50) * 50) * dots);
            const isResized = canvas.width !== width || canvas.height !== height || size.width !== width / dots;
            if (isResized) {
                canvas.width = width;
                canvas.height = height;
                Object.assign(size, { width: width / dots, height: height / dots });
                canvas.style.width = `${size.width}px`;
                canvas.style.height = `${size.height}px`;
                gl.viewport(0, 0, width, height);
            }
            const holds = left - AIR >= spot.x && right + AIR <= spot.x + size.width && top - AIR >= spot.y && bottom + AIR <= spot.y + size.height;
            if (isResized || !holds) {
                const place = (middle: number, long: number, most = Infinity) => Math.floor(Math.min(middle - long / 2, most - long) * dots) / dots;
                spot.x = place((left + right) / 2, size.width, room?.width);
                spot.y = place((top + bottom) / 2, size.height, room?.height);
                canvas.style.transform = `translate(${spot.x}px,${spot.y}px)`;
            }
            const { x, y } = spot;
            for (let i = 0; i < moved.length; i += 4) {
                moved[i] = drawing.boxes[i] - x;
                moved[i + 1] = drawing.boxes[i + 1] - y;
                moved[i + 2] = drawing.boxes[i + 2];
                moved[i + 3] = drawing.boxes[i + 3];
            }
            gl.disable(gl.SCISSOR_TEST);
            gl.clear(gl.COLOR_BUFFER_BIT);
            gl.enable(gl.SCISSOR_TEST);
            const [x1, y1, x2, y2] = [left - x - AIR, top - y - AIR, right - x + AIR, bottom - y + AIR].map((edge) => Math.round(edge * dots));
            gl.scissor(x1, height - y2, x2 - x1, y2 - y1);
            gl.uniform1f(uniform.height, height);
            gl.uniform1f(uniform.sharp, dots);
            gl.uniform1f(uniform.melt, drawing.melt);
            gl.uniform2f(uniform.reach, Math.max(-1e4, drawing.from - y), Math.min(1e4, drawing.to - y));
            gl.uniform3fv(uniform.skin, dark ? NEON : BLACK);
            gl.uniform3fv(uniform.eyes, dark ? BLACK : NEON);
            gl.uniform4fv(uniform.boxes, moved);
            gl.uniform4fv(uniform.shapes, drawing.shapes);
            gl.uniform4fv(uniform.forms, drawing.forms);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
        },
        end: () => gl.getExtension("WEBGL_lose_context")?.loseContext(),
    };
}
