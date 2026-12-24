// Єдина спільна бібліотека перефарбування P2-костюмів для всіх 4 HD-атласів та LBS idle-ригів (V-10).
// Замінює дубльовані копії в атласах і lbs-idle-configs.js, прибирає плями на джинсах Мері й синій відблиск на шортах/кедах Хенкока.

export function recolorSupermanP2(d) {
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const br = b - r;
    if (br <= 12) continue;
    const w = Math.max(0, Math.min(1, (br - 12) / 30));
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    d[i] = Math.round(r + (lum * 0.50 - r) * w);
    d[i + 1] = Math.round(g + (lum * 0.53 - g) * w);
    d[i + 2] = Math.round(b + (lum * 0.62 - b) * w);
  }
}

export function recolorHancockP2(d) {
  // V-10: фарбуємо лише середньо-сірі нейтральні тканини (худі/шапка), не чіпаючи темні шорти, підошви чи шкіру
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const mx = r > g ? (r > b ? r : b) : (g > b ? g : b);
    const mn = r < g ? (r < b ? r : b) : (g < b ? g : b);
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    if (mx < 58 || mn > 205 || lum < 56) continue;
    const sat = (mx - mn) / (mx + 1e-5);
    if (sat > 0.22) continue;
    const wCloth = Math.max(0, Math.min(1, (16 - (r - b)) / 16));
    if (wCloth <= 0.01) continue;
    const k = wCloth * Math.max(0, Math.min(1, (205 - mn) / 50)) * Math.max(0, Math.min(1, (lum - 54) / 28));
    if (k <= 0.01) continue;
    d[i] = Math.round(r * (1 - 0.36 * k));
    d[i + 1] = Math.round(g * (1 - 0.14 * k));
    d[i + 2] = Math.min(255, Math.round(b + (b * 0.36 + 38) * k));
  }
}

export function recolorSupergirlP2(d) {
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const br = b - r;
    if (br <= 10) continue;
    const w = Math.max(0, Math.min(1, (br - 10) / 28));
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    d[i] = Math.round(r + (lum * 0.62 - r) * w);
    d[i + 1] = Math.round(g + (lum * 0.56 - g) * w);
    d[i + 2] = Math.round(b + (lum * 0.72 - b) * w);
  }
}

export function recolorMaryP2(d) {
  // V-10: чітке світліше винне/бордове пальто без плям на синьо-сірих джинсах (b - r > 3 або помітна синя сатурація)
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const r = d[i], g = d[i + 1], b = d[i + 2];
    if (b - r > 3) continue;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    const sat = (mx - mn) / (mx + 1e-5);
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    if (sat > 0.16 || lum < 30 || lum > 138) continue;
    const w = Math.max(0, Math.min(1, (0.16 - sat) / 0.10));
    d[i] = Math.round(r + (Math.min(255, lum * 1.92 + 24) - r) * w);
    d[i + 1] = Math.round(g + (lum * 0.68 - g) * w);
    d[i + 2] = Math.round(b + (lum * 0.84 - b) * w);
  }
}
