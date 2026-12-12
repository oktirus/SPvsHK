// node tests/balance.js [кількість пар на рівень] [початкове зерно]
import { fightSession } from './helpers.js';
import { step } from '../public/js/sim/core.js';
import { makeAI } from '../public/js/ai.js';

const pairs = Number(process.argv[2] || 250), start = Number(process.argv[3] || 1);
for (const skill of [0.6, 1]) {
  const wins = [0, 0], damage = {};
  let draws = 0, left = 0;
  for (let seed = start; seed < start + pairs; seed++) {
    for (const side of [0, 1]) {
      const S = fightSession(side, 1 - side);
      const bots = [0, 1].map(i => makeAI(i, Math.imul(seed * 2 + i, 2654435761), skill));
      const last = ['', ''];
      while (S.ph === 'fight') {
        step(S, bots[0](S), bots[1](S));
        for (const e of S.ev) {
          if (e.e === 'move') last[e.i] = e.id;
          if (e.e === 'hit') {
            const k = last[e.i];
            damage[k] = (damage[k] || 0) + 1;
          }
        }
      }
      const [a, b] = S.F;
      if (a.hp === b.hp) draws++;
      else { wins[a.hp > b.hp ? a.ch : b.ch]++; if (a.hp > b.hp) left++; }
    }
  }
  console.log({ skill, wins, draws, left, supermanPct: (100 * wins[0] / (pairs * 2)).toFixed(1) });
  if (process.env.HIT_REPORT) console.log('Останній прийом перед влучанням', damage);
}
