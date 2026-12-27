// Q-3: екран вибору героїв та бойовий HUD у стилі Street Ink (винесено з renderer.js без зміни поведінки).
import { VIEW_W, VIEW_H, FINISH_TIME, WINS_NEEDED } from '../sim/core.js';
import { CHARS, ROSTER, FINISHERS } from '../sim/data.js';
import { ARENAS, PROP_RANGE, arenaProps } from '../sim/arenas.js';
import { BODY, fighterPose, solve } from './rig.js';
import { drawChar, UI_COLORS } from './characters.js';
import { drawStreetHancock } from './hancock-street-atlas.js';
import { drawSuperman2025, superman2025Frame } from './superman-2025-atlas.js';
import { supergirl2026Frame } from './supergirl-2026-atlas.js';
import { maryEmbreyFrame } from './mary-embrey-atlas.js';

const SCALE = 6;
const FONT = '"Segoe UI Black", "Montserrat", "Arial Black", system-ui, sans-serif';
const ease = (t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
const colors = (slot) =>
  slot.atlas === 'superman-2025' ? ['#5ec2ff', '#ffe27a']
  : slot.atlas === 'hancock-street' ? ['#ff9c54', '#ffe6b8']
  : slot.atlas === 'supergirl-2026' ? ['#ff5c7a', '#ffe066']
  : slot.atlas === 'mary-embrey' ? ['#b892ff', '#ffd27a']
  : UI_COLORS[slot.ch];
const isHdAtlas = (id) => id === 'supergirl-2026' || id === 'mary-embrey' || id === 'superman-2025' || id === 'hancock-street';

// Однаковий оптичний масштаб для стійки (LBS idle) і переможної пози #35 — Супергьорл не зменшується після підтвердження!
const SELECT_SCALE = 1.42;
const SELECT_WIN_SCALE = {
  'superman-2025': 1.42,
  'hancock-street': 1.41,
  'supergirl-2026': 1.55,
  'mary-embrey': 1.39,
};

export function drawSelectSprites(g, S) {
    g.fillStyle = 'rgba(10,6,26,0.6)'; g.fillRect(0, 0, VIEW_W, VIEW_H);
    for (let i = 0; i < 2; i++) {
      const s = S.sel[i], sp = this.spr[i], cx = i ? 240 : 80;
      const slot = ROSTER[s.c], col = colors(slot);
      g.fillStyle = 'rgba(20,14,44,0.85)'; g.fillRect(cx - 52, 30, 104, 112);
      g.fillStyle = s.ok ? col[1] : col[0]; g.fillRect(cx - 52, 30, 104, 2); g.fillRect(cx - 52, 140, 104, 2); g.fillRect(cx - 52, 30, 2, 112); g.fillRect(cx + 50, 30, 2, 112);
      const f = { i, ch: slot.ch, st: s.ok ? 'win' : 'stand', t: s.ok ? S.pt + 14 : 0, vx: 0, face: i ? -1 : 1, air: false, stop: 0 };
      const pose = fighterPose(f,this.time), alt = i === 1 && S.sel[0].c === S.sel[1].c;
      sp.buf.clear();
      const atlas = this.atlases[slot.atlas];
      const idleRig = !s.ok && this.idleRigs?.[slot.atlas];
      const targetScale = s.ok ? (SELECT_WIN_SCALE[slot.atlas] ?? SELECT_SCALE) : SELECT_SCALE;
      if (idleRig && idleRig.body) {
        this.pendingDrawSelect.push({
          type: 'lbs-idle', rig: idleRig, x: cx * SCALE, y: 135 * SCALE, face: i ? -1 : 1, tick: this.time + i * 37, alt, scale: SELECT_SCALE,
        });
      } else if (isHdAtlas(slot.atlas) && atlas) {
        const id = slot.atlas === 'superman-2025'
          ? superman2025Frame(f, this.time)
          : slot.atlas === 'supergirl-2026'
            ? supergirl2026Frame(f, this.time)
            : slot.atlas === 'hancock-street'
              ? (s.ok ? 35 : 12 + (Math.floor(this.time / 9) % 4))
              : maryEmbreyFrame(f, this.time);
        this.pendingDrawSelect.push({
          type: 'hd', atlas, id, x: cx * SCALE, y: 135 * SCALE, face: i ? -1 : 1, scale: targetScale, alt,
        });
      } else {
        if (slot.atlas === 'hancock-street' && atlas) drawStreetHancock(sp.buf, atlas, f, pose, this.time, alt);
        else if (slot.atlas === 'superman-2025' && atlas) drawSuperman2025(sp.buf, atlas, f, pose, this.time, alt);
        else drawChar(sp.buf, slot.ch, solve(pose, BODY[slot.ch]), alt, this.time, f);
        sp.img.data.set(sp.buf.d); sp.x.putImageData(sp.img, 0, 0);
        this.pendingDrawSelect.push({
          type: 'low', sp, x: cx, y: 135, face: i ? -1 : 1, scale: targetScale,
        });
      }
    }
  }

export function drawSelectHud(c, S, meta) {
    // Заголовок вибору в стилі SF6 Street Ink (опущений на 6 px для чистого відступу від верхньої межі)
    c.save();
    c.translate(640, 64);
    c.transform(1, 0, -0.14, 1, 0, 0);
    c.fillStyle = '#090812';
    c.fillRect(-230, -34, 460, 50);
    c.strokeStyle = '#00e5ff';
    c.lineWidth = 3;
    c.strokeRect(-230, -34, 460, 50);
    c.restore();
    this.text(c, 'ОБЕРИ ГЕРОЯ', 640, 73, 42, '#ffffff', 'center');

    for (let i = 0; i < 2; i++) {
      const s = S.sel[i], C = ROSTER[s.c], cx = i ? 960 : 320, col = colors(C);
      const accent = i ? '#ff2a7a' : '#00e5ff';
      const who = meta.labels ? meta.labels[i] : 'ГРАВЕЦЬ ' + (i + 1);

      c.save();
      c.translate(cx, 138);
      c.transform(1, 0, -0.14, 1, 0, 0);
      c.fillStyle = '#090812';
      c.fillRect(-110, -18, 220, 28);
      c.fillStyle = accent;
      c.fillRect(i ? 104 : -110, -18, 6, 28);
      c.restore();
      this.text(c, who, cx, 145, 20, accent, 'center');

      this.text(c, (s.ok ? '' : '◄  ') + C.name + (s.ok ? '' : '  ►'), cx, 608, 40, col[0], 'center');
      const title = C.atlas && !this.atlases[C.atlas] ? (this.atlasErrors.has(C.atlas) ? 'Спрайти недоступні' : 'Завантаження…') : C.title;
      this.text(c, title, cx, 640, 20, '#e8e2ff', 'center');
      for (let n = 0; n < ROSTER.length; n++) {
        c.save();
        c.translate(cx + (n - (ROSTER.length - 1) / 2) * 24, 654);
        c.transform(1, 0, -0.22, 1, 0, 0);
        c.fillStyle = n === s.c ? accent : '#4a4068';
        c.fillRect(-9, -3, 18, 6);
        c.restore();
      }
      if (s.ok) this.text(c, 'ГОТОВИЙ!', cx, 196, 30, '#ffe27a', 'center');
    }

    // Діагональний мазок під центральним VS
    c.save();
    c.strokeStyle = '#ff2a7a';
    c.lineWidth = 10;
    c.beginPath(); c.moveTo(596, 390); c.lineTo(684, 314); c.stroke();
    c.restore();
    this.text(c, 'VS', 640, 372, 66, '#ffffff', 'center');
    this.text(c, ARENAS[S.arena].name.toUpperCase(), 640, 412, 18, '#ffe27a', 'center');
    if (ARENAS.length > 1 && meta.mode !== 'demo' && !S.sel[0].ok) {
      const arenaHint = meta.me === 1 ? 'Арену обирає хост' : meta.inputDevice === 'pad' ? 'RB — змінити арену' : 'E — змінити арену';
      this.text(c, arenaHint, 640, 437, 16, '#e8e2ff', 'center');
    }
    // U-8: компактна сітка з 4 портретів із курсорами P1 / P2 замість тонких рисок
    if (this.portraits) {
      const cellW = 54, cellH = 54, gap = 10;
      const gridW = ROSTER.length * cellW + (ROSTER.length - 1) * gap;
      const gx0 = 640 - gridW / 2, gy0 = 516;
      for (let n = 0; n < ROSTER.length; n++) {
        const px = gx0 + n * (cellW + gap);
        const p1Here = S.sel[0].c === n, p2Here = S.sel[1].c === n;
        this.skewRect(c, px - 2, gy0 - 2, cellW + 4, cellH + 4, -5, 'rgba(9, 8, 18, 0.90)',
          p1Here && p2Here ? '#ffe066' : p1Here ? '#00e5ff' : p2Here ? '#ff2a7a' : 'rgba(255,255,255,0.28)',
          p1Here || p2Here ? 2.6 : 1.3);
        c.save();
        c.beginPath();
        c.moveTo(px - 5 + 5, gy0); c.lineTo(px + cellW, gy0);
        c.lineTo(px + cellW - 5, gy0 + cellH); c.lineTo(px, gy0 + cellH);
        c.closePath(); c.clip();
        c.drawImage(this.portraits, n * 256, 0, 256, 256, px - 3, gy0 - 2, cellW + 6, cellH + 6);
        c.restore();
        if (p1Here) this.text(c, 'P1', px + 14, gy0 - 6, 12, '#00e5ff', 'center');
        if (p2Here) this.text(c, 'P2', px + cellW - 14, gy0 + cellH + 13, 12, '#ff2a7a', 'center');
      }
    }
    if (S.sel[0].ok && S.sel[1].ok) this.text(c, 'Починаємо…', 640, 692, 26, '#00e5ff', 'center');
    else if (meta.hint) this.text(c, meta.hint, 640, 692, 20, '#cfc6ee', 'center');
  }

  // ---------- HUD (Street Fighter 6 Urban Street Ink, плавний HD) ----------
export function text(c, str, x, y, size, color, align = 'left', stroke = true, italic = false) {
    c.font = `${italic ? 'italic ' : ''}900 ${size}px ${FONT}`;
    c.textAlign = align;
    c.textBaseline = 'alphabetic';
    if (stroke) {
      c.lineJoin = 'round';
      c.lineCap = 'round';
      c.lineWidth = Math.max(3.5, size / 5.8);
      c.strokeStyle = 'rgba(7, 6, 13, 0.92)';
      c.strokeText(str, x, y);
    }
    c.fillStyle = color;
    c.fillText(str, x, y);
  }

export function skewRect(c, x, y, w, h, skew, fill, stroke = null, lw = 2) {
    c.beginPath();
    c.moveTo(x + skew, y);
    c.lineTo(x + w + skew, y);
    c.lineTo(x + w, y + h);
    c.lineTo(x, y + h);
    c.closePath();
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.lineJoin = 'round'; c.lineWidth = lw; c.strokeStyle = stroke; c.stroke(); }
  }

