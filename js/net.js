// オンライン対戦の通信。部屋主の端末がゲームを計算し、参加者は操作を送って結果を受け取る。
// 画面には触らない。encodeSnap と Mirror は Node だけでも動く。
const NET_VER = 17, SNAP_HZ = 20, VIEW_DELAY = .11, BTN = ['alt', 'shift', 'e', 'q', 'reload'];
const WORLD_IDS = Object.keys(MAPS), PHASES = ['setup', 'play', 'end', 'over'], PROJ = ['arrow', 'water', 'note', 'rocket', 'bomb', 'fire', 'meteor', 'hook', 'barrel', 'orb', 'firework', 'ember', 'shock', 'nail', 'disc', 'shuriken', 'seed', 'bud', 'root', 'needle', 'shockwave', 'missile'], ZONES = ['field', 'dome', 'burn', 'tree', 'ward', 'whirl', 'rain', 'turret', 'trap', 'nuke'], BUFFS = ['slow', 'mark', 'power', 'guard', 'cloak', 'blade', 'haste', 'breath', 'scope', 'eagle', 'prism'], CART = ['idle', 'push', 'contested'];
const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;

function encodeSnap(g, n, gid = 0) { // 1回分の全状態。欠けても次の1回で追いつける。g=何試合目か
  return {
    n, g: gid, t: r3(g.t), r: g.round, w: WORLD_IDS.indexOf(g.world.id), ph: PHASES.indexOf(g.phase), pt: r2(g.phaseT), ot: +g.overtime, wi: g.wins, mw: g.matchWinner ?? -1, tm: r1(g.time || 0),
    P: g.point && !g.escort ? [g.point.owner, r3(g.point.cap), g.point.capTeam, r1(g.point.pct[0]), r1(g.point.pct[1]), +g.point.open, +g.point.contested] : 0,
    C: g.escort ? [r1(g.cart.s), +g.cart.check, CART.indexOf(g.cart.state), +!!g.cart.back] : 0,
    H: g.heroes.map(h => {
      const a = h.act, b = h.buff, fl = (h.dead && 1) | (h.fell && 2) | (h.stun > .2 && 4) | (h.invuln > 0 && 8) | (h.reveal > 0 && 16) | (b.rage > 0 && 32) | (b.visor > 0 && 64) | (b.tide > 0 && 128) | (b.amp > 0 && 256) | (h.song === 'speed' && 512) | (h.barrier && 1024) | (h.input.fire && 2048) | (h.input.fire && h.fireCd > 0 && 4096) | (h.human && 8192) | (a && 16384);
      return [h.uid, HERO_IDS.indexOf(h.id), r1(h.x), r1(h.y), Math.round(h.vx), Math.round(h.vy), r2(h.aim), fl, r1(h.hp), Math.round(h.over), Math.round(h.ult), r1(h.ammo), r2(Math.max(0, h.reload)), r1(h.cd.alt), r1(h.cd.shift), r1(h.cd.e), h.charges, r1(h.chT || 0), r2(h.draw), Math.round(h.barHp), r1(h.barOff), r1(Math.max(0, h.dead ? h.respawn : h.ttl || 0)), Math.round(h.sp || 0), Math.round(h.kx), Math.round(h.ky), a && a.type === 'leap' ? r2(a.z) : 0, a && a.type === 'revive' ? [a.who.uid, r2(a.t)] : 0, h.beam ? h.beam.uid : 0, h.id === 'goura' && h.zap ? h.zap.map(e => e.uid) : h.id === 'beigun' ? [h.lock ? h.lock.uid : 0, h.lockC ? h.lockC.uid : 0] : 0, h.ack || 0, BUFFS.reduce((m, k, i) => m | (b[k] > 0 ? 1 << i : 0), 0), h.team | (h.summon ? 2 : 0) | (h.ttl ? 4 : 0)];
    }),
    J: g.proj.map(p => [p.uid, PROJ.indexOf(p.kind), r1(p.x), r1(p.y), r2(p.dx), r2(p.dy), Math.round(p.v), p.r, p.team, r2(p.age)]),
    Z: g.zones.map(z => [ZONES.indexOf(z.k), r1(z.x), r1(z.y), z.r, Math.round(z.hp || 0), z.max || 0, z.team, r2(z.aim || 0)]), B: g.bombs.map(b => [r1(b.x), r1(b.y)]), K: g.world.packs.map(p => r1(Math.max(0, p.t))),
    S: n % 10 ? 0 : g.heroes.filter(h => !h.summon).map(h => [h.k, h.a, h.d, Math.round(h.dmg), Math.round(h.heal), h.name || '']),
  };
}
function encodeEvents(list) { return list.map(e => { const o = {}; for (const k in e) { const v = e[k]; o[k] = k === 'h' || k === 'src' ? (v ? v.uid : 0) : typeof v === 'number' ? r2(v) : v; } return o; }); }

