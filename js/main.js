// 画面と入力。ゲーム本体(sim.js)を動かし、メニューとHUDを更新する。
{
  const $ = id => document.getElementById(id), KEYS = { fire: '左クリック', alt: '右クリック', shift: 'Shift', e: 'E', q: 'Q' };
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  const save = (() => { try { return JSON.parse(localStorage.getItem('topwatch') || '{}'); } catch { return {}; } })();
  const set = { hero: PICK_IDS.includes(save.hero) ? save.hero : 'ren', mode: MODES[save.mode] ? save.mode : 'control', diff: DIFFS[save.diff] ? save.diff : 'easy', vol: save.vol ?? .5, xc: /^#[0-9a-f]{6}$/i.test(save.xc) ? save.xc : '#ffffff', xw: save.xw >= 1 && save.xw <= 8 ? +save.xw : 2.5 };
  const store = () => { try { localStorage.setItem('topwatch', JSON.stringify(set)); } catch { /* 保存できなくても遊べる */ } };
  const R = new Renderer($('view')); Sound.vol = set.vol; $('vol').value = set.vol;
  let room = null, hosting = false, snapN = 0, snapT = 0, out = [], g = new Game({ attract: true }), playing = false, paused = false, acc = 0, last = performance.now(), over = 0;
  const keys = new Set(), mouse = { x: innerWidth / 2, y: innerHeight / 2, l: false, r: false }, touch = { on: false, mx: 0, my: 0, ax: 1, ay: 0, fire: false, btn: {} };

  // ---- メニュー ----
  const pickBtn = (id, on, act) => { const b = el('button', 'pick'); b.style.setProperty('--c', HEROES[id].color); b.append(el('canvas'), HEROES[id].name); b.setAttribute('aria-pressed', on); b.onclick = act; b.dataset.id = id; return b; };
  for (const r in ROLES) { const f = el('fieldset'); f.append(el('legend', '', ROLES[r])); PICK_IDS.filter(k => HEROES[k].role === r).forEach(k => f.append(pickBtn(k, false, () => room ? want({ hero: k }) : choose(k)))); $('roster').append(f); }
  function seg(box, data, key, after) { for (const k in data) { const b = el('button', '', data[k].name); b.setAttribute('role', 'radio'); b.onclick = () => { if (room && !room.isHost) return; set[key] = k; upd(); store(); if (room) { Object.assign(room.info, { mode: set.mode, diff: set.diff }); room.share(); } }; b.dataset.k = k; $(box).append(b); } const upd = () => { for (const b of $(box).children) b.setAttribute('aria-checked', b.dataset.k === set[key]); after && after(); }; upd(); segs.push(upd); }
  const segs = []; seg('modes', MODES, 'mode', () => { $('mdesc').textContent = MODES[set.mode].desc; });
  seg('diffs', Object.fromEntries(Object.entries(DIFFS).map(([k, v]) => [k, { name: '敵: ' + v.name }])), 'diff');
  const spd = h => clamp(Math.round((h.speed - 133) / 17), 1, 5); // 速さの5段階表示
  function choose(id) {
    set.hero = id; store(); const h = HEROES[id]; document.documentElement.style.setProperty('--hero', h.color);
    $('role').textContent = ROLES[h.role] + ' / HP ' + h.hp + ' / 速さ ' + '●●●●●○○○○○'.slice(5 - spd(h), 10 - spd(h)); $('hname').textContent = h.name; $('tag').textContent = h.tag;
    $('abils').replaceChildren(...Object.entries(h.kit).map(([k, a]) => { const d = el('div'), t = el('dt', '', KEYS[k]), x = el('dd'); x.append(el('b', '', a[0]), a[1]); d.append(t, x); return d; }));
    for (const b of document.querySelectorAll('#roster .pick')) b.setAttribute('aria-pressed', b.dataset.id === id);
    portrait($('big'), id, 0, 1.08, -.6);
  }
  const mugs = root => root.querySelectorAll('.pick').forEach(b => portrait(b.firstChild, b.dataset.id, 0, .95));
  choose(set.hero); mugs($('roster'));
  $('start').onclick = () => room ? hostStart() : start();
  function start(made) {
    Sound.start(); g = made || new Game(set); hudCache = {}; sig = ''; playing = true; over = 0; acc = 0; keys.clear(); mouse.l = mouse.r = false; $('menu').hidden = true; $('hud').hidden = false; $('feed').replaceChildren(); $('ultline').replaceChildren(); $('cutin').hidden = true; $('flash').className = ''; $('toast').textContent = ''; document.body.classList.add('play'); document.activeElement.blur(); setPause(false); kitHud(); R.cam.x = g.player.x; R.cam.y = g.player.y;
  }
  function menu() { playing = false; hosting = false; out = []; $('lag').textContent = ''; g = new Game({ attract: true }); setPause(false); $('swap').hidden = true; $('board').hidden = true; $('hud').hidden = true; $('menu').hidden = false; document.body.classList.remove('play'); choose(set.hero); mugs($('roster')); }

  // ---- 一時停止・結果・ヒーロー変更 ----
  const help = () => { const d = el('div', 'keys'), h = playing ? g.player.def : HEROES[set.hero]; for (const [k, v] of [['WASD', '移動'], ['マウス', '狙う'], ...Object.entries(h.kit).map(([k, a]) => [KEYS[k], a[0]]), ['R', 'リロード'], ['H', 'ヒーロー変更'], ['Tab', 'スコア表'], ['Esc', 'オプション']]) { const p = el('p'); p.append(el('b', '', k), v); d.append(p); } return d; };
  // オプションと結果は同じカードに出す。view: 'opt' か 'result'
  let back = null;
  function setPause(v, view = 'opt') {
    if (v && !paused) back = document.activeElement; paused = v; $('pause').hidden = !v; $('menu').inert = v;
    if (!v) { if (!playing && back && back.isConnected) back.focus(); return; }
    keys.clear(); mouse.l = mouse.r = false; $('board').hidden = true; $('swap').hidden = true;
    const result = view === 'result', guest = room && !room.isHost, won = over && g.matchWinner === g.player.team; $('pause').dataset.view = view;
    $('ptitle').textContent = result ? (won ? '勝利!' : '敗北…') : 'オプション'; $('optBox').hidden = result; $('toOpt').hidden = !result;
    $('resume').hidden = !!(result && guest); $('resume').textContent = result ? 'もう一度' : !playing ? '閉じる' : over ? '結果に戻る' : room ? '試合に戻る' : '再開';
    $('quit').hidden = !playing; $('quit').textContent = !room ? 'メニューへ戻る' : room.isHost ? '試合を終えて部屋へ' : '部屋を出る';
    $('pbody').replaceChildren(...(result ? tables() : [help(), ...(playing && room && room.isHost ? [manage()] : [])])); if (guest && result) $('pbody').append(el('p', '', '部屋主が次の試合を始めるのを待っています。')); (result && guest ? $('toOpt') : $('resume')).focus({ preventScroll: true }); $('pause').firstElementChild.scrollTop = 0;
  }
  // Esc: 開いていれば1つ戻り、なければオプションを開く
  const escape = () => { if (!$('swap').hidden) $('swap').hidden = true; else if (!paused) setPause(true); else if (over) setPause(true, $('pause').dataset.view === 'result' ? 'opt' : 'result'); else setPause(false); };
  $('resume').onclick = () => { if (!over) setPause(false); else if ($('pause').dataset.view === 'opt') setPause(true, 'result'); else room ? hostStart() : start(); };
  $('toOpt').onclick = $('optBtn').onclick = () => setPause(true);
  $('quit').onclick = () => { if (!room) menu(); else if (room.isHost) { room.all({ k: 'lobby' }); menu(); drawRoom(); } else leave(); }; $('menuBtn').onclick = () => setPause(true);
  $('vol').oninput = e => { set.vol = +e.target.value; Sound.start(); Sound.set(set.vol); store(); };
  // 全画面ではEscがブラウザに取られるので、使えるブラウザではゲームに届くようにし、使えなければ全画面が解けたときに開く
  let byBtn = false;
  $('full').onclick = () => { const D = document, E = D.documentElement; if (D.fullscreenElement) { byBtn = true; D.exitFullscreen().catch(() => {}); } else if (E.requestFullscreen) E.requestFullscreen().then(() => navigator.keyboard && navigator.keyboard.lock && navigator.keyboard.lock(['Escape'])).catch(() => {}); };
  addEventListener('fullscreenchange', () => { if (document.fullscreenElement) return; if (!byBtn && !paused) setPause(true); byBtn = false; });
  // レティクル。マウスカーソルの絵として作る
  const XC = { 白: '#ffffff', 黄: '#ffe14d', 緑: '#4dff6a', 水色: '#4de8ff', 桃: '#ff6ad5', 赤: '#ff3b3b', 黒: '#111111' };
  const xsvg = () => { const w = set.xw, p = 'M16 3v6M16 23v6M3 16h6M23 16h6', o = parseInt(set.xc.slice(1, 3), 16) * .3 + parseInt(set.xc.slice(3, 5), 16) * .59 + parseInt(set.xc.slice(5), 16) * .11 < 60 ? '#ffffff' : '#0d3640';
    return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32' fill='none'><path d='${p}' stroke='${o}' stroke-width='${w + 2.4}' stroke-linecap='square'/><circle cx='16' cy='16' r='${1 + w * .45 + 1.1}' fill='${o}'/><path d='${p}' stroke='${set.xc}' stroke-width='${w}'/><circle cx='16' cy='16' r='${1 + w * .45}' fill='${set.xc}'/></svg>`).replace(/'/g, '%27')}")`; };
  function reticle() { const u = xsvg(), c = set.xc.toLowerCase(); document.documentElement.style.setProperty('--cur', u + ' 16 16'); $('xprev').style.backgroundImage = `${u},linear-gradient(90deg,#efc98c 50%,#26485a 50%)`; $('xw').value = set.xw; $('xwv').textContent = set.xw; let hit = false; for (const b of $('xcs').querySelectorAll('button')) { const on = b.dataset.c === c; hit = hit || on; b.setAttribute('aria-pressed', on); } const f = $('xfree'); f.value = c; f.classList.toggle('on', !hit); }
  for (const n in XC) { const b = el('button'); b.dataset.c = XC[n]; b.style.background = XC[n]; b.setAttribute('aria-label', n); b.title = n; b.onclick = () => { set.xc = XC[n]; store(); reticle(); }; $('xcs').append(b); }
  { const f = el('input'); f.type = 'color'; f.id = 'xfree'; f.title = '好きな色'; f.setAttribute('aria-label', '好きな色'); f.oninput = () => { set.xc = f.value; store(); reticle(); }; $('xcs').append(f); }
  $('xw').oninput = e => { set.xw = +e.target.value; store(); reticle(); }; reticle();

  // ---- 友達と遊ぶ部屋 ----
  const canNet = typeof Peer !== 'undefined' && !!window.RTCPeerConnection && window.top === window;
  const msg = m => { $('rmsg').textContent = m || ''; }, who = () => ({ name: cleanName($('pname').value) || 'プレイヤー', hero: set.hero });
  if (save.name !== undefined) store(); // 以前の版が保存した名前を消す。名前はこのページを開いている間だけ使う
  const showRoom = v => { $('room').hidden = !v; $('coop').setAttribute('aria-expanded', v); if (v && !canNet) { $('entry').hidden = true; msg('友達と遊ぶ機能は、GitHubで公開したページで使えます。'); } };
  $('coop').onclick = () => { if (!room) { showRoom($('room').hidden); if (!$('room').hidden) $('room').scrollIntoView({ block: 'nearest' }); } };
  let hostNote = '', tried = -1e4;
  const cb = {
    open() { drawRoom(); }, wait() { msg('部屋主の承認を待っています…'); }, note(m) { playing ? toast(m, 4) : msg(m); hostNote = m; }, asked(L) { if (playing) toast(L.ask.name + 'が参加を希望しています', 3); Sound.ask(); },
    room() { if (room && !room.isHost && room.info && MODES[room.info.mode] && DIFFS[room.info.diff]) { set.mode = room.info.mode; set.diff = room.info.diff; segs.forEach(f => f()); } drawRoom(); },
    joined(L) { if (!hosting) return; const p = room.players.find(q => q.pid === L.pid), h = g.join(L.pid, p.name); if (!h) return; p.team = h.team; p.hero = h.id; room.share(); room.to(L.ev, { k: 'start', g: initFor(L.pid) }); toast(p.name + 'が参加した'); },
    left(pid) { if (hosting) { const h = g.heroes.find(q => q.pid === pid); if (h) toast(h.name + 'が抜けたので、AIが引き継ぐ'); g.leave(pid); } },
    swap(pid, id) { const h = hosting && g.heroes.find(q => q.pid === pid); if (h && typeof id === 'string' && PICK_IDS.includes(id) && g.canSwap(h) && g.swap(id, h)) keepHero(pid, id); },
    start(i) { start(new Mirror(i)); }, lobby() { if (playing) menu(); drawRoom(); },
    snap(s) { if (playing && g.onSnap) g.onSnap(s, performance.now() / 1000); }, events(t, l) { if (playing && g.onEvents && Array.isArray(l)) g.onEvents(t, l); },
    fail(why) { room = null; forget(); if (playing) menu(); segs.forEach(f => f()); drawRoom(); showRoom(true); msg(why); },
  };
  const keepHero = (pid, id) => { const p = room.players.find(q => q.pid === pid); if (p) { p.hero = id; for (const q of room.players) if (q !== p && q.team === p.team && q.hero === id) q.hero = room.freeHero(q.team, q.hero, q.pid); } };
  const want = m => room.isHost ? room.edit('host', m) : room.send({ k: 'edit', ...m });
  const initFor = pid => ({ id: room.gid, mode: g.mode, diff: g.diff, world: WORLD_IDS.indexOf(g.world.id), heroes: g.heroes.filter(h => !h.summon).map(h => [h.uid, HERO_IDS.indexOf(h.id), h.team, h.name || '']), you: g.heroes.find(h => h.pid === pid).uid });
  function hostStart() { if (!room || !room.isHost) return; const G = new Game({ mode: set.mode, diff: set.diff, players: room.players, me: 'host' }); hosting = true; room.gid = (room.gid || 0) + 1; snapN = 0; snapT = 0; out = []; hostLast = performance.now(); start(G); for (const L of room.links.values()) if (L.in) { L.pad = new RemotePad(); room.to(L.ev, { k: 'start', g: initFor(L.pid) }); } }
  const forget = () => { $('code').value = ''; $('rcode').textContent = ''; hostNote = ''; $('asks').replaceChildren(); $('teams').replaceChildren(); if (location.hash) history.replaceState(null, '', location.pathname + location.search); };
  function leave() { const r = room; room = null; if (r) r.close(); forget(); if (playing) menu(); drawRoom(); msg(''); }
  // 参加の申し込み(部屋主だけ。試合中も出る)と、部屋の管理
  function drawAsks() {
    const list = room && room.isHost ? room.asks : []; $('asks').replaceChildren(...list.map(L => { const d = el('div'), y = el('button', 'yes', '承認'), n = el('button', '', '断る'); y.onclick = () => room.answer(L.pid, true); n.onclick = () => room.answer(L.pid, false); d.append(el('p', '', L.ask.name + 'が参加を希望'), y, n); return d; }));
    if (room && room.isHost && playing && paused && !$('pause').hidden) { const old = document.querySelector('#pbody .mng'); if (old) old.replaceWith(manage()); }
  }
  const lockBtn = () => { const b = el('button', '', room.info.locked ? 'ロックを解除' : '部屋をロック'); b.onclick = () => { hostNote = ''; room.lock(!room.info.locked); }; return b; };
  const kickBtn = q => { const b = el('button', 'kick', '退出'); b.setAttribute('aria-label', q.name + 'を退出させる'); b.onclick = () => room.kick(q.pid); return b; };
  function manage() { const d = el('div', 'mng'); d.append(el('h3', '', `部屋 ${room.players.length} / ${room.info.max}人`), lockBtn()); for (const q of room.players) if (q.pid !== 'host') { const p = el('p'); p.append(el('span', '', q.name), kickBtn(q)); d.append(p); } return d; }
  $('cap').onchange = e => room && room.limit(+e.target.value); for (let i = 2; i <= 10; i++) $('cap').append(new Option(i + '人', i));
  function drawRoom() {
    drawAsks();
    const on = !!(room && room.ready && room.info); $('entry').hidden = !!room || !canNet; $('lobby').hidden = !on; $('start').disabled = !!room && !room.isHost || !!room && !on; $('start').textContent = !room ? '出撃' : room.isHost ? '試合開始' : '開始待ち';
    for (const b of document.querySelectorAll('.seg button')) b.disabled = !!room && !room.isHost; if (room) showRoom(true); if (!on) { if (!room) for (const b of document.querySelectorAll('#roster .pick')) b.disabled = false; return; }
    msg(room.isHost ? hostNote || (room.info.locked ? 'ロック中です。新しい人は参加できません。' : 'このページを閉じると、全員の試合が終わります。') : ''); $('rcode').textContent = room.code ? showCode(room.code) : '';
    $('capl').hidden = $('copy').hidden = !room.isHost; $('cap').value = room.info.max; for (const o of $('cap').options) o.disabled = +o.value < room.players.length; $('lockbox').replaceChildren(...(room.isHost ? [lockBtn()] : [])); const me = room.players.find(p => p.pid === room.pid); if (!me) return;
    if (!playing && me.hero !== set.hero) choose(me.hero);
    for (const b of document.querySelectorAll('#roster .pick')) b.disabled = room.players.some(p => p !== me && p.team === me.team && p.hero === b.dataset.id);
    const esc = room.info.mode !== 'control', atk = room.info.mode === 'defend' ? 1 : 0;
    $('teams').replaceChildren(...[0, 1].map(T => { const d = el('div', '', 'チーム' + 'AB'[T] + (esc ? (T === atk ? '(攻撃)' : '(防衛)') : '')), L = room.players.filter(p => p.team === T); for (let i = 0; i < 5; i++) { const q = L[i], r = el('p', !q ? 'bot' : q === me ? 'me' : ''); r.append(el('span', '', q ? q.name : 'AI')); if (q && HEROES[q.hero]) r.append(el('span', '', HEROES[q.hero].name)); d.append(r); if (q && room.isHost && q !== me) r.append(kickBtn(q)); } return d; }));
  }
  $('mk').onclick = () => { Sound.start(); room = Room.host(cb, who(), { mode: set.mode, diff: set.diff }); drawRoom(); msg('部屋を作っています…'); };
  const join = () => { const c = cleanCode($('code').value), now = performance.now(); if (!okCode(c)) { msg('招待コードは12文字です。'); return; } if (now - tried < 3000) { msg('少し待ってから、もう一度押してください。'); return; } tried = now; Sound.start(); room = Room.join(cb, who(), c); drawRoom(); msg('部屋につないでいます…'); };
  $('joinf').onsubmit = e => { e.preventDefault(); join(); }; $('leave').onclick = leave; $('flip').onclick = () => { const me = room.players.find(p => p.pid === room.pid); want({ team: 1 - me.team }); };
  $('copy').onclick = () => { const u = location.href.split('#')[0] + '#' + showCode(room.code); navigator.clipboard.writeText(u).then(() => msg('招待URLをコピーしました。友達に送ってください。'), () => msg(u)); };
  const fromUrl = () => { const c = cleanCode(location.hash.slice(1)); if (okCode(c) && !room && !playing) { $('code').value = showCode(c); showRoom(true); requestAnimationFrame(() => $('room').scrollIntoView({ block: 'nearest' })); if (canNet) msg('招待されています。名前を入れて「参加する」を押してください。'); } }; addEventListener('hashchange', fromUrl); fromUrl();
  addEventListener('pagehide', () => { if (room) room.close(); });
  function tables() {
    return [g.player.team, 1 - g.player.team].map(T => { const t = el('table', T === g.player.team ? '' : 'b'), hd = el('tr'); [T === g.player.team ? '味方' : '敵', '撃破', 'アシスト', 'デス', 'ダメージ', '回復'].forEach(x => hd.append(el('th', '', x))); t.append(hd); for (const h of g.heroes.filter(q => q.team === T && !q.summon)) { const r = el('tr', h === g.player ? 'mine' : ''); [(h.name ? h.name + ' / ' : '') + h.def.name + (h === g.player && !h.name ? '(あなた)' : ''), h.k, h.a, h.d, Math.round(h.dmg), Math.round(h.heal)].forEach(x => r.append(el('td', '', x))); t.append(r); } return t; });
  }
  function openSwap() {
    if (!playing || over || paused) return; if (!g.canSwap()) { toast('ヒーロー変更はスポーン内か復活待ちのときだけ'); return; }
    $('swaps').replaceChildren(...PICK_IDS.filter(k => HEROES[k].role === g.player.def.role).map(k => pickBtn(k, k === g.player.id, () => { if (g.canSwap()) { if (g instanceof Mirror) room.send({ k: 'swap', id: k }); else if (g.swap(k)) { set.hero = k; store(); kitHud(); if (room) keepHero('host', k); } else toast('そのヒーローは味方が使っている'); } $('swap').hidden = true; }))); $('swap').hidden = false; mugs($('swap')); keys.clear();
  }
  $('swapx').onclick = () => { $('swap').hidden = true; }; $('deadswap').onclick = openSwap;

  // ---- 入力 ----
  addEventListener('keydown', e => {
    const k = e.code; if (k === 'Escape') { if (e.isComposing || e.repeat) return; e.preventDefault(); escape(); return; }
    if (!playing || e.target.tagName === 'INPUT') return;
    if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k) && !paused) e.preventDefault();
    if (k === 'KeyP') { if (!e.repeat) escape(); return; }
    if (k === 'KeyH' && !e.repeat) { $('swap').hidden ? openSwap() : $('swap').hidden = true; return; }
    if (k === 'Tab' && !paused && !e.repeat) { $('board').replaceChildren(...tables()); $('board').hidden = false; }
    if (!paused) keys.add(k);
  });
  addEventListener('keyup', e => { keys.delete(e.code); if (e.code === 'Tab') $('board').hidden = true; });
  addEventListener('blur', () => { keys.clear(); mouse.l = mouse.r = false; $('board').hidden = true; if (playing && !over && !room) setPause(true); });
  const V = $('view'), where = e => { mouse.x = e.clientX; mouse.y = e.clientY; };
  addEventListener('mousemove', where); V.addEventListener('mousedown', e => { if (touch.on && e.sourceCapabilities && e.sourceCapabilities.firesTouchEvents) return; where(e); window.focus(); if (e.button === 0) mouse.l = true; if (e.button === 2) mouse.r = true; e.preventDefault(); });
  addEventListener('mouseup', e => { if (e.button === 0) mouse.l = false; if (e.button === 2) mouse.r = false; }); addEventListener('contextmenu', e => { if (playing) e.preventDefault(); });
  // タッチ: 左半分で移動、右半分で狙って撃つ
  const sticks = {}; const stick = (id, x, y) => { const i = $(id).firstChild; i.style.transform = `translate(${x * 40}px,${y * 40}px)`; };
  V.addEventListener('touchstart', e => { e.preventDefault(); if (!touch.on) { touch.on = true; document.body.classList.add('touch'); kitHud(); } for (const t of e.changedTouches) { const L = t.clientX < innerWidth / 2; if (Object.values(sticks).some(s => s.L === L)) continue; sticks[t.identifier] = { L, x: t.clientX, y: t.clientY }; } }, { passive: false });
  V.addEventListener('touchmove', e => { e.preventDefault(); for (const t of e.changedTouches) { const s = sticks[t.identifier]; if (!s) continue; let x = (t.clientX - s.x) / 48, y = (t.clientY - s.y) / 48; const l = hyp(x, y); if (l > 1) { x /= l; y /= l; } if (s.L) { touch.mx = x; touch.my = y; stick('ls', x, y); } else { if (l > .15) { touch.ax = x; touch.ay = y; } touch.fire = l > .4; stick('rs', x, y); } } }, { passive: false });
  const tend = e => { for (const t of e.changedTouches) { const s = sticks[t.identifier]; if (!s) continue; delete sticks[t.identifier]; if (s.L) { touch.mx = touch.my = 0; stick('ls', 0, 0); } else { touch.fire = false; stick('rs', 0, 0); } } }; V.addEventListener('touchend', tend); V.addEventListener('touchcancel', tend);
  function playerInput() {
    const p = g.player, I = p.input, k = c => keys.has(c);
    I.mx = (k('KeyD') || k('ArrowRight')) - (k('KeyA') || k('ArrowLeft')); I.my = (k('KeyS') || k('ArrowDown')) - (k('KeyW') || k('ArrowUp'));
    I.fire = mouse.l; I.alt = mouse.r || k('Space'); I.shift = k('ShiftLeft') || k('ShiftRight'); I.e = k('KeyE'); I.q = k('KeyQ'); I.reload = k('KeyR');
    if (touch.on) {
      I.mx = I.mx || touch.mx; I.my = I.my || touch.my; for (const b of ['alt', 'shift', 'e', 'q']) I[b] = I[b] || !!touch.btn[b]; I.fire = I.fire || touch.fire;
      let a = Math.atan2(touch.ay, touch.ax), best = .24, aim = null; for (const e of g.enemies(p)) { const b = Math.atan2(e.y - p.y, e.x - p.x), d = Math.abs(angDiff(b, Math.atan2(touch.ay, touch.ax))); if (e.vis && d < best && dist(e, p) < (p.buff.scope > 0 ? 1400 : 800)) { best = d; a = b; aim = e; } } I.ax = p.x + Math.cos(a) * 320; I.ay = p.y + Math.sin(a) * 320; if (aim && p.id === 'beigun') { I.ax = aim.x; I.ay = aim.y; }
    } else [I.ax, I.ay] = R.toWorld(mouse.x, mouse.y);
  }

  // ---- HUD ----
  let abs = {}, teamEls = [], sig = '', toastT = 0, bannerT = 0, hudCache = {};
  const txt = (id, v) => { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } };
  function kitHud() {
    if (!playing) return; const p = g.player, K = $('kit'); kitOf = p.id; abs = {}; K.replaceChildren(); document.documentElement.style.setProperty('--hero', p.def.color);
    $('ult').hidden = !p.def.kit.q; for (const k of ['shift', 'e', 'alt'].filter(k => p.def.kit[k])) { const d = el('div', 'ab'), c = el('em'); c.hidden = true; d.append(el('span', '', p.def.kit[k][0]), el('kbd', '', { shift: 'Shift', e: 'E', alt: '右クリック' }[k]), c); K.append(d); abs[k] = { d, c }; }
    const am = el('div', 'ammo'); K.append(am); abs.ammo = am; am.hidden = !p.def.ammo; portrait($('mug'), p.id, 0, 1); $('me').style.setProperty('--tick', 100 / (p.max / 25) + '%');
    $('tb').replaceChildren(...['shift', 'e', 'alt', 'q'].filter(k => p.def.kit[k]).map(k => { const b = el('button', k, p.def.kit[k][0]); const on = v => e => { e.preventDefault(); touch.btn[k] = v; }; b.addEventListener('touchstart', on(true), { passive: false }); b.addEventListener('touchend', on(false)); b.addEventListener('touchcancel', on(false)); abs[k] = { ...abs[k], t: b }; return b; }));
  }
  const toast = (m, big) => { const t = $('toast'); t.replaceChildren(...(Array.isArray(m) ? m : [m])); toastT = big || 1.8; };
  const banner = (m, s, T = 2.2) => { $('banner').replaceChildren(m, ...(s ? [el('small', '', s)] : [])); bannerT = T; };
  // ウルト発動の知らせ。自分は画面上の帯、ほかの人は左の札。画面のふちも光らせる
  function ultShow(h, p) {
    const ally = h.team === p.team, D = h.def, own = h === p, f = $('flash'); f.style.setProperty('--c', own ? D.color : ally ? '#1c8ee6' : '#e5383b'); f.className = ''; void f.offsetWidth; f.className = own ? 'own' : 'on';
    if (own) { const c = $('cutin'); c.hidden = true; void c.offsetWidth; c.style.setProperty('--c', D.color); c.querySelector('b').textContent = D.kit.q[0]; c.querySelector('span').textContent = `「${D.line}」`; c.hidden = false; portrait(c.firstChild, h.id, 0, 1.1); clearTimeout(cutT); cutT = setTimeout(() => { c.hidden = true; }, 1500); return; }
    const d = el('div', ally ? '' : 'b'), v = el('canvas'), x = el('p'); x.append(el('small', '', `${ally ? '味方' : '敵'}のウルト / ${h.name || D.name}`), el('b', '', D.kit.q[0]), el('span', '', `「${D.line}」`)); d.append(v, x); $('ultline').append(d); portrait(v, h.id, ally ? 0 : 1, 1); while ($('ultline').children.length > 3) $('ultline').firstChild.remove(); setTimeout(() => d.remove(), 3200);
  }
  let cutT = 0;
  function onEvent(e) {
    const p = g.player; if (!p) return; const mine = T => T === p.team;
    if (e.type === 'round') { const m = g.world.map.name; banner(g.escort ? m : `ラウンド${g.round} ${m}`, g.escort ? (mine(g.atkTeam) ? '荷車に近づいて、終点まで運べ' : '荷車を止めろ') : '中央の拠点を確保せよ', 4); toast('左クリックで攻撃、Shift・E・右クリックでアビリティ。Hでヒーロー変更', 5); if (touch.on) toast('左で移動、右で狙って攻撃', 5); }
    if (e.type === 'go') banner('試合開始', '', 1.4); if (e.type === 'open') banner('拠点解放', '', 1.6);
    if (e.type === 'captured') banner(mine(e.team) ? '拠点を確保した' : '拠点を奪われた'); if (e.type === 'check') banner('チェックポイント到達', '残り時間 +2:00'); if (e.type === 'overtime') banner('オーバータイム', '最後の攻防');
    if (e.type === 'roundend') banner(mine(e.team) ? 'ラウンド勝利' : 'ラウンド敗北', g.escort ? '' : `${g.wins[p.team]} 対 ${g.wins[1 - p.team]}`, 4);
    if (e.type === 'over') { over = 1; setPause(true, 'result'); }
    if (e.type === 'ult') ultShow(e.h, p);
    if (e.type === 'kill') { if (e.src === p) toast(['撃破 ', el('b', '', e.h.name || e.h.def.name)]); if (e.h === p) { txt('deadby', e.fall ? '海に落ちた' : e.src ? `${e.src.name || e.src.def.name}に倒された` : '倒された'); mouse.l = mouse.r = false; } const f = el('div'); const s = (h, i) => el('span', (mine(h.team) ? 'a' : 'b') + (h === p ? ' me' : ''), h.name || HEROES[i].name); if (e.src) f.append(s(e.src, e.src.id)); f.append(el('span', '', e.fall ? '落下' : '撃破'), s(e.h, e.h.id)); $('feed').append(f); while ($('feed').children.length > 5) $('feed').firstChild.remove(); setTimeout(() => f.remove(), 6000); }
    if (e.type === 'hurt' && e.src === p && e.h !== p) { const h = $('hit'); h.style.left = mouse.x + 'px'; h.style.top = mouse.y + 'px'; h.style.opacity = touch.on ? 0 : 1; hitT = .1; h.style.scale = e.crit ? 1.5 : 1; }
    if (e.type === 'revive' && e.h === p) toast('復活した');
  }
  let hitT = 0, kitOf = '';
  function hud(dt) {
    const p = g.player; toastT -= dt; if (toastT < 0 && toastT > -1) { $('toast').textContent = ''; toastT = -2; } bannerT -= dt; if (bannerT < 0 && bannerT > -1) { $('banner').textContent = ''; bannerT = -2; } hitT -= dt; if (hitT < 0) $('hit').style.opacity = 0;
    txt('hpn', Math.ceil(p.hp + p.over)); txt('hpm', ' / ' + p.max); const tot = Math.max(p.max, p.hp + p.over); $('hpb').style.width = p.hp / tot * 100 + '%'; $('ovb').style.width = p.over / tot * 100 + '%'; $('me').classList.toggle('low', p.hp < p.max * .35);
    const u = Math.floor(p.ult / p.def.ultCost * 100); $('ult').classList.toggle('ok', u >= 100); const ral = p.id === 'yuujiro' ? Math.ceil(g.rally(p.team)) : 0; $('ult').classList.toggle('ral', ral > 0); txt('ultn', ral ? ral + '秒' : u >= 100 ? 'Q' : u + '%'); $('ultc').style.strokeDasharray = `${u} 100`;
    for (const k of ['shift', 'e', 'alt']) { const a = abs[k]; if (!a) continue; let v = p.cd[k] > .15 ? Math.ceil(p.cd[k]) : 0; if (p.id === 'tsubame' && k === 'shift') v = p.charges ? 0 : Math.ceil(3 - (p.chT || 0)); if (p.id === 'gardo' && k === 'alt' && p.barOff > 0) v = Math.ceil(p.barOff); if (a.v !== v) { a.v = v; a.c.hidden = !v; a.c.textContent = v || ''; a.t.dataset.cd = v || ''; }
      let n = p.def.kit[k][0]; if (p.id === 'tsubame' && k === 'shift') n += ' ×' + p.charges; if (p.id === 'kohaku' && k === 'shift') n = p.song === 'heal' ? '♪ 回復の曲' : '♪ 加速の曲'; if (p.id === 'yuujiro' && k === 'e') n += ` ${g.summons(p.team).length}/${MAX_SUMMON}`; if (p.id === 'ruri' && k === 'alt') { n += p.chT >= 100 ? ' 発射可' : ` ${Math.floor(p.chT)}%`; a.d.classList.toggle('rdy', p.chT >= 100); } if (p.id === 'misago' && k === 'alt') { n += p.buff.scope > 0 ? ' 中' : ''; a.d.classList.toggle('rdy', p.buff.scope > 0); } if (p.id === 'gardo' && k === 'alt') n += ' ' + Math.round(p.barHp); if (a.n !== n) { a.n = n; a.d.firstChild.textContent = n; a.t.textContent = n; } }
    if (p.def.ammo) { const s = p.reload ? '…' : String(Math.ceil(p.ammo)); if (abs.am !== s) { abs.am = s; abs.ammo.replaceChildren(s, el('small', '', '/' + p.def.ammo)); } }
    $('dead').hidden = !p.dead || over; if (p.dead) txt('deadt', `復活まで ${Math.max(1, Math.ceil(p.respawn))}`);
    const reg = g.heroes.filter(h => !h.summon), sg = reg.map(h => h.id).join(); if (kitOf !== p.id) kitHud(); if (sg !== sig || !teamEls.length) { sig = sg; teamEls = reg.map(h => { const d = el('div'), c = el('canvas'), i = el('i'); d.append(c, i); d.title = h.def.name; return { d, c, i, h }; }); for (const [b, T] of [['us', p.team], ['them', 1 - p.team]]) $(b).replaceChildren(...teamEls.filter(x => x.h.team === T).map(x => x.d)); teamEls.forEach(x => portrait(x.c, x.h.id, x.h.team === p.team ? 0 : 1, 1.05)); }
    for (const x of teamEls) { const h = x.h, ally = h.team === p.team, s = (h.dead ? 'x' : '') + (ally && h.ult >= h.def.ultCost ? ' u' : ''); if (x.s !== s) x.d.className = x.s = s; x.i.style.width = ally && !h.dead ? h.hp / h.max * 100 + '%' : 0; }
    $('map').classList.toggle('wide', g.escort); R.minimap($('map'), g, p); objHud(p);
  }
  function objHud(p) {
    const T = p.team; let h; const wait = g.phase === 'setup' ? `開始まで ${Math.ceil(g.phaseT)}` : '';
    if (g.escort) { const c = g.cart, atk = T === g.atkTeam, s = Math.ceil(g.time), st = g.overtime ? 'オーバータイム' : c.state === 'contested' ? '争奪中' : c.state === 'push' ? '荷車 前進中' : c.back ? '荷車 後退中' : '荷車 停止中'; h = `<div class="tm">${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}</div><div class="trk ${atk ? '' : 'r'}"><i style="width:calc(${(c.s / g.world.len * 100).toFixed(1)}% - 6px)"></i><u></u></div><span class="st ${g.overtime || c.state === 'contested' ? 'hot' : ''}">${wait || st}</span>`; }
    else { const o = g.point, a = Math.floor(o.pct[T]), b = Math.floor(o.pct[1 - T]), st = g.overtime ? 'オーバータイム' : !o.open ? '拠点はまもなく解放' : o.contested ? '争奪中' : o.cap > 0 ? (o.capTeam === T ? `確保中 ${Math.floor(o.cap * 100)}%` : `奪われつつある ${Math.floor(o.cap * 100)}%`) : o.owner < 0 ? '拠点を確保せよ' : o.owner === T ? '味方が確保' : '敵が確保'; h = `<div class="ctl"><div class="pct ${o.owner === T ? 'own' : ''}"><i style="width:${a}%"></i><b>${a}%</b></div><div class="pt" style="background:${o.owner < 0 ? '#fff' : o.owner === T ? '#8fd0ff' : '#ffb0a6'}"><span>${g.wins[T]}-${g.wins[1 - T]}</span></div><div class="pct r ${o.owner === 1 - T ? 'own' : ''}"><i style="width:${b}%"></i><b>${b}%</b></div></div><span class="st ${g.overtime || o.contested ? 'hot' : ''}">${wait || st}</span>`; }
    if (hudCache.obj !== h) { hudCache.obj = h; $('obj').innerHTML = h; }
  }

  // ---- メインループ ----
  const STEP = 1 / 60; let inN = false, lastH = 0, lastF = 0, hostLast = 0;
  function hostRun(now) { // 部屋主: 計算して全員に配る。タブが裏でも止めない
    acc = Math.min(acc + Math.min(1, (now - hostLast) / 1000), 1); hostLast = now;
    while (acc >= STEP) { acc -= STEP; playerInput(); for (const L of room.links.values()) if (L.in) { const h = g.heroes.find(q => q.pid === L.pid); if (h) L.pad.apply(h); } const k = g.events.length; g.step(STEP); out.push(...g.events.slice(k)); snapT += STEP; if (snapT >= 1 / SNAP_HZ) { snapT -= 1 / SNAP_HZ; if (out.length) { room.all({ k: 'ev', t: g.t, e: encodeEvents(out) }); out = []; } room.all(encodeSnap(g, snapN++, room.gid), true); } }
  }
  try { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),33)'], { type: 'text/javascript' }))); w.onmessage = () => { if (document.hidden && hosting && room) { hostRun(performance.now()); if (g.events.length > 200) g.events.splice(0, 150); } }; } catch { /* 裏では遅くなるだけ */ }
  function frame(now) {
    const dt = Math.min(.1, (now - last) / 1000); last = now; const me = playing ? g.player : null;
    const mirror = playing && g instanceof Mirror, flush = () => { const list = g.events; g.events = []; for (const e of list) { R.event(g, e, me); if (playing) { Sound.event(e, me); onEvent(e); } } };
    if (mirror) { acc = Math.min(acc + dt, .25); let m = null; while (acc >= STEP) { acc -= STEP; playerInput(); m = g.tick(STEP); } if (m && (inN = !inN || m.h !== lastH || m.f !== lastF)) { lastH = m.h; lastF = m.f; room.to(room.st, m); } try { g.view(now / 1000, dt); flush(); } catch { room.fail('部屋から届いたデータを処理できないため切断しました。'); requestAnimationFrame(frame); return; } }
    else if (hosting) { hostRun(now); flush(); } else if (!paused && !document.hidden) {
      acc += dt; while (acc >= STEP) { acc -= STEP; if (playing) playerInput(); g.step(STEP); flush(); }
      if (!playing && g.phase === 'over') g = new Game({ attract: true });
    }
    if (room && playing) { const s = room.isHost ? '部屋主' : room.rtt !== undefined ? `通信 ${room.rtt}ms` : ''; if (hudCache.lag !== s) { hudCache.lag = s; $('lag').textContent = s; } }
    const still = paused && !room, off = mirror ? [g.ex, g.ey] : null; if (off) { me.x += off[0]; me.y += off[1]; }
    R.offX = playing || innerWidth < 860 ? 0 : 250; R.zoom = playing ? 1 : .95; R.draw(g, me, still ? 0 : dt, touch.on ? null : [mouse.x, mouse.y]); if (off) { me.x -= off[0]; me.y -= off[1]; } if (playing) hud(still ? 0 : dt);
    requestAnimationFrame(frame);
  }
  addEventListener('resize', () => R.resize()); requestAnimationFrame(frame);
  window.TW = { get g() { return g; }, get room() { return room; }, R, start, set }; // 動作確認用
}
