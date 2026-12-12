// Звук повністю синтезується через WebAudio — жодних файлів. Події симуляції → короткі ефекти.
let ac = null, master = null, muted = false, musicTimer = null, noiseBuf = null;

export function initAudio() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ac = new AC(); master = ac.createGain(); master.gain.value = muted ? 0 : 0.5; master.connect(ac.destination);
  noiseBuf = ac.createBuffer(1, Math.floor(ac.sampleRate * 1.5), ac.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

export function setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.5; }
export const isMuted = () => muted;

function tone(type, f0, f1, dur, vol, delay = 0) {
  if (!ac) return;
  const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
}

function noise(dur, vol, freq, q = 1, delay = 0, type = 'bandpass') {
  if (!ac) return;
  const t = ac.currentTime + delay, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuf; f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.02);
}

const SFX = {
  hit: () => { noise(0.09, 0.7, 900, 0.8); tone('sine', 180, 60, 0.12, 0.6); },
  heavy: () => { noise(0.16, 0.9, 600, 0.6); tone('sine', 140, 38, 0.24, 0.9); tone('square', 90, 40, 0.1, 0.25); },
  block: () => { noise(0.05, 0.4, 2400, 2); tone('square', 520, 300, 0.05, 0.15); },
  whoosh: () => noise(0.12, 0.18, 1400, 0.7),
  jump: () => tone('sine', 220, 420, 0.1, 0.12),
  land: () => noise(0.06, 0.2, 300, 0.8),
  fall: () => { noise(0.14, 0.5, 220, 0.7); tone('sine', 90, 40, 0.16, 0.5); },
  sun: () => { tone('sawtooth', 520, 1400, 0.22, 0.18); tone('sine', 880, 1760, 0.2, 0.2); },
  zap: () => { for (let i = 0; i < 4; i++) tone('sawtooth', 1800 - i * 300, 200, 0.06, 0.16, i * 0.035); noise(0.2, 0.3, 3200, 3); },
  thunder: () => { noise(0.9, 1.0, 140, 0.4, 0, 'lowpass'); noise(0.12, 0.8, 3000, 1); tone('sine', 70, 28, 0.8, 0.9); },
  beam: () => { tone('sawtooth', 180, 900, 1.4, 0.3); tone('sine', 440, 1320, 1.4, 0.25); noise(1.4, 0.25, 1800, 0.5); },
  charge: () => tone('sine', 160, 900, 1.1, 0.22),
  ko: () => { tone('sine', 300, 40, 0.7, 0.7); noise(0.4, 0.6, 400, 0.5); },
  ui: () => tone('square', 660, 660, 0.05, 0.14),
  ok: () => { tone('square', 660, 660, 0.06, 0.16); tone('square', 990, 990, 0.1, 0.16, 0.06); },
  round: () => { tone('square', 330, 330, 0.12, 0.2); tone('square', 440, 440, 0.12, 0.2, 0.14); tone('square', 550, 550, 0.2, 0.2, 0.28); },
  fight: () => { tone('sawtooth', 220, 880, 0.3, 0.3); noise(0.25, 0.3, 2000, 0.6); },
  finish: () => { tone('sawtooth', 110, 55, 0.9, 0.4); tone('square', 220, 110, 0.9, 0.2); },
  win: () => [392, 494, 587, 784].forEach((f, i) => tone('square', f, f, 0.18, 0.2, i * 0.14)),
  star: () => [1568, 2093, 2637].forEach((f, i) => tone('sine', f, f, 0.3, 0.15, i * 0.12)),
};

export function sfx(name) { if (ac && !muted && SFX[name]) SFX[name](); }

// Події кроку симуляції → звуки. fin — таймлайн добивання (звуки за кадрами).
export function playEvents(S, CHARS) {
  for (const e of S.ev) {
    switch (e.e) {
      case 'hit': sfx(e.ko ? 'ko' : e.heavy ? 'heavy' : 'hit'); break;
      case 'block': sfx('block'); break;
      case 'armor': sfx('block'); sfx('zap'); break;
      case 'clash': sfx('zap'); sfx('sun'); break;
      case 'move': { const m = CHARS[S.F[e.i].ch].moves[e.id]; sfx(m.a === 'heat' ? 'zap' : m.a === 'slam' || m.a === 'burst' ? 'heavy' : 'whoosh'); break; }
      case 'jump': sfx('jump'); break;
      case 'land': sfx('land'); break;
      case 'fall': case 'slam': sfx('fall'); break;
      case 'tp': sfx('thunder'); break;
      case 'ui_move': sfx('ui'); break;
      case 'ui_ok': sfx('ok'); break;
      case 'round': sfx('round'); break;
      case 'fight': sfx('fight'); break;
      case 'ko': case 'timeout': sfx('ko'); break;
      case 'finish': sfx('finish'); break;
      case 'finisher': sfx(e.ch ? 'whoosh' : 'charge'); break;
      case 'prop': sfx('whoosh'); break;
      case 'match': sfx('win'); break;
      default: break;
    }
  }
  if (S.ph === 'finisher') {
    const t = S.fin.t, ch = S.F[S.fin.by].ch;
    if (S.fin.variant) {
      if (t === 40) sfx(ch === 0 && S.fin.variant === 2 ? 'beam' : 'charge');
      if (t === 67) sfx(ch === 0 && S.fin.variant === 1 ? 'star' : 'thunder');
    } else if (ch === 0) { if (t === 55) sfx('beam'); if (t === 142) sfx('thunder'); }
    else if (t === 62) sfx('thunder');
    else if (t === 115) sfx('star');
  }
}

// Проста фонова петля: бас + хет. Оригінальна, генерується на льоту.
export function startMusic() {
  if (!ac || musicTimer) return;
  const bass = [55, 55, 82.4, 55, 73.4, 55, 98, 82.4];
  let step = 0;
  musicTimer = setInterval(() => {
    if (muted || !ac || ac.state !== 'running') return;
    const n = bass[step % bass.length];
    tone('triangle', n, n, 0.16, 0.16);
    if (step % 2) noise(0.03, 0.05, 6000, 1);
    if (step % 8 === 4) noise(0.08, 0.12, 1800, 0.8);
    step++;
  }, 190);
}
export function stopMusic() { if (musicTimer) { clearInterval(musicTimer); musicTimer = null; } }
