/* Ways of seeing: what the globe's own lenses show. A lens draws the scene again in another mode, so every city, planet and orbit under it changes,
   not just the picture of it. Temperatures of the planets: NASA planetary fact sheet. Sizes against the sun: the same. */
export const VIEWS = ['plain', 'xray', 'heat', 'swap', 'map', 'blocks', 'zones', 'gravity', 'size'];

/** GLSL: the helpers of the modes. mode is set by look() in globe.js just before it draws the scene; everything else draws with mode 0 */
export const VIEW_GLSL = `
int mode=0;uniform float utc; // utc: hours
const int PLAIN=0,XRAY=1,HEAT=2,SWAP=3,MAP=4,BLOCKS=5,ZONES=6,GRAVITY=7,SIZE=8;
const vec3 PAPER=vec3(.945,.880,.735),INK=vec3(.270,.165,.090);
// a thermal camera: black, violet, red, yellow, white
vec3 iron(float t){t=clamp(t,0.,1.);return clamp(vec3(1.55*t+.10*sin(t*6.2831),t*t*1.35-.22*sin(t*3.1416)*t,.62*sin(min(t*2.4,1.)*3.1416)+pow(max(t-.72,0.)/.28,2.)),0.,1.);}
// engraved shading: the darker, the more and the thicker the lines. d: 0 paper to 1 ink
float hatch(vec2 at,float d,float w){float a=abs(fract((at.x+at.y)/5.5)-.5)*5.5,b=abs(fract((at.x-at.y)/5.5)-.5)*5.5;return max(1.-smoothstep(d*2.3-.5*w,d*2.3+.7*w,a),step(.52,d)*(1.-smoothstep((d-.5)*3.2-.5*w,(d-.5)*3.2+.7*w,b)));}
// one digit as seven rounded strokes: p from -.5 to .5 across and -1 to 1 down; gives the distance to the nearest stroke
float seg(vec2 p,vec2 a,vec2 b){vec2 d=b-a;return length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.));}
float digit(int n,vec2 p){
  const int ON[10]=int[10](63,6,91,79,102,109,125,7,127,111);const vec2 P[6]=vec2[6](vec2(-.5,-1.),vec2(.5,-1.),vec2(.5,0.),vec2(.5,1.),vec2(-.5,1.),vec2(-.5,0.));
  float d=1e3;for(int i=0;i<7;i++)if(((ON[n]>>i)&1)==1)d=min(d,i<6?seg(p,P[i],P[(i+1)%6]):seg(p,P[5],P[2]));return d;}
// the colours of a day: night, dawn, noon, dusk
vec3 hourInk(float h){const vec3 C[8]=vec3[8](vec3(.07,.09,.28),vec3(.16,.16,.45),vec3(.96,.56,.60),vec3(.99,.84,.50),vec3(.55,.83,.96),vec3(.98,.80,.42),vec3(.93,.42,.33),vec3(.33,.18,.50));float a=mod(h,24.)/3.;int i=int(a);return mix(C[i%8],C[(i+1)%8],fract(a));}
// blocks: rows of equal height, as square as they can be on a sphere. Gives the middle of the block (latitude, longitude) and where in it we are
vec4 block(float lat,float lon,float R){float rows=clamp(floor(3.14159*R/(R>90.?30.:8.)),6.,40.),st=3.14159265/rows,la=(floor(lat/st)+.5)*st,n=max(3.,floor(6.2831853*cos(la)/st)),sl=6.2831853/n,lo=(floor(lon/sl)+.5)*sl;return vec4(la,lo,(lon-lo)/sl,(lat-la)/st);}
vec3 brick(vec3 c,vec4 b,float R){ // a bevelled edge and a round stud
  vec2 q=b.zw;float m=max(abs(q.x),abs(q.y)),r=length(q);c=floor(c*9.+.5)/9.;if(R<40.)return c*(1.-.35*smoothstep(.36,.48,m));
  c*=1.-.34*smoothstep(.43,.485,m);c*=1.+.20*smoothstep(.34,.30,r)-.30*smoothstep(.05,0.,abs(r-.33))*step(0.,q.x-q.y);return c+.16*smoothstep(.05,0.,abs(r-.31))*step(q.x-q.y,0.);}`;
