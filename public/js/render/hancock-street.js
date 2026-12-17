// Власні піксельні деталі. Рядки зверху вниз, крапка прозора.
// Один піксель малюнка займає половину одиниці арени.
import { DETAIL, SPR_OX, SPR_OY } from './pixel.js';
import { lerpPose, POSES } from './rig.js';
import { CHARS } from '../sim/data.js';

// Додаткові ключові пози для польоту та приземлення. Поза за межами
// кліпу завжди належить спільній хореографії, зокрема в серіях ударів.
const glide = {...POSES.dashF, hip:[-2,23], lean:57, hd:-44, hF:[21,32], hB:[-6,27], fF:[4,8], fB:[-23,6]};
const dive = {...POSES.drop_h, hip:[0,26], lean:51, hd:-17, hF:[20,15], hB:[-1,49], fF:[5,10], fB:[-17,12]};
const impact = {...POSES.land, hip:[-3,12], lean:56, hd:-35, hF:[15,3], hB:[-4,30], fF:[8,0], fB:[-13,0]};
const charge = {...POSES.ram_h, hip:[2,20], lean:52, hd:-35, hF:[6,22], hB:[-4,32], fF:[13,0], fB:[-16,4]};
const wave = {...POSES.burst_h, hip:[2,25], lean:8, hd:-12, hF:[-18,43], hB:[26,45]};

export function streetPose(f,pose,fin) {
  const ramp=(t,d)=>{
    const u=Math.min(1,Math.max(0,t/d));
    return u*u*(3-2*u);
  };
  const blend=(p,w)=>lerpPose(pose,p,w);
  const t=f.t;
  if (f.st==='dash' && f.dd>0)
    return blend(glide,ramp(t,5)*ramp(14-t,5));
  if (f.st==='fin_att' && fin?.variant===1) {
    const down=lerpPose(dive,impact,ramp(fin.t-59,9));
    return blend(down,ramp(fin.t-41,12)*ramp(113-fin.t,24));
  }
  if (f.st==='fin_att' && fin?.variant===2)
    return blend(wave,ramp(fin.t-24,20)*ramp(122-fin.t,26));
  if (f.st!=='atk') return pose;
  const m=CHARS[1].moves[f.mv];
  if (f.mv==='h_drop') {
    if (f.rt>=0) return blend(impact,ramp(m.rc-f.rt,m.rc-4));
    // Після появи над ціллю розігнути руку й підтягти коліно.
    const plunge=lerpPose({...dive,hF:[10,27],fF:[-6,6]},dive,ramp(t-m.tp.f,4));
    return blend(plunge,ramp(t-8,12));
  }
  if (f.mv==='h_bolt') return blend(impact,ramp(t-m.su+6,6)*ramp(m.su+13-t,10));
  if (f.mv==='h_ram') return blend(charge,ramp(t-m.su+5,5)*ramp(m.su+m.ac+7-t,8));
  return pose;
}

const palette = {
  '#':'100f1b', a:'1d1c2a', b:'302f40', c:'4b4a58', d:'747384', e:'aaa4a6',
  f:'482335', g:'713535', h:'a34e36', i:'cc7347', j:'ed9e62', k:'ffca86',
  l:'182238', m:'243552', n:'365074', o:'51749a', p:'7995af',
  q:'777583', r:'a5a2a6', s:'cac7bf', t:'eee8d6', u:'fffbeb',
  v:'601936', w:'a52a3d', x:'de4d46', y:'efb74d', z:'fff395',
  A:'0c121e', B:'213948', C:'51869a', D:'b6eff4',
};
function colors(replace) {
  return Object.fromEntries(Object.entries({...palette,...replace}).map(([id,rgb])=>
    [id,rgb.match(/../g).map(x=>parseInt(x,16))]));
}
const normal = colors({});
const alternate = colors({v:'11334f',w:'137a95',x:'34dedd',q:'354158',r:'526384',
  s:'6783a1',t:'94bbc3',u:'c5f4ea',l:'331e32',m:'543043',n:'734053',o:'9f6469',p:'dda088'});

