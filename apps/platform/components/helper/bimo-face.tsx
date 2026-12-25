"use client";

import { useEffect, useRef } from "react";
import { useReducedMotion } from "framer-motion";
import { useLanguage } from "@/components/providers/language-provider";
import { Face, PIECES, type Mood } from "@/lib/helper/face";

/** His room, from the height of the panel's top row, once there is much to read, up to a tall screen's; and his size in each. */
const ROOMS = [
    { height: 64, size: 0.27 },
    { height: 320, size: 1 },
    { height: 500, size: 1.35 },
] as const;
const [SMALLEST, , LARGEST] = ROOMS;
/** Never more of the panel than this. */
const SHARE = "42%";
/** The first line starts 20 px under his room. His eyes may hang this far into that gap. */
const OVERHANG = 12;
/** The drawing reaches below his room, for what falls off him. */
const CANVAS_HEIGHT = 580;
const SHARPEST = 2;

function sizeIn(height: number): number {
    const next = Math.max(1, ROOMS.findIndex((room) => height <= room.height));
    const [from, to] = [ROOMS[next - 1], ROOMS[next]];
    return from.size + ((to.size - from.size) * (height - from.height)) / (to.height - from.height);
}

const VERTEX = "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}";
/**
 * Each piece is a rounded box or an arc, told as its distance from a point. Two
 * distances joined by a soft minimum look like two drops that touch and melt.
 */
const FRAGMENT = `precision highp float;
uniform float height,sharp,melt;
uniform vec4 boxes[${PIECES}],shapes[${PIECES}];
float join(float a,float b){float h=max(melt-abs(a-b),0.)/melt;return min(a,b)-h*h*h*melt/6.;}
float piece(vec2 p,vec4 box,vec4 shape){
  p-=box.xy;
  p=vec2(shape.z*p.x+shape.w*p.y,shape.z*p.y-shape.w*p.x);
  if(shape.y>.0015){
    float r=1./shape.y,a=min(box.z*shape.y,3.);
    p.y-=r*.5*(1.-cos(a));
    p.x=abs(p.x);
    vec2 q=p-vec2(0.,r);
    if(atan(q.x,-q.y)<a)return max(abs(length(q)-r)-box.w,0.)-shape.x;
    return length(vec2(dot(q,vec2(cos(a),sin(a))),max(abs(dot(q,vec2(sin(a),-cos(a)))-r)-box.w,0.)))-shape.x;
  }
  vec2 q=abs(p)-box.zw;
  return length(max(q,0.))+min(max(q.x,q.y),0.)-shape.x;
}
void main(){
  vec2 p=vec2(gl_FragCoord.x,height-gl_FragCoord.y)/sharp;
  float d=1e3;
  for(int i=0;i<${PIECES};i++)if(shapes[i].x>.2)d=join(d,piece(p,boxes[i],shapes[i]));
  float ink=clamp(.5-d*sharp,0.,1.);
  gl_FragColor=vec4(vec3(.937,1.,0.)*ink,ink);
}`;

/** Left, top, right and bottom of everything that shows, with room for the melt. */
function around(boxes: Float32Array, shapes: Float32Array, melt: number): [number, number, number, number] {
    let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < boxes.length; i += 4) {
        const reach = Math.hypot(boxes[i + 2], boxes[i + 3]) + shapes[i] + melt;
        left = Math.min(left, boxes[i] - reach);
        top = Math.min(top, boxes[i + 1] - reach);
        right = Math.max(right, boxes[i] + reach);
        bottom = Math.max(bottom, boxes[i + 1] + reach);
    }
    return [left, top, right, bottom];
}

/** Draws a face on the canvas. Null where the browser can't, or could only do it on the processor. */
function painter(canvas: HTMLCanvasElement): { paint: (face: Face) => void; end: () => void } | null {
    const gl = canvas.getContext("webgl", { antialias: false, powerPreference: "low-power", failIfMajorPerformanceCaveat: true });
    if (!gl) return null;
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
        const shader = gl.createShader(type);
        if (!shader) return null;
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, "a");
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

    const at = (name: string) => gl.getUniformLocation(program, name);
    const uniform = { height: at("height"), sharp: at("sharp"), melt: at("melt"), boxes: at("boxes"), shapes: at("shapes") };
    const boxes = new Float32Array(PIECES * 4);
    const shapes = new Float32Array(PIECES * 4);
    return {
        paint(face) {
            const sharp = Math.min(window.devicePixelRatio || 1, SHARPEST);
            const width = Math.round(canvas.clientWidth * sharp);
            const height = Math.round(canvas.clientHeight * sharp);
            if (canvas.width !== width || canvas.height !== height) {
                canvas.width = width;
                canvas.height = height;
                gl.viewport(0, 0, width, height);
            }
            const melt = face.write(boxes, shapes);
            // Wipe it all, then draw only where he is: the black around him costs nothing.
            gl.disable(gl.SCISSOR_TEST);
            gl.clear(gl.COLOR_BUFFER_BIT);
            gl.enable(gl.SCISSOR_TEST);
            const [left, top, right, bottom] = around(boxes, shapes, melt).map((edge) => Math.round(edge * sharp));
            gl.scissor(left, height - bottom, right - left, bottom - top);
            gl.uniform1f(uniform.height, height);
            gl.uniform1f(uniform.sharp, sharp);
            gl.uniform1f(uniform.melt, melt);
            gl.uniform4fv(uniform.boxes, boxes);
            gl.uniform4fv(uniform.shapes, shapes);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
        },
        end: () => gl.getExtension("WEBGL_lose_context")?.loseContext(),
    };
}