// 参加者側のゲーム。Game と同じ形をしているので、描画とHUDはそのまま使える
class Mirror extends Game {
  constructor(init) { // init: {mode, diff, world, heroes:[[uid,heroIndex,team,name]], you}
    super({ attract: true }); this.mode = init.mode; this.diff = init.diff; this.attract = false; this.escort = init.mode !== 'control'; this.atkTeam = init.mode === 'defend' ? 1 : 0; this.events = []; this.heroes = [];
    for (const [uid, i, team, name] of init.heroes) { const h = this.add(HERO_IDS[i], team, false); h.uid = uid; h.name = name; }
    this.by = new Map(this.heroes.map(h => [h.uid, h])); this.player = this.by.get(init.you); this.player.human = true;
    this.cart = undefined; this.point = undefined; this.setWorld(init.world); this.phase = 'setup'; this.phaseT = 5; for (const h of this.heroes) this.place(h);
    this.buf = []; this.queue = []; this.pend = []; this.seq = 0; this.cnt = [0, 0, 0, 0, 0]; this.was = {}; this.ex = this.ey = 0; this.lastN = -1; this.fresh = true; this.gid = init.id;
  }
  setWorld(i) { this.world = new World(WORLD_IDS[i]); this.wi = i; this.proj = []; this.zones = []; this.bombs = []; if (this.escort) this.cart = { s: 0, ...this.world.at(0), check: false, state: 'idle' }; else { const [x, y, r] = this.world.map.point; this.point = { x, y, r, owner: -1, cap: 0, capTeam: -1, pct: [0, 0] }; } }
  onSnap(s, now) {
    if (!s || !Array.isArray(s.H) || s.g !== this.gid || s.n <= this.lastN) return; // 前の試合の遅れて届いた分は使わない
    this.lastN = s.n; s.at = now;
    const o = s.t - now; if (this.off === undefined || Math.abs(o - this.off) > .6) this.off = o; else this.off += (o - this.off) * .06;
    this.buf.push(s); if (this.buf.length > 30) this.buf.shift(); this.own(s);
  }
  onEvents(t, list) { const me = this.player.uid; for (const e of list) { if (e.src === me || (e.h === me && e.type !== 'kill' && e.type !== 'spawn')) this.play(e); else this.queue.push([t, e]); } }
  play(e) {
    e = { ...e }; for (const k of ['h', 'src']) if (k in e) e[k] = this.by.get(e[k]) || null; if (e.h === null && e.type !== 'block') return;
    if (e.type === 'hurt') { e.h.flash = .12; if (e.src) e.h.hurtBy.set(e.src, this.t); e.h.lastHit = this.t; }
    if (e.type === 'punch') e.h.swing = .3; if (e.type === 'swing') e.h.swing = e.h.id === 'tsubame' ? .25 : .3; if (e.type === 'kill') e.h.killer = e.src; if (e.type === 'tracer' && e.h.id === 'tsubame') e.h.side = -(e.h.side || 1);
    this.ev(e.type, e);
  }
  get viewT() { return this.viewAt; }
  // 自分の操作は待たずに動かし、結果が届いたら未確認の分だけやり直してずれを消す
  own(s) {
    const p = this.player, r = s.H.find(a => a[0] === p.uid); if (!r) return;
    const busy = r[7] & (1 | 4 | 16384), ack = r[29], px = p.x, py = p.y; this.pend = this.pend.filter(q => q[0] > ack);
    p.x = r[2]; p.y = r[3]; p.vx = r[4]; p.vy = r[5]; p.kx = r[23]; p.ky = r[24]; this.busy = !!busy; p.sp = r[22]; p.dead = !!(r[7] & 1);
    for (const a of s.H) { const e = this.by.get(a[0]); if (e && e !== p) { e.bx = a[2]; e.by = a[3]; } } // 当たり判定は届いた中で最新の位置を使う
    if (!busy) for (const [, I, dt] of this.pend) this.walk(p, I, p.sp, dt);
    const dx = px - p.x, dy = py - p.y; if (this.fresh || hyp(dx + this.ex, dy + this.ey) > 130 || p.dead) { this.ex = this.ey = 0; this.fresh = false; } else { this.ex += dx; this.ey += dy; }
  }
  tick(dt) { // 1/60秒ごと。送る内容を返す
    const p = this.player, I = p.input; this.seq++; BTN.forEach((k, i) => { if (I[k] && !this.was[k]) this.cnt[i] = (this.cnt[i] + 1) % 1000; this.was[k] = I[k]; });
    this.pend.push([this.seq, { mx: I.mx, my: I.my }, dt]); if (this.pend.length > 60) this.pend.shift();
    if (!p.dead && !(p.act && p.act.type === 'busy')) p.aim = Math.atan2(I.ay - p.y, I.ax - p.x); // 向きも待たずに変える
    if (!p.dead && !this.busy) this.walk(p, I, p.sp || 0, dt); const k = Math.exp(-13 * dt); this.ex *= k; this.ey *= k;
    return { g: this.gid, s: this.seq, x: r2(+I.mx), y: r2(+I.my), a: r1(I.ax), b: r1(I.ay), f: +!!I.fire, h: BTN.reduce((m, q, i) => m | (I[q] ? 1 << i : 0), 0), c: this.cnt, v: r3(this.viewAt || 0) };
  }
  view(now, dt) { // 少し過去の時点を、前後2回分の状態から補間して描く
    const B = this.buf; if (!B.length) return; const T = now + this.off - VIEW_DELAY; while (B.length > 2 && B[1].t <= T) B.shift();
    const a = B[0], b = B[1] || a, f = b === a ? 0 : clamp((T - a.t) / (b.t - a.t), 0, 1.5), L = B[B.length - 1]; this.viewAt = T; this.t = Math.max(T, 0); this.fresh ||= this.round !== a.r;
    if (this.wi !== a.w || this.round !== a.r) { this.setWorld(a.w); this.round = a.r; this.pend = []; }
    this.phase = PHASES[a.ph]; this.phaseT = a.pt; this.overtime = !!a.ot; this.wins = a.wi.map(Number); this.matchWinner = a.mw; this.time = +a.tm;
    if (a.P && this.point) Object.assign(this.point, { owner: a.P[0], cap: +a.P[1], capTeam: a.P[2], pct: [+a.P[3], +a.P[4]], open: !!a.P[5], contested: !!a.P[6] });
    if (a.C && this.cart) { const s = b.C && b.r === a.r ? lerp(a.C[0], b.C[0], f) : a.C[0]; Object.assign(this.cart, { s, check: !!a.C[1], state: CART[a.C[2]], back: !!a.C[3] }, this.world.at(s)); }
    if (this.heroes.some(h => h.summon && !a.H.some(A => A[0] === h.uid))) { this.heroes = this.heroes.filter(h => !h.summon || a.H.some(A => A[0] === h.uid)); this.by = new Map(this.heroes.map(h => [h.uid, h])); }
    for (const A of a.H) if (A[31] & 2 && !this.by.has(A[0])) { const h = this.add(HERO_IDS[A[1]], A[31] & 1, false); h.uid = A[0]; h.summon = true; h.name = ''; this.by.set(h.uid, h); } // 召喚された味方
    for (const A of a.H) { const h = this.by.get(A[0]); if (!h) continue; const mine = h === this.player, q = b.H.find(z => z[0] === A[0]) || A, jump = a.r !== b.r || (A[7] & 1) !== (q[7] & 1) || hyp(A[2] - q[2], A[3] - q[3]) > 110; this.fill(h, mine ? L.H.find(z => z[0] === A[0]) || A : A, mine); if (mine && h.reload) h.reload = Math.max(.01, h.reload - (now - L.at)); // ゲージをなめらかに進める
      if (!mine) { h.x = jump ? A[2] : lerp(A[2], q[2], f); h.y = jump ? A[3] : lerp(A[3], q[3], f); h.aim = A[6] + angDiff(q[6], A[6]) * Math.min(1, f); h.input.ax = h.x + Math.cos(h.aim) * 200; h.input.ay = h.y + Math.sin(h.aim) * 200; if (h.act && h.act.type === 'leap') h.act.z = lerp(A[25], q[25], f); h.vx = A[4]; h.vy = A[5]; }
      for (const k of ['flash', 'swing']) h[k] = Math.max(0, h[k] - dt); h.moveT += hyp(h.vx, h.vy) * dt; }
    const L0 = this.heroes.filter(h => !h.summon); for (const s of B) if (s.S && !s.used && s.t <= T + .2) { s.used = true; s.S.forEach((v, i) => { const h = L0[i]; if (h) [h.k, h.a, h.d, h.dmg, h.heal, h.name] = [+v[0], +v[1], +v[2], +v[3], +v[4], String(v[5]).slice(0, 12)]; }); }
    const src = b.r === a.r ? b : a, back = src.t - T; this.proj = []; for (const p of src.J) { const age = p[9] - back; if (age < 0) continue; this.proj.push({ uid: p[0], kind: PROJ[p[1]], x: p[2] - p[4] * p[6] * back, y: p[3] - p[5] * p[6] * back, dx: p[4], dy: p[5], r: p[7], team: p[8], age }); }
    this.zones = a.Z.map(z => ({ k: ZONES[z[0]], aim: z[7], x: z[1], y: z[2], r: z[3], hp: z[4], max: z[5], team: z[6] })); this.bombs = a.B.map(([x, y]) => ({ x, y })); a.K.forEach((t, i) => { if (this.world.packs[i]) this.world.packs[i].t = t; });
    while (this.queue.length && this.queue[0][0] <= T) this.play(this.queue.shift()[1]);
  }
  fill(h, A, mine) {
    const id = HERO_IDS[A[1]], F = A[7]; if (id && id !== h.id) { h.id = id; h.def = HEROES[id]; h.r = h.def.r; h.max = h.def.hp; }
    h.dead = !!(F & 1); h.fell = !!(F & 2); h.stun = F & 4 ? 1 : 0; h.invuln = F & 8 ? 1 : 0; h.reveal = F & 16 ? 1 : 0; h.buff.rage = F & 32 ? 1 : 0; h.buff.visor = F & 64 ? 1 : 0; h.buff.tide = F & 128 ? 1 : 0; h.buff.amp = F & 256 ? 1 : 0; h.song = F & 512 ? 'speed' : 'heal'; h.barrier = !!(F & 1024); h.fireCd = F & 4096 ? 1 : 0; h.human = !!(F & 8192); BUFFS.forEach((k, i) => { h.buff[k] = A[30] >> i & 1; });
    if (!mine) h.input.fire = !!(F & 2048);[h.hp, h.over, h.ult, h.ammo] = [A[8], A[9], A[10], A[11]]; h.reload = A[12]; h.cd.alt = A[13]; h.cd.shift = A[14]; h.cd.e = A[15]; h.charges = A[16]; h.chT = A[17]; h.draw = A[18]; h.barHp = A[19]; h.barOff = A[20]; h.respawn = A[21]; h.ttl = A[31] & 4 ? A[21] || .1 : 0;
    h.act = A[26] ? { type: 'revive', who: this.by.get(A[26][0]), t: A[26][1], T: 1.1 } : F & 16384 ? { type: A[25] > 0 ? 'leap' : 'busy', z: A[25] } : null; if (h.act && h.act.type === 'revive' && !h.act.who) h.act = null; if (mine && h.act && h.act.type === 'busy') h.aim = A[6]; // 突進中などは部屋主の計算に合わせる
    h.beam = A[27] ? this.by.get(A[27]) : null; if (h.id === 'beigun') { h.lock = A[28] && this.by.get(A[28][0]) || null; h.lockC = A[28] && this.by.get(A[28][1]) || null; h.zap = null; } else h.zap = A[28] ? A[28].map(u => this.by.get(u)).filter(Boolean) : null;
  }
}

