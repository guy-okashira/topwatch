// 描画。World から地面と屋根を作り置きし、毎フレーム壁を少し立体的に押し出して描く。
const TC = TEAM, TS = TEAM_SOFT;
class Renderer {
  constructor(cv) { this.cv = cv; this.c = cv.getContext('2d'); this.cam = { x: 1200, y: 750, s: 1 }; this.parts = []; this.nums = []; this.fx = []; this.shake = 0; this.resize(); this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches; }
  resize() { const d = this.d = Math.min(2, devicePixelRatio || 1); this.W = this.cv.clientWidth; this.H = this.cv.clientHeight; this.cv.width = this.W * d; this.cv.height = this.H * d; this.base = clamp(Math.sqrt(this.W * this.H / (1230 * 720)), .42, 1.7); }
  toWorld(x, y) { return [(x - this.W / 2) / this.cam.s + this.cam.x, (y - this.H / 2) / this.cam.s + this.cam.y]; }
  toScreen(x, y) { return [(x - this.cam.x) * this.cam.s + this.W / 2, (y - this.cam.y) * this.cam.s + this.H / 2]; }

  build(g) { // マップが変わったときに1回だけ
    const w = this.world = g.world, m = w.map; let seed = 7; const r = (a, b) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };
    this.parts = []; this.fx = []; this.nums = [];
    const cv = document.createElement('canvas'), k = this.gk = 1.25; cv.width = w.w * k; cv.height = w.h * k; const c = cv.getContext('2d'); c.scale(k, k); this.ground = cv;
    const pal = m.pal;
    c.fillStyle = pal[0]; c.fillRect(0, 0, w.w, w.h);
    for (let y = 0, j = 0; y < w.h; y += 40, j++) for (let x = -(j % 2) * 40; x < w.w; x += 80) { const q = r(0, 1); if (q < .32) { c.fillStyle = q < .16 ? pal[1] : pal[2]; c.globalAlpha = .55; c.fillRect(x + 1.5, y + 1.5, 77, 37); } }
    c.globalAlpha = .35; c.strokeStyle = '#c99a5c'; c.lineWidth = 1; c.beginPath();
    for (let y = 0, j = 0; y < w.h; y += 40, j++) { c.moveTo(0, y); c.lineTo(w.w, y); for (let x = -(j % 2) * 40; x < w.w; x += 80) { c.moveTo(x, y); c.lineTo(x, y + 40); } } c.stroke(); c.globalAlpha = 1;
    // 草地
    for (let i = 0; i < w.w * w.h / 190000; i++) { const x = r(0, w.w), y = r(0, w.h), o = g.objective(); if (hyp(x - o.x, y - o.y) < 330 && !m.path) continue; if (m.path && w.segs.some(s => Math.abs((x - s.a) * s.dy - (y - s.b) * s.dx) < 130)) continue; const a = r(45, 105); c.fillStyle = '#a9be62'; c.beginPath(); for (let q = 0; q <= 10; q++) { const t = q / 10 * TAU, R = a * (1 + .18 * Math.sin(t * 3 + i)); c.lineTo(x + Math.cos(t) * R, y + Math.sin(t) * R * .7); } c.fill(); c.strokeStyle = '#8ca54b'; c.lineWidth = 2; for (let q = 0; q < a / 6; q++) { const X = x + r(-.6, .6) * a, Y = y + r(-.4, .4) * a; c.beginPath(); c.moveTo(X, Y); c.lineTo(X + 3, Y - 7); c.moveTo(X, Y); c.lineTo(X - 3, Y - 6); c.stroke(); } }
    const ring = (x, y, R, f, lw, s) => { c.beginPath(); c.arc(x, y, R, 0, 7); if (f) { c.fillStyle = f; c.fill(); } if (lw) { c.lineWidth = lw; c.strokeStyle = s; c.stroke(); } };
    if (m.point) { const [x, y, R] = m.point; ring(x, y, R + 75, '#f8e6c2', 5, '#cfa066'); for (let i = 0; i < 48; i++) { const a = i / 48 * TAU; c.strokeStyle = '#dcb47a'; c.lineWidth = 2; c.beginPath(); c.moveTo(x + Math.cos(a) * (R + 8), y + Math.sin(a) * (R + 8)); c.lineTo(x + Math.cos(a) * (R + 73), y + Math.sin(a) * (R + 73)); c.stroke(); } ring(x, y, R, '#fdf3dc', 4, '#cfa066'); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, b = a + TAU / 32, e = b + TAU / 32; c.fillStyle = i % 2 ? '#2a8c98' : '#e2764f'; c.beginPath(); c.moveTo(x + Math.cos(a) * 60, y + Math.sin(a) * 60); c.lineTo(x + Math.cos(b) * 132, y + Math.sin(b) * 132); c.lineTo(x + Math.cos(e) * 60, y + Math.sin(e) * 60); c.fill(); } ring(x, y, 62, '#fdf3dc', 4, '#2a8c98'); ring(x, y, 34, '#2a8c98'); ring(x, y, 20, '#fdf3dc'); }
    if (m.path) { c.lineJoin = 'round'; for (const [lw, s, d] of [[190, '#d8ad72', []], [178, '#f7e5c0', []], [62, '#c9975a', []], [54, '#e6c38c', []]]) { c.beginPath(); m.path.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.lineWidth = lw; c.strokeStyle = s; c.setLineDash(d); c.stroke(); } const e = w.at(w.len), q = w.at(w.len * m.check); ring(e.x, e.y, 90, '#e2764f', 8, '#fff'); ring(e.x, e.y, 50, '#fff'); c.save(); c.translate(q.x, q.y); c.rotate(q.ang); for (let i = 0; i < 9; i++) for (let j = 0; j < 2; j++) { c.fillStyle = (i + j) % 2 ? '#fff' : '#2a8c98'; c.fillRect(j * 20 - 20, i * 20 - 90, 20, 20); } c.restore(); }
    // 水面
    for (const q of w.water) { c.fillStyle = '#b98a55'; c.fillRect(q.x - 9, q.y - 9, q.w + 18, q.h + 18); c.fillStyle = '#fbeccb'; c.fillRect(q.x - 6, q.y - 6, q.w + 12, q.h + 12); c.clearRect(q.x, q.y, q.w, q.h); }
    // 壁の影
    c.fillStyle = 'rgba(92,48,62,.28)'; c.beginPath(); for (const q of w.solid) { const s = q.k === 'h' ? 46 : 15; c.moveTo(q.x, q.y + q.h); c.lineTo(q.x + s, q.y + q.h + s); c.lineTo(q.x + q.w + s, q.y + q.h + s); c.lineTo(q.x + q.w + s, q.y + s); c.lineTo(q.x + q.w, q.y); c.lineTo(q.x + q.w, q.y + q.h); c.closePath(); } c.fill();
    // 屋根
    w.solid.forEach((q, i) => {
      const u = 1.4, rc = document.createElement('canvas'); rc.width = q.w * u; rc.height = q.h * u; const a = rc.getContext('2d'); a.scale(u, u); q.roof = rc; const W = q.w, H = q.h;
      if (q.k === 'l') { a.fillStyle = '#b9793f'; a.fillRect(0, 0, W, H); a.fillStyle = '#d99a58'; a.fillRect(4, 4, W - 8, H - 8); a.strokeStyle = '#a3662f'; a.lineWidth = 2; for (let x = 4; x < Math.max(W, H); x += 13) { a.beginPath(); W >= H ? (a.moveTo(x, 4), a.lineTo(x, H - 4)) : (a.moveTo(4, x), a.lineTo(W - 4, x)); a.stroke(); } a.strokeStyle = '#8d5526'; a.lineWidth = 3; a.strokeRect(1.5, 1.5, W - 3, H - 3); q.side = '#8d5526'; return; }
      const kind = W < 90 && H < 90 ? 2 : i % 3 === 1 ? 1 : 0; q.side = ['#f6ead2', '#fbf4e6', '#e3d3b2'][kind];
      if (kind === 0) { // 瓦屋根
        const hz = W >= H, tile = (x, y, w2, h2, f) => { a.fillStyle = f; a.fillRect(x, y, w2, h2); };
        if (hz) { tile(0, 0, W, H / 2, '#e07d54'); tile(0, H / 2, W, H / 2, '#c9623f'); } else { tile(0, 0, W / 2, H, '#e07d54'); tile(W / 2, 0, W / 2, H, '#c9623f'); }
        a.strokeStyle = 'rgba(120,42,30,.35)'; a.lineWidth = 2; a.beginPath(); for (let t = 0; t < (hz ? W : H); t += 14) hz ? (a.moveTo(t, 0), a.lineTo(t, H)) : (a.moveTo(0, t), a.lineTo(W, t)); a.stroke();
        a.strokeStyle = 'rgba(255,214,170,.35)'; a.lineWidth = 1.5; a.beginPath(); for (let t = 9; t < (hz ? H : W); t += 18) hz ? (a.moveTo(0, t), a.lineTo(W, t)) : (a.moveTo(t, 0), a.lineTo(t, H)); a.stroke();
        a.strokeStyle = '#f3a079'; a.lineWidth = 7; a.beginPath(); hz ? (a.moveTo(0, H / 2), a.lineTo(W, H / 2)) : (a.moveTo(W / 2, 0), a.lineTo(W / 2, H)); a.stroke();
        if (W > 180 || H > 180) { const x = W * .72, y = H * .24; a.fillStyle = 'rgba(80,30,30,.3)'; a.fillRect(x + 6, y + 6, 30, 30); a.fillStyle = '#fbf4e6'; a.fillRect(x, y, 30, 30); a.fillStyle = '#54413c'; a.fillRect(x + 7, y + 7, 16, 16); }
      } else if (kind === 1) { // 屋上テラス
        a.fillStyle = '#fbf4e6'; a.fillRect(0, 0, W, H); a.fillStyle = '#8fd0cf'; a.fillRect(9, 9, W - 18, H - 18); a.fillStyle = '#a5dcd9'; for (let y = 9; y < H - 9; y += 24) for (let x = 9 + (y / 24 % 2 | 0) * 24; x < W - 9; x += 48) a.fillRect(x, y, Math.min(24, W - 9 - x), Math.min(24, H - 9 - y));
        const n = Math.max(1, Math.round(Math.max(W, H) / 130)); for (let z = 0; z < n; z++) { const x = W >= H ? W * (z + .5) / n : W / 2, y = W >= H ? H / 2 : H * (z + .5) / n, R = Math.min(36, W * .32, H * .32); a.fillStyle = 'rgba(20,70,80,.28)'; a.beginPath(); a.arc(x + 7, y + 8, R, 0, 7); a.fill(); for (let s = 0; s < 10; s++) { a.fillStyle = s % 2 ? '#fff' : ['#e2764f', '#ffb01f', '#2a8c98'][(z + i) % 3]; a.beginPath(); a.moveTo(x, y); a.arc(x, y, R, s / 10 * TAU, (s + 1) / 10 * TAU); a.fill(); } a.fillStyle = '#fff'; a.beginPath(); a.arc(x, y, 3.5, 0, 7); a.fill(); }
      } else { a.fillStyle = '#e3d3b2'; a.fillRect(0, 0, W, H); a.fillStyle = '#6f8f3c'; a.beginPath(); a.arc(W / 2, H / 2, W * .43, 0, 7); a.fill(); a.fillStyle = '#8db04d'; for (let s = 0; s < 7; s++) { a.beginPath(); a.arc(W / 2 - 4 + Math.cos(s * .9) * W * .22, H / 2 - 4 + Math.sin(s * .9) * W * .22, W * .15, 0, 7); a.fill(); } }
      a.strokeStyle = 'rgba(70,40,40,.35)'; a.lineWidth = 2; a.strokeRect(1, 1, W - 2, H - 2);
    });
  }

  event(g, e, me) { // シミュレーションの出来事を見た目に変える
    const mt = me ? me.team : 0, TEAM = mt ? [TC[1], TC[0]] : TC, TEAM_SOFT = mt ? [TS[1], TS[0]] : TS;
    if (e.h && ['swing', 'blink', 'ult', 'spawn', 'kill'].includes(e.type) && !this.seen(g, e.h, me)) return; // 見えない相手の位置を演出でも明かさない
    const P = (n, x, y, o) => { for (let i = 0; i < n; i++) { const a = o.a !== undefined ? o.a + rnd(-o.w, o.w) : rnd(TAU), v = rnd(.3, 1) * o.v; this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, T: o.T * rnd(.6, 1.2), s: o.s * rnd(.5, 1.2), f: Array.isArray(o.f) ? pick(o.f) : o.f, g: o.grow || 0 }); } };
    const F = (o, T) => this.fx.push({ t: 0, T, ...o });
    switch (e.type) {
      case 'tracer': { const a = Math.atan2(e.y2 - e.y, e.x2 - e.x), s = e.h.side || 0, ox = Math.cos(a) * 34 - Math.sin(a) * s * 9, oy = Math.sin(a) * 34 + Math.cos(a) * s * 9; F({ k: 'line', x: e.x + ox, y: e.y + oy, x2: e.x2, y2: e.y2, w: e.kind ? 8 : e.thin ? 2 : 3, f: e.kind ? '#ffd9a0' : e.thin ? '#fff3b8' : '#ffe08a' }, e.kind ? .32 : .07); F({ k: 'flash', x: e.x + ox, y: e.y + oy, r: e.thin ? 9 : 13 }, .05); P(2, e.x2, e.y2, { v: 120, T: .2, s: 3, f: '#ffd98a' }); break; }
      case 'prism': F({ k: 'line', x: e.x, y: e.y, x2: e.x2, y2: e.y2, w: 22, f: '#3f6bff' }, .5); F({ k: 'line', x: e.x, y: e.y, x2: e.x2, y2: e.y2, w: 12, f: '#57e6ff' }, .5); F({ k: 'line', x: e.x, y: e.y, x2: e.x2, y2: e.y2, w: 5, f: '#fff' }, .5); F({ k: 'flash', x: e.x2, y: e.y2, r: 24 }, .15); P(9, e.x2, e.y2, { v: 320, T: .4, s: 6, f: ['#57e6ff', '#fff', '#3f6bff'] }); if (me && dist(me, e) < 600) this.shake = Math.min(10, this.shake + 2); break;
      case 'lock': if (e.src === me || e.h === me) F({ k: 'ring', x: e.h.x, y: e.h.y, r: 70, f: '#ff3b30' }, .35); break;
      case 'nuke': F({ k: 'nuke', x: e.x, y: e.y, r: e.r }, 1.5); F({ k: 'ring', x: e.x, y: e.y, r: e.r * 1.5, f: '#fff' }, .7); F({ k: 'ring', x: e.x, y: e.y, r: e.r, f: '#ff7a2e' }, 1); P(90, e.x, e.y, { v: e.r * 4, T: 1.3, s: 22, f: ['#ffb01f', '#ff5a2e', '#fff3c9', '#6a4b43', '#4a3a40'] }); if (me) this.shake = Math.max(this.shake, dist(me, e) < 1300 ? 26 : 10); break;
      case 'snare': F({ k: 'ring', x: e.x, y: e.y, r: 90, f: '#ffcf2e' }, .5); P(16, e.x, e.y, { v: 300, T: .5, s: 6, f: ['#ffcf2e', '#fff', '#b9793f'] }); break;
      case 'bolt': F({ k: 'zig', x: e.x, y: e.y, x2: e.x2, y2: e.y2, w: 6 }, .22); P(10, e.x2, e.y2, { v: 260, T: .35, s: 5, f: ['#ffe27a', '#fff'] }); break;
      case 'hurt': if (e.h.reveal > 0 || this.seen(g, e.h, me)) P(e.dmg > 40 ? 9 : 2, e.x, e.y, { v: 210, T: .3, s: 4, f: ['#fff', TEAM_SOFT[e.h.team]] });
        if (me && e.src === me && e.h !== me) { const n = this.nums.find(q => q.h === e.h && q.t < .28 && !q.heal); if (n) { n.v += e.dmg; n.t = Math.min(n.t, .1); n.crit = n.crit || e.crit; } else this.nums.push({ h: e.h, x: e.x + rnd(-14, 14), y: e.y - 30, v: e.dmg, t: 0, crit: e.crit }); }
        if (e.h === me) { this.shake = Math.min(9, this.shake + e.dmg * .07); } break;
      case 'boom': if (e.kind === 'fw') { const f = pick([['#ff6ad5', '#fff'], ['#ffcf2e', '#ff8a2e'], ['#57d6ef', '#fff'], ['#9be07a', '#ffe14d']]); F({ k: 'flash', x: e.x, y: e.y, r: e.r * .4 }, .1); F({ k: 'ring', x: e.x, y: e.y, r: e.r, f: f[0] }, .4); P(20, e.x, e.y, { v: e.r * 5, T: .55, s: 8, f }); if (me && dist(me, e) < 500) this.shake = Math.min(9, this.shake + 2); break; }
        F({ k: e.kind === 'dust' ? 'dust' : 'boom', x: e.x, y: e.y, r: e.r }, e.kind === 'big' ? .5 : .34); P(e.kind === 'big' ? 34 : 14, e.x, e.y, { v: e.r * 3.6, T: .5, s: e.kind === 'big' ? 13 : 8, f: e.kind === 'dust' ? ['#f3dcb0', '#d9b27c'] : ['#ffb01f', '#ff7a2e', '#fff3c9', '#6a4b43'] }); if (me && dist(me, e) < 700) this.shake = Math.min(14, this.shake + (e.kind === 'big' ? 11 : 4)); break;
      case 'smack': F({ k: 'flash', x: e.x, y: e.y, r: 44 }, .09); F({ k: 'ring', x: e.x, y: e.y, r: 95, f: '#ffcf2e' }, .3); P(26, e.x, e.y, { v: 640, T: .4, s: 8, f: ['#fff', '#ffcf2e', '#ff8a2e'] }); if (me && dist(me, e) < 600) this.shake = Math.min(14, this.shake + 9); break;
      case 'summon': if (e.src && !this.seen(g, e.src, me)) break; F({ k: 'ring', x: e.x, y: e.y, r: 80, f: '#ffcf2e' }, .6); F({ k: 'ring', x: e.x, y: e.y, r: 50, f: '#fff' }, .4); P(24, e.x, e.y, { v: 300, T: .7, s: 8, f: ['#ffcf2e', '#fff', e.src ? TEAM_SOFT[e.src.team] : '#fff'] }); break;
      case 'bloom': F({ k: 'ring', x: e.x, y: e.y, r: e.r, f: '#ff9dbd' }, .45); F({ k: 'ring', x: e.x, y: e.y, r: e.r * .7, f: '#8fe08a' }, .5); P(18, e.x, e.y, { v: 300, T: .6, s: 9, f: ['#ff9dbd', '#fff', '#8fe08a'] }); break;
      case 'thread': if (e.h && !this.seen(g, e.h, me)) break; F({ k: 'line', x: e.x, y: e.y, x2: e.x2, y2: e.y2, w: 9, f: e.kind === 'guard' ? '#ffd98a' : '#8ff0a8' }, .35); F({ k: 'line', x: e.x, y: e.y, x2: e.x2, y2: e.y2, w: 3.5, f: '#fff' }, .35); P(6, e.x2, e.y2, { v: 130, T: .5, s: 6, f: [e.kind === 'guard' ? '#ffd98a' : '#8ff0a8', '#fff'] }); break;
      case 'quake': F({ k: 'quake', x: e.x, y: e.y, a: e.a, r: e.r }, .9); P(30, e.x, e.y, { a: e.a, w: .75, v: 620, T: .6, s: 11, f: ['#f3dcb0', '#b98a55', '#ffb01f'] }); if (me && dist(me, e) < 900) this.shake = 14; break;
      case 'swing': F({ k: 'arc', h: e.h, r: e.r }, .2); break;
      case 'wave': F({ k: 'wave', x: e.x, y: e.y, a: e.a, r: e.r }, .3); break;
      case 'sonar': F({ k: 'ring', x: e.x, y: e.y, r: e.r, f: TEAM[e.team] }, .7); break;
      case 'block': F({ k: 'ring', x: e.x, y: e.y, r: 16, f: '#fff' }, .14); break;
      case 'break': P(26, e.x, e.y, { v: 420, T: .6, s: 9, f: ['#bfe6ff', '#fff'] }); break;
      case 'spark': P(5, e.x, e.y, { v: 170, T: .25, s: 4, f: e.kind === 'water' ? '#7fe3f0' : e.kind === 'note' ? '#ff9dbd' : '#fff' }); break;
      case 'blink': F({ k: 'ghost', id: e.h.id, team: e.h.team === mt ? 0 : 1, x: e.x, y: e.y, a: e.h.aim, r: e.h.r }, .3); F({ k: 'line', x: e.x, y: e.y, x2: e.x2, y2: e.y2, w: 15, f: e.back ? '#57d6ef' : '#ffb52e' }, .22); break;
      case 'kill': P(26, e.x, e.y, { v: 330, T: .7, s: 9, f: [TEAM[e.h.team], TEAM_SOFT[e.h.team], '#fff', e.h.def.color] }); F({ k: 'ring', x: e.x, y: e.y, r: 70, f: '#fff' }, .3); break;
      case 'splash': F({ k: 'ring', x: e.x, y: e.y, r: 80, f: '#fff' }, .7); P(28, e.x, e.y, { v: 260, T: .7, s: 10, f: ['#fff', '#9be4ee'] }); break;
      case 'spawn': case 'revive': F({ k: 'ring', x: e.x, y: e.y, r: 90, f: e.type === 'revive' ? '#ffe27a' : TEAM[e.h.team] }, .7); if (e.type === 'revive') P(22, e.x, e.y, { v: 200, T: .9, s: 7, f: ['#ffe27a', '#fff'] }); break;
      case 'ult': { const f = e.h.def.color, me1 = e.h === me; F({ k: 'ult', h: e.h, f, tc: TEAM[e.h.team], r: me1 ? 250 : 210 }, 1.15); F({ k: 'ring', x: e.x, y: e.y, r: 330, f: '#fff' }, .45); F({ k: 'ring', x: e.x, y: e.y, r: 260, f }, .8); P(46, e.x, e.y, { v: 720, T: .9, s: 10, f: [f, '#fff', '#ffe27a', TEAM_SOFT[e.h.team]] }); if (me && dist(me, e) < 900) this.shake = Math.min(14, this.shake + (me1 ? 12 : 7)); break; }
      case 'pack': P(10, e.x, e.y, { v: 130, T: .5, s: 6, f: ['#4bd07a', '#fff'] }); break;
    }
  }
  seen(g, h, me) { return !me || h === me || h.vis; }
  inSight(g, me, h) { // 自分の目から体の一部でも見えるか
    if (h.team !== me.team && g.hidden(h, me)) return false; const d = dist(h, me); if (d > (me.buff.scope > 0 ? 1700 : 1150)) return false; if (d < 1) return true; const k = h.r * .75 / d, px = -(h.y - me.y) * k, py = (h.x - me.x) * k;
    return [0, 1, -1].some(s => g.world.sight(me.x, me.y, h.x + px * s, h.y + py * s));
  }

  draw(g, me, dt, aim) {
    const c = this.c, { W, H, cam } = this; if (this.world !== g.world) this.build(g);
    const t = g.t, focus = me || g.heroes.find(h => h === this.follow && !h.dead) || (this.follow = pick(g.heroes.filter(h => !h.dead)) || g.heroes[0]);
    // カメラ
    let tx = focus.x, ty = focus.y; if (me && aim && !me.dead) { tx += clamp((aim[0] - W / 2) / cam.s * .2, -130, 130); ty += clamp((aim[1] - H / 2) / cam.s * .2, -95, 95); }
    if (me && me.buff.scope > 0 && !me.dead) { const u = aim ? clamp(aim[0] / W * 2 - 1, -1, 1) : Math.cos(me.aim) * .8, v = aim ? clamp(aim[1] / H * 2 - 1, -1, 1) : Math.sin(me.aim) * .8; tx = me.x + u * 600; ty = me.y + v * 520; } // 照準モード: カメラを狙う先へ寄せる
    if (me && me.dead && me.killer && !me.killer.dead) { tx = lerp(me.x, me.killer.x, .5); ty = lerp(me.y, me.killer.y, .5); }
    cam.s = this.base * (this.zoom || 1); if (!me && this.offX) tx -= this.offX / cam.s;
    if (hyp(tx - cam.x, ty - cam.y) > 1100) { cam.x = tx; cam.y = ty; } const f = 1 - Math.exp(-(me ? 11 : 2.2) * dt); cam.x += (tx - cam.x) * f; cam.y += (ty - cam.y) * f;
    this.shake *= Math.exp(-9 * dt); const sh = this.calm ? 0 : this.shake, sx = rnd(-sh, sh), sy = rnd(-sh, sh);
    // 視界: 自分に見えているキャラクターだけを描く。見えない味方は影絵にする。鈴の音で見破った敵は例外。spot=自分か味方に見えている敵(ミニマップ用)
    this.dt = dt;
    for (const h of g.heroes) { if (!me || h === me) { h.vis = true; continue; } const v = (h.team !== me.team && h.reveal > 0) || this.inSight(g, me, h); if (v) h.visT = .1; else h.visT = (h.visT || 0) - dt; h.vis = h.visT > 0; h.spot = h.team !== me.team && (h.vis || g.heroes.some(a => a.team === me.team && a !== me && !a.dead && this.inSight(g, a, h))); }

    const S = cam.s * this.d; c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#1d95a8'; c.fillRect(0, 0, this.cv.width, this.cv.height);
    c.setTransform(S, 0, 0, S, (W / 2 - (cam.x - sx) * cam.s) * this.d, (H / 2 - (cam.y - sy) * cam.s) * this.d);
    const x0 = cam.x - W / 2 / cam.s - 20, x1 = cam.x + W / 2 / cam.s + 20, y0 = cam.y - H / 2 / cam.s - 20, y1 = cam.y + H / 2 / cam.s + 20;
    c.strokeStyle = 'rgba(255,255,255,.3)'; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath(); // 波
    for (let j = Math.floor(y0 / 46); j < y1 / 46; j++) for (let i = Math.floor(x0 / 130); i < x1 / 130; i++) { const k = Math.sin(i * 12.9 + j * 78.2) * 43758.5, q = k - Math.floor(k), x = i * 130 + q * 80 + Math.sin(t * .8 + q * 9) * 10, y = j * 46 + q * 20; c.moveTo(x, y); c.quadraticCurveTo(x + 9, y - 6, x + 18, y); c.quadraticCurveTo(x + 27, y + 6, x + 36 + q * 10, y); } c.stroke();
    c.fillStyle = '#a8743f'; c.fillRect(0, g.world.h, g.world.w, 22); c.fillStyle = 'rgba(8,70,84,.35)'; c.fillRect(8, g.world.h + 22, g.world.w, 16); c.fillRect(g.world.w, 10, 14, g.world.h + 28);
    const gx = clamp(x0, 0, g.world.w - 1), gy = clamp(y0, 0, g.world.h - 1), gw = clamp(x1, 1, g.world.w) - gx, gh = clamp(y1, 1, g.world.h) - gy, k = this.gk; if (gw > 0 && gh > 0) c.drawImage(this.ground, gx * k, gy * k, gw * k, gh * k, gx, gy, gw, gh);

    const mt = me ? me.team : 0, tc = T => TEAM[T === mt ? 0 : 1];
    for (const T of [0, 1]) { const s = g.spawnOf(T); c.fillStyle = tc(T) + '33'; c.fillRect(s.x, s.y, s.w, s.h); c.strokeStyle = tc(T); c.lineWidth = 5; c.setLineDash([22, 12]); c.lineDashOffset = -t * 20; c.strokeRect(s.x, s.y, s.w, s.h); c.setLineDash([]); }
    // 拠点
    if (g.point) { const p = g.point, col = p.owner < 0 ? '#fff' : tc(p.owner); c.lineWidth = 9; c.strokeStyle = p.open ? col : 'rgba(255,255,255,.5)'; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.stroke(); if (p.owner >= 0) { c.globalAlpha = .16; c.fillStyle = col; c.fill(); c.globalAlpha = 1; } if (p.cap > 0) { c.lineWidth = 15; c.strokeStyle = tc(p.capTeam); c.beginPath(); c.arc(p.x, p.y, p.r, -Math.PI / 2, -Math.PI / 2 + TAU * p.cap); c.stroke(); } if (p.contested) { c.globalAlpha = .5 + .4 * Math.sin(t * 9); c.strokeStyle = '#ffb01f'; c.lineWidth = 6; c.beginPath(); c.arc(p.x, p.y, p.r + 13, 0, 7); c.stroke(); c.globalAlpha = 1; } }
    if (g.cart) { const q = g.cart; c.globalAlpha = .22; c.fillStyle = tc(g.atkTeam); c.beginPath(); c.arc(q.x, q.y, 165, 0, 7); c.fill(); c.globalAlpha = 1; c.strokeStyle = q.state === 'contested' ? '#ffb01f' : tc(g.atkTeam); c.lineWidth = 5; c.stroke(); }
    for (const p of g.world.packs) { const r = p.big ? 21 : 15; c.fillStyle = 'rgba(60,40,40,.25)'; c.beginPath(); c.arc(p.x + 3, p.y + 4, r + 5, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(p.x, p.y, r + 5, 0, 7); c.fill(); if (p.t > 0) { c.strokeStyle = '#9aa9ad'; c.lineWidth = 4; c.beginPath(); c.arc(p.x, p.y, r, -1.57, -1.57 + TAU * (1 - p.t / (p.big ? 15 : 10))); c.stroke(); } else { c.fillStyle = '#2fb866'; c.beginPath(); c.arc(p.x, p.y, r, 0, 7); c.fill(); c.fillStyle = '#fff'; c.fillRect(p.x - r * .6, p.y - r * .2, r * 1.2, r * .4); c.fillRect(p.x - r * .2, p.y - r * .6, r * .4, r * 1.2); } }
    // 設置物
    for (const z of g.zones) { const col = tc(z.team); if (z.k !== 'field' && z.k !== 'dome') this.zone(c, z, col, t); if (z.k === 'field') { c.fillStyle = 'rgba(60,205,110,.24)'; c.beginPath(); c.arc(z.x, z.y, z.r, 0, 7); c.fill(); c.strokeStyle = col; c.lineWidth = 4; c.stroke(); c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 3; c.beginPath(); c.arc(z.x, z.y, z.r * ((t * .7) % 1), 0, 7); c.stroke(); c.fillStyle = '#2fb866'; c.fillRect(z.x - 13, z.y - 4, 26, 8); c.fillRect(z.x - 4, z.y - 13, 8, 26); } }
    for (const h of g.heroes) if (h.dead && h.team === mt && !h.fell) { c.globalAlpha = .6 + .3 * Math.sin(t * 5); c.strokeStyle = '#fff'; c.fillStyle = tc(h.team); c.lineWidth = 3; c.beginPath(); c.arc(h.x, h.y, 13, 0, 7); c.fill(); c.stroke(); c.globalAlpha = 1; c.fillStyle = '#fff'; c.font = '800 15px "M PLUS 1p",sans-serif'; c.textAlign = 'center'; c.fillText('×', h.x, h.y + 5); }

    this.shade(c, g, me || null, x0, y0, x1, y1);
    if (g.cart) this.cartArt(c, g, tc(g.atkTeam), t);
    // ヒーロー(下から順に、自分を最後に)
    const vis = g.heroes.filter(h => !h.dead && h.vis).sort((a, b) => (a === me) - (b === me));
    this.me = me; for (const h of vis) this.beams(c, g, h, t);
    for (const h of vis) this.hero(c, g, h, me, tc(h.team), t);
    // 弾
    for (const p of g.proj) this.shot(c, p, tc(p.team), t);
    for (const b of g.bombs) { const bl = Math.sin(t * 34) > 0; c.fillStyle = bl ? '#fff' : '#ff5a2e'; c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.arc(b.x, b.y, 10, 0, 7); c.fill(); c.stroke(); c.globalAlpha = .5; c.strokeStyle = '#ff5a2e'; c.lineWidth = 3; c.beginPath(); c.arc(b.x, b.y, 125, 0, 7); c.stroke(); c.globalAlpha = 1; }
    this.effects(c, g, dt);
    for (const z of g.zones) if (z.k === 'dome') { const gr = c.createRadialGradient(z.x - 40, z.y - 50, 10, z.x, z.y, z.r); gr.addColorStop(0, 'rgba(255,255,255,.3)'); gr.addColorStop(1, tc(z.team) + '55'); c.fillStyle = gr; c.beginPath(); c.arc(z.x, z.y, z.r, 0, 7); c.fill(); c.lineCap = 'butt'; c.strokeStyle = INK; c.lineWidth = 13; c.stroke(); c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = 8; c.stroke(); const mine = me && me.id === 'goura' && z.team === me.team, k = mine ? clamp(z.hp / z.max, 0, 1) : 1; c.strokeStyle = mine ? this.gauge(k, tc(z.team)) : tc(z.team); c.beginPath(); c.arc(z.x, z.y, z.r, -Math.PI / 2, -Math.PI / 2 + TAU * k); c.stroke(); }
    this.walls(c, g.world, x0, y0, x1, y1);
    for (const h of g.heroes) if (me && h.team === me.team && !h.dead && !h.vis) this.silhouette(c, h);
    for (const h of vis) this.bars(c, h, me, tc(h.team));
    if (me && !me.dead && me.reload > 0) this.reloadBar(c, me);
    for (const n of this.nums) { n.t += dt; const u = n.t / .8; if (u > 1) continue; c.globalAlpha = 1 - u * u; c.font = `italic 800 ${(n.crit ? 30 : 23) * (1 + Math.max(0, .12 - n.t) * 4)}px "Saira Condensed",sans-serif`; c.textAlign = 'center'; c.lineWidth = 5; c.strokeStyle = INK; c.lineJoin = 'round'; const y = n.y - u * 34; c.strokeText(Math.round(n.v), n.x, y); c.fillStyle = n.crit ? '#ffcf2e' : '#fff'; c.fillText(Math.round(n.v), n.x, y); } c.globalAlpha = 1; this.nums = this.nums.filter(n => n.t < .8);
    c.setTransform(this.d, 0, 0, this.d, 0, 0);
    if (me) { this.locks(c, g, me, aim); this.pointers(c, g, me, tc); }
  }
  shade(c, g, me, x0, y0, x1, y1) { // 自分から見えない所を暗くする
    if (!me) return; const px = me.x, py = me.y, far = 3000; c.beginPath();
    for (const q of g.world.high) {
      if (q.x > x1 + 300 || q.x + q.w < x0 - 300 || q.y > y1 + 300 || q.y + q.h < y0 - 300) continue;
      const P = [[q.x, q.y], [q.x + q.w, q.y], [q.x + q.w, q.y + q.h], [q.x, q.y + q.h]];
      for (let i = 0; i < 4; i++) { const a = P[i], b = P[(i + 1) % 4], n = (b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0]); if (n >= 0) continue; const e = p => { const d = hyp(p[0] - px, p[1] - py) || 1; return [p[0] + (p[0] - px) / d * far, p[1] + (p[1] - py) / d * far]; }; c.moveTo(...a); c.lineTo(...b); c.lineTo(...e(b)); c.lineTo(...e(a)); c.closePath(); }
    }
    c.fillStyle = 'rgba(38,52,82,.4)'; c.fill();
  }
  walls(c, w, x0, y0, x1, y1) {
    const { x: cx, y: cy } = this.cam, L = w.solid.filter(q => q.x < x1 + 90 && q.x + q.w > x0 - 90 && q.y < y1 + 90 && q.y + q.h > y0 - 90);
    L.sort((a, b) => (a.k === 'h') - (b.k === 'h') || hyp(b.x + b.w / 2 - cx, b.y + b.h / 2 - cy) - hyp(a.x + a.w / 2 - cx, a.y + a.h / 2 - cy));
    for (const q of L) {
      const k = q.k === 'h' ? .13 : .035, X = x => x + (x - cx) * k, Y = y => y + (y - cy) * k, l = q.x, r = q.x + q.w, t = q.y, b = q.y + q.h;
      const side = (ax, ay, bx, by, dark) => {
        c.fillStyle = q.side; c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.lineTo(X(bx), Y(by)); c.lineTo(X(ax), Y(ay)); c.closePath(); c.fill(); c.fillStyle = `rgba(74,44,72,${dark})`; c.fill();
        if (q.k === 'h') { const n = Math.floor(hyp(bx - ax, by - ay) / 62); c.fillStyle = 'rgba(30,86,100,.75)'; for (let i = 0; i < n; i++) { const u0 = (i + .3) / n, u1 = (i + .7) / n, pt = (u, v) => { const x = lerp(ax, bx, u), y = lerp(ay, by, u); return [lerp(x, X(x), v), lerp(y, Y(y), v)]; }; c.beginPath(); c.moveTo(...pt(u0, .3)); c.lineTo(...pt(u1, .3)); c.lineTo(...pt(u1, .75)); c.lineTo(...pt(u0, .75)); c.fill(); } }
      };
      if (l > cx) side(l, t, l, b, .12); if (r < cx) side(r, t, r, b, .38); if (t > cy) side(l, t, r, t, .05); if (b < cy) side(l, b, r, b, .28);
      c.drawImage(q.roof, X(l), Y(t), X(r) - X(l), Y(b) - Y(t));
    }
  }
  cartArt(c, g, col, t) {
    const q = g.cart; c.save(); c.translate(q.x, q.y); c.fillStyle = 'rgba(60,40,50,.3)'; c.beginPath(); c.roundRect(-44, -26, 108, 74, 12); c.fill(); c.rotate(q.ang); c.strokeStyle = INK; c.lineWidth = 2.5;
    const R = (x, y, w, h, r, f) => { c.fillStyle = f; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); c.stroke(); };
    for (const x of [-34, 18]) for (const y of [-37, 27]) R(x, y, 20, 10, 4, '#35434a'); R(-50, -31, 100, 62, 10, col); R(-44, -25, 62, 50, 6, '#fbf4e6'); R(24, -24, 20, 48, 6, '#9be4ee'); c.fillStyle = '#ffb01f'; c.beginPath(); c.arc(-13, 0, 17, 0, 7); c.fill(); c.stroke(); c.rotate(t); c.restore();
    c.save(); c.translate(q.x, q.y); c.rotate(q.ang); c.translate(-13, 0); c.rotate(t * (q.state === 'push' ? 3 : .6)); c.fillStyle = '#fff'; for (let i = 0; i < 3; i++) { c.rotate(TAU / 3); c.beginPath(); c.ellipse(8, 0, 6, 3, 0, 0, 7); c.fill(); } c.restore();
  }
  beams(c, g, h, t) {
    const ca = Math.cos(h.aim), sa = Math.sin(h.aim), line = (S, w, f) => { c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(S[0][0] + ca * 30, S[0][1] + sa * 30); for (const q of S) c.lineTo(q[2], q[3]); c.strokeStyle = f; c.lineWidth = w; c.stroke(); };
    if (h.id === 'misago' && h.buff.scope > 0) { const q = g.cast(h.x, h.y, ca, sa, 1700, h.team); c.save(); c.globalAlpha = .25 + .5 * h.draw; line([[h.x, h.y, q.x, q.y]], 1.5 + 2 * h.draw, '#ff7a2e'); c.restore(); }
    if (h.id === 'ruri') {
      if (h.input.fire && h.fireCd > 0 && !h.reload && h.ammo > 0) { const k = h.buff.prism > 0, q = k ? null : g.cast(h.x, h.y, ca, sa, 560, h.team, { r: 4 }), S = k ? g.rays(h.x, h.y, h.aim, h.team, 1900, 5).segs : [[h.x, h.y, q.x, q.y]], w = (k ? 1.8 : 1) * (1 + .15 * Math.sin(t * 50)); line(S, 11 * w, 'rgba(63,107,255,.45)'); line(S, 6 * w, '#57e6ff'); line(S, 2.4 * w, '#fff'); const e = S[S.length - 1]; if (Math.random() < .6) this.parts.push({ x: e[2], y: e[3], vx: rnd(-150, 150), vy: rnd(-150, 150), t: 0, T: .25, s: 5, f: '#a8f2ff', g: 0 }); }
      else if (h === this.me && h.chT >= 100) { c.setLineDash([3, 13]); line(g.rays(h.x, h.y, h.aim, h.team, 2400, 6).segs, 3, 'rgba(87,230,255,.75)'); c.setLineDash([]); } // 満タンのとき、はね返る道筋を本人にだけ見せる
    }
    if (h.beam) { const b = h.beam, dx = b.x - h.x, dy = b.y - h.y, mx = h.x + Math.cos(h.aim) * 120, my = h.y + Math.sin(h.aim) * 120; for (const [w, f] of [[13, 'rgba(79,216,234,.45)'], [5, '#eafdff']]) { c.beginPath(); c.moveTo(h.x + Math.cos(h.aim) * 30, h.y + Math.sin(h.aim) * 30); c.quadraticCurveTo(lerp(mx, h.x + dx / 2, .6), lerp(my, h.y + dy / 2, .6) + Math.sin(t * 9) * 6, b.x, b.y); c.strokeStyle = f; c.lineWidth = w + Math.sin(t * 20); c.stroke(); } }
    if (h.zap && h.input.fire) { const list = h.zap.length ? h.zap.map(e => [e.x, e.y]) : [0, 1].map(() => { const a = h.aim + rnd(-.5, .5), d = rnd(90, 190); return [h.x + Math.cos(a) * d, h.y + Math.sin(a) * d]; }); for (const p of list) this.zig(c, h.x + Math.cos(h.aim) * 26, h.y + Math.sin(h.aim) * 26, p[0], p[1], 4); } h.zap = h.input.fire ? h.zap : null;
    if (h.id === 'kohaku') { const k = h.song === 'heal' ? '255,207,46' : '60,207,110', p = (t * .8) % 1; c.fillStyle = `rgba(${k},.05)`; c.beginPath(); c.arc(h.x, h.y, 290, 0, 7); c.fill(); c.strokeStyle = `rgba(${k},${(h.buff.amp > 0 ? .8 : .3) * (1 - p)})`; c.lineWidth = h.buff.amp > 0 ? 6 : 2; c.beginPath(); c.arc(h.x, h.y, 290 * p, 0, 7); c.stroke(); }
    if (h.buff.tide > 0) { c.fillStyle = 'rgba(79,216,234,.2)'; c.beginPath(); c.arc(h.x, h.y, 340, 0, 7); c.fill(); c.strokeStyle = 'rgba(234,253,255,.8)'; c.lineWidth = 5; for (let i = 0; i < 3; i++) { const p = (t * .7 + i / 3) % 1; c.globalAlpha = 1 - p; c.beginPath(); c.arc(h.x, h.y, 340 * p, 0, 7); c.stroke(); } c.globalAlpha = 1; }
  }
  zig(c, x, y, x2, y2, w) { const n = 7, dx = x2 - x, dy = y2 - y, l = hyp(dx, dy) || 1; c.beginPath(); c.moveTo(x, y); for (let i = 1; i < n; i++) { const o = rnd(-15, 15); c.lineTo(x + dx * i / n - dy / l * o, y + dy * i / n + dx / l * o); } c.lineTo(x2, y2); c.strokeStyle = 'rgba(122,107,208,.8)'; c.lineWidth = w * 2.4; c.stroke(); c.strokeStyle = '#fff6c9'; c.lineWidth = w * .8; c.stroke(); }
  hero(c, g, h, me, col, t) {
    const z = h.act && h.act.type === 'leap' ? h.act.z : 0, s = h.r / 20 * (1 + z * .3);
    c.fillStyle = 'rgba(70,35,55,.32)'; c.beginPath(); c.ellipse(h.x + 5 + z * 40, h.y + 7 + z * 55, h.r * 1.02, h.r * .96, 0, 0, 7); c.fill();
    c.strokeStyle = col; c.lineWidth = h === me ? 4 : 3; c.globalAlpha = .95; c.beginPath(); c.arc(h.x, h.y, h.r + 7, 0, 7); c.stroke(); c.globalAlpha = 1;
    if (h === me) { c.fillStyle = '#fff'; c.save(); c.translate(h.x, h.y); c.rotate(h.aim); c.beginPath(); c.moveTo(h.r + 19, 0); c.lineTo(h.r + 10, -6); c.lineTo(h.r + 10, 6); c.fill(); c.restore(); }
    if (h.buff.rage > 0 || h.buff.visor > 0 || h.buff.tide > 0 || h.buff.blade > 0 || h.buff.eagle > 0 || h.buff.prism > 0) this.aura(c, h, t); this.status(c, h, t); if (h.buff.rage > 0 || h.buff.visor > 0) { c.fillStyle = h.buff.rage > 0 ? 'rgba(255,226,122,.45)' : 'rgba(255,122,46,.35)'; c.beginPath(); c.arc(h.x, h.y, h.r + 15 + Math.sin(t * 20) * 3, 0, 7); c.fill(); }
    const stun = h.stun > .2; c.save(); c.translate(h.x, h.y - z * 30); c.scale(s, s); c.rotate(h.aim + (stun ? Math.sin(t * 5) * .5 : 0)); if (h.invuln > 0) c.globalAlpha = .6; if (h.buff.cloak > 0) c.globalAlpha = .38;
    drawHero(c, h.id, { team: col === TEAM[0] ? 0 : 1, move: h.moveT, walk: clamp(hyp(h.vx, h.vy) / 150, 0, 1), fire: h.input.fire && h.fireCd > 0 && h.def.ammo, t, swing: h.swing / .3, draw: h.draw, barrier: h.barrier, rage: h.buff.rage > 0, blade: h.buff.blade > 0, song: h.song });
    if (h.flash > 0) { c.globalAlpha = h.flash * 4; c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, 19, 0, 7); c.fill(); } c.restore();
    if (stun) for (let i = 0; i < 3; i++) { const a = t * 5 + i * TAU / 3; c.fillStyle = '#ffcf2e'; c.strokeStyle = INK; c.lineWidth = 1.5; c.beginPath(); for (let k = 0; k < 10; k++) { const R = k % 2 ? 3 : 7, b = k / 10 * TAU; c.lineTo(h.x + Math.cos(a) * 26 + Math.cos(b) * R, h.y + Math.sin(a) * 15 - 8 + Math.sin(b) * R); } c.closePath(); c.fill(); c.stroke(); }
    if (h.over > 1) { c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 3; c.beginPath(); c.arc(h.x, h.y, h.r + 12, 0, 7); c.stroke(); c.fillStyle = 'rgba(190,232,255,.25)'; c.fill(); }
    if (h.barrier) this.shield(c, g, h, col, h === me); else h.barLag = h.barHp / (h.def.bar || 1100);
    if (h.act && h.act.type === 'revive') { const a = h.act; c.strokeStyle = '#ffe27a'; c.lineWidth = 7; c.beginPath(); c.arc(a.who.x, a.who.y, 34, -1.57, -1.57 + TAU * (1 - a.t / a.T)); c.stroke(); }
  }
  status(c, h, t) { // 付いている効果: 鈍足=青い輪、しるし=赤い的、攻撃上昇=金の矢じり、守り=白い六角、速度上昇=風
    const b = h.buff, R = h.r; c.lineCap = 'round';
    if (b.slow > 0) { c.fillStyle = 'rgba(90,160,70,.4)'; c.strokeStyle = '#4f9a35'; c.lineWidth = 4; c.beginPath(); for (let i = 0; i <= 24; i++) { const a = i / 24 * TAU, q = R + 11 + (i % 2 ? 5 : -2); c.lineTo(h.x + Math.cos(a) * q, h.y + Math.sin(a) * q); } c.fill(); c.stroke(); }
    if (b.mark > 0) { c.strokeStyle = '#ff2e63'; c.lineWidth = 3.5; c.beginPath(); c.arc(h.x, h.y, R + 15, 0, 7); for (let i = 0; i < 4; i++) { const a = t * 1.5 + i * TAU / 4; c.moveTo(h.x + Math.cos(a) * (R + 9), h.y + Math.sin(a) * (R + 9)); c.lineTo(h.x + Math.cos(a) * (R + 23), h.y + Math.sin(a) * (R + 23)); } c.stroke(); }
    if (b.power > 0) { c.fillStyle = '#ffcf2e'; c.strokeStyle = INK; c.lineWidth = 1.5; for (let i = 0; i < 3; i++) { const u = (t * 1.2 + i / 3) % 1, x = h.x + (i - 1) * 16, y = h.y + R + 14 - u * 20; c.globalAlpha = 1 - u * .8; c.beginPath(); c.moveTo(x, y - 7); c.lineTo(x + 7, y + 3); c.lineTo(x, y); c.lineTo(x - 7, y + 3); c.closePath(); c.fill(); c.stroke(); } c.globalAlpha = 1; }
    if (b.guard > 0) { c.strokeStyle = '#fff'; c.fillStyle = 'rgba(255,233,160,.3)'; c.lineWidth = 3; c.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + .5; c.lineTo(h.x + Math.cos(a) * (R + 13), h.y + Math.sin(a) * (R + 13)); } c.closePath(); c.fill(); c.stroke(); }
    if (b.haste > 0) { c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 3; c.beginPath(); const a = Math.atan2(h.vy, h.vx); for (const k of [-.5, 0, .5]) { const x = h.x - Math.cos(a + k) * (R + 8), y = h.y - Math.sin(a + k) * (R + 8); c.moveTo(x, y); c.lineTo(x - Math.cos(a) * 20, y - Math.sin(a) * 20); } c.stroke(); }
    if (b.breath > 0 && Math.random() < .4) this.parts.push({ x: h.x + rnd(-20, 20), y: h.y + rnd(-20, 20), vx: 0, vy: -70, t: 0, T: .6, s: 6, f: '#8ff0a8', g: 0 });
  }
  zone(c, z, col, t) { // 置いたもの
    const ring = (r, f, s, w = 4) => { c.beginPath(); c.arc(z.x, z.y, r, 0, 7); if (f) { c.fillStyle = f; c.fill(); } if (s) { c.strokeStyle = s; c.lineWidth = w; c.stroke(); } }, put = (v, s, f, k = .6) => this.parts.push({ x: z.x + rnd(-z.r, z.r) * .7, y: z.y + rnd(-z.r, z.r) * .7, vx: rnd(-20, 20), vy: -v, t: 0, T: k, s, f, g: 0 });
    if (z.k === 'burn') { ring(z.r, 'rgba(255,110,40,.38)', col); ring(z.r * (.72 + .05 * Math.sin(t * 11)), 'rgba(255,190,60,.35)'); if (Math.random() < .6) put(90, 9, pick(['#ff8a2e', '#ffcf2e', '#ff5a2e'])); }
    else if (z.k === 'tree') { ring(z.r, 'rgba(111,184,74,.18)', col, 5); ring(z.r * ((t * .5) % 1), null, 'rgba(255,255,255,.6)', 3); c.fillStyle = 'rgba(40,60,40,.3)'; c.beginPath(); c.arc(z.x + 10, z.y + 14, 54, 0, 7); c.fill(); for (const [R, n, f] of [[36, 7, '#4f9a35'], [20, 5, '#6fb84a']]) for (let i = 0; i < n; i++) { const a = i / n * TAU + Math.sin(t) * .06; c.fillStyle = f; c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.arc(z.x + Math.cos(a) * R, z.y + Math.sin(a) * R, 20, 0, 7); c.fill(); if (R > 30) c.stroke(); } ring(20, '#8fd060'); for (let i = 0; i < 6; i++) { const a = i * 1.05 + .3; c.fillStyle = '#ff9dbd'; c.beginPath(); c.arc(z.x + Math.cos(a) * 34, z.y + Math.sin(a) * 34, 6, 0, 7); c.fill(); } if (Math.random() < .3) put(40, 6, pick(['#ff9dbd', '#9be07a']), 1); }
    else if (z.k === 'ward') { ring(z.r, 'rgba(255,214,120,.2)', col, 7); c.save(); c.translate(z.x, z.y); c.rotate(t * .25); c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 3; for (const k of [0, 1]) { c.beginPath(); for (let i = 0; i < 4; i++) { const a = (i / 4 + k / 8) * TAU; c.lineTo(Math.cos(a) * z.r * .94, Math.sin(a) * z.r * .94); } c.closePath(); c.stroke(); } for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, x = Math.cos(a) * z.r * .94, y = Math.sin(a) * z.r * .94; c.fillStyle = '#ff7a3a'; c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 11, 0, 7); c.fill(); c.stroke(); c.fillStyle = '#ffe9a0'; c.beginPath(); c.arc(x, y, 5, 0, 7); c.fill(); } c.restore(); }
    else if (z.k === 'whirl') { ring(z.r, 'rgba(20,110,150,.5)', col, 6); c.save(); c.translate(z.x, z.y); c.lineCap = 'round'; for (let k = 0; k < 4; k++) { c.beginPath(); for (let i = 0; i <= 22; i++) { const u = i / 22, a = -t * 5 + k * TAU / 4 + u * 4.4; c.lineTo(Math.cos(a) * z.r * u * .95, Math.sin(a) * z.r * u * .95); } c.strokeStyle = k % 2 ? 'rgba(255,255,255,.75)' : 'rgba(127,227,240,.8)'; c.lineWidth = 9; c.stroke(); } c.restore(); ring(18, '#0d3640'); }
    else if (z.k === 'rain') { ring(z.r, 'rgba(194,71,168,.16)', col, 6); c.setLineDash([16, 14]); c.lineDashOffset = -t * 60; ring(z.r - 14, null, '#fff', 3); c.setLineDash([]); }
    else if (z.k === 'nuke') { // 着弾までの予告。中央ほど濃い
      const k = 1 - clamp(z.hp / 100, 0, 1), g = c.createRadialGradient(z.x, z.y, 0, z.x, z.y, z.r); g.addColorStop(0, 'rgba(255,60,30,.75)'); g.addColorStop(.45, 'rgba(255,130,30,.4)'); g.addColorStop(1, 'rgba(255,200,60,.14)'); ring(z.r, g, col, 8); for (const u of [.35, .7]) ring(z.r * u, null, 'rgba(255,255,255,.55)', 3); c.setLineDash([26, 18]); c.lineDashOffset = -t * 90; ring(z.r - 14, null, '#ffcf2e', 5); c.setLineDash([]); ring(Math.max(6, z.r * (1 - k)), null, '#fff', 7);
      c.save(); c.translate(z.x, z.y); for (let i = 0; i < 3; i++) { c.fillStyle = INK; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 52, i * TAU / 3 + .5, i * TAU / 3 + 1.55); c.fill(); } c.restore(); ring(15, '#ffcf2e', INK, 4);
    }
    else if (z.k === 'trap') { const own = !this.me || z.team === this.me.team; c.save(); c.globalAlpha = own ? 1 : .55; c.translate(z.x, z.y); c.strokeStyle = INK; c.lineWidth = 6; c.beginPath(); c.arc(0, 0, 17, 0, 7); c.stroke(); c.strokeStyle = col; c.lineWidth = 3; c.stroke(); c.fillStyle = '#dfe7ea'; c.strokeStyle = INK; c.lineWidth = 1.5; for (let i = 0; i < 10; i++) { c.rotate(TAU / 10); c.beginPath(); c.moveTo(15, -4); c.lineTo(7, 0); c.lineTo(15, 4); c.closePath(); c.fill(); c.stroke(); } c.restore(); ring(4, '#ffcf2e', INK, 1.5); if (own) ring(z.r, null, 'rgba(255,255,255,.5)', 1.5); }
    else if (z.k === 'turret') {
      c.fillStyle = 'rgba(60,40,50,.3)'; c.beginPath(); c.arc(z.x + 5, z.y + 7, 20, 0, 7); c.fill(); c.save(); c.translate(z.x, z.y); c.strokeStyle = INK; c.lineWidth = 5; for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + .5; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * 22, Math.sin(a) * 22); c.stroke(); } c.lineWidth = 2; c.fillStyle = col; c.beginPath(); c.arc(0, 0, 15, 0, 7); c.fill(); c.stroke(); c.rotate(z.aim); c.fillStyle = '#7b8288'; c.fillRect(4, -7, 20, 5); c.strokeRect(4, -7, 20, 5); c.fillRect(4, 2, 20, 5); c.strokeRect(4, 2, 20, 5); c.fillStyle = '#d9a23a'; c.beginPath(); c.arc(0, 0, 9, 0, 7); c.fill(); c.stroke(); c.restore();
      c.fillStyle = 'rgba(14,40,48,.8)'; c.fillRect(z.x - 20, z.y - 35, 40, 7); c.fillStyle = col; c.fillRect(z.x - 18, z.y - 33, 36 * clamp(z.hp / z.max, 0, 1), 3);
    }
  }
  aura(c, h, t) { // ウルトの効果が続いている間の光
    c.save(); c.translate(h.x, h.y); c.rotate(t * (this.calm ? .4 : 2.2)); c.fillStyle = h.def.color; c.strokeStyle = INK; c.lineWidth = 1.5; const R = h.r + 21 + Math.sin(t * 9) * 3;
    for (let i = 0; i < 8; i++) { c.rotate(TAU / 8); c.beginPath(); c.moveTo(R - 5, -7); c.lineTo(R + (i % 2 ? 9 : 16), 0); c.lineTo(R - 5, 7); c.closePath(); c.fill(); c.stroke(); } c.restore();
  }
  silhouette(c, h) { // 建物の向こうの味方。形だけを1色で描く
    const n = 160, o = this.sil || (this.sil = document.createElement('canvas')); if (o.width !== n) o.width = o.height = n; const q = o.getContext('2d'), s = h.r / 20 * 2;
    q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'source-over'; q.clearRect(0, 0, n, n); q.translate(n / 2, n / 2); q.scale(s, s); q.rotate(h.aim); drawHero(q, h.id, { move: h.moveT, walk: clamp(hyp(h.vx, h.vy) / 150, 0, 1) });
    q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = '#bfe3ff'; q.fillRect(0, 0, n, n); c.globalAlpha = .9; for (const [x, y] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) c.drawImage(o, h.x - n / 4 + x, h.y - n / 4 + y, n / 2, n / 2);
    q.fillStyle = TC[0]; q.fillRect(0, 0, n, n); c.drawImage(o, h.x - n / 4, h.y - n / 4, n / 2, n / 2); c.globalAlpha = 1;
  }
  gauge(k, col) { return k > .5 ? col : k > .25 ? '#ffb01f' : '#ff3b30'; }
  shield(c, g, h, col, mine) { // 盾。残りHPのゲージは使っている本人にだけ見せる
    const q = g.barSeg(h), k = clamp(h.barHp / (h.def.bar || 1100), 0, 1), a = h.aim, mx = (q.x1 + q.x2) / 2 + Math.cos(a) * 26, my = (q.y1 + q.y2) / 2 + Math.sin(a) * 26;
    const at = t => [(1 - t) ** 2 * q.x1 + 2 * t * (1 - t) * mx + t * t * q.x2, (1 - t) ** 2 * q.y1 + 2 * t * (1 - t) * my + t * t * q.y2];
    const arc = (t0, t1, w, f) => { if (t1 - t0 < .002) return; c.beginPath(); for (let i = 0; i <= 16; i++) c.lineTo(...at(lerp(t0, t1, i / 16))); c.lineWidth = w; c.strokeStyle = f; c.stroke(); };
    h.barLag = Math.max(k, (h.barLag ?? k) - (this.dt || 0) * .35);
    c.save(); c.lineJoin = 'round'; c.lineCap = 'round'; arc(0, 1, 25, col); arc(0, 1, 20, INK); if (!mine) { arc(0, 1, 14, '#d9f1ff'); c.restore(); return; } c.lineCap = 'butt'; arc(0, 1, 14, '#45606a'); arc(k, h.barLag, 14, '#fff'); arc(0, k, 14, this.gauge(k, '#7fd6ff'));
    c.strokeStyle = INK; c.lineWidth = 2; for (let i = 1; i < 10; i++) { const [x, y] = at(i / 10), [x2, y2] = at(i / 10 + .01), l = hyp(x2 - x, y2 - y), nx = -(y2 - y) / l * 7, ny = (x2 - x) / l * 7; c.beginPath(); c.moveTo(x - nx, y - ny); c.lineTo(x + nx, y + ny); c.stroke(); }
    c.restore();
  }
  minimap(cv, g, me) { // 左上の地図。味方は常に、敵は自分か味方に見えているときだけ出す
    const w = g.world, W = cv.clientWidth; if (!W) return; const H = Math.round(W * w.h / w.w), d = this.d, s = W / w.w; if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); this.mapBg = null; } const c = cv.getContext('2d');
    if (!this.mapBg || this.mapOf !== w) {
      this.mapOf = w; const b = this.mapBg = document.createElement('canvas'); b.width = cv.width; b.height = cv.height; const q = b.getContext('2d'); q.scale(s * d, s * d); q.fillStyle = '#e8c48c'; q.fillRect(0, 0, w.w, w.h);
      if (w.map.path) { q.beginPath(); w.map.path.forEach((p, i) => i ? q.lineTo(...p) : q.moveTo(...p)); q.lineJoin = q.lineCap = 'round'; q.lineWidth = 120; q.strokeStyle = '#fbeed2'; q.stroke(); q.lineWidth = 16; q.strokeStyle = '#a8743f'; q.stroke(); const e = w.at(w.len); q.fillStyle = '#a8743f'; q.beginPath(); q.arc(e.x, e.y, 62, 0, 7); q.fill(); }
      q.fillStyle = '#1d95a8'; for (const k of w.water) q.fillRect(k.x, k.y, k.w, k.h); q.fillStyle = '#8f4a35'; for (const k of w.high) q.fillRect(k.x, k.y, k.w, k.h); q.fillStyle = '#b98a55'; for (const k of w.solid) if (k.k === 'l') q.fillRect(k.x, k.y, k.w, k.h);
    }
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(this.mapBg, 0, 0); c.setTransform(d, 0, 0, d, 0, 0); const col = T => TC[T === me.team ? 0 : 1], dot = (x, y, r, f, l = 1.5) => { c.beginPath(); c.arc(x * s, y * s, r, 0, 7); c.fillStyle = f; c.fill(); c.lineWidth = l; c.strokeStyle = '#fff'; c.stroke(); };
    for (const T of [0, 1]) { const q = g.spawnOf(T); c.globalAlpha = .55; c.fillStyle = col(T); c.fillRect(q.x * s, q.y * s, q.w * s, q.h * s); } c.globalAlpha = 1;
    if (g.point) { const p = g.point; c.beginPath(); c.arc(p.x * s, p.y * s, p.r * s, 0, 7); c.fillStyle = p.owner < 0 ? '#ffffffb0' : col(p.owner) + '90'; c.fill(); c.lineWidth = 2; c.strokeStyle = p.contested ? '#ffb01f' : '#fff'; c.stroke(); }
    for (const p of w.packs) if (p.t <= 0) { c.fillStyle = '#1f9d55'; const r = p.big ? 3 : 2; c.fillRect(p.x * s - r, p.y * s - r, r * 2, r * 2); }
    if (g.cart) { const p = g.cart; c.fillStyle = '#ffb01f'; c.strokeStyle = INK; c.lineWidth = 1.5; c.beginPath(); c.rect(p.x * s - 5, p.y * s - 5, 10, 10); c.fill(); c.stroke(); }
    for (const h of g.heroes) { if (h === me) continue; const ally = h.team === me.team; if (h.dead) { if (ally) { c.strokeStyle = '#33464f'; c.lineWidth = 2; const x = h.x * s, y = h.y * s; c.beginPath(); c.moveTo(x - 3, y - 3); c.lineTo(x + 3, y + 3); c.moveTo(x + 3, y - 3); c.lineTo(x - 3, y + 3); c.stroke(); } } else if (ally || h.spot) dot(h.x, h.y, 4, col(h.team)); }
    c.save(); c.translate(me.x * s, me.y * s); c.rotate(me.aim); c.beginPath(); c.moveTo(9, 0); c.lineTo(-5, -6); c.lineTo(-2, 0); c.lineTo(-5, 6); c.closePath(); c.fillStyle = me.dead ? '#8a989c' : '#fff'; c.strokeStyle = INK; c.lineWidth = 2; c.stroke(); c.fill(); c.restore();
  }
  reloadBar(c, h) { // リロード中のゲージ。自分の頭上にだけ出す
    const w = 74, x = h.x - w / 2, y = h.y - h.r - 30, k = clamp(1 - h.reload / (h.def.reload || 1), 0, 1);
    c.fillStyle = INK; c.beginPath(); c.roundRect(x - 3, y - 3, w + 6, 15, 5); c.fill(); c.fillStyle = '#45606a'; c.fillRect(x, y, w, 9); c.fillStyle = '#ffb01f'; c.fillRect(x, y, w * k, 9); c.fillStyle = '#fff'; c.fillRect(x + w * k - 1.5, y - 1, 3, 11);
    c.font = '800 14px "M PLUS 1p",sans-serif'; c.textAlign = 'center'; c.lineWidth = 4; c.lineJoin = 'round'; c.strokeStyle = INK; c.strokeText('リロード中', h.x, y - 8); c.fillStyle = '#ffe9a0'; c.fillText('リロード中', h.x, y - 8);
  }
  bars(c, h, me, col) {
    const ally = !me || h.team === me.team, w = h.def.role === 'tank' ? 76 : 56, x = h.x - w / 2, y = h.y - h.r - 27, tot = Math.max(h.max, h.hp + h.over); if (h === me) return;
    c.fillStyle = 'rgba(14,40,48,.8)'; c.fillRect(x - 2, y - 2, w + 4, 11); c.fillStyle = ally ? (h.hp < h.max * .4 ? '#ffb01f' : '#fff') : '#ff4b45'; c.fillRect(x, y, w * h.hp / tot, 7); if (h.over > 0) { c.fillStyle = '#6fd0ff'; c.fillRect(x + w * h.hp / tot, y, w * h.over / tot, 7); }
    c.fillStyle = 'rgba(14,40,48,.55)'; for (let k = 50; k < tot; k += 50) c.fillRect(x + w * k / tot, y, 1.2, 7);
    c.font = '800 13px "M PLUS 1p",sans-serif'; c.textAlign = 'center'; c.lineWidth = 3.5; c.strokeStyle = 'rgba(14,40,48,.85)'; c.lineJoin = 'round'; const nm = h.def.minion ? `部下 ${Math.ceil(h.ttl)}秒` : (h.summon ? '召喚 ' : '') + (h.name || h.def.name); c.strokeText(nm, h.x, y - 6); c.fillStyle = ally ? '#dff1ff' : '#ffd9d3'; c.fillText(nm, h.x, y - 6);
  }
  shot(c, p, col, t) {
    if (p.age < .02) return; c.save(); c.translate(p.x, p.y); c.rotate(Math.atan2(p.dy, p.dx)); const B = (x, y, a, b, f) => { c.fillStyle = f; c.beginPath(); c.ellipse(x, y, a, b, 0, 0, 7); c.fill(); };
    if (p.kind === 'arrow') { c.fillStyle = col + '88'; c.fillRect(-46, -2.5, 40, 5); c.strokeStyle = INK; c.lineWidth = 5; c.beginPath(); c.moveTo(-20, 0); c.lineTo(9, 0); c.stroke(); c.strokeStyle = '#fff3d0'; c.lineWidth = 2.4; c.stroke(); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(16, 0); c.lineTo(5, -5); c.lineTo(5, 5); c.fill(); }
    else if (p.kind === 'water') { B(-8, 0, 15, 5, 'rgba(79,216,234,.5)'); B(0, 0, 8, 7, '#fff'); B(0, 0, 5.5, 5, '#2fc4dc'); }
    else if (p.kind === 'note') { B(-6, 0, 12, 6, 'rgba(224,82,125,.4)'); B(0, 0, 8, 8, '#fff'); B(0, 0, 5.5, 5.5, '#e0527d'); }
    else if (p.kind === 'rocket') { B(-16, 0, 19 + rnd(6), 6, '#ffb01f'); B(0, 0, 11, 6, '#35434a'); B(4, 0, 4, 4, '#ff7a2e'); }
    else if (p.kind === 'bomb') { B(0, 0, 11, 11, INK); B(0, 0, 8, 8, Math.sin(t * 40) > 0 ? '#fff' : '#57d6ef'); }
    else if (p.kind === 'fire') { B(-26, 0, 40, 15, 'rgba(255,110,40,.5)'); B(-8, 0, 28, 17, '#ff8a2e'); B(0, 0, 17, 11, '#ffe27a'); B(4, 0, 8, 6, '#fff'); this.parts.push({ x: p.x, y: p.y, vx: rnd(-50, 50), vy: rnd(-50, 50), t: 0, T: .4, s: 9, f: pick(['#ff8a2e', '#ffcf2e']), g: 0 }); }
    else if (p.kind === 'hook') { c.strokeStyle = INK; c.lineWidth = 6; const L = Math.min(p.age * p.v, 560); c.setLineDash([9, 6]); c.beginPath(); c.moveTo(-L, 0); c.lineTo(-8, 0); c.stroke(); c.strokeStyle = '#c9d3d6'; c.lineWidth = 3; c.stroke(); c.setLineDash([]); for (const [w, f] of [[9, INK], [5, '#dfe7ea']]) { c.strokeStyle = f; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(-14, 0); c.lineTo(10, 0); c.moveTo(-3, -13); c.quadraticCurveTo(16, -9, 13, 0); c.quadraticCurveTo(16, 9, -3, 13); c.stroke(); } }
    else if (p.kind === 'barrel') { c.rotate(t * 9); B(0, 0, 15, 12, INK); B(0, 0, 13, 10, '#a8623f'); c.fillStyle = '#5f7078'; c.fillRect(-7, -10, 3, 20); c.fillRect(4, -10, 3, 20); B(0, 0, 3, 3, '#ffcf2e'); }
    else if (p.kind === 'orb') { B(-9, 0, 17, 7, 'rgba(255,150,70,.45)'); B(0, 0, 11, 11, '#ff7a3a'); B(0, 0, 7.5, 7.5, '#ffe9a0'); }
    else if (p.kind === 'firework') { B(-15, 0, 18 + rnd(6), 5, '#ffcf2e'); B(0, 0, 10, 7, INK); B(0, 0, 8, 5.4, '#c247a8'); B(3, 0, 3, 3, '#fff'); }
    else if (p.kind === 'ember') { B(-8, 0, 14, 6, 'rgba(255,110,40,.5)'); B(0, 0, 8, 8, '#ff8a2e'); B(0, 0, 4.5, 4.5, '#ffe27a'); }
    else if (p.kind === 'shock') { B(-14, 0, 20, 8, 'rgba(87,214,239,.5)'); B(0, 0, 11, 11, INK); B(0, 0, 8.5, 8.5, '#57d6ef'); B(0, 0, 4, 4, '#fff'); }
    else if (p.kind === 'nail') { c.fillStyle = col + '99'; c.fillRect(-20, -2, 20, 4); B(0, 0, 7, 2.6, INK); B(0, 0, 5.5, 1.6, '#ffe08a'); }
    else if (p.kind === 'disc') { c.rotate(t * 16); c.fillStyle = INK; for (let i = 0; i < 8; i++) { c.rotate(TAU / 8); c.fillRect(11, -4, 9, 8); } B(0, 0, 15, 15, INK); B(0, 0, 12.5, 12.5, '#d9a23a'); B(0, 0, 5, 5, '#6b4a1f'); }
    else if (p.kind === 'shuriken') { c.fillStyle = col + '77'; c.fillRect(-24, -2, 22, 4); c.rotate(t * 26); c.fillStyle = '#eaf4f8'; c.strokeStyle = INK; c.lineWidth = 1.6; c.beginPath(); for (let i = 0; i < 8; i++) { const R = i % 2 ? 3.4 : 10, a = i / 8 * TAU; c.lineTo(Math.cos(a) * R, Math.sin(a) * R); } c.closePath(); c.fill(); c.stroke(); }
    else if (p.kind === 'seed') { B(-7, 0, 12, 4, 'rgba(111,184,74,.5)'); B(0, 0, 8, 5.6, INK); B(0, 0, 6.4, 4, '#c9e88a'); }
    else if (p.kind === 'bud') { B(-8, 0, 13, 6, 'rgba(255,157,189,.5)'); B(0, 0, 10, 9, INK); B(0, 0, 8.4, 7.4, '#ff9dbd'); B(-5, 0, 4, 6, '#6fb84a'); }
    else if (p.kind === 'root') { c.strokeStyle = INK; c.lineWidth = 9; c.lineCap = 'round'; for (const [w, f] of [[9, INK], [5, '#8a5a33']]) { c.lineWidth = w; c.strokeStyle = f; for (const s of [-1, 1]) { c.beginPath(); for (let i = 0; i <= 8; i++) c.lineTo(8 - i * 5, Math.sin(i * .9 + t * 20) * 7 * s); c.stroke(); } } B(8, 0, 7, 7, '#6fb84a'); }
    else if (p.kind === 'needle') { c.strokeStyle = '#ff2e63'; c.lineWidth = 3; c.beginPath(); c.moveTo(-44, Math.sin(t * 20) * 5); c.quadraticCurveTo(-24, -6, -12, 0); c.stroke(); c.strokeStyle = INK; c.lineWidth = 6; c.beginPath(); c.moveTo(-14, 0); c.lineTo(14, 0); c.stroke(); c.strokeStyle = '#ffe3a8'; c.lineWidth = 3; c.stroke(); }
    else if (p.kind === 'missile') { B(-15, 0, 13 + rnd(7), 4, '#ffb01f'); B(-10, 0, 7, 2.6, '#fff3c9'); c.fillStyle = '#3d3a4a'; c.strokeStyle = INK; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-9, -7); c.lineTo(-3, 0); c.lineTo(-9, 7); c.closePath(); c.fill(); c.stroke(); B(0, 0, 10, 4.6, INK); B(0, 0, 8.6, 3.3, '#f5f2ea'); B(5, 0, 4, 3, '#e5383b'); if (Math.random() < .5) this.parts.push({ x: p.x, y: p.y, vx: rnd(-20, 20), vy: rnd(-20, 20), t: 0, T: .35, s: 6, f: pick(['#fff', '#d8d8de']), g: 0 }); }
    else if (p.kind === 'shockwave') { const k = Math.min(1, p.age * 6); for (const [w, f, o] of [[17, INK, 0], [11, '#ffb01f', 0], [5, '#fff', 0], [5, 'rgba(255,255,255,.55)', -16], [4, 'rgba(255,255,255,.3)', -29]]) { c.strokeStyle = f; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.arc(o - 22, 0, 34, -.95 * k, .95 * k); c.stroke(); } }
    else if (p.kind === 'meteor') { B(-110, 0, 170, 58, 'rgba(60,143,124,.3)'); B(-60, 0, 130, 76, 'rgba(79,216,190,.45)'); B(0, 0, p.r, p.r, 'rgba(155,240,215,.75)'); B(6, 0, p.r * .66, p.r * .66, '#eafff6'); c.rotate(t * 5); c.fillStyle = '#ffcf2e'; c.beginPath(); for (let k = 0; k < 10; k++) { const R = k % 2 ? 20 : 48, a = k / 10 * TAU; c.lineTo(Math.cos(a) * R, Math.sin(a) * R); } c.fill(); for (let i = 0; i < 2; i++) this.parts.push({ x: p.x + rnd(-60, 60), y: p.y + rnd(-60, 60), vx: 0, vy: 0, t: 0, T: .6, s: 9, f: pick(['#9bf0d7', '#fff', '#ffcf2e']), g: 0 }); }
    c.restore();
  }
  effects(c, g, dt) {
    for (const f of this.fx) {
      f.t += dt; const u = f.t / f.T; if (u >= 1) continue; const a = 1 - u; c.globalAlpha = a; c.lineCap = 'round';
      if (f.k === 'line') { c.strokeStyle = f.f; c.lineWidth = f.w * a; c.beginPath(); c.moveTo(f.x, f.y); c.lineTo(f.x2, f.y2); c.stroke(); }
      else if (f.k === 'flash') { c.fillStyle = '#fff3b8'; c.beginPath(); c.arc(f.x, f.y, f.r, 0, 7); c.fill(); }
      else if (f.k === 'zig') this.zig(c, f.x, f.y, f.x2, f.y2, f.w);
      else if (f.k === 'ring') { c.strokeStyle = f.f; c.lineWidth = 3 + 9 * a; c.beginPath(); c.arc(f.x, f.y, f.r * (1 - a * a * a), 0, 7); c.stroke(); }
      else if (f.k === 'boom') { c.fillStyle = '#ffb01f'; c.beginPath(); c.arc(f.x, f.y, f.r * Math.sqrt(u), 0, 7); c.fill(); c.fillStyle = '#fff6d8'; c.beginPath(); c.arc(f.x, f.y, f.r * .7 * Math.sqrt(u) * a, 0, 7); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 7 * a; c.beginPath(); c.arc(f.x, f.y, f.r * Math.sqrt(u), 0, 7); c.stroke(); }
      else if (f.k === 'nuke') { const q = 1 - (1 - Math.min(1, u * 3)) ** 3, R = f.r * q, gr = c.createRadialGradient(f.x, f.y, 0, f.x, f.y, R + 1); gr.addColorStop(0, '#fff'); gr.addColorStop(.35, '#fff0b0'); gr.addColorStop(.7, '#ff8a2e'); gr.addColorStop(1, 'rgba(229,56,59,.25)'); c.globalAlpha = Math.min(1, a * 1.5); c.fillStyle = gr; c.beginPath(); c.arc(f.x, f.y, R, 0, 7); c.fill(); for (let i = 0; i < 14; i++) { const b = i / 14 * TAU + .2, d = R * (.72 + .12 * Math.sin(i * 5)); c.fillStyle = i % 2 ? '#ff8a2e' : '#8a5346'; c.globalAlpha = a * .7; c.beginPath(); c.arc(f.x + Math.cos(b) * d, f.y + Math.sin(b) * d, R * .17, 0, 7); c.fill(); } }
      else if (f.k === 'dust') { c.strokeStyle = '#f8e6c2'; c.lineWidth = 22 * a; c.beginPath(); c.arc(f.x, f.y, f.r * Math.sqrt(u), 0, 7); c.stroke(); }
      else if (f.k === 'quake') { c.strokeStyle = '#7a4a35'; c.lineWidth = 7 * a + 1; for (let i = -3; i <= 3; i++) { const b = f.a + i * .22; c.beginPath(); c.moveTo(f.x, f.y); for (let d = 40; d <= f.r * Math.min(1, u * 5); d += 34) { const w = Math.sin(d * 1.7 + i * 5) * .05; c.lineTo(f.x + Math.cos(b + w) * d, f.y + Math.sin(b + w) * d); } c.stroke(); } c.fillStyle = 'rgba(255,176,31,.35)'; c.beginPath(); c.moveTo(f.x, f.y); c.arc(f.x, f.y, f.r * Math.min(1, u * 5), f.a - .75, f.a + .75); c.fill(); }
      else if (f.k === 'ult') { // 発動した人を中心に、光の筋と光輪。見えなくなったら描かない
        const h = f.h; if (h.dead || !h.vis) continue; const q = Math.min(1, u * 5), R = f.r * (1 - (1 - q) ** 3); c.save(); c.translate(h.x, h.y);
        const gr = c.createRadialGradient(0, 0, 0, 0, 0, R); gr.addColorStop(0, '#fff'); gr.addColorStop(.3, f.f); gr.addColorStop(1, f.f + '00'); c.globalAlpha = a * .75; c.fillStyle = gr; c.beginPath(); c.arc(0, 0, R, 0, 7); c.fill();
        c.globalAlpha = Math.min(1, a * 1.6); c.rotate(this.calm ? 0 : u * 1.1); for (let i = 0; i < 12; i++) { c.rotate(TAU / 12); const L = R * (i % 2 ? 1.25 : .85), w = (i % 2 ? 9 : 15) * a; c.fillStyle = i % 2 ? '#fff' : f.f; c.beginPath(); c.moveTo(h.r + 10, -w); c.lineTo(L, 0); c.lineTo(h.r + 10, w); c.fill(); }
        c.strokeStyle = INK; c.lineWidth = 11 * a + 3; c.beginPath(); c.arc(0, 0, h.r + 16 + 10 * a, 0, 7); c.stroke(); c.strokeStyle = f.tc; c.lineWidth = 7 * a + 2; c.stroke(); c.restore();
      }
      else if (f.k === 'arc') { const h = f.h; c.strokeStyle = '#fff'; c.lineWidth = f.r * .28 * a; c.beginPath(); c.arc(h.x, h.y, f.r * .78, h.aim + 1 - u * 2, h.aim + 1); c.stroke(); }
      else if (f.k === 'wave') { c.strokeStyle = '#ff9dbd'; for (let i = 0; i < 3; i++) { c.lineWidth = 12 * a; c.beginPath(); c.arc(f.x, f.y, Math.max(5, f.r * (u * 1.1 - i * .16)), f.a - .6, f.a + .6); c.stroke(); } }
      else if (f.k === 'ghost') { c.save(); c.globalAlpha = a * .5; c.translate(f.x, f.y); c.rotate(f.a); c.scale(f.r / 20, f.r / 20); drawHero(c, f.id, { team: f.team }); c.restore(); }
    } c.globalAlpha = 1; this.fx = this.fx.filter(f => f.t < f.T);
    for (const p of this.parts) { p.t += dt; const u = p.t / p.T; if (u >= 1) continue; p.vx *= 1 - 4 * dt; p.vy *= 1 - 4 * dt; p.x += p.vx * dt; p.y += p.vy * dt; c.fillStyle = p.f; c.globalAlpha = 1 - u * u; c.beginPath(); c.arc(p.x, p.y, p.s * (1 - u * .7), 0, 7); c.fill(); } c.globalAlpha = 1; this.parts = this.parts.filter(p => p.t < p.T); if (this.parts.length > 420) this.parts.splice(0, this.parts.length - 420);
  }
  locks(c, g, me, aim) { // ロックオンの枠と、照準モードのため具合
    const box = (h, k, f, w = 3.5) => { const [x, y] = this.toScreen(h.x, h.y), R = (h.r + 12 + (1 - k) * 34) * this.cam.s, L = R * .5; c.save(); c.translate(x, y); c.rotate((1 - k) * .9); c.lineCap = 'butt'; for (const [s, q] of [[INK, w + 3], [f, w]]) { c.strokeStyle = s; c.lineWidth = q; c.beginPath(); for (const a of [-1, 1]) for (const b of [-1, 1]) { c.moveTo(a * R, b * (R - L)); c.lineTo(a * R, b * R); c.lineTo(a * (R - L), b * R); } c.stroke(); } c.restore(); };
    const tag = (h, s, f) => { const [x, y] = this.toScreen(h.x, h.y), Y = y + (h.r + 34) * this.cam.s; c.font = '800 14px "M PLUS 1p",sans-serif'; c.textAlign = 'center'; c.lineWidth = 4; c.lineJoin = 'round'; c.strokeStyle = INK; c.strokeText(s, x, Y); c.fillStyle = f; c.fillText(s, x, Y); };
    if (me.id === 'beigun' && !me.dead) { if (me.lockC && !me.lockC.dead) box(me.lockC, clamp(me.draw, 0, 1), '#ffcf2e'); if (me.lock && !me.lock.dead) { box(me.lock, 1, '#ff3b30', 5); tag(me.lock, 'ロックオン', '#ff8a80'); } }
    if (!me.dead && g.heroes.some(h => h.id === 'beigun' && h.team !== me.team && !h.dead && h.lock === me)) { c.globalAlpha = .55 + .45 * Math.sin(g.t * 14); box(me, 1, '#ff3b30', 4); c.globalAlpha = 1; tag(me, '狙われている', '#ff8a80'); }
    if (me.buff.scope > 0 && !me.dead) { const v = c.createRadialGradient(this.W / 2, this.H / 2, this.H * .42, this.W / 2, this.H / 2, hyp(this.W, this.H) * .55); v.addColorStop(0, 'rgba(13,54,64,0)'); v.addColorStop(1, 'rgba(13,54,64,.55)'); c.fillStyle = v; c.fillRect(0, 0, this.W, this.H); const [x, y] = aim || this.toScreen(me.x, me.y), R = aim ? 27 : 46; c.lineCap = 'butt'; for (const [s, w, k] of [[INK, 8, 1], ['rgba(255,255,255,.35)', 4, 1], [me.draw >= 1 ? '#ff7a2e' : '#ffe14d', 4, me.draw]]) { c.strokeStyle = s; c.lineWidth = w; c.beginPath(); c.arc(x, y, R, -Math.PI / 2, -Math.PI / 2 + TAU * k); c.stroke(); } }
  }
  pointers(c, g, me, tc) { // 画面外の目標と、撃たれた方向
    const { W, H } = this, o = g.objective(), [sx, sy] = this.toScreen(o.x, o.y), m = 70, x = clamp(sx, m, W - m), y = clamp(sy, 118, H - 150), off = x !== sx || y !== sy;
    if (off || dist(o, me) > 430) { c.save(); c.translate(x, y); c.fillStyle = '#fff'; c.strokeStyle = INK; c.lineWidth = 2.5; c.beginPath(); c.moveTo(0, -17); c.lineTo(17, 0); c.lineTo(0, 17); c.lineTo(-17, 0); c.closePath(); c.fill(); c.stroke(); c.fillStyle = INK; c.font = '800 15px "M PLUS 1p",sans-serif'; c.textAlign = 'center'; c.fillText(g.escort ? '車' : '拠', 0, 5.5); c.font = '800 14px "Saira Condensed",sans-serif'; c.lineWidth = 4; c.strokeStyle = 'rgba(255,255,255,.9)'; const d = Math.round(dist(o, me) / 22) + 'm'; c.strokeText(d, 0, 33); c.fillText(d, 0, 33); if (off) { c.rotate(Math.atan2(sy - y, sx - x)); c.beginPath(); c.moveTo(32, 0); c.lineTo(22, -7); c.lineTo(22, 7); c.fill(); } c.restore(); }
    for (const [s, at] of me.hurtBy) { const a = 1 - (g.t - at) / 1.1; if (a <= 0 || me.dead) continue; const [px, py] = this.toScreen(me.x, me.y), b = Math.atan2(s.y - me.y, s.x - me.x); c.globalAlpha = a; c.strokeStyle = '#e5383b'; c.lineWidth = 9; c.lineCap = 'butt'; c.beginPath(); c.arc(px, py, 96, b - .28, b + .28); c.stroke(); c.globalAlpha = 1; }
  }
}
