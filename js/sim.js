// ゲームのシミュレーション本体。描画やDOMには触らないので、Nodeだけでも動く。
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const hyp = (x, y) => Math.sqrt(x * x + y * y);
const dist = (a, b) => hyp(a.x - b.x, a.y - b.y);
const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const pick = a => a[Math.random() * a.length | 0];
const inRect = (x, y, q, m = 0) => x > q.x - m && x < q.x + q.w + m && y > q.y - m && y < q.y + q.h + m;

// 光線(始点x,y 単位方向dx,dy)と矩形/円/線分の交差距離。当たらなければ Infinity
function rayRect(x, y, dx, dy, q, m = 0) {
  let t0 = 0, t1 = Infinity;
  for (const [p, d, a, b] of [[x, dx, q.x - m, q.x + q.w + m], [y, dy, q.y - m, q.y + q.h + m]]) {
    if (Math.abs(d) < 1e-9) { if (p < a || p > b) return Infinity; continue; }
    let u = (a - p) / d, v = (b - p) / d; if (u > v) [u, v] = [v, u];
    t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 > t1) return Infinity;
  }
  return t0;
}
function rayCircle(x, y, dx, dy, cx, cy, r, exit) {
  const ox = cx - x, oy = cy - y, b = ox * dx + oy * dy, d2 = ox * ox + oy * oy - b * b;
  if (d2 > r * r) return Infinity;
  const h = Math.sqrt(r * r - d2);
  if (b - h >= 0) return b - h;
  if (b + h < 0) return Infinity;
  return exit ? b + h : 0;
}
function raySeg(x, y, dx, dy, a) {
  const sx = a.x2 - a.x1, sy = a.y2 - a.y1, den = dx * sy - dy * sx;
  if (Math.abs(den) < 1e-9) return Infinity;
  const t = ((a.x1 - x) * sy - (a.y1 - y) * sx) / den, u = ((a.x1 - x) * dy - (a.y1 - y) * dx) / den;
  return t >= 0 && u >= 0 && u <= 1 ? t : Infinity;
}

const CELL = 30;
class World {
  constructor(id) {
    const m = this.map = MAPS[id]; this.id = id; this.w = m.w; this.h = m.h;
    const R = ([x, y, w, h, k]) => ({ x, y, w, h, k });
    const rot = ([x, y, w, h, k]) => [m.w - x - w, m.h - y - h, w, h, k];
    const all = m.walls.map(R);
    if (m.sym) for (const q of m.walls) {
      const s = rot(q); if (s[0] === q[0] && s[1] === q[1]) continue; all.push(R(s));
    }
    this.walls = all;
    this.high = all.filter(q => q.k === 'h'); this.solid = all.filter(q => q.k !== 'w'); this.water = all.filter(q => q.k === 'w');
    const pk = m.sym ? [...m.packs, ...m.packs.map(([x, y, b]) => [m.w - x, m.h - y, b])] : m.packs;
    this.packs = pk.map(([x, y, big]) => ({ x, y, big: !!big, t: 0 }));
    if (m.path) {
      this.segs = []; let L = 0;
      for (let i = 1; i < m.path.length; i++) {
        const [a, b] = m.path[i - 1], [c, d] = m.path[i], l = hyp(c - a, d - b);
        this.segs.push({ a, b, dx: (c - a) / l, dy: (d - b) / l, l, s: L }); L += l;
      }
      this.len = L;
    }
    this.gw = Math.ceil(m.w / CELL); this.gh = Math.ceil(m.h / CELL);
    this.grid = new Uint8Array(this.gw * this.gh);
    for (let j = 0; j < this.gh; j++) for (let i = 0; i < this.gw; i++) {
      const x = (i + .5) * CELL, y = (j + .5) * CELL;
      if (x < 30 || y < 30 || x > m.w - 30 || y > m.h - 30 || all.some(q => inRect(x, y, q, 24))) this.grid[j * this.gw + i] = 1;
    }
  }
  at(s) {
    s = clamp(s, 0, this.len);
    const g = this.segs.find(q => s <= q.s + q.l + 1e-6) || this.segs[this.segs.length - 1], d = s - g.s;
    return { x: g.a + g.dx * d, y: g.b + g.dy * d, ang: Math.atan2(g.dy, g.dx) };
  }
  sight(ax, ay, bx, by, list = this.high) {
    const d = hyp(bx - ax, by - ay); if (d < 1) return true;
    const dx = (bx - ax) / d, dy = (by - ay) / d;
    for (const q of list) if (rayRect(ax, ay, dx, dy, q) < d) return false;
    return true;
  }
  walkLine(ax, ay, bx, by) { const d = hyp(bx - ax, by - ay), n = Math.ceil(d / 12); for (let i = 1; i <= n; i++) if (this.blocked(lerp(ax, bx, i / n), lerp(ay, by, i / n))) return false; return true; }
  blocked(x, y) { const i = x / CELL | 0, j = y / CELL | 0; return x < 0 || y < 0 || i >= this.gw || j >= this.gh || !!this.grid[j * this.gw + i]; }
  free(x, y) { // 近くの歩けるマスの中心
    if (!this.blocked(x, y)) return [x, y];
    const i = x / CELL | 0, j = y / CELL | 0;
    for (let r = 1; r < 12; r++) {
      let b = null, bd = 1e9;
      for (let v = -r; v <= r; v++) for (let u = -r; u <= r; u++) {
        if (Math.max(Math.abs(u), Math.abs(v)) !== r) continue;
        const X = (i + u + .5) * CELL, Y = (j + v + .5) * CELL;
        if (!this.blocked(X, Y)) { const d = hyp(X - x, Y - y); if (d < bd) { bd = d; b = [X, Y]; } }
      }
      if (b) return b;
    }
    return [x, y];
  }
  path(ax, ay, bx, by, zone) { // A*。zone=入れない相手スポーン
    [ax, ay] = this.free(ax, ay); [bx, by] = this.free(bx, by);
    const W = this.gw, N = W * this.gh, S = (ay / CELL | 0) * W + (ax / CELL | 0), T = (by / CELL | 0) * W + (bx / CELL | 0);
    const g = this._g || (this._g = new Float32Array(N)), from = this._f || (this._f = new Int32Array(N));
    g.fill(1e9); g[S] = 0; from[S] = -1;
    const tx = T % W, ty = T / W | 0, heap = [[0, S]];
    const push = n => { let i = heap.push(n) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= n[0]) break; heap[i] = heap[p]; i = p; } heap[i] = n; };
    const pop = () => { const top = heap[0], n = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= n[0]) break; heap[i] = heap[c]; i = c; } heap[i] = n; } return top; };
    while (heap.length) {
      const c = pop()[1]; if (c === T) break;
      const cx = c % W, cy = c / W | 0;
      for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) {
        if (!u && !v) continue;
        const nx = cx + u, ny = cy + v; if (nx < 0 || ny < 0 || nx >= W || ny >= this.gh) continue;
        const n = ny * W + nx; if (this.grid[n] || (u && v && (this.grid[cy * W + nx] || this.grid[ny * W + cx]))) continue;
        if (zone && inRect((nx + .5) * CELL, (ny + .5) * CELL, zone, 24)) continue;
        const k = g[c] + (u && v ? 1.414 : 1);
        if (k < g[n]) { g[n] = k; from[n] = c; push([k + hyp(nx - tx, ny - ty), n]); }
      }
    }
    if (g[T] >= 1e9) return [[bx, by]];
    const out = []; for (let c = T; c !== -1; c = from[c]) out.push([(c % W + .5) * CELL, ((c / W | 0) + .5) * CELL]);
    return out.reverse();
  }
}

const noInput = () => ({ mx: 0, my: 0, ax: 0, ay: 0, fire: false, alt: false, shift: false, e: false, q: false, reload: false });

class Game {
  // players=人間の一覧 [{pid,name,team,hero}]。省略すると1人用。me=この端末のプレイヤーの pid
  constructor({ mode = 'control', hero = 'ren', diff = 'normal', attract = false, players, me = 'me' } = {}) {
    Object.assign(this, { mode, diff, attract, t: 0, events: [], feed: [], wins: [0, 0], round: 0, uid: 1 });
    this.escort = mode !== 'control'; this.atkTeam = mode === 'defend' ? 1 : 0;
    this.heroes = [];
    for (const team of [0, 1]) {
      const want = { tank: 1, dps: 2, sup: 2 }, used = [], team5 = () => this.heroes.filter(h => h.team === team).length < 5;
      for (const p of players || (attract ? [] : [{ pid: me, hero, team: 0 }])) if (p.team === team && team5()) { const h = this.add(p.hero, team, true); h.pid = p.pid; h.name = p.name || ''; want[HEROES[p.hero].role]--; used.push(p.hero); }
      for (const r in want) for (let i = 0; i < want[r] && team5(); i++) {
        const id = pick(BOT_IDS.filter(k => HEROES[k].role === r && !used.includes(k))); used.push(id); this.add(id, team, false);
      }
    }
    this.player = this.heroes.find(h => h.human && h.pid === me) || null; this.sides();
    this.startRound();
  }
  sides() { // 敵役のチーム。両チームに人がいれば -1(ボットの強さは同じ)
    const n = t => this.heroes.some(h => h.human && h.team === t); this.foe = this.attract || n(0) === n(1) ? -1 : n(0) ? 1 : 0;
  }
  join(pid, name) { // 途中参加: 人が少ないチームのボットと交代
    const c = t => this.heroes.filter(h => h.human && h.team === t).length, t = c(1) < c(0) ? 1 : 0, h = [t, 1 - t].map(k => this.heroes.find(q => !q.human && !q.summon && q.team === k)).find(Boolean);
    if (!h) return null; h.human = true; h.pid = pid; h.name = name; h.input = noInput(); this.sides(); return h;
  }
  leave(pid) { const h = this.heroes.find(q => q.human && q.pid === pid); if (h) { h.human = false; h.pid = h.name = undefined; h.input = noInput(); h.viewT = undefined; this.botHero(h); this.sides(); } }
  botHero(h) { // AIが使わないヒーローなら、同じロールの空いているヒーローに替える
    if (!h.def.noBot) return; const s = [h.x, h.y, h.dead, h.respawn, h.hp / h.max]; this.setHero(h, pick(BOT_IDS.filter(k => HEROES[k].role === h.def.role && !this.heroes.some(q => q.team === h.team && !q.summon && q.id === k)))); [h.x, h.y, h.dead, h.respawn] = s; h.hp = s[4] * h.max;
  }
  summons(team) { return this.heroes.filter(h => h.summon && !h.ttl && h.team === team && !h.dead); }
  rally(team, minion = false) { return this.heroes.reduce((m, h) => h.ttl && !!h.def.minion === minion && h.team === team && !h.dead ? Math.max(m, h.ttl) : m, 0); } // 全員集合(minion なら部下招集)の残り秒数
  summon(h) { // 足りない人数だけ、本人のまわりに呼び出す
    const have = this.summons(h.team), ids = have.map(q => q.id); if (have.length >= MAX_SUMMON) return false;
    for (let i = have.length; i < MAX_SUMMON; i++) {
      const id = pick(BOT_IDS.filter(k => !ids.includes(k))); ids.push(id); this.call(h, id, h.aim + (i - 1) * 1.9 + .5, 95);
    }
  }
  call(h, id, a, R) { // 召喚の味方を1人、h から角度 a、距離 R の所に出す
    const s = this.add(id, h.team, false); s.summon = true; s.owner = h; s.aim = h.aim; s.x = h.x; s.y = h.y; [s.x, s.y] = this.blinkTo(s, h.x + Math.cos(a) * R, h.y + Math.sin(a) * R); s.invuln = .8; this.ev('summon', { x: s.x, y: s.y, src: h }); return s;
  }
  vanish(h) { h.dead = true; h.hp = 0; h.gone = 9; this.ev('summon', { x: h.x, y: h.y, src: h.owner }); } // 時間切れ。倒されたことにはしない
  callAll(h) { // 全員集合: 友軍召喚の3人とは別枠
    for (const q of this.heroes) if (q.ttl && !q.def.minion && q.team === h.team && !q.dead) this.vanish(q);
    const ids = [...BOT_IDS].sort(() => Math.random() - .5); for (let i = 0; i < RALLY.n; i++) this.call(h, ids[i], h.aim + (i + .5) / RALLY.n * TAU, 120).ttl = RALLY.t;
  }
  squad(h) { // 部下招集: 盾持ちの部下
    for (const q of this.heroes) if (q.def.minion && q.owner === h && !q.dead) this.vanish(q);
    for (let i = 0; i < SQUAD.n; i++) { const s = this.call(h, 'buka', h.aim + (i - 1) * .8, 110); s.ttl = SQUAD.t; s.aim = h.aim + (i - 1) * .6; }
  }
  add(id, team, human) {
    const h = { uid: this.uid++, team, human, k: 0, d: 0, a: 0, dmg: 0, heal: 0, input: noInput(), prev: noInput(), ult: 0 };
    this.setHero(h, id); this.heroes.push(h); return h;
  }
  setHero(h, id) { h.id = id; h.def = HEROES[id]; h.r = h.def.r; h.max = h.def.hp; h.ult = 0; this.reset(h); }
  reset(h) {
    Object.assign(h, {
      hp: h.max, over: 0, overT: 0, dead: false, respawn: 0, vx: 0, vy: 0, kx: 0, ky: 0, aim: h.aim || 0, ammo: h.def.ammo, reload: 0, fireCd: 0,
      cd: { alt: 0, shift: 0, e: 0 }, charges: 3, stun: 0, invuln: 0, reveal: 0, lastHit: -99, lastHurt: null, hurtBy: new Map(), act: null,
      barrier: false, barHp: h.def.bar || 1100, chT: 0, lock: null, lockC: null, lockOff: 0, barOff: 0, buff: {}, draw: 0, queue: 0, queueT: 0, song: 'heal', hist: [], beam: null, moveT: 0, swing: 0, flash: 0, speedMul: 1, healT: 0,
      ai: { t: rnd(.3), target: null, seen: 0, path: null, pathT: 0, goal: null, str: pick([-1, 1]), strT: 0, nx: 0, ny: 0, nT: 0, slot: rnd(TAU), slotR: rnd(.25, .8), altHold: 0 },
    });
  }
  swap(id, p = this.player) { // 人間プレイヤーのヒーロー変更。同じロールの中で、味方と重複しない範囲
    if (!p || id === p.id) return true;
    if (!PICK_IDS.includes(id) || HEROES[id].role !== p.def.role) return false;
    const mate = this.heroes.find(h => h.team === p.team && h !== p && !h.summon && h.id === id);
    if (mate && mate.human) return false;
    if (mate) { const old = p.id, ult = mate.ult; const s = [mate.x, mate.y, mate.dead, mate.respawn, mate.hp / mate.max]; this.setHero(mate, old); mate.ult = ult * .5; [mate.x, mate.y, mate.dead, mate.respawn] = s; mate.hp = s[4] * mate.max; if (HEROES[old].noBot) this.swapBot = mate; }
    const s = [p.x, p.y, p.dead, p.respawn]; this.setHero(p, id); [p.x, p.y, p.dead, p.respawn] = s; if (p.dead) p.hp = 0; if (this.swapBot) { this.botHero(this.swapBot); this.swapBot = null; }
    return true;
  }
  canSwap(p = this.player) { return p && (p.dead || inRect(p.x, p.y, this.spawnOf(p.team)) || this.phase === 'setup'); }

