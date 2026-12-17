// Додаткові ключі для Java ME. Вісь X спрямована до суперника, Y вгору.
// Координати в пікселях RP10 від точки опори. Кожна четвірка — дві точки:
// пояс/комір, заднє коліно/щиколотка, переднє коліно/щиколотка,
// дальній лікоть/кулак, ближній лікоть/кулак.
const keys = {
  ready:   [0,31, 2,47, -9,18,-14,5, 12,18,10,5, 12,38,17,46, -4,35,5,41],
  breath:  [0,30, 2,46, -9,17,-14,5, 12,17,10,5, 12,37,17,44, -4,34,5,39],
  guard:   [-2,29,0,45, -10,17,-14,5, 11,17,10,5, 13,42,12,53, 5,39,7,51],
  recoil:  [-3,27,-3,43, -10,15,-14,5, 10,16,10,5, 10,39,9,50, 3,37,4,49],
  duck:    [-3,14,2,28, -5,7,-14,5, 12,15,10,5, 13,21,17,30, -1,17,8,25],
  cover:   [-4,13,0,27, -6,7,-14,5, 11,14,10,5, 13,23,12,34, 4,20,7,32],
  brace:   [-3,26,-7,42, -11,14,-14,5, 10,16,10,5, 4,32,11,39, -12,31,-3,34],
  load:    [-2,29,-2,45, -10,16,-14,5, 11,17,10,5, 8,36,15,44, -10,34,-1,39],
  jab:     [2,31,6,47, -6,17,-14,5, 14,18,10,5, 18,44,28,46, -1,35,8,40],
  body:    [3,24,10,37, -6,13,-14,5, 15,17,10,5, 15,28,20,38, 17,32,29,31],
  wind:    [-4,27,-6,43, -11,15,-14,5, 10,17,10,5, 6,36,11,45, -20,41,-14,50],
  hook:    [4,28,11,42, -5,15,-14,5, 15,17,10,5, 13,30,5,34, 21,44,32,39],
  through: [5,26,13,39, -4,14,-14,5, 16,17,10,5, 13,27,5,30, 22,35,26,28],
  high:    [-2,32,-4,48, -9,19,-14,5, 10,19,10,5, 7,56,0,66, -13,56,-4,66],
  hammer:  [4,24,13,36, -6,13,-14,5, 16,17,10,5, 24,33,29,26, 19,29,26,24],
  low:     [3,19,15,29, -7,9,-14,5, 16,16,10,5, 23,24,26,15, 17,19,23,13],
  chamber: [-3,31,-5,47, -9,18,-13,5, 12,30,4,19, 6,39,13,47, -10,36,1,41],
  boot:    [-3,31,-13,45, -9,18,-13,5, 15,31,30,29, 4,42,11,48, -21,38,-15,30],
  knee:    [5,32,6,48, -4,18,-13,5, 22,33,8,20, 16,42,21,49, 6,37,15,43],
  poke:    [-3,14,7,27, -6,7,-15,5, 13,16,10,5, 19,26,29,27, 4,22,10,27],
  coil:    [-6,12,-6,27, -6,6,-14,5, 8,16,10,5, 4,20,11,27, -16,18,-16,7],
  sweep:   [-3,10,-9,22, -5,6,-14,5, 14,9,31,6, 2,24,10,30, -13,14,-15,2],
  scoop:   [0,18,8,31, -8,9,-14,5, 14,16,10,5, 17,26,19,35, 4,20,13,23],
  upper:   [3,30,7,46, -6,16,-14,5, 15,18,10,5, 10,34,17,39, 15,49,19,60],
  peak:    [3,34,5,50, -5,19,-14,5, 13,20,10,5, 10,38,16,43, 10,59,13,70],
  tuck:    [-3,24,0,40, -7,11,-19,13, 12,26,4,15, 11,32,15,40, -5,29,4,34],
  dive:    [-3,20,9,30, -14,10,-26,16, 10,16,-2,7, 18,24,25,15, 0,22,10,24],
  strike:  [-2,18,11,27, -13,9,-25,14, 11,15,-1,7, 19,19,26,10, 2,20,12,22],
  flying:  [0,24,-9,37, -7,11,-20,13, 14,17,26,8, 2,34,10,40, -20,33,-24,23],
  heel:    [1,23,-6,37, -5,11,-18,14, 15,15,27,5, 4,36,11,41, -17,32,-22,23],
  plunge:  [-6,25,1,37, -16,15,-25,21, 8,25,-1,14, 13,36,17,46, 4,26,6,14],
  land:    [-5,16,3,26, -14,8,-23,13, 10,16,3,5, 15,26,20,35, 4,14,6,2],
  under:   [0,18,9,31, -8,9,-14,5, 14,16,10,5, 19,26,27,30, 14,20,24,22],
  grab:    [1,25,11,39, -8,13,-15,5, 15,16,11,5, 20,41,28,44, 16,31,26,33],
  hoist:   [3,32,6,48, -6,17,-14,5, 15,18,10,5, 17,54,22,65, 11,53,17,63],
  release: [4,31,8,46, -5,17,-14,5, 14,18,10,5, 21,49,29,54, 14,49,24,53],
  slam:    [0,13,12,21, -6,6,-14,5, 15,13,9,5, 23,17,24,6, 11,11,15,2],
  charge:  [0,26,4,41, -10,15,-14,5, 13,16,10,5, 15,35,8,42, -3,30,8,36],
  burst:   [0,31,0,47, -10,18,-14,5, 12,18,10,5, 15,44,26,46, -14,44,-25,46],
  sprawl:  [0,32,0,48, -10,18,-14,5, 12,18,10,5, 14,49,24,54, -14,49,-24,54],
};

