// オンライン対戦の通信。部屋主の端末がゲームを計算し、参加者は操作を送って結果を受け取る。
// 画面には触らない。encodeSnap と Mirror は Node だけでも動く。
const NET_VER = 1, SNAP_HZ = 20, VIEW_DELAY = .11, BTN = ['alt', 'shift', 'e', 'q', 'reload'];
const WORLD_IDS = Object.keys(MAPS), PHASES = ['setup', 'play', 'end', 'over'], PROJ = ['arrow', 'water', 'note', 'rocket', 'bomb', 'fire', 'meteor'], CART = ['idle', 'push', 'contested'];
const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;

function encodeSnap(g, n) { // 1回分の全状態。欠けても次の1回で追いつける
  return {
    n, t: r3(g.t), r: g.round, w: WORLD_IDS.indexOf(g.world.id), ph: PHASES.indexOf(g.phase), pt: r2(g.phaseT), ot: +g.overtime, wi: g.wins, mw: g.matchWinner ?? -1, tm: r1(g.time || 0),
    P: g.point && !g.escort ? [g.point.owner, r3(g.point.cap), g.point.capTeam, r1(g.point.pct[0]), r1(g.point.pct[1]), +g.point.open, +g.point.contested] : 0,
    C: g.escort ? [r1(g.cart.s), +g.cart.check, CART.indexOf(g.cart.state), +!!g.cart.back] : 0,
    H: g.heroes.map(h => {
      const a = h.act, b = h.buff, fl = (h.dead && 1) | (h.fell && 2) | (h.stun > .2 && 4) | (h.invuln > 0 && 8) | (h.reveal > 0 && 16) | (b.rage > 0 && 32) | (b.visor > 0 && 64) | (b.tide > 0 && 128) | (b.amp > 0 && 256) | (h.song === 'speed' && 512) | (h.barrier && 1024) | (h.input.fire && 2048) | (h.input.fire && h.fireCd > 0 && 4096) | (h.human && 8192) | (a && 16384);
      return [h.uid, HERO_IDS.indexOf(h.id), r1(h.x), r1(h.y), Math.round(h.vx), Math.round(h.vy), r2(h.aim), fl, r1(h.hp), Math.round(h.over), Math.round(h.ult), r1(h.ammo), +(h.reload > 0), r1(h.cd.alt), r1(h.cd.shift), r1(h.cd.e), h.charges, r1(h.chT || 0), r2(h.draw), Math.round(h.barHp), r1(h.barOff), r1(Math.max(0, h.respawn)), Math.round(h.sp || 0), Math.round(h.kx), Math.round(h.ky), a && a.type === 'leap' ? r2(a.z) : 0, a && a.type === 'revive' ? [a.who.uid, r2(a.t)] : 0, h.beam ? h.beam.uid : 0, h.id === 'goura' && h.zap ? h.zap.map(e => e.uid) : 0, h.ack || 0];
    }),
    J: g.proj.map(p => [p.uid, PROJ.indexOf(p.kind), r1(p.x), r1(p.y), r2(p.dx), r2(p.dy), Math.round(p.v), p.r, p.team, r2(p.age)]),
    Z: g.zones.map(z => [z.k === 'dome' ? 1 : 0, r1(z.x), r1(z.y), z.r, Math.round(z.hp || 0), z.max || 0, z.team]), B: g.bombs.map(b => [r1(b.x), r1(b.y)]), K: g.world.packs.map(p => r1(Math.max(0, p.t))),
    S: n % 10 ? 0 : g.heroes.map(h => [h.k, h.a, h.d, Math.round(h.dmg), Math.round(h.heal), h.name || '']),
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
    this.buf = []; this.queue = []; this.pend = []; this.seq = 0; this.cnt = [0, 0, 0, 0, 0]; this.was = {}; this.ex = this.ey = 0; this.lastN = -1; this.fresh = true;
  }
  setWorld(i) { this.world = new World(WORLD_IDS[i]); this.wi = i; this.proj = []; this.zones = []; this.bombs = []; if (this.escort) this.cart = { s: 0, ...this.world.at(0), check: false, state: 'idle' }; else { const [x, y, r] = this.world.map.point; this.point = { x, y, r, owner: -1, cap: 0, capTeam: -1, pct: [0, 0] }; } }
  onSnap(s, now) {
    if (!s || !Array.isArray(s.H) || s.n <= this.lastN) return; this.lastN = s.n; s.at = now;
    const o = s.t - now; if (this.off === undefined || Math.abs(o - this.off) > .6) this.off = o; else this.off += (o - this.off) * .06;
    this.buf.push(s); if (this.buf.length > 30) this.buf.shift(); this.own(s);
  }
  onEvents(t, list) { const me = this.player.uid; for (const e of list) { if (e.src === me || (e.h === me && e.type !== 'kill' && e.type !== 'spawn')) this.play(e); else this.queue.push([t, e]); } }
  play(e) {
    e = { ...e }; for (const k of ['h', 'src']) if (k in e) e[k] = this.by.get(e[k]) || null; if (e.h === null && e.type !== 'block') return;
    if (e.type === 'hurt') { e.h.flash = .12; if (e.src) e.h.hurtBy.set(e.src, this.t); e.h.lastHit = this.t; }
    if (e.type === 'swing') e.h.swing = e.h.id === 'tsubame' ? .25 : .3; if (e.type === 'kill') e.h.killer = e.src; if (e.type === 'tracer' && e.h.id === 'tsubame') e.h.side = -(e.h.side || 1);
    this.ev(e.type, e);
  }
  get viewT() { return this.viewAt; }
  // 自分の操作は待たずに動かし、結果が届いたら未確認の分だけやり直してずれを消す
  own(s) {
    const p = this.player, r = s.H.find(a => a[0] === p.uid); if (!r) return;
    const busy = r[7] & (1 | 4 | 16384), ack = r[29], px = p.x, py = p.y; this.pend = this.pend.filter(q => q[0] > ack);
    p.x = r[2]; p.y = r[3]; p.vx = r[4]; p.vy = r[5]; p.kx = r[23]; p.ky = r[24]; this.busy = !!busy; p.sp = r[22]; p.dead = !!(r[7] & 1);
    if (!busy) for (const [, I, dt] of this.pend) this.walk(p, I, p.sp, dt);
    const dx = px - p.x, dy = py - p.y; if (this.fresh || hyp(dx + this.ex, dy + this.ey) > 130 || p.dead) { this.ex = this.ey = 0; this.fresh = false; } else { this.ex += dx; this.ey += dy; }
  }
  tick(dt) { // 1/60秒ごと。送る内容を返す
    const p = this.player, I = p.input; this.seq++; BTN.forEach((k, i) => { if (I[k] && !this.was[k]) this.cnt[i] = (this.cnt[i] + 1) % 1000; this.was[k] = I[k]; });
    this.pend.push([this.seq, { mx: I.mx, my: I.my }, dt]); if (this.pend.length > 60) this.pend.shift();
    if (!p.dead && !this.busy) this.walk(p, I, p.sp || 0, dt); const k = Math.exp(-13 * dt); this.ex *= k; this.ey *= k;
    return { s: this.seq, x: r2(+I.mx), y: r2(+I.my), a: r1(I.ax), b: r1(I.ay), f: +!!I.fire, h: BTN.reduce((m, q, i) => m | (I[q] ? 1 << i : 0), 0), c: this.cnt, v: r3(this.viewAt || 0) };
  }
  view(now, dt) { // 少し過去の時点を、前後2回分の状態から補間して描く
    const B = this.buf; if (!B.length) return; const T = now + this.off - VIEW_DELAY; while (B.length > 2 && B[1].t <= T) B.shift();
    const a = B[0], b = B[1] || a, f = b === a ? 0 : clamp((T - a.t) / (b.t - a.t), 0, 1.5), L = B[B.length - 1]; this.viewAt = T; this.t = Math.max(T, 0); this.fresh ||= this.round !== a.r;
    if (this.wi !== a.w || this.round !== a.r) { this.setWorld(a.w); this.round = a.r; this.pend = []; }
    this.phase = PHASES[a.ph]; this.phaseT = a.pt; this.overtime = !!a.ot; this.wins = a.wi.map(Number); this.matchWinner = a.mw; this.time = +a.tm;
    if (a.P && this.point) Object.assign(this.point, { owner: a.P[0], cap: +a.P[1], capTeam: a.P[2], pct: [+a.P[3], +a.P[4]], open: !!a.P[5], contested: !!a.P[6] });
    if (a.C && this.cart) { const s = b.C && b.r === a.r ? lerp(a.C[0], b.C[0], f) : a.C[0]; Object.assign(this.cart, { s, check: !!a.C[1], state: CART[a.C[2]], back: !!a.C[3] }, this.world.at(s)); }
    for (const A of a.H) { const h = this.by.get(A[0]); if (!h) continue; const mine = h === this.player, q = b.H.find(z => z[0] === A[0]) || A, jump = a.r !== b.r || (A[7] & 1) !== (q[7] & 1) || hyp(A[2] - q[2], A[3] - q[3]) > 110; this.fill(h, mine ? L.H.find(z => z[0] === A[0]) || A : A, mine);
      if (!mine) { h.x = jump ? A[2] : lerp(A[2], q[2], f); h.y = jump ? A[3] : lerp(A[3], q[3], f); h.aim = A[6] + angDiff(q[6], A[6]) * Math.min(1, f); h.input.ax = h.x + Math.cos(h.aim) * 200; h.input.ay = h.y + Math.sin(h.aim) * 200; if (h.act && h.act.type === 'leap') h.act.z = lerp(A[25], q[25], f); h.vx = A[4]; h.vy = A[5]; }
      for (const k of ['flash', 'swing']) h[k] = Math.max(0, h[k] - dt); h.moveT += hyp(h.vx, h.vy) * dt; }
    for (const s of B) if (s.S && !s.used && s.t <= T + .2) { s.used = true; s.S.forEach((v, i) => { const h = this.heroes[i]; if (h) [h.k, h.a, h.d, h.dmg, h.heal, h.name] = [+v[0], +v[1], +v[2], +v[3], +v[4], String(v[5]).slice(0, 12)]; }); }
    const src = b.r === a.r ? b : a, back = src.t - T; this.proj = []; for (const p of src.J) { const age = p[9] - back; if (age < 0) continue; this.proj.push({ uid: p[0], kind: PROJ[p[1]], x: p[2] - p[4] * p[6] * back, y: p[3] - p[5] * p[6] * back, dx: p[4], dy: p[5], r: p[7], team: p[8], age }); }
    this.zones = a.Z.map(z => ({ k: z[0] ? 'dome' : 'field', x: z[1], y: z[2], r: z[3], hp: z[4], max: z[5], team: z[6] })); this.bombs = a.B.map(([x, y]) => ({ x, y })); a.K.forEach((t, i) => { if (this.world.packs[i]) this.world.packs[i].t = t; });
    while (this.queue.length && this.queue[0][0] <= T) this.play(this.queue.shift()[1]);
  }
  fill(h, A, mine) {
    const id = HERO_IDS[A[1]], F = A[7]; if (id && id !== h.id) { h.id = id; h.def = HEROES[id]; h.r = h.def.r; h.max = h.def.hp; }
    h.dead = !!(F & 1); h.fell = !!(F & 2); h.stun = F & 4 ? 1 : 0; h.invuln = F & 8 ? 1 : 0; h.reveal = F & 16 ? 1 : 0; h.buff.rage = F & 32 ? 1 : 0; h.buff.visor = F & 64 ? 1 : 0; h.buff.tide = F & 128 ? 1 : 0; h.buff.amp = F & 256 ? 1 : 0; h.song = F & 512 ? 'speed' : 'heal'; h.barrier = !!(F & 1024); h.fireCd = F & 4096 ? 1 : 0; h.human = !!(F & 8192);
    if (!mine) h.input.fire = !!(F & 2048);[h.hp, h.over, h.ult, h.ammo] = [A[8], A[9], A[10], A[11]]; h.reload = A[12]; h.cd.alt = A[13]; h.cd.shift = A[14]; h.cd.e = A[15]; h.charges = A[16]; h.chT = A[17]; h.draw = A[18]; h.barHp = A[19]; h.barOff = A[20]; h.respawn = A[21];
    h.act = A[26] ? { type: 'revive', who: this.by.get(A[26][0]), t: A[26][1], T: 1.1 } : F & 16384 ? { type: A[25] > 0 ? 'leap' : 'busy', z: A[25] } : null; if (h.act && h.act.type === 'revive' && !h.act.who) h.act = null;
    h.beam = A[27] ? this.by.get(A[27]) : null; h.zap = A[28] ? A[28].map(u => this.by.get(u)).filter(Boolean) : null;
  }
}

