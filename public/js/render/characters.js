// Піксельні деталі малюються в системах координат кісток.
// Кожен матеріал має тінь, півтон, основний колір і відблиск.
import { hex, mix } from './pixel.js';
import { constructHancockFace, lightHancockShoulder, lightHancockSleeve } from './hancock-detail.js';

const OUT = hex('#0a0918');
const ramp = s => {
  const c = s.split(' ').map(v => hex('#'+v));
  c.push(mix(c[3],[236,244,255],.45));
  return c;
};
const steel = ramp('080911 1b1c2a 343746 636978');
const blue = ramp('071229 112b4a 204e78 497ea2');
const red = ramp('330d23 73102c b91d35 f44547');
const gold = ramp('663428 a56b3e e9b760 ffe69f');
const silver = ramp('2a2d3b 686e7c c4c2af fffbd9');
const blonde = ramp('7a511c b88232 e8bc54 ffe794');
const olive = ramp('151f18 293b2c 435c44 6d8a6c');
const denim = ramp('131d36 23375e 3a588a 6386ba');
const whiteSuit = ramp('4a5368 8691a8 c4cde0 f2f6ff');
const PAL = [
  { skin: ramp('662d32 a95543 e4946c ffd3a7'), suit: blue, trim: red, line: gold },
  { skin: ramp('361827 673332 a65e45 e09467'), suit: steel, trim: steel, line: silver },
  { skin: ramp('662d32 a95543 e4946c ffd3a7'), suit: blue, trim: red, line: gold, hair: blonde },
  { skin: ramp('662d32 a95543 e4946c ffd3a7'), suit: olive, trim: denim, line: gold, hair: blonde },
];
const ALT = [
  { ...PAL[0], suit: steel, trim: ramp('15192a 394354 738096 b1bed1') },
  { ...PAL[1], suit: ramp('1f2638 414860 697489 a9b2c0'), line: gold },
  { ...PAL[2], suit: whiteSuit, trim: red, line: gold, hair: blonde },
  { ...PAL[3], suit: ramp('1f131d 422132 6b334c 9e5472'), trim: steel, line: silver, hair: blonde },
];
const along = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

// Контур у локальних координатах: +y вздовж кістки, +x праворуч.
function pen(b, [x,y], [u,v]) {
  return (col, ...coords) => {
    const p = [];
    for (let i = 0; i < coords.length; i += 2) {
      const a = coords[i], h = coords[i+1];
      p.push([x + a*v + h*u, y - a*u + h*v]);
    }
    b.poly(p, col);
  };
}

// М'язи мають різні профілі біля плеча, ліктя, коліна й зап'ястка.
// Нормовані контури вздовж кістки дають сталі пропорції на всіх ракурсах.
function muscle(b,a,z,r,c,lower=false) {
  const dx=z[0]-a[0], dy=z[1]-a[1], l=Math.hypot(dx,dy)||1;
  const p=pen(b,a,[dx/l,dy/l]);
  const w=r*(lower ? .55 : .65), bulge=l*(lower ? .28 : .44);
  p(OUT, -r*.73,-1, -r-.28,bulge, -w-.34,l+1, w+.34,l+.8, r+.36,bulge, r*.8,0, 0,-1.7);
  p(c[0], -r*.68,-.6, -r,bulge, -w,l+.7, w,l+.5, r,bulge, r*.72,0, 0,-1.2);
  p(c[1], -r*.63,-.4, -r,bulge, -w,l+.45, w*.4,l, r*.88,bulge, r*.61,0, 0,-1.1);
  p(c[2], -r*.68,0, -r,bulge, -w,l*.85, 0,l*.64, r*.4,bulge, r*.3,.6, -r*.1,-.7);
  p(c[3], -.64*r,0, -r,bulge, -.72*r,l*.7, -.68*r,bulge, -.3*r,1);
  p(c[4], -.62*r,.55, -.89*r,bulge, -.68*r,bulge-.4);
  p(c[2], .5*r,1, .76*r,bulge, .27*r,l*.74, .52*r,bulge);
  p(c[0], .9*r,bulge, .6*r,l*.75, -.3*r,l*.96, .28*r,l*.68);
  p(c[3], .3*r,l*.71, -.32*r,l*.92, -.15*r,l*.79);
  if (lower) {
    p(c[0],-w-.25,l-2, 0,l-1.3, w+.25,l-2.2, w+.2,l-1.6, 0,l-.8, -w-.25,l-1.5);
    p(c[3],-w-.25,l-2.3, 0,l-1.6, -w-.25,l-1.94);
  }
  return p;
}

