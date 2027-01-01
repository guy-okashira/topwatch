// 真上から見たヒーローの絵。向きは +x、半径20を基準に描く。メニューの大きな絵にも同じものを使う。
const INK = '#16323a', TEAM = ['#1c8ee6', '#e5383b'], TEAM_SOFT = ['#8fd0ff', '#ffb0a6'];
const SKIN = '#f2c39b', SKIN2 = '#a86b45';

function drawHero(c, id, o = {}) {
  const t = o.t || 0, step = Math.sin((o.move || 0) * .085) * (o.walk ?? 1), lw = 1.7;
  const fin = (f, s = INK) => { if (f) { c.fillStyle = f; c.fill(); } if (s) { c.strokeStyle = s; c.lineWidth = lw; c.stroke(); } };
  const E = (x, y, a, b, f, rot = 0, s) => { c.beginPath(); c.ellipse(x, y, a, b, rot, 0, 7); fin(f, s); };
  const R = (x, y, w, h, r, f, s) => { c.beginPath(); c.roundRect(x, y, w, h, r); fin(f, s); };
  const P = (pts, f, s) => { c.beginPath(); pts.forEach((p, i) => p.length === 2 ? (i ? c.lineTo(...p) : c.moveTo(...p)) : c.quadraticCurveTo(...p)); c.closePath(); fin(f, s); };
  const L = (x1, y1, x2, y2, w, f) => { c.lineCap = 'round'; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.strokeStyle = INK; c.lineWidth = w + lw * 2; c.stroke(); c.strokeStyle = f; c.lineWidth = w; c.stroke(); };
  const shine = (x, y, a, b, rot = 0, k = .35) => { c.beginPath(); c.ellipse(x, y, a, b, rot, 0, 7); c.fillStyle = `rgba(255,255,255,${k})`; c.fill(); };
  const feet = (f, w = 8) => { E(step * 8, -w, 7, 4.2, f); E(-step * 8, w, 7, 4.2, f); };
  const kick = o.fire ? -2.5 : 0, team = TEAM[o.team || 0];
  c.save(); c.lineJoin = 'round';
  if (id === 'gardo') {
    feet('#5a4632', 9);
    const sw = o.swing || 0, a = o.barrier ? 0 : sw ? lerp(1.5, -1.4, 1 - sw) : .55;
    P([[-15, -10], [-25, -9 + step], [-22, 0], [-26, 9 - step], [-15, 10]], team); // マント
    c.save(); c.rotate(a); L(6, 13, 30, 10, 3.4, '#8a5a33'); R(25, -1, 12, 21, 3, '#c9d3d6'); R(28, 3, 6, 13, 1, '#8fa0a6'); E(14, 12, 4.6, 4.6, '#b98422'); c.restore();
    E(0, 0, 13, 18, '#e0a93e'); P([[6, -12], [13, 0], [6, 12], [-6, 9], [-6, -9]], '#f4cf72');
    E(0, -17, 9, 7.5, '#f4cf72', .2); E(0, 17, 9, 7.5, '#f4cf72', -.2); shine(-2, -19, 5, 2.4, .2);
    if (o.barrier) { L(10, -9, 20, -6, 5, '#b98422'); L(10, 9, 20, 6, 5, '#b98422'); R(19, -13, 6, 26, 2, team); R(23, -4, 3, 8, 1, '#fff'); }
    E(1, 0, 9.5, 9, '#c9d3d6'); P([[-9, -2.2], [5, -2.6], [11, 0], [5, 2.6], [-9, 2.2]], team); shine(-1, -5, 4, 1.8);
    R(6, -5, 3.4, 10, 1, '#26464f');
  } else if (id === 'goura') {
    feet('#4b4260', 10);
    const z = o.fire ? Math.sin(t * 40) * 2 : 0;
    L(4, -15, 19 + z, -11, 9, '#6a5bc0'); L(4, 15, 19 - z, 11, 9, '#6a5bc0');
    for (const s of [-1, 1]) { E(22 + z * s, s * 10, 6.5, 6, '#3d3557'); for (const k of [-3, 0, 3]) L(26 + z * s, s * 10 + k, 31 + z * s, s * 9 + k * 1.2, 1.5, '#ffe27a'); }
    E(-2, 0, 15, 19, '#7a6bd0'); for (const y of [-9, 0, 9]) P([[-16, y - 4], [-25, y + step * 2], [-16, y + 4]], '#ffe27a');
    R(-13, -7, 12, 14, 4, '#3d3557'); E(-7, 0, 4, 4, o.rage ? '#fff' : '#ffe27a');
    E(7, -10, 4.5, 4, '#9a8ce6'); E(7, 10, 4.5, 4, '#9a8ce6'); E(7, 0, 11, 10.5, '#9a8ce6'); E(13, 0, 6, 6.5, '#e7dcf5');
    E(13.5, -3, 1.6, 1.6, INK, 0, null); E(13.5, 3, 1.6, 1.6, INK, 0, null); P([[1, -4], [8, 0], [1, 4], [-3, 0]], '#ffe27a'); shine(4, -6, 4, 1.8, -.4);
    R(-3, -18, 5, 5, 1, team); R(-3, 13, 5, 5, 1, team);
  } else if (id === 'ren') {
    feet('#2b3c45', 7); L(-1, -13, 15, -2, 6.5, '#2f7fb8'); L(-1, 13, 9, 5, 6.5, '#2f7fb8');
    R(5 + kick, -3.4, 29, 6.8, 2, '#33464f'); R(10 + kick, -2, 9, 4, 1, '#ff9d2e'); R(30 + kick, -1.8, 8, 3.6, 1, '#1d2b33'); E(17 + kick, -1, 3.6, 3.4, SKIN); E(8 + kick, 4, 3.6, 3.4, SKIN);
    E(-3, 0, 9.5, 15, '#2f7fb8'); R(-13, -7, 8, 14, 3, '#e8eef0'); R(-11, -2, 4, 4, 1, team); E(-3, -12, 5.5, 4.6, '#e8eef0'); E(-3, 12, 5.5, 4.6, '#e8eef0'); E(-3, 12, 2, 2, team, 0, null);
    E(1, 0, 8.6, 8.2, SKIN); P([[7, -5], [9, 0, 5, 3], [3, 8], [-6, 8, -9, 0], [-7, -7, 2, -9], [6, -8, 7, -5]], '#dfe7ea'); c.beginPath(); c.arc(1, 0, 8.4, -.75, .75); c.lineWidth = 3.4; c.strokeStyle = '#ff7a2e'; c.stroke(); shine(-2, -4, 3.6, 1.7, -.3, .6);
  } else if (id === 'tsubame') {
    feet('#fff', 6.5); P([[-7, -3], [-24, -7 + step * 3], [-20, 0], [-26, 5 + step * 3], [-7, 3]], '#ffd34d');
    const k2 = o.fire ? Math.sin(t * 60) * 2 : 0;
    for (const s of [-1, 1]) { L(0, s * 11, 11, s * 9.5, 5, '#5b3a2a'); R(10 + k2 * s, s * 9.5 - 2.5, 15, 5, 1.6, '#f5f2ea'); R(21 + k2 * s, s * 9.5 - 1.3, 7, 2.6, .8, '#35525c'); E(12, s * 9.5, 3.2, 3, SKIN); }
    E(-2, 0, 8, 12.5, '#f07a2b'); E(-4, 0, 5, 5, '#fff'); E(-4, 0, 2.8, 2.8, '#57d6ef'); E(-1, -11, 4.4, 3.8, team); E(-1, 11, 4.4, 3.8, team);
    E(2, 0, 8, 7.8, SKIN); P([[7, -6], [3, 0], [6, 7], [-3, 11, -9, 5], [-17, 3], [-11, 0], [-17, -5], [-8, -5], [-7, -11], [-1, -8], [3, -11]], '#3b2a5c'); R(3.6, -7, 4, 14, 2, '#ffb52e'); shine(-3, -4, 3.4, 1.4, .3);
  } else if (id === 'shigure') {
    feet('#27383a', 7); const d = o.draw || 0;
    P([[-4, -12], [-17, -14 + step * 2], [-22, 0], [-17, 13 + step * 2], [-4, 12]], '#2c6e60'); for (const y of [-5, -1, 3]) L(-20, y, -6, y + 3, 1.3, '#f3ead2');
    L(-1, -11, 17, -3, 5, SKIN); L(-2, 11, 9 - d * 12, 3, 5, '#3c8f7c');
    c.beginPath(); c.moveTo(13, -21); c.quadraticCurveTo(27, -12, 21, 0); c.quadraticCurveTo(27, 12, 13, 21); c.strokeStyle = INK; c.lineWidth = 6; c.stroke(); c.strokeStyle = '#b9462f'; c.lineWidth = 3; c.stroke();
    c.beginPath(); c.moveTo(13, -21); c.lineTo(12 - d * 12, 0); c.lineTo(13, 21); c.strokeStyle = '#fff'; c.lineWidth = 1.2; c.stroke();
    if (d > 0) { L(12 - d * 12, 0, 36 - d * 12, 0, 1.4, '#f3ead2'); P([[35 - d * 12, -3], [43 - d * 12, 0], [35 - d * 12, 3]], d > .97 ? '#ffb01f' : '#dfe7ea'); }
    E(18, -1, 3.4, 3.4, SKIN); E(10 - d * 12, 2, 3.4, 3.4, SKIN);
    E(-3, 0, 8.5, 13.5, '#3c8f7c'); E(-2, 12, 5, 4.5, team); P([[2, -8], [6, 0], [2, 8], [-4, 0]], '#f3ead2');
    E(1, 0, 8, 7.8, SKIN); P([[5, -6], [3, 0], [5, 6], [-2, 11, -8, 4], [-9, 0, -8, -4], [-2, -11, 5, -6]], '#20272c'); E(-9, 0, 4.6, 4.2, '#20272c'); R(-7, -2.6, 2.4, 5.2, 1, '#e5383b'); shine(-2, -4, 3.4, 1.3, -.2, .28);
  } else if (id === 'minamo') {
    P([[-2, -12], [-16, -15 - step], [-24, -6], [-21, 0], [-24, 6], [-16, 15 - step], [-2, 12]], '#eafafc'); P([[-10, -9], [-20, -5], [-18, 0], [-20, 5], [-10, 9]], '#9be4ee');
    L(-1, -11, 14, -7, 5, '#eafafc'); L(-1, 11, 13, 6, 5, '#eafafc');
    L(4, 8, 30, 5, 2.4, '#d9a23a'); c.beginPath(); c.arc(33, 4.6, 6, .6, 5.6); c.strokeStyle = INK; c.lineWidth = 5.4; c.stroke(); c.strokeStyle = '#f4cf72'; c.lineWidth = 2.6; c.stroke(); E(33, 4.6, 3.4 + Math.sin(t * 5) * .4, 3.4, '#4fd8ea');
    E(14, 6, 3.2, 3.2, SKIN); E(15, -7, 3.2, 3.2, SKIN);
    E(-3, 0, 8.5, 13, '#35b6c9'); E(-2, -11, 4.6, 4.2, '#fff'); E(-2, 11, 4.6, 4.2, '#fff'); E(-2, -11, 2, 2, team, 0, null); E(-2, 11, 2, 2, team, 0, null);
    E(1, 0, 8, 7.8, SKIN2); P([[5, -6], [2, 0], [5, 6], [0, 12, -7, 7], [-16, 9], [-13, 0], [-16, -9], [-7, -7], [0, -12, 5, -6]], '#1f6f9c'); E(-2, -7, 2.6, 2.6, '#fff'); E(-2, 7, 2.6, 2.6, '#fff'); c.beginPath(); c.arc(-1, 0, 5, 1.9, 4.4); c.strokeStyle = '#f4cf72'; c.lineWidth = 2; c.stroke(); shine(-5, -4, 3, 1.3, -.3);
  } else if (id === 'kohaku') {
    E(1, -8, 9, 4.6, '#ffe14d'); E(1, 8, 9, 4.6, '#ffe14d'); for (const y of [-8, 8]) for (const x of [-5, 7]) E(x, y, 2, 3.2, '#35525c');
    L(-1, -11, 13, -5, 5, '#fff'); L(-1, 11, 11, 7, 5, '#fff'); R(9 + kick, -5, 15, 11, 3, '#35525c'); E(25 + kick, .5, 4, 7.5, '#e0527d'); E(26 + kick, .5, 2, 4, '#ffd9e5'); E(13, -5, 3.2, 3, SKIN); E(13, 7, 3.2, 3, SKIN);
    E(-3, 0, 9, 13.5, '#fff'); R(-15, -8, 9, 16, 3, '#e0527d'); const b = 1 + .15 * Math.sin(t * 12); E(-10.5, -3.6, 2.8 * b, 2.8 * b, '#ffe14d'); E(-10.5, 3.6, 2.8 * b, 2.8 * b, '#ffe14d'); E(-1, -12, 4.4, 4, team); E(-1, 12, 4.4, 4, team);
    E(1, 0, 8.2, 8, SKIN); P([[5, -6], [4, 0], [5, 6], [-1, 10, -7, 6], [-10, 0, -7, -6], [-1, -10, 5, -6]], '#ff8fb3'); for (const [x, y] of [[-6, -6], [-9, 0], [-6, 6]]) E(x, y, 3.6, 3.6, '#ff8fb3'); R(-1.5, -9, 3, 18, 1.5, '#26464f'); E(0, -9.4, 4, 2.8, song(o)); E(0, 9.4, 4, 2.8, song(o)); shine(-4, -3, 3, 1.3, -.3);
  } else if (id === 'ikari') {
    feet('#3a2c26', 10); const sw = o.swing || 0;
    L(3, 15, 15, 11, 7.5, SKIN2); L(3, -15, 14, -8, 7.5, SKIN2);
    R(8 + kick, -12.5, 25, 9, 2.5, '#5f7078'); R(28 + kick, -14, 7, 12, 2, '#3a484f'); R(10 + kick, -11, 8, 6, 1, '#a8623f');
    if (sw <= 0) { c.save(); c.translate(17, 13); c.rotate(.25); L(-6, 0, 11, 0, 3, '#c9d3d6'); c.beginPath(); c.arc(7, 0, 8.5, -1.5, 1.5); c.strokeStyle = INK; c.lineWidth = 6.4; c.stroke(); c.strokeStyle = '#c9d3d6'; c.lineWidth = 3.2; c.stroke(); E(-7, 0, 3, 3, '#8fa0a6'); c.restore(); }
    E(-3, 0, 14, 19, '#33506b'); P([[-8, -14], [-2, -16], [-2, 16], [-8, 14]], '#f5f2ea'); R(-16, -7, 7, 14, 3, '#a8623f'); E(-2, -16, 6.5, 5.5, team, .2); E(-2, 16, 6.5, 5.5, team, -.2);
    E(2, 0, 10, 9.5, SKIN2); P([[7, -7], [14, -4], [15, 0], [14, 4], [7, 7], [9, 0]], '#f0ece2'); E(-1, 0, 9.5, 9.5, '#e6c12f'); E(-1, 0, 5.5, 5.5, '#f4d95a'); P([[7, -7], [10, 0], [7, 7], [4, 0]], '#e6c12f'); shine(-4, -4, 3.5, 1.6, -.4, .5);
  } else if (id === 'touka') {
    feet('#4a5268', 9); P([[-10, -13], [-24, -10 + step], [-20, 0], [-24, 10 - step], [-10, 13]], '#e9edf7');
    L(2, -14, 15, -8, 6, '#8b97b8'); L(2, 14, 13, 9, 6, '#8b97b8'); L(8, 11, 31, 8, 2.6, '#5b3a2a');
    E(35 + kick, 7.6, 7, 8, '#ff7a3a'); E(35 + kick, 7.6, 4 + Math.sin(t * 6) * .5, 5, '#ffe9a0', 0, null); R(33.5 + kick, -2.5, 3, 3, 1, INK); R(33.5 + kick, 14.6, 3, 3, 1, INK); E(13, 9.5, 3.8, 3.8, '#c9d3d6'); E(16, -7.6, 3.8, 3.8, '#c9d3d6');
    E(-2, 0, 12, 16.5, '#aab4d0'); P([[7, -9], [10, 0], [7, 9], [-5, 7], [-5, -7]], '#e9edf7'); E(-2, -14.5, 7, 6, '#e9edf7', .2); E(-2, 14.5, 7, 6, '#e9edf7', -.2); E(-2, -14.5, 3, 3, team, 0, null); E(-2, 14.5, 3, 3, team, 0, null);
    E(1, 0, 9, 8.6, '#8b97b8'); P([[-8, -2.4], [3, -3], [9, 0], [3, 3], [-8, 2.4]], '#ffb01f'); R(5.4, -4.6, 3, 9.2, 1, '#26323f'); E(-8, 0, 3.6, 3.6, '#ff7a3a'); shine(-2, -5, 3.8, 1.6);
  } else if (id === 'hibana') {
    feet('#3a2340', 7); L(-1, -11, 13, -5, 5.5, '#c247a8'); L(-1, 11, 9, 6, 5.5, '#c247a8');
    R(3 + kick, -6, 27, 12, 3, '#5b3a2a'); for (const x of [7, 15, 23]) R(x + kick, -6, 2.6, 12, 0, '#ffcf2e'); E(30.5 + kick, 0, 3.4, 6.4, '#2b1a2e'); E(30.5 + kick, 0, 1.8, 3.6, '#ff8a2e', 0, null); E(16 + kick, -6, 3.3, 3.2, SKIN); E(8 + kick, 6, 3.3, 3.2, SKIN);
    E(-3, 0, 9, 13.5, '#37285c'); for (const [x, y, f] of [[-6, -6, '#ffcf2e'], [-2, 7, '#57d6ef'], [-8, 4, '#ff6a9a']]) E(x, y, 2, 2, f, 0, null); R(-14, -6, 6, 5, 1, '#e5383b'); R(-14, 1, 6, 5, 1, '#57d6ef'); E(-2, -11.5, 4.6, 4, team); E(-2, 11.5, 4.6, 4, team);
    E(1, 0, 8, 7.8, SKIN); P([[5, -6], [3, 0], [5, 6], [-1, 10, -7, 6], [-9, 0, -7, -6], [-1, -10, 5, -6]], '#c247a8'); E(-7, -6, 4.2, 4.2, '#c247a8'); E(-7, 6, 4.2, 4.2, '#c247a8'); R(1.4, -8, 3.2, 16, 1.4, '#fff'); E(3, 0, 2.2, 2.2, '#e5383b', 0, null); shine(-3, -3, 3, 1.3, -.3);
  } else if (id === 'zenmai') {
    feet('#4a3524', 7.5); c.save(); c.translate(-16, 0); c.rotate(t * 1.5); for (let i = 0; i < 6; i++) { c.rotate(TAU / 6); R(5, -2, 5, 4, .5, '#d9a23a'); } c.restore(); E(-16, 0, 6.5, 6.5, '#d9a23a'); E(-16, 0, 2.4, 2.4, '#6b4a1f');
    L(-1, -12, 14, -4, 5.5, '#e8dcc0'); L(-1, 12, 9, 6, 5.5, '#e8dcc0'); R(6 + kick, -5, 17, 10, 2, '#7b8288'); R(22 + kick, -2.2, 10, 4.4, 1, '#d9a23a'); R(9 + kick, 3, 7, 8, 1.5, '#5a4a30'); E(16 + kick, -4.4, 3.4, 3.2, SKIN); E(9 + kick, 5, 3.4, 3.2, SKIN);
    E(-3, 0, 9.5, 14, '#949a3c'); R(-9, -8, 4, 16, 1, '#5a4a30'); E(-2, -12, 4.8, 4.2, team); E(-2, 12, 4.8, 4.2, team);
    E(1, 0, 8.4, 8, SKIN); P([[2, -8], [4, 0], [2, 8], [-5, 8, -8, 3], [-8, -3], [-5, -8, 2, -8]], '#f0ece2'); E(6, -3.6, 3.4, 3.4, '#d9a23a'); E(6, 3.6, 3.4, 3.4, '#d9a23a'); E(6.5, -3.6, 1.8, 1.8, '#9be4ee', 0, null); E(6.5, 3.6, 1.8, 1.8, '#9be4ee', 0, null); R(-1, -8.4, 3, 16.8, 1, '#5a4a30');
  } else if (id === 'oboro') {
    const sw = o.swing || 0; feet('#23233c', 6.5); P([[-6, -4], [-20, -8 + step * 3], [-27, -2 + step * 3], [-19, 0], [-25, 7 + step * 2], [-6, 4]], team);
    L(0, -11, 13, -8, 4.6, '#54548c'); L(0, 11, 12, 8, 4.6, '#54548c');
    c.save(); c.rotate(o.blade ? (sw ? lerp(1.3, -1.5, 1 - sw) : .5) : 0); if (o.blade) { L(12, 7, 20, 8, 2.6, '#2b2b44'); P([[20, 6], [40, 4], [46, 8], [20, 10.4]], '#dff6ff'); } else { L(-12, -12, -2, 14, 2.6, '#2b2b44'); } c.restore();
    if (!o.blade) { c.save(); c.translate(17, -8); c.rotate(o.fire ? t * 20 : .4); for (let i = 0; i < 4; i++) { c.rotate(TAU / 4); P([[0, -2], [7, 0], [0, 2]], '#dfe7ea'); } c.restore(); }
    E(-2, 0, 8, 12.5, '#3a3a60'); P([[4, -6], [6, 0], [4, 6], [-7, 2], [-7, -2]], '#54548c'); E(-1, -11, 4.2, 3.6, '#8d8dc4'); E(-1, 11, 4.2, 3.6, '#8d8dc4'); E(14, 8, 3, 3, SKIN);
    E(1, 0, 8.4, 8, '#3a3a60'); P([[-3, -8], [-9, -10], [-7, -3]], '#3a3a60'); P([[-3, 8], [-9, 10], [-7, 3]], '#3a3a60'); R(4, -5, 4, 10, 2, SKIN); E(6.6, -2.6, 1.2, 1.5, INK, 0, null); E(6.6, 2.6, 1.2, 1.5, INK, 0, null); R(-1, -8, 3, 16, 1, team); c.beginPath(); c.arc(-3.5, 0, 3.4, .8, 5.5); c.strokeStyle = '#ffe27a'; c.lineWidth = 1.8; c.stroke();
  } else if (id === 'hanae') {
    for (const s of [-1, 1]) { E(-15, s * 9, 9, 4.6, '#4f9a35', s * .6); E(-18, s * 3, 9, 4, '#6fb84a', s * .2); }
    L(-1, -11, 13, -5, 5, '#fff6e0'); L(-1, 11, 11, 7, 5, '#fff6e0'); R(7 + kick, -4, 17, 8, 3, '#8a5a33'); E(25 + kick, 0, 4.4, 6, '#6fb84a'); E(26 + kick, 0, 2, 3, '#2f5a22'); E(13, -5, 3.2, 3, SKIN); E(11, 6, 3.2, 3, SKIN);
    E(-3, 0, 9, 13, '#6fb84a'); P([[5, -6], [7, 0], [5, 6], [-6, 6], [-6, -6]], '#fff6e0'); E(-2, -11.5, 4.5, 4, team); E(-2, 11.5, 4.5, 4, team);
    E(0, 0, 12.4, 12, '#f0cf7a'); E(-.5, 0, 7.4, 7.2, '#e0b555'); c.beginPath(); c.arc(-.5, 0, 7.6, 0, 7); c.strokeStyle = '#d2527a'; c.lineWidth = 2.4; c.stroke();
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; E(-7 + Math.cos(a) * 3.4, -7 + Math.sin(a) * 3.4, 2.5, 2.5, '#ff9dbd'); } E(-7, -7, 2, 2, '#ffe14d', 0, null); E(-8, 7, 2.6, 2.6, '#fff'); E(-8, 7, 1.1, 1.1, '#ffb01f', 0, null); shine(3, -5, 4, 1.6, .5, .4);
  } else if (id === 'tsumugi') {
    P([[-4, -10], [-16, -13 - step], [-23, -3], [-20, 0], [-23, 5], [-16, 13 - step], [-4, 10]], '#d9694f'); P([[-9, -5], [-22, -11 + step], [-18, -3]], '#ffe3a8'); P([[-9, 5], [-22, 11 + step], [-18, 3]], '#ffe3a8');
    L(-1, -11, 14, -6, 5.5, '#d9694f'); L(-1, 11, 13, 7, 5.5, '#d9694f'); E(16, -6, 3.2, 3, SKIN); E(15, 7, 3.2, 3, SKIN);
    L(14 + kick, -6, 35 + kick, -2, 1.8, '#dfe7ea'); E(14 + kick, -6, 1.6, 1.6, '#ffcf2e'); R(12, 5, 8, 9, 2, '#8a5a33'); R(13.4, 6.6, 5.2, 5.8, 1, '#e5383b'); c.beginPath(); c.moveTo(16, 8); c.quadraticCurveTo(25, 10 + Math.sin(t * 4) * 2, 15 + kick, -5); c.strokeStyle = '#e5383b'; c.lineWidth = 1.3; c.stroke();
    E(-3, 0, 8.6, 13, '#d9694f'); P([[4, -7], [6, 0], [4, 7], [-4, 2], [-4, -2]], '#fff6e0'); R(-9, -7, 4.4, 14, 1, '#2f6f74'); E(-2, -11.5, 4.4, 4, team); E(-2, 11.5, 4.4, 4, team);
    E(1, 0, 8, 7.8, SKIN); P([[5, -6], [3, 0], [5, 6], [-1, 10, -7, 6], [-9, 0, -7, -6], [-1, -10, 5, -6]], '#5b3424'); E(-9, 0, 5, 5, '#5b3424'); L(-13, -6, -5, 6, 1.5, '#ffcf2e'); E(-13, -6, 1.8, 1.8, '#e5383b'); shine(-2, -4, 3.4, 1.3, -.2, .3);
  }
  c.restore();
}
function song(o) { return o.song === 'speed' ? '#3ccf6e' : '#ffcf2e'; }

// メニューやHUD用の顔絵。colored=背景の色つき
function portrait(cv, id, team = 0, zoom = 1, ang = -Math.PI / 2 + .5) {
  const d = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth || cv.width, h = cv.clientHeight || cv.height; cv.width = w * d; cv.height = h * d;
  const c = cv.getContext('2d'); c.scale(d, d); c.translate(w / 2, h / 2); const s = Math.min(w, h) / 62 * zoom; c.scale(s, s); c.rotate(ang); c.translate(-7, 0); drawHero(c, id, { team, walk: 0 });
}