  // ---- 試合の進行 ----
  startRound() {
    this.round++;
    if (!this.maps) { // 試合ごとに順番を混ぜる。1つ前と同じマップからは始めない
      const L = Object.keys(MAPS).filter(k => !!MAPS[k].path === this.escort).map(k => [rnd() + (k === Game.lastMap ? 9 : 0), k]).sort((a, b) => a[0] - b[0]); this.maps = L.map(q => q[1]); if (!this.attract) Game.lastMap = this.maps[0];
    }
    const id = this.maps[(this.round - 1) % this.maps.length];
    this.world = new World(id); this.proj = []; this.zones = []; this.bombs = [];
    this.phase = 'setup'; this.phaseT = this.attract ? 1 : this.escort ? 6 : 5; this.roundT = 0; this.overtime = false; this.otT = 0;
    if (this.escort) { this.cart = { s: 0, ...this.world.at(0), check: false, state: 'idle' }; this.time = 180; this.cartMax = 0; }
    else { const [x, y, r] = this.world.map.point; this.point = { x, y, r, owner: -1, cap: 0, capTeam: -1, pct: [0, 0], open: false, contested: false }; }
    this.heroes = this.heroes.filter(h => !h.summon); for (const h of this.heroes) { this.reset(h); this.place(h); }
    this.ev('round', {});
  }
  spawnOf(team) {
    const m = this.world.map, R = ([x, y, w, h]) => ({ x, y, w, h });
    if (!this.escort) { const s = m.spawns[0]; return R(team ? [m.w - s[0] - s[2], m.h - s[1] - s[3], s[2], s[3]] : s); }
    return R((team === this.atkTeam ? m.atk : m.def)[this.cart.check ? 1 : 0]);
  }
  place(h) {
    const s = this.spawnOf(h.team), i = this.heroes.filter(q => q.team === h.team).indexOf(h);
    h.x = s.x + s.w * (i % 2 ? .68 : .32); h.y = s.y + s.h * (.16 + .17 * i);
    const o = this.objective(); h.aim = Math.atan2(o.y - h.y, o.x - h.x); h.hist = [];
  }
  objective() { return this.escort ? { x: this.cart.x, y: this.cart.y, r: 165 } : this.point; }
  ev(type, o) { o.type = type; this.events.push(o); if (this.events.length > 400) this.events.shift(); }

  step(dt) {
    this.t += dt;
    if (this.phase === 'over') return;
    if (this.phase === 'setup') { this.phaseT -= dt; if (this.phaseT <= 0) { this.phase = 'play'; this.ev('go', {}); } }
    else if (this.phase === 'end') { this.phaseT -= dt; if (this.phaseT <= 0) { if (this.matchWinner >= 0) { this.phase = 'over'; this.ev('over', {}); return; } this.startRound(); return; } }
    for (const h of this.heroes) { if (!h.human && !h.dead) botInput(this, h, dt); }
    for (const h of this.heroes) this.tickHero(h, dt);
    this.tickProj(dt); this.tickZones(dt);
    for (const h of this.heroes) if (h.ttl && !h.dead) { h.ttl -= dt; if (h.ttl <= 0) { h.ttl = .01; this.vanish(h); } }
    if (this.heroes.some(h => h.summon && h.dead)) this.heroes = this.heroes.filter(h => !(h.summon && h.dead && (h.gone = (h.gone || 0) + dt) > 1.5)); // 倒された召喚の味方は、少し後に消える
    for (const p of this.world.packs) {
      if (p.t > 0) { p.t -= dt; continue; }
      for (const h of this.heroes) if (!h.dead && h.hp < h.max && dist(h, p) < h.r + 20) { this.healHero(h, p.big ? 250 : 90, null); p.t = p.big ? 15 : 10; this.ev('pack', { x: p.x, y: p.y }); break; }
    }
    if (this.phase === 'play') { this.roundT += dt; this.escort ? this.tickCart(dt) : this.tickPoint(dt); }
  }
  onObj(team) { const o = this.objective(); return this.heroes.filter(h => !h.dead && h.team === team && dist(h, o) < o.r + 8 && !(h.act && h.act.type === 'leap')).length; }
  tickPoint(dt) {
    const p = this.point; if (!p.open) { if (this.roundT > 6) { p.open = true; this.ev('open', {}); } return; }
    const n = [this.onObj(0), this.onObj(1)]; p.contested = n[0] > 0 && n[1] > 0; p.n = n;
    const solo = n[0] && !n[1] ? 0 : n[1] && !n[0] ? 1 : -1;
    if (solo >= 0 && solo !== p.owner) {
      if (p.capTeam !== solo) { p.cap -= dt * .5; if (p.cap <= 0) { p.cap = 0; p.capTeam = solo; } }
      else { p.cap += dt * (.13 + .05 * Math.min(3, n[solo])); if (p.cap >= 1) { p.owner = solo; p.cap = 0; p.capTeam = -1; this.ev('captured', { team: solo }); } }
    } else if (!p.contested && p.cap > 0) p.cap = Math.max(0, p.cap - dt * .15);
    if (p.owner >= 0) {
      const foe = 1 - p.owner, ot = n[foe] > 0 || (p.capTeam === foe && p.cap > 0);
      p.pct[p.owner] = Math.min(ot ? 99 : 100, p.pct[p.owner] + dt * 1.35);
      const was = this.overtime; this.overtime = ot && p.pct[p.owner] >= 99;
      if (this.overtime && !was) this.ev('overtime', {});
      if (p.pct[p.owner] >= 100) this.endRound(p.owner);
    }
  }
  tickCart(dt) {
    const c = this.cart, A = this.atkTeam, a = this.onObj(A), d = this.onObj(1 - A); c.n = [a, d];
    c.state = a && d ? 'contested' : a ? 'push' : 'idle'; c.back = false;
    if (c.state === 'push') { c.s += dt * (30 + 8 * Math.min(3, a)); this.idleT = 0; }
    else if (!a) { this.idleT = (this.idleT || 0) + dt; if (this.idleT > 8 && d && c.s > (c.check ? this.world.len * this.world.map.check : 0)) { c.s -= dt * 22; c.back = true; } }
    c.s = Math.max(c.s, c.check ? this.world.len * this.world.map.check : 0); Object.assign(c, this.world.at(c.s)); this.cartMax = Math.max(this.cartMax, c.s / this.world.len);
    for (const h of this.heroes) if (!h.dead && h.team === A && dist(h, c) < 165) this.healHero(h, 10 * dt, null, true);
    if (!c.check && c.s >= this.world.len * this.world.map.check) { c.check = true; this.time += 120; this.overtime = false; this.otT = 0; this.ev('check', {}); }
    if (c.s >= this.world.len) return this.endRound(A);
    this.time = Math.max(0, this.time - dt);
    if (this.time <= 0) {
      if (!this.overtime) { this.ev('overtime', {}); this.otT = 3; }
      this.overtime = true; this.otT = a ? 3 : this.otT - dt; if (this.otT <= 0) this.endRound(1 - A);
    }
  }
  endRound(team) {
    this.wins[team]++; this.roundWinner = team; this.phase = 'end'; this.phaseT = 4; this.overtime = false;
    this.matchWinner = this.escort || this.wins[team] >= 2 ? team : -1; this.ev('roundend', { team });
  }

  // ---- 当たり判定 ----
  cast(x, y, dx, dy, len, team, o = {}) { // 最初に当たるものを返す
    let t = len, hit = null; const r = o.r || 0;
    if (!o.ghost) {
      for (const q of this.world.solid) { const u = rayRect(x, y, dx, dy, q, r * .5); if (u < t) { t = u; hit = { k: 'wall' }; } }
      if (this.cart) { const u = rayCircle(x, y, dx, dy, this.cart.x, this.cart.y, 42, true); if (u < t && dist({ x, y }, this.cart) > 42) { t = u; hit = { k: 'wall' }; } }
      const u = rayRect(x, y, dx, dy, this.spawnOf(1 - team)); if (u < t) { t = u; hit = { k: 'wall' }; }
      if (!o.noBarrier) {
        for (const h of this.heroes) if (h.barrier && !h.dead && h.team !== team) { const u = raySeg(x, y, dx, dy, this.barSeg(h)); if (u < t) { t = u; hit = { k: 'bar', h }; } }
        for (const z of this.zones) if ((z.k === 'dome' || (z.k === 'turret' && !o.noTurret)) && z.team !== team) { const u = rayCircle(x, y, dx, dy, z.x, z.y, z.r, z.k === 'dome'); if (u < t) { t = u; hit = { k: 'dome', z }; } }
      }
    }
    if (!o.noHero) for (const h of this.heroes) {
      if (h.dead || h.team === team || (o.skip && o.skip.has(h)) || (h.act && h.act.type === 'leap')) continue;
      const u = rayCircle(x, y, dx, dy, h.x, h.y, h.r + r); if (u < t) { t = u; hit = { k: 'hero', h, off: Math.abs((h.x - x) * dy - (h.y - y) * dx) / (h.r + r) }; }
    }
    return { t, x: x + dx * t, y: y + dy * t, ...(hit || { k: null }) };
  }
  barSeg(h) { const c = Math.cos(h.aim), s = Math.sin(h.aim), d = 44, w = 78; return { x1: h.x + c * d - s * w, y1: h.y + s * d + c * w, x2: h.x + c * d + s * w, y2: h.y + s * d - c * w }; }
  absorb(hit, dmg, src) {
    if (hit.k === 'bar') { hit.h.barHp -= dmg; if (hit.h.barHp <= 0) { hit.h.barHp = 0; hit.h.barrier = false; hit.h.barOff = 5; this.ev('break', { x: hit.h.x, y: hit.h.y }); } }
    else if (hit.k === 'dome') hit.z.hp -= dmg;
    if (src) src.ult += dmg * .25;
    this.ev('block', { x: hit.x, y: hit.y, team: hit.h ? hit.h.team : hit.z.team });
  }
  clear(x, y, h, team) { const d = hyp(h.x - x, h.y - y); if (d < 2) return true; const c = this.cast(x, y, (h.x - x) / d, (h.y - y) / d, d, team, { noHero: true, noTurret: true }); return c.k === null; }

