import { rgbOf } from "./colour";
import type { Shape } from "./piece";
import type { Pool } from "./pool";
import { BOXES, FRAGMENT, STROKES, VERTEX } from "./shader";

/** Sharper than this nobody sees on moving liquid, and it costs four times the work. */
const SHARPEST = 2;

export interface Painter {
    canvas: HTMLCanvasElement;
    /** The graphics card is ready for it; asking never makes the page wait. */
    ready: () => boolean;
    paint: (pools: Iterable<Pool>) => void;
    /** The last frames were slow: fewer pixels from here on. */
    ease: () => void;
    /** Nothing moves: gives its memory back. */
    rest: () => void;
}

/** Null where the browser would paint it without a graphics card: there it would only be slow. */
export function createPainter(): Painter | null {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const gl = canvas.getContext("webgl", { antialias: false, premultipliedAlpha: true, failIfMajorPerformanceCaveat: true });
    const program = gl?.createProgram();
    if (!gl || !program || !gl.getExtension("OES_standard_derivatives")) return null;
    const inParallel = gl.getExtension("KHR_parallel_shader_compile");
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
        const shader = gl.createShader(type);
        if (!shader) return null;
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
    }
    gl.linkProgram(program);

    const boxes = new Float32Array(BOXES * 4);
    const forms = new Float32Array(BOXES * 4);
    const colours = new Float32Array(BOXES * 3);
    const strokes = new Float32Array(STROKES * 4);
    const strokeForms = new Float32Array(STROKES * 4);
    const places = new Map<string, WebGLUniformLocation | null>();
    const at = (name: string) => {
        let place = places.get(name);
        if (place === undefined) places.set(name, (place = gl.getUniformLocation(program, name)));
        return place;
    };
    let state: "waiting" | "ready" | "broken" = "waiting";
    let most = SHARPEST;
    let scale = 1;

    const ready = () => {
        if (gl.isContextLost()) return false;
        if (state === "waiting") {
            if (inParallel && !gl.getProgramParameter(program, inParallel.COMPLETION_STATUS_KHR)) return false;
            state = gl.getProgramParameter(program, gl.LINK_STATUS) ? "ready" : "broken";
            if (state === "ready") prepare();
        }
        return state === "ready";
    };
    const prepare = () => {
        gl.useProgram(program);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        const corner = gl.getAttribLocation(program, "corner");
        gl.enableVertexAttribArray(corner);
        gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.clearColor(0, 0, 0, 0);
    };

    const paintPool = (pool: Pool) => {
        const melt = Math.max(1, pool.melt.at);
        let count = 0;
        // Only the part of the screen the liquid is on is worked out.
        let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
        const reach = ({ x, y, w, h }: Omit<Shape, "r">, turned = false) => {
            const [wide, high] = turned ? [Math.hypot(w, h), Math.hypot(w, h)] : [w, h];
            left = Math.min(left, x - wide - melt);
            right = Math.max(right, x + wide + melt);
            top = Math.min(top, y - high - melt);
            bottom = Math.max(bottom, y + high + melt);
        };
        const put = (shape: Shape, cos: number, sin: number, [r, g, b]: readonly [number, number, number], page: 0 | 1) => {
            if (count >= BOXES) return;
            boxes.set([shape.x, shape.y, shape.w, shape.h], count * 4);
            forms.set([shape.r, cos, sin, page], count * 4);
            colours.set([r, g, b], count * 3);
            count++;
        };
        for (const piece of pool.pieces) {
            piece.write((x, y, w, h, r, cos, sin, colour) => {
                put({ x, y, w, h, r }, cos, sin, colour, 0);
                reach({ x, y, w, h }, sin !== 0);
            });
        }
        const cover = pool.cover;
        const covered = cover?.box();
        if (covered) reach(covered);
        if (left > right) return;
        for (const [part, { colour, r }] of pool.joined) {
            const place = part.getBoundingClientRect();
            if (place.width === 0) continue;
            const [w, h] = [place.width / 2, place.height / 2];
            put({ x: place.x + w, y: place.y + h, w, h, r: Math.min(r ?? h, w, h) }, 1, 0, colour, 1);
        }

        const wide = canvas.width;
        const high = canvas.height;
        const x = Math.max(0, Math.floor(left * scale));
        const y = Math.max(0, Math.floor(high - bottom * scale));
        const width = Math.min(wide, Math.ceil(right * scale)) - x;
        const height = Math.min(high, Math.ceil(high - top * scale)) - y;
        if (width <= 0 || height <= 0) return;
        gl.scissor(x, y, width, height);

        gl.uniform1f(at("height"), high);
        gl.uniform1f(at("scale"), scale);
        gl.uniform1f(at("melt"), melt);
        gl.uniform1f(at("time"), pool.time);
        gl.uniform1i(at("boxes"), count);
        gl.uniform4fv(at("box"), boxes);
        gl.uniform4fv(at("form"), forms);
        gl.uniform3fv(at("colour"), colours);
        const drawn = pool.picture?.strokes().filter((s) => s.r > 0.15).slice(0, STROKES) ?? [];
        drawn.forEach((s, i) => {
            strokes.set([s.x, s.y, s.w, s.h], i * 4);
            strokeForms.set([s.bend ? s.r : Math.min(s.r, s.w, s.h), Math.cos(s.turn), Math.sin(s.turn), s.bend], i * 4);
        });
        gl.uniform1i(at("strokes"), drawn.length);
        gl.uniform1i(at("overPage"), pool.picture?.overPage ? 1 : 0);
        gl.uniform4fv(at("stroke"), strokes);
        gl.uniform4fv(at("strokeForm"), strokeForms);
        const [pr, pg, pb] = pool.picture?.colour ?? rgbOf("#fff");
        gl.uniform3f(at("pictureColour"), pr, pg, pb);
        gl.uniform1i(at("cover"), cover && covered ? (cover.how === "spread" ? 1 : 2) : 0);
        if (cover && covered) {
            gl.uniform4f(at("coverBox"), covered.x, covered.y, covered.w, covered.h);
            gl.uniform4f(at("coverAt"), cover.how === "spread" ? cover.x : cover.reach, cover.y, cover.reach, cover.wave);
            gl.uniform1f(at("coverRadius"), Math.min(covered.r, covered.w, covered.h));
            gl.uniform3f(at("coverColour"), ...cover.colour);
        }
        gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    return {
        canvas,
        ready,
        paint(pools) {
            if (!ready()) return;
            scale = Math.min(devicePixelRatio || 1, most);
            const wide = Math.max(1, Math.round(canvas.clientWidth * scale));
            const high = Math.max(1, Math.round(canvas.clientHeight * scale));
            if (canvas.width !== wide || canvas.height !== high) {
                canvas.width = wide;
                canvas.height = high;
                gl.viewport(0, 0, wide, high);
            }
            gl.disable(gl.SCISSOR_TEST);
            gl.clear(gl.COLOR_BUFFER_BIT);
            gl.enable(gl.SCISSOR_TEST);
            for (const pool of pools) paintPool(pool);
        },
        ease() {
            most = Math.max(0.75, Math.min(devicePixelRatio || 1, most) * 0.7);
        },
        rest() {
            canvas.width = canvas.height = 1;
        },
    };
}
