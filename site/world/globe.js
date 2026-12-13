/* A globe split into day and night, and the glass on top of it, drawn by one WebGL2 context. No borders are drawn.
   Pass 1: backdrop, globe and city dots into a texture (only when the globe or the time has changed).
   Pass 2: copy that texture and redraw only where there is glass. Shapes are distance fields, so pieces that come close join like water.
   Fusion, ripples and rim light follow vitreo's stage, and the effects are vitreo's own GLSL. The stage takes its backdrop from a 2D canvas,
   which is too slow for a globe that turns every frame; this is the example of using the parts in a pass of your own.
   Meridians are 15 degrees apart: one line is one hour of solar time. */
import { EFFECT_GLSL, LENS_EFFECTS } from '@penguinslab/vitreo';
import { LAND } from './land.js';
import { FIELD } from './landmarks.js';
import { VIEW_GLSL } from './views.js';
import { PLANETS, EARTH, SPACE_GLSL, overview, closeUp } from './planets.js';
const RAD = Math.PI / 180, DOTS = 14, MAX = 30, RINGS = 4; // MAX: all glass at once (1 panel, 1 landmark, 16 pieces, 12 droplets)
/** Kinds of glass this globe adds to vitreo's effects. They redraw the globe instead of bending its picture. */
export const OWN_KINDS = ['zoom', 'flip', 'back', 'inner', 'xray', 'heat', 'swap', 'map', 'blocks', 'zones', 'gravity', 'size'];
/** The shader number of a kind: 0 is plain glass, 1 to 12 are the globe's own, then vitreo's effects. */
export const kindIndex = (name) => (OWN_KINDS.includes(name) ? OWN_KINDS.indexOf(name) + 1 : LENS_EFFECTS.indexOf(name) > 0 ? LENS_EFFECTS.indexOf(name) + OWN_KINDS.length : 0);