  hurt(h, dmg, src, o = {}) {
    if (h.dead || this.phase === 'end' || (h.invuln > 0 && !o.fall)) return 0;
    if (inRect(h.x, h.y, this.spawnOf(h.team)) && !o.fall) return 0;
    if (src && !src.human && !o.fall) dmg *= src.team !== this.foe && !this.attract ? .85 : DIFFS[this.diff].dmg;
    if (src && src.buff.rage > 0) dmg *= 1.5; if (src && src.buff.power > 0) dmg *= 1.3; if (h.buff.mark > 0) dmg *= 1.3; if (h.buff.guard > 0 && !o.fall) dmg *= .6;
    const real = Math.min(dmg, h.hp + h.over); const ov = Math.min(h.over, dmg); h.over -= ov; h.hp -= dmg - ov;
    h.lastHit = this.t; h.flash = .12;
    if (src && src !== h) { h.hurtBy.set(src, this.t); h.lastHurt = src; (src.owner || src).dmg += real; if (src.def) src.ult += real; }
    this.ev('hurt', { x: h.x, y: h.y, h, src, dmg: real, crit: o.crit });
    if (o.kx !== undefined) { const m = h.def.role === 'tank' ? .6 : 1; h.kx += o.kx * m; h.ky += o.ky * m; }
    if (h.hp <= 0) this.kill(h, src, o);
    return real;
  }
  kill(h, src, o = {}) {
    if (!src || src === h) { let b = -6; for (const [s, t] of h.hurtBy) if (this.t - t < 6 && t > b) { b = t; src = s; } }
    h.hp = 0; h.dead = true; h.over = 0; h.d++; h.respawn = this.escort ? (h.team === this.atkTeam ? 6 : 8) : 7; h.killer = src; h.barrier = false; h.act = null; h.beam = null; h.buff = {}; h.fell = !!o.fall; h.draw = 0; h.pT = 0;
    if (h.summon) h.respawn = 99; if (src && src !== h) { (src.owner || src).k++; if (!src.def.ownUlt) src.ult += 60; }
    for (const [s, t] of h.hurtBy) if (s !== src && this.t - t < 6 && s.team !== h.team) s.a++;
    if (src) for (const s of this.heroes) if (s.team === src.team && s !== src && s.healed && this.t - (s.healed.get(src) || -9) < 3) s.a++;
    this.feed.push({ src, h, sid: src && src.id, hid: h.id, t: this.t, fall: o.fall }); if (this.feed.length > 5) this.feed.shift();
    this.ev('kill', { h, src, x: h.x, y: h.y, fall: o.fall });
  }
  healHero(h, n, src, quiet) {
    if (h.dead) return 0; const real = Math.min(n, h.max - h.hp); if (real <= 0) return 0; h.hp += real; h.healT = .25;
    if (src) { (src.owner || src).heal += real; src.ult += real; (src.healed || (src.healed = new Map())).set(h, this.t); }
    if (!quiet) this.ev('heal', { h, x: h.x, y: h.y, n: real });
    return real;
  }
  boom(x, y, R, dmg, src, knock = 0, kind = 'boom', skip) {
    this.ev('boom', { x, y, r: R, kind, team: src.team });
    for (const z of this.zones) if (z.k === 'turret' && z.team !== src.team && hyp(z.x - x, z.y - y) < R + z.r) z.hp -= dmg * .7;
    for (const h of this.heroes) {
      if (h.dead || h.team === src.team || h === skip) continue; const d = hyp(h.x - x, h.y - y); if (d > R + h.r || !this.clear(x, y, h, src.team)) continue;
      const f = d < R * .35 ? 1 : 1 - .6 * (d - R * .35) / (R * .65 + h.r), n = d || 1;
      this.hurt(h, dmg * f, src, { kx: (h.x - x) / n * knock, ky: (h.y - y) / n * knock });
    }
  }
  shoot(h, o) { // 弾を発射
    const a = (o.ang ?? h.aim) + (o.spread ? rnd(-o.spread, o.spread) : 0);
    this.proj.push({ uid: this.uid++, x: h.x, y: h.y, ox: h.x, oy: h.y, dx: Math.cos(a), dy: Math.sin(a), v: 900, r: 5, life: 1.2, team: h.team, src: h, age: 0, ...o });
  }
  tickProj(dt) {
    for (const p of this.proj) {
      if (p.near) for (const [e, d] of p.near) if (dist(e, { x: p.ox, y: p.oy }) > d + 10) { p.near.delete(e); p.hit.delete(e); } // 拳が当たった相手は、後ろに下がったときだけ衝撃波にも当たる
      p.life -= dt; p.age += dt; if (p.life <= 0) { if (p.splash) this.boom(p.x, p.y, p.splash, p.dmg, p.src, p.knock); if (p.kind === 'bomb') this.dropBomb(p, null); if (p.end) p.end(p); p.dead = true; continue; }
      if (p.home) { let b = null, bd = .5; for (const h of this.heroes) if (!h.dead && h.team !== p.team && dist(h, p) < 330) { const d = Math.abs(angDiff(Math.atan2(h.y - p.y, h.x - p.x), Math.atan2(p.dy, p.dx))); if (d < bd) { bd = d; b = h; } } if (b) { const c = Math.atan2(p.dy, p.dx), a = c + clamp(angDiff(Math.atan2(b.y - p.y, b.x - p.x), c), -p.home * dt, p.home * dt); p.dx = Math.cos(a); p.dy = Math.sin(a); } }
      if (p.tgt && p.age > .08) { if (p.tgt.dead) p.tgt = null; else { const c = Math.atan2(p.dy, p.dx), a = c + clamp(angDiff(Math.atan2(p.tgt.y - p.y, p.tgt.x - p.x), c), -p.turn * dt, p.turn * dt); p.dx = Math.cos(a); p.dy = Math.sin(a); } } // ロックオンした相手だけを追う
      if (p.kind === 'meteor') { // 流星: 壁を無視し、触れている間ダメージ
        p.x += p.dx * p.v * dt; p.y += p.dy * p.v * dt;
        for (const h of this.heroes) if (!h.dead && h.team !== p.team && dist(h, p) < p.r + h.r) this.hurt(h, p.dmg * dt, p.src);
        continue;
      }
      const c = this.cast(p.x, p.y, p.dx, p.dy, p.v * dt, p.team, { r: p.r, skip: p.hit, noBarrier: p.noBarrier });
      p.x = c.x; p.y = c.y; if (!c.k) continue;
      if (c.k === 'hero') {
        if (p.kind === 'bomb') { this.dropBomb(p, c.h); p.dead = true; continue; }
        const crit = p.crit && c.off < .38;
        this.hurt(c.h, p.dmg * (crit ? p.crit : 1), p.src, { crit, kx: p.dx * (p.knock || 0), ky: p.dy * (p.knock || 0) });
        if (p.slow) c.h.buff.slow = p.slow; if (p.mark) c.h.buff.mark = p.mark; if (p.kind === 'hook') this.pull(c.h, p.src);
        if (p.pierce) { (p.hit || (p.hit = new Set())).add(c.h); continue; }
      } else if (c.k !== 'wall') this.absorb(c, p.dmg, p.src);
      else if (p.kind === 'bomb') { p.x -= p.dx * 6; p.y -= p.dy * 6; this.dropBomb(p, null); p.dead = true; continue; }
      if (p.end) { p.x -= p.dx * 8; p.y -= p.dy * 8; p.end(p); } else if (p.splash) this.boom(p.x - p.dx * 4, p.y - p.dy * 4, p.splash, p.dmg * .8, p.src, p.knock, p.boom || 'boom', c.k === 'hero' ? c.h : null); else this.ev('spark', { x: p.x, y: p.y, kind: p.kind });
      p.dead = true;
    }
    this.proj = this.proj.filter(p => !p.dead);
  }
  dropBomb(p, h) { this.bombs.push({ x: p.x, y: p.y, on: h, ox: h ? p.x - h.x : 0, oy: h ? p.y - h.y : 0, t: 1.1, src: p.src }); this.ev('stick', { x: p.x, y: p.y, h }); }
  pull(e, h) { // 錨: 敵を自分の前まで引っぱる
    if (e.dead || h.dead) return; const a = Math.atan2(e.y - h.y, e.x - h.x), R = h.r + e.r + 12, [x, y] = this.blinkTo(e, h.x + Math.cos(a) * R, h.y + Math.sin(a) * R);
    e.barrier = false; this.leap(e, x, y, .28, () => { e.stun = Math.max(e.stun, .45); });
  }
  toCursor(h, max) { const I = h.input, d = Math.min(max, hyp(I.ax - h.x, I.ay - h.y)); return [h.x + Math.cos(h.aim) * d, h.y + Math.sin(h.aim) * d, d]; }
  lob(h, max, v, o) { const [, , d] = this.toCursor(h, max); this.shoot(h, { v, life: Math.max(.05, d / v), dmg: 0, ...o }); }
  hop(h, ang, max, T, land) { for (let k = max; k > 20; k -= 12) { const x = h.x + Math.cos(ang) * k, y = h.y + Math.sin(ang) * k; if (!this.bad(h, x, y)) { this.leap(h, x, y, T + k / 1100, land); return true; } } return false; }
  smash(h, range, half, dmg) { for (const z of this.zones) if (z.k === 'turret' && z.team !== h.team) { const d = dist(z, h); if (d < range + z.r && Math.abs(angDiff(Math.atan2(z.y - h.y, z.x - h.x), h.aim)) < half + .3) z.hp -= dmg; } } // 近接攻撃で砲台を壊す
  gun(h, a, o) { // 一瞬で届く射撃。full までは減衰なし、far で最小になる
    const q = this.cast(h.x, h.y, Math.cos(a), Math.sin(a), o.len, h.team), dmg = o.dmg * clamp(1 - (q.t - o.full) / (o.far - o.full), o.min, 1); this.ev('tracer', { h, x: h.x, y: h.y, x2: q.x, y2: q.y, thin: o.thin, ...(o.kind && { kind: o.kind }) });
    if (q.k === 'hero') { const crit = !!o.crit && q.off < .3; this.hurt(q.h, dmg * (crit ? o.crit : 1), h, { crit }); } else if (q.k === 'bar' || q.k === 'dome') this.absorb(q, dmg, h);
  }
  rays(x, y, a, team, len, n) { // 壁ではね返る光の道筋。盾とドームと砲台で止まる
    const W = this.world, segs = [], boxes = [...W.solid, this.spawnOf(1 - team)]; let dx = Math.cos(a), dy = Math.sin(a), stop = null;
    for (let i = 0; i <= n && len > 1; i++) {
      let t = len, nx = 0, ny = 0;
      for (const q of boxes) { const u = rayRect(x, y, dx, dy, q); if (u >= t) continue; t = u; const px = x + dx * u, py = y + dy * u, ex = dx > 0 ? Math.abs(px - q.x) : dx < 0 ? Math.abs(px - q.x - q.w) : 1e9, ey = dy > 0 ? Math.abs(py - q.y) : dy < 0 ? Math.abs(py - q.y - q.h) : 1e9; nx = ex < ey ? -Math.sign(dx) : 0; ny = ex < ey ? 0 : -Math.sign(dy); }
      for (const [d, p, m, k] of [[dx, x, W.w, 0], [dy, y, W.h, 1]]) { const u = d > 0 ? (m - p) / d : d < 0 ? -p / d : 1e9; if (u < t) { t = u; nx = k ? 0 : -Math.sign(d); ny = k ? -Math.sign(d) : 0; } }
      if (this.cart) { const c = this.cart, u = dist({ x, y }, c) > 42 ? rayCircle(x, y, dx, dy, c.x, c.y, 42) : Infinity; if (u < t) { t = u; nx = (x + dx * u - c.x) / 42; ny = (y + dy * u - c.y) / 42; } }
      const c = this.cast(x, y, dx, dy, t, team, { noHero: true }); if (c.k === 'bar' || c.k === 'dome') { t = c.t; stop = c; }
      const X = x + dx * t, Y = y + dy * t; segs.push([x, y, X, Y]); len -= t; if (stop || (!nx && !ny)) break;
      const k = 2 * (dx * nx + dy * ny); dx -= k * nx; dy -= k * ny; x = X + nx * .5; y = Y + ny * .5;
    }
    return { segs, stop };
  }
  prism(h, dmg, len, n) { // 反射して貫通するレーザー。1発につき同じ相手には1回だけ当たる
    const R = this.rays(h.x, h.y, h.aim, h.team, len, n), hit = new Set();
    for (const [x, y, x2, y2] of R.segs) { const L = hyp(x2 - x, y2 - y) || 1; for (const e of this.enemies(h)) if (!hit.has(e) && !(e.act && e.act.type === 'leap') && rayCircle(x, y, (x2 - x) / L, (y2 - y) / L, e.x, e.y, e.r + 7) < L) { hit.add(e); this.hurt(e, dmg, h); } }
    if (R.stop) this.absorb(R.stop, dmg, h); return R;
  }
  turret(h, x, y, o) { if (this.world.solid.some(q => inRect(x, y, q, 14)) || x < 20 || y < 20 || x > this.world.w - 20 || y > this.world.h - 20) { x = h.x; y = h.y; } this.zones.push({ k: 'turret', x, y, r: 18, hp: 170, max: 170, t: 14, T: 14, team: h.team, src: h, aim: h.aim, gap: .26, cd: .5, ...o }); }
  hidden(e, h) { return e.buff.cloak > 0 && e.reveal <= 0 && dist(e, h) > 130; } // 姿を消していて、h からは見えない
  tickZone(z, dt) {
    z.ac = (z.ac || 0) + dt; const foes = () => this.heroes.filter(e => e.team !== z.team && !e.dead && dist(e, z) < z.r + e.r * .5), mates = this.heroes.filter(e => e.team === z.team && !e.dead && dist(e, z) < z.r);
    if (z.k === 'burn') { if (z.ac >= .25) { z.ac -= .25; for (const e of foes()) this.hurt(e, 12, z.src); } }
    else if (z.k === 'tree') for (const a of mates) this.healHero(a, 95 * dt, z.src, true);
    else if (z.k === 'ward') for (const a of mates) { a.buff.guard = .2; this.healHero(a, 30 * dt, z.src, true); }
    else if (z.k === 'whirl') { const hit = z.ac >= .25; if (hit) z.ac -= .25; for (const e of foes()) { const d = dist(e, z); if (d > 24 && !(e.act && e.act.type === 'leap')) { const k = 900 * dt * (e.def.role === 'tank' ? .7 : 1) / d; e.kx += (z.x - e.x) * k; e.ky += (z.y - e.y) * k; } if (hit) this.hurt(e, 17, z.src); } }
    else if (z.k === 'rain') { if (z.ac >= .17) { z.ac -= .17; const a = rnd(TAU), d = Math.sqrt(rnd()) * z.r; this.boom(z.x + Math.cos(a) * d, z.y + Math.sin(a) * d, 100, 70, z.src, 60, 'fw'); } }
    else if (z.k === 'nuke') { // hp は残り時間の表示用。建物や盾では防げず、中央ほど痛い
      z.hp = Math.max(1, z.t / z.T * 100); if (z.t > 0) return; z.max = 0; this.ev('nuke', { x: z.x, y: z.y, r: z.r, team: z.team }); for (const q of this.zones) if (q.k === 'turret' && q.team !== z.team && dist(q, z) < z.r) q.hp = 0;
      for (const e of this.heroes) { const d = dist(e, z); if (e.team === z.team || e.dead || d > z.r + e.r) continue; const n = d || 1, k = lerp(NUKE.max, NUKE.min, Math.min(1, d / z.r)); this.hurt(e, k, z.src, { crit: d < z.r * .35, kx: (e.x - z.x) / n * 500, ky: (e.y - z.y) / n * 500 }); }
    }
    else if (z.k === 'trap') { const e = z.ac > .6 && foes()[0]; if (e) { this.hurt(e, 45, z.src); e.buff.slow = 2.2; e.reveal = Math.max(e.reveal, 4); z.t = 0; this.ev('snare', { x: z.x, y: z.y, team: z.team }); } }
    else if (z.k === 'turret') {
      z.cd -= dt; let b = null, bd = 540; for (const e of this.heroes) if (e.team !== z.team && !e.dead && !this.hidden(e, z)) { const d = dist(e, z); if (d < bd && this.clear(z.x, z.y, e, z.team)) { bd = d; b = e; } }
      if (b) { const w = angDiff(Math.atan2(b.y + b.vy * bd / 1100 - z.y, b.x + b.vx * bd / 1100 - z.x), z.aim); z.aim += clamp(w, -5 * dt, 5 * dt); if (Math.abs(w) < .2 && z.cd <= 0) { z.cd = z.gap; this.shoot(z.src, { kind: 'nail', x: z.x + Math.cos(z.aim) * 22, y: z.y + Math.sin(z.aim) * 22, ang: z.aim, v: 1100, r: 4, dmg: 12, life: .55, spread: .04 }); } }
    }
  }
  tickZones(dt) {
    for (const b of this.bombs) { if (b.on) { b.x = b.on.x + b.ox * .6; b.y = b.on.y + b.oy * .6; } b.t -= dt; if (b.t <= 0) { this.boom(b.x, b.y, 125, 360, b.src, 200, 'big'); b.done = true; } }
    this.bombs = this.bombs.filter(b => !b.done);
    for (const z of this.zones) {
      z.t -= dt; this.tickZone(z, dt); if (z.max && z.hp <= 0) { z.t = 0; this.ev('break', { x: z.x, y: z.y }); }
      if (z.k === 'field') for (const h of this.heroes) if (h.team === z.team && dist(h, z) < z.r) this.healHero(h, 42 * dt, z.src, true);
    }
    this.zones = this.zones.filter(z => z.t > 0);
  }

