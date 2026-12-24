// Q-3: постановка інтро та всіх фаталіті (винесено з renderer.js без зміни поведінки).
import { VIEW_W, STAGE_W, FLOOR_Y } from '../sim/core.js';
import { ROSTER } from '../sim/data.js';
import { POSES, lerpPose } from './rig.js';
import { DETAIL } from './pixel.js';
import { SM25_EYES } from './superman-2025-atlas.js';
import { SG26_EYES } from './supergirl-2026-atlas.js';

const ease = (t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);

export function introState(S) {
    const t = S.pt, Z = POSES;
    const pose = [null, null];
    for (const f of S.F) {
      // F-4: проміжні перехідні кадри #17 між приземленням, фірмовою позою та стійкою
      if (f.ch === 0 || f.ch === 2) {
        if (t < 24) pose[f.i] = { pose: Z.jump, oy: Math.round((1 - ease(t / 24)) * 76), atlasFrame: t < 18 ? 22 : 21 };
        else if (t < 34) pose[f.i] = { pose: Z.land, atlasFrame: 23 };
        else if (t < 38) pose[f.i] = { pose: Z.crouch, atlasFrame: 17 };
        else if (t < 62) pose[f.i] = { pose: Z.sun, atlasFrame: 35 };
        else if (t < 66) pose[f.i] = { pose: Z.crouch, atlasFrame: 17 };
        else if (t < 76) pose[f.i] = { pose: Z.stand, atlasFrame: 14 };
      } else {
        if (t < 42) pose[f.i] = { pose: Z.stormWin, atlasFrame: f.ch === 3 ? 35 : 59 };
        else if (t < 46) pose[f.i] = { pose: Z.crouch, atlasFrame: 17 };
        else if (t < 56) pose[f.i] = { pose: Z.crouch, atlasFrame: 17 };
        else if (t < 62) pose[f.i] = { pose: Z.stand, atlasFrame: 14 };
        else if (t < 72) pose[f.i] = { pose: Z.stand, atlasFrame: 14 };
      }
    }
    return { pose, dark: 0 };
  }

  // Постановка змінює тільки координати рендера. Стан бою спільний для обох клієнтів.
