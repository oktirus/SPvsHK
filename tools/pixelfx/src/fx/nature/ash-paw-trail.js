import { fit, Rng, smooth } from "../../core/index.js";

// GREY ASH original: one world-space stamp from a moving wolf. Godot places
// several stamps along the real dash path; this file never moves the actor.
export const meta = {
  name: "Ash paw trail",
  desc: "A black wolf's paw presses ash into the ground as silver strands shear backward and thin into smoke. Without paws, only the airborne ash wake remains.",
  tags: ["nature", "ash", "wolf", "paw", "dash", "trail", "one-shot"],
  size: [112, 64],
  origin: [72, 50],
  duration: 0.7,
  loop: false,
  fps: 30,
  bg: "ground",
  options: {
    palette: ["#17191c", "#282a30", "#42434b", "#62636d", "#888b96", "#b4b7c2", "#e3e4e9"],
    paws: true,
    seed: 11,
  },
};

const D = meta.duration;

export function draw(p, t, o) {
  if (t >= D) return;
  const C = fit(o.palette, 7);
  const R = new Rng(o.seed);
  const opening = smooth(0, 0.02, t);
  const fading = 1 - smooth(0.3, D, t);
  const k = opening * fading;

  if (o.paws) {
    // Broad heel and four separated toe pads. The shallow y range keeps it
    // planted on the floor rather than reading as a floating emblem.
    p.ellipse(-15, 0, 13, 6.5, C[0], k);
    p.ellipse(-15, -0.7, 10, 4.5, C[3], k);
    p.arc(-15, -1, 10, 1.4, 3.6, 6.0, C[5], k);
    p.line(-21, -2, -18, 1, C[1], k * 0.9);
    p.line(-16, -3, -13, 1, C[1], k * 0.9);
    p.line(-10, -2, -7, 1, C[1], k * 0.9);
    for (const [x, y] of [[-27, -5], [-20, -8], [-10, -8], [-3, -5]]) {
      p.ellipse(x, y, 3.8, 3.3, C[0], k);
      p.ellipse(x + 0.5, y - 0.5, 2.7, 2.4, C[4], k);
      p.line(x + 2, y - 3, x + 5, y - 4, C[5], k * 0.7);
    }
    p.line(-30, 6, 0, 6, C[3], k * 0.5);
    p.glow(-15, -2, 27, C[4], 0.11 * k);
  } else {
    // In air there is no floor to print on: a torn, crescent ash wake takes
    // the same focal role without suggesting floating footprints.
    const drift = t * 16;
    p.disc(-23 - drift, -18 - t * 5, 8 + t * 4, C[2], k * 0.27);
    p.polyline([[-51 - drift, -26], [-38 - drift, -27], [-29 - drift, -21], [-20 - drift, -22]], C[5], k * 0.9);
    p.polyline([[-45 - drift, -11], [-34 - drift, -13], [-27 - drift, -17], [-17 - drift, -15]], C[4], k * 0.7);
    p.line(-52 - drift, -19, -28 - drift, -19, C[3], k * 0.5);
    p.glow(-23 - drift, -18, 25, C[4], 0.12 * k);
  }

  // Three strong ribbons establish the direction. Fine, independent flecks
  // slow and lift; their fixed seed keeps every exported frame stable.
  for (let i = 0; i < 3; i++) {
    const delay = i * 0.035;
    const age = t - delay;
    if (age < 0 || age > 0.43) continue;
    const f = 1 - smooth(0.12, 0.43, age);
    const y = (o.paws ? -8 : -16) - i * 5 - age * (8 + i * 5);
    const head = -5 - i * 6 - age * (38 + i * 12);
    const tail = head - 16 - i * 5;
    p.line(tail, y + 2, head, y, C[1], 0.5 * f);
    p.line(tail + 4, y + 1, head - 3, y, C[4 + (i % 2)], 0.85 * f);
    p.dot(head, y, C[6], f);
    p.glow(head, y, 8, C[5], 0.11 * f);
  }

  for (let i = 0; i < 10; i++) {
    const delay = R.range(0, 0.18), life = R.range(0.26, 0.5);
    const age = t - delay;
    if (age < 0 || age >= life) continue;
    const u = age / life;
    const x = R.range(-26, 2) - u * R.range(8, 30);
    const y = (o.paws ? R.range(-9, 0) : R.range(-26, -10)) - u * R.range(2, 12);
    const a = (1 - smooth(0.55, 1, u)) * Math.min(1, u * 8);
    p.disc(x, y, R.range(1.7, 3.8) * (1 + u * 0.5), C[2 + i % 3], a * 0.2);
    p.dot(x + 1, y - 1, C[4 + i % 3], a * 0.7);
  }
}
