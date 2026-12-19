import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { CHARS } from '../public/js/sim/data.js';
import { initAudio, setMuted, isMuted, sfx, announce, playEvents, startMusic, setMusicArena, stopMusic, audioStatus } from '../public/js/audio.js';

function isValidMp3(buf) {
  if (buf.length < 512) return false;
  // ID3v2 tag або MP3 sync word (0xFF 0xE0+)
  const isId3 = buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33;
  const isSync = buf[0] === 0xFF && (buf[1] & 0xE0) === 0xE0;
  return isId3 || isSync;
}

test('Саундтреки арен (ACE-Step 1.5) і 11 реплік українського диктора (StyleTTS2-uk) існують як валідні MP3', () => {
  for (const bgmName of ['bgm-rooftop.mp3', 'bgm-park.mp3']) {
    const bgmPath = path.resolve('public/audio', bgmName);
    assert.ok(fs.existsSync(bgmPath), `public/audio/${bgmName} має існувати`);
    const bgm = fs.readFileSync(bgmPath);
    assert.ok(bgm.length > 100_000, `${bgmName} має бути не порожнім`);
    assert.ok(isValidMp3(bgm), `${bgmName} має мати валідний MP3-заголовок`);
  }

  const expected = [
    'round1', 'round2', 'round3', 'fight',
    'ko', 'finish', 'win_superman', 'win_hancock', 'win_supergirl', 'win_mary', 'timeout',
  ];
  for (const name of expected) {
    const file = path.resolve('public/audio/announcer', `${name}.mp3`);
    assert.ok(fs.existsSync(file), `announcer/${name}.mp3 має існувати`);
    const buf = fs.readFileSync(file);
    assert.ok(isValidMp3(buf), `announcer/${name}.mp3 має бути валідним MP3`);
  }

  const expectedSfx = [
    'hit', 'heavy', 'grab', 'block', 'whoosh', 'dash', 'jump', 'land', 'fall',
    'proj_heat', 'proj_ice', 'proj_wave', 'sun', 'zap', 'thunder', 'beam', 'charge',
    'prop_throw', 'prop_ac', 'prop_brick', 'prop_barrel', 'prop_tank',
    'prop_bench', 'prop_trashbin', 'prop_hydrant', 'prop_scooter',
    'ko', 'ui', 'ok', 'round', 'fight', 'finish', 'win', 'star',
  ];
  for (const name of expectedSfx) {
    const file = path.resolve('public/audio/sfx', `${name}.mp3`);
    assert.ok(fs.existsSync(file), `sfx/${name}.mp3 має існувати`);
    const buf = fs.readFileSync(file);
    assert.ok(buf.length > 1024 && isValidMp3(buf), `sfx/${name}.mp3 має бути валідним MP3`);
  }
});

test('audio.js безпечно працює без DOM і обробляє всі ігрові події включно з prop_hit та диктором', () => {
  initAudio();
  setMuted(false);
  assert.equal(isMuted(), false);
  startMusic();
  assert.equal(audioStatus().ready, false);

  const S = {
    ph: 'fight',
    F: [{ ch: 0 }, { ch: 1 }, { ch: 2 }, { ch: 3 }],
    fin: { t: 0, by: 0, variant: 0 },
    ev: [
      { e: 'round', n: 1 },
      { e: 'round', n: 2 },
      { e: 'round', n: 3 },
      { e: 'fight' },
      { e: 'dash', i: 0 },
      { e: 'jump', i: 0 },
      { e: 'land', i: 0 },
      { e: 'move', i: 0, id: 'z_frost' },
      { e: 'move', i: 0, id: 'z_comet' },
      { e: 'move', i: 1, id: 'h_burst' },
      { e: 'move', i: 2, id: 'sg_wind' },
      { e: 'move', i: 2, id: 'sg_beam' },
      { e: 'move', i: 3, id: 'm_wall' },
      { e: 'move', i: 3, id: 'm_bolt' },
      { e: 'move', i: 3, id: 'm_parry' },
      { e: 'parry', i: 3 },
      { e: 'wall_bounce', i: 3 },
      { e: 'proj', i: 0, k: 'heat' },
      { e: 'proj', i: 0, k: 'ice' },
      { e: 'proj', i: 1, k: 'wave' },
      { e: 'proj', i: 2, k: 'wind' },
      { e: 'proj', i: 3, k: 'pull' },
      { e: 'prop', i: 0, k: 'ac' },
      { e: 'prop_hit', k: 'ac', x: 180, y: 20, dir: 1 },
      { e: 'prop_hit', k: 'brick', x: 200, y: 20, dir: 1 },
      { e: 'prop_hit', k: 'barrel', x: 300, y: 20, dir: -1 },
      { e: 'prop_hit', k: 'tank', x: 340, y: 20, dir: -1 },
      { e: 'prop_hit', k: 'bench', x: 142, y: 20, dir: 1 },
      { e: 'prop_hit', k: 'trashbin', x: 202, y: 20, dir: 1 },
      { e: 'prop_hit', k: 'hydrant', x: 362, y: 20, dir: -1 },
      { e: 'prop_hit', k: 'scooter', x: 422, y: 20, dir: -1 },
      { e: 'hit', i: 0, heavy: false, grab: true, ko: false },
      { e: 'hit', i: 1, heavy: true, grab: false, ko: false },
      { e: 'block', i: 0 },
      { e: 'ko', w: 0 },
      { e: 'timeout', w: 1 },
      { e: 'finish', w: 0 },
      { e: 'match', w: 0 },
      { e: 'match', w: 1 },
      { e: 'match', w: 2 },
      { e: 'match', w: 3 },
    ],
  };

  assert.doesNotThrow(() => playEvents(S, CHARS));
  assert.doesNotThrow(() => sfx('prop_tank'));
  assert.doesNotThrow(() => sfx('prop_hydrant'));
  assert.doesNotThrow(() => setMusicArena(1));
  assert.equal(audioStatus().bgmArena, 1);
  assert.doesNotThrow(() => playEvents({ ...S, arena: 0 }, CHARS));
  assert.equal(audioStatus().bgmArena, 0);
  assert.equal(announce('fight'), false);
  stopMusic();
});
