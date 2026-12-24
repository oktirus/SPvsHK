import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { newSession, step, hashState, BTN, INPUT_MASK } from '../public/js/sim/core.js';
import { ROSTER } from '../public/js/sim/data.js';
import { Lockstep } from '../public/js/net/lockstep.js';
import { createServer } from '../server.js';

function lcg(seed) { let s = seed >>> 0; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; }
function player(seed) {
  const r = lcg(seed); let cur = 0, left = 0;
  return () => {
    if (left-- <= 0) {
      left = 1 + Math.floor(r() * 8); cur = 0;
      if (r() < 0.7) cur |= [BTN.L, BTN.R, BTN.U, BTN.D, BTN.D | BTN.R][Math.floor(r() * 5)];
      if (r() < 0.6) cur |= [BTN.P, BTN.K, BTN.H, BTN.B][Math.floor(r() * 4)];
    }
    return cur;
  };
}

// Два клієнти lockstep, з'єднані «мережею» із затримкою та джитером (у тіках). Порядок доставки зберігається, як у TCP.
function simulate({ ticks, delay, latency, jitter, seed, stallA = () => false, corrupt = null }) {
  const r = lcg(seed), wire = [[], []]; // wire[i] — повідомлення до клієнта i
  let now = 0;
  const hashes = [[], []], desync = [null, null];
  const mk = (me) => {
    let lastDue = 0;
    return new Lockstep({
      me, delay, S: newSession(), step, hash: hashState,
      send: (m) => { const due = Math.max(lastDue, now + latency + Math.floor(r() * (jitter + 1))); lastDue = due; wire[1 - me].push({ due, m: JSON.parse(JSON.stringify(m)) }); },
      onStep: (S) => { hashes[me].push(hashState(S)); },
      onDesync: (f) => { desync[me] = f; },
    });
  };
  const A = mk(0), B = mk(1), pa = player(seed + 1), pb = player(seed + 2);
  A.start(); B.start();
  for (now = 0; now < ticks; now++) {
    for (const [i, c] of [[0, A], [1, B]]) {
      while (wire[i].length && wire[i][0].due <= now) { const { m } = wire[i].shift(); if (corrupt) corrupt(i, m, c); c.recv(m); }
    }
    if (!stallA(now)) A.tick(pa());
    B.tick(pb());
  }
  return { A, B, hashes, desync };
}

test('lockstep: обидва клієнти отримують ідентичний стан за різних затримок і джитера', () => {
  for (const cfg of [{ delay: 3, latency: 1, jitter: 0 }, { delay: 3, latency: 2, jitter: 3 }, { delay: 5, latency: 6, jitter: 5 }, { delay: 8, latency: 12, jitter: 9 }]) {
    const { A, B, hashes, desync } = simulate({ ticks: 9000, seed: 5, ...cfg });
    const n = Math.min(hashes[0].length, hashes[1].length);
    assert.ok(n > 7000, `симуляція майже не просунулась: ${n} кадрів (${JSON.stringify(cfg)})`);
    for (let i = 0; i < n; i++) if (hashes[0][i] !== hashes[1][i]) assert.fail(`розбіжність на кадрі ${i} (${JSON.stringify(cfg)})`);
    assert.equal(desync[0], null); assert.equal(desync[1], null);
    assert.ok(Math.abs(A.simF - B.simF) <= cfg.delay + cfg.latency + cfg.jitter + 12);
    assert.ok(A.S.F || A.S.ph === 'select');
  }
});

test('lockstep: зависання одного клієнта не ламає синхронізацію, другий чекає і наздоганяє', () => {
  const { A, B, hashes, desync } = simulate({ ticks: 6000, seed: 9, delay: 4, latency: 3, jitter: 2, stallA: (t) => (t > 1000 && t < 1400) || (t > 3000 && t < 3050) });
  const n = Math.min(hashes[0].length, hashes[1].length);
  assert.ok(n > 5000, `кадрів: ${n}`);
  for (let i = 0; i < n; i++) assert.equal(hashes[0][i], hashes[1][i], `кадр ${i}`);
  assert.equal(desync[0], null); assert.equal(desync[1], null);
  assert.ok(B.inp[1].size < 40, 'буфер вводів не має рости безмежно');
  assert.ok(Math.abs(A.simF - B.simF) < 30);
  // після підвисання затримка вводу в обох повертається до призначеної, а не лишається збільшеною назавжди
  assert.ok(A.localF - A.simF <= 4 + 1, `затримка вводу A: ${A.localF - A.simF} кадрів`);
  assert.ok(B.localF - B.simF <= 4 + 1, `затримка вводу B: ${B.localF - B.simF} кадрів`);
});