export function drawPortraitBadge(c, slotIdx, i, accent, secondary, lowHp = false) {
    // Гострокутний трикутний щит як на [Image #2]: контур й патьоки малюються ПІД портретом, а голова чисто виступає поверх верхнього краю!
    const dir = i ? -1 : 1;
    const outerX = i ? 1252 : 28;
    const topY = 26;
    const innerX = outerX + dir * 134;
    const innerY = 48;
    const tipX = outerX + dir * 64;
    const tipY = 122;

    c.save();
    // Пульсуюче тривожне свічення при критичному здоров'ї (<= 25 HP)
    const dangerPulse = lowHp ? (0.55 + 0.45 * Math.sin(this.time * 0.24)) : 0;
    const mist = c.createRadialGradient(tipX, tipY - 12, 8, tipX, tipY - 12, lowHp ? 82 : 74);
    if (lowHp) {
      mist.addColorStop(0, `rgba(255, 42, 68, ${(0.52 * dangerPulse + 0.16).toFixed(2)})`);
      mist.addColorStop(0.55, 'rgba(255, 22, 48, 0.22)');
    } else {
      mist.addColorStop(0, i ? 'rgba(255, 224, 102, 0.42)' : 'rgba(0, 229, 255, 0.40)');
      mist.addColorStop(0.55, i ? 'rgba(255, 42, 122, 0.24)' : 'rgba(255, 224, 102, 0.20)');
    }
    mist.addColorStop(1, 'rgba(0, 0, 0, 0)');
    c.fillStyle = mist;
    c.fillRect(Math.min(outerX, innerX) - 24, 0, 185, 165);

    // Кольоровий фон трикутника
    c.beginPath();
    c.moveTo(outerX, topY);
    c.lineTo(innerX, innerY);
    c.lineTo(tipX, tipY);
    c.closePath();
    const bgGrad = c.createLinearGradient(outerX, topY, tipX, tipY);
    bgGrad.addColorStop(0, accent);
    bgGrad.addColorStop(1, i ? '#7c1244' : '#094e72');
    c.fillStyle = bgGrad;
    c.fill();

    // Краплі фарби, що стікають прямо з нижніх ребер трикутника (без зависання в повітрі)
    const edgePt = (ax, ay, bx, by, t) => [ax + (bx - ax) * t, ay + (by - ay) * t];
    const [d1x, d1y] = edgePt(outerX, topY, tipX, tipY, 0.56);
    const [d2x, d2y] = edgePt(tipX, tipY, innerX, innerY, 0.14);
    const [d3x, d3y] = edgePt(tipX, tipY, innerX, innerY, 0.26);
    for (const [bx, by, len, w, col] of [
      [d1x, d1y, 26, 3.2, accent],
      [d2x, d2y, 24, 3.4, secondary],
      [d3x, d3y, 15, 2.5, secondary],
    ]) {
      c.strokeStyle = col;
      c.lineWidth = w;
      c.lineCap = 'round';
      c.beginPath(); c.moveTo(bx, by - 1); c.lineTo(bx, by + len); c.stroke();
    }

    // Товста чорнильна рамка трикутника МАЛЮЄТЬСЯ ДО портрета — верхня лінія не ріже голову/шапку!
    c.beginPath();
    c.moveTo(outerX, topY);
    c.lineTo(innerX, innerY);
    c.lineTo(tipX, tipY);
    c.closePath();
    c.lineJoin = 'miter';
    c.lineWidth = 6.5;
    c.strokeStyle = '#07060d';
    c.stroke();
    c.lineWidth = 1.8;
    c.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    c.stroke();

    // Портрет обрізається лише по нижній V-воронці (трохи всередину, щоб видно контур знизу), а верх вільно виступає
    if (this.portraits) {
      c.save();
      c.beginPath();
      c.moveTo(outerX - dir * 18, -32);
      c.lineTo(innerX + dir * 18, -32);
      c.lineTo(innerX - dir * 4, innerY - 1);
      c.lineTo(tipX, tipY - 3);
      c.lineTo(outerX + dir * 4, topY + 1);
      c.closePath();
      c.clip();

      // slotIdx 0 = Супермен 2025 (дивиться праворуч), slotIdx 1 = Хенкок 4 (дивиться ліворуч)
      const portraitFace = (slotIdx === 1 ? -1 : 1) * (i ? -1 : 1);
      c.translate(tipX + dir * 2, tipY - 5);
      c.scale(portraitFace, 1);
      c.drawImage(this.portraits, slotIdx * 256, 0, 256, 256, -56, -110, 112, 112);
      c.restore();
    }
    c.restore();
  }