  // ---- ヒーロー1人の更新 ----
  tickHero(h, dt) {
    if (h.dead) { h.respawn -= dt; if (h.respawn <= 0) { this.reset(h); this.place(h); this.ev('spawn', { h, x: h.x, y: h.y }); } return; }
    const I = h.input, P = h.prev, K = KITS[h.id], lock = this.phase === 'end', press = k => I[k] && !P[k] && !lock;
    for (const k in h.cd) h.cd[k] = Math.max(0, h.cd[k] - dt);
    for (const k in h.buff) h.buff[k] = Math.max(0, h.buff[k] - dt);
    for (const k of ['fireCd', 'stun', 'invuln', 'reveal', 'flash', 'swing', 'healT', 'barOff']) h[k] = Math.max(0, h[k] - dt);
    if (h.over > 0) { h.overT -= dt; if (h.overT <= 0) h.over = Math.max(0, h.over - 110 * dt); }
    if (this.phase === 'play' && !h.def.ownUlt) h.ult += 5.5 * dt; // ownUlt は自分の攻撃が当たったときだけ
    h.ult = Math.min(h.ult, h.def.ultCost);
    if (this.t - h.lastHit > 5) this.healHero(h, 22 * dt, null, true);
    const home = this.spawnOf(h.team); if (inRect(h.x, h.y, home, 10)) this.healHero(h, 250 * dt, null, true);
    if (h.human || h.stun <= 0) h.aim = Math.atan2(I.ay - h.y, I.ax - h.x);
    if (!h.barrier) { if (h.barOff <= 0) h.barHp = Math.min(h.def.bar || 1100, h.barHp + 130 * dt); }
    h.beam = null; h.speedMul = 1; h.hist.push([this.t, h.x, h.y, h.hp]); while (h.hist[0][0] < this.t - 3) h.hist.shift();

    if (h.reload > 0) { h.reload -= dt; if (h.reload <= 0) { h.reload = 0; h.ammo = h.def.ammo; } }
    if (h.stun > 0) { h.barrier = false; h.draw = 0; h.pT = 0; h.buff.scope = 0; if (h.act && h.act.type !== 'leap') h.act = null; }
    else if (h.act) this.tickAct(h, dt);
    else {
      if (h.def.ammo && h.ammo < h.def.ammo && !h.reload && (press('reload') || h.ammo <= 0)) { h.reload = h.def.reload; this.ev('reload', { h, x: h.x, y: h.y }); }
      if (!lock) {
        const undo = h.viewT !== undefined ? this.rewind(h) : null;
        if (press('q') && h.ult >= h.def.ultCost) { h.ult = 0; this.ev('ult', { h, x: h.x, y: h.y }); K.q(this, h); }
        K.tick && K.tick(this, h, dt, I, P);
        for (const k of ['alt', 'shift', 'e']) if (K[k] && press(k) && h.cd[k] <= 0 && !h.act) { if (K[k](this, h) !== false) { h.cd[k] = h.def.kit[k][2] || 0; this.ev('cast', { h, k, x: h.x, y: h.y }); } }
        if (!h.act) K.fire(this, h, dt, I, P);
        undo && undo();
      }
    }
    // 移動
    let sp = h.def.speed * h.speedMul * (1 + (h.buff.speed > 0 ? (h.buff.amp > 0 ? .6 : .25) : 0)) * (h.buff.slow > 0 ? .4 : 1) * (h.buff.haste > 0 ? 1.45 : 1) * (h.buff.power > 0 ? 1.2 : 1);
    if (h.stun > 0 || (h.act && h.act.noMove)) sp = 0;
    h.sp = sp; const kn = this.walk(h, I, sp, dt), fly = h.act && h.act.type === 'leap';
    if (!fly && this.world.water.some(q => inRect(h.x, h.y, q))) { if (kn > 120) { this.ev('splash', { x: h.x, y: h.y }); this.kill(h, null, { fall: true }); } }
    Object.assign(P, I);
  }
  walk(h, I, sp, dt) { // 歩きと吹き飛び。オンラインでは参加者側の先読みにも使う
    let mx = I.mx, my = I.my; const ml = hyp(mx, my), home = this.spawnOf(h.team); if (ml > 1) { mx /= ml; my /= ml; }
    const f = 1 - Math.exp(-14 * dt); h.vx += (mx * sp - h.vx) * f; h.vy += (my * sp - h.vy) * f;
    h.moveT += hyp(h.vx, h.vy) * dt;
    const kn = hyp(h.kx, h.ky), fly = h.act && h.act.type === 'leap';
    if (!fly) this.move(h, (h.vx + h.kx) * dt, (h.vy + h.ky) * dt, kn > 260);
    const kd = Math.exp(-4.5 * dt); h.kx *= kd; h.ky *= kd;
    if (this.phase === 'setup' && !(this.escort && h.team !== this.atkTeam)) { h.x = clamp(h.x, home.x + h.r, home.x + home.w - h.r); h.y = clamp(h.y, home.y + h.r, home.y + home.h - h.r); }
    return kn;
  }
  rewind(h) { // 遅延の補正: 離れた参加者が撃った瞬間に見ていた位置へ、敵を一時的に戻す
    const T = clamp(h.viewT, this.t - .3, this.t), back = [];
    for (const e of this.heroes) { if (e.team === h.team || e.dead) continue; let q = null; for (let i = e.hist.length - 1; i >= 0; i--) if (e.hist[i][0] <= T) { q = e.hist[i]; break; } if (!q) continue; back.push([e, e.x, e.y, q[1], q[2]]); e.x = q[1]; e.y = q[2]; }
    return () => { for (const [e, x, y, rx, ry] of back) if (e.x === rx && e.y === ry) { e.x = x; e.y = y; } };
  }
  move(h, dx, dy, overWater) {
    const n = Math.max(1, Math.ceil(hyp(dx, dy) / 12)); let bump = false;
    const foe = this.spawnOf(1 - h.team);
    for (let i = 0; i < n; i++) {
      h.x += dx / n; h.y += dy / n;
      if (!h.act || h.act.type !== 'charge') for (const e of this.heroes) { // 敵の体はすり抜けられない(味方とは重なれる)
        if (e.team === h.team || e.dead || (e.act && (e.act.type === 'leap' || e.act.grab === h))) continue;
        const ex = e.bx ?? e.x, ey = e.by ?? e.y, ox = h.x - ex, oy = h.y - ey, d = hyp(ox, oy), m = h.r + e.r; if (d >= m) continue;
        const a = d > .01 ? Math.atan2(oy, ox) : h.uid, p = Math.min(m - d, 9); h.x += Math.cos(a) * p - Math.sin(a) * .4; h.y += Math.sin(a) * p + Math.cos(a) * .4; // 深く重なったときは少しずつ離す
      }
      for (const q of this.world.walls) { if (q.k === 'w' && (overWater || inRect(h.x, h.y, q, -2))) { if (overWater) continue; } if (this.push(h, q, q.k === 'w' ? 4 : h.r)) bump = true; }
      if (this.push(h, foe, h.r)) bump = true;
      if (this.cart) { const d = dist(h, this.cart), m = 42 + h.r; if (d < m) { const a = d ? Math.atan2(h.y - this.cart.y, h.x - this.cart.x) : 0; h.x = this.cart.x + Math.cos(a) * m; h.y = this.cart.y + Math.sin(a) * m; h.x += -Math.sin(a) * .5; h.y += Math.cos(a) * .5; } }
      const x = clamp(h.x, h.r, this.world.w - h.r), y = clamp(h.y, h.r, this.world.h - h.r); if (x !== h.x || y !== h.y) bump = true; h.x = x; h.y = y;
    }
    return bump;
  }
  push(h, q, r) { // 円を矩形から押し出す
    const cx = clamp(h.x, q.x, q.x + q.w), cy = clamp(h.y, q.y, q.y + q.h); let dx = h.x - cx, dy = h.y - cy; const d2 = dx * dx + dy * dy;
    if (d2 >= r * r) return false;
    if (d2 > 1e-6) { const d = Math.sqrt(d2); h.x = cx + dx / d * r; h.y = cy + dy / d * r; return true; }
    const s = [h.x - q.x, q.x + q.w - h.x, h.y - q.y, q.y + q.h - h.y], m = Math.min(...s), i = s.indexOf(m);
    if (i === 0) h.x = q.x - r; else if (i === 1) h.x = q.x + q.w + r; else if (i === 2) h.y = q.y - r; else h.y = q.y + q.h + r;
    return true;
  }
  bad(h, x, y) { return x < h.r || y < h.r || x > this.world.w - h.r || y > this.world.h - h.r || this.world.walls.some(q => inRect(x, y, q, h.r - 2)) || inRect(x, y, this.spawnOf(1 - h.team), h.r); }
  tickAct(h, dt) { // 突進や跳躍など、時間のかかる動作
    const a = h.act; a.t -= dt;
    if (a.type === 'charge') {
      const c = Math.cos(a.ang), s = Math.sin(a.ang); h.aim = a.ang; const bump = this.move(h, c * 640 * dt, s * 640 * dt, false);
      if (!a.grab) for (const e of this.heroes) if (!e.dead && e.team !== h.team && dist(e, h) < e.r + h.r + 10) { a.grab = e; this.ev('hit', { x: e.x, y: e.y }); break; }
      if (a.grab && !a.grab.dead) { const e = a.grab; e.stun = Math.max(e.stun, .15); const ox = e.x, oy = e.y; e.x = h.x + c * (h.r + e.r); e.y = h.y + s * (h.r + e.r); if (this.move(e, 0, 0, false)) a.t = Math.min(a.t, .04); void ox; void oy; }
      if (bump || a.t <= 0) { if (a.grab && !a.grab.dead) { this.hurt(a.grab, 170, h); a.grab.stun = Math.max(a.grab.stun, .5); this.ev('boom', { x: a.grab.x, y: a.grab.y, r: 60, kind: 'dust' }); } h.act = null; }
    } else if (a.type === 'dash') {
      if (this.move(h, a.dx * a.v * dt, a.dy * a.v * dt, false) && a.t < .05) a.t = 0; if (a.t <= 0) h.act = null;
    } else if (a.type === 'leap') {
      const f = clamp(1 - a.t / a.T, 0, 1); h.x = lerp(a.x0, a.x1, f); h.y = lerp(a.y0, a.y1, f); a.z = Math.sin(f * Math.PI);
      if (a.t <= 0) { h.act = null; if (a.land) a.land(); }
    } else if (a.type === 'revive') {
      const d = a.who; if (!d.dead || dist(h, { x: d.x, y: d.y }) > 130) { h.act = null; h.cd.e = 2; return; }
      if (a.t <= 0) { const { x, y, ult } = d; this.reset(d); d.x = x; d.y = y; d.ult = ult; d.invuln = 1.2; h.a++; h.ult += 150; h.act = null; this.ev('revive', { x, y, h: d, src: h }); }
    } else if (a.type === 'slam') { if (a.t <= 0) { h.act = null; a.done(); } }
  }
  enemies(h) { return this.heroes.filter(e => e.team !== h.team && !e.dead); }
  allies(h) { return this.heroes.filter(e => e.team === h.team && !e.dead && e !== h); }
  cone(h, range, half) { return this.enemies(h).filter(e => { const d = dist(e, h); return d < range + e.r && (d < 40 || Math.abs(angDiff(Math.atan2(e.y - h.y, e.x - h.x), h.aim)) < half + Math.atan2(e.r, d)) && this.world.sight(h.x, h.y, e.x, e.y, this.world.solid); }); }
  ready(h) { return h.fireCd <= 0 && !h.reload && (!h.def.ammo || h.ammo > 0); }
  blinkTo(h, x, y) { // 直線上で行ける最も遠い点
    const d = hyp(x - h.x, y - h.y), n = Math.ceil(d / 8); let bx = h.x, by = h.y;
    for (let i = 1; i <= n; i++) { const X = lerp(h.x, x, i / n), Y = lerp(h.y, y, i / n); if (this.world.solid.some(q => inRect(X, Y, q, h.r - 2)) || inRect(X, Y, this.spawnOf(1 - h.team), h.r)) break; if (!this.bad(h, X, Y)) { bx = X; by = Y; } }
    return [bx, by];
  }
  dirOf(h) { const I = h.input, l = hyp(I.mx, I.my); return l > .2 ? [I.mx / l, I.my / l] : [Math.cos(h.aim), Math.sin(h.aim)]; }
  leap(h, x, y, T, land) { h.act = { type: 'leap', noMove: true, t: T, T, x0: h.x, y0: h.y, x1: x, y1: y, z: 0, land }; }
  near(h, list, R) { // カーソルにいちばん近い味方
    let b = null, s = 1e9; for (const a of list) { if (dist(a, h) > R) continue; const k = hyp(a.x - h.input.ax, a.y - h.input.ay); if (k < s) { s = k; b = a; } } return b;
  }
}

