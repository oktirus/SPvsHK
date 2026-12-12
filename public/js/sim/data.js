// Дані героїв: параметри руху, frame data прийомів, ланцюжки комбо, спецприйоми, добивання.
// Усі числа — у кадрах (60 кадрів/с) та пікселях ігрового поля (320x180).
//
// Поля прийому:
//   n      — назва; a — ключ анімації
//   su/ac/rc — startup / active / recovery (кадри). Удар активний у кадрах [su, su+ac).
//   dmg    — шкода; hb — хітбокс [x вперед від центру, y від підлоги, ширина, висота]
//   lvl    — 'm' середній (блокується стоячи і сидячи), 'l' нижній (лише сидячи),
//            'o' верхній/оверхед (лише стоячи), 'u' не блокується (кидок)
//   hs/bs  — hitstun / blockstun; kb — відштовхування
//   launch — [vx, vy] підкидання суперника (джагл)
//   chain  — у який прийом переходить кнопка після влучання (dial-combo)
//   sc     — можна скасувати у спецприйом після влучання
//   vel    — [[від, до, vx]] власний рух; rise — [vx, vy] власний стрибок на кадрі su
//   proj   — снаряд; armor — [від, до] кадри броні; inv — [від, до] невразливість
//   untilLand — активна фаза триває до приземлення, тоді rc кадрів відновлення

const supermanMoves = {
  z_p:  { n: 'Джеб', a: 'jab', su: 4, ac: 3, rc: 7, dmg: 4, hb: [6, 42, 22, 7], hs: 14, bs: 8, kb: 1.2, chain: { P: 'z_p2', K: 'z_k2' }, sc: 1 },
  z_p2: { n: 'Крос', a: 'cross', su: 5, ac: 3, rc: 10, dmg: 5, hb: [6, 40, 25, 8], hs: 15, bs: 10, kb: 1.3, vel: [[0, 5, 1.6]], chain: { K: 'z_k2' }, sc: 1 },
  z_k:  { n: 'Прямий ногою', a: 'kickF', su: 7, ac: 4, rc: 12, dmg: 8, hb: [6, 22, 27, 11], hs: 16, bs: 11, kb: 1.6, chain: { K: 'z_k2' }, sc: 1 },
  z_k2: { n: 'Кругова нога', a: 'kickR', su: 8, ac: 4, rc: 14, dmg: 8, hb: [6, 30, 29, 14], hs: 17, bs: 12, kb: 1.5, vel: [[0, 8, 1.5]], chain: { H: 'z_h2' }, sc: 1 },
  z_h:  { n: 'Сталевий хук', a: 'hook', su: 11, ac: 4, rc: 18, dmg: 11, hb: [6, 30, 26, 18], hs: 20, bs: 14, kb: 2.4, sc: 1, heavy: 1 },
  z_h2: { n: 'Удар Криптону', a: 'upper', su: 9, ac: 4, rc: 20, dmg: 10, hb: [6, 22, 24, 34], launch: [1.3, 6.4], bs: 13, kb: 2.0, vel: [[0, 9, 1.4]], sc: 1, heavy: 1 },
  z_cp: { n: 'Низький джеб', a: 'cjab', crouch: 1, su: 5, ac: 3, rc: 8, dmg: 3, hb: [6, 22, 22, 8], hs: 13, bs: 8, kb: 1.0, sc: 1 },
  z_ck: { n: 'Підсічка', a: 'sweep', crouch: 1, su: 9, ac: 4, rc: 20, dmg: 8, hb: [6, 0, 30, 10], lvl: 'l', launch: [1.0, 3.4], bs: 12, kb: 1.6 },
  z_ch: { n: 'Аперкот', a: 'upper', su: 7, ac: 5, rc: 24, dmg: 12, hb: [2, 22, 21, 46], launch: [0.3, 8.4], bs: 14, kb: 2.2, heavy: 1 },
  z_jp: { n: 'Удар у стрибку', a: 'airP', air: 1, su: 5, ac: 14, rc: 0, dmg: 6, hb: [4, 6, 22, 16], lvl: 'o', hs: 16, bs: 10, kb: 1.4 },
  z_jk: { n: 'Нога у стрибку', a: 'airK', air: 1, su: 7, ac: 16, rc: 0, dmg: 8, hb: [2, 0, 27, 14], lvl: 'o', hs: 18, bs: 11, kb: 1.6 },
  z_throw: { n: 'Кидок', a: 'throw', su: 5, ac: 2, rc: 22, dmg: 13, hb: [4, 6, 24, 44], lvl: 'u', grab: 1, launch: [2.6, 5.6], heavy: 1 },
  z_frost: { n: 'Крижане дихання', a: 'frost', sp: 1, su: 18, ac: 6, rc: 24, dmg: 5, hb: [8, 22, 44, 23], hs: 38, bs: 10, kb: .4, freeze: 1 },
  z_spear: { n: 'Тепловий зір', a: 'heat', sp: 1, su: 13, ac: 1, rc: 22, proj: { k: 'heat', f: 13, y: 42, vx: 4.4, dmg: 10, hs: 18, bs: 12, kb: 2.0, chip: 1 } },
  z_comet: { n: 'Надзвуковий політ', a: 'comet', sp: 1, su: 12, ac: 12, rc: 22, dmg: 10, hb: [2, 10, 27, 40], launch: [3.0, 4.6], bs: 10, kb: 2.0, chip: 1, vel: [[11, 23, 4.3]], hover: [11, 23, 8], heavy: 1 },
  z_zenith: { n: 'Зліт', a: 'zenith', sp: 1, su: 5, ac: 14, rc: 14, dmg: 13, hb: [0, 18, 22, 46], launch: [1.2, 7.8], bs: 12, kb: 1.8, chip: 1, rise: [1.3, 7.6], untilLand: 1, inv: [0, 9], heavy: 1 },
  z_dive: { n: 'Пікірування', a: 'dive', sp: 1, air: 1, su: 5, ac: 90, rc: 16, dmg: 10, hb: [2, -8, 24, 24], lvl: 'o', launch: [1.6, 4.2], bs: 10, kb: 1.8, chip: 1, hang: 5, rise: [4.0, -6.2], untilLand: 1, heavy: 1 },
};

