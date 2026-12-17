// Гібридний аудіорушій SPvsHK:
// - 30 ігрових SFX (Stable Audio 3 Small-SFX via game-sfx + Qwen4, public/audio/sfx/*.mp3) із миттєвим WebAudio fallback
// - Безшовний саундтрек арени (ACE-Step 1.5 → public/audio/bgm-rooftop.mp3) через WebAudio AudioBuffer
// - Український аркадний диктор (StyleTTS2-uk → Seed-VC GPU → public/audio/announcer/*.mp3) із авто-дакінгом музики

let ac = null, master = null, sfxBus = null, bgmBus = null, voiceBus = null;
let muted = false, noiseBuf = null;
let fallbackMusicTimer = null;
let bgmWanted = false, bgmBuffer = null, bgmLoading = false, bgmSource = null;
let voiceSource = null, duckTimer = null;
const voiceBuffers = new Map();
const sfxBuffers = new Map();
let voicesLoading = false;
let sfxLoading = false;

const BGM_BASE_VOL = 0.34;
const BGM_DUCK_VOL = 0.14;

const SFX_KEYS = [
  'hit', 'heavy', 'grab', 'block', 'whoosh', 'dash', 'jump', 'land', 'fall',
  'proj_heat', 'proj_ice', 'proj_wave', 'sun', 'zap', 'thunder', 'beam', 'charge',
  'prop_throw', 'prop_ac', 'prop_brick', 'prop_barrel', 'prop_tank',
  'ko', 'ui', 'ok', 'round', 'fight', 'finish', 'win', 'star',
];
const JITTER_SFX = new Set(['hit', 'heavy', 'grab', 'block', 'whoosh', 'dash', 'jump', 'land', 'fall']);
const SFX_VOL = { ui: 0.65, ok: 0.72, whoosh: 0.75, jump: 0.78, land: 0.80, prop_tank: 1.05, thunder: 1.05, ko: 1.05 };

const ANNOUNCER_FILES = {
  round1: 'round1.mp3',
  round2: 'round2.mp3',
  round3: 'round3.mp3',
  fight: 'fight.mp3',
  ko: 'ko.mp3',
  finish: 'finish.mp3',
  win_superman: 'win_superman.mp3',
  win_hancock: 'win_hancock.mp3',
  timeout: 'timeout.mp3',
};

function assetUrl(rel) {
  return new URL(rel, import.meta.url).href;
}