// 部屋主側: 届いた操作を安全な値に直して、そのヒーローに渡す
class RemotePad {
  constructor() { this.m = null; this.c = null; this.n = [0, 0, 0, 0, 0]; this.seq = 0; this.age = 0; }
  take(m) { if (!m || !(m.s > this.seq)) return; for (const k of ['s', 'x', 'y', 'a', 'b', 'h', 'v']) if (!Number.isFinite(m[k])) return; if (!Array.isArray(m.c) || m.c.length !== 5 || !m.c.every(Number.isInteger)) return; if (this.c) m.c.forEach((v, i) => { if (v !== this.c[i]) this.n[i] = 1; }); this.c = m.c; this.m = m; this.seq = m.s; this.age = 0; }
  apply(h) {
    const m = this.m, I = h.input; if (!m) return; this.age++; if (this.age > 90) { h.input = noInput(); return; }
    I.mx = clamp(m.x, -1, 1); I.my = clamp(m.y, -1, 1); I.ax = clamp(m.a, -9999, 9999); I.ay = clamp(m.b, -9999, 9999); I.fire = !!m.f; h.viewT = m.v;
    BTN.forEach((k, i) => { if (this.n[i]) { if (h.prev[k]) I[k] = false; else { I[k] = true; this.n[i] = 0; } } else I[k] = !!(m.h >> i & 1); }); // 短い押下も取りこぼさない
    h.ack = this.seq + Math.min(this.age - 1, 6);
  }
}