export function finisherState(S, gy = FLOOR_Y) {
    const w = S.fin.by, a = S.F[w], d = S.F[1 - w], t = S.fin.t, Z = POSES;
    const st = { pose: [null, null], dark: 0 };
    if (S.fin.done) {
      // Безшовно фіксуємо фінальну позицію та 3 унікальні переможні пози Супермена (#61/#62/#63) після фаталіті!
      const finalOx = a.ch === 1 && S.fin.variant === 0 ? d.x - a.x - 18 * a.face
        : a.ch === 1 && S.fin.variant === 1 ? d.x - a.x - 22 * a.face
        : 0;
      const finalAtlasFrame = a.ch === 0 ? (61 + (S.fin.variant || 0))
        : a.ch === 1 ? ([78, 79, 80][S.fin.variant || 0] ?? 78)
        : a.ch === 2 ? ([62, 63, 64][S.fin.variant || 0] ?? 62)
        : ([62, 63, 64][S.fin.variant || 0] ?? 62);
      st.pose[w] = { pose: (a.ch === 1 || a.ch === 3) ? Z.stormWin : Z.sun, ox: finalOx, atlasFrame: finalAtlasFrame };
      if (a.ch === 0) {
        const v = S.fin.variant || 0;
        st.hd = (c, cam) => {
          const S4 = 4;
          const dx = (d.x - cam) * S4, dy = gy * S4;
          c.save();
          if (v === 0) {
            // «Червоне сонце»: теплий попіл і тліючі вуглинки + ледь помітне згасаюче червоне світіння очей
            const g = c.createRadialGradient(dx, dy, 8, dx, dy, 130);
            g.addColorStop(0, 'rgba(60, 16, 16, 0.55)');
            g.addColorStop(1, 'rgba(60, 16, 16, 0)');
            c.fillStyle = g; c.beginPath(); c.ellipse(dx, dy, 130, 26, 0, 0, Math.PI * 2); c.fill();
            const em = Math.max(0, 1 - S.pt / 120);
            if (em > 0.05) {
              const ex = (a.x - cam) * S4, ey = (gy - 51.5) * S4;
              const eg = c.createRadialGradient(ex, ey, 1, ex, ey, 22);
              eg.addColorStop(0, `rgba(255, 62, 72, ${(0.55 * em).toFixed(2)})`);
              eg.addColorStop(1, 'rgba(255, 32, 42, 0)');
              c.fillStyle = eg; c.beginPath(); c.arc(ex, ey, 22, 0, Math.PI * 2); c.fill();
            }
          } else if (v === 1) {
            // «Крижана могила»: нерегулярні грановані уламки льоду з тінями й холодним туманом
            const iy = dy - 16;
            const mist = c.createRadialGradient(dx, iy - 4, 8, dx, iy - 4, 165);
            mist.addColorStop(0, 'rgba(180, 236, 255, 0.28)');
            mist.addColorStop(1, 'rgba(180, 236, 255, 0)');
            c.fillStyle = mist; c.beginPath(); c.ellipse(dx, iy - 4, 165, 32, 0, 0, Math.PI * 2); c.fill();
            const shards = [[-92, 6, 13, 0.3], [-64, -2, 19, -0.4], [-34, 8, 11, 0.7], [-4, 2, 16, -0.15], [28, 7, 12, 0.5], [58, -1, 18, -0.35], [88, 6, 10, 0.25]];
            for (const [ox, oy, sz, ang] of shards) {
              c.save();
              c.translate(dx + ox, iy + oy);
              c.fillStyle = 'rgba(10, 18, 30, 0.34)';
              c.beginPath(); c.ellipse(0, 2, sz * 0.9, 3.2, 0, 0, Math.PI * 2); c.fill();
              c.rotate(ang);
              c.fillStyle = ox % 2 ? 'rgba(220, 249, 255, 0.80)' : 'rgba(116, 214, 255, 0.66)';
              c.strokeStyle = 'rgba(255, 255, 255, 0.78)';
              c.lineWidth = 1.0;
              c.beginPath();
              c.moveTo(-sz * 0.75, 2); c.lineTo(-sz * 0.3, -sz * 0.72); c.lineTo(sz * 0.45, -sz * 0.45); c.lineTo(sz * 0.78, 2); c.closePath();
              c.fill(); c.stroke();
              c.restore();
            }
          } else {
            // «Сонячний удар»: обвуглений сонячний слід/кратер на бетоні
            const sc = c.createRadialGradient(dx, dy, 6, dx, dy, 128);
            sc.addColorStop(0, 'rgba(28, 18, 12, 0.78)');
            sc.addColorStop(0.55, 'rgba(92, 52, 22, 0.36)');
            sc.addColorStop(1, 'rgba(92, 52, 22, 0)');
            c.fillStyle = sc; c.beginPath(); c.ellipse(dx, dy, 128, 26, 0, 0, Math.PI * 2); c.fill();
          }
          c.restore();
        };
      } else if (a.ch === 1) {
        // Aftermath для ВСІХ 3 фаталіті Хенкока (раніше не було жодного сліду!)
        const v = S.fin.variant || 0;
        st.hd = (c, cam) => {
          const S4 = 4;
          const dx = (d.x - cam) * S4, dy = gy * S4;
          c.save();
          if (v === 0) {
            // «На орбіту»: кратер запуску й легкий пил
            const g = c.createRadialGradient(dx, dy, 6, dx, dy, 120);
            g.addColorStop(0, 'rgba(38, 28, 24, 0.62)');
            g.addColorStop(0.55, 'rgba(130, 108, 92, 0.28)');
            g.addColorStop(1, 'rgba(130, 108, 92, 0)');
            c.fillStyle = g; c.beginPath(); c.ellipse(dx, dy, 120, 24, 0, 0, Math.PI * 2); c.fill();
            const fade = Math.max(0, 1 - S.pt / 130);
            if (fade > 0.05) {
              c.strokeStyle = `rgba(255, 242, 206, ${(0.38 * fade).toFixed(2)})`;
              c.lineWidth = 2.2;
              c.beginPath(); c.ellipse(dx, dy, 92 + S.pt * 0.7, 18 + S.pt * 0.14, 0, 0, Math.PI * 2); c.stroke();
            }
          } else if (v === 1) {
            // «Падіння метеора»: гарячий кратер + тліючі вуглинки
            const sc = c.createRadialGradient(dx, dy, 8, dx, dy, 150);
            sc.addColorStop(0, 'rgba(22, 12, 10, 0.85)');
            sc.addColorStop(0.45, 'rgba(210, 78, 26, 0.42)');
            sc.addColorStop(1, 'rgba(120, 32, 14, 0)');
            c.fillStyle = sc; c.beginPath(); c.ellipse(dx, dy, 150, 30, 0, 0, Math.PI * 2); c.fill();
          } else {
            // «Око бурі»: обпалена волога пляма + рідкі іскри
            const stG = c.createRadialGradient(dx, dy, 8, dx, dy, 138);
            stG.addColorStop(0, 'rgba(18, 26, 44, 0.78)');
            stG.addColorStop(0.55, 'rgba(72, 148, 218, 0.30)');
            stG.addColorStop(1, 'rgba(40, 90, 160, 0)');
            c.fillStyle = stG; c.beginPath(); c.ellipse(dx, dy, 138, 28, 0, 0, Math.PI * 2); c.fill();
          }
          c.restore();
        };
      } else if (a.ch === 2) {
        // Aftermath для ВСІХ 3 фаталіті Супергьорл 2026
        const v = S.fin.variant || 0;
        st.hd = (c, cam) => {
          const S4 = 4;
          const dx = (d.x - cam) * S4, dy = gy * S4;
          c.save();
          if (v === 0) {
            // «Остання дочка Криптону»: пропалений слід променя на бетоні
            const sg = c.createRadialGradient(dx, dy, 6, dx, dy, 136);
            sg.addColorStop(0, 'rgba(42, 16, 22, 0.80)');
            sg.addColorStop(0.5, 'rgba(255, 86, 54, 0.28)');
            sg.addColorStop(1, 'rgba(80, 20, 24, 0)');
            c.fillStyle = sg; c.beginPath(); c.ellipse(dx, dy, 136, 28, 0, 0, Math.PI * 2); c.fill();
          } else if (v === 1) {
            // «Наднова спалаху»: золотисто-темний кратер наднової
            const ng = c.createRadialGradient(dx, dy, 8, dx, dy, 165);
            ng.addColorStop(0, 'rgba(32, 18, 12, 0.84)');
            ng.addColorStop(0.45, 'rgba(255, 164, 52, 0.34)');
            ng.addColorStop(1, 'rgba(120, 48, 16, 0)');
            c.fillStyle = ng; c.beginPath(); c.ellipse(dx, dy, 165, 34, 0, 0, Math.PI * 2); c.fill();
          } else {
            // «Ураган і зріз»: розметений пил і волога смуга урагану
            const wg = c.createRadialGradient(dx, dy, 8, dx, dy, 148);
            wg.addColorStop(0, 'rgba(22, 34, 52, 0.72)');
            wg.addColorStop(0.52, 'rgba(124, 212, 248, 0.28)');
            wg.addColorStop(1, 'rgba(60, 120, 180, 0)');
            c.fillStyle = wg; c.beginPath(); c.ellipse(dx, dy, 148, 30, 0, 0, Math.PI * 2); c.fill();
          }
          c.restore();
        };
      } else if (a.ch === 3) {
        // Aftermath для ВСІХ 3 фаталіті Мері Ембрі
        const v = S.fin.variant || 0;
        st.hd = (c, cam) => {
          const S4 = 4;
          const dx = (d.x - cam) * S4, dy = gy * S4;
          c.save();
          if (v === 0) {
            // «Фура Лос-Анджелеса»: гальмівний слід, тріщини і кіптява під розбитою фурою
            const tg = c.createRadialGradient(dx, dy, 10, dx, dy, 175);
            tg.addColorStop(0, 'rgba(20, 14, 18, 0.84)');
            tg.addColorStop(0.55, 'rgba(64, 42, 32, 0.36)');
            tg.addColorStop(1, 'rgba(24, 16, 18, 0)');
            c.fillStyle = tg; c.beginPath(); c.ellipse(dx, dy, 175, 32, 0, 0, Math.PI * 2); c.fill();
            c.strokeStyle = 'rgba(10, 8, 16, 0.78)'; c.lineWidth = 3;
            for (const seg of [[[-16, -2], [-92, 6], [-156, 14]], [[12, -2], [86, 8], [148, 18]]]) {
              c.beginPath(); c.moveTo(dx + seg[0][0], dy + seg[0][1]);
              for (let s = 1; s < seg.length; s++) c.lineTo(dx + seg[s][0], dy + seg[s][1]);
              c.stroke();
            }
          } else if (v === 1) {
            // «Грозовий фронт»: обвуглений слід удару блискавки з блакитним ореолом
            const sg = c.createRadialGradient(dx, dy, 8, dx, dy, 148);
            sg.addColorStop(0, 'rgba(16, 22, 38, 0.86)');
            sg.addColorStop(0.5, 'rgba(98, 186, 255, 0.32)');
            sg.addColorStop(1, 'rgba(40, 80, 160, 0)');
            c.fillStyle = sg; c.beginPath(); c.ellipse(dx, dy, 148, 30, 0, 0, Math.PI * 2); c.fill();
          } else {
            // «Пролом крізь стіну»: тріснутий пил і бетонна крихта на видимому краю сцени
            const wx = (Math.max(cam + 28, Math.min(cam + VIEW_W - 28, d.x + a.face * 74)) - cam) * S4;
            const wg = c.createRadialGradient(wx, dy, 10, wx, dy, 160);
            wg.addColorStop(0, 'rgba(34, 28, 30, 0.82)');
            wg.addColorStop(0.52, 'rgba(148, 108, 72, 0.30)');
            wg.addColorStop(1, 'rgba(40, 28, 22, 0)');
            c.fillStyle = wg; c.beginPath(); c.ellipse(wx, dy, 160, 32, 0, 0, Math.PI * 2); c.fill();
          }
          c.restore();
        };
      }
      return st;
    }
    if (a.ch >= 2) return this.newFighterFinisher(S, st, a, d, gy);
    if (S.fin.variant) return this.alternateFinisher(S, st, a, d, gy);
    const ramp = (start, len) => ease((t - start) / len);
    // Фон арени лишається чистим без кольорової заливки/затемнення (атмосферу передають локальне світло й VFX).
    st.dark = 0;
    if (a.ch === 0) {
      // «Червоне сонце» (Супермен 2025): зліт, субпіксельна прив'язка зіниць #20/#44 до спрайта, подвійний рубіновий HD-лазер.
      const lift = 19 * ramp(0, 38) * (1 - ramp(133, 44));
      const pose = lerpPose(Z.sun, Z.finBeam, ramp(0, 35) * (1 - ramp(135, 40)));
      st.pose[w] = {
        pose, oy: lift,
        atlasFrame: t < 35 ? 20 : t < 136 ? 44 : 61,
      };
      st.pose[1 - w] = {
        pose: lerpPose(Z.dizzy1, Z.vicLift, ramp(54, 14)),
        oy: 12 * ramp(55, 32),
        atlasFrame: t < 42 ? 58 : t < 58 ? 26 : 56,
        post: t >= 91 ? { sil: [255, 224, 159], dissolve: ramp(98, 44), fromTop: true } : null,
      };
      st.front = (g, cam) => {
        if (t >= 55 && t < 136) {
          const reach = ramp(54, 5);
          const isSm25 = ROSTER[S.sel[w].c].atlas === 'superman-2025';
          const ex = isSm25 ? 2.0 : 5, ey = isSm25 ? 51.4 : 50;
          const x = a.x - cam + ex * a.face, y = gy - ey - lift;
          const ty = gy - 37 - 12 * ramp(55, 32);
          const bx = x + (d.x - cam - x) * reach, by = y + (ty - y) * reach;
          if (reach >= 0.95) {
            for (let i = 0; i < 3; i++) this.dirSpark(d.x, gy - ty, a.face, i % 2 ? '#ff3a4a' : '#fff49d', 2.8, 12);
          }
        }
      };
      st.hd = (c, cam) => {
        if (t <= 14 || t >= 136) return;
        const isSm25 = ROSTER[S.sel[w].c].atlas === 'superman-2025';
        const isJumpPose = t < 35;
        const ax = Math.round((a.x - cam) * DETAIL) / DETAIL;
        const ay = Math.round((gy - lift) * DETAIL) / DETAIL;
        const eyes = !isSm25 ? { xL: 4.2, xR: 5.8, y: 50 }
          : isJumpPose ? SM25_EYES[20]
          : SM25_EYES[44];
        const xL = ax + eyes.xL * a.face, xR = ax + eyes.xR * a.face;
        const yL = ay - eyes.y, yR = ay - eyes.y;
        const firing = t >= 55 && t < 136;
        const reach = firing ? ramp(54, 5) : 0;
        const fade = t < 20 ? ramp(14, 6) : 1 - ramp(126, 10);
        const mx = (xL + xR) * 0.5, my = (yL + yR) * 0.5;
        const ty = gy - 37 - 12 * ramp(55, 32);
        const bx = mx + (d.x - cam - mx) * reach, by = my + (ty - my) * reach;
        this.drawDualHeatVision(c, {
          xL, yL, xR, yR,
          tx: firing ? bx : null, ty: firing ? by : null,
          fade: Math.max(0, fade),
          pulse: 0.92 + 0.12 * Math.sin(t * 0.45),
          eyeScale: t < 55 ? 0.78 + 0.35 * ramp(18, 34) : 1.05,
          hit: reach >= 0.95 && t < 142,
          t,
        });
      };
    } else {
      // «На орбіту» (Хенкок 4): біговий розбіг 0..11 -> підсяд 23 -> відтяжка 53 -> аперкот 30 -> лишається на місці (без ковзання назад!).
      const rush = ramp(4, 38), strike = ramp(56, 8), travel = (d.x - a.x - 18 * a.face) * rush;
      const wind = lerpPose(Z.storm, Z.ram_h, ramp(0, 22));
      const swing = lerpPose(lerpPose(wind, Z.upper_w, ramp(42, 14)), Z.upper_h, strike);
      st.pose[w] = {
        pose: lerpPose(swing, Z.stormWin, ramp(105, 45)),
        ox: travel,
        atlasFrame: t < 38 ? (Math.floor(t * 0.45) % 12) : t < 46 ? 23 : t < 56 ? 53 : t < 105 ? 30 : 78,
      };
      const fly = clamp01((t - 62) / 53);
      st.pose[1 - w] = {
        pose: lerpPose(Z.dizzy1, Z.airHit, strike),
        oy: fly * 145, ox: a.face * fly * 25, scale: 1 - fly * .91,
        atlasFrame: t < 42 ? 59 : t < 62 ? 26 : 57,
      };
      st.front = (g, cam) => {
        const x = d.x - cam;
        if (t > 6 && t < 38 && t % 3 === 0) this.dust(a.x + travel, 3);
        if (t >= 62 && t < 78) {
          if (t === 62) {
            this.pendingHdFx.push({ kind: 'impact', x: d.x, y: 34, dir: a.face, heavy: true, t: 0, dur: 14, col: '#fff1bb' });
            this.pendingHdFx.push({ kind: 'hd_quake_burst', x: d.x, y: 0, t: 0, dur: 18, col: '#f4dcc0', r: 38 });
          }
          this.spark(d.x, 32, '#fff1bb', 3, 14);
        }
        if (t >= 115 && t < 145) {
          if (t === 115) this.pendingHdFx.push({ kind: 'hd_plasma_burst', x: d.x + a.face * 25, y: 31, t: 0, dur: 22, col: '#fffac8', r: 32 });
          const r = 12 * (1 - ramp(115, 30));
          g.fillStyle = '#fffac8'; g.fillRect(x + a.face * 25 - r, 31, 2 * r, 1); g.fillRect(x + a.face * 25, 31 - r, 1, 2 * r);
        }
      };
      st.hd = (c, cam) => {
        if (t < 64 || t >= 115) return;
        const S4 = 4;
        const vx = (d.x - cam + a.face * fly * 25) * S4;
        const vy = (gy - 18 - fly * 145) * S4;
        const sc = 1 - fly * 0.72;
        c.save();
        // Гладкий конусний шлейф швидкості запуску на орбіту (без 5 жорстких вертикальних «прутів»)
        const grad = c.createLinearGradient(vx, vy + 10 * sc, vx - a.face * 24 * sc, vy + 165 * sc);
        grad.addColorStop(0, 'rgba(255, 250, 224, 0.78)');
        grad.addColorStop(0.35, 'rgba(145, 224, 255, 0.36)');
        grad.addColorStop(1, 'rgba(120, 198, 255, 0)');
        c.fillStyle = grad;
        c.beginPath();
        c.moveTo(vx - 18 * sc, vy + 8 * sc);
        c.lineTo(vx + 18 * sc, vy + 8 * sc);
        c.lineTo(vx + (46 - a.face * 24) * sc, vy + 165 * sc);
        c.lineTo(vx + (-46 - a.face * 24) * sc, vy + 165 * sc);
        c.closePath();
        c.fill();
        c.strokeStyle = 'rgba(255, 240, 195, 0.56)';
        c.lineWidth = 2.6 * sc;
        c.beginPath();
        c.ellipse(vx, vy + 14 * sc, 28 * sc, 8 * sc, a.face * 0.14, 0, Math.PI * 2);
        c.stroke();
        c.restore();
      };
    }
    return st;
  }

  // Постановка 6 фірмових фаталіті для Супергьорл (ch: 2) та Мері Ембрі (ch: 3).