function leg(b,J,side,c,ch) {
  const k=J['kn'+side], f=J['ft'+side], boot=c.trim;
  const heavy = ch === 1;
  const hero = ch === 0 || ch === 2;
  const r = heavy ? 3.56 : ch === 2 ? 2.95 : ch === 3 ? 3.15 : 3.36;
  const thighCol = ch === 2 ? c.skin : ch === 3 ? c.trim : c.suit;
  const shinCol = ch === 2 ? c.skin : ch === 3 ? c.trim : c.suit;
  const thigh=muscle(b,J.hip,k,r,thighCol);
  thigh(thighCol[1],-r*.6,1, -r*.34,6, -r*.55,10, -r*.48,6);
  thigh(thighCol[3],-.95*r,3.7, -.87*r,5, -.65*r,4.3);
  const ankle=along(f,k,.11);
  muscle(b,k,ankle,r*.73,shinCol,true);
  if (hero) {
    const top=along(k,f,.23);
    const shin=muscle(b,top,ankle,r*.74,boot,true);
    shin(boot[2], -2.1,0, -.6,-1.8, 2,0, 0,1);
    shin(boot[4], -2.1,0, -.6,-1.8, 1.1,-.4, -.6,-1.1);
  } else if (ch === 3) {
    const top = along(k, f, .48);
    muscle(b, top, ankle, r * .75, steel, true);
  }
  b.disc(...k,r*.61,thighCol[1],thighCol[0]);
  const cap=pen(b,k,J.up);
  cap(thighCol[2], -1.5,.9, .8,1.8, 2,.7, 1,-1.2, -.6,-1.4);
  cap(thighCol[3], -1.3,1, .8,1.8, 1.8,.7, .4,1);
  const kick=Math.min(1,Math.max(0,(f[0]-k[0])/12))*Math.min(1,Math.max(0,f[1]/10));
  const kneel = side==='B' && J.footUp[1]>.99 && J.hip[1]<18 && f[0]<J.hip[0]
    ? Math.min(1,Math.max(0,f[1]/5)) : 0;
  const angle = kneel*.94 - (J.footUp[1]>.94 ? kick*.9 : 0);
  const shoeCol = ch === 3 ? steel : boot;
  const p=pen(b,f,angle ? [Math.sin(angle),Math.cos(angle)] : J.footUp);
  p(OUT,-2.2,-.45,-2.2,2.7,1.4,3.7,3.1,2.1,5.9,1.5,6.6,.2,6,-.45);
  p(shoeCol[1],-1.9,.15,-1.9,2.6,1.2,3.35,3,1.8,5.6,1.4,6.1,.2);
  p(shoeCol[2],-.6,.4,.35,2.8,2.6,1.85,5.5,1.4,6,.45,3,.45);
  p(shoeCol[3],1.2,2.8,2.8,2,5.5,1.5,5.9,.94,3,1.3);
  p(shoeCol[4],3.2,1.8,5.5,1.48,5.7,1.2);
  p(shoeCol[0],-1.8,.4,6,.45,6,0,-1.8,0);
  p(shoeCol[3],-1.9,.5,-.2,.4,-.2,.1,-1.9,.2);
}