test('lockstep: підмінений ввід виявляється як розсинхронізація', () => {
  let done = false;
  const { desync } = simulate({
    ticks: 4000, seed: 3, delay: 3, latency: 2, jitter: 1,
    corrupt: (i, m, c) => { if (!done && i === 1 && m.t === 'i' && m.f === 900) { done = true; m.b ^= BTN.P | BTN.R; } },
  });
  assert.ok(done);
  assert.ok(desync[0] !== null || desync[1] !== null, 'розсинхронізацію мало бути виявлено');
});

test('lockstep: N-4 динамічне переузгодження delay між раундами не порушує синхронізацію', () => {
  const wire = [[], []];
  const hashes = [[], []], desync = [null, null];
  let now = 0;
  const mk = (me) => new Lockstep({
    me, delay: 4, S: newSession(), step, hash: hashState,
    send: (m) => wire[1 - me].push({ due: now + 1, m: JSON.parse(JSON.stringify(m)) }),
    onStep: (S) => hashes[me].push(hashState(S)),
    onDesync: (f) => { desync[me] = f; },
  });
  const A = mk(0), B = mk(1);
  A.start(); B.start();
  let switched = false;
  for (now = 0; now < 1200; now++) {
    for (const [i, c] of [[0, A], [1, B]]) {
      while (wire[i].length && wire[i][0].due <= now) c.recv(wire[i].shift().m);
    }
    if (!switched && now === 400) {
      switched = true;
      const f = A.simF + 24;
      assert.equal(A.proposeDelay(f, 7), true);
      A.send({ t: 'd', f, d: 7 });
    }
    A.tick(now % 7 === 0 ? BTN.R : 0);
    B.tick(now % 9 === 0 ? BTN.P : 0);
  }
  assert.equal(A.delay, 7);
  assert.equal(B.delay, 7);
  // Некоректні повідомлення зміни delay ігноруються
  B.recv({ t: 'd', f: B.simF - 1, d: 9 });
  B.recv({ t: 'd', f: B.simF + 20, d: 99 });
  assert.equal(B.pendingDelay, null);
  const n = Math.min(hashes[0].length, hashes[1].length);
  assert.ok(n > 1000, `кадрів: ${n}`);
  for (let i = 0; i < n; i++) assert.equal(hashes[0][i], hashes[1][i], `кадр ${i}`);
  assert.equal(desync[0], null); assert.equal(desync[1], null);
});

test('lockstep: сміття з мережі ігнорується', () => {
  const L = new Lockstep({ me: 0, delay: 3, S: newSession(), step, hash: hashState, send: () => {} });
  L.start();
  for (const m of [null, 5, 'x', {}, { t: 'i' }, { t: 'i', f: -5, b: 1 }, { t: 'i', f: 1e9, b: 1 }, { t: 'i', f: 2.5, b: 1 }, { t: 'i', f: 3, b: 'P' }, { t: 'h', f: 'a', h: 1 }, { t: 'zzz' }]) L.recv(m);
  assert.equal(L.inp[1].size, 0);
  L.recv({ t: 'i', f: 0, b: 4095 });
  assert.equal(L.inp[1].get(0), INPUT_MASK, 'ввід обрізається до дозволених кнопок');
  L.recv({ t: 'i', f: 0, b: 1 });
  assert.equal(L.inp[1].get(0), INPUT_MASK, 'повторний ввід на той самий кадр не перезаписує перший');
});