export function newFighterFinisher(S, st, a, d, gy = FLOOR_Y) {
    const { t, variant } = S.fin, Z = POSES;
    const ramp = (start, len) => ease((t - start) / len);
    st.dark = 0;

    if (a.ch === 2) {
      const eyes44 = SG26_EYES[44];
      if (variant === 0) {
        // «Остання дочка Криптону»: надзвуковий круговий шквал + діагональний тепловий залп строго з очей #44!
        const lift = 28 * ramp(0, 28) * (1 - ramp(115, 42));
        const pose = lerpPose(Z.sun, Z.airbeam_h, ramp(18, 22) * (1 - ramp(115, 36)));
        st.pose[a.i] = { pose, oy: lift, atlasFrame: t < 42 ? 47 : t < 118 ? 44 : 62 };
        st.pose[d.i] = {
          pose: lerpPose(Z.dizzy1, Z.airHit, ramp(36, 20)),
          oy: 18 * ramp(36, 30),
          post: t >= 82 ? { sil: [255, 228, 150], dissolve: ramp(88, 42), fromTop: true } : null,
        };
        st.front = (g, cam) => {
          const y = gy - 34 - st.pose[d.i].oy;
          if (t >= 34 && t < 78 && t % 6 === 0) {
            this.pendingHdFx.push({ kind: 'impact', x: d.x + ((t % 12) - 6) * 2, y: gy - y, dir: a.face, heavy: true, col: '#ffe066', t: 0, dur: 8 });
            this.spark(d.x, gy - y, '#ffe066', 3.4, 12);
          }
          if (this.finHit(t, 78)) this.pendingHdFx.push({ kind: 'hd_plasma_burst', x: d.x, y: gy - y, t: 0, dur: 44 });
        };
        st.hd = (c, cam) => {
          if (t < 42 || t >= 118) return;
          const ax = a.x - cam, ay = gy - lift;
          const fade = t < 50 ? ramp(42, 8) : 1 - ramp(106, 12);
          this.drawDualHeatVision(c, {
            xL: ax + a.face * eyes44.xL, yL: ay - eyes44.y, xR: ax + a.face * eyes44.xR, yR: ay - eyes44.y,
            tx: d.x - cam, ty: gy - 34 - st.pose[d.i].oy, fade: Math.max(0, fade), pulse: 1.05, hit: t >= 50, t,
          });
        };
      } else if (variant === 1) {
        // «Наднова спалаху»: міні-сонце над головою та гладкий HD-вибух наднової
        const lift = 22 * ramp(0, 26) * (1 - ramp(104, 38));
        st.pose[a.i] = { pose: lerpPose(Z.flare_w, Z.flare_h, ramp(18, 22) * (1 - ramp(98, 34))), oy: lift, atlasFrame: t < 22 ? 20 : t < 106 ? 48 : 63 };
        st.pose[d.i] = {
          pose: lerpPose(Z.dizzy1, Z.vicShock, ramp(44, 18)),
          post: t >= 66 ? { tint: [[255, 220, 120], 0.85], dissolve: ramp(76, 36), fromTop: true } : null,
        };
        st.front = () => {
          if (this.finHit(t, 64)) this.pendingHdFx.push({ kind: 'hd_supernova_blast', x: d.x, y: 0, t: 0, dur: 50 });
          if (t >= 64 && t < 110 && t % 2 === 0) this.spark(d.x, 30, '#fff29e', 3.6, 14);
        };
        st.hd = (c, cam) => {
          if (t < 24 || t >= 106) return;
          const sx = (d.x - cam) * 4, sy = (gy - 42) * 4;
          const r = (t < 64 ? 12 + ramp(24, 40) * 58 : 70 + ramp(64, 18) * 140) * (1 - ramp(90, 16));
          if (r <= 1) return;
          c.save();
          const grad = c.createRadialGradient(sx, sy, 2, sx, sy, r);
          grad.addColorStop(0, 'rgba(255,255,235,0.96)');
          grad.addColorStop(0.45, 'rgba(255,205,72,0.75)');
          grad.addColorStop(1, 'rgba(255,96,24,0)');
          c.fillStyle = grad;
          c.beginPath(); c.arc(sx, sy, r, 0, Math.PI * 2); c.fill();
          c.restore();
        };
      } else {
        // «Ураган і зріз»: гладкий HD-смерч + подвійний тепловий розріз строго з очей #44!
        st.pose[a.i] = { pose: lerpPose(Z.wind_w, Z.wind_h, ramp(12, 20) * (1 - ramp(102, 34))), atlasFrame: t < 64 ? 45 : t < 112 ? 44 : 64 };
        st.pose[d.i] = {
          pose: lerpPose(Z.dizzy2, Z.airHit, ramp(32, 24)),
          oy: ramp(34, 42) * 54,
          ox: Math.sin(t * 0.36) * 14 * ramp(34, 24),
          post: t >= 74 ? { tint: [[140, 238, 255], 0.72], dissolve: ramp(84, 32), fromTop: false } : null,
        };
        st.front = () => {
          if (this.finHit(t, 68)) this.pendingHdFx.push({ kind: 'impact', x: d.x, y: 34 + st.pose[d.i].oy, dir: a.face, heavy: true, col: '#ff5262', t: 0, dur: 12 });
          if (t >= 68 && t < 104 && t % 4 === 0) this.spark(d.x, 34 + st.pose[d.i].oy, '#ff7878', 3.0, 12);
        };
        st.hd = (c, cam) => {
          if (t >= 26 && t < 108) {
            this.drawHdFxItem(c, { kind: 'hd_wind_funnel', x: d.x, y: 0, dir: 1, scale: 1.5, h: 250, wTop: 92, wBot: 22, age: t - 26, t: 0, dur: 1 }, cam, gy);
          }
          if (t < 64 || t >= 108) return;
          const ax = a.x - cam, ay = gy;
          this.drawDualHeatVision(c, {
            xL: ax + a.face * eyes44.xL, yL: ay - eyes44.y, xR: ax + a.face * eyes44.xR, yR: ay - eyes44.y,
            tx: d.x - cam, ty: gy - 36 - st.pose[d.i].oy, fade: 1 - ramp(94, 14), pulse: 1.0, hit: true, t,
          });
        };
      }
      return st;
    }

    // Мері Ембрі (ch === 3)
    if (variant === 0) {
      // «Фура Лос-Анджелеса» (Hancock 2008): Мері сама піднімає фуру над головою, злітає й жбурляє її прямо в суперника!
      const hitT = 66;
      const liftK = t < 16 ? 0 : t < 40 ? ease((t - 16) / 24) : t < 74 ? 1 : t < 96 ? 1 - ease((t - 74) / 22) : 0;
      const maryOy = liftK * 22;
      const maryFrame = t < 16 ? 23 : t < 48 ? 46 : t < 78 ? 45 : t < 96 ? 23 : 62;
      const truckImg = this.atlases['mary-embrey']?.truckImg;
      if (this.finHit(t, hitT)) { this.shake = Math.max(this.shake, 10.0); this.flash = Math.max(this.flash, 5); }
      st.pose[a.i] = {
        pose: lerpPose(Z.stormbolt_w, Z.wall_h, ramp(44, 14) * (1 - ramp(98, 28))),
        oy: maryOy,
        atlasFrame: maryFrame,
      };
      const smashed = t >= hitT;
      st.pose[d.i] = {
        pose: smashed ? Z.down : Z.dizzy1,
        oy: 0,
        scale: smashed ? 0.72 : 1,
        atlasFrame: smashed ? 27 : 59,
        post: smashed ? { tint: [[255, 190, 120], 0.58], dissolve: ramp(84, 30), fromTop: false } : null,
      };
      st.front = (g, cam) => {
        if (t >= hitT && t < hitT + 30) {
          this.spark(d.x, 12, '#ffe09e', 4.0, 18);
          this.propDebris('brick', d.x, 6, -a.face, 2);
        }
      };
      st.hd = (c, cam) => {
        if (t < 8 || t >= 126) return;
        const alpha = t < 16 ? ramp(8, 8) : t > 102 ? 1 - ramp(102, 24) : 1;
        const ax = (a.x - cam) * 4;
        const dx = (d.x - cam) * 4;
        const gyPx = (gy + 4) * 4;
        const dir = a.face; // +1: Мері ліворуч дивиться праворуч; -1: навпаки
        const tp = this.atlases['mary-embrey']?.truckParts;

        // Позиція, кут і масштаб модульної фури (компактно під HP-баром, щоб видно і всю фуру, і всю Мері!)
        const tScale = 0.80;
        const tw = 528 * tScale; // ~422 px
        const th = 202 * tScale; // ~162 px
        let cx, cy, ang;
        const holdX = ax + dir * 48;
        const holdY = gyPx - maryOy * 4 - 248 - th * 0.50;
        const startGroundX = ax + dir * 56;
        const startGroundY = gyPx - th * 0.50;
        const impactX = dx - dir * 18;
        const impactY = gyPx - 78;

        if (t < 16) {
          const p = ease(t / 16);
          cx = startGroundX;
          cy = startGroundY - p * 45;
          ang = -0.05 * p;
        } else if (t < 40) {
          const p = ease((t - 16) / 24);
          cx = startGroundX + (holdX - startGroundX) * p;
          cy = (startGroundY - 45) + (holdY - (startGroundY - 45)) * p;
          ang = -0.05 - 0.14 * p;
        } else if (t < 48) {
          const p = ease((t - 40) / 8);
          cx = holdX + Math.sin(t * 2.1) * 3;
          cy = holdY - p * 8;
          ang = -0.19 + 0.35 * p;
        } else if (t < hitT) {
          const p = clamp01((t - 48) / (hitT - 48));
          const acc = Math.pow(p, 1.55);
          cx = (holdX + dir * 65 * p) + (impactX - holdX - dir * 65) * acc;
          cy = (holdY - 8) + (impactY - (holdY - 8)) * acc - Math.sin(p * Math.PI) * 30;
          ang = 0.16 + 0.24 * p;
        } else {
          cx = impactX;
          cy = impactY;
          ang = 0.06;
        }
        const groundY = gyPx - 6;

        // Контактна тінь фури на землі
        const heightFrac = clamp01((impactY - cy) / 360);
        const shRx = (tw * 0.48) * (1 - heightFrac * 0.35);
        const shAlpha = (0.48 - heightFrac * 0.22) * alpha;
        c.save();
        c.fillStyle = `rgba(8,5,18,${Math.max(0, shAlpha).toFixed(3)})`;
        c.beginPath(); c.ellipse(cx, groundY, Math.max(40, shRx), 16, 0, 0, Math.PI * 2); c.fill();
        c.restore();

        // Лінії швидкості під час падіння (t = 48..66)
        if (t >= 48 && t < hitT + 4) {
          c.save();
          c.strokeStyle = `rgba(255,235,180,${(0.55 * alpha).toFixed(3)})`;
          c.lineWidth = 3;
          c.lineCap = 'round';
          for (let k = -2; k <= 2; k++) {
            const lx = cx + k * 46 - dir * 50;
            const ly = cy - 40 + k * 14;
            c.beginPath();
            c.moveTo(lx, ly);
            c.lineTo(lx - dir * 95, ly - 110);
            c.stroke();
          }
          c.restore();
        }

        // Тріщини в бетоні під місцем удару (t >= hitT)
        if (t >= hitT && t < 130) {
          const ca = (t > 106 ? 1 - ramp(106, 24) : 1) * 0.88;
          c.save();
          c.globalAlpha = Math.max(0, ca);
          c.strokeStyle = '#090812';
          c.lineWidth = 3.2;
          c.lineJoin = 'round';
          for (const seg of [
            [[-16, -2], [-68, 8], [-125, 2], [-185, 12]],
            [[-10, 4], [-42, 22], [-96, 30]],
            [[8, -2], [62, 10], [118, 4], [178, 16]],
            [[14, 4], [52, 24], [108, 32]],
            [[-4, 0], [0, 18], [12, 34]],
          ]) {
            c.beginPath();
            c.moveTo(dx + seg[0][0], groundY + seg[0][1]);
            for (let s = 1; s < seg.length; s++) c.lineTo(dx + seg[s][0], groundY + seg[s][1]);
            c.stroke();
          }
          c.restore();
        }

        const splitT = hitT + 3;
        if (tp) {
          const { img: pImg, meta: pMeta } = tp;
          // Конічний промінь фар перед ударом
          if (t >= 46 && t < splitT + 2) {
            c.save();
            c.globalAlpha = Math.max(0, alpha);
            c.translate(cx, cy);
            c.scale(dir, 1);
            c.rotate(ang);
            const hl = c.createRadialGradient(232 * tScale, 42 * tScale, 6, 310 * tScale, 52 * tScale, 150);
            hl.addColorStop(0, 'rgba(255,250,210,0.56)');
            hl.addColorStop(1, 'rgba(255,220,120,0)');
            c.fillStyle = hl;
            c.beginPath();
            c.moveTo(234 * tScale, 32 * tScale);
            c.lineTo(420 * tScale, -16 * tScale);
            c.lineTo(420 * tScale, 118 * tScale);
            c.lineTo(234 * tScale, 56 * tScale);
            c.closePath();
            c.fill();
            c.restore();
          }

          if (t < splitT) {
            // ЦІЛА модульна фура з усіх 12 шарів (із жорстким сплющенням на t=66..69)
            const squashDt = t >= hitT ? (t - hitT) / 3 : 0;
            const sx = t >= hitT ? 1 + 0.12 * Math.sin(squashDt * Math.PI) : 1;
            const sy = t >= hitT ? 1 - 0.24 * Math.sin(squashDt * Math.PI) : 1;
            c.save();
            c.globalAlpha = Math.max(0, alpha);
            c.translate(cx, cy + (t >= hitT ? 24 * (1 - sy) : 0));
            c.scale(dir * sx, sy);
            c.rotate(ang);
            for (const item of pMeta.assembly) {
              const pr = pMeta.parts[item.name];
              const lx = item.x * tScale, ly = item.y * tScale;
              const lw = item.w * tScale, lh = item.h * tScale;
              if (item.name === 'wheel' && t >= 46) {
                // Колеса обертаються в польоті!
                c.save();
                c.translate(lx + lw / 2, ly + lh / 2);
                c.rotate((t - 46) * 0.28);
                c.drawImage(pImg, pr.x, pr.y, pr.w, pr.h, -lw / 2, -lh / 2, lw, lh);
                c.restore();
              } else {
                c.drawImage(pImg, pr.x, pr.y, pr.w, pr.h, lx, ly, lw, lh);
              }
            }
            c.restore();
          } else {
            // КОЖЕН ОКРЕМИЙ ШАР розлітається з власною фізикою, обертанням та відскоком!
            const dt = t - splitT;
            const grav = 0.56;
            // Індивідуальні [vx, vy, angularVel] для кожного з 12 елементів assembly (за порядком z)
            const explodeVec = [
              [-0.6,  -3.2, -0.012], // 0: chassis_frame (важка рама лишається низько біля кратера)
              [-4.2,  -7.8, -0.022], // 1: trailer_box (білий причіп перекидається ліворуч)
              [ 3.1, -10.8,  0.026], // 2: cab_body (червона кабіна підлітає вгору-праворуч)
              [ 6.2, -13.6,  0.048], // 3: hood_grille (капот злітає високо з обертанням!)
              [ 4.4,  -6.8,  0.065], // 4: fuel_tank (хромований паливний бак летить низько)
              [ 1.6, -16.8, -0.088], // 5: exhaust_stack (вихлопна труба свічкою у небо!)
              [ 8.8,  -9.4,  0.072], // 6: bumper (хромований бампер вистрілює вперед)
              [-8.4,  -9.6, -0.24],  // 7: wheel rear 1
              [-5.8, -12.4, -0.20],  // 8: wheel rear 2
              [-2.8,  -8.6,  0.18],  // 9: wheel mid 1
              [ 5.4, -10.2,  0.22],  // 10: wheel mid 2
              [ 9.6,  -8.8,  0.28],  // 11: wheel front
            ];
            for (let i = 0; i < pMeta.assembly.length; i++) {
              const item = pMeta.assembly[i];
              const pr = pMeta.parts[item.name];
              const [vx, vy, av] = explodeVec[i] || [0, -8, 0.03];
              const lw = item.w * tScale, lh = item.h * tScale;
              // Стартовий центр деталі з урахуванням повороту фури в момент розлому
              const locX = (item.x + item.w / 2) * tScale;
              const locY = (item.y + item.h / 2) * tScale;
              const px0 = impactX + dir * locX;
              const py0 = impactY + locY;
              const px = px0 + dir * vx * dt;
              const rawPy = py0 + vy * dt + 0.5 * grav * dt * dt;
              let bounceAng = av * dt;
              // Враховуємо реальну повернуту напіввисоту AABB, щоб кути причепа/кабіни не провалювались під бетон!
              const halfH = Math.abs(Math.sin(bounceAng)) * (lw / 2) + Math.abs(Math.cos(bounceAng)) * (lh / 2);
              const floorLim = groundY - halfH;
              let py = rawPy;
              if (rawPy > floorLim) {
                const over = rawPy - floorLim;
                py = floorLim - Math.min(over * 0.24, 16) * Math.exp(-dt * 0.08);
                if (item.name === 'wheel') bounceAng = av * dt * 1.15;
              }
              // Локальна тінь під великими уламками й колесами
              const ea = (t > 106 ? 1 - ramp(106, 20) : 1) * alpha;
              if (item.name === 'trailer_box' || item.name === 'cab_body' || item.name === 'wheel') {
                c.save();
                c.fillStyle = `rgba(8,5,18,${(0.26 * ea).toFixed(3)})`;
                c.beginPath(); c.ellipse(px, groundY, lw * 0.36, 7, 0, 0, Math.PI * 2); c.fill();
                c.restore();
              }
              c.save();
              c.globalAlpha = Math.max(0, ea);
              c.translate(px, py);
              c.scale(dir, 1);
              c.rotate(bounceAng);
              c.drawImage(pImg, pr.x, pr.y, pr.w, pr.h, -lw / 2, -lh / 2, lw, lh);
              c.restore();
            }
          }
        } else if (truckImg) {
          c.save();
          c.globalAlpha = Math.max(0, alpha);
          c.translate(cx, cy);
          c.scale(dir, 1);
          c.rotate(ang);
          c.drawImage(truckImg, -tw / 2, -th / 2, tw, th);
          c.restore();
        }

        // Ударна хвиля, клуби диму, вогняний вибух та іскри (t >= hitT)
        if (t >= hitT && t < 126) {
          const dt = t - hitT;
          const bt = clamp01(dt / 44);
          const ba = (1 - bt) * 0.92;
          if (dt < 40) {
            const wt = dt / 40;
            c.save();
            c.strokeStyle = `rgba(255,225,150,${((1 - wt) * 0.88).toFixed(3)})`;
            c.lineWidth = Math.max(2, 12 * (1 - wt));
            c.beginPath();
            c.ellipse(dx, groundY, 64 + wt * 360, 14 + wt * 52, 0, 0, Math.PI * 2);
            c.stroke();
            c.restore();
          }
          for (let i = 0; i < 10; i++) {
            const sdt = dt - i * 2.0;
            if (sdt <= 0 || sdt > 50) continue;
            const sp = sdt / 50;
            const sx = dx + ((i % 2 ? 1 : -1) * (14 + i * 14) * (0.4 + sp * 1.4));
            const sy = groundY - 26 - sp * (115 + (i % 3) * 34);
            const sr = (28 + (i % 4) * 12) * (0.55 + sp * 1.15);
            const sa = (1 - sp) * (i % 3 === 0 ? 0.50 : 0.34);
            c.save();
            const sg = c.createRadialGradient(sx, sy, sr * 0.15, sx, sy, sr);
            sg.addColorStop(0, `rgba(52,42,50,${sa.toFixed(3)})`);
            sg.addColorStop(0.65, `rgba(34,26,38,${(sa * 0.72).toFixed(3)})`);
            sg.addColorStop(1, 'rgba(20,16,24,0)');
            c.fillStyle = sg;
            c.beginPath(); c.arc(sx, sy, sr, 0, Math.PI * 2); c.fill();
            c.restore();
          }
          if (dt < 40) {
            const br = 68 + Math.sin((dt / 40) * Math.PI) * 170;
            const bg = c.createRadialGradient(dx, groundY - 46, 10, dx, groundY - 46, br);
            bg.addColorStop(0, `rgba(255,255,238,${ba.toFixed(3)})`);
            bg.addColorStop(0.32, `rgba(255,198,62,${(ba * 0.88).toFixed(3)})`);
            bg.addColorStop(0.68, `rgba(255,78,20,${(ba * 0.52).toFixed(3)})`);
            bg.addColorStop(1, 'rgba(255,48,8,0)');
            c.save();
            c.fillStyle = bg;
            c.beginPath(); c.arc(dx, groundY - 46, br, 0, Math.PI * 2); c.fill();
            c.restore();
          }
          if (dt >= 3) {
            const sdt = dt - 3;
            for (let i = 0; i < 16; i++) {
              const vx = ((i % 2 ? 1 : -1) * (3.2 + (i * 1.37) % 8.5)) * dir;
              const vy = -(9.0 + (i * 2.13) % 10.5);
              const ex = dx + vx * sdt;
              const ey = (groundY - 40) + vy * sdt + 0.44 * sdt * sdt;
              if (ey > groundY) continue;
              const ea = (t > 100 ? 1 - ramp(100, 22) : 1) * 0.92;
              c.save();
              c.globalAlpha = Math.max(0, ea);
              c.fillStyle = i % 3 === 0 ? '#fff6c8' : '#ff9836';
              c.beginPath(); c.arc(ex, ey, 2.8 + (i % 3) * 1.2, 0, Math.PI * 2); c.fill();
              c.restore();
            }
          }
        }
      };
    } else if (variant === 1) {
      // «Грозовий фронт»: гладкі грозові хмари + потрійний удар HD-блискавок (без піксельного storm_cloud!)
      st.pose[a.i] = { pose: lerpPose(Z.stormbolt_w, Z.flare_h, ramp(14, 24) * (1 - ramp(102, 34))), atlasFrame: t < 20 ? 44 : t < 112 ? 46 : 63 };
      st.pose[d.i] = {
        pose: t % 12 < 6 ? Z.vicShock : Z.vicShock2,
        post: t >= 40 ? { sil: t % 6 < 3 ? [220, 246, 255] : [45, 75, 135], dissolve: ramp(82, 32), fromTop: true } : null,
      };
      st.front = () => {
        if (t >= 38 && t < 102 && t % 4 === 0) this.spark(d.x, 28, '#c2eeff', 3.4, 14);
      };
      st.hd = (c, cam) => {
        if (t >= 20 && t < 116) {
          this.drawHdFxItem(c, { kind: 'hd_storm_cloud', x: d.x, y: 128, scale: 1.28, seed: t, t: t - 20, dur: 96 }, cam, gy);
        }
        if (t >= 36 && t < 104) {
          const phase = (t - 36) % 22;
          if (phase < 16) {
            this.drawHdFxItem(c, { kind: 'hd_lightning_bolt', x: d.x, y: 0, h: 128, scale: 1.25, seed: Math.floor((t - 36) / 22) * 7 + (t % 5), t: phase, dur: 16 }, cam, gy);
          }
          if (t >= 60 && t < 96 && (t - 60) % 18 < 12) {
            this.drawHdFxItem(c, { kind: 'hd_lightning_bolt', x: d.x - 22, y: 0, h: 124, scale: 0.72, seed: t + 11, t: (t - 60) % 18, dur: 12 }, cam, gy);
            this.drawHdFxItem(c, { kind: 'hd_lightning_bolt', x: d.x + 22, y: 0, h: 124, scale: 0.72, seed: t + 23, t: (t - 60) % 18, dur: 12 }, cam, gy);
          }
        }
      };
    } else {
      // «Пролом крізь стіну»: потужний удар у видимий край екрану + гладкий HD-вибух бетонних плит!
      const punch = ramp(28, 12), fly = clamp01((t - 40) / 28);
      const wallShift = a.face * Math.min(74, Math.max(44, (VIEW_W * 0.42)));
      const hitX = Math.max(30, Math.min(STAGE_W - 30, d.x + wallShift));
      if (this.finHit(t, 68)) { this.shake = Math.max(this.shake, 7.0); this.flash = Math.max(this.flash, 3); }
      st.pose[a.i] = { pose: lerpPose(Z.wall_w, Z.wall_h, punch * (1 - ramp(98, 38))), atlasFrame: t < 32 ? 55 : t < 98 ? 45 : 64 };
      st.pose[d.i] = {
        pose: lerpPose(Z.dizzy1, Z.airHit, fly),
        ox: (hitX - d.x) * fly,
        oy: Math.sin(fly * Math.PI) * 26,
        post: t >= 68 ? { tint: [[255, 178, 92], 0.75], dissolve: ramp(84, 32), fromTop: false } : null,
      };
      st.front = () => {
        if (t >= 68 && t < 94 && t % 3 === 0) this.spark(hitX, 26, '#ffe09e', 3.4, 14);
      };
      st.hd = (c, cam) => {
        // C-4: видимий край бетонної стіни/парапету на точці удару, щоб жертва пробивала реальну перешкоду
        if (t >= 44 && t < 118) {
          const clampedX = Math.max(cam + 26, Math.min(cam + VIEW_W - 26, hitX));
          const wx = (clampedX - cam) * 4, baseY = gy * 4;
          const broken = t >= 68;
          const wFade = broken ? Math.max(0, 1 - (t - 68) / 48) : clamp01((t - 44) / 10);
          c.save();
          c.globalAlpha = wFade;
          const wallX = a.face > 0 ? wx : wx - 54;
          const wg = c.createLinearGradient(wallX, baseY - 340, wallX + 54, baseY);
          wg.addColorStop(0, '#4f4a5a'); wg.addColorStop(0.5, '#3b3646'); wg.addColorStop(1, '#26212e');
          c.fillStyle = wg;
          c.strokeStyle = '#14101c';
          c.lineWidth = 3;
          c.beginPath();
          if (broken) {
            c.moveTo(wallX, baseY);
            c.lineTo(wallX, baseY - 120);
            c.lineTo(wallX + 20, baseY - 155);
            c.lineTo(wallX + 54, baseY - 90);
            c.lineTo(wallX + 54, baseY);
          } else {
            c.rect(wallX, baseY - 340, 54, 340);
          }
          c.closePath(); c.fill(); c.stroke();
          c.strokeStyle = 'rgba(255, 206, 152, 0.45)'; c.lineWidth = 2;
          c.beginPath(); c.moveTo(a.face > 0 ? wallX + 2 : wallX + 52, baseY - (broken ? 120 : 340)); c.lineTo(a.face > 0 ? wallX + 2 : wallX + 52, baseY); c.stroke();
          c.restore();
          if (broken) this.drawHdFxItem(c, { kind: 'hd_wall_shatter', x: clampedX, y: 26, dir: a.face, t: t - 68, dur: 50 }, cam, gy);
        }
      };
    }
    return st;
  }