const hancockMoves = {
  h_p:  { n: 'Короткий', a: 'jab', su: 5, ac: 3, rc: 8, dmg: 5, hb: [7, 42, 22, 8], hs: 15, bs: 9, kb: 1.3, chain: { P: 'h_p2', H: 'h_h2' }, sc: 1 },
  h_p2: { n: 'По корпусу', a: 'body', su: 6, ac: 3, rc: 11, dmg: 7, hb: [7, 26, 23, 11], hs: 17, bs: 11, kb: 1.3, vel: [[0, 6, 1.5]], chain: { H: 'h_h2' }, sc: 1 },
  h_h2: { n: 'Молот', a: 'hammer', su: 10, ac: 4, rc: 22, dmg: 11, hb: [5, 16, 26, 38], launch: [0.9, 6.6], bs: 14, kb: 2.2, vel: [[0, 10, 1.3]], sc: 1, heavy: 1 },
  h_k:  { n: 'Чобіт', a: 'kickF', su: 8, ac: 4, rc: 13, dmg: 8, hb: [7, 20, 27, 12], hs: 17, bs: 12, kb: 1.7, chain: { K: 'h_k2' }, sc: 1 },
  h_k2: { n: 'Коліно', a: 'knee', su: 7, ac: 4, rc: 13, dmg: 8, hb: [5, 18, 22, 18], hs: 18, bs: 12, kb: 1.0, vel: [[0, 7, 2.0]], chain: { H: 'h_h2' }, sc: 1 },
  h_h:  { n: 'Розмашний', a: 'hook', su: 13, ac: 4, rc: 20, dmg: 14, hb: [6, 28, 28, 20], hs: 22, bs: 15, kb: 2.8, sc: 1, heavy: 1 },
  h_cp: { n: 'Тичок знизу', a: 'cjab', crouch: 1, su: 6, ac: 3, rc: 9, dmg: 4, hb: [7, 22, 22, 9], hs: 14, bs: 8, kb: 1.1, sc: 1 },
  h_ck: { n: 'Підсічка', a: 'sweep', crouch: 1, su: 10, ac: 4, rc: 22, dmg: 9, hb: [7, 0, 31, 11], lvl: 'l', launch: [1.0, 3.4], bs: 12, kb: 1.6 },
  h_ch: { n: 'Аперкот', a: 'upper', su: 8, ac: 5, rc: 26, dmg: 13, hb: [2, 22, 22, 48], launch: [0.3, 8.6], bs: 15, kb: 2.4, heavy: 1 },
  h_jp: { n: 'Кулак у стрибку', a: 'airP', air: 1, su: 6, ac: 14, rc: 0, dmg: 7, hb: [4, 6, 23, 17], lvl: 'o', hs: 17, bs: 10, kb: 1.5 },
  h_jk: { n: 'Чобіт у стрибку', a: 'airK', air: 1, su: 8, ac: 16, rc: 0, dmg: 9, hb: [2, 0, 28, 15], lvl: 'o', hs: 19, bs: 11, kb: 1.7 },
  h_throw: { n: 'Кидок', a: 'throw', su: 6, ac: 2, rc: 24, dmg: 15, hb: [4, 6, 25, 46], lvl: 'u', grab: 1, launch: [3.0, 5.0], heavy: 1 },
  h_toss: { n: 'Кидок у небо', a: 'toss', sp: 1, su: 13, ac: 3, rc: 30, dmg: 16, hb: [5, 9, 22, 35], lvl: 'u', grab: 1, launch: [1.9, 7], vel: [[1, 10, 1.55]], heavy: 1 },
  h_bolt: { n: 'Розлом', a: 'slam', sp: 1, su: 15, ac: 1, rc: 24, proj: { k: 'quake', f: 15, y: 0, vx: 3.4, dmg: 10, hs: 19, bs: 12, kb: 2.2, chip: 1 } },
  h_ram: { n: 'Таран плечем', a: 'ram', sp: 1, su: 10, ac: 16, rc: 26, dmg: 14, hb: [4, 10, 25, 38], launch: [3.4, 4.4], bs: 12, kb: 2.5, chip: 2, vel: [[10, 26, 4.4]], armor: [4, 26], heavy: 1 },
  h_drop: { n: 'Жорстка посадка', a: 'drop', sp: 1, su: 24, ac: 90, rc: 22, dmg: 11, hb: [-12, -8, 24, 28], lvl: 'o', launch: [1.2, 4.0], bs: 11, kb: 1.8, chip: 1, hide: [8, 22], tp: { f: 22, h: 84 }, untilLand: 1, grav: 1.7, inv: [6, 24], heavy: 1 },
  h_burst: { n: 'Ударна хвиля', a: 'burst', sp: 1, su: 8, ac: 8, rc: 24, dmg: 10, hb: [-25, 0, 50, 68], launch: [0.5, 7.4], bs: 10, kb: 2.2, chip: 1, heavy: 1 },
};