// ---- 届いたデータの検査。決めた形と範囲から外れたものは、使わずに捨てる ----
const isNum = (v, a = -1e7, b = 1e7) => typeof v === 'number' && v >= a && v <= b, isInt = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v), only = (m, keys) => Object.keys(m).every(k => keys.includes(k)), isHero = v => typeof v === 'string' && PICK_IDS.includes(v);
const nums = (a, n, lo, hi) => Array.isArray(a) && a.length === n && a.every(v => isNum(v, lo, hi)), list = (a, max, f) => Array.isArray(a) && a.length <= max && a.every(f);
const okInput = m => only(m, ['g', 's', 'x', 'y', 'a', 'b', 'f', 'h', 'c', 'v']) && isInt(m.g, 0, 1e6) && isInt(m.s, 1, 1e9) && isNum(m.x, -1, 1) && isNum(m.y, -1, 1) && isNum(m.a, -3e4, 3e4) && isNum(m.b, -3e4, 3e4) && isInt(m.f, 0, 1) && isInt(m.h, 0, 31) && isNum(m.v) && Array.isArray(m.c) && m.c.length === 5 && m.c.every(v => isInt(v, 0, 999));
const GUEST_MSG = { // 参加者から受け取ってよいもの。ダメージ、HP、勝敗を伝える手段は最初から無い
  hi: m => only(m, ['k', 'ver', 'name', 'hero', 'code']) && isInt(m.ver, 0, 1e6) && typeof m.name === 'string' && m.name.length <= 24 && isHero(m.hero) && typeof m.code === 'string' && m.code.length <= 20,
  edit: m => only(m, ['k', 'team', 'hero']) && (m.team === undefined || isInt(m.team, 0, 1)) && (m.hero === undefined || isHero(m.hero)),
  swap: m => only(m, ['k', 'id']) && isHero(m.id), ping: m => only(m, ['k', 't']) && isNum(m.t, 0, 1e13),
};
const okSnap = s => isInt(s.n, 0, 1e9) && isInt(s.g, 0, 1e6) && isNum(s.t, 0, 1e7) && isInt(s.r, 0, 99) && isInt(s.w, 0, WORLD_IDS.length - 1) && isInt(s.ph, 0, 3) && isNum(s.pt) && isInt(s.ot, 0, 1) && nums(s.wi, 2, 0, 9) && isInt(s.mw, -1, 1) && isNum(s.tm, 0, 9999) && (s.P === 0 || (nums(s.P, 7, -1, 100) && isInt(s.P[0], -1, 1) && isInt(s.P[2], -1, 1))) && (s.C === 0 || (nums(s.C, 4, 0, 1e5) && isInt(s.C[2], 0, 2)))
  && list(s.H, 10 + 2 * (MAX_SUMMON * 2 + RALLY.n * 2 + SQUAD.n * 2), a => Array.isArray(a) && a.length === 32 && isInt(a[31], 0, 7) && isInt(a[30], 0, 2047) && isInt(a[1], 0, HERO_IDS.length - 1) && isInt(a[7], 0, 65535) && a.every((v, i) => i === 26 ? v === 0 || nums(v, 2) : i === 28 ? v === 0 || (Array.isArray(v) && list(v, 10, u => isNum(u))) : isNum(v)))
  && list(s.J, 400, a => nums(a, 10) && isInt(a[1], 0, PROJ.length - 1) && isNum(a[7], 0, 200)) && list(s.Z, 60, a => nums(a, 8) && isInt(a[0], 0, ZONES.length - 1) && isInt(a[6], 0, 1) && isNum(a[3], 1, 1000)) && list(s.B, 40, a => nums(a, 2)) && list(s.K, 40, v => isNum(v, 0, 99)) && (s.S === 0 || list(s.S, 10, a => Array.isArray(a) && a.length === 6 && nums(a.slice(0, 5), 5) && typeof a[5] === 'string' && a[5].length <= 24));