function arm(b,J,side,c,ch,refine=false) {
  const a=J['sh'+side], e=J['el'+side], h=J['ha'+side];
  const heavy = ch === 1;
  const slim = ch === 2;
  const r = heavy ? 2.87 : slim ? 2.25 : ch === 3 ? 2.45 : 2.67, cloth = c.suit;
  muscle(b,a,e,r,cloth);
  if (refine) lightHancockSleeve(b,a,e,r,cloth);
  const p=pen(b,a,J.up);
  // Дельтоподібний м'яз без кільцевого контуру на стику з рукавом.
  p(cloth[1],-3.2,-1.8,-3.2,1,-1.8,2.8,.8,3.2,2.7,2,3,.3,1,-2.1,-1.6,-2.8);
  p(cloth[2],-3,-1.6,-3,1.1,-1.5,2.6,.7,2.9,2.5,1.6,1.9,.25,-1,-1.7);
  p(cloth[3],-3,.3,-2,2.3,-.4,2.8,1.6,2.3,2.4,1,1,1.7,-.6,1.4,-2,.5,-2.5,-1.5);
  p(cloth[4],-2.5,1.35,-1.7,2.3,.1,2.65,1.7,2,-.5,2.25);
  p(cloth[0],1.8,-.3,1.4,-1.4,-1.1,-2.5,.5,-1.3);
  if (refine) lightHancockShoulder(b,a,J.up,cloth);
  if (heavy) {
    p(cloth[0],-3.2,.4,0,-.5,3,1,3,.1,0,-1.4,-3.2,-.5);
    p(c.line[2],-3.2,.5,0,-.4,3,1,3,.5,0,-.92,-3.2,0);
  }
  b.disc(...e,r*.68,cloth[1],cloth[0]);
  muscle(b,e,h,r*.81,cloth,true);
  if (refine) lightHancockSleeve(b,e,h,r*.81,cloth,true);
  // Кисть продовжує передпліччя. Окремо малюємо кісточки, пальці та великий палець.
  const l=Math.hypot(h[0]-e[0],h[1]-e[1])||1;
  const q=pen(b,h,[(h[0]-e[0])/l,(h[1]-e[1])/l]), g=c.skin;
  q(OUT,-2.25,-1.1,-2.35,1.8,-1,2.7,1.45,2.6,2.3,1.6,2.1,-1,1,-2,-1.1,-2);
  q(g[1],-2,-1,-2,1.7,-1,2.35,1.4,2.35,2,1.5,1.75,-1,.7,-1.65,-1,-1.6);
  q(g[2],-2,-1,-2,1.4,-.8,2.25,1.4,2.2,1.8,1.1,.6,1,-.9,-1.45);
  for (let i=-2;i<1.4;i+=.84) {
    q(g[3],i,1.1,i+.28,2.14,i+.8,2.02,i+.57,1.25);
    q(g[0],i+.6,1.6,i+.85,1.3,i+.86,.2);
  }
  q(g[0],-1,-.4,.4,.7,1.8,.65,1.7,-.45,.2,-1);
  q(g[2],-1,-.45,.4,.4,1.7,.35,.3,-.5);
  q(g[3],-.9,-.45,.2,.5,1.2,.44);
}

