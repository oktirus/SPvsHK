// Форматування підказок і нотації прийомів під активний пристрій (клавіатура або геймпад Xbox).
const PAD_BTN_MAP = { P: 'X', K: 'A', H: 'B' };

const escHtml = (s) => String(s)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;');

export function formatAttackBtn(btn, isPad) {
  return isPad ? (PAD_BTN_MAP[btn] || btn) : btn;
}

export function formatSpecialInput(sp, motionTextFn, isPad) {
  const b = formatAttackBtn(sp.btn, isPad);
  return sp.hold ? `у стрибку ↓ + ${b}` : motionTextFn(sp.motion, b);
}

export function formatNotation(notation, isPad) {
  if (!isPad) return notation;
  return String(notation).replace(
    /(?<![A-Za-zА-Яа-яІіЇїЄєҐґ])([PKH])(?![A-Za-zА-Яа-яІіЇїЄєҐґ])/g,
    (_, ch) => PAD_BTN_MAP[ch] || ch
  );
}

const XB_PILL_CLASS = {
  X: 'xb-x',
  A: 'xb-a',
  B: 'xb-b',
  Y: 'xb-y',
  LB: 'xb-lb',
  RB: 'xb-rb',
  LT: 'xb-rt',
  RT: 'xb-rt',
  View: 'xb-sys',
  Menu: 'xb-sys',
};

export function renderXboxPillsHtml(text) {
  const safe = escHtml(text);
  return safe.replace(
    /(?<![A-Za-zА-Яа-яІіЇїЄєҐґ])(LB|RB|LT|RT|View|Menu|X|A|B|Y)(?![A-Za-zА-Яа-яІіЇїЄєҐґ])/g,
    (_, tok) => `<span class="xb-pill ${XB_PILL_CLASS[tok] || 'xb-sys'}">${tok}</span>`
  );
}

export function formatHistoryAction(actCode, BTN, isPad) {
  const acts = [];
  let color = '#ffffff';
  if ((actCode & BTN.K) && (actCode & BTN.H)) {
    acts.push(isPad ? 'A+B' : 'K+H');
    color = '#ffe066';
  } else if ((actCode & BTN.P) && (actCode & BTN.K)) {
    acts.push(isPad ? 'X+A' : 'P+K');
    color = '#00e5ff';
  } else {
    if (actCode & BTN.P) { acts.push(isPad ? 'X' : 'P'); color = '#5eb8ff'; }
    if (actCode & BTN.K) { acts.push(isPad ? 'A' : 'K'); color = isPad ? '#5bf08c' : '#7effb2'; }
    if (actCode & BTN.H) { acts.push(isPad ? 'B' : 'H'); color = '#ff6b85'; }
  }
  if (actCode & BTN.GRAB) { acts.push(isPad ? 'LB' : 'U'); color = '#ffe066'; }
  if (actCode & BTN.B) { acts.push(isPad ? 'RT' : 'БЛК'); color = '#b4add6'; }
  if (actCode & BTN.USE) { acts.push(isPad ? 'RB' : 'ОБ’ЄКТ'); color = '#ffb454'; }
  return { text: acts.join('+'), color };
}