// ---- ヒーローごとのアビリティ ----
const FIST = { reach: 74, r: 17, dmg: 160 }; // ユウジローの拳: 体の中心からの長さ、太さ、直撃の威力
const KITS = {
  gardo: {
    tick(g, h, dt, I) { h.barrier = I.alt && h.barHp > 0 && h.barOff <= 0; if (h.barrier) h.speedMul = .72; },
    fire(g, h, dt, I) {
      if (!I.fire || h.barrier || h.fireCd > 0) return; h.fireCd = .85; h.swing = .3; g.ev('swing', { h, x: h.x, y: h.y, r: 125 });
      for (const e of g.cone(h, 110, 1.05)) { const a = Math.atan2(e.y - h.y, e.x - h.x); g.hurt(e, 75, h, { kx: Math.cos(a) * 190, ky: Math.sin(a) * 190 }); } g.smash(h, 110, 1.05, 75);
    },
    shift(g, h) { h.barrier = false; h.act = { type: 'charge', t: .95, ang: h.aim, noMove: true }; },
    e(g, h) { g.shoot(h, { kind: 'fire', v: 720, r: 20, dmg: 90, life: 1.1, pierce: true, noBarrier: true }); },
    q(g, h) {
      h.barrier = false; h.act = { type: 'slam', t: .32, noMove: true, done: () => {
        g.ev('quake', { x: h.x, y: h.y, a: h.aim, r: 380 });
        for (const e of g.cone(h, 380, .75)) if (g.clear(h.x, h.y, e, h.team)) { g.hurt(e, 70, h); e.stun = 2.2; }
      } };
    },
    bot(g, h, c) {
      const I = h.input, threat = g.enemies(h).filter(e => dist(e, h) < 800 && g.world.sight(e.x, e.y, h.x, h.y)), near = c.target && c.d < 125;
      if (near) I.fire = true; else if (threat.length && h.barHp > 150) I.alt = true;
      if (!c.target) return;
      if (c.d < 420 && c.d > 120 && h.cd.shift <= 0 && c.clear && Math.random() < .02 && h.hp > h.max * .5 && dist(c.target, c.obj) < 480) { I.shift = true; I.alt = false; }
      if (c.d < 600 && h.cd.e <= 0 && Math.random() < .04) I.e = true;
      if (g.cone(h, 340, .7).filter(e => g.clear(h.x, h.y, e, h.team)).length >= (g.overtime ? 1 : 2)) I.q = true;
    },
  },
  goura: {
    fire(g, h, dt, I) {
      h.zap = null; if (!I.fire || h.reload || h.ammo <= 0) return; h.ammo -= 20 * dt; h.zap = []; const z = h.fireCd <= 0; if (z) { h.fireCd = .1; g.ev('zap', { h, x: h.x, y: h.y }); }
      for (const e of g.cone(h, 215, .6)) { const d = dist(e, h), c = g.cast(h.x, h.y, (e.x - h.x) / d, (e.y - h.y) / d, d, h.team, { noHero: true }); if (c.k) continue; h.zap.push(e); if (z) g.hurt(e, 10.6, h); } if (z) g.smash(h, 200, .6, 10.6);
    },
    alt(g, h) { const c = Math.cos(h.aim), s = Math.sin(h.aim), q = g.cast(h.x, h.y, c, s, 620, h.team, { r: 8 }); g.ev('bolt', { x: h.x, y: h.y, x2: q.x, y2: q.y }); if (q.k === 'hero') g.hurt(q.h, 60, h); else if (q.z || q.h) g.absorb(q, 60, h); },
    shift(g, h) {
      const I = h.input, d = Math.min(440, hyp(I.ax - h.x, I.ay - h.y)), a = h.aim; let x = h.x, y = h.y;
      for (let k = d; k > 20; k -= 12) { const X = h.x + Math.cos(a) * k, Y = h.y + Math.sin(a) * k; if (!g.bad(h, X, Y)) { x = X; y = Y; break; } }
      g.leap(h, x, y, .3 + d / 1100, () => { g.boom(h.x, h.y, 120, 55, h, 260, 'dust'); if (h.buff.rage > 0) h.cd.shift = 1.5; }); return true;
    },
    e(g, h) { g.zones.push({ k: 'dome', x: h.x, y: h.y, r: 150, hp: 650, max: 650, t: 7, T: 7, team: h.team }); },
    q(g, h) { h.buff.rage = 10; h.over += 650; h.overT = 10; h.ammo = 100; h.cd.shift = 0; },
    bot(g, h, c) {
      const I = h.input; if (!c.target) return; if (c.d < 215) I.fire = true; else if (c.clear && Math.random() < .05) I.alt = true;
      const want = h.hp > h.max * .45 || h.buff.rage > 0;
      if (h.cd.shift <= 0 && want && c.d > 190 && c.d < 460 && dist(c.target, c.obj) < 420 && Math.random() < .05) I.shift = true;
      if (h.cd.e <= 0 && c.d < 450 && h.hp < h.max * .8 && g.t - h.lastHit < 1) I.e = true;
      if (c.d < 300 && (h.hp < h.max * .6 || c.count >= 2)) I.q = true;
    },
  },
  ren: {
    tick(g, h, dt, I) { h.sprint = I.shift && !I.fire && hyp(I.mx, I.my) > .1; if (h.sprint) h.speedMul = 1.45; },
    fire(g, h, dt, I) {
      if (!I.fire || !g.ready(h)) return; h.fireCd = .11; h.ammo--; let a = h.aim + rnd(-.022, .022);
      if (h.buff.visor > 0) { let b = null, s = .9; for (const e of g.enemies(h)) { const d = Math.abs(angDiff(Math.atan2(e.y - h.y, e.x - h.x), h.aim)); if (d < s && dist(e, h) < 850 && !g.hidden(e, h) && g.world.sight(h.x, h.y, e.x, e.y, g.world.solid)) { s = d; b = e; } } if (b) a = Math.atan2(b.y - h.y, b.x - h.x); if (h.ammo <= 0) h.ammo = 30; }
      const q = g.cast(h.x, h.y, Math.cos(a), Math.sin(a), 950, h.team), fall = clamp(1 - (q.t - 450) / 700, .5, 1); g.ev('tracer', { h, x: h.x, y: h.y, x2: q.x, y2: q.y });
      if (q.k === 'hero') { const crit = q.off < .3; g.hurt(q.h, 13.2 * fall * (crit ? 1.5 : 1), h, { crit }); } else if (q.k === 'bar' || q.k === 'dome') g.absorb(q, 13.2 * fall, h);
    },
    alt(g, h) { g.shoot(h, { kind: 'rocket', v: 950, r: 7, dmg: 105, splash: 95, knock: 200, life: 1.1 }); },
    shift() { return false; },
    e(g, h) { g.zones.push({ k: 'field', x: h.x, y: h.y, r: 125, t: 5.5, T: 5.5, team: h.team, src: h }); },
    q(g, h) { h.buff.visor = 6; h.ammo = 30; h.reload = 0; },
    bot(g, h, c) {
      const I = h.input; if (c.target && c.clear) { I.fire = c.on; if (c.d < 600 && c.on && Math.random() < .03) I.alt = true; if (c.d < 650 && (c.count >= 2 || g.overtime)) I.q = true; }
      else if (!c.target) I.shift = true; if (h.hp < h.max * .55 && g.t - h.lastHit < 3) I.e = true;
    },
  },
  tsubame: {
    tick(g, h, dt) { if (h.charges < 3) { h.chT = (h.chT || 0) + dt; if (h.chT >= 3) { h.chT = 0; h.charges++; } } },
    fire(g, h, dt, I) {
      if (!I.fire || !g.ready(h)) return; h.fireCd = .05; h.ammo--; h.side = -(h.side || 1); const a = h.aim + rnd(-.06, .06), q = g.cast(h.x, h.y, Math.cos(a), Math.sin(a), 520, h.team), fall = clamp(1 - (q.t - 190) / 260, .25, 1);
      g.ev('tracer', { h, x: h.x, y: h.y, x2: q.x, y2: q.y, thin: 1 }); if (q.k === 'hero') { const crit = q.off < .3; g.hurt(q.h, 8.4 * fall * (crit ? 1.5 : 1), h, { crit }); } else if (q.k === 'bar' || q.k === 'dome') g.absorb(q, 8.4 * fall, h);
    },
    alt(g, h) { h.swing = .25; g.ev('swing', { h, x: h.x, y: h.y, r: 75 }); for (const e of g.cone(h, 62, .9)) { const a = h.aim; g.hurt(e, 45, h, { kx: Math.cos(a) * 160, ky: Math.sin(a) * 160 }); } g.smash(h, 62, .9, 45); },
    shift(g, h) { if (h.charges < 1) return false; h.charges--; const [dx, dy] = g.dirOf(h), x = h.x, y = h.y; [h.x, h.y] = g.blinkTo(h, h.x + dx * 190, h.y + dy * 190); g.ev('blink', { h, x, y, x2: h.x, y2: h.y }); h.cd.shift = .12; g.ev('cast', { h, k: 'shift', x, y }); return false; },
    e(g, h) { const q = h.hist[0]; if (!q) return false; const x = h.x, y = h.y; if (!g.bad(h, q[1], q[2])) { h.x = q[1]; h.y = q[2]; } h.hp = Math.max(h.hp, ...h.hist.map(k => k[3])); h.ammo = 40; h.reload = 0; h.invuln = .25; h.stun = 0; g.ev('blink', { h, x, y, x2: h.x, y2: h.y, back: 1 }); },
    q(g, h) { g.shoot(h, { kind: 'bomb', v: 620, r: 9, dmg: 0, life: .45 }); },
    bot(g, h, c) {
      const I = h.input; if (h.hp < h.max * .4 && g.t - h.lastHit < 1) I.e = true;
      if (!c.target) { if (c.far > 700 && h.charges === 3 && Math.random() < .03) I.shift = true; return; }
      if (c.clear && c.d < 380) I.fire = c.on; if (c.d < 75) I.alt = true;
      if (c.d > 230 && c.d < 480 && h.charges > 1 && Math.random() < .04) I.shift = true; if (g.t - h.lastHit < .3 && h.charges && Math.random() < .03) I.shift = true;
      if (c.d < 190 && c.on && (c.target.def.role !== 'tank' || c.count > 1)) I.q = true;
    },
  },
  shigure: {
    tick(g, h, dt) {
      if (h.queue > 0) { h.queueT -= dt; if (h.queueT <= 0) { h.queueT = .13; h.queue--; g.shoot(h, { kind: 'arrow', v: 1250, r: 5, dmg: 52, crit: 1.4, life: .8 }); g.ev('bow', { h, x: h.x, y: h.y }); } }
    },
    fire(g, h, dt, I) {
      if (I.fire && h.fireCd <= 0 && !h.queue) { h.draw = Math.min(1, h.draw + dt / .85); h.speedMul = .75; }
      else if (h.draw > 0) { const d = h.draw; h.draw = 0; if (d > .08 && !h.queue) { h.fireCd = .28; g.shoot(h, { kind: 'arrow', v: 800 + 900 * d, r: 5, dmg: 32 + 84 * d, crit: 1.7, life: .9 }); g.ev('bow', { h, x: h.x, y: h.y }); } }
    },
    alt(g, h) { h.queue = 3; h.queueT = 0; h.draw = 0; },
    shift(g, h) { const [dx, dy] = g.dirOf(h); h.act = { type: 'dash', t: .22, v: 820, dx, dy, noMove: true }; h.draw = 0; },
    e(g, h) { g.ev('sonar', { x: h.x, y: h.y, team: h.team, r: 620 }); for (const e of g.enemies(h)) if (dist(e, h) < 620) e.reveal = 6; },
    q(g, h) { g.shoot(h, { kind: 'meteor', v: 430, r: 92, dmg: 330, life: 4.2 }); },
    bot(g, h, c) {
      const I = h.input; if (c.target && c.clear) { I.fire = !(h.draw >= h.ai.pull && c.on); if (!I.fire) h.ai.pull = rnd(.7, 1); if (c.d < 300 && c.on) I.alt = true; if (c.d < 170 && h.cd.shift <= 0) { I.shift = true; I.mx = -Math.cos(h.aim); I.my = -Math.sin(h.aim); } }
      else I.fire = h.draw > 0 && !!c.target; if (!h.ai.pull) h.ai.pull = .9;
      if (c.d < 700 && c.target) { I.e = Math.random() < .02; const n = g.enemies(h).filter(e => Math.abs(angDiff(Math.atan2(e.y - h.y, e.x - h.x), h.aim)) < .22 && dist(e, h) < 1000).length; if (n >= 2 || (g.overtime && n)) I.q = true; }
    },
  },
  misago: {
    tick(g, h, dt, I, P) { // 右クリック: 短く押すと切り替え、長押しなら離したときに解除
      const b = h.buff; if (I.alt && !P.alt) { h.altT = 0; h.altOn = !(b.scope > 0); b.scope = h.altOn ? 1 : 0; h.draw = 0; } else if (I.alt) h.altT += dt; else if (P.alt && h.altOn) { h.altOn = false; if (h.altT > .35) b.scope = 0; }
      if (!(b.scope > 0)) { h.draw = 0; return; } b.scope = 1; h.speedMul = 0; if (h.fireCd <= 0 && !h.reload) h.draw = Math.min(1, h.draw + dt / (b.eagle > 0 ? .2 : .8));
    },
    fire(g, h, dt, I, P) {
      if (!I.fire || !g.ready(h)) return;
      if (h.buff.scope > 0) { if (P.fire) return; const d = h.draw; h.draw = 0; h.ammo--; h.fireCd = .4; g.gun(h, h.aim, { len: 1700, dmg: 42 + 100 * d, full: 1700, far: 1800, min: 1, crit: 1.7, kind: 'snipe' }); return; }
      h.fireCd = .3; h.ammo--; g.gun(h, h.aim + rnd(-.02, .02), { len: 700, dmg: 29, full: 300, far: 700, min: .4, crit: 1.3 });
    },
    shift(g, h) { h.buff.scope = 0; const [, , d] = g.toCursor(h, 360), x = h.x, y = h.y; if (!g.hop(h, h.aim, d, .12)) return false; g.ev('thread', { h, x, y, x2: h.act.x1, y2: h.act.y1, kind: 'guard' }); },
    e(g, h) { for (const z of g.zones) if (z.k === 'trap' && z.src === h) z.t = 0; const [x, y] = g.blinkTo(h, ...g.toCursor(h, 120)); g.zones.push({ k: 'trap', x, y, r: 36, t: 45, T: 45, team: h.team, src: h }); },
    q(g, h) { h.buff.eagle = 7; h.ammo = h.def.ammo; h.reload = 0; g.ev('sonar', { x: h.x, y: h.y, team: h.team, r: 900 }); for (const e of g.enemies(h)) e.reveal = Math.max(e.reveal, 7); },
    bot(g, h, c) {
      const I = h.input, A = h.ai, on = h.buff.scope > 0, t = c.target, hot = t && c.d < 230, safe = g.onObj(h.team) > 0 || !g.overtime || c.far < g.objective().r; if (t && c.clear) A.idle = 0; else A.idle = (A.idle || 0) + 1;
      if (!on && safe && t && c.clear && c.d > 280 && c.d < 1000 && g.t - h.lastHit > .8 && c.far < 900) I.alt = true; else if (on && (hot || !safe || A.idle > 40 || (g.t - h.lastHit < .3 && h.hp < h.max * .6))) I.alt = true;
      if (on) { if (t && c.clear && c.on && h.draw >= (A.pull || .9) && Math.abs(angDiff(Math.atan2(t.y - h.y, t.x - h.x), h.aim)) < t.r * .8 / c.d) { I.fire = true; A.pull = rnd(.6, .95); } } else if (t && c.clear && c.d < 600) I.fire = c.on;
      if (hot && h.cd.shift <= 0 && g.t - h.lastHit < 1) { I.shift = true; I.ax = 2 * h.x - t.x; I.ay = 2 * h.y - t.y; return; }
      if (h.cd.e <= 0 && c.far < 600 && (hot || Math.random() < .01)) I.e = true; if (t && c.clear && on && (c.count >= 2 || g.overtime)) I.q = true;
    },
  },
  ruri: { // h.chT = 反射レーザーのゲージ(0〜100)
    fire(g, h, dt, I) {
      if (!I.fire || h.reload || h.ammo <= 0) return; const k = h.buff.prism > 0; if (!k) h.ammo -= 13 * dt; if (h.fireCd > 0) return; h.fireCd = .1; g.ev('zap', { h, x: h.x, y: h.y, kind: 'laser' });
      if (k) { g.prism(h, 15, 1900, 5); return; }
      const q = g.cast(h.x, h.y, Math.cos(h.aim), Math.sin(h.aim), 560, h.team, { r: 4 }), D = 11;
      if (q.k === 'hero') h.chT = Math.min(100, h.chT + g.hurt(q.h, D, h) * .4); else if (q.k === 'bar' || q.k === 'dome') { g.absorb(q, D, h); h.chT = Math.min(100, h.chT + D * .2); }
    },
    alt(g, h) { if (h.chT < 100) return false; h.chT = 0; for (const [x, y, x2, y2] of g.prism(h, 105, 2400, 6).segs) g.ev('prism', { src: h, x, y, x2, y2 }); },
    shift(g, h) { const [dx, dy] = g.dirOf(h); h.act = { type: 'dash', t: .2, v: 860, dx, dy, noMove: true }; },
    e(g, h) { h.over = Math.max(h.over, 75); h.overT = 4; h.chT = Math.min(100, h.chT + 50); g.ev('sonar', { x: h.x, y: h.y, team: h.team, r: 70 }); },
    q(g, h) { h.buff.prism = 5; h.ammo = h.def.ammo; h.reload = 0; },
    bot(g, h, c) {
      const I = h.input, t = c.target; if (!t) return; if (c.clear && c.d < 560) I.fire = c.on;
      if (h.chT >= 100 && c.d < 900) { if (c.clear && c.on) I.alt = true; else if (!c.clear && Math.random() < .25) { const a = rnd(TAU); if (g.rays(h.x, h.y, a, h.team, 1500, 3).segs.some(([x, y, x2, y2]) => { const L = hyp(x2 - x, y2 - y) || 1; return rayCircle(x, y, (x2 - x) / L, (y2 - y) / L, t.x, t.y, t.r) < L; })) { I.ax = h.x + Math.cos(a) * 300; I.ay = h.y + Math.sin(a) * 300; I.alt = true; return; } } }
      if (h.chT < 50 && c.clear && c.d < 560 && g.t - h.lastHit < 1) I.e = true; if (c.d < 180 && h.cd.shift <= 0 && g.t - h.lastHit < .6 && Math.random() < .1) { I.shift = true; I.mx = -Math.cos(h.aim); I.my = -Math.sin(h.aim); }
      if (c.clear && c.d < 520 && (c.count >= 2 || g.overtime)) I.q = true;
    },
  },
  beigun: { // h.lock=ロックオン中の相手、h.lockC=合わせている途中の相手、h.draw=その進み具合
    tick(g, h, dt, I) {
      const see = e => !e.dead && !g.hidden(e, h) && Math.abs(e.x - h.x) < 760 && Math.abs(e.y - h.y) < 450 && g.world.sight(h.x, h.y, e.x, e.y); // だいたい画面に映る範囲
      if (h.lock) { if (h.lock.dead) h.lock = null; else if (see(h.lock)) h.lockOff = 0; else if ((h.lockOff += dt) > .2) h.lock = null; }
      let c = null, bd = 1e9; for (const e of g.enemies(h)) { const d = hyp(e.x - I.ax, e.y - I.ay); if (d < e.r + 24 && d < bd && see(e)) { bd = d; c = e; } }
      if (c && c !== h.lock) { if (h.lockC !== c) { h.lockC = c; h.draw = 0; } h.draw += dt / .7; if (h.draw >= 1) { h.lock = c; h.lockC = null; h.lockOff = h.draw = 0; g.ev('lock', { src: h, h: c, x: c.x, y: c.y }); } }
      else if (h.lockC) { h.draw -= dt * 2; if (h.draw <= 0 || h.lockC.dead) { h.draw = 0; h.lockC = null; } }
    },
    fire(g, h, dt, I) {
      if (!I.fire || !h.lock || h.fireCd > 0) return; h.fireCd = .13; const s = h.side = -(h.side || 1), a = Math.atan2(h.lock.y - h.y, h.lock.x - h.x) + s * rnd(.25, .6);
      g.shoot(h, { kind: 'missile', x: h.x - Math.sin(h.aim) * s * 14, y: h.y + Math.cos(h.aim) * s * 14, ang: a, v: 680, r: 6, dmg: 32, life: 2.2, tgt: h.lock, turn: 8 }); g.ev('bow', { h, x: h.x, y: h.y });
    },
    e(g, h) { g.squad(h); },
    q(g, h) { const [x, y] = g.toCursor(h, 800); g.zones.push({ k: 'nuke', x, y, r: NUKE.r, t: NUKE.t, T: NUKE.t, hp: 100, max: 100, team: h.team, src: h }); },
    bot() {},
  },
  buka: { tick(g, h) { h.barrier = h.barHp > 0 && h.barOff <= 0; }, fire() {}, bot() {} },
  yuujiro: {
    tick(g, h, dt) {
      if (!(h.pT > 0)) return; h.pT -= dt; const c = Math.cos(h.aim), s = Math.sin(h.aim), R = FIST.r, w = g.cast(h.x, h.y, c, s, FIST.reach, h.team, { noHero: true }), L = w.t; // 拳: 体から先端までの太い線
      if ((w.k === 'bar' || w.k === 'dome') && !h.pWall) { h.pWall = true; g.absorb(w, FIST.dmg, h); }
      for (const e of g.enemies(h)) if (!h.pHit.has(e)) { const u = clamp((e.x - h.x) * c + (e.y - h.y) * s, 0, L); if (hyp(e.x - h.x - c * u, e.y - h.y - s * u) < R + e.r) { h.pHit.set(e, dist(e, h)); g.hurt(e, FIST.dmg, h, { crit: true }); g.ev('smack', { src: h, x: lerp(h.x + c * L, e.x, .5), y: lerp(h.y + s * L, e.y, .5) }); } }
      if (h.pT <= 0) { h.pT = 0; if (!h.pWall) { g.shoot(h, { kind: 'shockwave', x: h.x + c * L, y: h.y + s * L, v: 640, r: 30, dmg: 75, life: .85, pierce: true, near: h.pHit, hit: new Set(h.pHit.keys()) }); g.ev('wave', { x: h.x + c * L, y: h.y + s * L, a: h.aim, r: 90 }); } }
    },
    fire(g, h, dt, I) { if (!I.fire || h.fireCd > 0) return; h.fireCd = .55; h.swing = .3; h.pT = .16; h.pHit = new Map(); h.pWall = false; g.smash(h, FIST.reach, .5, FIST.dmg); g.ev('punch', { h, x: h.x, y: h.y }); },
    e(g, h) { return g.summon(h); },
    q(g, h) { g.callAll(h); },
    bot() {},
  },
  minamo: {
    tick(g, h, dt, I) {
      if (I.alt) { let t = h.link && !h.link.dead && dist(h.link, h) < 430 && h.linkOn && g.world.sight(h.x, h.y, h.link.x, h.link.y) ? h.link : null; if (!t) t = g.near(h, g.allies(h).filter(a => g.world.sight(h.x, h.y, a.x, a.y)), 390); h.link = t; h.linkOn = !!t; if (t) { h.beam = t; g.healHero(t, 125 * dt, h, true); } } else h.linkOn = false;
      if (h.buff.tide > 0) { h.speedMul = 1.15; for (const a of g.heroes) if (a.team === h.team && !a.dead && dist(a, h) < 340) g.healHero(a, 145 * dt, h, true); }
    },
    fire(g, h, dt, I) { if (!I.fire || h.beam || !g.ready(h)) return; h.fireCd = .24; h.ammo--; g.shoot(h, { kind: 'water', v: 760, r: 7, dmg: 23, life: .85, home: 2.6, spread: .02 }); g.ev('water', { h, x: h.x, y: h.y }); },
    shift(g, h) { const t = g.near(h, g.allies(h), 720); if (!t || dist(t, h) < 90) return false; const a = Math.atan2(h.y - t.y, h.x - t.x); let x = t.x, y = t.y; for (let i = 0; i < 8; i++) { const b = a + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * .7, X = t.x + Math.cos(b) * 62, Y = t.y + Math.sin(b) * 62; if (!g.bad(h, X, Y)) { x = X; y = Y; break; } } g.leap(h, x, y, .15 + dist(t, h) / 1300); },
    e(g, h) { const d = g.heroes.filter(a => a.team === h.team && a.dead && !a.summon && !a.fell && a.respawn > 1 && dist(a, h) < 110)[0]; if (!d) return false; h.act = { type: 'revive', t: 1.1, T: 1.1, who: d, noMove: true }; },
    q(g, h) { h.buff.tide = 8; },
    bot(g, h, c) {
      const I = h.input, hurtA = c.heal; if (hurtA && dist(hurtA, h) < 400) { I.alt = true; I.ax = hurtA.x; I.ay = hurtA.y; c.aimed = true; if (h.link && h.link !== hurtA && h.link.hp > h.link.max * .9) I.alt = false; }
      else if (c.target && c.clear && c.d < 560) I.fire = c.on;
      if (hurtA && dist(hurtA, h) > 300 && h.cd.shift <= 0) { I.shift = true; I.ax = hurtA.x; I.ay = hurtA.y; c.aimed = true; }
      if (h.cd.e <= 0 && g.heroes.some(a => a.team === h.team && a.dead && !a.summon && !a.fell && a.respawn > 1.5 && dist(a, h) < 105)) I.e = true;
      if (g.allies(h).filter(a => a.hp < a.max * .6 && dist(a, h) < 330).length >= 2) I.q = true;
    },
  },
  kohaku: {
    tick(g, h, dt) {
      const amp = h.buff.amp > 0;
      for (const a of g.heroes) if (a.team === h.team && !a.dead && dist(a, h) < 290) { if (h.song === 'heal') g.healHero(a, (amp ? 58 : 17) * (a === h ? .7 : 1) * dt, h, true); else { a.buff.speed = .2; a.buff.amp = Math.max(a.buff.amp || 0, amp ? .1 : 0); } }
      if (h.queue > 0) { h.queueT -= dt; if (h.queueT <= 0) { h.queueT = .07; h.queue--; h.ammo--; g.shoot(h, { kind: 'note', v: 820, r: 7, dmg: 18, crit: 1.4, life: .9, spread: .03 }); g.ev('note', { h, x: h.x, y: h.y }); } }
    },
    fire(g, h, dt, I) { if (!I.fire || !g.ready(h) || h.queue) return; h.fireCd = .62; h.queue = Math.min(4, h.ammo); h.queueT = 0; },
    alt(g, h) { g.ev('wave', { x: h.x, y: h.y, a: h.aim, r: 210 }); for (const e of g.cone(h, 190, .7)) { const a = Math.atan2(e.y - h.y, e.x - h.x); g.hurt(e, 35, h, { kx: Math.cos(a) * 980, ky: Math.sin(a) * 980 }); } },
    shift(g, h) { h.song = h.song === 'heal' ? 'speed' : 'heal'; },
    e(g, h) { h.buff.amp = 3; g.ev('sonar', { x: h.x, y: h.y, team: h.team, r: 290 }); },
    q(g, h) { g.ev('sonar', { x: h.x, y: h.y, team: h.team, r: 520 }); for (const a of g.heroes) if (a.team === h.team && !a.dead && dist(a, h) < 520) { a.over += 450; a.overT = 2.5; } },
    bot(g, h, c) {
      const I = h.input; if (c.target && c.clear && c.d < 480) I.fire = c.on; if (c.target && c.d < 180) I.alt = true;
      const hurtN = g.allies(h).filter(a => a.hp < a.max * .75 && dist(a, h) < 290).length, want = hurtN || h.hp < h.max * .8 || c.far < 500 ? 'heal' : 'speed'; if (want !== h.song && h.cd.shift <= 0) I.shift = true;
      if (hurtN >= 1 && g.allies(h).some(a => a.hp < a.max * .55 && dist(a, h) < 290)) I.e = true;
      if (g.allies(h).filter(a => g.t - a.lastHit < 1 && a.hp < a.max * .65 && dist(a, h) < 500).length >= 2) I.q = true;
    },
  },
  ikari: {
    tick(g, h, dt) { if (h.buff.breath > 0) { h.speedMul = .8; g.healHero(h, 230 * dt, null, true); } },
    fire(g, h, dt, I) { if (!I.fire || !g.ready(h) || h.buff.breath > 0) return; h.fireCd = .78; h.ammo--; for (let i = 0; i < 8; i++) g.gun(h, h.aim + (i - 3.5) * .045 + rnd(-.02, .02), { len: 480, dmg: 13.5, full: 150, far: 430, min: .2, thin: 1 }); },
    alt(g, h) { g.shoot(h, { kind: 'hook', v: 1150, r: 13, dmg: 40, life: .5 }); g.ev('swing', { h, x: h.x, y: h.y, r: 60 }); },
    shift(g, h) { h.buff.breath = 1.2; g.ev('sonar', { x: h.x, y: h.y, team: h.team, r: 60 }); },
    e(g, h) { g.lob(h, 520, 640, { kind: 'barrel', r: 11, dmg: 75, splash: 125, knock: 300 }); },
    q(g, h) { const [x, y] = g.toCursor(h, 520); g.zones.push({ k: 'whirl', x, y, r: 230, t: 4, T: 4, team: h.team, src: h }); },
    bot(g, h, c) {
      const I = h.input; if (h.hp < h.max * .6 && g.t - h.lastHit < 2) I.shift = true; if (!c.target) return;
      if (c.clear && c.d < 300) I.fire = c.on; if (c.clear && c.on && c.d > 170 && c.d < 520 && Math.random() < .06) I.alt = true; if (c.clear && c.d < 480 && Math.random() < .02) I.e = true;
      if (g.enemies(h).filter(e => dist(e, c.target) < 210).length >= (g.overtime ? 1 : 2) && c.d < 500 && c.clear) I.q = true;
    },
  },
  touka: {
    fire(g, h, dt, I) { if (!I.fire || !g.ready(h)) return; h.fireCd = .46; h.ammo--; g.shoot(h, { kind: 'orb', v: 780, r: 9, dmg: 37, splash: 60, life: .8, spread: .02 }); g.ev('water', { h, x: h.x, y: h.y }); },
    alt(g, h) { const a = g.near(h, g.allies(h), 560) || h; a.over = Math.max(a.over, 200); a.overT = 3.5; g.ev('thread', { h, x: h.x, y: h.y, x2: a.x, y2: a.y, kind: 'guard' }); g.ev('sonar', { x: a.x, y: a.y, team: h.team, r: 70 }); },
    shift(g, h) { const [dx, dy] = g.dirOf(h); h.act = { type: 'dash', t: .26, v: 760, dx, dy, noMove: true }; },
    e(g, h) { h.over = Math.max(h.over, 170); h.overT = 3; g.ev('wave', { x: h.x, y: h.y, a: h.aim, r: 240 }); for (const e of g.cone(h, 220, .8)) { const a = Math.atan2(e.y - h.y, e.x - h.x); g.hurt(e, 45, h, { kx: Math.cos(a) * 720, ky: Math.sin(a) * 720 }); } },
    q(g, h) { g.zones.push({ k: 'ward', x: h.x, y: h.y, r: 270, t: 8, T: 8, team: h.team, src: h }); },
    bot(g, h, c) {
      const I = h.input, hurt = g.allies(h).filter(a => dist(a, h) < 540 && g.t - a.lastHit < 1 && a.hp < a.max * .7).sort((a, b) => a.hp - b.hp)[0];
      if (h.cd.alt <= 0 && (hurt || (h.hp < h.max * .5 && g.t - h.lastHit < 1))) { I.alt = true; const q = hurt || h; I.ax = q.x; I.ay = q.y; return; }
      if (!c.target) return; if (c.clear && c.d < 560) I.fire = c.on; if (c.d < 200 && c.on) I.e = true; if (c.d > 350 && c.far > 300 && Math.random() < .01) I.shift = true;
      if (c.count >= 2 && c.far < 260 && g.t - h.lastHit < 1) I.q = true;
    },
  },
  hibana: {
    fire(g, h, dt, I) { if (!I.fire || !g.ready(h)) return; h.fireCd = .63; h.ammo--; g.shoot(h, { kind: 'firework', v: 820, r: 7, dmg: 93, splash: 92, knock: 60, life: 1, boom: 'fw' }); g.ev('bow', { h, x: h.x, y: h.y }); },
    alt(g, h) { g.lob(h, 560, 800, { kind: 'ember', r: 7, end: p => g.zones.push({ k: 'burn', x: p.x, y: p.y, r: 105, t: 4, T: 4, team: h.team, src: h }) }); },
    shift(g, h) { const [dx, dy] = g.dirOf(h); g.ev('boom', { x: h.x, y: h.y, r: 50, kind: 'dust' }); return g.hop(h, Math.atan2(dy, dx), 320, .22); },
    e(g, h) { g.shoot(h, { kind: 'shock', v: 1000, r: 9, dmg: 40, splash: 125, knock: 640, life: .8 }); },
    q(g, h) { const [x, y] = g.toCursor(h, 800); g.zones.push({ k: 'rain', x, y, r: 215, t: 3.4, T: 3.4, team: h.team, src: h }); },
    bot(g, h, c) {
      const I = h.input; if (!c.target) return; if (c.clear && c.d < 760) I.fire = c.on; if (c.clear && c.d < 540 && Math.random() < .03) I.alt = true;
      if (c.d < 190) { if (c.on) I.e = true; if (h.cd.shift <= 0 && g.t - h.lastHit < .6 && Math.random() < .1) { I.shift = true; I.mx = -Math.cos(h.aim); I.my = -Math.sin(h.aim); } }
      if (c.d < 780 && g.enemies(h).filter(e => dist(e, c.target) < 200).length >= (g.overtime ? 1 : 2)) I.q = true;
    },
  },
  zenmai: {
    fire(g, h, dt, I) { if (!I.fire || !g.ready(h)) return; h.fireCd = .13; h.ammo--; g.gun(h, h.aim + rnd(-.03, .03), { len: 680, dmg: 13.5, full: 320, far: 680, min: .35, crit: 1.5, thin: 1 }); },
    alt(g, h) { g.shoot(h, { kind: 'disc', v: 760, r: 15, dmg: 60, life: 1, pierce: true }); },
    shift(g, h) { h.buff.haste = 2.5; },
    e(g, h) { for (const z of g.zones) if (z.k === 'turret' && z.src === h && !z.big) z.t = 0; const [x, y] = g.toCursor(h, 90); g.turret(h, x, y); },
    q(g, h) { for (let i = 0; i < 4; i++) { const a = h.aim + (i - 1.5) * 1; g.turret(h, h.x + Math.cos(a) * 85, h.y + Math.sin(a) * 85, { t: 14, T: 14, gap: .26, hp: 170, max: 170, big: 1 }); } },
    bot(g, h, c) {
      const I = h.input; if (c.far < 420 && h.cd.e <= 0 && !g.zones.some(z => z.k === 'turret' && z.src === h && !z.big && dist(z, h) < 350)) I.e = true;
      if (g.t - h.lastHit < .5 && h.hp < h.max * .6) I.shift = true; if (!c.target) return;
      if (c.clear && c.d < 620) I.fire = c.on; if (c.clear && c.on && c.d < 600 && Math.random() < .04) I.alt = true; if (c.clear && c.d < 480 && (c.count >= 2 || g.overtime)) I.q = true;
    },
  },
  oboro: {
    tick(g, h, dt, I) { if (h.buff.cloak > 0) { h.speedMul = 1.25; if (I.fire || I.alt || I.e || I.q) h.buff.cloak = 0; } if (h.buff.blade > 0) h.speedMul = 1.3; },
    fire(g, h, dt, I) {
      if (!I.fire || h.fireCd > 0) return;
      if (h.buff.blade > 0) { h.fireCd = .48; h.swing = .3; g.ev('swing', { h, x: h.x, y: h.y, r: 140 }); for (const e of g.cone(h, 120, 1)) g.hurt(e, 100, h); g.smash(h, 120, 1, 100); return; }
      if (!g.ready(h)) return; h.fireCd = .5; h.ammo--; for (const k of [-.055, 0, .055]) g.shoot(h, { kind: 'shuriken', v: 1050, r: 6, dmg: 26, crit: 1.4, life: .6, ang: h.aim + k }); g.ev('bow', { h, x: h.x, y: h.y });
    },
    alt(g, h) { const c = Math.cos(h.aim), s = Math.sin(h.aim), x = h.x, y = h.y; h.swing = .3; g.ev('swing', { h, x, y, r: 90 }); for (const e of g.cone(h, 215, .32)) g.hurt(e, 60, h); g.smash(h, 215, .32, 60); h.act = { type: 'dash', t: .18, v: 1150, dx: c, dy: s, noMove: true }; },
    shift(g, h) { h.buff.cloak = 3; g.ev('blink', { h, x: h.x, y: h.y, x2: h.x, y2: h.y }); },
    e(g, h) { g.ev('boom', { x: h.x, y: h.y, r: 150, kind: 'dust' }); for (const e of g.enemies(h)) if (dist(e, h) < 150 + e.r) { g.hurt(e, 20, h); e.buff.slow = 1.8; } },
    q(g, h) { h.buff.blade = 6; h.over += 120; h.overT = 6; h.fireCd = 0; },
    bot(g, h, c) {
      const I = h.input; if (!c.target) return; if (h.buff.blade > 0) { I.fire = c.d < 150; const a = Math.atan2(c.target.y - h.y, c.target.x - h.x); I.mx = Math.cos(a); I.my = Math.sin(a); if (c.clear && c.d > 130 && c.d < 260 && c.on) I.alt = true; return; }
      if (h.cd.shift <= 0 && ((c.d > 330 && c.d < 700 && h.hp > h.max * .6) || h.hp < h.max * .35) && Math.random() < .05) { I.shift = true; return; } if (h.buff.cloak > 0 && c.d > 210) return;
      if (c.clear && c.d < 480) I.fire = c.on; if (c.clear && c.on && c.d < 215) I.alt = true; if (c.d < 140) I.e = true; if (c.d < 260 && c.clear && (c.count >= 2 || g.overtime)) I.q = true;
    },
  },
  hanae: {
    fire(g, h, dt, I) { if (!I.fire || !g.ready(h)) return; h.fireCd = .3; h.ammo--; g.shoot(h, { kind: 'seed', v: 800, r: 6, dmg: 24, crit: 1.3, life: .85, spread: .02 }); g.ev('note', { h, x: h.x, y: h.y }); },
    alt(g, h) { g.lob(h, 540, 820, { kind: 'bud', r: 7, end: p => { g.ev('bloom', { x: p.x, y: p.y, r: 120 }); for (const a of g.heroes) if (!a.dead && dist(a, p) < 120 + a.r) { if (a.team === h.team) g.healHero(a, 86, h); else if (g.clear(p.x, p.y, a, h.team)) g.hurt(a, 32, h); } } }); },
    shift(g, h) { const d = Math.min(300, hyp(h.input.ax - h.x, h.input.ay - h.y)); return g.hop(h, h.aim, d, .2); },
    e(g, h) { g.shoot(h, { kind: 'root', v: 900, r: 11, dmg: 45, life: .75, slow: 2 }); },
    q(g, h) { g.zones.push({ k: 'tree', x: h.x, y: h.y, r: 300, t: 8, T: 8, team: h.team, src: h }); },
    bot(g, h, c) {
      const I = h.input, a = c.heal || (h.hp < h.max * .6 ? h : null);
      if (a && h.cd.alt <= 0 && dist(a, h) < 530 && g.world.sight(h.x, h.y, a.x, a.y, g.world.solid)) { I.alt = true; I.ax = a.x + a.vx * .3; I.ay = a.y + a.vy * .3; return; }
      if (c.target && c.clear && c.d < 560) I.fire = c.on; if (c.target && c.clear && c.on && c.d < 420 && Math.random() < .05) I.e = true; if (c.d < 160 && h.cd.shift <= 0) { I.shift = true; I.ax = 2 * h.x - I.ax; I.ay = 2 * h.y - I.ay; }
      if (g.allies(h).filter(q => q.hp < q.max * .6 && dist(q, h) < 290).length >= 2) I.q = true;
    },
  },
  tsumugi: {
    tick(g, h, dt, I) {
      h.queueT = Math.max(0, h.queueT - dt); if (!I.alt || h.queueT > 0) return; const t = g.near(h, g.allies(h).filter(a => a.hp < a.max && g.world.sight(h.x, h.y, a.x, a.y)), 580); if (!t) return;
      h.queueT = .8; g.healHero(t, 64, h); g.ev('thread', { h, x: h.x, y: h.y, x2: t.x, y2: t.y, kind: 'heal' });
    },
    fire(g, h, dt, I) { if (!I.fire || I.alt || !g.ready(h)) return; h.fireCd = .36; h.ammo--; g.gun(h, h.aim + rnd(-.008, .008), { len: 820, dmg: 33, full: 420, far: 820, min: .5, crit: 1.5 }); },
    shift(g, h) { const [dx, dy] = g.dirOf(h); h.act = { type: 'dash', t: .2, v: 800, dx, dy, noMove: true }; },
    e(g, h) { g.shoot(h, { kind: 'needle', v: 1100, r: 9, dmg: 35, life: .7, mark: 4 }); },
    q(g, h) { g.ev('sonar', { x: h.x, y: h.y, team: h.team, r: 560 }); for (const a of g.heroes) if (a.team === h.team && !a.dead && dist(a, h) < 560) a.buff.power = 7; },
    bot(g, h, c) {
      const I = h.input, a = c.heal; if (a && dist(a, h) < 570) { I.alt = true; I.ax = a.x; I.ay = a.y; } else if (c.target && c.clear && c.d < 650) { I.fire = c.on; if (c.on && c.d < 600 && Math.random() < .05) I.e = true; }
      if (c.d < 200 && g.t - h.lastHit < .6 && h.cd.shift <= 0) { I.shift = true; I.mx = -Math.cos(h.aim); I.my = -Math.sin(h.aim); } if (c.target && c.count >= 2 && g.allies(h).filter(q => dist(q, h) < 520).length >= 2) I.q = true;
    },
  },
};