function torso(b,J,c,ch,face) {
  const penAtHip=pen(b,J.hip,J.up), a=c.suit;
  const heavy = ch === 1;
  const street = ch === 1 || ch === 3;
  const wx = heavy ? .83 : ch === 2 ? .67 : ch === 3 ? .72 : .79;
  const wy = heavy ? 1.05 : ch === 2 ? .92 : ch === 3 ? .95 : .97;
  const p=(col,...coords)=>penAtHip(col,...coords.map((v,i)=>i%2?v*wy:v*wx));
  p(OUT, -5,-2, -5.6,6, -9.4,15, -8,18, -3,20, 2,20, 8.8,17.6, 9,13, 5.4,5, 5.7,-1, 1,-3);
  p(a[0], -4.8,-1, -5,6, -8.8,15, -4,19.4, 2,19.4, 8.4,17, 8.6,13, 5,5, 5,-1, 0,-2);
  p(a[1],-5,2,-5,7,-8,15,0,19,8,16,8,12,5,7,4,2,1,.5);
  p(a[2],-4,8,-5,12,4,14,7,11,5,5,1,2);
  for (let i=3; i<11; i+=2.5) {
    p(a[1],-4,i+2, 1,i+2.5, 5,i+2, 1,i+.2, -1,i);
    p(a[2],-2,i+2.2, 1,i+2.6, 1,i+.6, -1,i+.4);
    p(a[3],-1,i+2.2, .8,i+2.5,.9,i+1.8);
    p(a[2],1.6,i+2.5,4,i+2.2,3.3,i+.4,1.5,i+.7);
    p(a[0],-5,i+1,-2,i,-5,i-.8);
  }
  p(a[0],-8,16,1,16,8.8,14,8,11,4,10,2,11,-2,10,-6,11);
  p(a[2],-8,16,-4,19,0,19,7,18,8.4,16,8,12,5,11,2,12,-3,11,-7,12);
  p(a[3],-6,17,-3,19,1,18,1,16,-5,15);
  p(a[3],3,17,6,18,8,16,8.2,14,6,15);
  p(a[4],4,17,6,17.7,7.4,16.6);
  if (street) {
    p(a[1],-7,15,2,13,8,15,8,12,4,10.8,2,11.5,-4,10.8);
    p(a[0],-7,15,-4,19,2,16,7,19,8,16,2,13);
    p(c.line[2],-8.4,17,-4,19,2,16,7,19,8.7,17,7,18.3,2,15.3,-4,18.3,-8.4,16.4);
    p(c.line[3],-4,19,2,16,7,19,2,15.7);
    p(a[3],-5,13,1,12,-3,11.7);
    p(a[0],1,18,2,18,2,0,1,0);
    p(c.line[1],1.4,18,1.8,18,1.8,0,1.4,0);
    p(c.line[3],1.3,16,1.9,16,1.9,14.8,1.3,14.8);
    p(c.line[2],-7,11,-4,7,-4.5,1,-5,6);
    p(c.line[2],8,13,5.5,6,5,1,5,7);
    p(a[0],-5,1,2,2,5,1,5,-1,2,0,-5,-1);
  } else {
    p(a[3],-5,10,-4,6,1,2,-5,5);
    p(a[3],7,10,5,4,2,2);
    p(gold[1],-5,4,2,1,5,4,3,1,1,0);
    p(gold[2],-5,3.7,-4,3.1,1,1.4);
    b.disc(J.hip[0]+1.6,J.hip[1]+1.25,.96,gold[2],gold[1],OUT);
    b.px(J.hip[0]+1.9,J.hip[1]+1.65,gold[3]);
    // Емблема завжди читається зліва направо, навіть при віддзеркаленні.
    const emboss = pen(b,[J.hip[0]+J.up[0]*13.9+1.45*J.up[1],J.hip[1]+J.up[1]*13.9-1.45*J.up[0]],J.up);
    const shield = (color,...xy)=>emboss(color,...xy.map(v=>v*.87));
    shield(OUT, -6,2, -4,4.7, 4,4.7, 6,2, 0,-5.6);
    shield(red[2], -5.6,2, -3.6,4.2, 3.6,4.2, 5.6,2, 0,-5);
    shield(gold[3], -4.8,2, -3,3.5, 3,3.5, 4.8,2, 0,-4);
    const d = face;
    shield(red[2], -4*d,2, -2*d,3.7, 3*d,3.7, 4*d,1.5, 3*d,1.5, 2*d,2.8,
      -1*d,2.8, -2*d,2, -1*d,1.4, 2*d,1, 3.7*d,.1, 2*d,-2.5, 0,-3.7,
      -3*d,-.9, -1*d,-2, 1*d,-2, 2*d,-.55, -2*d,.35);
    shield(red[3], -4,3, -3,4.2, 3,4.2, 4,3.2, 2.5,3.7, -3,3.7);
  }
}