export const CHARS = [
  {
    id: 'superman', name: 'СУПЕРМЕН', title: 'Людина зі сталі',
    w: 9, h: 58, ch: 36,
    walkF: 1.4, walkB: 1.1, jumpVy: 7.4, jumpVx: 1.8, dashV: 3.6,
    moves: supermanMoves,
    stand: { P: 'z_p', K: 'z_k', H: 'z_h' },
    crouch: { P: 'z_cp', K: 'z_ck', H: 'z_ch' },
    airN: { P: 'z_jp', K: 'z_jk', H: 'z_jk' },
    throw: 'z_throw',
    specials: [
      { motion: 'DF', btn: 'P', mv: 'z_spear' },
      { motion: 'BF', btn: 'K', mv: 'z_comet' },
      { motion: 'DB', btn: 'P', mv: 'z_zenith' },
      { motion: 'DF', btn: 'K', mv: 'z_frost' },
      { hold: 'D', btn: 'H', mv: 'z_dive', air: 1 },
    ],
    fin: { btn: 'H', name: 'ЧЕРВОНЕ СОНЦЕ', len: 190, gone: 142 },
  },
  {
    id: 'hancock', name: 'ХЕНКОК', title: 'Герой Лос-Анджелеса',
    w: 10, h: 60, ch: 38,
    walkF: 1.1, walkB: 0.9, jumpVy: 7.0, jumpVx: 1.5, dashV: 3.1,
    moves: hancockMoves,
    stand: { P: 'h_p', K: 'h_k', H: 'h_h' },
    crouch: { P: 'h_cp', K: 'h_ck', H: 'h_ch' },
    airN: { P: 'h_jp', K: 'h_jk', H: 'h_jk' },
    throw: 'h_throw',
    specials: [
      { motion: 'DF', btn: 'P', mv: 'h_bolt' },
      { motion: 'BF', btn: 'H', mv: 'h_ram' },
      { motion: 'DB', btn: 'K', mv: 'h_drop' },
      { motion: 'DD', btn: 'H', mv: 'h_burst' },
      { motion: 'DF', btn: 'K', mv: 'h_toss' },
    ],
    fin: { btn: 'H', name: 'НА ОРБІТУ', len: 184, gone: 115 },
  },
];

