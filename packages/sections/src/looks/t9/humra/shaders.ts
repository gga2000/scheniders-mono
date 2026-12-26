// How lipstick looks on a wall. The cream has a height: a flat bed with fine
// ridges that run with the stroke, and a soft raised rim where it was pushed
// aside. One window light from the upper left finds the ridges.

import { FRAGMENT, PIXELS } from "../gl";

/** Light on a cream whose height changes by `g` (per half stroke). */
const CREAM = `
uniform sampler2D u_noise;
float n(vec2 p){return texture(u_noise,p).r;}
vec2 lit(vec2 g,float h){
  vec3 N=normalize(vec3(-g*.62,1.));
  vec3 L=normalize(vec3(-.52,-.66,.62));
  vec3 H=normalize(L+vec3(0.,0.,1.));
  float d=max(dot(N,L),0.);
  float s=max(dot(N,H),0.);
  float shine=pow(s,110.)*1.05+pow(s,18.)*.20;
  float deep=mix(.80,1.05,smoothstep(.12,.72,h));
  return vec2((.34+1.06*d)*deep,shine);
}
`;

/** A stroke is a band: `v_at` = along and across it, in half widths. */
export const BAND = `${PIXELS}
in vec2 a_p;in vec2 a_at;in vec2 a_dir;in vec2 a_more;
uniform vec2 u_shift;
out vec2 v_at;out vec2 v_dir;out vec2 v_more;
void main(){v_at=a_at;v_dir=a_dir;v_more=a_more;gl_Position=px(a_p+u_shift);}
`;

export const PAINT = `${FRAGMENT}
in vec2 v_at;in vec2 v_dir;in vec2 v_more;
uniform vec3 u_ink;uniform float u_seed;uniform float u_plain;
${CREAM}
float ridges(float u,float v){
  float w=v+(n(vec2(u*.0021+u_seed,.37))-.5)*.16;
  float a=n(vec2(u*.0009+u_seed*1.7,w*.021+.5));
  float b=n(vec2(u*.0017+u_seed*2.3,w*.062+.1));
  float c=n(vec2(u*.0030+u_seed*3.1,w*.150+.7));
  return a*.46+b*.34+c*.20;
}
float inside(float u,float v){
  float ragged=(n(vec2(u*.012+u_seed,v>0.?.21:.71))-.5)*.17+(n(vec2(u*.05+u_seed,v>0.?.33:.83))-.5)*.05;
  vec2 q=vec2(max(0.,.72-(u+.9)),max(0.,abs(v)-.28));
  return .72-length(q)+ragged*smoothstep(-.6,.6,u);
}
float height(float u,float v,float d,float r){
  float side=.5+.62*n(vec2(u*.0045+u_seed*.7,v>0.?.45:.95))+v_more.x*v*1.1;
  float rim=exp(-pow((d-.115)/.075,2.))*max(side,.12);
  return smoothstep(0.,.15,d)*(.30+r*.62)+rim*.62;
}
void main(){
  float u=v_at.x,v=v_at.y,d=inside(u,v);
  if(d<=0.)discard;
  float r=ridges(u,v);
  float thin=smoothstep(v_more.y*1.25-.16,v_more.y*1.25+.02,(r-.28)*2.4+smoothstep(.2,0.,d)*.22);
  float a=smoothstep(0.,.045,d)*thin;
  if(a<=.004)discard;
  float e=.035,f=.022;
  float h=height(u,v,d,r);
  float hu=height(u+e,v,inside(u+e,v),ridges(u+e,v));
  float hv=height(u,v+f,inside(u,v+f),ridges(u,v+f));
  vec2 g=v_dir*(hu-h)/e+vec2(-v_dir.y,v_dir.x)*(hv-h)/f;
  vec2 l=lit(g*.34,h);
  o=u_plain>.5?vec4(l.x*.5,l.y,0.,1.)*a:vec4(u_ink*l.x+vec3(1.,.94,.92)*l.y,1.)*a;
}`;

/** The soft dark a raised stroke throws on the wall, and on older cream. */
export const SHADE = `${FRAGMENT}
in vec2 v_at;in vec2 v_dir;in vec2 v_more;

void main(){
  float v=abs(v_at.y)*1.55;
  float cap=smoothstep(-1.1,-.3,v_at.x);
  float a=(1.-smoothstep(.72,1.5,v))*cap*(1.-smoothstep(.55,1.,v_more.y));

  o=vec4(0.,0.,0.,a);
}`;

/** The whole picture: wall, shade, word, strokes. The word is kept as light
 *  and shine alone, so it can change its colour with the wall. */
export const WALL = `${FRAGMENT}
in vec2 v;
uniform sampler2D u_plaster;uniform sampler2D u_word;uniform sampler2D u_paint;uniform sampler2D u_shade;uniform sampler2D u_noise;
uniform vec3 u_wall;uniform vec3 u_ink;uniform vec2 u_full;
void main(){
  vec2 p=v*u_full,s=vec2(v.x,1.-v.y);
  float light=min(1.12,mix(1.,texture(u_plaster,v).r*2.,.86));
  float grain=(texture(u_noise,p/256.).r-texture(u_noise,(p+vec2(1.5))/256.).r)*.030;
  vec3 c=u_wall*(light+grain)*(1.-texture(u_shade,s).a*.55);
  vec4 w=texture(u_word,s);
  c=c*(1.-w.a)+u_ink*w.r*2.+vec3(1.,.94,.92)*w.g;
  vec4 m=texture(u_paint,s);
  o=vec4(c*(1.-m.a)+m.rgb,1.);
}`;

/** The lipstick itself, turned about its tip. Its tube goes on for as long as
 *  the wall is: past the last ring, one line of the photo is drawn on and on. */
export const STICK = `${PIXELS}
in vec2 a_corner;
uniform vec2 u_tip;uniform vec2 u_hold;uniform vec2 u_long;uniform vec2 u_turn;uniform vec2 u_shift;
out vec2 v;
void main(){
  v=a_corner*vec2(2.6,2.8)-.15;
  vec2 q=(v-u_hold)*u_long;
  gl_Position=px(u_tip+u_shift+vec2(q.x*u_turn.x-q.y*u_turn.y,q.x*u_turn.y+q.y*u_turn.x));
}`;

export const STICK_PHOTO = `${FRAGMENT}
in vec2 v;uniform sampler2D u_photo;uniform vec3 u_ink;uniform float u_soft;uniform float u_dark;
vec2 tube(vec2 p){float past=max(0.,p.y-.733);return p-vec2(past*.916,past);}
void main(){
  if(u_dark>0.){
    float a=0.;
    for(int i=0;i<8;i++){
      float r=float(i)*.785;
      vec2 p=tube(v+vec2(cos(r),sin(r))*u_soft);
      vec2 in_photo=smoothstep(vec2(-.035),vec2(.02),p);
      a+=textureLod(u_photo,p,u_soft*150.).a*in_photo.x*in_photo.y;
    }
    o=vec4(0.,0.,0.,a/8.*u_dark);return;
  }
  vec4 k=texture(u_photo,tube(v));
  if(k.a<.003)discard;
  vec3 c=k.rgb/k.a;
  float red=smoothstep(.42,.62,(c.r-c.g)/max(c.r,.02));
  float white=min(c.g,c.b);
  vec3 dyed=u_ink*(c.r-white)*1.55+vec3(1.,.95,.93)*white*.95;
  o=vec4(mix(c,dyed,red),1.)*k.a;
}`;
