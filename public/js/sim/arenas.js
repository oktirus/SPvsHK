export const ARENA_HIT = { dmg: 8, lvl: 'm', kb: 2, bs: 10, hs: 14 };
export const PROP_RANGE = 26;
export const PROP_POSITIONS = [215, 345];

export const ARENAS = [
  {
    name: 'Дахи над портом', prop: 'Цегла', kind: 'brick', color: '#f39b72', speed: 4, arc: true,
    items: [
      {
        x: 128, name: 'Кондиціонер', kind: 'ac', color: '#c6d2e2', speed: 3.4, arc: true, y: 28,
        hit: { dmg: 11, lvl: 'm', kb: 2.6, bs: 12, hs: 18, heavy: 1 },
      },
      {
        x: 186, name: 'Цегла', kind: 'brick', color: '#f39b72', speed: 4, arc: true, y: 30,
        hit: ARENA_HIT,
      },
      {
        x: 374, name: 'Бочка', kind: 'barrel', color: '#ffc94a', speed: 4.8, arc: false, y: 24,
        hit: { dmg: 10, lvl: 'm', kb: 2.8, bs: 12, hs: 16 },
      },
      {
        x: 432, name: 'Газовий балон', kind: 'tank', color: '#ff5d52', speed: 4.1, arc: true, y: 30,
        hit: { dmg: 9, lvl: 'm', kb: 2.2, bs: 12, launch: [1.3, 5.2], heavy: 1 },
      },
    ],
  },
  {
    name: 'Міський парк', prop: 'Лавка', kind: 'bench', color: '#e5a964', speed: 3.3, arc: true,
    items: [
      {
        x: 138, name: 'Паркова лавка', kind: 'bench', color: '#e5a964', speed: 3.3, arc: true, y: 26,
        hit: { dmg: 11, lvl: 'm', kb: 2.7, bs: 12, hs: 18, heavy: 1 },
      },
      {
        x: 198, name: 'Смітник', kind: 'trashbin', color: '#7ed09e', speed: 4.1, arc: true, y: 30,
        hit: ARENA_HIT,
      },
      {
        x: 362, name: 'Пожежний гідрант', kind: 'hydrant', color: '#5ed4ff', speed: 4.2, arc: true, y: 28,
        hit: { dmg: 9, lvl: 'm', kb: 2.3, bs: 12, launch: [1.3, 5.2], heavy: 1 },
      },
      {
        x: 422, name: 'Електросамокат', kind: 'scooter', color: '#ffe066', speed: 4.9, arc: false, y: 24,
        hit: { dmg: 10, lvl: 'm', kb: 2.8, bs: 12, hs: 16 },
      },
    ],
  },
];

export function arenaProps(arena) {
  if (arena.items) return arena.items;
  return PROP_POSITIONS.map(x => ({
    x, name: arena.prop, kind: arena.kind, color: arena.color,
    speed: arena.speed, arc: !!arena.arc, y: arena.y ?? 32, hit: ARENA_HIT,
  }));
}