// ---------- справжній сервер + WebSocket ----------
function client(port) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`), q = [], waiters = [];
    ws.on('message', (d) => { const m = JSON.parse(d.toString()); const w = waiters.shift(); if (w) w(m); else q.push(m); });
    ws.on('open', () => resolve({ ws, send: (m) => ws.send(JSON.stringify(m)), next: () => (q.length ? Promise.resolve(q.shift()) : new Promise((r) => waiters.push(r))), q }));
    ws.on('error', reject);
  });
}

test('сервер: кімната, приєднання, пересилання, вихід суперника, помилки', async () => {
  const server = createServer();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  try {
    const page = await fetch(`http://127.0.0.1:${port}/`);
    assert.equal(page.status, 200); assert.match(await page.text(), /Дахи над портом/);
    assert.equal((await fetch(`http://127.0.0.1:${port}/js/sim/core.js`)).status, 200);
    assert.equal((await fetch(`http://127.0.0.1:${port}/..%2Fserver.js`)).status, 403, 'вихід за межі public має бути заборонений');
    assert.equal((await fetch(`http://127.0.0.1:${port}/nema-takoho.js`)).status, 404);
    assert.notEqual((await fetch(`http://127.0.0.1:${port}/%2e%2e/%2e%2e/package.json`)).status, 200);
    assert.equal((await fetch(`http://127.0.0.1:${port}/%00`)).status, 400, 'нуль-байт у шляху не має валити сервер');
    assert.equal((await fetch(`http://127.0.0.1:${port}/js/main.js%00.png`)).status, 400);
    assert.equal((await fetch(`http://127.0.0.1:${port}/`)).status, 200, 'сервер живий після поганих запитів');

    const a = await client(port), b = await client(port), c = await client(port);
    // сміття не має валити сервер
    for (const bad of [{ t: 'join', code: { toString: 1, valueOf: 1 } }, { t: 'join' }, { t: 'join', code: 5 }, { t: 'leave' }, [], 7, null]) b.send(bad);
    b.ws.send('не json');
    b.send({ t: 'join', code: 'ZZZZZ' });
    assert.equal((await b.next()).t, 'error', 'сервер живий і відповідає після сміття');
    a.send({ t: 'create' });
    const created = await a.next();
    assert.equal(created.t, 'created'); assert.match(created.code, /^[A-Z2-9]{5}$/);
    b.send({ t: 'join', code: created.code.toLowerCase() });
    const start = await a.next();
    assert.match(start.id, /^[0-9a-f-]{36}$/);
    assert.deepEqual(start, { t: 'start', idx: 0, id: start.id, score: { total: [0, 0], pending: false, room: [0, 0] } });
    assert.deepEqual(await b.next(), { ...start, idx: 1 });
    c.send({ t: 'join', code: created.code });
    assert.equal((await c.next()).t, 'error', 'третій гравець не може зайти в зайняту кімнату');
    // суперникові пересилаються лише ігрові повідомлення: підроблені службові — ні
    for (const forged of [{ t: 'left' }, { t: 'start', idx: 0 }, { t: 'error', msg: 'x' }, { t: 'created', code: 'AAAAA' }, { t: 'score', total: [42, 42] }]) a.send(forged);
    a.send({ t: 'i', f: 7, b: 17 });
    assert.deepEqual(await b.next(), { t: 'i', f: 7, b: 17 });
    b.send({ t: 'h', f: 30, h: 123 });
    assert.deepEqual(await a.next(), { t: 'h', f: 30, h: 123 });
    b.ws.close();
    assert.deepEqual(await a.next(), { t: 'left' });
    assert.equal(server.rooms.size, 0);
    a.ws.close(); c.ws.close();
  } finally {
    for (const c of server.wss.clients) c.terminate();
    server.closeAllConnections?.();
    await new Promise((r) => server.close(r));
  }
});