// Переходи запікаються один раз під час завантаження. У бою — тільки
// вибір кадру. Виносити проміжні ключі через момент контакту не можна.
function between(from,to,part) {
  return keys[from].map((v,i)=>Math.round(v+(keys[to][i]-v)*part));
}

// Вихідна палітра RP10. Рядки описують поперечні перерізи рукава,
// штанини й гомілки від світлої крайки до тіні.
const colors = '121611 18251e 1b2923 1f3328 26352a 2a1d0e 2c362f 2f2612 33382b 33453b 354d44 38534a 3b5465 4a4839 502e0e 505151 593422 636455 693717 744928 76786d 7c8374 847d81 8e8977 93552a 945125'.split(' ');
const ink = Object.fromEntries(colors.map((c,i)=>[i.toString(36),0xff000000 |
  parseInt(c.slice(4),16)<<16 | parseInt(c.slice(2,4),16)<<8 | parseInt(c.slice(0,2),16)]));
const sleeve = ['9abba962','bfba99632','abbaa9632','9baa9642','aa996432','99a6432','696632','999642','996642','66442'];
const farSleeve = ['9a99632','a996432','9996432','9966432','966432','694432','664432','96432','96432','66432'];
const shorts = ['89988642210','89d988842210','89dd988842210','8998886842210','8988898842210','8889988642210','899d988842210','8d98886842210','898886822100','88888442200','8644222100'];
const shadow = ['888422100','89884222100','88884422100','88864422210','88444222100','88842221100','86444222100','8884422100','8864222110','884422100','422211000'];
const calf = ['7ee7','ejiie','joji','opji','poji','opji','ojj','pji','jji'];

const frameSize = [96,80];
export const origin = 44;