/**
 * Bimo at the top of his panel (lib/helper/face.ts moves him). He lives in
 * whatever room the conversation leaves: big while there is little to read,
 * small once there is much. Room is his before it is anyone's (hence the big
 * flex-grow). `words` is what is being typed or said: every change moves him. It goes first in a positioned column: the drawing covers
 * the column's top, so what flies off him is not cut at the edge of his room.
 */
export function BimoFace({ mood, words }: { mood: Mood; words: string }) {
    const roomRef = useRef<HTMLDivElement>(null);
    const faceRef = useRef<{ go: (mood: Mood) => void; notice: () => void } | null>(null);
    const { language } = useLanguage();
    const still = useReducedMotion() ?? false;
    /** The mood now, for a drawing that starts later: it must not start again on every mood. */
    const moodRef = useRef(mood);

    useEffect(() => {
        const room = roomRef.current;
        if (!room) return;
        // Made here and not in the markup: a canvas gives its drawing context only once.
        const canvas = document.createElement("canvas");
        canvas.setAttribute("aria-hidden", "true");
        canvas.className = "pointer-events-none absolute inset-x-0 top-0 w-full";
        canvas.style.height = `${CANVAS_HEIGHT}px`;
        // A graphics card that starts over takes the drawing with it: back to the still eyes.
        canvas.addEventListener("webglcontextlost", () => canvas.remove());
        const brush = painter(canvas);
        if (!brush) return; // The still eyes in the markup stay.
        room.append(canvas);

        const face = new Face(language === "ar");
        const place = () => {
            const height = room.offsetHeight;
            // Small, he sits in the top row, between the panel's name and its buttons; grown, in the middle of what is under it.
            const under = Math.min(SMALLEST.height, height - SMALLEST.height);
            const aside = 0.12 * (1 - under / SMALLEST.height);
            face.place(room.offsetWidth * (0.5 + aside), (height + under) / 2, sizeIn(height), height + OVERHANG);
        };
        const redraw = () => {
            face.still(moodRef.current);
            brush.paint(face);
        };
        const size = new ResizeObserver(() => {
            place();
            if (still) redraw();
            // Now and not on the next frame: a card just took his room, and he would show over it for that one.
            else brush.paint(face);
        });
        place();
        size.observe(room);

        let frame = 0;
        if (still) {
            faceRef.current = { go: redraw, notice: () => {} };
            redraw();
        } else {
            faceRef.current = face;
            // How the last answer went is old news when the panel opens again.
            if (moodRef.current !== "done" && moodRef.current !== "sorry") face.go(moodRef.current);
            let last = performance.now();
            const loop = (now: number) => {
                // A tab that comes back after an hour does not play the hour.
                face.step(Math.min((now - last) / 1000, 0.05));
                last = now;
                brush.paint(face);
                frame = requestAnimationFrame(loop);
            };
            frame = requestAnimationFrame(loop);
        }
        return () => {
            cancelAnimationFrame(frame);
            size.disconnect();
            faceRef.current = null;
            canvas.remove();
            brush.end();
        };
    }, [language, still]);

    useEffect(() => {
        if (moodRef.current === mood) return;
        moodRef.current = mood;
        faceRef.current?.go(mood);
    }, [mood]);

    useEffect(() => {
        if (words) faceRef.current?.notice();
    }, [words]);

    return (
        <div ref={roomRef} data-mood={mood} style={{ flex: `1000 0 ${SMALLEST.height}px`, maxHeight: `min(${LARGEST.height}px, ${SHARE})` }} className="group flex items-center justify-center">
            <svg viewBox="0 0 170 150" aria-hidden="true" className="h-[47%] fill-[#EFFF00] group-has-[canvas]:hidden">
                <rect width="54" height="150" rx="27" />
                <rect x="116" width="54" height="150" rx="27" />
            </svg>
        </div>
    );
}