test('сервер: ETag 304 (N-3), ліміт ping (N-2) і відхилений сокет із великим кадром не валить процес (N-1)', async () => {
  const server = createServer();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const opened = [];
  try {
    // N-3: ETag + 304 Not Modified
    const r1 = await fetch(`http://127.0.0.1:${port}/js/sim/core.js`);
    assert.equal(r1.status, 200);
    const etag = r1.headers.get('etag');
    assert.ok(etag, 'ETag має бути встановлений');
    const r2 = await fetch(`http://127.0.0.1:${port}/js/sim/core.js`, { headers: { 'If-None-Match': etag } });
    assert.equal(r2.status, 304);

    // N-2: ліміт пересилання ping <= 20/с
    const a = await client(port), b = await client(port);
    opened.push(a.ws, b.ws);
    a.send({ t: 'create' });
    b.send({ t: 'join', code: (await a.next()).code });
    await a.next(); await b.next();
    let gotPings = 0;
    b.ws.on('message', (d) => { if (JSON.parse(d.toString()).t === 'ping') gotPings++; });
    for (let i = 0; i < 60; i++) a.send({ t: 'ping', ts: i });
    await new Promise((r) => setTimeout(r, 150));
    assert.ok(gotPings <= 20, `очікувано <= 20 ping/с, отримано ${gotPings}`);

    // N-1: забиваємо ліміт MAX_CONN_PER_IP=64 і шлемо завеликий кадр на 65-й сокет
    const extras = await Promise.all(Array.from({ length: 63 }, () => new Promise((res) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
      ws.on('error', () => {});
      ws.on('open', () => res(ws));
      ws.on('close', () => res(ws));
    })));
    opened.push(...extras);
    await new Promise((res) => {
      const bad = new WebSocket(`ws://127.0.0.1:${port}/ws`);
      bad.on('error', () => {});
      bad.on('open', () => { try { bad.send('x'.repeat(1024)); } catch {} });
      bad.on('close', () => res());
      setTimeout(res, 500);
    });
    // Сервер має лишитись живим і відповідати!
    assert.equal((await fetch(`http://127.0.0.1:${port}/api/score`)).status, 200);
  } finally {
    for (const ws of opened) { try { ws.terminate(); } catch {} }
    for (const c of server.wss.clients) c.terminate();
    server.closeAllConnections?.();
    await new Promise((r) => server.close(r));
  }
});

test('серверний рахунок спільний для кімнат і зберігається після перезапуску', { timeout: 25000 }, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'svh-score-'));
  const scoreFile = join(dir, 'online-score.json');
  let server;
  const boot = async () => {
    server = createServer({ scoreFile, antiSpeedhack: false });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    return server.address().port;
  };
  const stop = async () => {
    for (const ws of server.wss.clients) ws.terminate();
    server.closeAllConnections?.();
    await new Promise(resolve => server.close(resolve));
    server = null;
  };
  const fetchScore = async port => {
    const response = await fetch(`http://127.0.0.1:${port}/api/score`);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return response.json();
  };
  async function play(port, winner, total) {
    const clients = await Promise.all([client(port), client(port)]);
    const [a,b] = clients;
    a.send({ t: 'create' });
    b.send({ t: 'join', code: (await a.next()).code });
    await Promise.all(clients.map(c => c.next()));
    const game = newSession();
    let notices;
    try {
      notices = clients.map(c => new Promise(resolve => {
        c.ws.on('message', data => {
          const message = JSON.parse(data);
          if (message.t === 'score') resolve(message);
        });
      }));
      for (let f = 0; game.ph !== 'matchEnd'; f++) {
        assert.ok(f < 2200, 'сценарій має завершити матч');
        const bits = [0, 0];
        if ((f === 1 || f === 3) && ROSTER.length > 3) bits[1] = BTN.R; // Мері Ембрі (сторона Лос-Анджелеса, ch % 2 === 1)
        if (f === 5) bits.fill(BTN.P);
        if (game.ph === 'fight') {
          const [fighter, rival] = [game.F[winner], game.F[1 - winner]];
          bits[winner] = Math.abs(fighter.x - rival.x) > 22
            ? (fighter.x < rival.x ? BTN.R : BTN.L) : (f % 2 ? BTN.H : 0);
        }
        if (game.ph === 'finish' && f % 2) bits[winner] = BTN.FIN_H;
        step(game, ...bits);
        for (const [i,c] of clients.entries()) c.send({ t: 'i', f, b: bits[i] });
        if (f % 320 === 319 && game.ph !== 'matchEnd') await new Promise(resolve => setTimeout(resolve, 1050));
      }
      assert.equal(game.win, winner);
      const room = winner === 0 ? [1, 0] : [0, 1];
      for (const message of await Promise.all(notices)) assert.deepEqual(message, { t: 'score', total, pending: false, room });
      // Повтор вводу фінального кадру не повторює нарахування.
      for (const c of clients) c.send({ t: 'i', f: game.f - 1, b: 0 });
    } finally {
      await Promise.all(clients.map(c => new Promise(resolve => { c.ws.once('close', resolve); c.ws.close(); })));
    }
    assert.deepEqual(await fetchScore(port), { total, pending: false });
    assert.deepEqual(JSON.parse(await readFile(scoreFile, 'utf8')), { total });
  }
  try {
    let port = await boot();
    assert.deepEqual(await fetchScore(port), { total: [0, 0], pending: false });
    await play(port, 0, [1, 0]);
    await stop();
    port = await boot();
    assert.deepEqual(await fetchScore(port), { total: [1, 0], pending: false });
    await play(port, 1, [1, 1]);
  } finally {
    if (server) await stop();
    await rm(scoreFile, { force: true });
    await rmdir(dir);
  }
});