// 部屋。PeerJS の中継サーバーで相手を見つけ、その後は端末同士で直接やりとりする
const CODE_CH = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), v => CODE_CH[v % CODE_CH.length]).join('');
const cleanName = s => String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '').trim().slice(0, 12);
class Room {
  constructor(cb) { this.cb = cb; this.links = new Map(); this.players = []; this.closed = false; this.timer = setInterval(() => this.beat(), 1000); }
  peerOpts() { return { debug: 0, ...(window.TW_PEER || {}) }; }
  static host(cb, me) {
    const r = new Room(cb); r.isHost = true; r.pid = 'host'; r.players = [{ pid: 'host', ...me, team: 0 }]; let tries = 0;
    const open = () => {
      r.code = newCode(); const p = r.peer = new Peer('topwatch-' + r.code, r.peerOpts());
      p.on('open', () => { r.ready = true; cb.open(); }); p.on('connection', c => r.accept(c)); p.on('disconnected', () => { if (!r.closed && r.ready) setTimeout(() => { if (!r.closed && p.disconnected && !p.destroyed) p.reconnect(); }, 2000); });
      p.on('error', e => { if (e.type === 'unavailable-id' && !r.ready && tries++ < 4) { p.destroy(); open(); } else if (!r.ready) r.fail('中継サーバーにつながりませんでした。少し待ってから試してください。'); });
    }; open(); r.late = setTimeout(() => { if (!r.ready) r.fail('中継サーバーにつながりませんでした。少し待ってから試してください。'); }, 15000); return r;
  }
  static join(cb, me, code) {
    const r = new Room(cb); r.code = code; const p = r.peer = new Peer(r.peerOpts()), host = 'topwatch-' + code;
    p.on('open', () => { const o = { serialization: 'raw' }; r.ev = p.connect(host, { ...o, reliable: true, label: 'ev' }); r.st = p.connect(host, { ...o, reliable: false, label: 'st' }); r.ev.on('open', () => r.send({ k: 'hi', ver: NET_VER, name: me.name, hero: me.hero })); for (const c of [r.ev, r.st]) { c.on('data', d => r.fromHost(d)); c.on('close', () => r.fail('部屋とのつながりが切れました。')); c.on('error', () => {}); } });
    p.on('error', e => { if (!r.ready) r.fail(e.type === 'peer-unavailable' ? '部屋が見つかりません。合言葉を確かめてください。' : '中継サーバーにつながりませんでした。少し待ってから試してください。'); });
    r.late = setTimeout(() => { if (!r.ready) r.fail('部屋につながりませんでした。回線の組み合わせによっては直接つながらないことがあります。別の回線(スマホのテザリングなど)で試してください。'); }, 20000); return r;
  }
  accept(c) {
    if (c.label !== 'ev' && c.label !== 'st') { c.close(); return; }
    let L = this.links.get(c.peer); if (!L) { if (this.links.size > 20) { c.close(); return; } this.links.set(c.peer, L = { pid: 'p' + (this.nextPid = (this.nextPid || 0) + 1), pad: new RemotePad(), seen: performance.now() }); } L[c.label] = c;
    c.on('data', d => { if (typeof d !== 'string' || d.length > 2000) return; let m; try { m = JSON.parse(d); } catch { return; } if (!m || typeof m !== 'object') return; L.seen = performance.now(); this.fromGuest(L, c.label, m); });
    const bye = () => this.drop(c.peer); c.on('close', bye); c.on('error', () => {});
  }
  drop(id) { const L = this.links.get(id); if (!L) return; this.links.delete(id); for (const c of [L.ev, L.st]) try { c && c.close(); } catch { /* 切断済み */ } if (this.players.some(p => p.pid === L.pid)) { this.players = this.players.filter(p => p.pid !== L.pid); this.cb.left(L.pid); this.share(); } }
  to(c, m) { if (c && c.open) c.send(typeof m === 'string' ? m : JSON.stringify(m)); }
  send(m) { this.to(this.ev, m); }
  all(m, state) { const s = JSON.stringify(m); for (const L of this.links.values()) { if (!L.in) continue; const c = state ? L.st : L.ev; if (state && (!c || (c.dataChannel && c.dataChannel.bufferedAmount > 48000))) continue; this.to(c, s); } }
  freeHero(team, want, pid) { const used = this.players.filter(p => p.team === team && p.pid !== pid).map(p => p.hero); return !used.includes(want) ? want : HERO_IDS.find(k => !used.includes(k) && HEROES[k].role === HEROES[want].role) || HERO_IDS.find(k => !used.includes(k)); }
  // 参加者・部屋主どちらの変更もここを通す
  edit(pid, m) {
    const p = this.players.find(q => q.pid === pid); if (!p) return;
    if (m.team === 0 || m.team === 1) { if (m.team !== p.team && this.players.filter(q => q.team === m.team).length < 5) { p.team = m.team; p.hero = this.freeHero(p.team, p.hero, pid); } }
    if (typeof m.hero === 'string' && Object.hasOwn(HEROES, m.hero) && this.freeHero(p.team, m.hero, pid) === m.hero) p.hero = m.hero;
    if (m.name !== undefined) p.name = cleanName(m.name) || p.name; this.share();
  }
  fromGuest(L, label, m) {
    if (label === 'st') { if (L.in) L.pad.take(m); return; }
    if (m.k === 'hi' && !L.in) {
      if (m.ver !== NET_VER) { this.to(L.ev, { k: 'no', why: 'ゲームのバージョンが違います。お互いにページを再読み込みしてください。' }); return; }
      if (this.players.length >= 10) { this.to(L.ev, { k: 'no', why: '部屋は満員です。' }); return; }
      L.in = true; const n = t => this.players.filter(p => p.team === t).length, team = n(1) < n(0) ? 1 : 0, hero = typeof m.hero === 'string' && Object.hasOwn(HEROES, m.hero) ? m.hero : 'ren'; this.players.push({ pid: L.pid, name: cleanName(m.name) || 'ゲスト', team, hero: this.freeHero(team, hero, L.pid) });
      this.to(L.ev, { k: 'in', pid: L.pid }); this.share(); this.cb.joined(L); return;
    }
    if (!L.in) return; if (m.k === 'edit') this.edit(L.pid, m); else if (m.k === 'swap') this.cb.swap(L.pid, m.id); else if (m.k === 'ping') this.to(L.ev, { k: 'pong', t: m.t });
  }
  fromHost(d) {
    let m; try { m = JSON.parse(d); } catch { return; } if (this.closed) return; this.heard = performance.now();
    if (m.H) this.cb.snap(m); else if (m.k === 'ev') this.cb.events(m.t, m.e); else if (m.k === 'in') { this.pid = m.pid; this.ready = true; clearTimeout(this.late); } else if (m.k === 'room') { this.players = m.players; this.info = m.info; this.cb.room(); } else if (m.k === 'start') this.cb.start(m.g); else if (m.k === 'lobby') this.cb.lobby(); else if (m.k === 'pong') this.rtt = Math.round(performance.now() - m.t); else if (m.k === 'no') this.fail(String(m.why)); else if (m.k === 'bye') this.fail('部屋主が部屋を閉じました。');
  }
  share() { this.all({ k: 'room', players: this.players, info: this.info }); this.cb.room(); }
  beat() { const now = performance.now(); if (this.isHost) { for (const [id, L] of this.links) if (now - L.seen > 15000) this.drop(id); } else if (this.ready) { this.send({ k: 'ping', t: now }); if (now - (this.heard || now) > 12000) this.fail('部屋とのつながりが切れました。'); } }
  fail(why) { if (this.closed) return; this.close(); this.cb.fail(why); }
  close() { if (this.closed) return; if (this.isHost) this.all({ k: 'bye' }); this.closed = true; clearInterval(this.timer); clearTimeout(this.late); const p = this.peer; setTimeout(() => { try { p.destroy(); } catch { /* 終了済み */ } }, this.isHost ? 300 : 0); }
}