const head = [
  '.......######.......',
  '.....##rsstts##.....',
  '....#rsstututtss#...',
  '...#qrsstttutttss#..',
  '...#rsstststststk#..',
  '..#qrsrsststsswwx#..',
  '..#qrrsrrwwwxxwwv#..',
  '.#qqrvwwwwvvvyyzyy#.',
  '.#vvwwwvvvsssykzyw#.',
  '.#wvvrqrrssttrwyrs#.',
  '#qrrsststssrrqqqqq#.',
  '#rqrrqqcc###########',
  '.#cqaf###BDCAAAA#AC#',
  '..#ghifh#BCBAAAA#AB#',
  '..#gjifh#BAAAAA#i#A#',
  '...#hhghi######iji#.',
  '...#ffghhhiihhgjkk#.',
  '...#fgfghiihhhffg#..',
  '....#gfgghhfgiiij#..',
  '....#hgfgggfggff#...',
  '....#ihgfgfghhhi#...',
  '....#hhgggffgfg#....',
  '....#ghhgg#####.....',
];
const fist = [
  '...#######...',
  '..#ijkjjkk##.',
  '.#ijjijjijji#',
  '.#hihiiihihi#',
  '.#ihhhgghhhg#',
  '#ijhfffgfgfg#',
  '#hijjijjjih#.',
  '#ghihiiihgg#.',
  '.#ghhggggf#..',
  '..#gggfff#...',
  '...######....',
];
const shoe = [
  '..########...........',
  '.#acbddcbb#..........',
  '.#abacccbby#.........',
  '.#baabbbdcbc##.......',
  '.#bbbaaaabcdcc###....',
  '#cbbbbaaabbbbcddc###.',
  '#abbcbbbbcbbbbbbbbbc#',
  '#aaaabcccccbbbbbbba#.',
  '#drrrqqqrrrrrsssssr#.',
  '.##################..',
];

// Смуги штанів та рук описано в локальній системі кістки.
// Кожен ряд задає частку довжини, лівий та правий край і відтінки.
const thigh = [
  [0,-7,8,'#llmmmnnnnoonnm#'],[.28,-9,9,'#llmmnnnoooopoonmn#'],
  [.56,-8,8,'#lmmmnnnoooonnmn#'],[.76,-7,7,'#llmmnnnnnomnn#'],
  [.9,-6,7,'#llmmmnnoooonn#'],[1,-6,6,'#lmmnnoonnmm#'],
];
const shin = [
  [0,-6,6,'#lmmnnoonnmn#'],[.14,-7,7,'#lmnnnnnoooonn#'],
  [.34,-7,6,'#llmmnnnoooonm#'],[.7,-6,5,'#llmnnnooonm#'],
  [.86,-7,6,'#lmnnnnnoonnmn#'],[1,-6,6,'#llmmnnnnoom#'],
];
const biceps = [
  [0,-6,6,'#qrssttttuut#'],[.21,-8,8,'#qrsssttttttuuutt#'],
  [.41,-7,7,'#qrrssstttttss#'],[.48,-7,7,'#qqrrrssttssrr#'],
  [.49,-6,6,'#ffghhhiiihg#'],[.68,-6,6,'#fghhhiiijjh#'],
  [.88,-5,5,'#fghhiiijh#'],[1,-4,4,'#fghhiih#'],
];
const forearm = [
  [0,-4,4,'#fghhiiig#'],[.22,-6,6,'#fghhhiiijjih#'],
  [.42,-5,6,'#fghhiiiijjh#'],[.72,-4,4,'#fghhiijh#'],
  [.88,-3,4,'#fghhiih#'],[1,-3,3,'#fghhih#'],
];

const dim = {
  l:'a',m:'l',n:'m',o:'n',p:'o',g:'f',h:'g',i:'h',j:'i',k:'j',
  q:'c',r:'q',s:'r',t:'s',u:'t',d:'c',c:'b',b:'a',
};
const cell = DETAIL/2;
const round = Math.round;
const point = ([x,y])=>[round(2*x),-round(2*y)];
const angle = up=>Math.atan2(up[0],up[1]);