// Профіль у координатах голови. Риси повертаються разом із шиєю.
function head(b,J,c,ch,refine=false) {
  const p=pen(b,J.head,J.hup), g=c.skin;
  p(OUT,-4,2,-3,4,-1,5.15,2.3,5,3.55,3.6,3.45,.2,4.55,-1.1,3.6,-1.6,3.65,-3.7,2.7,-4.8,.4,-4.7,-2.4,-3.1,-3.6,-1);
  p(g[0],-3,2,-1,4,2,4.5,3.2,3.5,3,.25,4.1,-1,3.2,-1.7,3.3,-3.7,2.7,-4.45,.5,-4.35,-2.2,-2.6);
  p(g[1],-2.2,2,1,4.2,3.1,3.4,3.1,.1,4.1,-1,3,-1.5,3.35,-3.6,2.7,-4.1,.7,-3.7,-.75,-2.6);
  p(g[2],-.8,2.8,1.2,3.9,3.15,3.35,3.15,1.45,2,.9,.3,1.1);
  p(g[3],1,3.3,3,3.15,3.15,1.5,2.55,1.95,1,2.15);
  p(g[2],-.6,.1,.5,-.35,2.3,-.7,3,-1.85,1.65,-2.3,.25,-1.4);
  p(g[3],.4,-.55,1.8,-.85,2.5,-1.3,1.7,-1.5);
  p(g[2],2.75,.5,3.3,.4,4.1,-1,3.1,-.97);
  p(g[3],3.2,.18,4.1,-.93,3.5,-1);
  p(g[0],2.45,-1.15,3.9,-1.1,3.35,-1.5,2.95,-1.35);
  p(g[2],1.9,-1.6,3.2,-1.55,3.35,-2,1.5,-2.2);
  p(OUT,1.45,-2.45,2.7,-2.12,3.55,-2.13,3.2,-2.45);
  p(g[3],2.35,-2.56,3.28,-2.51,2.95,-2.81);
  p(g[2],1.55,-3.25,3.3,-3.1,3.1,-3.8,2.6,-4,1.8,-3.88);
  p(g[3],2,-3.2,3.25,-3.15,2.95,-3.52);
  if (ch === 1) {
    p(OUT,-4,0,-3.9,3.1,-2.9,4.7,-1,5.1,2.45,4.9,3.5,3.7,0,3.66,-.4,2,-1.75,1.3,-2.2,-.6);
    p(steel[2],-3.7,2.6,-3,4.1,-1.4,4.7,2,4.4,-.6,4.3,-2.6,3.8);
    p(steel[1],-3.8,2.7,-1,2.25,-.5,1.6,-2.5,1,-3.5,0);
    p(OUT,-2.7,1.2,1,1.15,4,1.45,4,.6,3.5,.5,3,-.48,1.55,-.7,.3,-.3,-.1,.45,-2.5,.64);
    p(steel[1],.33,.69,3.3,.93,2.9,-.25,1.45,-.49,.74,-.28);
    p(steel[3],.53,.76,3.24,.9,2.75,.47,1,.24);
    p(silver[3],1.55,.77,2.35,.86,1.8,.36,1.1,.3);
    p(g[0],-.7,-1.1,.4,-2.6,1.6,-3.8,3,-4,.7,-4.1,-.9,-3);
  } else if (ch === 2 || ch === 3) {
    const h = c.hair || blonde;
    p(OUT,-4.2,-4.4,-4.8,.8,-4.1,3.9,-1.8,5.5,1.8,5.5,3.6,4.2,3.4,2.8,1,3.6,-1.6,2.8,-2.2,-1.2,-3.4,-4.5);
    p(h[1],-3.9,-3.8,-4.4,.8,-3.7,3.6,-1.5,5.0,1.6,5.0,3.2,3.8,1.2,3.4,-1.5,2.4,-2,-1,-3,-3.8);
    p(h[2],-3.4,1.5,-3.2,3.4,-1.2,4.6,1.6,4.6,2.8,3.6,.8,3.1,-1.8,2);
    p(h[3],-2.3,3.5,-1,4.4,1.2,4.3,2,3.5,0,3.3);
    p(OUT,.6,1.4,1.4,1.6,2.8,1.3,3,0.9,1.8,1.1);
    p(steel[0],1.6,0.95,2.6,0.9,2.4,0.4,1.8,0.45);
    p(OUT,2.2,.6,2.9,.5,2.7,-.1,2.2,.1);
  } else {
    p(OUT,-4,-2.7,-4.5,1.5,-3.3,4.3,-1.7,5.2,1.4,5.45,3.35,4.8,3.65,3.45,2.8,2.75,2.6,3.69,1,3.65,-.65,2.9,-1,1.35,-1.1,-.7,-2.4,-.7,-2.8,-2.35);
    p(steel[2],-4,.25,-3.9,2.3,-2.6,4,-.4,4.8,2,4.8,3.4,3.75,1.15,4.15,-2,3.3,-2.6,2,-3.25,2.8);
    p(steel[3],-3.05,3.55,-1,4.62,.34,4.69,-1,4.3);
    p(steel[1],-3.4,1.5,-2.6,2.34,-1,3.12,-1.7,2.1,-1.4,.7);
    p(g[0],.2,1,2.5,1.1,3.1,.25,2.5,-.5,.9,-.1);
    p(OUT,.18,1.16,1,1.44,3.34,.77,3.15,.4,1.5,.91);
    p(silver[3],1.4,.37,2.8,.33,2.6,-.03,1.87,-.03);
    p(OUT,2.34,.44,2.88,.42,2.76,-.17,2.4,-.1);
    p(g[2],-.5,-1.5,.12,-2.72,1.6,-3.9,.28,-3.46);
  }
  p(g[1],-2.6,.1,-2.15,.85,-1.32,.56,-1.2,-.95,-1.85,-1.51,-2.25,-1.05);
  p(g[2],-2.6,.1,-2.2,.76,-1.47,.45,-2,.25,-2.1,-.6);
  p(g[0],-2,.1,-1.5,.1,-1.6,-.78,-2,-.73);
  if (ch === 1 && refine) constructHancockFace(b,p,g);
}