function paintPose(source,pose) {
  const [w,h]=frameSize;
  const pixels=new Uint32Array(w*h);
  const put=(x,y,c)=>{
    if (!c || y<0) return;
    if (x < -origin || x>=w-origin || y>=h) throw Error('Java ME: вихід за межі кадру');
    pixels[(h-1-y)*w+x+origin]=c;
  };
  // Копія в масштабі 1:1 з першого кроку RP10.
  const src=(x,y)=>source.pixels[source.offset+y*source.stride+x];
  function stamp(x,y,rows) {
    rows.forEach((r,j)=>{for(let i=0;i<r.length;i++) put(x+i,y-j,ink[r[i]]);});
  }
  function strip(x,y,X,Y,rows) {
    const dx=X-x,dy=Y-y,n=Math.hypot(dx,dy)||1;
    // Нормаль завжди вказує на освітлений бік тканини.
    const sign=dx-dy<0 ? -1 : 1;
    for(let j=Math.min(y,Y)-7;j<=Math.max(y,Y)+7;j++)
      for(let i=Math.min(x,X)-7;i<=Math.max(x,X)+7;i++) {
        const along=((i-x)*dx+(j-y)*dy)/n;
        const r=rows[Math.max(0,Math.min(rows.length-1,Math.floor(along*rows.length/n)))];
        const across=((j-y)*dx-(i-x)*dy)/n*sign;
        if (across*across+Math.max(0,-along,along-n)**2>(r.length/2)**2) continue;
        put(i,j,ink[r[Math.floor(r.length/2-across)]]);
      }
  }
  const [x,y,s,t,k,l,a,b,K,L,A,B,e,f,u,v,E,F,U,V]=pose;
  function leg(near,kx,ky,ax,ay) {
    strip(kx,ky,ax,ay,calf);
    if (ax>20) {
      // Стопа носком догори в ударі, з пласкою підошвою.
      stamp(ax-2,ay+7,['....he7','...lkge7','...lkbe7','...lkbe7','..pigbe7','..iidbe7',
        'jjhkbdg7','jjkfbde7','ijhbbde7','.bbbde75','.egde75','..ee75']);
    } else if (ay>=7 && kx-ax>=7) {
      // Підтягнута нога. Задня кросівка з того ж кадру бігу.
      for(let j=41;j<=52;j++) for(let i=0;i<=7;i++)
        put(ax+i-6,ay+45-j,src(i,j));
    } else {
      for(let j=54;j<=60;j++) for(let i=20;i<=32;i++)
        put(ax+i-23,ay+55-j,src(i,j));
    }
    strip(x+(near?3:-3),y-4,kx,ky,near?shorts:shadow);
    if (near && ky<y+2) {
      stamp(kx-4,ky+4,['8899d98','.88864','.42224','.68894','.68984','.88864','.44442']);
    }
  }
  function arm(near,ex,ey,fx,fy) {
    const cloth=near?sleeve:farSleeve;
    strip(s+(near?-3:4),t-2,ex,ey,cloth);
    strip(ex,ey,fx,fy,cloth.slice(4));
    stamp(fx-2,fy+2,['.jopp','eoopp','ejpoj','.iije']);
  }
  leg(false,k,l,a,b);
  leg(true,K,L,A,B);
  strip(x-3,y-4,x+3,y-4,shorts);
  arm(false,e,f,u,v);
  // Куртка та футболка з RP10[0]. Під час нахилу зберігаємо
  // піксельні ряди, домальовуємо край куртки й пояс поверх штанів.
  for(let j=0;j<=t-y;j++) {
    const row=26-Math.round(18*j/(t-y));
    const cx=x+Math.round((s-x)*j/(t-y));
    const left=-6-Math.round(Math.abs(s-x)*(1-j/(t-y))*.42);
    for(let i=left;i<=6;i++) {
      const c=src(Math.max(10,i+16),row);
      put(cx+i,y+j,c || ink[i<0?'3':'6']);
    }
  }
  stamp(x-5,y+1,['2337eeijoj8','2248866dd88']);
  // Відворот і складка білої футболки під відкритою курткою.
  for (let j=2;j<t-y-2;j++) {
    const edge=x+Math.round((s-x)*j/(t-y));
    put(edge+2,y+j,ink[j<5?'h':'k']);
    put(edge+3,y+j,src(20,14));
    put(edge+4,y+j,src(20,13));
  }
  for(let j=0;j<12;j++) for(let i=17;i<=26;i++) {
    if(j>=8 && i<19) continue;
    put(s+i-18,t+11-j,src(i,j));
  }
  arm(true,E,F,U,V);
  return {pixels,stride:w,offset:0,w,h};
}

// Для кожного переходу додаємо проміжні кадри тільки всередині фази.
// Числові ID завжди посилаються на цілі вихідні кадри RP10/RP16.
const derived = new Map(Object.entries(keys));
export function tween(...names) {
  const frames=[names[0]];
  for(let i=1;i<names.length;i++) {
    const a=names[i-1], b=names[i], id=[a,b].sort().join('-');
    if (!derived.has(id)) derived.set(id,between(a,b,.5));
    frames.push(id,b);
  }
  return frames;
}

export function extendJavaAtlas(atlas) {
  // У RP16 колір #947d52 є лише в тіні. Підрізаємо порожні рядки
  // знизу, щоб підошва лишилась на висоті підлоги.
  const sand=0xff527d94;
  const data=atlas[46].pixels;
  for (let i=0;i<data.length;i++) if (data[i]===sand) data[i]=0;
  for (const r of atlas.slice(46,58)) {
    while (r.h>0) {
      const start=r.offset+(r.h-1)*r.stride;
      if (data.subarray(start,start+r.w).some(Boolean)) break;
      r.h--;
    }
    if (!r.h) throw Error('Java ME: порожній кадр RP16');
  }
  for (const [id,pose] of derived) atlas[id]=paintPose(atlas[0],pose);
  return atlas;
}