export function drawStreet(buf,J,alt,f) {
  const pal = alt ? alternate : normal;
  let shadow = false;
  function dot(x,y,id) {
    const c=pal[shadow ? dim[id] || id : id];
    const px=SPR_OX+round(x)*cell, py=SPR_OY+round(y)*cell;
    for (let v=0;v<cell;v++) for (let u=0;u<cell;u++) buf.set(px+u,py+v,c);
  }

  // Зворотна вибірка заповнює сітку без дірок навіть при перекиді.
  function stamp(rows,origin,ox,oy,rot) {
    const [x,y]=point(origin), c=Math.cos(rot), s=Math.sin(rot);
    const w=rows[0].length,h=rows.length;
    const cx=(w/2-ox)*c-(h/2-oy)*s,cy=(w/2-ox)*s+(h/2-oy)*c;
    const rx=(w*Math.abs(c)+h*Math.abs(s))/2,ry=(w*Math.abs(s)+h*Math.abs(c))/2;
    for (let v=Math.floor(cy-ry)-1; v<=cy+ry+1; v++) for (let u=Math.floor(cx-rx)-1; u<=cx+rx+1; u++) {
      const id=rows[oy+round(v*c-u*s)]?.[ox+round(u*c+v*s)];
      if (id && id!=='.') dot(x+u,y+v,id);
    }
  }

  function limb(a,b,bands) {
    const [x,y]=point(a), [x1,y1]=point(b);
    const dx=x1-x, dy=y1-y, length=Math.hypot(dx,dy)||1;
    const c=dy/length,s=dx/length;
    for (let v=Math.min(0,dy)-10;v<=Math.max(0,dy)+10;v++) {
      for (let u=Math.min(0,dx)-10;u<=Math.max(0,dx)+10;u++) {
        const along=u*s+v*c, across=u*c-v*s;
        if (along < -3 || along > length+3 || Math.abs(across)>10) continue;
        const t=Math.max(0,Math.min(1,along/length));
        let i=1;
        while (bands[i][0]<t) i++;
        const [a0,l0,r0,str0]=bands[i-1], [a1,l1,r1,str1]=bands[i];
        const mix=(t-a0)/(a1-a0);
        const inset=Math.max(0,-along,along-length)**2*.32;
        const l=round(l0+mix*(l1-l0)+inset), r=round(r0+mix*(r1-r0)-inset);
        const k=round(across);
        if (k<l || k>r) continue;
        const strip=mix<.5 ? str0 : str1;
        const idx=round((k-l)*(strip.length-1)/Math.max(1,r-l));
        let col=strip[idx];
        if (col!=='#' && (bands===shin || bands===thigh)) {
          const fold=round(along+across*.35);
          if (fold===round(length*.82) || (fold===round(length*.9) && k<2)) col='m';
          if (fold===round(length*.82)-1 && k>=-2) col='o';
          if (k===l+2 && t>.1 && t<.8) col='n';
        }
        dot(x+u,y+v,col);
      }
    }
  }
  function leg(side) {
    const joint=J['kn'+side], foot=J['ft'+side];
    const kick=side==='F' && f.st==='atk' && ['h_k','h_jk','h_ck'].includes(f.mv);
    const tilt=kick ? Math.min(1,Math.max(0,(foot[0]-joint[0])/13)) : 0;
    const rot=angle(J.footUp)-tilt*.92;
    // Ціль IK стоїть на підошві, гомілка закінчується вище, на кісточці.
    const ankle=[foot[0]+3.6*Math.sin(rot),foot[1]+3.6*Math.cos(rot)];
    const knee=[joint[0],!f.air && J.footUp[1]>.95 ? Math.max(4.4,joint[1]+1.4) : joint[1]];
    limb(J.hip,knee,thigh);
    limb(knee,ankle,shin);
    stamp(shoe,foot,5,9,rot);
  }
  function arm(side) {
    const sh=J['sh'+side],el=J['el'+side],hand=J['ha'+side];
    limb(sh,el,biceps);
    limb(el,hand,forearm);
    stamp(fist,hand,6,5,Math.atan2(hand[0]-el[0],hand[1]-el[1]));
  }
  const raised = f.st==='atk' && ['h_h','h_p2','h_ch'].includes(f.mv) && J.haB[0]>J.neck[0]+6;
  shadow=true;
  if (!raised) arm('B');
  leg('B');
  shadow=false;
  leg('F');
  stamp(vest,J.hip,16,46,angle(J.up));
  if (raised) arm('B');
  stamp(head,J.head,9,12,angle(J.hup));
  arm('F');
}