test('сервер: N-5 анти-спідхак не нараховує рахунок за прискорені кадри', { timeout: 15000 }, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'svh-n5-'));
  const scoreFile = join(dir, 'score.json');
  const server = createServer({ scoreFile, antiSpeedhack: true });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  try {
    const clients = await Promise.all([client(port), client(port)]);
    const [a, b] = clients;
    a.send({ t: 'create' });
    b.send({ t: 'join', code: (await a.next()).code });
    await Promise.all(clients.map((c) => c.next()));
    const game = newSession();
    for (let f = 0; game.ph !== 'matchEnd'; f++) {
      assert.ok(f < 2200, 'сценарій має завершити матч');
      const bits = [0, 0];
      if (f === 5) bits.fill(BTN.P);
      if (game.ph === 'fight') {
        const [fighter, rival] = [game.F[0], game.F[1]];
        bits[0] = Math.abs(fighter.x - rival.x) > 22
          ? (fighter.x < rival.x ? BTN.R : BTN.L) : (f % 2 ? BTN.H : 0);
      }
      if (game.ph === 'finish' && f % 2) bits[0] = BTN.FIN_H;
      step(game, ...bits);
      for (const [i, c] of clients.entries()) c.send({ t: 'i', f, b: bits[i] });
    }
    await new Promise((r) => setTimeout(r, 120));
    const score = await (await fetch(`http://127.0.0.1:${port}/api/score`)).json();
    assert.deepEqual(score.total, [0, 0], 'прискорений матч не має збільшувати онлайн-рахунок');
    for (const c of clients) c.ws.close();
  } finally {
    for (const c of server.wss.clients) c.terminate();
    server.closeAllConnections?.();
    await new Promise((r) => server.close(r));
    await rm(scoreFile, { force: true });
    await rmdir(dir);
  }
});

test('сервер + lockstep: повний онлайн-матч через справжні сокети лишається синхронним', async () => {
  const server = createServer();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  try {
    const a = await client(port), b = await client(port);
    a.send({ t: 'create' });
    const { code } = await a.next();
    b.send({ t: 'join', code });
    await a.next(); await b.next();
    const hashes = [[], []]; let desync = null;
    const mk = (me, c) => new Lockstep({ me, delay: 3, S: newSession(), step, hash: hashState, send: c.send, onStep: (S) => hashes[me].push(hashState(S)), onDesync: (f) => { desync = f; } });
    const A = mk(0, a), B = mk(1, b);
    a.ws.removeAllListeners('message'); b.ws.removeAllListeners('message');
    a.ws.on('message', (d) => A.recv(JSON.parse(d.toString())));
    b.ws.on('message', (d) => B.recv(JSON.parse(d.toString())));
    A.start(); B.start();
    const pa = player(21), pb = player(22);
    for (let t = 0; t < 1500; t++) {
      A.tick(pa()); B.tick(pb());
      if (t % 4 === 0) await new Promise((r) => setImmediate(r)); // даємо сокетам доставити пакети
    }
    await new Promise((r) => setTimeout(r, 100));
    const n = Math.min(hashes[0].length, hashes[1].length);
    assert.ok(n > 300, `кадрів: ${n}`);
    for (let i = 0; i < n; i++) assert.equal(hashes[0][i], hashes[1][i], `кадр ${i}`);
    assert.equal(desync, null);
    a.ws.close(); b.ws.close();
  } finally {
    for (const c of server.wss.clients) c.terminate();
    server.closeAllConnections?.();
    await new Promise((r) => server.close(r));
  }
});
