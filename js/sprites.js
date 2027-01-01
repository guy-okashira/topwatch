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
  }
  c.restore();
}
function song(o) { return o.song === 'speed' ? '#3ccf6e' : '#ffcf2e'; }

// メニューやHUD用の顔絵。colored=背景の色つき
function portrait(cv, id, team = 0, zoom = 1, ang = -Math.PI / 2 + .5) {
  const d = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth || cv.width, h = cv.clientHeight || cv.height; cv.width = w * d; cv.height = h * d;
  const c = cv.getContext('2d'); c.scale(d, d); c.translate(w / 2, h / 2); const s = Math.min(w, h) / 62 * zoom; c.scale(s, s); c.rotate(ang); c.translate(-7, 0); drawHero(c, id, { team, walk: 0 });
}
