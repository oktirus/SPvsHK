// Сервер гри: роздає статику з ./public і тримає WebSocket-кімнати на двох гравців.
// Сервер повторює кроки симуляції з мережевих вводів, щоб самостійно підраховувати перемоги.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { INPUT_MASK, newSession, step } from './public/js/sim/core.js';

const APP_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(APP_DIR, 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav' };
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // без схожих символів
const RELAY = new Set(['i', 'h', 'ping', 'pong', 'go', 'd']);
const MAX_ROOMS = 500, MAX_MSG = 256, MAX_MSGS_PER_SEC = 400, MAX_PING_PER_SEC = 20;
const MAX_CONN = 2000, MAX_CONN_PER_IP = Number(process.env.MAX_CONN_PER_IP) || 64; // за тунелем/проксі всі гравці мають одну IP
const ROOM_TTL_MS = 15 * 60 * 1000, MAX_BUFFERED = 1 << 20;

function writeScore(file, total) {
  if (!file) return;
  const temporary = file + '.' + randomUUID() + '.tmp';
  try {
    fs.writeFileSync(temporary, JSON.stringify({ total }) + '\n', { flag: 'wx', mode: 0o600, flush: true });
    fs.renameSync(temporary, file);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
}

function readScore(file) {
  if (!file) return [0, 0];
  let text;
  try { text = fs.readFileSync(file, 'utf8'); }
  catch (error) {
    if (error.code !== 'ENOENT') throw error;
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    writeScore(file, [0, 0]);
    return [0, 0];
  }
  const { total } = JSON.parse(text);
  if (!Array.isArray(total) || total.length !== 2 || !total.every(n => Number.isSafeInteger(n) && n >= 0)) {
    throw new Error('Invalid online scoreboard file');
  }
  return total;
}

export function createServer({ scoreFile, antiSpeedhack = true } = {}) {
  const total = readScore(scoreFile);
  let scorePending = false;
  const scoreView = () => ({ total, pending: scorePending });
  const saveScore = () => {
    try {
      writeScore(scoreFile, total);
      scorePending = false;
    } catch (error) {
      scorePending = true;
      console.error('Could not save online score:', error.message);
    }
  };
  const server = http.createServer((req, res) => {
    let p;
    try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400); res.end(); return; }
    if (p.includes('\0')) { res.writeHead(400); res.end(); return; } // нуль-байт у шляху валив би fs.readFile
    if (p === '/api/score') {
      if (req.method !== 'GET') { res.writeHead(405, { Allow: 'GET' }); res.end(); return; }
      res.writeHead(200, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      res.end(JSON.stringify(scoreView()));
      return;
    }
    if (p === '/') p = '/index.html';
    const file = path.normalize(path.join(ROOT, p));
    if (file !== ROOT && !file.startsWith(ROOT + path.sep)) { res.writeHead(403); res.end(); return; }
    try {
      fs.readFile(file, (err, data) => {
        if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('404'); return; }
        const etag = '"' + createHash('sha256').update(data).digest('hex').slice(0, 16) + '"';
        const headers = { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'ETag': etag, 'X-Content-Type-Options': 'nosniff' };
        if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); res.end(); return; }
        res.writeHead(200, headers);
        res.end(data);
      });
    } catch { res.writeHead(400); res.end(); }
  });

  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: MAX_MSG });
  const rooms = new Map(); // code → { host, guest }
  const send = (ws, m) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); };
  const broadcastScore = () => {
    for (const room of rooms.values()) {
      if (!room.guest) continue;
      const message = { t: 'score', ...scoreView(), room: room.score };
      send(room.host, message);
      send(room.guest, message);
    }
  };

  function scoreInput(room, player, { f, b }) {
    const { game, inputs } = room;
    if (!Number.isSafeInteger(f) || !Number.isInteger(b) || f < game.f || f >= game.f + 600 || inputs[player].has(f)) return;
    // N-5: не зараховувати кадри, що випереджають реальний час більш ніж на 3 с (анти-фарм)
    const now = Date.now();
    if (!room.startedAt) room.startedAt = now;
    if (antiSpeedhack) {
      const maxExpectedFrame = ((now - room.startedAt) / 1000) * 60 + 180;
      if (game.f > maxExpectedFrame) room.speedhack = true;
    }
    inputs[player].set(f, b & INPUT_MASK);
    while (inputs.every(queue => queue.has(game.f))) {
      const frame = game.f;
      step(game, inputs[0].get(frame), inputs[1].get(frame));
      for (const queue of inputs) queue.delete(frame);
      const match = game.ev.find(event => event.e === 'match' && event.w >= 0);
      if (match && !room.speedhack) {
        // Командний онлайн-рахунок [Криптон, Хенкок]: ch 0/2 (Супермен/Супергьорл) → 0, ch 1/3 (Хенкок/Мері) → 1.
        const hero = game.F[match.w].ch % 2;
        room.score[hero]++;
        total[hero]++;
        saveScore();
        broadcastScore();
      }
    }
  }
  const newCode = () => {
    for (let n = 0; n < 50; n++) {
      let c = ''; for (let i = 0; i < 5; i++) c += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
      if (!rooms.has(c)) return c;
    }
    return null;
  };
  const leave = (ws) => {
    const code = ws.room; if (!code) return;
    ws.room = null;
    const room = rooms.get(code); if (!room) return;
    const peer = room.host === ws ? room.guest : room.host;
    rooms.delete(code);
    if (peer) { peer.room = null; peer.peer = null; send(peer, { t: 'left' }); }
    ws.peer = null;
  };

  const perIp = new Map(); // IP → кількість відкритих сокетів
  const onMessage = (ws, raw, isBinary) => {
      if (isBinary) return;
      const now = Date.now();
      if (now - ws.windowStart > 1000) { ws.windowStart = now; ws.count = 0; ws.pingCount = 0; }
      if (++ws.count > MAX_MSGS_PER_SEC) { ws.close(1008, 'rate'); return; }
      const text = raw.toString();
      let m; try { m = JSON.parse(text); } catch { return; }
      if (!m || typeof m !== 'object') return;
      // у грі пересилаємо суперникові лише ігрові повідомлення (вводи, хеші, пінг, старт)
      if (ws.peer) {
        if (m.t === 'leave') { leave(ws); return; }
        if (!RELAY.has(m.t) || ws.peer.readyState !== 1) return;
        if (m.t === 'd' && rooms.get(ws.room)?.host !== ws) return; // N-4: лише хост пропонує зміну delay між раундами
        if (m.t === 'ping' && ++ws.pingCount > MAX_PING_PER_SEC) return; // не даємо вибити чесного суперника потоком ping
        if (ws.peer.bufferedAmount > MAX_BUFFERED) { ws.peer.terminate(); return; } // суперник не читає — не копимо пам'ять
        ws.peer.send(text);
        if (m.t === 'i') {
          const room = rooms.get(ws.room);
          scoreInput(room, room.host === ws ? 0 : 1, m);
        }
        return;
      }
      if (m.t === 'create') {
        leave(ws);
        if (rooms.size >= MAX_ROOMS) { send(ws, { t: 'error', msg: 'Сервер переповнений, спробуйте пізніше' }); return; }
        const code = newCode(); if (!code) { send(ws, { t: 'error', msg: 'Не вдалося створити кімнату' }); return; }
        rooms.set(code, { host: ws, guest: null, at: Date.now() }); ws.room = code;
        send(ws, { t: 'created', code });
      } else if (m.t === 'join') {
        if (typeof m.code !== 'string') return;
        const code = m.code.toUpperCase().trim();
        const room = rooms.get(code);
        if (!room || room.guest || room.host === ws) { send(ws, { t: 'error', msg: room ? 'Кімната вже зайнята' : 'Кімнату не знайдено' }); return; }
        leave(ws);
        room.guest = ws; ws.room = code; ws.peer = room.host; room.host.peer = ws;
        room.game = newSession();
        room.inputs = [new Map(), new Map()];
        room.score = [0, 0];
        const id = randomUUID();
        const score = { ...scoreView(), room: room.score };
        send(room.host, { t: 'start', idx: 0, id, score });
        send(ws, { t: 'start', idx: 1, id, score });
      } else if (m.t === 'leave') leave(ws);
  };

  wss.on('connection', (ws, req) => {
    // Обробник помилок ОБОВ'ЯЗКОВО до перевірок лімітів: відхилений сокет із завеликим кадром не має валити процес!
    ws.on('error', () => {});
    const ip = req.socket.remoteAddress || '?', n = (perIp.get(ip) || 0) + 1;
    if (wss.clients.size > MAX_CONN || n > MAX_CONN_PER_IP) { ws.close(1013, 'busy'); return; }
    perIp.set(ip, n);
    ws.room = null; ws.peer = null; ws.alive = true; ws.count = 0; ws.pingCount = 0; ws.windowStart = Date.now();
    ws.on('pong', () => { ws.alive = true; });
    // жодне повідомлення клієнта не має валити процес
    ws.on('message', (raw, isBinary) => { try { onMessage(ws, raw, isBinary); } catch { ws.close(1008, 'bad message'); } });
    ws.on('close', () => { leave(ws); const k = perIp.get(ip) - 1; if (k > 0) perIp.set(ip, k); else perIp.delete(ip); });
  });

  const beat = setInterval(() => {
    if (scorePending) {
      saveScore();
      if (!scorePending) broadcastScore();
    }
    for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); }
    // кімнати, де так і не з'явився суперник, не живуть вічно
    const now = Date.now();
    for (const [code, room] of rooms) if (!room.guest && now - room.at > ROOM_TTL_MS) { send(room.host, { t: 'error', msg: 'Кімната закрита: суперник не прийшов' }); room.host.room = null; rooms.delete(code); }
  }, 20000);
  beat.unref();
  server.on('close', () => { clearInterval(beat); wss.close(); });
  server.rooms = rooms; server.wss = wss;
  return server;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number(process.env.PORT) || 8080;
  const scoreDir = process.env.STATE_DIRECTORY || path.join(APP_DIR, '.state');
  const scoreFile = process.env.SVH_SCORE_FILE || path.join(scoreDir, 'online-score.json');
  createServer({ scoreFile }).listen(port, process.env.HOST, () => console.log(`Дахи над портом: http://localhost:${port}`));
}