// Позиція на екрані вибору визначає оформлення. Обидва Хенкоки
// посилаються на одного бійця CHARS[1] і ті самі команди.
export const ROSTER = [
  { ch: 0, name: CHARS[0].name, title: CHARS[0].title },
  { ch: 1, name: CHARS[1].name, title: 'Піксельна модель' },
  { ch: 1, name: 'ХЕНКОК 2', title: 'Спрайтова модель', atlas: true },
];

export const FINISHERS = [
  [CHARS[0].fin, { name: 'КРИЖАНА МОГИЛА', gone: 108, len: 166 }, { name: 'СОНЯЧНИЙ УДАР', gone: 110, len: 168 }],
  [CHARS[1].fin, { name: 'ПАДІННЯ МЕТЕОРА', gone: 109, len: 166 }, { name: 'ОКО БУРІ', gone: 118, len: 176 }],
];

// Комбінації, зібрані з frame data. Нотація: P — рука, K — нога, H — сильний,
// напрямки відносно погляду героя (→ вперед, ← назад, ↓ вниз). Кожну перевіряє tests/combos.test.js:
// `seq` — це сценарій вводу [[кнопки/напрямки, кадри], ...], `hits` — мінімальна кількість ударів у серії.
export const COMBOS = [
  [
    { name: 'Крижана пастка', notation: '↓→K, пауза, P, P, K, H', hits: 5, seq: [['D', 2], ['DF', 2], ['FK', 2], ['', 52], ['P', 2], ['', 6], ['P', 2], ['', 7], ['K', 2], ['', 9], ['H', 2], ['', 60]] },
    { name: 'Метрополіс', notation: 'P, P, K, H', hits: 4, seq: [['P', 2], ['', 6], ['P', 2], ['', 7], ['K', 2], ['', 9], ['H', 2], ['', 60]] },
    { name: 'Серія з польотом', notation: 'P, P, K, H → ←→K', hits: 5, seq: [['P', 2], ['', 6], ['P', 2], ['', 7], ['K', 2], ['', 9], ['H', 2], ['', 4], ['B', 2], ['F', 2], ['FK', 2], ['', 70]] },
    { name: 'Подвійна нога', notation: 'K, K, H → ↓←P', hits: 4, seq: [['K', 2], ['', 8], ['K', 2], ['', 9], ['H', 2], ['', 5], ['D', 2], ['DB', 2], ['BP', 2], ['', 80]] },
    { name: 'Відрив від землі', notation: '↓+H, P → ←→K', hits: 3, seq: [['DH', 2], ['', 42], ['P', 2], ['', 3], ['B', 2], ['F', 2], ['FK', 2], ['', 90]] },
    { name: 'Удар із неба', notation: 'стрибок K, P, P, K, H', hits: 5, jump: 1, seq: [['UF', 2], ['', 24], ['K', 2], ['', 16], ['P', 2], ['', 6], ['P', 2], ['', 7], ['K', 2], ['', 9], ['H', 2], ['', 60]] },
  ],
  [
    { name: 'Землетрус', notation: 'P, P → ↓→P', hits: 3, seq: [['P', 2], ['', 7], ['P', 2], ['', 4], ['D', 2], ['DF', 2], ['FP', 2], ['', 60]] },
    { name: 'Вулична серія', notation: 'P, P, H', hits: 3, seq: [['P', 2], ['', 7], ['P', 2], ['', 8], ['H', 2], ['', 60]] },
    { name: 'Молот і хвиля', notation: 'P, P, H → ↓↓H', hits: 4, seq: [['P', 2], ['', 7], ['P', 2], ['', 8], ['H', 2], ['', 8], ['D', 2], ['', 2], ['D', 2], ['DH', 2], ['', 80]] },
    { name: 'Розгін', notation: 'K, K, H → ←→H', hits: 4, seq: [['K', 2], ['', 9], ['K', 2], ['', 8], ['H', 2], ['', 8], ['B', 2], ['F', 2], ['FH', 2], ['', 80]] },
    { name: 'На зліт', notation: '↓+H, P → ←→H', hits: 3, seq: [['DH', 2], ['', 44], ['P', 2], ['', 3], ['B', 2], ['F', 2], ['FH', 2], ['', 90]] },
    { name: 'З висоти', notation: 'стрибок K, P, H → ↓↓H', hits: 4, jump: 1, seq: [['UF', 2], ['', 22], ['K', 2], ['', 18], ['P', 2], ['', 7], ['H', 2], ['', 8], ['D', 2], ['', 2], ['D', 2], ['DH', 2], ['', 80]] },
  ],
];