// Плащ із поздовжніми складками. Хвиля доходить до подолу із затримкою.
// У перекиді полотно звужується і тягнеться за плечима.
function cape(b,J,c,time,f) {
  const [x,y]=J.neck, a=c.trim;
  const speed=Math.min(1,Math.abs(f.vx)/4);
  const spin=f.air ? Math.abs(J.footUp[0])+.5*(1-J.footUp[1]) : 0;
  const turn=Math.min(1,spin);
  const glide=Math.min(1,speed*.66+Math.max(0,J.up[0]-.4)*.75);
  const tail=Math.max(-53,x-22-glide*23+2.4*Math.sin(time*.1-2));
  const hem=Math.max(1.3,Math.min(y-4,5+glide*25+(f.air?6:0)+1.7*Math.sin(time*.11-2)));
  const strips=[0,.046,.16,.28,.37,.44,.53,.63,.78,.88,1];
  const colors=[a[3],a[2],a[2],a[1],a[1],a[0],a[1],a[2],a[1],a[0]];
  const row=(t)=>strips.map(s=>{
    const wave=Math.sin(time*.127-3.7*t+s*1.9);
    const fold=Math.cos(s*14+t*1.6);
    const offset=(tail-x+5 + (17+4*glide)*s)*t;
    const flutter=(wave*2+fold)*t;
    const dx=-5+6*s+offset+flutter;
    const dy=(hem-y)*t+(1.4*fold+2*wave)*t*t;
    const arc=-4+6*s-(13-5*s)*Math.sin(t*2.3);
    const rx=J.up[1]*arc-J.up[0]*t*23-6*t;
    const ry=-J.up[0]*arc-J.up[1]*t*23+flutter;
    const px=x+dx*(1-turn)+rx*turn;
    const py=y+dy*(1-turn)+ry*turn;
    return [Math.max(-57,px),f.air ? py : Math.max(.2,py)];
  });
  let last=row(0);
  for (let i=1;i<=10;i++) {
    const next=row(i/10);
    for (let j=0;j<colors.length;j++) {
      b.poly([last[j],last[j+1],next[j+1],next[j]],colors[j]);
      if (i===10) b.line(...next[j],...next[j+1],a[0]);
    }
    b.line(...last[0],...next[0],OUT);
    last=next;
  }
}