const EV_TYPES = new Set('round go open captured check overtime roundend over ult cast reload kill hurt heal boom quake swing zap bolt tracer wave sonar block break spark blink spawn revive pack splash stick hit bow water note bloom thread punch smack summon prism lock snare nuke'.split(' '));
const okEvents = m => isNum(m.t, 0, 1e7) && list(m.e, 800, e => isObj(e) && EV_TYPES.has(e.type) && Object.entries(e).every(([k, v]) => k === 'h' || k === 'src' ? isInt(v, 0, 1e6) : k === 'team' ? isInt(v, 0, 1) : k === 'r' ? isNum(v, 0, 2000) : typeof v === 'string' ? v.length <= 16 : typeof v === 'boolean' || isNum(v)));
const okStart = g => isObj(g) && isInt(g.id, 0, 1e6) && Object.hasOwn(MODES, g.mode) && Object.hasOwn(DIFFS, g.diff) && isInt(g.world, 0, WORLD_IDS.length - 1) && list(g.heroes, 10, a => Array.isArray(a) && a.length === 4 && isInt(a[0], 1, 1e6) && isInt(a[1], 0, HERO_IDS.length - 1) && isInt(a[2], 0, 1) && typeof a[3] === 'string' && a[3].length <= 24) && g.heroes.some(a => a[0] === g.you) && (g.mode === 'control') === !MAPS[WORLD_IDS[g.world]].path;
const okRoom = m => isObj(m.info) && Object.hasOwn(MODES, m.info.mode) && Object.hasOwn(DIFFS, m.info.diff) && isInt(m.info.max, 2, 10) && typeof m.info.locked === 'boolean' && list(m.players, 10, p => isObj(p) && typeof p.pid === 'string' && p.pid.length <= 8 && typeof p.name === 'string' && p.name.length <= 24 && isInt(p.team, 0, 1) && isHero(p.hero));
class Bucket { // 一定時間に受け取る数の上限
  constructor(rate, burst) { this.rate = rate; this.burst = this.n = burst; this.t = performance.now(); }
  take() { const now = performance.now(); this.n = Math.min(this.burst, this.n + (now - this.t) / 1000 * this.rate); this.t = now; if (this.n < 1) return false; this.n--; return true; }
}