// the land, filled on a flat longitude/latitude picture
function landMask(w) {
  const c = document.createElement('canvas'); c.width = w; c.height = w / 2;
  const g = c.getContext('2d'), k = w / 3600; g.fillStyle = '#000'; g.fillRect(0, 0, w, w / 2); g.fillStyle = '#fff';
  if ('filter' in g) g.filter = 'blur(1.5px)';
  g.beginPath();
  for (const r of LAND) for (let i = 0; i < r.length; i += 2) { const x = (r[i] + 1800) * k, y = (900 - r[i + 1]) * k; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
  g.fill('evenodd'); return c;
}

const VS = '#version 300 es\nlayout(location=0) in vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
// all coordinates are CSS px from the top left. w is the size of a pixel (smaller inside the magnifier, so lines stay thin)
const BASE = `#version 300 es
precision highp float;precision highp int;
uniform vec2 size;uniform float dpr;uniform vec2 gc;uniform float R;uniform vec3 sun;uniform vec3 dots[${DOTS}];
// a city dot; on the night side its light glows. Premultiplied colour
vec4 dotInk(float d,float k,float w,float night){
  vec4 c=vec4(vec3(1.,.70,.32)*night*.62*exp(-d*d/(120.*k*k)),0.),ink=vec4(.082,.090,.102,1.);
  c=mix(c,ink,smoothstep(8.*k+.6*w,8.*k-.6*w,d));c=mix(c,vec4(1.),smoothstep(7.*k+.6*w,7.*k-.6*w,d));return mix(c,ink,smoothstep(4.*k+.6*w,4.*k-.6*w,d));}
float nightAt(vec2 at,vec3 sn,float face){vec2 p=vec2(at.x-gc.x,gc.y-at.y)/R;return 1.-smoothstep(-.1,.14,dot(vec3(p,face*sqrt(max(0.,1.-dot(p,p)))),sn));}`;
// face: 1 = the near half of the globe, -1 = the far half seen through it
const SCENE = `${VIEW_GLSL}
uniform sampler2D land;
vec3 trueSize(vec3 c,int k,vec2 at,float w); // in planets.js
float dx2(float lon,float st){return abs(fract(lon/st)-.5);} // half a band from its edge, in bands
vec3 earth(vec3 bg,vec3 at0,vec2 rot,vec2 at,float w,vec3 sn,float face){
  float R=at0.z;vec3 col;vec2 p=vec2(at.x-at0.x,at0.y-at.y)/R;float r=length(p);if(r>2.6)return bg;
  float e=smoothstep(1.+.75*w/R,1.-.75*w/R,r);
  col=mode==PLAIN||mode==SWAP||mode==ZONES||mode==GRAVITY?mix(bg,vec3(.56,.76,.86),exp(-max(r-1.,0.)*16.)*.5):mode==XRAY||mode==HEAT?bg+vec3(.10,.30,.40)*exp(-max(r-1.,0.)*16.)*(mode==XRAY?.6:0.):bg;
  if(mode==SIZE)return trueSize(bg,3,at,w);
  if(e>0.){
    float za=sqrt(max(0.,1.-r*r)),z=za*face;
    float s=p.y*cos(rot.y)+z*sin(rot.y),q=z*cos(rot.y)-p.y*sin(rot.y);
    float lat=asin(clamp(s,-1.,1.)),lon=rot.x+atan(p.x,q);
    vec4 bk=vec4(0.);float la=lat,lo=lon;if(mode==BLOCKS){bk=block(lat,lon,R);la=bk.x;lo=bk.y;}
    float m=textureLod(land,vec2(fract(lo/6.2831853+.5),.5-la/3.14159265),max(mode==BLOCKS?2.:0.,log2(170./R))).r;if(mode==SWAP)m=1.-m;
    float l=smoothstep(.42,.58,m),coast=(1.-smoothstep(.0,.34,abs(m-.5)))*smoothstep(20.,90.,R),st=.2617994;
    float dx=abs(fract(lon/st+.5)-.5)*st*cos(lat)*R*max(za,.2),dy=abs(fract(lat/st+.5)-.5)*st*R*max(za,.2);
    float grid=(1.-smoothstep(.3*w,1.1*w,min(dx,dy)))*smoothstep(40.,120.,R),day=smoothstep(-.1,.14,dot(vec3(p,z),sn));
    if(mode==SWAP||mode==BLOCKS)day=mix(day,1.,.6); // bright enough to read at night
    vec3 sea=mix(vec3(.10,.19,.29),vec3(.64,.81,.87),day),ld=mix(vec3(.19,.30,.29),vec3(.87,.88,.72),day),ln=mix(vec3(.34,.46,.52),vec3(.42,.56,.50),day);
    vec3 g=mix(sea,ld,l);g=mix(g,mix(vec3(.24,.36,.47),vec3(.50,.70,.78),day),grid*(1.-l*.45)*.75);g=mix(g,ln,coast*.8);
    if(face>0.){ // the sun on the sea, and an aurora at high latitudes at night (decoration, not a forecast)
      vec3 nrm=vec3(p,z);g+=vec3(1.,.95,.80)*pow(max(dot(nrm,normalize(sn+vec3(0.,0.,1.))),0.),300.)*.34*day*(1.-l);
      float al=(abs(lat)-1.16-.05*sin(lon*5.))/.075,wv=.5+.5*sin(lon*11.+2.*sin(lon*4.));g+=mix(vec3(.10,.95,.62),vec3(.62,.35,1.),smoothstep(-.6,1.3,al))*exp(-al*al)*(1.-day)*(.25+.6*wv);}
    g*=.82+.18*smoothstep(0.,.5,za);
    if(mode==XRAY){ // the far side shows through, in amber
      float s2=p.y*cos(rot.y)-z*sin(rot.y),q2=-z*cos(rot.y)-p.y*sin(rot.y),a2=asin(clamp(s2,-1.,1.)),o2=rot.x+atan(p.x,q2),m2=textureLod(land,vec2(fract(o2/6.2831853+.5),.5-a2/3.14159265),max(0.,log2(170./R))).r;
      g=vec3(.015,.060,.115)+vec3(.02,.12,.17)*pow(1.-za,2.);g+=vec3(1.,.50,.14)*(.34*smoothstep(.42,.58,m2)+.75*(1.-smoothstep(0.,.36,abs(m2-.5))));g+=vec3(.20,.80,.95)*(.17*l+.95*coast+.20*grid);g+=vec3(.35,.85,1.)*.55*pow(1.-za,5.);}
    else if(mode==HEAT){ // warmer toward the equator and under the sun; land more than sea. An illustration, not a measurement
      float y=lat+.07*sin(lon*3.)+.05*sin(lon*7.+lat*6.)+.03*sin(lon*13.-lat*9.),t=.06+.46*pow(max(cos(y),0.),2.2)+(.08+.24*l)*smoothstep(-.15,.9,dot(vec3(p,z),sn))-.13*l*(1.-day);g=iron(floor(t*26.+.5)/26.)*(.80+.20*za);g=mix(g,vec3(1.),coast*.38);}
    else if(mode==MAP){
      float wave=1.-smoothstep(.2*w,1.*w,abs(fract(at.y/7.+.12*sin(at.x*.16))-.5)*7.);g=mix(mix(vec3(.815,.800,.690),vec3(.62,.60,.50),wave*.35*(1.-l)),vec3(.925,.800,.560),l);
      g=mix(g,INK,max(coast*.95,max(grid*.42,hatch(at,(1.-day)*.20,w)*.45)));g*=.86+.14*smoothstep(0.,.4,za);}
    else if(mode==BLOCKS){g=mix(mix(vec3(.08,.20,.42),vec3(.22,.58,.90),day),mix(vec3(.10,.30,.20),vec3(.40,.76,.32),day),step(.5,m));if(abs(la)>1.2)g=mix(vec3(.45,.55,.68),vec3(.96,.98,1.),day);g=brick(g,bk,R)*(.80+.20*smoothstep(0.,.5,za));}
    else if(mode==ZONES){ // 24 bands, as ships keep time: whole hours from UTC
      float n=floor(lon/st+.5),h=mod(floor(utc)+n+48.,24.),u=(lon/st-n)*cos(lat);g=hourInk(h)*mix(.80,1.,l);g=mix(g,g*.55,coast*.7);g=mix(g,vec3(1.),(1.-smoothstep(.4*w,1.4*w,dx2(lon,st)*st*cos(lat)*R*max(za,.2)))*.8);
      float ph=lat/.5236,row=floor(ph+.5);vec2 c=vec2(u*st,(row-ph)*.5236)/.058;int H=int(h+.5);float px=w/(R*max(za,.25)*.058),on=1.-smoothstep(.17-px,.17+px,min(digit(H/10,c+vec2(.82,0.)),digit(H%10,c-vec2(.82,0.))));if(abs(row)<2.5&&R>90.)g=mix(g,h<5.5||h>17.5?vec3(1.):vec3(.10,.10,.16),on);g*=.84+.16*smoothstep(0.,.5,za);}
    col=mix(col,g,e);
  }
  return col;
}${SPACE_GLSL}`;
// ripples: a widening ring pushes and pulls the picture (the same shape as vitreo's)
const RIP = `
uniform vec4 rings[${RINGS}];uniform float ringing;
vec2 rip(vec2 p){vec2 o=vec2(0.);if(ringing<.5)return o;for(int i=0;i<${RINGS};i++){float a=rings[i].z;if(rings[i].w<=0.||a<0.||a>1.6)continue;
  vec2 d=p-rings[i].xy;float l=length(d)+1e-3,x=l-a*380.;o+=d/l*sin(x*.11)*exp(-x*x/3600.)*rings[i].w*(1.-a/1.6);}return o;}`;
const PX = 'vec2 px(){return vec2(gl_FragCoord.x/dpr,size.y-gl_FragCoord.y/dpr);}';
const FS1 = `${BASE}${SCENE}${PX}out vec4 o;void main(){o=vec4(scene(px(),1.,sun,1.),1.);}`;
const VSD = `${BASE}out vec2 at;flat out int id;void main(){id=gl_InstanceID;vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;at=dots[id].xy+c*dots[id].z*28.;vec2 q=at/size*2.-1.;gl_Position=vec4(q.x,-q.y,0.,1.);}`;
const FSD = `${BASE}in vec2 at;flat in int id;out vec4 o;void main(){float k=dots[id].z;if(k<=0.)discard;o=dotInk(length(at-dots[id].xy),k,1.,nightAt(dots[id].xy,sun,1.));}`;
const FSC = `${BASE}${RIP}${PX}uniform sampler2D img;out vec4 o;void main(){vec2 p=px();p+=rip(p);o=vec4(textureLod(img,vec2(p.x,size.y-p.y)/size,0.).rgb,1.);}`;
const FS2 = `${BASE}${SCENE}${RIP}${PX}
out vec4 o;uniform sampler2D img,shape;uniform int n;uniform float flat_;uniform vec3 sun2;uniform float far[${DOTS}]; // sun2: the sun 12 hours from now. far: sizes of the dots on the far side
uniform vec4 box[${MAX}],mat[${MAX}],tint[${MAX}],jel[${MAX}];uniform vec2 rim[${MAX}]; // box: centre and half size. mat: corner radius, kind, blur, 1 for the landmark, .25 for its show. tint: colour and amount. jel: direction and amount of stretch. rim: bend and width of the rim
uniform vec2 light;uniform vec4 track;uniform vec4 knob;uniform float press;                 // track: left, right, height, zero. knob: centre and half size
${EFFECT_GLSL}
float rbox(vec2 p,vec2 h,float r){vec2 q=abs(p)-h+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
vec2 local(int i,vec2 p){vec2 u=p-box[i].xy,c=jel[i].xy;return vec2(dot(u,c),dot(u,vec2(-c.y,c.x)))/jel[i].zw;}
float one(int i,vec2 p){
  if(mat[i].w>.5){vec2 v=local(i,p),c=jel[i].xy,u=vec2(v.x*c.x-v.y*c.y,v.x*c.y+v.y*c.x),h=box[i].zw,q=clamp(u,-h*.99,h*.99);return(textureLod(shape,q/h*.5+.5,0.).r*h.y+length(u-q))*min(jel[i].z,jel[i].w);} // a silhouette from its distance field
  return rbox(local(i,p),box[i].zw,mat[i].x)*min(jel[i].z,jel[i].w);}
float smin(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
float reach(int i){return mat[i].w>.1?1.5:clamp(box[i].z*1.5,7.,30.);} // pieces join across 30px; droplets over less, or they would melt into one lump; a landmark and the show around it not at all
float map(vec2 p){float d=one(0,p);for(int i=1;i<${MAX};i++){if(i>=n)break;d=smin(d,one(i,p),reach(i));}return d;}
vec3 tap(vec2 p,float lod){p+=rip(p);vec2 uv=vec2(p.x,size.y-p.y)/size;if(lod<.2)return textureLod(img,uv,0.).rgb;
  vec2 s=exp2(lod)*.8/(size*dpr);return(textureLod(img,uv,lod).rgb*2.+textureLod(img,uv+s*vec2(1.,.4),lod).rgb+textureLod(img,uv+s*vec2(-.4,1.),lod).rgb+textureLod(img,uv+s*vec2(-1.,-.4),lod).rgb+textureLod(img,uv+s*vec2(.4,-1.),lod).rgb)/6.;}
vec3 lgTap(vec2 p,float lod){return tap(p,lod);}
// the globe drawn afresh, so it stays sharp when magnified
vec3 redraw(vec2 at,float w,vec3 sn,float face){at+=rip(at);vec3 c=scene(at,w,sn,face);
  for(int i=0;i<${DOTS};i++){float k=face>0.?dots[i].z:far[i];if(k<=0.)continue;float d=length(at-dots[i].xy);if(d>28.*k)continue;vec4 q=dotInk(d,k,w,nightAt(dots[i].xy,sn,face));c=c*(1.-q.a)+q.rgb;}return c;}
// the globe cut open. Radii are to scale: inner core .191, outer core .546 of the Earth's radius; colours are illustrative
vec3 inner(vec3 c,vec2 at,float w){
  for(int k=0;k<9;k++)if(k!=3&&sky>.002)c=layers(k,c,at,w);
  vec3 b3=ball[3];vec2 p=vec2(at.x-b3.x,b3.y-at.y)/b3.z;float r=length(p),a=atan(p.y,p.x),b=1.5*w/b3.z;if(r>1.+b)return c;
  vec3 m=mix(vec3(.95,.46,.17),vec3(.56,.17,.13),smoothstep(.546,.985,r))*(1.+.09*sin(a*12.+2.5*sin(r*17.+a*3.)));
  m=mix(mix(vec3(1.,.93,.56),vec3(1.,.66,.20),smoothstep(.191,.546,r)),m,smoothstep(.546-b,.546+b,r));m=mix(vec3(1.,.99,.90),m,smoothstep(.191-b,.191+b,r));
  m=mix(m,vec3(.27,.19,.17),smoothstep(.982-b,.982+b,r));return mix(m,c,smoothstep(1.-b,1.+b,r));}
// what each kind shows: 1 magnifier / 2 twelve hours later / 3 far side / 4 inside / 5 to 12 the modes in views.js / 13 and up: vitreo's effects
vec3 look(int i,vec2 p,vec2 v){
  float kind=mat[i].y,lod=mat[i].z;vec2 c0=box[i].xy,u=p-c0;float r=max(box[i].z,1.),q=mat[i].w>.5?clamp(1.+one(i,p)/(r*.10),0.,1.):length(local(i,p))/r;vec3 c=vec3(0.),e;
  if(kind<.5||q>.95){if(dot(v,v)<.1)c=tap(p,lod);else c=vec3(tap(p+v*.92,lod).r,tap(p+v,lod).g,tap(p+v*1.08,lod).b);}
  if(kind<.5||q>=1.)return c;
  if(kind>12.5)e=lgEffect(int(kind+.5)-12,u,c0,r,q,light);
  else{int n=int(kind+.5);float k=n==1?mix(.42,1.3,smoothstep(.74,1.,q)):mix(.8,1.3,smoothstep(.7,1.,q));vec2 at=c0+u*k;mode=max(n-4,0);e=redraw(at,k,n==2?sun2:sun,n==3?-1.:1.);mode=0;if(n==4)e=inner(e,at,k);}
  return mix(c,e,smoothstep(1.,.95,q));
}
vec3 glass(vec2 p){
  float ds[${MAX}],d=0.;for(int i=0;i<${MAX};i++){if(i>=n)break;ds[i]=one(i,p);d=i==0?ds[0]:smin(d,ds[i],reach(i));}
  if(d>44.)return tap(p,0.);
  float cov=clamp(.5-d*dpr,0.,1.);vec3 col=vec3(0.);
  if(cov<1.){col=tap(p,0.);col*=1.-.20*exp(-max(map(p-vec2(0.,7.)),0.)/11.);}
  if(cov<=0.)return col;
  float dep=max(-d,0.),ws=0.;vec2 g=vec2(0.);vec3 c=vec3(0.);vec4 tc=vec4(0.);
  if(dep<26.){g=vec2(map(p+vec2(1.,0.))-d,map(p+vec2(0.,1.))-d);g/=max(length(g),1e-4);} // flat away from the rim, so no direction is needed there
  for(int i=0;i<${MAX};i++){if(i>=n)break;ds[i]=exp(-max(ds[i],-60.)/9.);ws+=ds[i];}
  for(int i=0;i<${MAX};i++){if(i>=n)break;float w=ds[i]/ws;if(w<.02)continue;
    float t=clamp(dep/max(rim[i].y,1.),0.,1.);c+=w*look(i,p,-g*pow(1.-t,2.4)*rim[i].x*(1.-flat_));tc+=w*tint[i];}
  float y=dot(c,vec3(.2126,.7152,.0722));c=max(mix(vec3(y),c,1.3),0.);c=mix(c,tc.rgb,tc.a);
  // rim light, strongest toward the sun and opposite it. The inner band makes the glass look thick
  float f=dot(g,light),edge=exp(-dep/1.1),soft=exp(-dep/6.),bx=(dep-9.)/4.,band=exp(-bx*bx);
  c+=edge*(.22+.6*f*f)+soft*.10*max(f,0.)+band*(.15*pow(max(f,0.),3.)+.05*pow(max(-f,0.),2.))*(1.-flat_);c-=soft*.07*max(-f,0.);
  return mix(col,c,cov);
}
void main(){
  vec2 p=px(),q=p;
  float kd=1e3;vec2 kn=vec2(0.);
  if(knob.z>0.){kd=rbox(p-knob.xy,knob.zw,knob.w);
    if(kd<0.){vec2 e=vec2(.5,0.);kn=vec2(rbox(p+e-knob.xy,knob.zw,knob.w)-rbox(p-e-knob.xy,knob.zw,knob.w),rbox(p+e.yx-knob.xy,knob.zw,knob.w)-rbox(p-e.yx-knob.xy,knob.zw,knob.w));
      q=p-kn*pow(1.-clamp(-kd/knob.w,0.,1.),1.8)*9.*press*(1.-flat_);}}
  vec3 c=glass(q);
  if(knob.z>0.){
    float a=clamp(.5-(length(vec2(q.x-clamp(q.x,track.x,track.y),q.y-track.z))-2.5)*dpr,0.,1.);
    float lo=min(track.w,knob.x),hi=max(track.w,knob.x),on=step(lo,q.x)*step(q.x,hi);
    c=mix(c,mix(vec3(.082,.090,.102),vec3(.039,.384,.788),on),a*mix(.58,1.,on));
    c=mix(c,vec3(.082,.090,.102),clamp(.5-(rbox(q-vec2(track.w,track.z),vec2(1.,7.),1.))*dpr,0.,1.)*.8);
    float cov=clamp(.5-kd*dpr,0.,1.),dep=max(-kd,0.),f=dot(kn,light);
    c*=1.-.28*exp(-max(rbox(p-knob.xy-vec2(0.,2.),knob.zw,knob.w),0.)/4.)*(1.-cov);
    vec3 k=mix(vec3(1.),c+.10,press);k+=press*exp(-dep/1.1)*(.25+.55*f*f);k-=press*.10*exp(-dep/4.);
    c=mix(c,k,cov);
  }
  o=vec4(c,1.);
}`;

export function createGlobe(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
  if (!gl) document.body.classList.add('no-gl'); // without WebGL2: no globe, plain white panels and dots
  const G = { W: 0, H: 0, R: 1, cx: 0, cy: 0, lon: 0, lat: 0, sun: { lat: 0, lon: 0 }, dots: new Float32Array(DOTS * 3), far: new Float32Array(DOTS), dirty: true, level: 0,
    z: 0, who: EARTH, night: false, away: 0, dark: 0, home: { x: 0, y: 0, R: 1 }, turns: [{ lon: 0, lat: 0 }, ...PLANETS.map((p, i) => ({ lon: i * 70 + 10, lat: 14 }))], turned: 0 }; // z: 0 = close to body `who`, 1 = the whole solar system
  const touch = matchMedia('(pointer: coarse)').matches, rings = new Float32Array(RINGS * 4), born = new Float64Array(RINGS).fill(-1e9);
  let P1, PD, PC, P2, img, fbo, shape, shaped = null, ringAt = 0, ringOn = 0;
  function program(fs, vs = VS) {
    const pr = gl.createProgram();
    for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(pr, s); }
    gl.linkProgram(pr); const u = {};
    for (let i = 0; i < gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(pr, i).name; u[n.replace('[0]', '')] = gl.getUniformLocation(pr, n); }
    return { pr, u };
  }
  function init() {
    if (!gl) return;
    P1 = program(FS1); PD = program(FSD, VSD); PC = program(FSC); P2 = program(FS2);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, landMask(Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE))));
    gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    shape = gl.createTexture(); if (shaped) G.setShape(shaped);
    img = gl.createTexture(); fbo = gl.createFramebuffer(); target();
  }
  /** The landmark's silhouette, as made by landmarks.js */
  G.setShape = (f) => {
    shaped = f; if (!gl) return; gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, shape); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, FIELD, FIELD, 0, gl.RED, gl.FLOAT, f);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  };
  function target() { // where pass 1 goes. Its mipmaps are the blur of frosted glass
    if (!gl || !canvas.width) return;
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, img);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, canvas.width, canvas.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, img, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); G.dirty = true;
  }

  /** Latitude and longitude to a place on screen. z is 1 nearest to the viewer, negative on the far side */
  G.at = (lat, lon, rot = G) => {
    const f = lat * RAD, l = (lon - rot.lon) * RAD, f0 = rot.lat * RAD;
    const x = Math.cos(f) * Math.sin(l), y = Math.cos(f0) * Math.sin(f) - Math.sin(f0) * Math.cos(f) * Math.cos(l), z = Math.sin(f0) * Math.sin(f) + Math.cos(f0) * Math.cos(f) * Math.cos(l);
    return { x: G.cx + x * G.R, y: G.cy - y * G.R, z, ux: x, uy: y };
  };
  /** A place on screen to its longitude; outside the globe, that of the nearest point on its edge */
  G.lonAt = (x, y) => {
    let px = (x - G.cx) / G.R, py = Math.max(-0.7, Math.min(0.7, (G.cy - y) / G.R)); const r = Math.hypot(px, py); if (r > 0.98) { px *= 0.98 / r; py *= 0.98 / r; }
    const z = Math.sqrt(1 - px * px - py * py), f0 = G.lat * RAD; return G.lon + Math.atan2(px, z * Math.cos(f0) - py * Math.sin(f0)) / RAD;
  };
  // touch screens have many pixels, so 1.6x at most; a device that is still slow gets fewer
  const scale = () => Math.min(touch ? 1.6 : 2, devicePixelRatio || 1) * [1, 0.8, 0.62][G.level];
  const fitCanvas = () => { const k = scale(); canvas.width = Math.round(G.W * k); canvas.height = Math.round(G.H * k); target(); };
  /** Sets the camera from z and who. Zooming out shrinks everything around one fixed point, as a camera does */
  const ball = new Float32Array(27), spins = new Float32Array(18); let ms = 0, axes = [1, 1];
  G.place = () => {
    if (!G.W) return; const v = overview(G.W, G.H, ms), [px, py, r1] = v.at[G.who], [hx, hy, R0] = G.who === EARTH ? [G.home.x, G.home.y, G.home.R] : closeUp(G.W, G.H);
    const R = R0 ** (1 - G.z) * r1 ** G.z, k = R / r1, u = (R - r1) / (R0 - r1); G.R = R; G.cx = px + (hx - px) * u; G.cy = py + (hy - py) * u; axes = [v.rx * k, v.ry * k];
    v.at.forEach(([x, y, r], i) => ball.set([G.cx + (x - px) * k, G.cy + (y - py) * k, r * k], i * 3));
    const q = Math.max(0, Math.min(1, (G.z - 0.04) / 0.5)); G.away = G.who === EARTH ? q * q * (3 - 2 * q) : 1; G.dark = G.night ? 1 : G.away; G.dirty = true; // away: how far from the Earth's close view. night: the device prefers dark
  };
  /** A body's place on screen now; 0 is the sun */
  G.body = (i) => ({ x: ball[i * 3], y: ball[i * 3 + 1], r: ball[i * 3 + 2] });
  G.layout = (W, H) => {
    G.W = W; G.H = H;
    const R = Math.min(W * 0.78, H * 0.42); G.home = { x: W / 2, y: H - 44 - R, R }; G.place(); // low enough that the globe's edge lies under the glass at the bottom
    canvas.style.width = `${W}px`; canvas.style.height = `${H}px`; fitCanvas();
  };
  /** Takes the gap between two frames in a row (ms; 0 = not in a row). When 24 of them average over 22ms, the canvas gets one step coarser */
  let sum = 0, cnt = 0, cut = 0;
  G.pace = (ms) => {
    if (ms <= 0 || ms > 250) { sum = cnt = 0; return; }
    G.onpace?.(ms); sum += ms;
    if (++cnt >= 24) { if (sum / cnt > 22 && G.level < 2 && performance.now() > 2500 && performance.now() - cut > 1500) { G.level++; cut = performance.now(); fitCanvas(); } sum = cnt = 0; }
  };
  G.ripple = (x, y, amp = 12) => { const i = ringAt++ % RINGS; rings[i * 4] = x; rings[i * 4 + 1] = y; rings[i * 4 + 3] = amp; born[i] = performance.now(); };
  G.rippling = (now) => born.some((b) => now - b < 1650);
  /** Where the sun is overhead at a time (approximation with the equation of time, within about a degree) */
  G.setTime = (time) => {
    ms = time; if (G.z) G.place();
    const d = new Date(ms), n = (ms - Date.UTC(d.getUTCFullYear(), 0, 1)) / 864e5, b = (2 * Math.PI * (n - 81)) / 365.25;
    const eot = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b); // minutes
    const h = (((ms % 864e5) + 864e5) % 864e5) / 36e5;
    G.utc = h; G.sun = { lat: 23.44 * Math.sin(b), lon: -15 * (h - 12 + eot / 60) }; G.dirty = true;
  };
  function common({ pr, u }, s) {
    gl.useProgram(pr); gl.uniform2f(u.size, G.W, G.H); gl.uniform1f(u.dpr, canvas.width / G.W); gl.uniform2f(u.gc, G.cx, G.cy); gl.uniform1f(u.R, G.R);
    gl.uniform3fv(u.ball, ball); gl.uniform2fv(u.spin, spins); gl.uniform2f(u.orb, ...axes); gl.uniform1f(u.sky, Math.min(1, G.away * 1.6)); gl.uniform1f(u.dark, G.dark); gl.uniform1i(u.who, G.who); gl.uniform1f(u.utc, G.utc); gl.uniform3f(u.sun, s.ux, s.uy, s.z); gl.uniform1i(u.land, 0); gl.uniform1i(u.img, 1); gl.uniform1i(u.shape, 2); gl.uniform3fv(u.dots, G.dots); gl.uniform4fv(u.rings, rings); gl.uniform1f(u.ringing, ringOn);
  }
  // each piece's box, widened to where its shadow and fusion reach. Overlapping boxes form a group, and only inside it is anything drawn
  // a group of three or more is cut into cells, and a cell computes only the glass that reaches it
  const PAD = 46, CELL = 72, hit = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
  function groups(list) {
    const each = list.map((p) => { const w = Math.max(p.hw * p.sx, p.hh * p.sx), [x, y] = p.sx === 1 ? [p.hw, p.hh] : [w, w]; return { p, l: p.x - x - PAD, r: p.x + x + PAD, t: p.y - y - PAD, b: p.y + y + PAD }; });
    const out = each.map((q) => ({ ...q, in: [q] }));
    for (let i = 0; i < out.length; i++) for (let j = out.length - 1; j > i; j--) { const a = out[i], b = out[j];
      if (hit(a, b)) { Object.assign(a, { l: Math.min(a.l, b.l), r: Math.max(a.r, b.r), t: Math.min(a.t, b.t), b: Math.max(a.b, b.b), in: [...a.in, ...b.in] }); out.splice(j, 1); j = out.length; } } // it has grown, so look again from the start
    return out.flatMap((g) => {
      if (g.in.length < 3) return [{ ...g, in: g.in.map((q) => q.p) }];
      const cells = [];
      for (let t = Math.max(0, g.t); t < Math.min(G.H, g.b); t += CELL) for (let l = Math.max(0, g.l); l < Math.min(G.W, g.r); l += CELL) { const c = { l, t, r: Math.min(l + CELL, g.r), b: Math.min(t + CELL, g.b) }; c.in = g.in.filter((q) => hit(q, c)).map((q) => q.p); if (c.in.length) cells.push(c); }
      return cells;
    });
  }
  const box = new Float32Array(MAX * 4), mat = new Float32Array(MAX * 4), tint = new Float32Array(MAX * 4), jel = new Float32Array(MAX * 4), rim = new Float32Array(MAX * 2), NONE = [0, 0, 0, 0];
  /** g: shape and material of all glass now (made by glass.js every frame; the first in the list is the panel) */
  G.render = (g) => {
    if (!gl || gl.isContextLost()) return;
    const s = G.at(G.sun.lat, G.sun.lon), s2 = G.at(G.sun.lat, G.sun.lon + 180);
    if (G.away) { // away from the Earth's close view, light comes from where the sun is in the picture (as in sunward())
      const b = G.body(G.who), o = G.body(0), l = Math.hypot(o.x - b.x, o.y - b.y) || 1, n = Math.hypot(1, 0.62), to = [(o.x - b.x) / l / n, (b.y - o.y) / l / n, 0.62 / n];
      for (const [q, d] of [[s, 1], [s2, -1]]) { const v = [q.ux, q.uy, q.z].map((a, i) => a + (to[i] * d - a) * G.away), w = Math.hypot(...v) || 1; [q.ux, q.uy, q.z] = v.map((a) => a / w); }
    }
    G.turns.forEach((t, i) => spins.set(i === EARTH ? [G.lon * RAD, G.lat * RAD] : [(t.lon + (i === G.who ? G.turned : 0)) * RAD, t.lat * RAD], i * 2));
    const w = canvas.width, h = canvas.height, k = w / G.W;
    for (let i = 0; i < RINGS; i++) rings[i * 4 + 2] = (g.now - born[i]) / 1000;
    ringOn = G.rippling(g.now) ? 1 : 0;
    gl.viewport(0, 0, w, h);
    if (G.dirty) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); common(P1, s); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.BLEND); common(PD, s); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, DOTS); gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, img); gl.generateMipmap(gl.TEXTURE_2D); G.dirty = false;
    }
    common(PC, s); gl.drawArrays(gl.TRIANGLES, 0, 3);
    common(P2, s); const u = P2.u, a = Math.hypot(s.ux, s.uy) || 1;
    gl.uniform3f(u.sun2, s2.ux, s2.uy, s2.z); gl.uniform1fv(u.far, G.far); gl.uniform1f(u.flat_, g.flat ? 1 : 0); gl.uniform2f(u.light, s.ux / a, -s.uy / a); gl.uniform4fv(u.track, g.track); gl.uniform1f(u.press, g.press);
    gl.enable(gl.SCISSOR_TEST);
    for (const q of groups(g.list)) {
      const x0 = Math.max(0, Math.round(q.l * k)), x1 = Math.min(w, Math.round(q.r * k)), y0 = Math.max(0, Math.round(h - q.b * k)), y1 = Math.min(h, Math.round(h - q.t * k)); if (x1 <= x0 || y1 <= y0) continue;
      if (q.in.length > MAX) q.in.length = MAX;
      q.in.forEach((p, i) => { box.set([p.x, p.y, p.hw, p.hh], i * 4); mat.set([p.rad, p.kind, p.frost, p.mark ? 1 : p.apart ? 0.25 : 0], i * 4); tint.set([...p.tint, p.veil], i * 4); jel.set([p.c, p.s, p.sx, p.sy], i * 4); rim.set([p.bend, p.rim], i * 2); });
      gl.uniform1i(u.n, q.in.length); gl.uniform4fv(u.box, box); gl.uniform4fv(u.mat, mat); gl.uniform4fv(u.tint, tint); gl.uniform4fv(u.jel, jel); gl.uniform2fv(u.rim, rim); gl.uniform4fv(u.knob, q.in.includes(g.list[0]) ? g.knob : NONE);
      gl.scissor(x0, y0, x1 - x0, y1 - y0); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.disable(gl.SCISSOR_TEST);
  };
  init();
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => { init(); G.onrestore?.(); });
  return G;
}