export function drawChar(b,ch,J,alt,time,f,refineHancock=true) {
  const c = (alt ? ALT : PAL)[ch];
  const hero = ch === 0 || ch === 2;
  const street = ch === 1 || ch === 3;
  if (hero) cape(b,J,c,time,f);
  arm(b,J,'B',c,ch);
  if (hero) {
    const k=J.knB, f=J.ftB;
    b.capsule(...k,...along(f,k,.16),2.2,OUT,null,OUT);
  }
  leg(b,J,'B',c,ch);
  b.tint(OUT,.2);
  leg(b,J,'F',c,ch);
  torso(b,J,c,ch,f.face || 1);
  const belt=pen(b,J.hip,J.up);
  if (ch === 2) {
    belt(OUT,-5.6,1.2, 5.8,1.2, 7.6,-6.8, -7.2,-6.8);
    belt(c.trim[1],-5.1,1.0, 5.3,1.0, 7.0,-6.2, -6.7,-6.2);
    belt(c.trim[2],-2.6,1.0, 4.4,1.0, 5.8,-6.0, -1.8,-6.0);
    belt(c.trim[3],0.4,0.8, 3.6,0.8, 4.5,-5.8, 1.0,-5.8);
  } else {
    belt(ch === 3 ? c.trim[1] : c.suit[1],-4,-.2, .6,-1, 4.2,-.5, 1,-2.35,-1,-2.2);
    belt(ch === 3 ? c.trim[2] : c.suit[2],-3.6,-.45,-1,-1,1,-1.9,-1.8,-1.5);
  }
  const p = pen(b,J.neck,J.up);
  p(c.skin[0],-2.6,-1,-2,6,2.4,6,2.5,-2);
  p(c.skin[1],-1.9,4,1.2,4,2,1.2,-1.2,0);
  if (street) {
    p(c.suit[0],-5,3, 0,1, 5,3, 5,-1, 2,-4, -4,-1);
    p(c.suit[2],-5,3, 0,1, 5,3, 4,2, 0,0, -5,2);
  } else {
    p(c.trim[2],-8,-2,-5,.5,-2.4,1.35,0,0,-4,0);
    p(c.trim[3],-8,-1,-5,.5,-2.4,1.35,-4,.4);
    p(c.trim[1], 3,1, 6,0, 8,-2, 3,-1);
  }
  const refine = ch === 1 && refineHancock;
  head(b,J,c,ch,refine);
  arm(b,J,'F',c,ch,refine);
  if (hero && f.st === 'atk' && (f.mv === 'z_spear' || f.mv === 'sg_beam'))
    b.disc(J.head[0]+3,J.head[1],1,red[3],gold[3]);
}

export const UI_COLORS = [
  ['#67b9ff', '#ffb08f'],
  ['#ede3ca', '#cedbff'],
  ['#66d9ff', '#ff647c'],
  ['#ffe066', '#92d4a8'],
];
