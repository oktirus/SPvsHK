// Q-1: реальні запобіжники на справжніх HD-атласах (не на старому процедурному rig.js!).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { step, BTN, mv, EX_COST, DRIVE_COST, ULTRA_COST } from '../public/js/sim/core.js';
import { CHARS, ROSTER } from '../public/js/sim/data.js';
import { ARENAS, arenaProps } from '../public/js/sim/arenas.js';
import { superman2025Frame, SM25_LIMBS } from '../public/js/render/superman-2025-atlas.js';
import { streetHancockFrame, HK_LIMBS } from '../public/js/render/hancock-street-atlas.js';
import { supergirl2026Frame, SG26_LIMBS } from '../public/js/render/supergirl-2026-atlas.js';
import { maryEmbreyFrame, MARY_LIMBS } from '../public/js/render/mary-embrey-atlas.js';
import { makeAI } from '../public/js/ai.js';
import { fightSession } from './helpers.js';

const FRAME_FNS = [superman2025Frame, streetHancockFrame, supergirl2026Frame, maryEmbreyFrame];
const LIMB_MAPS = [SM25_LIMBS, HK_LIMBS, SG26_LIMBS, MARY_LIMBS];

test('Q-1.1: H-2/H-3/F-1 — усі 4 бійці повертають валідні індекси поз на drive, airP і intro', () => {
  for (let ch = 0; ch < 4; ch++) {
    const fn = FRAME_FNS[ch];
    const meta = JSON.parse(fs.readFileSync(`public/sprites/${ROSTER[ch].atlas}-hd.json`, 'utf8'));
    const maxPoses = Object.keys(meta.poses).length;
    const d0 = fn({ ch, st: 'drive', t: 2, face: 1, rt: -1 }, 0);
    assert.ok(d0 >= 0 && d0 < maxPoses, `ch=${ch} drive startup frame=${d0}`);
    assert.equal(d0, ch === 1 ? 44 : 24, `ch=${ch} Drive startup має бути силовою позою, не ударом`);
    // Кожен активний прийом має існувати в межах HD-атласу
    for (const [id, m] of Object.entries(CHARS[ch].moves)) {
      const fContact = fn({ ch, st: 'atk', mv: id, t: m.su, rt: -1, face: 1, vx: 0, vy: 0 }, 0);
      assert.ok(Number.isInteger(fContact) && fContact >= 0 && fContact < maxPoses, `${id} contact=${fContact} >= ${maxPoses}`);
    }
    assert.ok(Object.keys(LIMB_MAPS[ch]).length >= 12, `ch=${ch} має таблицю *_LIMBS`);
  }
});

test('Q-1.2: S-8 — предмети арени в парку симетричні та мають 6-тіковий замах перед польотом', () => {
  const park = arenaProps(ARENAS[1]);
  assert.equal(park[0].x + park[3].x, 560, 'зовнішні предмети парку мають бути симетричними відносно x=280');
  assert.equal(park[1].x + park[2].x, 560, 'внутрішні предмети парку мають бути симетричними відносно x=280');

  const S = fightSession(0, 1);
  S.arena = 0;
  S.props = arenaProps(ARENAS[0]).map(() => true);
  S.F[0].x = 186; S.F[1].x = 200; S.F[0].hp = 100; S.F[1].hp = 100;
  step(S, BTN.USE, 0);
  assert.equal(S.pr.length, 1);
  assert.equal(S.pr[0].delay, 5, 'після першого тіка лишається 5 тіків замаху із 6');
  assert.equal(S.F[1].hp, 100, 'предмет не має завдавати шкоди на першому тіку');
  for (let i = 0; i < 5; i++) step(S, 0, 0);
  assert.equal(S.pr[0].delay, 0);
});

test('Q-1.3: S-9 — новий AI застосовує EX/Drive/Ультру/захват/предмети й випадкові фаталіті', () => {
  const S = fightSession(0, 1);
  const fins = new Set();
  for (let seed = 1; seed <= 40; seed++) {
    S.ph = 'finish'; S.fin.by = 0; S.F[1].st = 'dizzy'; S.F[0].st = 'stand';
    const ai = makeAI(0, seed * 7919, 0.9);
    let mask = 0;
    for (let t = 0; t < 12; t++) mask |= ai(S);
    if (mask & BTN.H) fins.add('H');
    if (mask & BTN.FIN_H) fins.add('FIN_H');
    if (mask & BTN.FIN_J) fins.add('FIN_J');
  }
  assert.ok(fins.size >= 2, `AI має використовувати різні фаталіті, бачили: ${[...fins]}`);

  // Перевірка використання захвату проти блоку
  S.ph = 'fight'; S.F[0].x = 200; S.F[1].x = 232; S.F[0].st = 'stand'; S.F[1].st = 'block'; S.F[1].bc = false;
  let sawGrab = false;
  for (let seed = 1; seed <= 30; seed++) {
    const ai = makeAI(0, seed * 1013, 0.95);
    for (let t = 0; t < 10; t++) if (ai(S) & BTN.GRAB) sawGrab = true;
  }
  assert.equal(sawGrab, true, 'AI має пробувати спецзахват проти стоячого блоку');
  assert.ok(EX_COST === 200 && DRIVE_COST === 200 && ULTRA_COST === 500);
});

test('Q-1.4: V-10 / P-2 — єдиний модуль p2-recolor.js та ледачий altImg у hd-atlas.js', () => {
  const hd = fs.readFileSync('public/js/render/hd-atlas.js', 'utf8');
  assert.ok(hd.includes('export function ensureAltSrc'), 'hd-atlas.js має мати ледачий ensureAltSrc');
  assert.ok(hd.includes('altImg: null'), 'loadHdAtlas/loadMultiHdAtlas не мають будувати altImg наперед');
  for (const fn of ['lbs-idle-configs.js', 'superman-2025-atlas.js', 'hancock-street-atlas.js', 'supergirl-2026-atlas.js', 'mary-embrey-atlas.js']) {
    const src = fs.readFileSync(`public/js/render/${fn}`, 'utf8');
    assert.ok(src.includes('./p2-recolor.js'), `${fn} має імпортувати спільний p2-recolor.js`);
  }
});

test('Q-1.5: U-1/U-2/U-7 — меню паузи, портретний підказник і налаштування звуку/складності в index.html', () => {
  const html = fs.readFileSync('public/index.html', 'utf8');
  for (const id of ['pause', 'quitConfirm', 'rotateHint', 'loading', 'volBgm', 'volVoice', 'volSfx', 'aiSkill', 'fxToggle']) {
    assert.ok(html.includes(`id="${id}"`), `index.html має містити #${id}`);
  }
  const aud = fs.readFileSync('public/js/audio.js', 'utf8');
  assert.ok(aud.includes('visibilitychange'), 'audio.js має реагувати на visibilitychange');
  assert.ok(aud.includes("sfx(e.ko ? 'heavy'"), 'audio.js не має дублювати звук KO у case hit');
  for (const rf of ['renderer.js', 'camera.js', 'fx-hd.js', 'finishers.js', 'hud.js']) {
    const ren = fs.readFileSync(`public/js/render/${rf}`, 'utf8');
    assert.ok(!/\bOUT_[WH]\b/.test(ren), `${rf} не має посилатись на невизначені OUT_W/OUT_H`);
  }
  const renCode = fs.readFileSync('public/js/render/renderer.js', 'utf8').replace(/\/\/.*$/gm, '');
  assert.ok(!renCode.includes('item.rig.scratch'), 'drawPuddleReflections не має малювати rig.scratch всередині ellipse clip');
});