export function alternateFinisher(S, st, a, d, gy = FLOOR_Y) {
    const { t, variant } = S.fin, Z = POSES;
    const ramp = (start, length) => ease((t - start) / length);
    const attack = ramp(38, 18);
    const vanish = ramp(86, 24);
    const ice = a.ch === 0 && variant === 1;
    const sun = a.ch === 0 && variant === 2;
    const meteor = a.ch === 1 && variant === 1;
    const storm = a.ch === 1 && variant === 2;
    const tint = ice ? [136, 230, 255] : sun ? [255, 211, 105] : meteor ? [255, 130, 58] : [180, 215, 255];
    const color = `rgb(${tint.join(',')})`;
    // Без фонової заливки/тонування на фаталіті (чистий фон арени + локальні світлові плями й VFX).
    st.dark = 0;

    // Асиметрична траєкторія «Падіння метеора»: 12..34 зліт поза екран (oy=265), 34..48 пауза у стратосфері, 48..67 метеоритне пікірування.
    const meteorOy = !meteor ? 0
      : t < 12 ? 0
      : t < 34 ? ease((t - 12) / 22) * 265
      : t < 48 ? 265
      : t < 67 ? (1 - Math.pow(clamp01((t - 48) / 19), 1.4)) * 265
      : 0;
    const meteorOx = !meteor ? 0
      : t < 12 ? 0
      : (d.x - a.x - a.face * 22) * ease((t - 12) / 55);

    const windup = ice ? Z.finBeam : sun ? Z.sun : meteor ? Z.upper_h : Z.ram_h;
    const attFrame = ice ? (t < 38 ? 17 : t < 108 ? 45 : 62)
      : sun ? (t < 40 ? 20 : t < 108 ? 47 : 63)
      : meteor ? (t < 14 ? 23 : t < 48 ? 20 : t < 67 ? 77 : t < 112 ? 34 : 79)
      : (t < 20 ? 23 : t < 38 ? 54 : t < 108 ? 47 : 80);
    const vicFrame = ice ? (t < 42 ? 58 : 26)
      : meteor ? (t < 67 ? 59 : 27)
      : (t < 42 ? (d.ch ? 58 : 59) : (d.ch ? 56 : 57));

    if (meteor && this.finHit(t, 67)) { this.shake = Math.max(this.shake, 6.5); this.flash = Math.max(this.flash, 3); if (S.arena === 0) { this.addSurfaceDecal(d.x, 'scorch', 28); this.addSurfaceDecal(d.x, 'crack', 26); this.kickRoofDebris(d.x, 12); this.triggerPuddleRipples(d.x, 1.4); } }
    if (sun && this.finHit(t, 45) && S.arena === 0) { this.addSurfaceDecal(d.x, 'scorch', 26); this.triggerPuddleRipples(d.x, 1.15); }

    st.pose[a.i] = {
      pose: lerpPose(windup, a.ch ? Z.stormWin : Z.sun, ramp(111, 32)),
      oy: meteor ? meteorOy : sun ? ramp(10, 30) * (1 - ramp(95, 40)) * 25 : 0,
      ox: meteor ? meteorOx : 0,
      atlasFrame: attFrame,
    };
    st.pose[d.i] = {
      pose: lerpPose(Z.dizzy1, ice ? Z.vicLift : Z.airHit, attack),
      oy: storm ? ramp(40, 48) * 64 : sun ? attack * 13 : 0,
      ox: storm ? Math.sin(t * .34) * 16 * attack : 0,
      atlasFrame: vicFrame,
      post: meteor
        ? (t < 67 ? null : t < 75 ? { tint: [[255, 232, 185], 0.72] } : { tint: [[255, 112, 42], 0.78], dissolve: ramp(84, 24), fromTop: false })
        : ice
          ? (t < 46 ? null : { tint: [tint, ramp(46, 18) * 0.46], dissolve: ramp(92, 24), fromTop: true })
          : (t < 48 ? null : { tint: [tint, attack * .85], dissolve: vanish, fromTop: storm }),
    };

    st.back = () => {};

    st.front = (g, cam) => {
      const x = d.x - cam, y = gy - 34 - st.pose[d.i].oy;
      g.fillStyle = color;
      if (ice && t >= 38 && t < 118) {
        if (this.finHit(t, 90)) {
          this.pendingHdFx.push({ kind: 'ice_shards', x: d.x - d.face * 8, y: 0, t: 0, dur: 28 });
          this.pendingHdFx.push({ kind: 'shockwave', x: d.x - d.face * 8, y: 0, t: 0, dur: 18, col: '#c8f4ff', r: 38 });
        }
        if (t >= 90 && t < 104) this.dirSpark(d.x - d.face * 8, 28, a.face, '#c8f4ff', 2.6, 12);
      }
      if (sun && t >= 40 && t < 114) {
        if (this.finHit(t, 45)) this.pendingHdFx.push({ kind: 'shockwave', x: d.x, y: 0, t: 0, dur: 22, col: '#ffe27a', r: 44 });
        if (t % 3 === 0 && t < 108) this.dirSpark(d.x, 12, (t % 6 ? 1 : -1), '#ffe89c', 2.4, 14);
      }
      if (meteor) {
        if (this.finHit(t, 12)) this.pendingHdFx.push({ kind: 'shockwave', x: a.x, y: 0, t: 0, dur: 16, col: '#f2e0c8', r: 34 });
        if (t >= 48 && t < 68) {
          this.spark(a.x + meteorOx, meteorOy + 28, t % 2 ? '#ff6a2a' : '#ffe89c', 3.4, 14);
        }
        if (this.finHit(t, 67)) {
          this.pendingHdFx.push({ kind: 'hd_meteor_blast', x: d.x, y: 0, t: 0, dur: 46 });
        }
        if (t >= 67 && t < 105) this.spark(d.x, 8, t % 2 ? '#ff6a2a' : '#fff0a8', 3.8, 16);
      }
      if (storm && t >= 34 && t < 120) {
        if (this.finHit(t, 44)) this.pendingHdFx.push({ kind: 'hd_quake_burst', x: d.x, y: 0, r: 58, col: 'rgba(155, 224, 255, 0.90)', t: 0, dur: 24 });
        if (t >= 44 && t < 106 && t % 12 === 0) {
          this.pendingHdFx.push({ kind: 'hd_bolt_arc', x0: d.x + ((t % 24) ? -14 : 14), y0: 152, x1: d.x + st.pose[d.i].ox, y1: 12, col: '#9ee8ff', seed: t, t: 0, dur: 11 });
        }
      }
      if (!meteor && !ice && !sun && !storm && t >= 66 && t < 116) {
        this.spark(d.x, gy - y, color, 3, 12);
      }
    };

    st.hd = (c, cam) => {
      const S4 = 4;
      const x = (d.x - cam) * S4;
      if (ice && t >= 38 && t < 96) {
        const isSm25 = ROSTER[S.sel[a.i].c].atlas === 'superman-2025';
        const [mxOff, myOff] = isSm25 ? [3.45, 46.55] : [7.0, 47.5];
        this.drawHdFxItem(c, { kind: 'frost_cone', x: a.x + a.face * mxOff, y: myOff, dir: a.face, ex: true, seed: t, t: 0, dur: 1 }, cam, gy);
      }
      if (sun && t >= 40 && t < 114) {
        const reach = ramp(39, 6), fade = 1 - ramp(105, 9);
        this.drawHdFxItem(c, { kind: 'sun_strike_beam', x: d.x, y: 0, reach, fade, t: 0, dur: 1 }, cam, gy);
      }
      if (ice && t >= 40 && t < 104) {
        // Повнорозмірна багатогранна крижана брила з наростаючими тріщинами (t=60..89) та холодним туманом біля підошви
        const grow = ramp(40, 20);
        const shatterFade = t >= 90 ? 1 - ramp(90, 14) : 1;
        const crackAmt = t >= 58 ? clamp01((t - 58) / 31) : 0;
        const cx = (d.x - cam - d.face * 8) * S4;
        const baseY = (gy + 2) * S4;
        const fullH = 66 * S4 * grow;
        const hw = 25 * S4; // ширина 50u = 200px, покриває [-27..+11] + запас
        c.save();
        c.globalAlpha = Math.max(0, shatterFade);
        // Морозний туман біля поверхні
        const fm = c.createRadialGradient(cx, baseY - 6, 8, cx, baseY - 6, 165);
        fm.addColorStop(0, 'rgba(196, 244, 255, 0.36)');
        fm.addColorStop(1, 'rgba(130, 224, 255, 0)');
        c.fillStyle = fm;
        c.beginPath(); c.ellipse(cx, baseY - 6, 165, 28, 0, 0, Math.PI * 2); c.fill();
        c.beginPath();
        c.moveTo(cx - hw * 0.84, baseY);
        c.lineTo(cx - hw, baseY - fullH * 0.58);
        c.lineTo(cx - hw * 0.42, baseY - fullH * 0.94);
        c.lineTo(cx + hw * 0.08, baseY - fullH);
        c.lineTo(cx + hw * 0.88, baseY - fullH * 0.78);
        c.lineTo(cx + hw, baseY - fullH * 0.32);
        c.lineTo(cx + hw * 0.82, baseY);
        c.closePath();
        const grad = c.createLinearGradient(cx - hw, baseY - fullH, cx + hw, baseY);
        grad.addColorStop(0, 'rgba(232, 252, 255, 0.38)');
        grad.addColorStop(0.42, 'rgba(124, 228, 255, 0.14)');
        grad.addColorStop(1, 'rgba(48, 158, 228, 0.34)');
        c.fillStyle = grad;
        c.fill();
        c.lineWidth = 3.2;
        c.strokeStyle = 'rgba(236, 253, 255, 0.92)';
        c.stroke();
        // Внутрішні грані та діагональний блиск кристалу
        c.strokeStyle = 'rgba(255, 255, 255, 0.52)';
        c.lineWidth = 1.8;
        c.beginPath();
        c.moveTo(cx - hw * 0.42, baseY - fullH * 0.94); c.lineTo(cx - hw * 0.12, baseY - fullH * 0.35); c.lineTo(cx - hw * 0.84, baseY);
        c.moveTo(cx + hw * 0.08, baseY - fullH); c.lineTo(cx + hw * 0.25, baseY - fullH * 0.45); c.lineTo(cx + hw * 0.82, baseY);
        c.moveTo(cx - hw * 0.12, baseY - fullH * 0.35); c.lineTo(cx + hw * 0.25, baseY - fullH * 0.45);
        c.stroke();
        // Прогресивні тріщини перед розльотом уламків (t=58..89)
        if (crackAmt > 0.04) {
          c.strokeStyle = `rgba(255, 255, 255, ${(0.40 + crackAmt * 0.56).toFixed(2)})`;
          c.lineWidth = 1.3 + crackAmt * 1.1;
          c.beginPath();
          c.moveTo(cx - hw * 0.12, baseY - fullH * 0.35);
          c.lineTo(cx - hw * 0.48 * crackAmt, baseY - fullH * (0.28 + 0.18 * crackAmt));
          c.lineTo(cx - hw * 0.78 * crackAmt, baseY - fullH * (0.42 + 0.06 * crackAmt));
          c.moveTo(cx + hw * 0.25, baseY - fullH * 0.45);
          c.lineTo(cx + hw * (0.25 + 0.44 * crackAmt), baseY - fullH * (0.58 + 0.08 * crackAmt));
          c.moveTo(cx + hw * 0.05, baseY - fullH * 0.62);
          c.lineTo(cx - hw * 0.34 * crackAmt, baseY - fullH * 0.76);
          c.stroke();
        }
        c.restore();
      }
      if (meteor && t >= 46 && t < 68) {
        // Вогняно-плазмова оболонка входження в атмосферу навколо падаючого Хенкока
        const mx = (a.x - cam + meteorOx) * S4;
        const my = (gy - meteorOy - 16) * S4;
        c.save();
        c.translate(mx, my - 10);
        c.scale(0.68, 1.18);
        const flame = c.createRadialGradient(0, 12, 6, 0, 0, 108);
        flame.addColorStop(0, 'rgba(255, 250, 210, 0.92)');
        flame.addColorStop(0.35, 'rgba(255, 128, 36, 0.68)');
        flame.addColorStop(0.7, 'rgba(255, 42, 24, 0.24)');
        flame.addColorStop(1, 'rgba(255, 24, 16, 0)');
        c.fillStyle = flame;
        c.beginPath(); c.arc(0, 0, 108, 0, Math.PI * 2); c.fill();
        c.restore();
      }
      if (storm && t >= 34 && t < 118) {
        // Гладкий об'ємний HD-смерч + м'яка грозова хмара (БЕЗ піксельного storm_cloud / lightning_strike!)
        const env = ramp(34, 10) * (1 - ramp(104, 14));
        const baseY = (gy + 2) * S4, topY = 92;
        c.save();
        c.globalAlpha = Math.max(0, env);
        // М'яка грозова хмара зверху з плавними градієнтними шарами
        for (const [ox, oy, rx, ry, al] of [[-95, 16, 130, 52, 0.72], [0, 0, 175, 62, 0.86], [92, 18, 125, 48, 0.72], [-42, 26, 95, 36, 0.62], [44, 24, 98, 38, 0.62]]) {
          const cg = c.createRadialGradient(x + ox, topY + oy, 12, x + ox, topY + oy, rx);
          cg.addColorStop(0, `rgba(26, 36, 58, ${al})`);
          cg.addColorStop(0.65, `rgba(38, 52, 82, ${(al * 0.62).toFixed(2)})`);
          cg.addColorStop(1, 'rgba(38, 52, 82, 0)');
          c.fillStyle = cg;
          c.beginPath(); c.ellipse(x + ox, topY + oy, rx, ry, 0, 0, Math.PI * 2); c.fill();
        }
        c.restore();
        c.save();
        c.globalAlpha = Math.max(0, env);
        // Напівпрозорий конус смерчу
        const cone = c.createLinearGradient(x, baseY, x, topY);
        cone.addColorStop(0, 'rgba(130, 210, 255, 0.24)');
        cone.addColorStop(0.5, 'rgba(84, 146, 224, 0.28)');
        cone.addColorStop(1, 'rgba(42, 66, 118, 0.36)');
        c.fillStyle = cone;
        c.beginPath();
        c.moveTo(x - 36, baseY);
        c.quadraticCurveTo(x - 54, (baseY + topY) * 0.55, x - 140, topY);
        c.lineTo(x + 140, topY);
        c.quadraticCurveTo(x + 54, (baseY + topY) * 0.55, x + 36, baseY);
        c.closePath();
        c.fill();
        // Обертові вихрові кільця вітру всередині смерчу
        for (let k = 0; k < 7; k++) {
          const prog = (k / 7 + (t * 0.032)) % 1;
          const ryPos = baseY - prog * (baseY - topY - 24);
          const rx = 28 + Math.pow(prog, 1.3) * 112;
          const ry = 8 + prog * 18;
          const sway = Math.sin(t * 0.28 + k) * (8 + prog * 12);
          c.strokeStyle = k % 2 ? 'rgba(195, 240, 255, 0.62)' : 'rgba(105, 178, 255, 0.45)';
          c.lineWidth = 2.6 + prog * 2.2;
          c.beginPath();
          c.ellipse(x + sway, ryPos, rx, ry, 0, Math.PI * 0.08, Math.PI * 0.92);
          c.stroke();
          c.strokeStyle = 'rgba(220, 248, 255, 0.22)';
          c.beginPath();
          c.ellipse(x + sway, ryPos, rx, ry, 0, Math.PI * 1.1, Math.PI * 1.9);
          c.stroke();
        }
        c.restore();
      }
    };
    return st;
  }

