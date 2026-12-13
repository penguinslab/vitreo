/* The solar system behind the globe: where the planets stand today, what they look like, and how long their days and years are.
   Directions are real (mean orbital elements, good to about a degree). Distances and sizes are not to scale, or most planets would be invisible.
   Elements: E. M. Standish, Keplerian elements for 1800 to 2050 (JPL). Days, years and distances: NASA planetary fact sheet. */
const RAD = Math.PI / 180;

// mean longitude (degrees, at J2000), its change per century, longitude of perihelion, eccentricity,
// noon to noon in hours (negative: it turns the other way), year in days, distance from the sun in astronomical units,
// then, for the picture, the orbit's size and the planet's radius as shares of the layout; names in the order of LANGS
export const PLANETS = [
  ['mercury', 252.2503, 149472.6741, 77.4578, 0.20564, 4222.6, 88, 0.387, 0.27, 0.034, ['水星', 'Mercury', '水星', '수성', 'Mercurio', 'Mercure', 'Merkur', 'عطارد']],
  ['venus', 181.9791, 58517.8154, 131.6025, 0.00678, -2802, 224.7, 0.723, 0.36, 0.05, ['金星', 'Venus', '金星', '금성', 'Venus', 'Vénus', 'Venus', 'الزهرة']],
  ['earth', 100.4646, 35999.3724, 102.9377, 0.01671, 24, 365.2, 1, 0.46, 0.055, ['地球', 'Earth', '地球', '지구', 'Tierra', 'Terre', 'Erde', 'الأرض']],
  ['mars', -4.5534, 19140.3027, -23.9436, 0.09339, 24.7, 687, 1.524, 0.56, 0.043, ['火星', 'Mars', '火星', '화성', 'Marte', 'Mars', 'Mars', 'المريخ']],
  ['jupiter', 34.3964, 3034.7461, 14.7285, 0.04839, 9.9, 4331, 5.203, 0.69, 0.115, ['木星', 'Jupiter', '木星', '목성', 'Júpiter', 'Jupiter', 'Jupiter', 'المشتري']],
  ['saturn', 49.9542, 1222.4936, 92.5989, 0.05386, 10.7, 10747, 9.573, 0.81, 0.09, ['土星', 'Saturn', '土星', '토성', 'Saturno', 'Saturne', 'Saturn', 'زحل']],
  ['uranus', 313.2381, 428.482, 170.9543, 0.04726, -17.2, 30589, 19.165, 0.91, 0.065, ['天王星', 'Uranus', '天王星', '천왕성', 'Urano', 'Uranus', 'Uranus', 'أورانوس']],
  ['neptune', -55.12, 218.4595, 44.9648, 0.00859, 16.1, 59800, 30.178, 1, 0.065, ['海王星', 'Neptune', '海王星', '해왕성', 'Neptuno', 'Neptune', 'Neptun', 'نبتون']],
].map(([id, L, rate, peri, e, day, year, au, orbit, r, names]) => ({ id, L, rate, peri, e, day, year, au, orbit, r, names }));
export const EARTH = 3; // bodies are numbered 0 for the sun, then 1 to 8 outward

/** The direction from the sun to a planet at a time: degrees, counterclockwise seen from the north */
export function heading(p, ms) {
  const L = p.L + (p.rate * (ms - 946728000000)) / 3155760000000, M = (L - p.peri) * RAD; // centuries since 2000-01-01 12:00
  return (((L + (2 * p.e * Math.sin(M) + 1.25 * p.e ** 2 * Math.sin(2 * M)) / RAD) % 360) + 360) % 360;
}
/** Sunlight's way to it, in minutes */
export const lightMinutes = (p) => p.au * 8.317;

/** The whole picture on a W x H screen: [x, y, r] of the nine bodies, and the half axes of the largest orbit. Circles, seen from a slant */
export function overview(W, H, ms) {
  const top = 84, low = H - 112, x = W / 2, y = (top + low) / 2; let rx = W / 2 - 28, ry = (low - top) / 2 - 12; ry = Math.min(ry, rx * 1.45); rx = Math.min(rx, ry * 2);
  const u = Math.min(Math.min(rx, ry) * 1.25, (rx + ry) / 2);
  return { rx, ry, at: [[x, y, u * 0.15], ...PLANETS.map((p) => { const a = heading(p, ms) * RAD; return [x + Math.cos(a) * rx * p.orbit, y - Math.sin(a) * ry * p.orbit, Math.max(5, u * p.r)]; })] };
}
/** Where a planet stands when it fills the screen; its card is below it, or beside it on a low screen */
export const closeUp = (W, H) => (H < 520 ? [W * 0.3, H * 0.56, Math.min(W * 0.13, H * 0.3)] : [W / 2, 84 + (H - 84 - 270) / 2, Math.min(W * 0.2, (H - 84 - 270) * 0.4, 170)]);

