import { emptyDrawing, PIECES, type Drawing } from "@/lib/helper/bimo/liquid";

/** More dots than this in one of the page's own only costs battery. */
export const SHARPEST = 2;

const VERTEX = "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}";
/**
 * Each piece is a rounded box, an arc or a star, told as its distance from a
 * point. Two distances joined by a soft minimum look like two drops that touch
 * and melt; an eyelid cuts its piece off with round corners.
 */
export const PIECE_SHADER = `float join(float a,float b,float reach){float h=max(reach-abs(a-b),0.)/reach;return min(a,b)-h*h*h*reach/6.;}
float star(vec2 p,float r){
  const vec2 a=vec2(.809017,-.587785),b=vec2(-.809017,-.587785);
  p=vec2(abs(p.x),-p.y);
  p-=2.*max(dot(a,p),0.)*a;
  p-=2.*max(dot(b,p),0.)*b;
  p=vec2(abs(p.x),p.y-r);
  vec2 arm=.52*vec2(.587785,.809017)-vec2(0.,1.);
  return length(p-arm*clamp(dot(p,arm)/dot(arm,arm),0.,r))*sign(p.y*arm.x-p.x*arm.y);
}
float piece(vec2 p,vec4 box,vec4 shape,vec4 form){
  p-=box.xy;
  p=vec2(shape.z*p.x+shape.w*p.y,shape.z*p.y-shape.w*p.x);
  if(abs(shape.y)>.0015){
    float r=1./abs(shape.y),a=min(box.z/r,3.1416);
    p=vec2(abs(p.x),shape.y<0.?-p.y:p.y);
    p.y+=r*.5*(1.-cos(a));
    vec2 q=p-vec2(0.,r);
    if(atan(q.x,-q.y)<a)return max(abs(length(q)-r)-box.w,0.)-shape.x;
    return length(vec2(dot(q,vec2(cos(a),sin(a))),max(abs(dot(q,vec2(sin(a),-cos(a)))-r)-box.w,0.)))-shape.x;
  }
  float tall=box.w+shape.x;
  vec2 q=abs(p)-box.zw;
  float d=length(max(q,0.))+min(max(q.x,q.y),0.)-shape.x*(1.+form.x*clamp(p.y/tall,-1.,1.));
  if(form.y>.001)d=mix(d,star(p,box.w)-shape.x,form.y);
  if(abs(form.z)>.004){
    float up=sign(form.z),corner=shape.x*.5;
    float line=-tall-corner+abs(form.z)*(2.*tall+corner);
    float over=(line-p.y*up)*cos(form.w)+p.x*sin(form.w);
    d=min(-corner,max(d,over))+length(max(vec2(d,over)+corner,0.));
  }
  return d;
}
// Where two drops are about to touch, the distance hardly changes: without this the edge there is a blur.
float inkOf(float d,float sharp){return clamp(.5-d*sharp/clamp(length(vec2(dFdx(d),dFdy(d)))*sharp,.2,1.),0.,1.);}`;
const FRAGMENT = `uniform float height,sharp,melt;
uniform vec4 boxes[${PIECES}],shapes[${PIECES}],forms[${PIECES}];
${PIECE_SHADER}
void main(){
  vec2 p=vec2(gl_FragCoord.x,height-gl_FragCoord.y)/sharp;
  float d=1e3;
  for(int i=0;i<${PIECES};i++)if(shapes[i].x>.2)d=join(d,piece(p,boxes[i],shapes[i],forms[i]),melt);
  float ink=inkOf(d,sharp);
  gl_FragColor=vec4(vec3(.937,1.,0.)*ink,ink);
}`;

/** Left, top, right and bottom of everything that shows, with room for the melt. */
function around({ boxes, shapes, melt }: Drawing): [number, number, number, number] {
    let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < boxes.length; i += 4) {
        // Half again as much roundness: a tapered piece is that much fatter at one end.
        const reach = Math.hypot(boxes[i + 2], boxes[i + 3]) + shapes[i] * 1.5 + melt;
        left = Math.min(left, boxes[i] - reach);
        top = Math.min(top, boxes[i + 1] - reach);
        right = Math.max(right, boxes[i] + reach);
        bottom = Math.max(bottom, boxes[i + 1] + reach);
    }
    return [left, top, right, bottom];
}

/** Starts a drawing that covers the whole canvas with this shader. Null where the browser can't, or could only do it on the processor. */
export function startShader(canvas: HTMLCanvasElement, fragment: string): { gl: WebGLRenderingContext; at: (name: string) => WebGLUniformLocation | null } | null {
    const gl = canvas.getContext("webgl", { antialias: false, powerPreference: "low-power", failIfMajorPerformanceCaveat: true });
    if (!gl?.getExtension("OES_standard_derivatives")) return null;
    const program = gl.createProgram();
    const head = "#extension GL_OES_standard_derivatives : enable\nprecision highp float;\n";
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, head + fragment]] as const) {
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
    return { gl, at: (name) => gl.getUniformLocation(program, name) };
}

/** Paints Bimo on the canvas. Null where the browser can't. */
export function brushFor(canvas: HTMLCanvasElement): { paint: (face: { write: (into: Drawing) => void }) => void; end: () => void } | null {
    const shader = startShader(canvas, FRAGMENT);
    if (!shader) return null;
    const { gl, at } = shader;
    const uniform = { height: at("height"), sharp: at("sharp"), melt: at("melt"), boxes: at("boxes"), shapes: at("shapes"), forms: at("forms") };
    const drawing = emptyDrawing();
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
            face.write(drawing);
            // Wipe it all, then draw only where he is: the black around him costs nothing.
            gl.disable(gl.SCISSOR_TEST);
            gl.clear(gl.COLOR_BUFFER_BIT);
            gl.enable(gl.SCISSOR_TEST);
            const [left, top, right, bottom] = around(drawing).map((edge) => Math.round(edge * sharp));
            gl.scissor(left, height - bottom, right - left, bottom - top);
            gl.uniform1f(uniform.height, height);
            gl.uniform1f(uniform.sharp, sharp);
            gl.uniform1f(uniform.melt, drawing.melt);
            gl.uniform4fv(uniform.boxes, drawing.boxes);
            gl.uniform4fv(uniform.shapes, drawing.shapes);
            gl.uniform4fv(uniform.forms, drawing.forms);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
        },
        end: () => gl.getExtension("WEBGL_lose_context")?.loseContext(),
    };
}