// Розстібнутий шкіряний жилет, принт на футболці та ланцюжок.
const vest = [
  '............#fghhhhgff#..........',
  '..........###fghhhgggf##.........',
  '.........#cc#fgghhhgg#cb#........',
  '.......##decb#fgggggf#acd##......',
  '.....##cdbbaa#ghhhhf#cabbdc#.....',
  '....#cdbbaaacb#gggf#s#caabdd#....',
  '...#ddbaaaabdc#rrrsss#bcaabdc#...',
  '..#dcbaaabbacb#rrtttt#cabaaac#...',
  '..#cbaaabcbaab#sssstts#cbaabc#...',
  '.#cbaaabcbbaab#rstttut#bcaabb#...',
  '.#bbbaabccbabd#rsttttu#bcaabb#...',
  '.#baaaabcbaaae#rsstttu#cbaacb#...',
  '.#baaaabcbaaac#rssttut#dbaaac#...',
  '.#aabbacbbaab#ssssttty#cbaaab#...',
  '.#aaabacbbabc#rssttsyys#cbaab#...',
  '.#aaabacbaabc#rssttssst#cbaab#...',
  '.#aabbacbaab#rsrrstssrr#cbabb#...',
  '..#aabacbaac#srqrsssrqs#cbaac#...',
  '..#aaabcbab#rsqrrqqqrrt#cbaab#...',
  '..#aaabcbac#rsrqqssrrst#cbaab#...',
  '..#aaabcbac#rsrrqrqrqst#cbaab#...',
  '..#aaabcbac#rssrqrrrsst#cbaab#...',
  '..#aaaacbac#rsssrqrsstu#cbaab#...',
  '..#aaaacbae#qsssssrsstt#cbaab#...',
  '..#aaabcba#qrrrsssssttt#cbaab#...',
  '..#aaabcba#qrsssssstttt#cbaab#...',
  '..#aaabcba#rrrsssstttss#cbaab#...',
  '..#aaabcba#qrrrssssrrst#cbaab#...',
  '..#aabbcba#qrrrssssttuu#cbaab#...',
  '..#accccad#rrrssstttuus#cbbbc#...',
  '..#abbaaab#qrrsstttssst#cdccb#...',
  '..#aaaabac#qrssttsssttu#cbaab#...',
  '..#aaabbbc#qrrrssssttuu#cbaab#...',
  '..#aaabbac#qrrsssttttuu#cbaab#...',
  '..#aaabbac#qrrssssttsss#cbaab#...',
  '..#aaabbad#qrrrssrrrsss#cbaab#...',
  '..#aaabbac#qrrrsssstttt#cbaab#...',
  '..#aaabbac#qrrsstttttuu#cbaab#...',
  '..#baabbac#qrrsssttttts#cbbab#...',
  '.#cbabbbac#qrrrssssttts#cbaac#...',
  '.#abbcbbac#qrrsssstttts#cbbac#...',
  '.#acdcbaad#qrrrssssstss#cbbac#...',
  '.#abbaaaac#qqrrrsssssss#caaab#...',
  '.#aaabbac#ccqqqrrrssssr#caaab#...',
  '.#bbccbac#lllmmnmmnnnnn#cbbbc#...',
  '.#cbaaaad#llmmaaayyyaaa#cbbcc#...',
  '..#aaaab#lllmmaayyyyyaa#bbbc#....',
  '..#bbcc#llmmnmmnmnmmnnn#acc#.....',
  '...####llmmnmmmmnmmmmmnn###......',
  '......#lmmnmmmllmmmmmnnn#........',
  '.......#lmmmmllmmnmmnnn#.........',
  '........#llmllmmnmmmnn#..........',
  '..........#lllmmmmmmm#...........',
  '............##lllmm#.............',
];
