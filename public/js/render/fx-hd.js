// Q-3: гладкі HD-ефекти (винесено з renderer.js без зміни поведінки).
import { FLOOR_Y, VIEW_W } from '../sim/core.js';

const ease = (t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);

export function drawHdFxItem(c, fx, cam, gy) {
    const S4 = 4;
    const p = fx.t / Math.max(1, fx.dur);
    const inv = 1 - p;
    const wx = (fx.x - cam) * S4;
    const wy = (gy - fx.y) * S4;
    c.save();
    if (fx.kind === 'impact') {
      const d = fx.dir || 1;
      const rBase = (fx.heavy ? 24 : 15) * (0.65 + p * 0.65);
      c.globalAlpha = Math.pow(inv, 1.35);
      const grad = c.createRadialGradient(wx, wy, 1, wx, wy, rBase * 1.45);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.32, fx.col || '#ffe89c');
      grad.addColorStop(1, 'rgba(255, 130, 50, 0)');
      c.fillStyle = grad;
      c.beginPath(); c.arc(wx, wy, rBase * 1.45, 0, Math.PI * 2); c.fill();
      if (fx.t <= 2) {
        c.fillStyle = '#ffffff';
        c.beginPath(); c.arc(wx, wy, fx.heavy ? 9 : 6, 0, Math.PI * 2); c.fill();
      }
      c.strokeStyle = fx.heavy ? '#fff4cc' : '#ffffff';
      c.lineWidth = fx.heavy ? 2.4 : 1.6;
      c.lineCap = 'round';
      for (let i = -2; i <= 2; i++) {
        const ang = i * 0.42 + (d < 0 ? Math.PI : 0);
        const r0 = rBase * 0.35;
        const r1 = rBase * (1.25 + (i % 2 === 0 ? 0.55 : 0.15));
        c.beginPath();
        c.moveTo(wx + Math.cos(ang) * r0, wy + Math.sin(ang) * r0);
        c.lineTo(wx + Math.cos(ang) * r1, wy + Math.sin(ang) * r1);
        c.stroke();
      }
    } else if (fx.kind === 'block') {
      const d = fx.dir || 1;
      c.globalAlpha = inv;
      c.strokeStyle = fx.col || '#d8f2ff';
      c.lineWidth = 3.2 * inv + 1;
      c.beginPath();
      c.arc(wx, wy, (12 + p * 16) * 1.4, (d > 0 ? Math.PI : 0) - 0.9, (d > 0 ? Math.PI : 0) + 0.9);
      c.stroke();
    } else if (fx.kind === 'ring') {
      const rad = (8 + (fx.r || 32) * p) * 2.2;
      c.globalAlpha = inv * 0.85;
      c.strokeStyle = fx.col || '#ffe066';
      c.lineWidth = Math.max(1.2, 5.5 * inv);
      c.beginPath(); c.arc(wx, wy, rad, 0, Math.PI * 2); c.stroke();
    } else if (fx.kind === 'shockwave') {
      const rx = (12 + (fx.r || 34) * p) * 3.1;
      const ry = rx * 0.24;
      c.globalAlpha = inv * 0.8;
      c.strokeStyle = fx.col || '#e8e0ff';
      c.lineWidth = Math.max(1.2, 5 * inv);
      c.beginPath(); c.ellipse(wx, wy - 2, rx, ry, 0, 0, Math.PI * 2); c.stroke();
    } else if (fx.kind === 'guard_crush') {
      const d = fx.dir || 1;
      const col = fx.col || '#00e5ff';
      c.globalAlpha = Math.pow(inv, 0.85);
      const rad = (20 + p * 60) * 1.28;
      c.strokeStyle = col;
      c.lineCap = 'round';
      // Асиметричні рвані уламки енергії замість рівномірної дуги
      const shards = [
        [-1.18, 0.22, 0.72, 4.6], [-0.74, 0.34, 1.06, 2.8], [-0.28, 0.19, 0.88, 5.4],
        [0.06, 0.38, 1.18, 2.2], [0.52, 0.24, 0.82, 4.8], [0.92, 0.28, 1.12, 3.0],
      ];
      for (const [off, span, rm, lw] of shards) {
        const a0 = off + (d > 0 ? -0.18 : Math.PI - 0.18);
        c.lineWidth = Math.max(1.2, lw * inv);
        c.beginPath();
        c.arc(wx, wy, rad * rm, a0, a0 + span);
        c.stroke();
      }
      c.strokeStyle = '#ffffff';
      c.lineWidth = Math.max(1, 2.6 * inv);
      for (let i = -2; i <= 2; i++) {
        const ang = i * 0.48 + (d < 0 ? Math.PI : 0) + (i % 2 ? 0.08 : -0.06);
        c.beginPath();
        c.moveTo(wx + Math.cos(ang) * 10, wy + Math.sin(ang) * 10);
        c.lineTo(wx + Math.cos(ang) * (rad * 0.95), wy + Math.sin(ang) * (rad * 0.95));
        c.stroke();
      }
      if (fx.t <= 3) {
        c.globalAlpha = (1 - fx.t / 4) * 0.6;
        c.strokeStyle = '#ffffff';
        c.lineWidth = 3;
        c.beginPath(); c.arc(wx, wy, 24 + fx.t * 10, 0, Math.PI * 2); c.stroke();
      }
    } else if (fx.kind === 'mach_cone') {
      // М'яка дугоподібна повітряна хвиля зміщена за плечі (обличчя та емблема залишаються чистими)
      const d = fx.dir || 1;
      const ang = fx.ang || 0;
      c.translate(wx, wy);
      c.rotate(ang);
      c.scale(d, 1);
      const grad = c.createRadialGradient(-48, 0, 10, -48, 0, 86);
      grad.addColorStop(0, fx.ex ? 'rgba(255, 224, 118, 0.26)' : 'rgba(220, 244, 255, 0.24)');
      grad.addColorStop(0.55, fx.ex ? 'rgba(255, 204, 88, 0.11)' : 'rgba(165, 220, 255, 0.09)');
      grad.addColorStop(1, 'rgba(165, 220, 255, 0)');
      c.fillStyle = grad;
      c.beginPath(); c.ellipse(-52, 0, 68, 48, 0, 0, Math.PI * 2); c.fill();
      c.lineCap = 'round';
      // 2 асиметричні дуги ударної хвилі позаду плечей
      c.strokeStyle = fx.ex ? 'rgba(255, 232, 138, 0.48)' : 'rgba(235, 248, 255, 0.44)';
      c.lineWidth = 2.8;
      c.beginPath(); c.arc(-44, -2, 54, -Math.PI * 0.34, Math.PI * 0.30); c.stroke();
      c.strokeStyle = fx.ex ? 'rgba(255, 210, 96, 0.24)' : 'rgba(165, 222, 255, 0.24)';
      c.lineWidth = 1.8;
      c.beginPath(); c.arc(-74, 2, 64, -Math.PI * 0.28, Math.PI * 0.28); c.stroke();
      // Тонкі смуги швидкості позаду тіла/плаща
      c.lineWidth = 1.6;
      for (let i = -2; i <= 2; i++) {
        if (i === 0) continue;
        const yOff = i * 24;
        const len = 46 + ((fx.seed || 0) * 19 + Math.abs(i) * 23) % 40;
        const sg = c.createLinearGradient(-44, yOff, -44 - len, yOff);
        sg.addColorStop(0, i % 2 === 0 ? 'rgba(255,255,255,0.42)' : 'rgba(168,224,255,0.34)');
        sg.addColorStop(1, 'rgba(255,255,255,0)');
        c.strokeStyle = sg;
        c.beginPath(); c.moveTo(-44, yOff); c.lineTo(-44 - len, yOff); c.stroke();
      }
    } else if (fx.kind === 'frost_cone') {
      // Плавний конус морозного дихання точно зі складених губ (без різкої вертикальної кромки!)
      const d = fx.dir || 1;
      c.translate(wx, wy);
      c.scale(d, 1);
      const len = fx.ex ? 236 : 196;
      const seed = fx.seed || 0;
      // 1) М'який закруглений струмінь із плавним наростанням від точки губ (x=0 без «зрізу»)
      const jet = c.createLinearGradient(-4, 0, len * 0.56, 0);
      jet.addColorStop(0.0, 'rgba(255, 255, 255, 0)');
      jet.addColorStop(0.07, 'rgba(235, 252, 255, 0.72)');
      jet.addColorStop(0.22, 'rgba(205, 244, 255, 0.62)');
      jet.addColorStop(0.62, 'rgba(148, 224, 255, 0.24)');
      jet.addColorStop(1.0, 'rgba(128, 214, 255, 0)');
      c.fillStyle = jet;
      c.beginPath();
      c.moveTo(-2, 0);
      c.quadraticCurveTo(len * 0.08, -7, len * 0.56, -24);
      c.quadraticCurveTo(len * 0.62, 0, len * 0.56, 26);
      c.quadraticCurveTo(len * 0.08, 7, -2, 0);
      c.closePath();
      c.fill();
      // 2) Компактний теплий-білий «подих» прямо біля губ для безшовного стику
      const puff = c.createRadialGradient(4, 0, 0.5, 6, 0, 18);
      puff.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
      puff.addColorStop(0.45, 'rgba(206, 246, 255, 0.42)');
      puff.addColorStop(1, 'rgba(165, 232, 255, 0)');
      c.fillStyle = puff;
      c.beginPath(); c.ellipse(6, 0, 18, 9, 0, 0, Math.PI * 2); c.fill();
      // 3) Органічні хвилі холодного туману вздовж потоку
      for (let i = 0; i < 8; i++) {
        const k = i / 7;
        const cx = 16 + k * (len * 0.86) + Math.sin(seed * 0.85 + i * 2.1) * 7;
        const cy = Math.sin(seed * 0.5 + i * 1.9) * (3 + k * 22);
        const rx = 18 + k * (fx.ex ? 56 : 44);
        const ry = 8 + k * (fx.ex ? 34 : 27);
        const mg = c.createRadialGradient(cx, cy, 2, cx, cy, rx);
        mg.addColorStop(0, `rgba(232, 251, 255, ${(0.38 * (1 - k * 0.58)).toFixed(3)})`);
        mg.addColorStop(0.55, `rgba(136, 220, 255, ${(0.22 * (1 - k * 0.65)).toFixed(3)})`);
        mg.addColorStop(1, 'rgba(128, 218, 255, 0)');
        c.fillStyle = mg;
        c.beginPath(); c.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); c.fill();
      }
      // 4) Тонкі хвилясті смужки холодного повітря
      c.lineCap = 'round';
      for (let i = -2; i <= 2; i++) {
        const sg = c.createLinearGradient(4, i * 2, len * 0.72, i * 14);
        sg.addColorStop(0, 'rgba(255,255,255,0)');
        sg.addColorStop(0.25, 'rgba(240,253,255,0.34)');
        sg.addColorStop(1, 'rgba(180,238,255,0)');
        c.strokeStyle = sg;
        c.lineWidth = i === 0 ? 2.2 : 1.3;
        const wob = Math.sin(seed * 0.7 + i * 1.8) * 5;
        c.beginPath();
        c.moveTo(4, i * 1.4);
        c.quadraticCurveTo(len * 0.32, i * 6 + wob, len * 0.72, i * 14 - wob * 0.7);
        c.stroke();
      }
      // 5) Дрібні ромбоподібні кристали льоду
      c.fillStyle = 'rgba(255, 255, 255, 0.88)';
      for (let i = 0; i < 16; i++) {
        const k = ((i * 0.13 + seed * 0.17) % 1);
        const px = 12 + k * len * 0.92;
        const py = Math.sin(i * 2.7 + seed * 0.4) * (5 + (fx.ex ? 42 : 34) * k);
        const sz = 1.6 + (i % 3) * 1.0;
        c.save();
        c.translate(px, py);
        c.rotate(seed * 0.25 + i);
        c.beginPath();
        c.moveTo(0, -sz); c.lineTo(sz * 0.65, 0); c.lineTo(0, sz); c.lineTo(-sz * 0.65, 0); c.closePath();
        c.fill();
        c.restore();
      }
    } else if (fx.kind === 'ice_shell') {
      // Повнорозмірна багатогранна крижана брила з внутрішнім заломленням, гранями, тріщинами та холодним туманом біля стоп
      const bw = 96, bh = 256;
      const offX = (fx.offX || 0) * S4;
      const crack = fx.crack ?? 0.35;
      c.translate(wx + offX, wy + 2);
      // Холодний туман біля підошви брили
      const mist = c.createRadialGradient(0, -4, 6, 0, -4, 132);
      mist.addColorStop(0, 'rgba(196, 244, 255, 0.34)');
      mist.addColorStop(0.55, 'rgba(128, 220, 255, 0.14)');
      mist.addColorStop(1, 'rgba(128, 220, 255, 0)');
      c.fillStyle = mist;
      c.beginPath(); c.ellipse(0, -4, 132, 24, 0, 0, Math.PI * 2); c.fill();
      const traceIce = () => {
        c.beginPath();
        c.moveTo(-bw * 0.78, 0);
        c.lineTo(-bw * 0.98, -bh * 0.48);
        c.lineTo(-bw * 0.62, -bh * 0.86);
        c.lineTo(-bw * 0.08, -bh);
        c.lineTo(bw * 0.56, -bh * 0.92);
        c.lineTo(bw * 0.95, -bh * 0.62);
        c.lineTo(bw * 0.84, -bh * 0.18);
        c.lineTo(bw * 0.72, 0);
        c.closePath();
      };
      traceIce();
      const grad = c.createLinearGradient(-bw, -bh, bw, 0);
      grad.addColorStop(0, 'rgba(232, 252, 255, 0.34)');
      grad.addColorStop(0.40, 'rgba(130, 232, 255, 0.10)');
      grad.addColorStop(0.75, 'rgba(92, 204, 248, 0.18)');
      grad.addColorStop(1, 'rgba(44, 152, 228, 0.36)');
      c.fillStyle = grad;
      c.fill();
      // Внутрішні діагональні бліки скла/криги
      c.save();
      traceIce();
      c.clip();
      c.fillStyle = 'rgba(255, 255, 255, 0.14)';
      c.beginPath();
      c.moveTo(-bw, -bh * 0.78); c.lineTo(bw * 0.32, -bh * 1.05);
      c.lineTo(bw * 0.55, -bh * 0.85); c.lineTo(-bw * 0.76, -bh * 0.56);
      c.closePath(); c.fill();
      c.fillStyle = 'rgba(220, 250, 255, 0.10)';
      c.beginPath();
      c.moveTo(-bw * 0.52, -bh * 0.22); c.lineTo(bw * 0.92, -bh * 0.68);
      c.lineTo(bw * 1.0, -bh * 0.54); c.lineTo(-bw * 0.36, -bh * 0.06);
      c.closePath(); c.fill();
      c.restore();
      // Повторно трасуємо зовнішній контур (save/restore не зберігає path у Canvas 2D!)
      traceIce();
      c.strokeStyle = 'rgba(236, 253, 255, 0.90)';
      c.lineWidth = 2.6;
      c.stroke();
      // Внутрішні ребра + дрібні тріщини
      c.strokeStyle = 'rgba(255,255,255,0.52)';
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(-bw * 0.62, -bh * 0.86); c.lineTo(-bw * 0.16, -bh * 0.44); c.lineTo(-bw * 0.78, 0);
      c.moveTo(-bw * 0.08, -bh); c.lineTo(bw * 0.16, -bh * 0.50); c.lineTo(bw * 0.72, 0);
      c.moveTo(-bw * 0.16, -bh * 0.44); c.lineTo(bw * 0.16, -bh * 0.50);
      c.stroke();
      if (crack > 0.05) {
        c.strokeStyle = `rgba(255, 255, 255, ${(0.42 + crack * 0.46).toFixed(2)})`;
        c.lineWidth = 1.1;
        c.beginPath();
        c.moveTo(-bw * 0.16, -bh * 0.44); c.lineTo(-bw * 0.46, -bh * 0.32); c.lineTo(-bw * 0.64, -bh * 0.40);
        c.moveTo(bw * 0.16, -bh * 0.50); c.lineTo(bw * 0.52, -bh * 0.60); c.lineTo(bw * 0.70, -bh * 0.50);
        c.stroke();
      }
    } else if (fx.kind === 'ice_shards') {
      // Гладкі різнорозмірні уламки льоду + дрібні кристали пилу
      const p2 = fx.t / Math.max(1, fx.dur);
      c.globalAlpha = Math.max(0, 1 - p2 * 0.92);
      for (let i = 0; i < 32; i++) {
        const ang = -Math.PI * 0.92 + (i / 31) * Math.PI * 1.24;
        const small = i % 3 === 2;
        const spd = (small ? 115 : 80) + (i % 5) * 44;
        const sx = wx + Math.cos(ang) * spd * p2;
        const sy = wy - 102 - Math.sin(ang) * spd * p2 + (small ? 190 : 255) * p2 * p2;
        const sz = small ? (4 + (i % 3) * 2.5) : (10 + (i % 4) * 8);
        c.save();
        c.translate(sx, sy);
        c.rotate(i * 0.8 + p2 * (small ? 8.2 : 5.0));
        c.fillStyle = i % 3 === 0 ? 'rgba(244, 254, 255, 0.94)' : i % 3 === 1 ? 'rgba(116, 224, 255, 0.80)' : 'rgba(210, 248, 255, 0.85)';
        c.strokeStyle = 'rgba(255,255,255,0.86)';
        c.lineWidth = small ? 0.8 : 1.3;
        c.beginPath();
        c.moveTo(0, -sz); c.lineTo(sz * 0.65, -sz * 0.1); c.lineTo(sz * 0.25, sz * 0.85); c.lineTo(-sz * 0.55, sz * 0.2); c.closePath();
        c.fill(); c.stroke();
        c.restore();
      }
    } else if (fx.kind === 'rim_glow') {
      // М'яке спрямоване контрове / локальне світіння з боку джерела світла
      const r = fx.r || 96;
      const g = c.createRadialGradient(wx, wy, 4, wx, wy, r);
      g.addColorStop(0, fx.col || 'rgba(255, 206, 128, 0.20)');
      g.addColorStop(1, 'rgba(255, 206, 128, 0)');
      c.fillStyle = g;
      c.beginPath(); c.arc(wx, wy, r, 0, Math.PI * 2); c.fill();
    } else if (fx.kind === 'aura') {
      // М'яке світіння без жорсткого овалу: дихаюча радіальна аура + висхідні іскри енергії
      const ry = fx.ry || 136;
      const pulse = 1 + Math.sin(this.time * 0.35) * 0.08;
      const g = c.createRadialGradient(wx, wy, 10, wx, wy, ry * pulse);
      g.addColorStop(0, fx.inner || 'rgba(255, 228, 118, 0.56)');
      g.addColorStop(0.45, fx.mid || 'rgba(255, 198, 66, 0.24)');
      g.addColorStop(1, 'rgba(255, 190, 60, 0)');
      c.fillStyle = g;
      c.beginPath(); c.arc(wx, wy, ry * pulse, 0, Math.PI * 2); c.fill();
      c.fillStyle = fx.ring || 'rgba(255, 240, 150, 0.78)';
      for (let i = 0; i < 6; i++) {
        const k = ((this.time * 0.045 + i / 6) % 1);
        const sx = wx + Math.sin(i * 2.1 + this.time * 0.14) * 58;
        const sy = wy + 90 - k * 210;
        const sz = (1 - k) * 4.5 + 1.5;
        c.beginPath(); c.arc(sx, sy, sz, 0, Math.PI * 2); c.fill();
      }
    } else if (fx.kind === 'zenith_column') {
      // Закріплені на бетоні кільця підйому + нерівномірні висхідні потоки повітря (без «скляної колби»)
      const baseWy = gy * S4;
      for (let r = 0; r < 3; r++) {
        const k = ((this.time * 0.06 + r * 0.33) % 1);
        const rad = 28 + k * 96;
        c.globalAlpha = (1 - k) * 0.45;
        c.strokeStyle = '#e8f4ff';
        c.lineWidth = Math.max(1.2, 4 * (1 - k));
        c.beginPath(); c.ellipse(wx, baseWy - k * 90, rad, rad * 0.22, 0, 0, Math.PI * 2); c.stroke();
      }
      c.globalAlpha = 0.55;
      for (let i = -2; i <= 2; i++) {
        const sx = wx + i * 24;
        const h = 110 + ((this.time * 13 + Math.abs(i) * 29) % 70);
        const sg = c.createLinearGradient(sx, baseWy, sx, baseWy - h);
        sg.addColorStop(0, 'rgba(226, 246, 255, 0.52)');
        sg.addColorStop(1, 'rgba(226, 246, 255, 0)');
        c.strokeStyle = sg;
        c.lineWidth = 3.0;
        c.lineCap = 'round';
        c.beginPath(); c.moveTo(sx, baseWy); c.lineTo(sx * 0.999 + i * 6, baseWy - h); c.stroke();
      }
    } else if (fx.kind === 'sun_strike_beam') {
      // Гладкий сонячний промінь для «Сонячний удар» із золотою ударною хвилею на бетоні (без піксельного plasma_blast/crit_hit)
      const reach = fx.reach ?? 1;
      const fade = fx.fade ?? 1;
      const endY = gy * S4 * reach;
      c.save();
      c.globalAlpha = Math.max(0, fade);
      const grad = c.createLinearGradient(wx - 44, 0, wx + 44, 0);
      grad.addColorStop(0, 'rgba(255, 200, 60, 0)');
      grad.addColorStop(0.28, 'rgba(255, 210, 75, 0.58)');
      grad.addColorStop(0.5, 'rgba(255, 252, 232, 0.96)');
      grad.addColorStop(0.72, 'rgba(255, 210, 75, 0.58)');
      grad.addColorStop(1, 'rgba(255, 200, 60, 0)');
      c.fillStyle = grad;
      c.fillRect(wx - 44, 0, 88, endY);
      if (reach > 0.92) {
        const g2 = c.createRadialGradient(wx, gy * S4, 8, wx, gy * S4, 150);
        g2.addColorStop(0, 'rgba(255, 250, 210, 0.72)');
        g2.addColorStop(0.45, 'rgba(255, 198, 72, 0.30)');
        g2.addColorStop(1, 'rgba(255, 170, 40, 0)');
        c.fillStyle = g2;
        c.beginPath(); c.ellipse(wx, gy * S4, 150, 38, 0, 0, Math.PI * 2); c.fill();
      }
      c.restore();
    } else if (fx.kind === 'hd_ram_cone') {
      // Гладкий HD конус тиску повітря й шлейф швидкості (заміна 3 піксельних силуетів haste_trail!)
      const dir = fx.dir || 1;
      const col = fx.col || 'rgba(145, 224, 255, 0.55)';
      c.save();
      c.translate(wx, wy);
      c.scale(dir, 1);
      if (fx.ang) c.rotate(fx.ang * dir);
      const cg = c.createLinearGradient(-150, 0, 36, 0);
      cg.addColorStop(0, 'rgba(120, 215, 255, 0)');
      cg.addColorStop(0.55, col);
      cg.addColorStop(1, 'rgba(240, 252, 255, 0.85)');
      c.strokeStyle = cg;
      c.lineCap = 'round';
      for (const [yy, w0, lw, len] of [[-58, 12, 3.2, 132], [-28, 22, 4.4, 156], [4, 26, 4.8, 168], [32, 18, 3.6, 140], [56, 8, 2.6, 118]]) {
        c.lineWidth = lw;
        c.beginPath();
        c.moveTo(w0 - len, yy);
        c.quadraticCurveTo(w0 - len * 0.4, yy * 0.88, w0, yy * 0.62);
        c.stroke();
      }
      const arc = c.createRadialGradient(28, 0, 6, 10, 0, 96);
      arc.addColorStop(0, 'rgba(235, 250, 255, 0.42)');
      arc.addColorStop(0.5, 'rgba(110, 212, 255, 0.16)');
      arc.addColorStop(1, 'rgba(110, 212, 255, 0)');
      c.fillStyle = arc;
      c.beginPath(); c.ellipse(8, 0, 88, 62, 0, -Math.PI * 0.55, Math.PI * 0.55); c.fill();
      c.restore();
    } else if (fx.kind === 'hd_bolt_arc') {
      // Гладка гілляста HD-блискавка з м'яким bloom-світінням (від (x0,y0) точно до (x1,y1)!)
      const p0x = (fx.x0 - cam) * S4, p0y = (gy - fx.y0) * S4;
      const p1x = (fx.x1 - cam) * S4, p1y = (gy - fx.y1) * S4;
      const fade = fx.dur > 1 ? 1 - p : 1;
      const seed = (fx.seed || 1) * 1.37;
      const pts = [];
      const segs = 9;
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const jx = (i === 0 || i === segs) ? 0 : Math.sin(seed * 7.1 + i * 2.9) * 24 + Math.cos(seed * 3.3 + i * 5.1) * 12;
        const jy = (i === 0 || i === segs) ? 0 : Math.cos(seed * 4.7 + i * 3.7) * 16;
        pts.push([p0x + (p1x - p0x) * u + jx, p0y + (p1y - p0y) * u + jy]);
      }
      const strokePath = (lw, col) => {
        c.lineWidth = lw; c.strokeStyle = col; c.lineCap = 'round'; c.lineJoin = 'round';
        c.beginPath(); pts.forEach(([x, y], idx) => (idx ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke();
      };
      c.save();
      c.globalAlpha = Math.max(0, fade);
      strokePath(16, 'rgba(92, 198, 255, 0.28)');
      strokePath(7, fx.col || '#8ce6ff');
      strokePath(2.8, '#ffffff');
      if (pts.length > 5) {
        const m = pts[4];
        c.lineWidth = 2.2; c.strokeStyle = 'rgba(180, 238, 255, 0.78)';
        c.beginPath(); c.moveTo(m[0], m[1]);
        c.lineTo(m[0] + Math.sin(seed + 1) * 34, m[1] + 24);
        c.lineTo(m[0] + Math.sin(seed + 2) * 48, m[1] + 48);
        c.stroke();
      }
      const endG = c.createRadialGradient(p1x, p1y, 2, p1x, p1y, 38);
      endG.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
      endG.addColorStop(0.45, 'rgba(116, 224, 255, 0.45)');
      endG.addColorStop(1, 'rgba(80, 180, 255, 0)');
      c.fillStyle = endG;
      c.beginPath(); c.arc(p1x, p1y, 38, 0, Math.PI * 2); c.fill();
      c.restore();
    } else if (fx.kind === 'hd_drop_telegraph') {
      // Пульсуюче кільце-приціл на бетоні під місцем падіння (для h_drop та 2-секундного захвату Хенкока!)
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 0.42);
      const r = (fx.r || 42) * S4 * (0.72 + (fx.shrink ?? 1) * 0.35);
      c.save();
      c.fillStyle = `rgba(18, 12, 22, ${(0.22 + (1 - (fx.shrink ?? 1)) * 0.38).toFixed(2)})`;
      c.beginPath(); c.ellipse(wx, gy * S4 + 6, r * 0.78, r * 0.2, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = fx.col || `rgba(255, 192, 92, ${(0.35 + pulse * 0.45).toFixed(2)})`;
      c.lineWidth = 2.8;
      c.beginPath(); c.ellipse(wx, gy * S4 + 6, r, r * 0.25, 0, 0, Math.PI * 2); c.stroke();
      c.restore();
    } else if (fx.kind === 'hd_meteor_blast') {
      // Гладкий HD півсферичний вибух удару метеора (без піксельного купола big_explosion з обрізом знизу!)
      const env = Math.max(0, 1 - p);
      const rad = 52 + p * 210;
      const by = gy * S4 + 6;
      c.save();
      const gd = c.createRadialGradient(wx, by - rad * 0.22, 8, wx, by - rad * 0.12, rad);
      gd.addColorStop(0, `rgba(255, 250, 220, ${(0.95 * env).toFixed(2)})`);
      gd.addColorStop(0.32, `rgba(255, 152, 48, ${(0.78 * env).toFixed(2)})`);
      gd.addColorStop(0.68, `rgba(218, 56, 26, ${(0.38 * env).toFixed(2)})`);
      gd.addColorStop(1, 'rgba(120, 24, 16, 0)');
      c.fillStyle = gd;
      c.beginPath(); c.ellipse(wx, by - 4, rad * 1.12, rad * 0.72, 0, Math.PI, 0, false); c.closePath(); c.fill();
      c.strokeStyle = `rgba(255, 232, 168, ${(0.72 * env).toFixed(2)})`;
      c.lineWidth = Math.max(1.5, 6.5 * env);
      c.beginPath(); c.ellipse(wx, by, rad * 1.24, rad * 0.26, 0, 0, Math.PI * 2); c.stroke();
      for (let i = 0; i < 10; i++) {
        const ang = (i / 10) * Math.PI * 0.85 + 0.24;
        const spd = 85 + (i % 3) * 48;
        const dx = Math.cos(ang - Math.PI * 0.5) * spd * p * 1.9 * (i % 2 ? 1 : -1);
        const dy = -Math.sin(ang) * spd * p * 1.8 + p * p * 130;
        const sz = (7 + (i % 3) * 4) * (1 - p * 0.45);
        c.fillStyle = i % 2 ? `rgba(255, 192, 96, ${env.toFixed(2)})` : `rgba(82, 58, 48, ${env.toFixed(2)})`;
        c.save(); c.translate(wx + dx, by + dy - 16); c.rotate(p * 6 + i);
        c.fillRect(-sz * 0.6, -sz * 0.45, sz * 1.2, sz * 0.9);
        c.restore();
      }
      c.restore();
    } else if (fx.kind === 'hd_quake_burst') {
      // Гладка HD тріщина/хвиля бетону для h_bolt (quake) та h_burst
      const env = Math.max(0, 1 - p);
      const r = (fx.r || 42) * S4 * (0.4 + p * 0.9);
      const by = gy * S4 + 4;
      c.save();
      c.strokeStyle = fx.col || `rgba(255, 224, 152, ${(0.78 * env).toFixed(2)})`;
      c.lineWidth = Math.max(1.5, 5.5 * env);
      c.beginPath(); c.ellipse(wx, by, r, r * 0.2, 0, 0, Math.PI * 2); c.stroke();
      c.strokeStyle = `rgba(145, 224, 255, ${(0.52 * env).toFixed(2)})`;
      c.lineWidth = Math.max(1, 3 * env);
      c.beginPath(); c.ellipse(wx, by, r * 0.72, r * 0.14, 0, 0, Math.PI * 2); c.stroke();
      c.restore();
    } else if (fx.kind === 'hd_wind_funnel') {
      // Гладкий HD-вихор / воронка «Ураганного подиху» та фаталіті «Ураган і зріз» (без піксельного storm_vortex!)
      const dir = fx.dir || 1;
      const sc = fx.scale || 1;
      const age = fx.age ?? fx.t ?? 0;
      const env = fx.dur > 1 ? Math.max(0, 1 - p * 0.85) : 1;
      c.save();
      c.translate(wx, wy);
      c.scale(dir, 1);
      c.globalAlpha = env;
      const h = (fx.h || 110) * sc;
      const wTop = (fx.wTop || 46) * sc;
      const wBot = (fx.wBot || 14) * sc;
      const grad = c.createLinearGradient(0, -h, 0, 6);
      grad.addColorStop(0, 'rgba(182, 238, 255, 0)');
      grad.addColorStop(0.22, 'rgba(182, 238, 255, 0.28)');
      grad.addColorStop(0.65, 'rgba(120, 208, 250, 0.22)');
      grad.addColorStop(1, 'rgba(225, 248, 255, 0.08)');
      c.fillStyle = grad;
      c.beginPath();
      c.moveTo(-wBot, 4);
      c.quadraticCurveTo(-wTop * 0.65, -h * 0.5, -wTop, -h);
      c.lineTo(wTop, -h);
      c.quadraticCurveTo(wTop * 0.65, -h * 0.5, wBot, 4);
      c.closePath();
      c.fill();
      c.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        const u = (i / 6 + age * 0.045) % 1;
        const ry = 2 - u * h;
        const rx = wBot + Math.pow(u, 1.15) * (wTop - wBot) * 1.1;
        const sway = Math.sin(age * 0.28 + i * 1.4) * (5 + u * 10) * sc;
        c.strokeStyle = i % 2 ? 'rgba(235, 250, 255, 0.78)' : 'rgba(128, 218, 255, 0.58)';
        c.lineWidth = (2.2 + u * 1.8) * Math.min(1.4, sc);
        c.beginPath();
        c.ellipse(sway, ry, rx, Math.max(4, rx * 0.26), -0.06, Math.PI * 0.06, Math.PI * 0.94);
        c.stroke();
        c.strokeStyle = 'rgba(220, 246, 255, 0.26)';
        c.beginPath();
        c.ellipse(sway, ry, rx, Math.max(4, rx * 0.26), -0.06, Math.PI * 1.12, Math.PI * 1.88);
        c.stroke();
      }
      if (fx.baseGlow !== false) {
        c.strokeStyle = 'rgba(220, 246, 255, 0.52)';
        c.lineWidth = 2.4 * Math.min(1.4, sc);
        c.beginPath();
        c.ellipse(0, 4, wBot * 1.9, Math.max(5, wBot * 0.45), 0, 0, Math.PI * 2);
        c.stroke();
      }
      c.restore();
    } else if (fx.kind === 'hd_plasma_burst') {
      // Гладкий криптоніанський плазмовий вибух (заміна піксельного plasma_blast у fin0!)
      const env = Math.max(0, 1 - p);
      const rad = 44 + p * 185;
      c.save();
      const gd = c.createRadialGradient(wx, wy, 4, wx, wy, rad);
      gd.addColorStop(0, `rgba(255, 255, 242, ${(0.95 * env).toFixed(2)})`);
      gd.addColorStop(0.28, `rgba(255, 212, 92, ${(0.82 * env).toFixed(2)})`);
      gd.addColorStop(0.58, `rgba(116, 224, 255, ${(0.52 * env).toFixed(2)})`);
      gd.addColorStop(1, 'rgba(64, 150, 255, 0)');
      c.fillStyle = gd;
      c.beginPath(); c.arc(wx, wy, rad, 0, Math.PI * 2); c.fill();
      c.strokeStyle = `rgba(255, 242, 178, ${(0.76 * env).toFixed(2)})`;
      c.lineWidth = Math.max(1.5, 5.5 * env);
      c.beginPath(); c.ellipse(wx, wy, rad * 1.18, rad * 0.28, 0.14, 0, Math.PI * 2); c.stroke();
      c.strokeStyle = `rgba(148, 234, 255, ${(0.68 * env).toFixed(2)})`;
      c.lineWidth = Math.max(1.2, 4.0 * env);
      c.beginPath(); c.arc(wx, wy, rad * 0.88, 0, Math.PI * 2); c.stroke();
      c.restore();
    } else if (fx.kind === 'hd_supernova_blast') {
      // Гладкий вибух «Наднової спалаху» (заміна піксельного big_explosion у fin1 Супергьорл!)
      const env = Math.max(0, 1 - p);
      const rad = 60 + p * 235;
      const by = gy * S4 + 6;
      c.save();
      const gd = c.createRadialGradient(wx, by - rad * 0.28, 10, wx, by - rad * 0.18, rad);
      gd.addColorStop(0, `rgba(255, 255, 244, ${(0.98 * env).toFixed(2)})`);
      gd.addColorStop(0.28, `rgba(255, 224, 88, ${(0.88 * env).toFixed(2)})`);
      gd.addColorStop(0.62, `rgba(255, 118, 34, ${(0.48 * env).toFixed(2)})`);
      gd.addColorStop(1, 'rgba(200, 48, 18, 0)');
      c.fillStyle = gd;
      c.beginPath(); c.ellipse(wx, by - 4, rad * 1.16, rad * 0.82, 0, Math.PI, 0, false); c.closePath(); c.fill();
      c.strokeStyle = `rgba(255, 244, 178, ${(0.82 * env).toFixed(2)})`;
      c.lineWidth = Math.max(2, 7.5 * env);
      c.beginPath(); c.ellipse(wx, by, rad * 1.32, rad * 0.26, 0, 0, Math.PI * 2); c.stroke();
      for (let i = 0; i < 12; i++) {
        const ang = -Math.PI + (i / 11) * Math.PI;
        const len = rad * (0.68 + (i % 3) * 0.24);
        c.strokeStyle = `rgba(255, 240, 165, ${(0.62 * env).toFixed(2)})`;
        c.lineWidth = (3.4 - (i % 2) * 1.2) * env;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(wx + Math.cos(ang) * rad * 0.16, by - 22 + Math.sin(ang) * rad * 0.16);
        c.lineTo(wx + Math.cos(ang) * len, by - 22 + Math.sin(ang) * len * 0.72);
        c.stroke();
      }
      c.restore();
    } else if (fx.kind === 'hd_solar_flare') {
      // Радіальний «Сонячний спалах» від грудей і піднятих рук (#48) для sg_flare та Ультра «Сонячна буря»!
      const env = Math.max(0, 1 - p);
      const rad = (fx.r || 135) * (0.45 + p * 0.88);
      c.save();
      const gd = c.createRadialGradient(wx, wy, 4, wx, wy, rad);
      gd.addColorStop(0, `rgba(255, 255, 240, ${(0.92 * env).toFixed(2)})`);
      gd.addColorStop(0.32, `rgba(255, 218, 86, ${(0.68 * env).toFixed(2)})`);
      gd.addColorStop(0.68, `rgba(255, 138, 42, ${(0.28 * env).toFixed(2)})`);
      gd.addColorStop(1, 'rgba(255, 108, 28, 0)');
      c.fillStyle = gd;
      c.beginPath(); c.arc(wx, wy, rad, 0, Math.PI * 2); c.fill();
      c.lineCap = 'round';
      const rays = fx.rays || 10;
      for (let i = 0; i < rays; i++) {
        const ang = (i / rays) * Math.PI * 2 + (fx.seed || 0) * 0.3 + p * 0.4;
        const r0 = rad * 0.18, r1 = rad * (i % 2 ? 0.92 : 1.18);
        c.strokeStyle = i % 2 ? `rgba(255, 246, 198, ${(0.72 * env).toFixed(2)})` : `rgba(255, 206, 78, ${(0.58 * env).toFixed(2)})`;
        c.lineWidth = Math.max(1.5, (i % 2 ? 4.2 : 6.0) * env);
        c.beginPath();
        c.moveTo(wx + Math.cos(ang) * r0, wy + Math.sin(ang) * r0);
        c.lineTo(wx + Math.cos(ang) * r1, wy + Math.sin(ang) * r1);
        c.stroke();
      }
      c.strokeStyle = `rgba(255, 238, 152, ${(0.74 * env).toFixed(2)})`;
      c.lineWidth = Math.max(1.5, 4.5 * env);
      c.beginPath(); c.arc(wx, wy, rad * 0.72, 0, Math.PI * 2); c.stroke();
      c.restore();
    } else if (fx.kind === 'hd_warp_streak') {
      // Гладкий криптоніанський дуговий шлейф швидкості (заміна блискавки з неба у sg_cross!)
      const env = Math.max(0, 1 - p);
      const dir = fx.dir || 1;
      c.save();
      c.translate(wx, wy);
      c.scale(dir, 1);
      c.lineCap = 'round';
      const wg = c.createLinearGradient(-150, 0, 28, 0);
      wg.addColorStop(0, 'rgba(255, 212, 92, 0)');
      wg.addColorStop(0.55, `rgba(118, 224, 255, ${(0.62 * env).toFixed(2)})`);
      wg.addColorStop(1, `rgba(255, 246, 206, ${(0.90 * env).toFixed(2)})`);
      c.strokeStyle = wg;
      for (const [oy, lw] of [[-46, 4.8], [-12, 6.2], [22, 4.4]]) {
        c.lineWidth = Math.max(1, lw * env);
        c.beginPath();
        c.moveTo(-150 + p * 30, oy * 1.15);
        c.quadraticCurveTo(-55, oy * 0.45, 24, oy * 0.15);
        c.stroke();
      }
      const cg = c.createRadialGradient(0, 0, 2, 0, 0, 58);
      cg.addColorStop(0, `rgba(255, 252, 224, ${(0.72 * env).toFixed(2)})`);
      cg.addColorStop(1, 'rgba(110, 220, 255, 0)');
      c.fillStyle = cg;
      c.beginPath(); c.arc(0, 0, 58, 0, Math.PI * 2); c.fill();
      c.restore();
    } else if (fx.kind === 'hd_storm_cloud') {
      // Гладкі об'ємні грозові хмари з внутрішнім електричним спалахом (заміна піксельного storm_cloud!)
      const env = fx.dur > 1 ? Math.max(0, Math.min(1, p < 0.14 ? p / 0.14 : (1 - p) / 0.25)) : 1;
      const sc = fx.scale || 1;
      const pulse = 0.55 + 0.45 * Math.sin((fx.seed || this.time) * 0.65);
      c.save();
      c.translate(wx, wy);
      c.globalAlpha = env;
      // Внутрішній блакитний спалах грози
      const glow = c.createRadialGradient(0, 10 * sc, 10, 0, 10 * sc, 170 * sc);
      glow.addColorStop(0, `rgba(148, 222, 255, ${(0.34 * pulse).toFixed(2)})`);
      glow.addColorStop(1, 'rgba(80, 140, 220, 0)');
      c.fillStyle = glow;
      c.beginPath(); c.ellipse(0, 10 * sc, 170 * sc, 56 * sc, 0, 0, Math.PI * 2); c.fill();
      // Шари м'яких безшовних хмарних клубів (без видимих овальних країв!)
      const puffs = [
        [-112, 8, 92, 48, 0.56], [114, 12, 88, 46, 0.54],
        [-58, -14, 108, 56, 0.68], [58, -10, 104, 54, 0.66],
        [0, -20, 128, 62, 0.76],
      ];
      for (const [ox, oy, rx, ry, a] of puffs) {
        c.save();
        c.translate(ox * sc, oy * sc);
        c.scale(1, ry / rx);
        const pg = c.createRadialGradient(0, -rx * sc * 0.12, rx * sc * 0.08, 0, 0, rx * sc);
        pg.addColorStop(0, `rgba(48, 58, 84, ${a})`);
        pg.addColorStop(0.45, `rgba(26, 30, 48, ${(a * 0.65).toFixed(2)})`);
        pg.addColorStop(1, 'rgba(18, 20, 32, 0)');
        c.fillStyle = pg;
        c.beginPath(); c.arc(0, 0, rx * sc, 0, Math.PI * 2); c.fill();
        c.restore();
      }
      // Тонкий світловий підсвіт нижньої кромки хмари
      const rim = c.createLinearGradient(0, -10 * sc, 0, 38 * sc);
      rim.addColorStop(0, 'rgba(130, 210, 255, 0)');
      rim.addColorStop(1, `rgba(170, 232, 255, ${(0.28 * pulse).toFixed(2)})`);
      c.fillStyle = rim;
      c.beginPath(); c.ellipse(0, 18 * sc, 128 * sc, 20 * sc, 0, 0, Math.PI * 2); c.fill();
      c.restore();
    } else if (fx.kind === 'hd_lightning_bolt') {
      // Гладкий розгалужений удар блискавки з неба у ціль (заміна піксельного lightning_strike + thunderclap!)
      const env = Math.max(0, 1 - p * 0.92);
      const sc = fx.scale || 1;
      const h = (fx.h || 150) * S4;
      const seed = (fx.seed || 1) * 1.73;
      const pts = [];
      const segs = 11;
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const jitter = i === 0 || i === segs ? 0 : Math.sin(seed * 3.1 + i * 2.47) * 34 * sc + Math.cos(seed * 1.9 + i * 4.1) * 14 * sc;
        pts.push([wx + jitter, wy - h * (1 - u)]);
      }
      const trace = () => {
        c.beginPath();
        c.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
      };
      c.save();
      c.lineCap = 'round';
      c.lineJoin = 'round';
      // 3 проходи світіння: широка синя аура -> яскравий електричний -> біле ядро
      for (const [lw, col] of [
        [24 * sc * env, `rgba(74, 182, 255, ${(0.34 * env).toFixed(2)})`],
        [9.5 * sc * env, `rgba(148, 228, 255, ${(0.82 * env).toFixed(2)})`],
        [3.8 * sc * env, `rgba(255, 255, 255, ${(0.96 * env).toFixed(2)})`],
      ]) {
        c.strokeStyle = col;
        c.lineWidth = Math.max(1, lw);
        trace();
        c.stroke();
      }
      // Бічні відгалуження
      for (const bi of [2, 4, 7]) {
        const [bx, by] = pts[bi];
        const bdir = bi % 2 ? -1 : 1;
        c.strokeStyle = `rgba(164, 232, 255, ${(0.72 * env).toFixed(2)})`;
        c.lineWidth = Math.max(1, 3.2 * sc * env);
        c.beginPath();
        c.moveTo(bx, by);
        c.lineTo(bx + bdir * (26 + bi * 4) * sc, by + 34 * sc);
        c.lineTo(bx + bdir * (52 + bi * 5) * sc, by + 76 * sc);
        c.stroke();
      }
      // Спалах контакту на землі + плавні дуги
      const gg = c.createRadialGradient(wx, wy, 4, wx, wy, 86 * sc);
      gg.addColorStop(0, `rgba(255, 255, 255, ${(0.92 * env).toFixed(2)})`);
      gg.addColorStop(0.35, `rgba(130, 222, 255, ${(0.68 * env).toFixed(2)})`);
      gg.addColorStop(1, 'rgba(60, 140, 255, 0)');
      c.fillStyle = gg;
      c.beginPath(); c.ellipse(wx, wy, 86 * sc, 28 * sc, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = `rgba(218, 246, 255, ${(0.82 * env).toFixed(2)})`;
      c.lineWidth = Math.max(1, 4.0 * env);
      c.beginPath(); c.ellipse(wx, wy, (28 + p * 82) * sc, (8 + p * 18) * sc, 0, 0, Math.PI * 2); c.stroke();
      c.restore();
    } else if (fx.kind === 'hd_pull_vortex') {
      // Гладкий втягуючий вихор «Вихор тиску» (заміна піксельного thunderclap + fillRect!)
      const dir = fx.dir || 1;
      const age = fx.age ?? fx.t ?? 0;
      c.save();
      c.translate(wx, wy);
      c.scale(dir, 1);
      const vg = c.createRadialGradient(0, 0, 6, 0, 0, 74);
      vg.addColorStop(0, 'rgba(255, 246, 184, 0.85)');
      vg.addColorStop(0.38, 'rgba(128, 212, 255, 0.42)');
      vg.addColorStop(1, 'rgba(92, 162, 255, 0)');
      c.fillStyle = vg;
      c.beginPath(); c.ellipse(0, 0, 74, 52, 0, 0, Math.PI * 2); c.fill();
      c.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        const u = 1 - ((age * 0.075 + i * 0.25) % 1);
        const rx = 14 + u * 54;
        const ry = 26 + u * 58;
        c.strokeStyle = i % 2 ? `rgba(255, 232, 130, ${(0.82 * (1 - u * 0.6)).toFixed(2)})` : `rgba(148, 224, 255, ${(0.78 * (1 - u * 0.6)).toFixed(2)})`;
        c.lineWidth = 2.6 + (1 - u) * 2.0;
        c.beginPath();
        c.ellipse(0, 0, rx, ry, age * 0.08 + i * 0.7, 0.2, Math.PI * 1.35);
        c.stroke();
      }
      c.fillStyle = 'rgba(255, 254, 235, 0.96)';
      c.beginPath(); c.arc(0, 0, 12 + Math.sin(age * 0.5) * 2.5, 0, Math.PI * 2); c.fill();
      c.restore();
    } else if (fx.kind === 'hd_wall_shatter') {
      // Гладкий вибух ударної хвилі й бетонні плити для «Пролом крізь стіну» (заміна піксельного big_explosion + ground_slam!)
      const env = Math.max(0, 1 - p);
      const rad = 52 + p * 195;
      const dir = fx.dir || 1;
      c.save();
      const fg = c.createRadialGradient(wx, wy, 8, wx, wy, rad);
      fg.addColorStop(0, `rgba(255, 252, 232, ${(0.94 * env).toFixed(2)})`);
      fg.addColorStop(0.32, `rgba(255, 198, 92, ${(0.82 * env).toFixed(2)})`);
      fg.addColorStop(0.68, `rgba(210, 96, 38, ${(0.45 * env).toFixed(2)})`);
      fg.addColorStop(1, 'rgba(120, 42, 18, 0)');
      c.fillStyle = fg;
      c.beginPath(); c.arc(wx, wy, rad, 0, Math.PI * 2); c.fill();
      // Ударне кільце
      c.strokeStyle = `rgba(255, 232, 168, ${(0.86 * env).toFixed(2)})`;
      c.lineWidth = Math.max(2, 8.5 * env);
      c.beginPath(); c.ellipse(wx, wy, rad * 0.85, rad * 1.18, 0, 0, Math.PI * 2); c.stroke();
      // Рвані багатогранні бетонні уламки з теплою фаскою, що відлітають назад
      const shards = [
        [[-1.0, -0.45], [-0.2, -0.95], [0.85, -0.55], [1.0, 0.25], [0.35, 0.85], [-0.75, 0.60]],
        [[-0.95, -0.60], [0.15, -0.85], [1.0, -0.15], [0.55, 0.90], [-0.45, 0.70]],
        [[-0.85, -0.75], [0.65, -0.60], [0.95, 0.35], [-0.15, 0.92], [-1.0, 0.15]],
      ];
      for (let i = 0; i < 9; i++) {
        const ang = (i / 9) * Math.PI * 1.4 - Math.PI * 0.7;
        const dist = 34 + p * (155 + (i % 3) * 58);
        const rx = wx - dir * Math.cos(ang) * dist * 0.82;
        const ry = wy + Math.sin(ang) * dist + p * p * 124;
        const sz = 16 + (i % 3) * 9;
        const poly = shards[i % shards.length];
        c.save();
        c.globalAlpha = Math.min(1, env * 1.15);
        c.translate(rx, ry);
        c.rotate(p * (i % 2 ? 3.4 : -3.0) + i * 0.9);
        c.fillStyle = i % 3 === 0 ? '#504b58' : i % 3 === 1 ? '#6e6570' : '#403b46';
        c.strokeStyle = '#141018';
        c.lineWidth = 2.4;
        c.lineJoin = 'round';
        c.beginPath();
        c.moveTo(poly[0][0] * sz, poly[0][1] * sz);
        for (let k = 1; k < poly.length; k++) c.lineTo(poly[k][0] * sz, poly[k][1] * sz);
        c.closePath();
        c.fill();
        c.stroke();
        // Тепла західна фаска зверху уламка
        c.strokeStyle = 'rgba(255, 206, 148, 0.58)';
        c.lineWidth = 1.6;
        c.beginPath();
        c.moveTo(poly[0][0] * sz * 0.82, poly[0][1] * sz * 0.82);
        c.lineTo(poly[1][0] * sz * 0.82, poly[1][1] * sz * 0.82);
        c.lineTo(poly[2][0] * sz * 0.82, poly[2][1] * sz * 0.82);
        c.stroke();
        c.restore();
      }
      c.restore();
    } else if (fx.kind === 'hd_quake_spike') {
      // HD сейсмічна хвиля: рвані багатогранні бетонні плити й клуби пилу для «Розлому» (h_bolt)
      const dir = fx.dir || 1;
      const age = fx.age || 0;
      const by = gy * S4 + 5;
      const ramp = Math.min(1, 0.72 + age * 0.08);
      const pulse = (0.9 + 0.1 * Math.sin(age * 0.65)) * ramp;
      const park = fx.arena === 1;
      c.save();
      c.translate(wx, by);
      c.scale(dir, 1);

      // Допоміжна функція малювання багатогранного уламка бетону
      const tracePoly = (pts) => {
        c.beginPath();
        c.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
        c.closePath();
      };

      // 1) Контактна тінь провалу + приглушене розломне тепло (замість рівної горизонтальної лінії)
      const pitG = c.createRadialGradient(-16, 4, 8, -18, 4, 96);
      pitG.addColorStop(0, 'rgba(18, 12, 16, 0.76)');
      pitG.addColorStop(0.55, 'rgba(28, 18, 22, 0.42)');
      pitG.addColorStop(1, 'rgba(28, 18, 22, 0)');
      c.fillStyle = pitG;
      c.beginPath(); c.ellipse(-18, 5, 98, 18, 0, 0, Math.PI * 2); c.fill();

      const emberG = c.createRadialGradient(-4, 2, 2, -12, 2, 68);
      emberG.addColorStop(0, 'rgba(255, 196, 102, 0.52)');
      emberG.addColorStop(0.45, 'rgba(235, 104, 42, 0.24)');
      emberG.addColorStop(1, 'rgba(80, 28, 16, 0)');
      c.fillStyle = emberG;
      c.beginPath(); c.ellipse(-10, 3, 72, 14, 0, 0, Math.PI * 2); c.fill();

      // 2) Гіллясті тріщини розлому на плиті підлоги (без яскравих кінчиків, що стирчать із пилу)
      const fissures = [
        [[-88, 5], [-62, 2], [-40, 7], [-18, 3], [4, 6], [26, 0], [44, 4]],
        [[-46, 7], [-58, 13], [-74, 15]],
        [[-16, 4], [-6, 12], [12, 14]],
        [[12, 2], [26, -6], [40, -4]],
        [[-60, 2], [-48, -5], [-34, -4]],
      ];
      c.lineCap = 'round';
      c.lineJoin = 'round';
      for (let i = 0; i < fissures.length; i++) {
        const path = fissures[i];
        c.beginPath();
        c.moveTo(path[0][0], path[0][1]);
        for (let j = 1; j < path.length; j++) c.lineTo(path[j][0], path[j][1]);
        c.strokeStyle = i === 0 ? 'rgba(20, 14, 18, 0.88)' : 'rgba(24, 16, 22, 0.68)';
        c.lineWidth = i === 0 ? 4.0 : 2.0;
        c.stroke();
      }
      // Внутрішнє тепло — лише в самому центрі під плитами
      c.beginPath();
      c.moveTo(-40, 7); c.lineTo(-18, 3); c.lineTo(4, 6); c.lineTo(20, 2);
      c.strokeStyle = 'rgba(255, 206, 118, 0.58)';
      c.lineWidth = 1.5;
      c.stroke();

      // 3) Задній шлейф клубів пилу (позаду плит, теплий верх / холодний низ)
      const backPuffs = [
        [-92, -10, 22, 0.34],
        [-70, -18, 28, 0.44],
        [-48, -24, 32, 0.50],
        [-22, -20, 28, 0.46],
        [  2, -14, 22, 0.36],
      ];
      for (let i = 0; i < backPuffs.length; i++) {
        const [bx, byOff, br, ba] = backPuffs[i];
        const drift = Math.sin(age * 0.45 + i * 1.7) * 4;
        const lift = ((age * 1.6 + i * 9) % 14) * 0.7;
        const r = br * (0.86 + 0.14 * Math.sin(age * 0.5 + i));
        const px = bx - (i * 2) + drift * 0.5;
        const py = byOff - lift;
        const dg = c.createRadialGradient(px + r * 0.22, py - r * 0.35, r * 0.12, px, py, r);
        if (park) {
          dg.addColorStop(0, `rgba(232, 220, 194, ${(ba * 0.92).toFixed(2)})`);
          dg.addColorStop(0.55, `rgba(164, 152, 132, ${(ba * 0.72).toFixed(2)})`);
          dg.addColorStop(1, 'rgba(92, 84, 72, 0)');
        } else {
          dg.addColorStop(0, `rgba(246, 206, 162, ${(ba * 0.92).toFixed(2)})`);
          dg.addColorStop(0.52, `rgba(154, 126, 118, ${(ba * 0.74).toFixed(2)})`);
          dg.addColorStop(1, 'rgba(72, 58, 68, 0)');
        }
        c.fillStyle = dg;
        c.beginPath(); c.ellipse(px, py, r * 1.24, r * 0.76, -0.1, 0, Math.PI * 2); c.fill();
      }

      // 4) Масивні рвані багатогранні плити бетону (4 перекриті шари, жодних голих трикутників!)
      const darkBase = park ? '#3d3934' : '#3a2f39';
      const midBreak = park ? '#665e54' : '#5e4c56';
      const topLight = park ? '#e6d3ad' : '#f4bd82';
      const topMid = park ? '#b2a38a' : '#b78870';
      const topShade = park ? '#6b6357' : '#5f4d58';

      const slabs = [
        // Задній уламок, що вже осідає
        {
          outer: [[-66, 7], [-62, -16 * pulse], [-49, -28 * pulse], [-41, -24 * pulse], [-36, -34 * pulse], [-26, -12 * pulse], [-24, 6]],
          topFace: [[-49, -28 * pulse], [-41, -24 * pulse], [-36, -34 * pulse], [-26, -12 * pulse], [-32, 4], [-46, -2]],
          sideFace: [[-66, 7], [-62, -16 * pulse], [-49, -28 * pulse], [-46, -2], [-56, 7]],
          cracks: [[[-50, -18 * pulse], [-42, -8 * pulse], [-38, 2]]],
          edgeHi: [[-49, -28 * pulse], [-36, -34 * pulse], [-26, -12 * pulse]],
        },
        // Головна масивна виламана плита (високий рваний гребінь, нахил уперед)
        {
          outer: [[-42, 9], [-36, -22 * pulse], [-24, -44 * pulse], [-16, -64 * pulse], [-5, -69 * pulse], [2, -55 * pulse], [10, -59 * pulse], [18, -32 * pulse], [14, -10 * pulse], [16, 8]],
          topFace: [[-16, -64 * pulse], [-5, -69 * pulse], [2, -55 * pulse], [10, -59 * pulse], [18, -32 * pulse], [14, -10 * pulse], [16, 8], [-6, 6], [-10, -24 * pulse], [-18, -40 * pulse]],
          sideFace: [[-42, 9], [-36, -22 * pulse], [-24, -44 * pulse], [-16, -64 * pulse], [-18, -40 * pulse], [-10, -24 * pulse], [-26, 7]],
          cracks: [
            [[-12, -56 * pulse], [-6, -36 * pulse], [2, -26 * pulse], [-2, -4]],
            [[4, -44 * pulse], [10, -32 * pulse], [6, -18 * pulse]],
            [[-28, -26 * pulse], [-18, -18 * pulse]],
          ],
          edgeHi: [[-16, -64 * pulse], [-5, -69 * pulse], [2, -55 * pulse], [10, -59 * pulse], [18, -32 * pulse]],
          chips: [[-4, -22 * pulse], [4, -46 * pulse], [-22, -14 * pulse]],
        },
        // Передній зубець-клин, що підіймається передньою кромкою вперед
        {
          outer: [[4, 9], [8, -18 * pulse], [18, -34 * pulse], [28, -46 * pulse], [35, -39 * pulse], [41, -18 * pulse], [36, 7]],
          topFace: [[18, -34 * pulse], [28, -46 * pulse], [35, -39 * pulse], [41, -18 * pulse], [36, 7], [18, 7], [21, -14 * pulse]],
          sideFace: [[4, 9], [8, -18 * pulse], [18, -34 * pulse], [21, -14 * pulse], [14, 9]],
          cracks: [[[26, -34 * pulse], [28, -18 * pulse], [24, 1]]],
          edgeHi: [[28, -46 * pulse], [35, -39 * pulse], [41, -18 * pulse]],
          chips: [[28, -28 * pulse], [31, -8 * pulse]],
        },
        // Низький вивержений край біля основи — перекриває лінію злому й дає товщину
        {
          outer: [[-28, 10], [-20, -9 * pulse], [-8, -16 * pulse], [4, -11 * pulse], [16, -15 * pulse], [26, -5 * pulse], [22, 11]],
          topFace: [[-8, -16 * pulse], [4, -11 * pulse], [16, -15 * pulse], [26, -5 * pulse], [22, 11], [-8, 10]],
          sideFace: [[-28, 10], [-20, -9 * pulse], [-8, -16 * pulse], [-8, 10]],
          cracks: [[[-2, -10 * pulse], [2, 2]]],
          edgeHi: [[-8, -16 * pulse], [4, -11 * pulse], [16, -15 * pulse]],
        },
      ];

      for (const s of slabs) {
        // Тілова заливка (темний внутрішній злам)
        c.fillStyle = darkBase;
        tracePoly(s.outer);
        c.fill();

        // Текстурована бічна грань зламу
        c.fillStyle = midBreak;
        tracePoly(s.sideFace);
        c.fill();

        // Освітлена сонцем верхня плита (бетон / асфальт даху)
        const minY = Math.min(...s.topFace.map((pt) => pt[1]));
        const maxX = Math.max(...s.topFace.map((pt) => pt[0]));
        const minX = Math.min(...s.topFace.map((pt) => pt[0]));
        const topG = c.createLinearGradient(minX, minY, maxX, 8);
        topG.addColorStop(0, topLight);
        topG.addColorStop(0.32, topMid);
        topG.addColorStop(1, topShade);
        c.fillStyle = topG;
        tracePoly(s.topFace);
        c.fill();

        // Внутрішні тріщини й сколи бетону
        c.strokeStyle = 'rgba(24, 16, 22, 0.72)';
        c.lineWidth = 1.6;
        c.lineCap = 'round';
        for (const cr of s.cracks) {
          c.beginPath();
          c.moveTo(cr[0][0], cr[0][1]);
          for (let j = 1; j < cr.length; j++) c.lineTo(cr[j][0], cr[j][1]);
          c.stroke();
        }
        if (s.chips) {
          c.fillStyle = 'rgba(28, 20, 26, 0.45)';
          for (const [cx, cy] of s.chips) {
            c.beginPath(); c.arc(cx, cy, 1.8, 0, Math.PI * 2); c.fill();
          }
        }

        // Чіткий коміксний контур плити
        c.strokeStyle = '#19121a';
        c.lineWidth = 2.8;
        c.lineJoin = 'round';
        tracePoly(s.outer);
        c.stroke();

        // Теплий західний блік уздовж верхнього рваного ребра
        c.strokeStyle = 'rgba(255, 240, 202, 0.88)';
        c.lineWidth = 1.7;
        c.beginPath();
        c.moveTo(s.edgeHi[0][0], s.edgeHi[0][1] + 1);
        for (let j = 1; j < s.edgeHi.length; j++) c.lineTo(s.edgeHi[j][0], s.edgeHi[j][1] + 1);
        c.stroke();
      }

      // 5) Передня завіса клубів пилу біля основи — ширші перекриті хмари без «крапкового» ритму
      const frontPuffs = [
        [-58, 6, 26, 0.56],
        [-30, 8, 32, 0.62],
        [  0, 9, 30, 0.58],
        [ 28, 7, 24, 0.50],
      ];
      for (let i = 0; i < frontPuffs.length; i++) {
        const [px0, py0, r0, a0] = frontPuffs[i];
        const wob = Math.sin(age * 0.55 + i * 2.1) * 3;
        const r = r0 * (0.92 + 0.08 * Math.cos(age * 0.6 + i));
        const px = px0 + wob * 0.6;
        const py = py0 - Math.abs(wob) * 0.35;
        const fg = c.createRadialGradient(px + r * 0.14, py - r * 0.28, r * 0.18, px, py, r);
        if (park) {
          fg.addColorStop(0, `rgba(224, 212, 188, ${(a0 * 0.88).toFixed(2)})`);
          fg.addColorStop(0.55, `rgba(164, 152, 132, ${(a0 * 0.64).toFixed(2)})`);
          fg.addColorStop(1, 'rgba(92, 82, 72, 0)');
        } else {
          fg.addColorStop(0, `rgba(232, 198, 166, ${(a0 * 0.86).toFixed(2)})`);
          fg.addColorStop(0.52, `rgba(154, 126, 118, ${(a0 * 0.66).toFixed(2)})`);
          fg.addColorStop(1, 'rgba(72, 56, 66, 0)');
        }
        c.fillStyle = fg;
        c.beginPath(); c.ellipse(px, py, r * 1.48, r * 0.56, -0.05, 0, Math.PI * 2); c.fill();
      }

      // 6) Різні рвані уламки щебеню й бетону (3 окремі силуети замість однакових шестикутників)
      const chunkShapes = [
        // Клин / уламок
        [[-1.1, 0.25], [-0.35, -0.92], [0.95, -0.18], [0.52, 0.72], [-0.55, 0.68]],
        // Плоский скол плити
        [[-1.25, -0.12], [0.15, -0.58], [1.15, -0.25], [0.92, 0.45], [-0.85, 0.52]],
        // Зубчастий камінь
        [[-0.85, 0.55], [-0.95, -0.35], [-0.15, -0.95], [0.65, -0.55], [0.98, 0.12], [0.22, 0.75]],
      ];
      const chunks = [
        [-80, -13, 6.8, 0.4],
        [-58, -33, 7.6, -0.5],
        [-40, -54, 5.2, 0.9],
        [-30, -68, 6.4, -0.8],
        [-4,  -78, 5.0, 0.3],
        [ 24, -56, 5.6, 1.1],
        [-90, -25, 4.4, -0.2],
        [-48, -22, 4.6, 0.6],
      ];
      for (let i = 0; i < chunks.length; i++) {
        const [cx0, cy0, sz, rot0] = chunks[i];
        const phase = (age * 0.45 + i * 0.87) % 1;
        const px = cx0 - phase * 14 + Math.sin(age * 0.4 + i) * 3;
        const py = cy0 - Math.sin(phase * Math.PI) * 10;
        const rot = rot0 + age * 0.18 * (i % 2 ? 1 : -1);
        const shape = chunkShapes[i % chunkShapes.length];
        c.save();
        c.translate(px, py);
        c.rotate(rot);
        const poly = shape.map(([sx, sy]) => [sx * sz, sy * sz]);
        c.fillStyle = i % 3 === 0 ? topLight : (i % 2 ? midBreak : darkBase);
        c.strokeStyle = '#1a131b';
        c.lineWidth = 1.6;
        c.lineJoin = 'round';
        tracePoly(poly);
        c.fill();
        c.stroke();
        c.restore();
      }

      // 7) Тонка розірвана дуга тиску попереду + швидкі штрихи пилу
      c.strokeStyle = 'rgba(255, 232, 178, 0.62)';
      c.lineWidth = 2.6;
      c.beginPath();
      c.ellipse(16, -6, 38, 66 * pulse, 0.22, -Math.PI * 0.44, -Math.PI * 0.04);
      c.stroke();
      c.lineWidth = 1.8;
      c.beginPath();
      c.ellipse(22, -2, 34, 52 * pulse, 0.18, 0.02, Math.PI * 0.22);
      c.stroke();

      c.restore();
    }
    c.restore();
  }