async function decodeUrl(ctx, rel) {
  const res = await fetch(assetUrl(rel));
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${rel}`);
  const arr = await res.arrayBuffer();
  return ctx.decodeAudioData(arr);
}

function preloadAssets() {
  if (!ac || typeof fetch !== 'function') return;
  if (!bgmBuffer && !bgmLoading) {
    bgmLoading = true;
    decodeUrl(ac, '../audio/bgm-rooftop.mp3')
      .then((buf) => {
        bgmBuffer = buf;
        bgmLoading = false;
        if (bgmWanted) startBgmSource();
      })
      .catch(() => { bgmLoading = false; });
  }
  if (!voicesLoading) {
    voicesLoading = true;
    for (const [key, file] of Object.entries(ANNOUNCER_FILES)) {
      decodeUrl(ac, `../audio/announcer/${file}`)
        .then((buf) => { voiceBuffers.set(key, buf); })
        .catch(() => {});
    }
  }
  if (!sfxLoading) {
    sfxLoading = true;
    for (const key of SFX_KEYS) {
      decodeUrl(ac, `../audio/sfx/${key}.mp3`)
        .then((buf) => { sfxBuffers.set(key, buf); })
        .catch(() => {});
    }
  }
}

export function initAudio() {
  if (ac) {
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    preloadAssets();
    return;
  }
  const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  if (!AC) return;
  ac = new AC();

  master = ac.createGain();
  master.gain.value = muted ? 0 : 0.72;

  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -10;
  comp.knee.value = 14;
  comp.ratio.value = 4;
  comp.attack.value = 0.003;
  comp.release.value = 0.14;
  master.connect(comp);
  comp.connect(ac.destination);

  sfxBus = ac.createGain();
  sfxBus.gain.value = 0.85;
  sfxBus.connect(master);

  bgmBus = ac.createGain();
  bgmBus.gain.value = BGM_BASE_VOL;
  bgmBus.connect(master);

  voiceBus = ac.createGain();
  voiceBus.gain.value = 1.05;
  voiceBus.connect(master);

  noiseBuf = ac.createBuffer(1, Math.floor(ac.sampleRate * 1.6), ac.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

  preloadAssets();
}

export function setMuted(m) {
  muted = m;
  if (master) master.gain.value = m ? 0 : 0.72;
}
export const isMuted = () => muted;

function tone(type, f0, f1, dur, vol, delay = 0, bus = sfxBus) {
  if (!ac || !bus) return;
  const t = ac.currentTime + delay;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(Math.max(20, f0), t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(Math.max(0.0001, vol), t);
  g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  o.connect(g); g.connect(bus);
  o.start(t); o.stop(t + dur + 0.025);
}

function noise(dur, vol, freq, q = 1, delay = 0, type = 'bandpass', bus = sfxBus) {
  if (!ac || !bus || !noiseBuf) return;
  const t = ac.currentTime + delay;
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuf;
  f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
  g.gain.setValueAtTime(Math.max(0.0001, vol), t);
  g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  s.connect(f); f.connect(g); g.connect(bus);
  s.start(t); s.stop(t + dur + 0.025);
}

function duckBgm(sec) {
  if (!ac || !bgmBus) return;
  const now = ac.currentTime;
  bgmBus.gain.cancelScheduledValues(now);
  bgmBus.gain.setTargetAtTime(BGM_DUCK_VOL, now, 0.03);
  if (duckTimer) clearTimeout(duckTimer);
  duckTimer = setTimeout(() => {
    if (!ac || !bgmBus) return;
    bgmBus.gain.setTargetAtTime(BGM_BASE_VOL, ac.currentTime, 0.14);
    duckTimer = null;
  }, Math.max(250, Math.round(sec * 1000)));
}

export function announce(key) {
  if (!ac || muted) return false;
  const buf = voiceBuffers.get(key);
  if (!buf) return false;
  if (voiceSource) {
    try { voiceSource.stop(); } catch { /* вже зупинено */ }
    voiceSource = null;
  }
  const src = ac.createBufferSource();
  src.buffer = buf;
  src.connect(voiceBus);
  src.onended = () => { if (voiceSource === src) voiceSource = null; };
  src.start(ac.currentTime);
  voiceSource = src;
  duckBgm(buf.duration + 0.12);
  return true;
}

const SFX = {
  // Основні бойові удари (багатошарові: хльосткий транзієнт + тіло удару + суб-бас)
  hit: () => {
    noise(0.05, 0.55, 1900, 1.1);
    noise(0.11, 0.68, 720, 0.75);
    tone('sine', 210, 56, 0.13, 0.68);
    tone('triangle', 130, 48, 0.09, 0.35);
  },
  heavy: () => {
    noise(0.06, 0.75, 2200, 0.9);
    noise(0.20, 0.92, 520, 0.55);
    tone('sine', 165, 34, 0.28, 0.95);
    tone('sawtooth', 105, 38, 0.14, 0.32);
    tone('square', 280, 90, 0.07, 0.18, 0.01);
  },
  grab: () => {
    noise(0.08, 0.55, 650, 0.9);
    tone('triangle', 150, 75, 0.11, 0.5);
    tone('sine', 110, 46, 0.15, 0.55, 0.04);
  },
  block: () => {
    noise(0.055, 0.48, 2600, 2.2);
    tone('square', 580, 290, 0.06, 0.20);
    tone('triangle', 260, 120, 0.07, 0.32);
  },
  whoosh: () => {
    noise(0.11, 0.20, 1450, 0.85);
    tone('sine', 260, 130, 0.08, 0.08);
  },
  dash: () => {
    noise(0.09, 0.24, 1800, 1.1);
    tone('sine', 340, 140, 0.07, 0.12);
  },
  jump: () => {
    tone('sine', 210, 460, 0.11, 0.14);
    noise(0.06, 0.10, 1100, 0.9);
  },
  land: () => {
    noise(0.07, 0.26, 260, 0.8, 0, 'lowpass');
    tone('sine', 105, 42, 0.07, 0.22);
  },
  fall: () => {
    noise(0.16, 0.56, 240, 0.65, 0, 'lowpass');
    tone('sine', 96, 36, 0.18, 0.58);
  },

  // Спецприйоми та снаряди
  proj_heat: () => {
    tone('sawtooth', 1200, 320, 0.22, 0.24);
    tone('sine', 1900, 620, 0.20, 0.16);
    noise(0.18, 0.22, 3400, 2.5);
  },
  proj_ice: () => {
    noise(0.28, 0.34, 4200, 1.6, 0, 'highpass');
    tone('triangle', 1400, 880, 0.22, 0.14);
    tone('sine', 2200, 1650, 0.18, 0.10, 0.04);
  },
  proj_wave: () => {
    noise(0.24, 0.45, 380, 0.6, 0, 'lowpass');
    tone('sine', 140, 42, 0.26, 0.62);
    tone('sawtooth', 220, 70, 0.16, 0.22);
  },
  sun: () => {
    tone('sawtooth', 520, 1400, 0.22, 0.18);
    tone('sine', 880, 1760, 0.2, 0.2);
  },
  zap: () => {
    for (let i = 0; i < 4; i++) tone('sawtooth', 1800 - i * 300, 220, 0.06, 0.17, i * 0.032);
    noise(0.22, 0.32, 3200, 2.8);
  },
  thunder: () => {
    noise(0.9, 1.0, 150, 0.45, 0, 'lowpass');
    noise(0.14, 0.85, 3000, 1.0);
    tone('sine', 74, 26, 0.85, 0.95);
  },
  beam: () => {
    tone('sawtooth', 180, 900, 1.4, 0.3);
    tone('sine', 440, 1320, 1.4, 0.25);
    noise(1.4, 0.26, 1800, 0.55);
  },
  charge: () => tone('sine', 160, 920, 1.1, 0.24),

  // Кидок і унікальне руйнування 4 предметів даху
  prop_throw: () => {
    noise(0.14, 0.30, 820, 0.7);
    tone('triangle', 260, 120, 0.13, 0.22);
  },
  prop_ac: () => {
    // Тріск металевого корпусу + розбитий вентилятор + електроіскри
    tone('sine', 150, 40, 0.22, 0.72);
    tone('square', 430, 145, 0.16, 0.26);
    tone('sawtooth', 710, 240, 0.14, 0.20, 0.02);
    noise(0.18, 0.65, 1600, 1.2);
    for (let i = 0; i < 4; i++) {
      tone('sawtooth', 2600 - i * 350, 750, 0.045, 0.14, 0.04 + i * 0.045);
      noise(0.05, 0.28, 4200, 3.0, 0.05 + i * 0.045);
    }
  },
  prop_brick: () => {
    // Сухий удар по каменю + каскад розбитої цегли й осипання щебеню
    tone('triangle', 280, 76, 0.11, 0.56);
    noise(0.08, 0.72, 1350, 0.9);
    const delays = [0.03, 0.065, 0.105, 0.145, 0.19];
    const freqs = [2200, 1650, 2600, 1450, 1950];
    for (let i = 0; i < delays.length; i++) {
      noise(0.055, 0.38 - i * 0.05, freqs[i], 1.8, delays[i]);
      tone('triangle', 480 - i * 55, 180, 0.04, 0.12, delays[i]);
    }
  },
  prop_barrel: () => {
    // Дзвінкий металевий удар і зім'яття порожньої сталевої бочки
    tone('sine', 165, 68, 0.32, 0.78);
    tone('triangle', 392, 340, 0.36, 0.32);
    tone('square', 598, 510, 0.24, 0.16, 0.01);
    tone('sine', 845, 760, 0.28, 0.14, 0.02);
    noise(0.14, 0.58, 920, 1.1);
    noise(0.16, 0.34, 2400, 2.2, 0.05);
  },
  prop_tank: () => {
    // Пробиття балона → потужний коміксний вибух із суб-басом і тріском полум'я
    noise(0.05, 0.50, 4800, 1.4, 0, 'highpass');
    tone('sine', 120, 24, 0.62, 1.0, 0.02);
    tone('sawtooth', 92, 26, 0.42, 0.42, 0.02);
    noise(0.68, 0.95, 220, 0.5, 0.02, 'lowpass');
    noise(0.28, 0.65, 1100, 0.7, 0.04);
    for (let i = 0; i < 4; i++) {
      noise(0.08, 0.24, 3000 + i * 350, 1.6, 0.14 + i * 0.075);
    }
  },

  // Інтерфейс і фанфари (підкріплюють голос диктора або працюють як fallback)
  ko: () => {
    tone('sine', 260, 34, 0.72, 0.78);
    noise(0.45, 0.65, 360, 0.5, 0, 'lowpass');
  },
  ui: () => tone('square', 660, 660, 0.05, 0.13),
  ok: () => {
    tone('square', 660, 660, 0.06, 0.15);
    tone('square', 990, 990, 0.10, 0.15, 0.06);
  },
  round: () => {
    tone('square', 330, 330, 0.10, 0.15);
    tone('square', 440, 440, 0.10, 0.15, 0.12);
    tone('square', 550, 550, 0.18, 0.16, 0.24);
  },
  fight: () => {
    tone('sawtooth', 220, 880, 0.26, 0.24);
    noise(0.22, 0.24, 2000, 0.65);
  },
  finish: () => {
    tone('sawtooth', 110, 55, 0.85, 0.34);
    tone('square', 220, 110, 0.85, 0.16);
  },
  win: () => [392, 494, 587, 784].forEach((f, i) => tone('square', f, f, 0.18, 0.18, i * 0.14)),
  star: () => [1568, 2093, 2637].forEach((f, i) => tone('sine', f, f, 0.3, 0.15, i * 0.12)),
};

export function sfx(name) {
  if (!ac || muted) return;
  const buf = sfxBuffers.get(name);
  if (buf && sfxBus) {
    const src = ac.createBufferSource();
    src.buffer = buf;
    if (JITTER_SFX.has(name)) src.playbackRate.value = 0.96 + Math.random() * 0.08;
    const g = ac.createGain();
    g.gain.value = SFX_VOL[name] ?? 0.92;
    src.connect(g);
    g.connect(sfxBus);
    src.start(ac.currentTime);
    return;
  }
  if (SFX[name]) SFX[name]();
}

// Події кроку симуляції → звуки та голос диктора.
export function playEvents(S, CHARS) {
  for (const e of S.ev) {
    switch (e.e) {
      case 'hit':
        sfx(e.ko ? 'ko' : e.grab ? 'grab' : e.heavy ? 'heavy' : 'hit');
        break;
      case 'block': sfx('block'); break;
      case 'armor': sfx('block'); sfx('zap'); break;
      case 'clash': sfx('zap'); sfx('sun'); break;
      case 'move': {
        const m = CHARS[S.F[e.i].ch].moves[e.id];
        const sfxKey = m.a === 'heat' ? 'zap'
          : m.a === 'frost' ? 'proj_ice'
          : (m.a === 'slam' || m.a === 'burst') ? 'heavy'
          : (m.a === 'comet' || m.a === 'ram') ? 'dash'
          : 'whoosh';
        sfx(sfxKey);
        break;
      }
      case 'proj':
      case 'beam':
        sfx(e.k === 'heat' ? 'proj_heat' : e.k === 'ice' ? 'proj_ice' : 'proj_wave');
        break;
      case 'dash': sfx('dash'); break;
      case 'grab': sfx('whoosh'); break;
      case 'jump': sfx('jump'); break;
      case 'land': sfx('land'); break;
      case 'fall': case 'slam': sfx('fall'); break;
      case 'tp': sfx('thunder'); break;
      case 'ui_move': sfx('ui'); break;
      case 'ui_ok': sfx('ok'); break;
      case 'round': {
        const rKey = e.n >= 3 ? 'round3' : e.n === 2 ? 'round2' : 'round1';
        if (!announce(rKey)) sfx('round');
        break;
      }
      case 'fight':
        sfx('fight');
        announce('fight');
        break;
      case 'ko':
        sfx('ko');
        announce('ko');
        break;
      case 'timeout':
        sfx('ko');
        announce('timeout');
        break;
      case 'finish':
        sfx('finish');
        announce('finish');
        break;
      case 'finisher': sfx(e.ch ? 'whoosh' : 'charge'); break;
      case 'prop': sfx('prop_throw'); break;
      case 'prop_hit': {
        const k = e.k;
        const propSfx = {
          ac: 'prop_ac',
          scooter: 'prop_ac',
          brick: 'prop_brick',
          bench: 'prop_brick',
          barrel: 'prop_barrel',
          trashbin: 'prop_barrel',
          tank: 'prop_tank',
          hydrant: 'prop_tank',
        };
        sfx(propSfx[k] || 'heavy');
        break;
      }
      case 'match': {
        sfx('win');
        const winnerCh = S.F && S.F[e.w] ? S.F[e.w].ch : null;
        if (winnerCh === 0) announce('win_superman');
        else if (winnerCh === 1) announce('win_hancock');
        break;
      }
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

function stopFallbackLoop() {
  if (fallbackMusicTimer) { clearInterval(fallbackMusicTimer); fallbackMusicTimer = null; }
}

function startBgmSource() {
  if (!ac || !bgmBuffer || bgmSource) return;
  stopFallbackLoop();
  const src = ac.createBufferSource();
  src.buffer = bgmBuffer;
  src.loop = true;
  src.connect(bgmBus);
  src.start(ac.currentTime);
  bgmSource = src;
}

// Фоновий саундтрек арени: безшовний ACE-Step трек із процедурним fallback, доки файл декодується.
export function startMusic() {
  bgmWanted = true;
  if (!ac) return;
  preloadAssets();
  if (bgmBuffer) {
    startBgmSource();
    return;
  }
  if (fallbackMusicTimer) return;
  const bass = [55, 55, 82.4, 55, 73.4, 55, 98, 82.4];
  let step = 0;
  fallbackMusicTimer = setInterval(() => {
    if (muted || !ac || ac.state !== 'running' || bgmSource) return;
    const n = bass[step % bass.length];
    tone('triangle', n, n, 0.16, 0.14, 0, bgmBus);
    if (step % 2) noise(0.03, 0.05, 6000, 1, 0, 'bandpass', bgmBus);
    if (step % 8 === 4) noise(0.08, 0.10, 1800, 0.8, 0, 'bandpass', bgmBus);
    step++;
  }, 190);
}

export function stopMusic() {
  bgmWanted = false;
  stopFallbackLoop();
  if (bgmSource) {
    try { bgmSource.stop(); } catch { /* вже зупинено */ }
    bgmSource = null;
  }
}

export function audioStatus() {
  return {
    ready: !!ac,
    state: ac ? ac.state : 'uninitialized',
    muted,
    bgmLoaded: !!bgmBuffer,
    bgmPlaying: !!bgmSource,
    voicesLoaded: [...voiceBuffers.keys()].sort(),
    sfxLoaded: [...sfxBuffers.keys()].sort(),
  };
}
