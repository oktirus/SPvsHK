// Детермінований lockstep для двох гравців. Мережею ходять лише вводи та контрольні хеші.
// Кожен клієнт призначає свій ввід на кадр «зараз + delay» і надсилає його; симуляція робить крок,
// щойно є вводи обох гравців для цього кадру. Стан у обох ідентичний, бо симуляція детермінована.
import { INPUT_MASK } from '../sim/core.js';

export const HASH_EVERY = 30;

export class Lockstep {
  // opts: { me, delay, send(msg), S, step(S,a,b), hash(S), onStep(S), onDesync(frame) }
  constructor(opts) {
    Object.assign(this, opts);
    this.inp = [new Map(), new Map()];
    this.simF = 0; this.localF = 0; this.stall = 0; this.desync = false; this.peerMax = -1;
    this.myHash = new Map(); this.peerHash = new Map();
    this.pendingDelay = null;
  }

  start() {
    // перші delay кадрів — порожній ввід, щоб суперник не чекав
    for (let f = 0; f < this.delay; f++) { this.inp[this.me].set(f, 0); this.send({ t: 'i', f, b: 0 }); }
    this.localF = this.delay;
  }

  // N-4: узгоджене перемикання затримки вводу між раундами без порушення детермінізму
  proposeDelay(targetFrame, newDelay) {
    const d = Math.max(3, Math.min(10, Math.round(newDelay)));
    if (!Number.isInteger(targetFrame) || targetFrame <= this.simF + 2 || d === this.delay) return false;
    this.pendingDelay = { f: targetFrame, d };
    return true;
  }

  // Викликається рівно раз на тік 60 Гц. Повертає кількість виконаних кроків симуляції.
  tick(bits) {
    if (this.desync) return 0;
    if (this.pendingDelay && this.simF >= this.pendingDelay.f) {
      this.delay = this.pendingDelay.d;
      this.pendingDelay = null;
    }
    // Якщо суперник уже надіслав ввід для кадрів, які ми ще не семплювали, — ми відстали (підвисання, фонова вкладка).
    // Тоді семплюємо до 3 кадрів за тік, щоб наздогнати: інакше суперник назавжди лишився б із зайвою затримкою вводу.
    let samples = this.peerMax >= this.localF ? 3 : 1;
    while (samples-- > 0 && this.localF - this.simF < this.delay + 10) {
      this.inp[this.me].set(this.localF, bits & INPUT_MASK);
      this.send({ t: 'i', f: this.localF, b: bits & INPUT_MASK });
      this.localF++;
    }
    let n = 0;
    // звичайний темп — 1 крок за тік; якщо відстали (накопичився запас вводів) — наздоганяємо до 4
    while (n < 4 && !this.desync && this.inp[0].has(this.simF) && this.inp[1].has(this.simF) && (n < 1 || this.localF - this.simF > this.delay)) {
      const a = this.inp[0].get(this.simF), b = this.inp[1].get(this.simF);
      this.inp[0].delete(this.simF); this.inp[1].delete(this.simF);
      this.step(this.S, a, b);
      if (this.onStep) this.onStep(this.S);
      if (this.simF % HASH_EVERY === 0) {
        const h = this.hash(this.S);
        this.send({ t: 'h', f: this.simF, h });
        this.myHash.set(this.simF, h); this.compare(this.simF);
      }
      this.simF++; n++;
    }
    this.stall = n ? 0 : this.stall + 1;
    return n;
  }

  compare(f) {
    if (!this.myHash.has(f) || !this.peerHash.has(f)) return;
    const ok = this.myHash.get(f) === this.peerHash.get(f);
    this.myHash.delete(f); this.peerHash.delete(f);
    if (!ok && !this.desync) { this.desync = true; if (this.onDesync) this.onDesync(f); }
  }

  // Повідомлення від суперника. Усе перевіряємо: дані приходять із мережі.
  recv(m) {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'i' && Number.isInteger(m.f) && Number.isInteger(m.b)) {
      if (m.f >= this.simF && m.f < this.simF + 600 && !this.inp[1 - this.me].has(m.f)) {
        this.inp[1 - this.me].set(m.f, m.b & INPUT_MASK);
        if (m.f > this.peerMax) this.peerMax = m.f;
      }
    } else if (m.t === 'h' && Number.isInteger(m.f) && Number.isInteger(m.h)) {
      if (m.f >= this.simF - 600 && m.f < this.simF + 600 && m.f % HASH_EVERY === 0) {
        this.peerHash.set(m.f, m.h); this.compare(m.f);
        if (this.peerHash.size > 64) this.peerHash.delete(this.peerHash.keys().next().value); // не накопичуємо чужі хеші безмежно
      }
    } else if (m.t === 'd' && Number.isInteger(m.f) && Number.isInteger(m.d)) {
      if (m.f >= this.simF + 2 && m.f < this.simF + 600 && m.d >= 3 && m.d <= 10) {
        this.pendingDelay = { f: m.f, d: m.d };
      }
    }
  }
}