// ---- ボットの思考 ----
function minionInput(g, h, dt) { // 盾持ちの部下: 呼んだ人の前に並び、同じ向きに盾を構える。呼んだ人が倒れたら目標の近くを守る
  const A = h.ai, I = h.input, W = g.world, o = h.owner, up = o && !o.dead; Object.assign(I, noInput());
  const row = g.heroes.filter(q => q.def.minion && q.owner === o && !q.dead), k = row.indexOf(h) - (row.length - 1) / 2; let want, gx, gy;
  if (up) { A.face = A.face ?? h.aim; want = o.aim; } else { const b = g.objective(), e = g.enemies(h).sort((a, b2) => dist(a, h) - dist(b2, h))[0]; want = e ? Math.atan2(e.y - h.y, e.x - h.x) : h.aim; gx = b.x + Math.cos(A.slot) * 110; gy = b.y + Math.sin(A.slot) * 110; }
  A.face = (A.face ?? h.aim) + clamp(angDiff(want, A.face ?? h.aim), -5 * dt, 5 * dt); const f = A.face + (up ? k * .62 : 0);
  if (up) { gx = o.x + Math.cos(A.face + k * .85) * 108; gy = o.y + Math.sin(A.face + k * .85) * 108; } I.ax = h.x + Math.cos(f) * 200; I.ay = h.y + Math.sin(f) * 200;
  if (W.blocked(gx, gy)) [gx, gy] = W.free(gx, gy); A.pathT -= dt; if (A.pathT <= 0) { A.pathT = .4; A.path = W.walkLine(h.x, h.y, gx, gy) ? null : W.path(h.x, h.y, gx, gy, g.spawnOf(1 - h.team)); }
  if (A.path && A.path.length) { let i = Math.min(A.path.length - 1, 14); while (i > 1 && !W.walkLine(h.x, h.y, A.path[i][0], A.path[i][1])) i--; [gx, gy] = A.path[i]; }
  const d = hyp(gx - h.x, gy - h.y); if (d > 8) { const s = Math.min(1, d / 30); I.mx = (gx - h.x) / d * s; I.my = (gy - h.y) / d * s; }
}
function botInput(g, h, dt) {
  if (h.def.minion) { minionInput(g, h, dt); return; }
  const A = h.ai, I = h.input, W = g.world, D = g.attract ? DIFFS.normal : h.team !== g.foe ? DIFFS.normal : DIFFS[g.diff], obj = g.objective();
  Object.assign(I, { mx: 0, my: 0, fire: false, alt: false, shift: false, e: false, q: false, reload: false });
  const sees = e => dist(e, h) < 1000 && !g.hidden(e, h) && (e.reveal > 0 || W.sight(h.x, h.y, e.x, e.y));
  A.t -= dt;
  if (A.t <= 0) {
    A.t = rnd(.14, .24); const old = A.target; let best = null, bs = 1e9, n = 0;
    for (const e of g.enemies(h)) {
      if (!sees(e)) continue; const d = dist(e, h); if (d < 650) n++;
      let s = d + e.hp * .35 + (e === old ? -130 : 0) + (e.def.role === 'tank' ? 110 : 0) + (e.def.role === 'sup' ? -60 : 0) + (e.invuln > 0 ? 500 : 0) + (W.sight(h.x, h.y, e.x, e.y, W.solid) ? 0 : 260);
      if (s < bs) { bs = s; best = e; }
    }
    A.count = n; if (best !== old) { A.target = best; A.seen = 0; }
    // 行き先を決める
    const mates = g.allies(h), low = h.hp < h.max * (h.def.role === 'tank' ? .25 : .38), pref = h.def.pref, od = dist(h, obj); let gx, gy;
    const slot = k => { const r = obj.r * A.slotR * k + (g.escort ? 55 : 0); return [obj.x + Math.cos(A.slot) * r, obj.y + Math.sin(A.slot) * r]; };
    if (Math.random() < .05) { A.slot = rnd(TAU); A.slotR = rnd(.2, .75); }
    [gx, gy] = slot(1); A.hold = false;
    const pack = low && !g.overtime ? W.packs.filter(p => p.t <= 0 && hyp(p.x - h.x, p.y - h.y) < 650).sort((a, b) => dist(a, h) - dist(b, h))[0] : null;
    const aliveUs = mates.length + 1, aliveThem = g.enemies(h).length, sp = g.spawnOf(h.team);
    A.heal = null;
    if (h.def.role === 'sup') {
      const c = mates.filter(a => a.hp < a.max * .88 && dist(a, h) < 760).sort((a, b) => (a.max - a.hp) * -1 + (b.max - b.hp) + (dist(a, h) - dist(b, h)) * .2)[0]; A.heal = c && (h.id !== 'minamo' || dist(c, h) < 700) ? c : null;
      const lead = A.heal || mates.find(a => a.def.role === 'tank') || mates.filter(a => a.def.role === 'dps')[0];
      if (lead && !g.overtime && dist(lead, sp) > 300) { const th = A.target || obj, a = Math.atan2(lead.y - th.y, lead.x - th.x) + Math.sin(g.t * .7 + h.uid) * .8; const R = h.id === 'kohaku' ? 95 : 170; gx = lead.x + Math.cos(a) * R; gy = lead.y + Math.sin(a) * R; }
    } else if (A.target && od < 620 && !g.overtime) {
      const t = A.target, d = dist(t, h);
      if (h.def.role === 'tank') { if (dist(t, obj) < 330) { gx = t.x; gy = t.y; } }
      else { const a = Math.atan2(h.y - t.y, h.x - t.x), shot = W.sight(h.x, h.y, t.x, t.y, W.solid); const R = shot ? pref : pref * .6; let X = t.x + Math.cos(a) * R, Y = t.y + Math.sin(a) * R; const od2 = hyp(X - obj.x, Y - obj.y); const M = pref > 400 ? 430 : 330; if (od2 > M) { X = lerp(obj.x, X, M / od2); Y = lerp(obj.y, Y, M / od2); } if (g.onObj(h.team) > 0 || A.count > 1) { gx = X; gy = Y; } void d; }
    }
    if (pack) { gx = pack.x; gy = pack.y; A.hold = true; }
    else if (aliveUs <= 2 && aliveThem >= 4 && od > 650 && !g.overtime) { gx = sp.x + sp.w / 2; gy = sp.y + sp.h / 2; }
    gx = clamp(gx, 40, W.w - 40); gy = clamp(gy, 40, W.h - 40);
    if (g.phase === 'setup') { gx = h.x; gy = h.y; if (g.escort && h.team !== g.atkTeam) { const q = W.at(520); gx = q.x + Math.cos(A.slot) * 200; gy = q.y + Math.sin(A.slot) * 120; } }
    A.goal = [gx, gy]; A.pathT -= .2;
    const walk = W.walkLine(h.x, h.y, gx, gy); if (walk) A.path = null; else if (!A.path || A.pathT <= 0) { A.pathT = .6; A.path = W.path(h.x, h.y, gx, gy, g.spawnOf(1 - h.team)); }
  }
  // 歩く
  let tx, ty; if (A.goal) {
    [tx, ty] = A.goal;
    if (A.path && A.path.length) { let i = Math.min(A.path.length - 1, 14); while (i > 1 && !W.walkLine(h.x, h.y, A.path[i][0], A.path[i][1])) i--;[tx, ty] = A.path[i]; if (dist(h, { x: A.path[0][0], y: A.path[0][1] }) < 34 && A.path.length > 1) A.path.shift(); }
    const d = hyp(tx - h.x, ty - h.y); if (d > 18) { const k = Math.min(1, d / 40); I.mx = (tx - h.x) / d * k; I.my = (ty - h.y) / d * k; }
  }
  // 引っかかったら横にずれる
  A.stT = (A.stT || 0) + dt; if (A.stT > .5) { const moved = hyp(h.x - (A.lx || 0), h.y - (A.ly || 0)); A.stuck = hyp(I.mx, I.my) > .5 && moved < 14 && !h.act && !h.stun ? .4 : 0; A.lx = h.x; A.ly = h.y; A.stT = 0; A.sd = pick([-1, 1]); }
  if (A.stuck > 0) { A.stuck -= dt; const a = Math.atan2(I.my, I.mx) + 1.4 * A.sd; I.mx = Math.cos(a); I.my = Math.sin(a); }
  const t = A.target && !A.target.dead ? A.target : null, c = { target: t, obj, d: 1e9, count: A.count || 0, heal: A.heal && !A.heal.dead ? A.heal : null, far: dist(h, obj), clear: false, on: false };
  A.nT -= dt; if (A.nT <= 0) { A.nT = rnd(.2, .45); A.nx = rnd(-1, 1) * D.err; }
  A.ne = lerp(A.ne || 0, A.nx, 1 - Math.exp(-7 * dt));
  let want = hyp(I.mx, I.my) > .1 ? Math.atan2(I.my, I.mx) : h.aim, R = 200;
  if (t) {
    A.seen += dt; c.d = dist(t, h); c.clear = W.sight(h.x, h.y, t.x, t.y, W.solid);
    const v = h.def.lead, k = v ? Math.min(.6, c.d / v) * .85 : 0; want = Math.atan2(t.y + t.vy * k - h.y, t.x + t.vx * k - h.x) + A.ne; R = c.d;
    A.strT -= dt; if (A.strT <= 0) { A.strT = rnd(.35, 1.1); A.str = -A.str; }
    if (c.clear && c.d < 650 && !A.hold && h.def.role !== 'tank') { const a = Math.atan2(t.y - h.y, t.x - h.x) + Math.PI / 2, s = A.str * .75; const X = h.x + Math.cos(a) * s * 50, Y = h.y + Math.sin(a) * s * 50; if (!W.blocked(X, Y)) { I.mx = I.mx * .7 + Math.cos(a) * s; I.my = I.my * .7 + Math.sin(a) * s; } else A.strT = 0; }
  } else if (h.def.role === 'tank' && c.far < 500) { const e = g.enemies(h).sort((a, b) => dist(a, h) - dist(b, h))[0]; if (e) want = Math.atan2(e.y - h.y, e.x - h.x); }
  A.face = A.face ?? h.aim; A.face += clamp(angDiff(want, A.face), -D.turn * dt, D.turn * dt); c.on = Math.abs(angDiff(want, A.face)) < .15 && A.seen > D.react;
  I.ax = h.x + Math.cos(A.face) * R; I.ay = h.y + Math.sin(A.face) * R;
  if (g.phase !== 'play') return;
  KITS[h.id].bot(g, h, c);
  if (!(h.ult >= h.def.ultCost)) I.q = false;
  if (I.q || I.e || I.shift) if (h.stun > 0) I.q = false;
  if (!t && h.def.ammo && h.ammo < h.def.ammo * .5) I.reload = true;
  for (const k of ['alt', 'shift', 'e', 'q']) if (I[k] && h.prev[k] && !(k === 'alt' && (h.id === 'gardo' || h.id === 'minamo' || h.id === 'tsumugi')) && !(k === 'shift' && h.id === 'ren')) I[k] = false;
}
if (typeof module !== 'undefined') module.exports = { Game, World };