export function drawHud(c, S, meta) {
    const F = S.F; if (!F) return;
    // Під час кінематографічного фаталіті м'яко приглушуємо бойовий HUD, залишаючи банери яскравими
    const hudAlpha = S.ph === 'finisher' && !S.fin.done ? 0.22 : (S.fin.done ? 0.38 : 1);
    c.save();
    c.globalAlpha = hudAlpha;
    const BW = 412, BH = 21, BY = 45;
    for (let i = 0; i < 2; i++) {
      const f = F[i], slotIdx = S.sel[i].c, C = ROSTER[slotIdx];
      const accent = i ? '#ff2a7a' : '#00e5ff';
      const secondary = i ? '#ff6b9e' : '#00e5ff';
      if (this.hpLag[i] < f.hp) this.hpLag[i] = f.hp; else this.hpLag[i] += (f.hp - this.hpLag[i]) * 0.06;

      // Чорнильна підкладка за ім'ям, HP і DRIVE (як у макеті Image #1)
      const x0 = i ? 702 : 166;
      const skew = i ? -12 : 12;
      c.save();
      this.skewRect(c, x0 - (i ? 12 : 24), 18, BW + 36, 76, skew * 0.9, 'rgba(7, 6, 13, 0.78)');
      c.restore();

      const lag = (this.hpLag[i] / 100) * BW;
      const hp = (f.hp / 100) * BW;

      // Рамка і фон шкали здоров'я
      this.skewRect(c, x0 - 3, BY - 3, BW + 6, BH + 6, skew, '#090812', 'rgba(255,255,255,0.45)', 1.5);
      this.skewRect(c, x0, BY, BW, BH, skew, 'rgba(42, 16, 36, 0.92)');

      // Плавний білий слід шкоди + яскравий градієнт здоров'я
      const lagX = i ? x0 : x0 + BW - lag;
      this.skewRect(c, lagX, BY, lag, BH, skew, '#fff3d6');
      const hpX = i ? x0 : x0 + BW - hp;
      const hpGrad = c.createLinearGradient(x0, BY, x0 + BW, BY);
      if (f.hp <= 25) {
        hpGrad.addColorStop(0, '#ff1844'); hpGrad.addColorStop(1, '#ff7733');
      } else if (i === 0) {
        hpGrad.addColorStop(0, '#00e5ff'); hpGrad.addColorStop(0.45, '#59e8b8'); hpGrad.addColorStop(1, '#ffd24a');
      } else {
        hpGrad.addColorStop(0, '#ffd24a'); hpGrad.addColorStop(0.42, '#ff6d3a'); hpGrad.addColorStop(1, '#ff1c6b');
      }
      this.skewRect(c, hpX, BY, hp, BH, skew, hpGrad);
      if (hp > 6) this.skewRect(c, hpX + 3, BY + 2, hp - 6, 4, skew, 'rgba(255,255,255,0.34)');

      // Ім'я бійця поверх чорної смуги
      const you = meta.me === i ? ' (ВИ)' : '';
      this.text(c, C.name + you, i ? x0 + BW - 22 : x0 + 22, 37, 20, '#ffffff', i ? 'right' : 'left');

      // Реальна детермінована шкала ЗАРЯД (5 сегментів по 100 одиниць, EX/Drive = 2 сегменти, Ультра = 5)
      const driveSegs = 5, segW = 34, segH = 9, segGap = 5;
      const meter = f.meter || 0;
      const fullSegs = Math.floor(meter / 100);
      if (fullSegs > Math.floor((this.lastMeter[i] || 0) / 100)) this.meterFlash[i] = 16;
      this.lastMeter[i] = meter;
      if (this.meterFlash[i] > 0) this.meterFlash[i]--;
      const segPulse = this.meterFlash[i] > 0 ? this.meterFlash[i] / 16 : 0;
      const ultraReady = meter >= 500;
      const driveReady = meter >= 200;
      const driveLabelX = i ? x0 + BW - 14 : x0 + 14;
      const chargeLabel = ultraReady ? 'УЛЬТРА!' : driveReady ? 'ЗАРЯД+' : 'ЗАРЯД';
      const glowK = ultraReady ? 0.55 + 0.45 * Math.sin(this.time * 0.09) : 0;
      const chargeCol = segPulse > 0.35 ? '#ffe066' : ultraReady ? (glowK > 0.4 ? '#ffe88a' : '#ffcf48') : accent;
      c.font = `900 12px ${FONT}`;
      const minLabelGap = Math.ceil(Math.max(c.measureText('УЛЬТРА!').width, c.measureText('ЗАРЯД+').width)) + 26;
      this.text(c, chargeLabel, driveLabelX, BY + BH + 16, 12, chargeCol, i ? 'right' : 'left');
      for (let d = 0; d < driveSegs; d++) {
        const sx = i
          ? x0 + BW - minLabelGap - (d + 1) * segW - d * segGap
          : x0 + minLabelGap + d * (segW + segGap);
        const frac = Math.max(0, Math.min(1, (meter - d * 100) / 100));
        const fillCol = (d === fullSegs - 1 && segPulse > 0.15) ? '#ffffff' : ultraReady ? '#ffe066' : driveReady ? '#2ee8ff' : (i ? '#ff4a8a' : '#25b8e8');
        this.skewRect(c, sx, BY + BH + 7, segW, segH, skew * 0.55, 'rgba(22, 18, 38, 0.9)', fullSegs >= d + 1 ? 'rgba(255,255,255,0.65)' : 'rgba(255,255,255,0.28)', 1.2);
        if (frac > 0.02) {
          this.skewRect(c, i ? sx + segW * (1 - frac) : sx, BY + BH + 7, segW * frac, segH, skew * 0.55, fillCol);
        }
      }

      // Медальйони раундів біля центру + лічильник максимального/поточного комбо
      for (let k = 0; k < WINS_NEEDED; k++) {
        const wx = i ? x0 + 38 + k * 24 : x0 + BW - 58 - k * 24;
        const won = S.wins[i] > k;
        this.skewRect(c, wx, BY + BH + 25, 18, 10, skew * 0.5, won ? '#ffe066' : 'rgba(26, 22, 46, 0.9)', won ? '#ff2a7a' : 'rgba(255,255,255,0.3)', 1.5);
      }
      // Бейдж лічильника комбо показуємо лише коли немає великого графіті-бейжда (усуваємо дубль «КОМБО ×5» + «5 УДАРІВ»)
      const mc = this.maxCombo[i];
      const liveN = this.combo[i]?.n || 0;
      if (liveN < 2 && mc >= 2) {
        const comboBadgeX = i ? x0 + 106 : x0 + BW - 106;
        c.save();
        this.skewRect(c, comboBadgeX - 46, BY + BH + 22, 92, 16, skew * 0.5, 'rgba(10, 9, 20, 0.88)', accent, 1.3);
        this.text(c, `МАКС ×${mc}`, comboBadgeX, BY + BH + 34, 11, '#e6e0ff', 'center', false, true);
        c.restore();
      }

      // Рахунок раундів біля центрального таймера (як `1` на Image #1)
      this.skewRect(c, i ? x0 + 4 : x0 + BW - 26, BY + BH + 22, 22, 18, skew * 0.4, '#090812', 'rgba(255,255,255,0.35)', 1.2);
      this.text(c, String(S.wins[i]), i ? x0 + 15 : x0 + BW - 15, BY + BH + 36, 14, '#ffffff', 'center', false);

      // Портрет малюється поверх країв смуги HP для живого багатошарового ефекту
      this.drawPortraitBadge(c, slotIdx, i, accent, secondary, f.hp <= 25);

      // Назва спецприйому з єдиним плавним таймінгом появи (6f), утримання (32f) і згасання (14f)
      const p = this.pop[i];
      if (p) {
        if (++p.t > 52) this.pop[i] = null;
        else {
          const fadeIn = p.t < 6 ? ease(p.t / 6) : 1;
          const fadeOut = p.t > 38 ? (52 - p.t) / 14 : 1;
          const alpha = fadeIn * fadeOut;
          const slide = p.t < 6 ? (1 - fadeIn) * (i ? 18 : -18) : 0;
          const label = p.text.toUpperCase();
          c.save();
          c.globalAlpha = alpha;
          c.font = `900 18px ${FONT}`;
          const tw = Math.min(340, c.measureText(label).width + 24);
          const bx = (i ? x0 + BW - 42 - tw : x0 + 42) + slide;
          this.skewRect(c, bx, 108, tw, 26, -8, 'rgba(10, 8, 22, 0.80)', 'rgba(255, 226, 122, 0.48)', 1.2);
          this.text(c, label, bx + tw / 2, 126, 18, '#ffe27a', 'center', false, true);
          c.restore();
        }
      }

      // Великий SF6 графіті-бейдж комбо (`4 УДАРИ!`)
      const cb = this.combo[i];
      if (cb) {
        if (++cb.t > 105) this.combo[i] = null;
        else {
          const popScale = cb.t < 7 ? 1 + (7 - cb.t) * 0.05 : 1;
          const slide = cb.t < 8 ? (1 - ease(cb.t / 8)) * (i ? 42 : -42) : 0;
          const a = cb.t > 84 ? (105 - cb.t) / 21 : 1;
          const bx = (i ? 1152 : 128) + slide;
          c.save();
          c.globalAlpha = a;
          c.translate(bx, 236);
          c.rotate(i ? 0.06 : -0.06);
          c.scale(popScale, popScale);
          // Графіті-мазок за плашкою
          const splat = c.createRadialGradient(0, 0, 12, 0, 0, 110);
          splat.addColorStop(0, i ? 'rgba(255, 42, 122, 0.55)' : 'rgba(0, 229, 255, 0.55)');
          splat.addColorStop(1, 'rgba(0, 0, 0, 0)');
          c.fillStyle = splat;
          c.fillRect(-115, -55, 230, 110);
          this.skewRect(c, -96, -34, 192, 66, -12, 'rgba(9, 8, 18, 0.90)', accent, 2.5);
          this.text(c, String(cb.n), -58, 14, 52, '#ffe066', 'center', true, true);
          this.text(c, cb.n < 5 ? 'УДАРИ' : 'УДАРІВ', 22, -4, 22, '#ffffff', 'center', true, true);
          this.text(c, `${cb.dmg}% ШКОДИ`, 22, 19, 14, accent, 'center', false, true);
          c.restore();
        }
      }
    }

    // Центральний трафаретний таймер + червоний мазок + бейдж раунду
    const sec = Math.max(0, Math.ceil(S.timer / 60));
    c.save();
    const timerMist = c.createRadialGradient(640, 52, 6, 640, 52, 62);
    timerMist.addColorStop(0, 'rgba(255, 224, 102, 0.34)');
    timerMist.addColorStop(1, 'rgba(0, 0, 0, 0)');
    c.fillStyle = timerMist;
    c.fillRect(574, 0, 132, 114);
    c.fillStyle = '#e81e54';
    c.beginPath(); c.moveTo(598, 88); c.lineTo(676, 16); c.lineTo(686, 26); c.lineTo(608, 94); c.closePath(); c.fill();
    this.skewRect(c, 598, 25, 84, 56, -9, 'rgba(9, 8, 18, 0.94)', 'rgba(255, 255, 255, 0.45)', 2);
    if (S.training) {
      this.text(c, '∞', 640, 69, 44, '#00e5ff', 'center');
      this.text(c, 'ТРЕНАЖЕР', 640, 96, 11.5, '#ffe27a', 'center');
    } else {
      this.text(c, String(sec).padStart(2, '0'), 640, 68, 42, sec <= 10 ? '#ff3a66' : '#ffffff', 'center');
      this.text(c, `РАУНД ${S.round}`, 640, 96, 12, '#ffe27a', 'center');
    }
    c.restore();

    // Історія вводу ліворуч (режим «Тренування»)
    if (meta.showHistory && meta.inputHistory?.length) {
      c.save();
      const list = meta.inputHistory.slice(0, 9);
      this.skewRect(c, 18, 152, 148, 22 + list.length * 24, -6, 'rgba(9, 8, 18, 0.78)', 'rgba(0, 229, 255, 0.35)', 1.5);
      this.text(c, 'ВВІД', 30, 170, 12, '#00e5ff', 'left', false);
      list.forEach((item, idx) => {
        const ry = 194 + idx * 24;
        this.text(c, item.dir || '·', 30, ry, 15, '#ffe066', 'left', false);
        this.text(c, item.act || '', 58, ry, 14, item.color || '#ffffff', 'left', false);
        if (item.frames > 1) this.text(c, `${item.frames}f`, 154, ry, 11.5, '#a79cd0', 'right', false);
      });
      c.restore();
    }

    if (meta.ping != null) this.text(c, `пінг ${meta.ping} мс`, 640, 122, 14, '#a79cd0', 'center');

    // Візуальні інтро-плашки героїв перед «РАУНД 1»
    if (S.ph === 'intro' && S.round === 1 && !S.training && S.pt < 86) {
      const slideIn = ease(S.pt / 14);
      const slideOut = S.pt > 68 ? ease((S.pt - 68) / 18) : 0;
      const alpha = 1 - slideOut;
      if (alpha > 0.02) {
        for (let i = 0; i < 2; i++) {
          const ch = F[i].ch;
          const accents = ['#00e5ff', '#ff9c54', '#66d9ff', '#ffe066'];
          const accent = accents[ch] || '#00e5ff';
          const title = ROSTER[S.sel[i].c].name;
          const subtitle = CHARS[ch].title.toUpperCase();
          const dir = i ? 1 : -1;
          const off = ((1 - slideIn) + slideOut) * 320 * dir;
          const bx = (i ? 954 : 326) + off;
          c.save();
          c.globalAlpha = alpha;
          this.skewRect(c, bx - 150, 174, 300, 56, i ? -12 : 12, 'rgba(9, 8, 18, 0.88)', accent, 2.2);
          this.text(c, title, bx, 200, 24, '#ffffff', 'center', true, true);
          this.text(c, subtitle, bx, 221, 13, accent, 'center', false);
          c.restore();
        }
      }
    }

    // Нижня напівпрозора панель підказок (предмет або керування)
    if (S.ph === 'fight' && meta.mode !== 'demo') {
      const arena = ARENAS[S.arena];
      const items = arenaProps(arena);
      let nearItem = null;
      for (const f of F) {
        if (meta.me >= 0 && meta.me !== f.i) continue;
        for (let idx = 0; idx < items.length; idx++) {
          if (S.props[idx] && Math.abs(f.x - items[idx].x) <= PROP_RANGE) {
            nearItem = items[idx];
            break;
          }
        }
        if (nearItem) break;
      }
      const isPad = meta.inputDevice === 'pad';
      const activeIdx = meta.me >= 0 ? meta.me : 0;
      const activeMeter = F[activeIdx]?.meter || 0;
      const meterHint = activeMeter >= 500
        ? (isPad ? ' · A+B УЛЬТРА!' : meta.mode === 'local' ? ' · K+H УЛЬТРА!' : ' · K+L УЛЬТРА!')
        : activeMeter >= 200
          ? (isPad ? ' · X+A DRIVE' : meta.mode === 'local' ? ' · P+K DRIVE' : ' · J+K DRIVE')
          : '';
      const sp0 = CHARS[F[activeIdx]?.ch ?? 0]?.specials?.[0];
      const spMvName = sp0 ? (CHARS[F[activeIdx]?.ch ?? 0]?.moves?.[sp0.mv]?.n || '') : '';
      const spShort = spMvName.length <= 12 ? spMvName : spMvName.split(' ')[0];
      const spDir = sp0?.motion === 'DF' ? '↓→' : sp0?.motion === 'DB' ? '↓←' : sp0?.motion === 'BF' ? '←→' : sp0?.motion === 'DD' ? '↓↓' : sp0?.hold === 'D' ? '↓' : '';
      const spBtnPad = sp0?.btn === 'P' ? 'X' : sp0?.btn === 'K' ? 'A' : 'B';
      const spBtnKbd = sp0?.btn === 'P' ? 'J' : sp0?.btn === 'K' ? 'K' : 'L';
      const spTagPad = sp0 ? `${spDir} ${spBtnPad}${spShort ? ' ' + spShort.toUpperCase() : ''}`.trim() : '↓→ X';
      const spTagKbd = sp0 ? `${spDir} ${spBtnKbd}${spShort ? ' ' + spShort.toUpperCase() : ''}`.trim() : '↓→ J';
      const stripLabel = nearItem
        ? `${nearItem.name.toUpperCase()} · ${isPad ? 'RB / VIEW — КИНУТИ' : (meta.mode === 'local' ? 'E / PgDn' : 'E') + ' — КИНУТИ'}`
        : isPad
          ? `X / A / B · LB ЗАХВАТ · ${spTagPad} · RT БЛОК · RB ОБ’ЄКТ${meterHint}`
          : (meta.mode === 'local' ? `P · K · H · U ЗАХВАТ · БЛОК · E ОБ’ЄКТ${meterHint}`
            : `J / K / L · U ЗАХВАТ · ${spTagKbd} · E ОБ’ЄКТ${meterHint}`);
      const stripColor = nearItem ? (nearItem.color || '#ffe27a') : '#dcd6f7';
      const stripCx = S.training ? 445 : 640;
      const parts = stripLabel.split(' · ').map((s) => s.trim()).filter(Boolean);
      c.save();
      c.font = `800 12.5px ${FONT}`;
      const widths = parts.map((p) => c.measureText(p).width + 18);
      const totalW = Math.min(720, widths.reduce((a, b) => a + b, 0) + Math.max(0, parts.length - 1) * 8 + 16);
      let cursorX = stripCx - totalW / 2 + 8;
      this.skewRect(c, stripCx - totalW / 2, 682, totalW, 28, -8, 'rgba(9, 8, 18, 0.76)', nearItem ? stripColor : 'rgba(255, 255, 255, 0.16)', 1.3);
      for (let pi = 0; pi < parts.length; pi++) {
        const pw = widths[pi];
        this.skewRect(c, cursorX, 687, pw, 18, -5, 'rgba(255, 255, 255, 0.08)', 'rgba(255, 255, 255, 0.22)', 1.0);
        this.text(c, parts[pi], cursorX + pw / 2 - 2, 700, 12, stripColor, 'center', false);
        cursorX += pw + 8;
      }
      c.restore();
    }

    // Відновлюємо повну прозорість для банерів фаталіті та перемоги
    c.restore();

    // Банери бою
    const b = this.banner;
    if (b) {
      if (++b.t > b.dur || (b.finishHint && S.ph !== 'finish')) this.banner = null;
      else {
        const s = b.t < 8 ? 1.6 - 0.6 * ease(b.t / 8) : 1, a = b.dur - b.t < 10 ? (b.dur - b.t) / 10 : 1;
        c.globalAlpha = a;
        if (b.finishHint) {
          const blink = Math.floor(b.t / 14) % 2;
          this.text(c, b.text, 640, 210, Math.round(84 * s), blink ? '#ff2a7a' : '#ffffff', 'center');
          const h = b.finishHint, me = meta.me == null || meta.me < 0 || meta.me === h.w || meta.mode !== 'online';
          if (me) {
            const isPad = meta.inputDevice === 'pad';
            const keys = isPad ? ['B', 'A', 'X'] : (meta.mode === 'local' && h.w === 1 ? ['Num3 /', 'Num4 ;', 'Num5 ′'] : ['L', 'H', 'J']);
            const moves = FINISHERS[F[h.w].ch].map((fin, i) => keys[i] + ' — ' + fin.name);
            this.text(c, moves.join('   ·   '), 640, 262, 21, '#ffe27a', 'center');
            this.text(c, isPad ? 'Клавіатура: L / H / J' : 'Геймпад Xbox: B / A / X', 640, 319, 18, '#e8e2ff', 'center');
          }
          const left = Math.max(0, 1 - S.pt / FINISH_TIME);
          this.skewRect(c, 440, 280, 400, 14, -6, '#090812', '#00e5ff', 1.5);
          this.skewRect(c, 443, 283, 394 * left, 8, -4, '#ff2a7a');
        } else {
          this.text(c, b.text, 640, 330, Math.round(110 * s), b.color, 'center');
          if (b.sub) this.text(c, b.sub, 640, 384, 34, '#ffffff', 'center');
        }
        c.globalAlpha = 1;
      }
    }
    if (S.ph === 'finisher' || (S.ph === 'matchEnd' && S.fin.done)) {
      const fin = FINISHERS[S.F[S.fin.by].ch][S.fin.variant];
      if (S.ph === 'matchEnd' || S.fin.t >= fin.gone) {
        this.text(c, 'ФАТАЛІТІ', 640, 206, 78, '#ff2a7a', 'center');
        this.text(c, '«' + fin.name + '»', 640, 254, 36, '#ffe27a', 'center');
      }
    }
    if (S.ph === 'matchEnd' && S.win >= 0) {
      const C = ROSTER[S.sel[S.win].c];
      this.text(c, C.name + ' ПЕРЕМАГАЄ', 640, 326, 47, colors(C)[0], 'center');
      const ready = S.training ? S.pt > 60 : S.pt > 100;
      if (ready && Math.floor(S.pt / 30) % 2) {
        this.text(c, meta.rematchHint || (S.training ? 'J — продовжити тренування' : 'Удар рукою — реванш'), S.training ? 445 : 640, 682, S.training ? 24 : 30, '#ffffff', 'center');
      }
    }
  }
