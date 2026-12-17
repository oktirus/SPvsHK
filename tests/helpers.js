import { newSession, step, BTN, INTRO_LEN } from '../public/js/sim/core.js';
import { ROSTER } from '../public/js/sim/data.js';

// 'DFP' → бітова маска. F/B — відносно гравця, що дивиться праворуч (P1 на старті).
export function bits(tok, face = 1) {
  let b = 0;
  for (const c of tok) {
    if (c === 'F') b |= face > 0 ? BTN.R : BTN.L;
    else if (c === 'U') b |= BTN.U;
    else if (c === 'D') b |= BTN.D;
    else if (c === 'L') b |= BTN.L;
    else if (c === 'R') b |= BTN.R;
    else if (c === 'P') b |= BTN.P;
    else if (c === 'K') b |= BTN.K;
    else if (c === 'H') b |= BTN.H;
    else if (c === 'G') b |= BTN.B; // G — guard (блок), бо B зайнята напрямком «назад»
    else if (c === 'B') b |= face > 0 ? BTN.L : BTN.R;
  }
  return b;
}

// Сесія, доведена до початку бою: P1 грає героєм c0, P2 — c1.
export function fightSession(c0 = 0, c1 = 1) {
  const S = newSession();
  step(S, 0, 0);
  const first = (c0 - S.sel[0].c + ROSTER.length) % ROSTER.length;
  const second = (c1 - S.sel[1].c + ROSTER.length) % ROSTER.length;
  // Вирівнюємо номер кадру у сценаріях із різними слотами.
  for (let i = 0; i < ROSTER.length - 1; i++) {
    step(S, i < first ? BTN.R : 0, i < second ? BTN.R : 0);
    step(S, 0, 0);
  }
  step(S, BTN.P, BTN.P);
  let guard = 0;
  while (S.ph !== 'fight' && guard++ < 400) step(S, 0, 0);
  if (S.ph !== 'fight') throw new Error('не вдалося дійти до бою: ' + S.ph);
  return S;
}

// Програти сценарій [[токен, кадри], ...] для P1; P2 отримує p2bits. Повертає статистику серії.
export function runSeq(S, seq, p2 = 0, onFrame = null) {
  let maxHits = 0, maxDmg = 0;
  for (const [tok, n] of seq) {
    const b = bits(tok, 1);
    for (let i = 0; i < n; i++) {
      step(S, b, typeof p2 === 'function' ? p2(S) : p2);
      if (S.F) { maxHits = Math.max(maxHits, S.F[1].cHits); maxDmg = Math.max(maxDmg, S.F[1].cDmg); }
      if (onFrame) onFrame(S);
    }
  }
  return { maxHits, maxDmg };
}

export { INTRO_LEN };