/** GLSL: space, orbits, the sun and the planets. Needs earth() (globe.js). ball: centre and radius in px. spin: longitude and latitude in the middle */
export const SPACE_GLSL = `
uniform vec3 ball[9];uniform vec2 spin[9];uniform vec2 orb;uniform float sky,dark;uniform int who;
// a number from 0 to 1 for a point of the grid: large primes spread the three integers, shifts mix the bits
float h3(vec3 p){ivec3 g=ivec3(floor(p));uint n=(uint(g.x)*73856093u)^(uint(g.y)*19349663u)^(uint(g.z)*83492791u);n^=n>>15;n*=2246822519u;n^=n>>13;n*=3266489917u;n^=n>>16;return float(n>>8)/16777215.;}
// smooth noise: the eight corners around a point, weighted by how near it is to each
float ns(vec3 x){vec3 g=floor(x),t=smoothstep(0.,1.,x-g);float sum=0.;for(int k=0;k<8;k++){vec3 c=vec3(k&1,(k>>1)&1,k>>2),q=mix(1.-t,t,c);sum+=q.x*q.y*q.z*h3(g+c);}return sum;}
float fbm(vec3 p){return .5*ns(p)+.27*ns(p*2.03+7.)+.15*ns(p*4.1+3.)+.08*ns(p*8.3+1.);}
float orbits(vec2 at,float w){if(sky<.002)return 0.;vec2 q=(at-ball[0].xy)/orb;float l=max(length(q),1e-4),k=1./length(q/(l*orb)),a=0.;
  ${PLANETS.map((p) => `a=max(a,1.-smoothstep(.4*w,1.3*w,abs(l-${p.orbit.toFixed(2)})*k));`).join('')}
  return a*sky;}
vec3 space(vec2 at,float w){
  if(mode==MAP){vec3 c=PAPER*(.97+.06*ns(vec3(at*.06,1.)))-.02*ns(vec3(at*.7,2.));vec2 q=at/58.,i=floor(q),f=(fract(q)-.5)*58.-(vec2(h3(vec3(i,1.)),h3(vec3(i,2.)))-.5)*34.;float s=h3(vec3(i,4.))*dark;if(s>.5)c=mix(c,INK,.7*max((1.-smoothstep(.3*w,1.*w,abs(f.x)))*step(abs(f.y),4.*s),(1.-smoothstep(.3*w,1.*w,abs(f.y)))*step(abs(f.x),4.*s)));
    return mix(c,INK,orbits(at,w)*.6);}
  if(mode==HEAT)return mix(iron(.10),vec3(.30,.16,.42),orbits(at,w)*.6);if(mode==XRAY)return vec3(.010,.030,.060)+vec3(.12,.40,.50)*orbits(at,w)*.7;
  if(mode==GRAVITY){ // a net stretched over space: every body pulls its threads in, the heavier the more
    vec2 q=at;float deep=0.;for(int k=0;k<9;k++){if(k!=who&&sky<.002)continue;vec2 d=at-ball[k].xy;float r=ball[k].z*(k==0?1.9:k>4?1.15:.9),l=length(d)+1e-3,f=r*r*1.5/(l*l/r*.55+l*.5+r*.8);q+=d/l*f;deep+=f/r;}
    vec2 g=abs(fract(q/15.)-.5)*15.;float a=1.-smoothstep(.3*w,1.5*w,7.5-max(g.x,g.y));return mix(vec3(.018,.028,.085)+vec3(.16,.06,.34)*min(deep,1.6)*.6,mix(vec3(.22,.50,.95),vec3(1.,.74,.40),smoothstep(.25,1.2,deep)),a*(.45+.5*min(deep,1.)));}
  vec3 c=mix(vec3(.933,.953,.961),vec3(.030,.043,.090)+vec3(.035,.030,.075)*exp(-length(at/size-vec2(.5,.45))*2.2),dark);
  if(dark>.02)for(int j=0;j<2;j++){float g=j==0?38.:71.;vec2 q=at/g+float(j)*17.3,i=floor(q),f=fract(q)-.5;vec3 h=vec3(h3(vec3(i,1.)),h3(vec3(i,2.)),h3(vec3(i,3.)));
    float d=length(f-(h.xy-.5)*.8)*g,s=(j==0?.55:1.15)*(.5+h.z);c+=dark*step(.45,h3(vec3(i,4.)))*(.35+.65*h.z)*smoothstep(s+.8*w,s-.4*w,d)*mix(vec3(.75,.85,1.),vec3(1.,.9,.75),h.x);}
  c=mix(c,vec3(.55,.66,.86),orbits(at,w)*.42);
  return c;}
// the surface at n, a unit vector that turns with the planet (y: north)
vec3 skin(int k,vec3 n){
  float f,y=n.y;
  if(k==1){f=fbm(n*4.);float h=ns(n*11.);return mix(vec3(.36,.33,.32),vec3(.80,.75,.70),f*1.1)*(1.-.28*smoothstep(.62,.80,h))+.10*smoothstep(.78,.92,h);}
  if(k==2){f=fbm(vec3(n.x*2.,y*5.+n.z,n.z*2.)+fbm(n*2.5)*1.6);return mix(vec3(.80,.56,.27),vec3(1.,.91,.70),smoothstep(.25,.75,f));}
  if(k==4){f=fbm(n*2.6+4.);vec3 c=mix(vec3(.42,.17,.11),vec3(.90,.47,.26),smoothstep(.30,.58,f));c=mix(c,vec3(.96,.70,.48),.4*smoothstep(.55,.8,ns(n*6.)));return mix(c,vec3(.97,.97,.98),smoothstep(.90,.94,abs(y)+.05*ns(n*9.)));}
  if(k==5){f=fbm(vec3(n.x*3.,y*9.,n.z*3.));float b=sin(y*19.+f*2.6)*.5+.5;vec3 c=mix(vec3(.66,.41,.27),vec3(.98,.91,.79),smoothstep(.2,.8,b));c=mix(c,vec3(.70,.55,.47),smoothstep(.72,.98,abs(y)));
    float a=atan(n.z,n.x)-1.5707963;vec2 s=vec2(a*cos(.38)/.27,(asin(y)+.38)/.14);float r=length(s);c=mix(c,vec3(1.,.93,.83),smoothstep(1.5,1.,r)*.7);return mix(c,vec3(.80,.31,.18)*(.85+.3*sin(r*9.)*.4),smoothstep(1.05,.85,r));}
  if(k==6){f=fbm(vec3(n.x*2.,y*7.,n.z*2.));float b=sin(y*15.+f*1.2)*.5+.5;return mix(mix(vec3(.80,.65,.42),vec3(.98,.90,.70),b),vec3(.72,.66,.50),smoothstep(.8,1.,abs(y)));}
  if(k==7)return mix(vec3(.55,.83,.86),vec3(.78,.94,.94),smoothstep(-.2,.9,y)+.06*sin(y*14.));
  f=fbm(vec3(n.x*2.,y*6.,n.z*2.)+2.);vec3 c=mix(vec3(.13,.28,.74),vec3(.31,.53,.95),f*1.1+.15*sin(y*11.));return mix(c,vec3(.95,.97,1.),.75*smoothstep(.66,.78,ns(vec3(n.x*3.,y*15.,n.z*3.)+9.))*smoothstep(.75,.3,abs(y)));}
// toward the sun, with some of the light from the viewer's side, or planets in front of it would be black
vec3 sunward(int k){vec2 d=ball[0].xy-ball[k].xy;return normalize(vec3(normalize(d+1e-3)*vec2(1.,-1.),.62));}
// mean temperatures, -200 to 464 degrees Celsius, on the scale of iron()
const float TEMP[9]=float[9](1.,.66,.88,.50,.41,.36,.32,.25,.24);
// a planet as large as it is next to the sun in the picture; the ring is the size it is drawn at otherwise. The Earth is 1/109 of the sun across
const float TRUE[9]=float[9](1.,.0035,.0087,.0092,.0049,.1005,.0837,.0365,.0354);
vec3 trueSize(vec3 c,int k,vec2 at,float w){float d=length(at-ball[k].xy),r=max(ball[0].z*TRUE[k],.7*w),R=ball[k].z;c=mix(c,vec3(.62,.74,.95),.55*(1.-smoothstep(.4*w,1.3*w,abs(d-R))));return mix(c,k==3?vec3(.55,.82,1.):skin(k,vec3(0.,.25,.97)),smoothstep(r+.6*w,r-.6*w,d));}
vec3 halo(vec3 c,vec2 p,float w,float r,float side){ // Saturn's rings: side 1 is the half in front
  vec2 q=mat2(.940,.342,-.342,.940)*p;if(q.y*side>0.)return c;float l=length(vec2(q.x,q.y*3.1)),b=3.*w/r;if(l<1.2||l>2.4)return c;
  float a=smoothstep(1.28-b,1.30+b,l)*smoothstep(2.28+b,2.25-b,l)*(1.-.85*smoothstep(.045+b,.02,abs(l-1.95)))*(.62+.25*sin(l*38.)*smoothstep(30.,90.,r)+.12*sin(l*95.)*smoothstep(60.,160.,r));
  return mix(c,mix(vec3(.74,.62,.45),vec3(.97,.90,.74),smoothstep(1.3,1.9,l)),clamp(a,0.,.95));}
vec3 body(vec3 c,int k,vec2 at,float w,vec3 sn,float face){
  if(k==3)return earth(c,ball[3],spin[3],at,w,sn,face);
  if(mode==SIZE)return trueSize(c,k,at,w);
  float R=ball[k].z;vec2 p=vec2(at.x-ball[k].x,ball[k].y-at.y)/R;float r=length(p);if(r>2.6)return c;
  bool own=mode==XRAY||mode==HEAT||mode==MAP; // these modes paint the planet themselves
  if(k==6&&!own)c=halo(c,p,w,R,-1.);
  vec3 air=k==1?vec3(.7):skin(k,normalize(vec3(.6,.1,.6)));c=mix(c,air,exp(-max(r-1.,0.)*20.)*(k==1?.12:.38)*step(1.,r+.02)*(own||mode==BLOCKS?0.:1.));
  float e=smoothstep(1.+.75*w/R,1.-.75*w/R,r);
  if(e>0.){float za=sqrt(max(0.,1.-r*r)),z=za*face,ph=spin[k].y,s=p.y*cos(ph)+z*sin(ph),q=z*cos(ph)-p.y*sin(ph),a=spin[k].x,ca=cos(a),sa=sin(a);
    vec3 n=vec3(p.x*ca+q*sa,s,q*ca-p.x*sa);vec4 bk=vec4(0.);if(mode==BLOCKS){bk=block(asin(clamp(s,-1.,1.)),atan(n.x,n.z),R);n=vec3(cos(bk.x)*sin(bk.y),sin(bk.x),cos(bk.x)*cos(bk.y));}
    vec3 g=skin(k,n);float d=dot(vec3(p,z),sn);if(mode==BLOCKS)g=brick(g,bk,R);
    g=g*(.10+.98*smoothstep(-.12,.75,d))*(.74+.26*smoothstep(0.,.55,za))+air*.22*pow(1.-za,3.)*smoothstep(-.1,.5,d);
    if(mode==HEAT){float y=dot(skin(k,n),vec3(.333));g=iron(TEMP[k]+(y-.5)*.16+.07*d)*(.80+.20*za);}
    else if(mode==MAP){float y=dot(skin(k,n),vec3(.333));g=mix(vec3(.93,.83,.62),INK,hatch(at,clamp((1.-smoothstep(-.3,.8,d))*.62+(.62-y)*.55,0.,.9),w)*.85);g=mix(g,INK,1.-smoothstep(1.*w/R,2.2*w/R,1.-r));}
    else if(mode==XRAY){float a1=abs(fract(asin(clamp(s,-1.,1.))/.2618)-.5),a2=abs(fract(atan(n.x,n.z)/.2618)-.5);vec3 t=skin(k,vec3(0.,.25,.97));g=vec3(.02,.07,.12)+t*(.30*pow(1.-za,1.6)+.55*smoothstep(.40,.48,max(a1,a2))*smoothstep(26.,60.,R)*(.3+.7*za));float o=k>4?(k>6?.72:.24):k==1?.83:.53;g=mix(g,vec3(1.,.62,.22),.65*smoothstep(o,o-.22,r)*(.6+.4*r/o));}
    c=mix(c,g,e);}
  if(k==6){if(!own)c=halo(c,p,w,R,1.);else{vec2 q=mat2(.940,.342,-.342,.940)*p;float l=length(vec2(q.x,q.y*3.1)),b=1.3*w/R;vec3 i=mode==MAP?INK:mode==HEAT?iron(.16):vec3(.45,.80,.95);if(r>1.||q.y<0.)for(int j=0;j<4;j++)c=mix(c,i,.85*(1.-smoothstep(.2*b,b,abs(l-1.35-float(j)*.28))));}}
  return c;}
vec3 star(vec3 c,vec2 at,float w){
  float R=ball[0].z;vec2 p=(at-ball[0].xy)/R;float r=length(p);if(r>7.)return c;
  float a=atan(p.y,p.x);
  if(mode==MAP){float f=.5+.5*cos(a*16.),ray=step(1.12,r)*(1.-smoothstep(0.,.10,r-1.25-.75*pow(f,3.)))*(1.-smoothstep(.2,.55,abs(fract(a/.0654)-.5)*1.4));c=mix(c,INK,ray*.8);float e=smoothstep(1.+w/R,1.-w/R,r);c=mix(c,mix(vec3(.95,.72,.34),INK,max(hatch(at,.16+.22*r*r,w)*.7,1.-smoothstep(w/R,2.4*w/R,1.-r))),e);return c;}
  if(mode==HEAT){c=mix(c,iron(1.-.85*smoothstep(1.,2.6,r)),smoothstep(2.6,1.,r));return c;}
  if(mode==XRAY){float e=smoothstep(1.+w/R,1.-w/R,r);return c+vec3(1.,.60,.20)*(.45*exp(-max(r-1.,0.)*3.)*(1.-e)+e*(.22+.9*smoothstep(.30,.20,r)+.25*smoothstep(.06,0.,abs(r-.7))+.6*pow(r,9.)));}
  c+=sky*(vec3(1.,.55,.16)*.75*exp(-max(r-1.,0.)*2.4)+vec3(1.,.42,.12)*.28*exp(-max(r-1.,0.)*.75)*(1.+.22*sin(a*9.)+.14*sin(a*17.+1.)));
  float e=smoothstep(1.+w/R,1.-w/R,r);if(e>0.){float f=fbm(vec3(p*3.4,sqrt(max(0.,1.-r*r))*3.4));c=mix(c,mix(vec3(1.,.50,.10),vec3(1.,.93,.60),smoothstep(.25,.72,f)*(1.-.55*r*r)+.12),e);}
  return c;}
// cut open: radii of the cores are rough and the colours illustrative
vec3 layers(int k,vec3 c,vec2 at,float w){
  float R=ball[k].z;vec2 p=(at-ball[k].xy)/R;float r=length(p),b=1.5*w/R,a=atan(p.y,p.x);if(r>1.+b)return c;bool gas=k>4;
  float r1=gas?.24:.2,r2=k==1?.83:gas?.72:.53;vec3 m=gas?mix(vec3(.96,.72,.50),skin(k,vec3(0.,.2,1.)),smoothstep(r2,1.,r)):mix(vec3(.95,.46,.17),vec3(.52,.18,.13),smoothstep(r2,.97,r));
  if(k==0){r1=.25;r2=.7;m=mix(vec3(1.,.60,.15),vec3(1.,.38,.08),smoothstep(r2,1.,r))*(1.+.12*sin(a*16.)*sin(r*40.));}
  vec3 mid=k>6?vec3(.42,.80,.90):gas?vec3(.62,.66,.78):vec3(1.,.72,.26);if(k==0)mid=vec3(1.,.82,.36);
  m=mix(mid,m,smoothstep(r2-b,r2+b,r));m=mix(vec3(1.,.98,.88),m,smoothstep(r1-b,r1+b,r));return mix(m,c,smoothstep(1.-b,1.+b,r));}
vec3 scene(vec2 at,float w,vec3 sn,float face){
  vec3 c=space(at,w);
  if(sky>.002){c=star(c,at,w);for(int k=1;k<9;k++)if(k!=who)c=body(c,k,at,w,sunward(k),face);}
  return body(c,who,at,w,sn,face);}`;
