/** Rounded boxes painted at once for one pool, and strokes of the picture in it. */
export const BOXES = 20;
export const STROKES = 6;

export const VERTEX = "attribute vec2 corner;void main(){gl_Position=vec4(corner,0.,1.);}";

/**
 * Every pixel asks how far it is from the liquid's edge. Boxes that come close
 * are joined by a smooth minimum: that is what makes them melt. Their colours do
 * not mix: the seam between two stays sharp. Positions are CSS pixels, y down.
 *
 * box: middle, half width, half height. form: radius, turn as cos and sin, and
 * 1 for a real part of the page, which is joined but never painted on, or only
 * by the picture when that is wanted.
 */
export const FRAGMENT = `#extension GL_OES_standard_derivatives : enable
precision highp float;
uniform float height,scale,melt,time;
uniform int boxes,strokes,overPage;
uniform vec4 box[${BOXES}],form[${BOXES}];
uniform vec3 colour[${BOXES}];
uniform vec4 stroke[${STROKES}],strokeForm[${STROKES}];
uniform vec3 pictureColour;
uniform int cover;
uniform vec4 coverBox,coverAt;
uniform float coverRadius;
uniform vec3 coverColour;

float roundBox(vec2 p,vec2 half_,float r){vec2 q=abs(p)-half_+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
vec2 turned(vec2 p,vec4 b,vec4 f){p-=b.xy;return vec2(f.y*p.x+f.z*p.y,f.y*p.y-f.z*p.x);}
float arc(vec2 p,float half_,float bend,float thick){
 float R=1./abs(bend),a=min(half_/R,3.);
 p=vec2(abs(p.x),bend<0.?-p.y:p.y);p.y+=R*.5*(1.-cos(a));
 vec2 q=p-vec2(0.,R);
 if(atan(q.x,-q.y)<a)return abs(length(q)-R)-thick;
 return length(q-R*vec2(sin(a),-cos(a)))-thick;
}
void main(){
 vec2 p=vec2(gl_FragCoord.x,height-gl_FragCoord.y)/scale;
 float d=1e4,page=1e4;vec3 c=vec3(0.);
 if(cover>0){
  float edge=roundBox(p-coverBox.xy,coverBox.zw,coverRadius),front;
  if(cover==1){vec2 q=p-coverAt.xy;float a=atan(q.y,q.x);front=length(q)-coverAt.z-coverAt.w*(sin(a*3.+time*5.)+.6*sin(a*5.-time*7.)+.35*sin(a*9.+time*4.));}
  else front=p.x-coverAt.x-coverAt.w*(sin(p.y*.045+time*7.)+.5*sin(p.y*.09-time*9.));
  d=max(edge,front);c=coverColour;
 }
 for(int i=0;i<${BOXES};i++){
  if(i>=boxes)break;
  float e=roundBox(turned(p,box[i],form[i]),box[i].zw,form[i].x);
  if(form[i].w>.5)page=min(page,e);
  float h=max(melt-abs(d-e),0.)/melt;
  c=mix(c,colour[i],smoothstep(-1.5,1.5,d-e));
  d=min(d,e)-h*h*h*melt/6.;
 }
 float ink=clamp(.5-d*scale/clamp(length(vec2(dFdx(d),dFdy(d)))*scale,.2,1.),0.,1.);
 float liquid=ink;
 ink*=clamp((page+1.6)*scale,0.,1.);
 float m=1e4;
 for(int i=0;i<${STROKES};i++){
  if(i>=strokes)break;
  vec2 q=turned(p,stroke[i],strokeForm[i]);
  float e=abs(strokeForm[i].w)>.002?arc(q,stroke[i].z,strokeForm[i].w,strokeForm[i].x):roundBox(q,stroke[i].zw,strokeForm[i].x);
  float h=max(3.-abs(m-e),0.)/3.;m=min(m,e)-h*h*h*.5;
 }
 float drawn=clamp(.5-m*scale,0.,1.)*(overPage>0?liquid:ink);
 ink=max(ink,drawn);
 gl_FragColor=vec4(mix(c,pictureColour,ink>0.?drawn/ink:0.)*ink,ink);
}`;