// 部屋主側: 検査を通った操作を、そのヒーローに渡す
class RemotePad {
  constructor() { this.m = null; this.c = null; this.n = [0, 0, 0, 0, 0]; this.seq = 0; this.age = 0; }
  take(m, gid) { if (!isObj(m) || !okInput(m)) return false; if (m.g !== gid) return true; /* 前の試合の操作が遅れて届いたもの */ if (m.s <= this.seq) return true; if (this.c) m.c.forEach((v, i) => { if (v !== this.c[i]) this.n[i] = 1; }); this.c = m.c; this.m = m; this.seq = m.s; this.age = 0; return true; }
  apply(h) {
    const m = this.m, I = h.input; if (!m) return; this.age++; if (this.age > 90) { h.input = noInput(); return; }
    I.mx = m.x; I.my = m.y; I.ax = m.a; I.ay = m.b; I.fire = !!m.f; h.viewT = m.v;
    BTN.forEach((k, i) => { if (this.n[i]) { if (h.prev[k]) I[k] = false; else { I[k] = true; this.n[i] = 0; } } else I[k] = !!(m.h >> i & 1); }); // 短い押下も取りこぼさない
    h.ack = this.seq + Math.min(this.age - 1, 6);
  }
}

// ---- 部屋 ----
// PeerJS の中継サーバーで相手を見つけ、その後は端末同士で直接やりとりする。
// 中継サーバーに渡すのは招待コードのハッシュだけで、コード・名前・ゲームの内容は渡さない。
const CODE_CH = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', CODE_LEN = 12; // 31^12 = 約59ビット
function newCode() { let s = ''; while (s.length < CODE_LEN) for (const v of crypto.getRandomValues(new Uint8Array(24))) if (v < 248 && s.length < CODE_LEN) s += CODE_CH[v % 31]; return s; } // 248以上は捨てて偏りをなくす
const cleanCode = s => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, ''), okCode = s => s.length === CODE_LEN && [...s].every(c => CODE_CH.includes(c)), showCode = s => s.match(/.{1,4}/g).join('-');
const roomId = async code => 'tw' + [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('topwatch-room:' + code)))].slice(0, 20).map(v => v.toString(16).padStart(2, '0')).join('');
const cleanName = s => String(s ?? '').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').trim().slice(0, 12);
const PEER_SET = { debug: 0, host: '0.peerjs.com', port: 443, path: '/', secure: true, config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' }] } };
const NO_RELAY = '中継サーバーにつながりませんでした。少し待ってから試してください。';
class Room {
  constructor(cb) { this.cb = cb; this.links = new Map(); this.players = []; this.closed = false; this.knocks = []; this.timer = setInterval(() => this.beat(), 1000); }
  peerOpts() { return { ...PEER_SET, ...(window.TW_PEER || {}) }; }
  static host(cb, me, info) {
    const r = new Room(cb); r.isHost = true; r.pid = 'host'; r.info = { max: 10, locked: false, ...info }; r.players = [{ pid: 'host', ...me, team: 0 }];
    r.late = setTimeout(() => r.fail(NO_RELAY), 15000);
    (async () => {
      r.code = newCode(); const id = await roomId(r.code); if (r.closed) return; const p = r.peer = new Peer(id, r.peerOpts());
      p.on('open', () => { clearTimeout(r.late); if (r.closed) return; if (r.ready) { if (r.info.locked) p.disconnect(); return; } r.ready = true; cb.open(); }); p.on('connection', c => r.accept(c));
      p.on('disconnected', () => r.retry()); p.on('error', () => { if (!r.ready) r.fail(NO_RELAY); });
    })().catch(() => r.fail(NO_RELAY)); return r;
  }
  retry() { setTimeout(() => { const p = this.peer; if (!this.closed && this.ready && !this.info.locked && p.disconnected && !p.destroyed) p.reconnect(); }, 1500); }
  static join(cb, me, code) {
    const r = new Room(cb); r.code = code; r.late = setTimeout(() => r.fail('部屋につながりませんでした。回線の組み合わせによっては直接つながらないことがあります。別の回線(スマホのテザリングなど)で試してください。'), 20000);
    (async () => {
      const host = await roomId(code); if (r.closed) return; const p = r.peer = new Peer(r.peerOpts());
      p.on('connection', c => c.close()); // 参加者は誰からの接続も受けない
      p.on('open', () => { if (r.ev) return; const o = { serialization: 'raw' }; r.ev = p.connect(host, { ...o, reliable: true, label: 'ev' }); r.st = p.connect(host, { ...o, reliable: false, label: 'st' }); r.ev.on('open', () => r.send({ k: 'hi', ver: NET_VER, name: me.name, hero: me.hero, code })); for (const c of [r.ev, r.st]) { c.on('data', d => r.fromHost(d, c)); c.on('close', () => r.fail(r.why || (r.ready ? '部屋とのつながりが切れました。' : '参加できませんでした。部屋がロック中か、混み合っています。'))); c.on('error', () => {}); } });
      p.on('error', e => { if (!r.ready && !r.waiting) r.fail(e.type === 'peer-unavailable' ? '部屋が見つかりません。招待コードを確かめてください。ロック中の部屋にも入れません。' : NO_RELAY); });
    })().catch(() => r.fail(NO_RELAY)); return r;
  }

  // 部屋主: 接続の受付。ロック中と連打はここで断る
  accept(c) {
    c.on('error', () => {}); const now = performance.now(), no = () => { const x = () => { try { c.close(); } catch { /* 切断済み */ } }; x(); c.on('open', x); };
    if (this.closed || this.info.locked || (c.label !== 'ev' && c.label !== 'st')) return no();
    let L = this.links.get(c.peer);
    if (!L) {
      this.knocks = this.knocks.filter(t => now - t < 30000); this.knocks.push(now);
      if (this.knocks.length > 24) { this.lock(true); this.cb.note('接続の申し込みが多すぎるため、部屋を自動でロックしました。'); return no(); }
      if ([...this.links.values()].filter(q => !q.in).length >= 10) return no();
      L = { pid: 'p' + (this.nextPid = (this.nextPid || 0) + 1), peer: c.peer, pad: new RemotePad(), seen: now, born: now, bad: 0, over: 0, evB: new Bucket(6, 20), stB: new Bucket(90, 120) }; this.links.set(c.peer, L);
    } else if (L[c.label]) return no();
    L[c.label] = c; c.on('data', d => this.receive(L, c.label, d)); c.on('close', () => this.drop(c.peer));
  }
  receive(L, label, d) { // 量 → 大きさ → 形 の順に検査する
    if (this.links.get(L.peer) !== L) return;
    if (!L[label + 'B'].take()) { if (++L.over > 300) this.drop(L.peer, '通信量が多すぎるため切断しました。'); return; }
    let m = null; if (typeof d === 'string' && d.length <= 400) try { m = JSON.parse(d); } catch { /* 下で捨てる */ }
    const ok = isObj(m) && (label === 'st' ? !L.in || L.pad.take(m, this.gid) : typeof m.k === 'string' && Object.hasOwn(GUEST_MSG, m.k) && GUEST_MSG[m.k](m));
    if (!ok) { if (++L.bad >= 20) this.drop(L.peer, '不正なデータが続いたため切断しました。'); return; }
    L.seen = performance.now(); if (label === 'ev') this.fromGuest(L, m);
  }
  drop(id, why) {
    const L = this.links.get(id); if (!L) return; this.links.delete(id); if (why) this.to(L.ev, { k: 'no', why });
    setTimeout(() => { for (const c of [L.ev, L.st]) try { c && c.close(); } catch { /* 切断済み */ } }, why ? 250 : 0);
    if (L.in) { this.players = this.players.filter(p => p.pid !== L.pid); this.cb.left(L.pid); } this.share();
  }
  get asks() { return [...this.links.values()].filter(L => L.ask && !L.in); }
  answer(pid, yes) { // 承認するまで、部屋の情報は何も送らない
    const L = this.asks.find(q => q.pid === pid); if (!L) return; if (!yes) { this.drop(L.peer, '部屋主が参加を承認しませんでした。'); return; }
    if (this.players.length >= this.info.max) { this.cb.note('満員です。人数の上限を増やすと承認できます。'); return; }
    const n = t => this.players.filter(p => p.team === t).length, team = n(1) < n(0) ? 1 : 0; L.in = true; this.players.push({ pid, name: L.ask.name, team, hero: this.freeHero(team, L.ask.hero, pid) }); this.to(L.ev, { k: 'in', pid }); this.share(); this.cb.joined(L);
  }
  kick(pid) { const L = [...this.links.values()].find(q => q.pid === pid); if (L) this.drop(L.peer, '部屋主の操作で退出しました。'); }
  lock(v) { // ロック中は中継サーバーからも外れるので、新しい人は部屋を見つけられない。参加済みの人には影響しない
    if (!this.isHost || this.info.locked === v) return; this.info.locked = v; const p = this.peer;
    if (v) { for (const L of this.links.values()) if (!L.in) this.drop(L.peer, '部屋がロックされました。'); if (!p.disconnected) p.disconnect(); } else { this.knocks = []; if (p.disconnected && !p.destroyed) p.reconnect(); } this.share();
  }
  limit(n) { this.info.max = clamp(n, Math.max(2, this.players.length), 10); this.share(); }
  to(c, m) { if (c && c.open) try { c.send(typeof m === 'string' ? m : JSON.stringify(m)); } catch { /* 切断中 */ } }
  send(m) { this.to(this.ev, m); }
  all(m, state) { const s = JSON.stringify(m); for (const L of this.links.values()) { if (!L.in) continue; const c = state ? L.st : L.ev; if (state && (!c || (c.dataChannel && c.dataChannel.bufferedAmount > 48000))) continue; this.to(c, s); } }
  freeHero(team, want, pid) { const used = this.players.filter(p => p.team === team && p.pid !== pid).map(p => p.hero); return !used.includes(want) ? want : PICK_IDS.find(k => !used.includes(k) && HEROES[k].role === HEROES[want].role) || PICK_IDS.find(k => !used.includes(k)); }
  // 参加者・部屋主どちらの変更もここを通す
  edit(pid, m) {
    const p = this.players.find(q => q.pid === pid); if (!p) return;
    if (m.team !== undefined && m.team !== p.team && this.players.filter(q => q.team === m.team).length < 5) { p.team = m.team; p.hero = this.freeHero(p.team, p.hero, pid); }
    if (m.hero !== undefined && this.freeHero(p.team, m.hero, pid) === m.hero) p.hero = m.hero; this.share();
  }
  fromGuest(L, m) {
    if (m.k === 'ping') { this.to(L.ev, { k: 'pong', t: m.t }); return; }
    if (m.k === 'hi') {
      if (L.in || L.ask) return; if (m.ver !== NET_VER) { this.drop(L.peer, 'ゲームのバージョンが違います。お互いにページを再読み込みしてください。'); return; }
      if (m.code !== this.code) { this.drop(L.peer, '招待コードが違います。'); return; } if (this.players.length >= this.info.max) { this.drop(L.peer, '部屋は満員です。'); return; }
      L.ask = { name: cleanName(m.name) || 'ゲスト', hero: m.hero }; this.to(L.ev, { k: 'wait' }); this.cb.asked(L); this.share(); return;
    }
    if (!L.in) return; if (m.k === 'edit') this.edit(L.pid, m); else if (m.k === 'swap') this.cb.swap(L.pid, m.id);
  }
  fromHost(d, c) {
    if (this.closed) return; let m = null; if (typeof d === 'string' && d.length <= 65536) try { m = JSON.parse(d); } catch { /* 下で捨てる */ }
    const bad = () => { if ((this.badN = (this.badN || 0) + 1) >= 20) this.fail('部屋から不正なデータが届いたため切断しました。'); }; if (!isObj(m)) return bad(); this.heard = performance.now();
    if (c === this.st) return okSnap(m) ? this.cb.snap(m) : bad();
    if (m.k === 'ev' && okEvents(m)) this.cb.events(m.t, m.e); else if (m.k === 'wait') { this.waiting = true; clearTimeout(this.late); this.cb.wait(); }
    else if (m.k === 'in' && typeof m.pid === 'string' && m.pid.length <= 8) { this.pid = m.pid; this.ready = true; clearTimeout(this.late); }
    else if (m.k === 'room' && okRoom(m)) { this.players = m.players.map(p => ({ pid: p.pid, name: cleanName(p.name), team: p.team, hero: p.hero })); this.info = m.info; this.cb.room(); } else if (m.k === 'start' && okStart(m.g)) { m.g.heroes.forEach(a => { a[3] = cleanName(a[3]); }); this.cb.start(m.g); }
    else if (m.k === 'lobby') this.cb.lobby(); else if (m.k === 'pong' && isNum(m.t, 0, 1e13)) this.rtt = Math.max(0, Math.round(performance.now() - m.t)); else if (m.k === 'no') { this.why = cleanText(m.why); this.fail(this.why); } else bad();
  }
  share() { if (this.closed) return; this.all({ k: 'room', players: this.players, info: this.info }); this.cb.room(); }
  beat() {
    const now = performance.now();
    if (this.isHost) { for (const [id, L] of this.links) { if (now - L.seen > 15000 || (!L.ask && now - L.born > 15000)) this.drop(id); else if (!L.in && now - L.born > 120000) this.drop(id, '承認の待ち時間が過ぎました。もう一度申し込んでください。'); } }
    else if (this.ready || this.waiting) { this.send({ k: 'ping', t: now }); if (now - (this.heard || now) > 12000) this.fail('部屋とのつながりが切れました。'); }
  }
  fail(why) { if (this.closed) return; this.close(); this.cb.fail(why); }
  close() { // 解散: 接続を切り、コード、参加者、相手の接続情報をメモリからも消す
    if (this.closed) return; if (this.isHost) for (const L of this.links.values()) this.to(L.ev, { k: 'no', why: '部屋主が部屋を閉じました。' }); this.closed = true; clearInterval(this.timer); clearTimeout(this.late);
    const p = this.peer, wipe = () => { try { p && p.destroy(); } catch { /* 終了済み */ } this.peer = this.ev = this.st = null; };
    this.links.clear(); this.players = []; this.knocks = []; this.code = this.pid = null; if (p && this.isHost) setTimeout(wipe, 300); else wipe();
  }
}
const cleanText = s => String(s ?? '').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').slice(0, 80);
