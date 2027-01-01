// 効果音。すべてその場で合成するので音源ファイルは要らない。
const Sound = {
  vol: .5, ctx: null, last: {},
  start() { if (this.ctx) { this.ctx.resume().catch(() => {}); return; } try { const A = this.ctx = new (window.AudioContext || window.webkitAudioContext)(); this.out = A.createGain(); const k = A.createDynamicsCompressor(); this.out.connect(k); k.connect(A.destination); const b = this.nb = A.createBuffer(1, A.sampleRate, A.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.set(this.vol); } catch { this.ctx = null; } },
  set(v) { this.vol = v; if (this.out) this.out.gain.value = v; },
  tone(f, f2, T, v = .2, type = 'triangle', at = 0) { const A = this.ctx, t = A.currentTime + at, o = A.createOscillator(), g = A.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + T); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .005); g.gain.exponentialRampToValueAtTime(.0008, t + T); o.connect(g); g.connect(this.out); o.start(t); o.stop(t + T + .02); },
  noise(f, f2, T, v = .2, type = 'lowpass') { const A = this.ctx, t = A.currentTime, s = A.createBufferSource(), q = A.createBiquadFilter(), g = A.createGain(); s.buffer = this.nb; q.type = type; q.frequency.setValueAtTime(f, t); q.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t + T); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + T); s.connect(q); q.connect(g); g.connect(this.out); s.start(t, Math.random() * .5, T + .02); },
  ask() { if (this.ctx && this.ctx.state === 'running') [660, 880].forEach((f, i) => this.tone(f, f, .18, .2, 'triangle', i * .13)); },
  event(e, me) {
    if (!this.ctx || !this.vol || this.ctx.state !== 'running') return; let v = 1; if (e.x !== undefined && me) { v = clamp(1 - dist(e, me) / 1000, 0, 1) ** 1.5; if (v < .03) return; } if (e.h && e.h !== me && e.type !== 'ult' && e.type !== 'kill') v *= .55;
    const now = this.ctx.currentTime, key = e.type + (e.kind || ''), gap = { tracer: .04, thread: .1, zap: .07, hurt: .05, block: .06 }[e.type] || .02; if (now - (this.last[key] || 0) < gap && e.h !== me) return; this.last[key] = now;
    switch (e.type) {
      case 'tracer': if (e.kind) { this.noise(3200, 120, .35, .5 * v); this.tone(210, 40, .3, .4 * v, 'sawtooth'); break; } this.noise(e.thin ? 3800 : 2400, 400, .07, .16 * v); this.tone(e.thin ? 620 : 380, 110, .06, .11 * v, 'square'); break;
      case 'bow': this.noise(2600, 700, .12, .14 * v, 'bandpass'); this.tone(240, 90, .14, .2 * v); break;
      case 'water': this.tone(500, 900, .09, .1 * v, 'sine'); break;
      case 'note': this.tone(330, 300, .09, .11 * v, 'square'); break;
      case 'prism': this.tone(1900, 240, .4, .22 * v, 'sawtooth'); this.noise(7000, 900, .3, .2 * v, 'highpass'); break;
      case 'lock': if (e.src === me) { this.tone(1250, 1250, .07, .2, 'square'); this.tone(1650, 1650, .12, .2, 'square', .08); } else if (e.h === me) this.tone(900, 900, .25, .22, 'square'); break;
      case 'nuke': this.noise(1800, 28, 2.2, 1.1 * Math.max(v, .45)); this.tone(85, 20, 1.8, .9 * Math.max(v, .45), 'sine'); this.noise(400, 30, 2.6, .6 * Math.max(v, .45)); break;
      case 'snare': this.tone(1400, 500, .2, .25 * v, 'square'); this.noise(3000, 500, .15, .25 * v); break;
      case 'zap': if (e.kind) { this.tone(740, 700, .11, .07 * v, 'sawtooth'); break; } this.noise(5000, 1800, .08, .07 * v, 'bandpass'); break;
      case 'bolt': this.noise(6000, 500, .25, .3 * v); break;
      case 'swing': this.noise(700, 200, .18, .28 * v, 'bandpass'); break;
      case 'wave': this.tone(160, 45, .3, .5 * v, 'sine'); this.noise(600, 90, .25, .25 * v); break;
      case 'boom': this.noise(e.kind === 'big' ? 1400 : 1000, 50, e.kind === 'big' ? .9 : .4, (e.kind === 'big' ? .7 : .4) * v); this.tone(110, 32, .4, .45 * v, 'sine'); break;
      case 'quake': this.noise(500, 40, 1, .7 * v); this.tone(80, 28, .8, .6 * v, 'sine'); break;
      case 'hurt': if (e.src === me && e.h !== me) this.tone(e.crit ? 1500 : 950, e.crit ? 1300 : 800, .05, e.crit ? .16 : .09, 'square'); else if (e.h === me) this.noise(900, 250, .09, .16); break;
      case 'kill': if (e.src === me) { this.tone(620, 620, .1, .2); this.tone(930, 930, .22, .2, 'triangle', .09); } else if (e.h === me) { this.tone(300, 60, .6, .3, 'sawtooth'); } else this.tone(200, 90, .2, .12 * v); break;
      case 'block': this.tone(1300, 700, .06, .06 * v, 'sine'); break; case 'break': this.noise(5000, 800, .4, .25 * v, 'highpass'); break;
      case 'blink': this.tone(400, 1500, .12, .16 * v, 'sine'); break; case 'cast': this.tone(520, 720, .1, .08 * v); break; case 'sonar': this.tone(880, 860, .5, .15 * v, 'sine'); break; case 'punch': this.noise(500, 140, .16, .4 * v, 'bandpass'); break; case 'smack': this.noise(1600, 60, .3, .7 * v); this.tone(150, 36, .3, .7 * v, 'sine'); break; case 'summon': [262, 392, 523, 784].forEach((f, i) => this.tone(f, f * 1.02, .3, .12 * v, 'square', i * .06)); break; case 'thread': this.tone(700, 1050, .16, .12 * v, 'sine'); break; case 'bloom': [523, 784].forEach((f, i) => this.tone(f, f * 1.1, .2, .1 * v, 'triangle', i * .05)); break;
      case 'pack': case 'revive': [523, 659, 784].forEach((f, i) => this.tone(f, f, .18, .13 * v, 'triangle', i * .06)); break;
      case 'reload': if (e.h === me) this.noise(3000, 1500, .05, .12, 'bandpass'); break; case 'splash': this.noise(1800, 300, .6, .4 * v); break;
      case 'ult': { const mine = !me || e.h.team === me.team, own = e.h === me; if (me) { this.tone(own ? 130 : 95, 34, .7, own ? .6 : .4, 'sine'); this.noise(300, 5200, .45, own ? .3 : .18, 'bandpass'); } (mine ? [392, 523, 659, 784] : [233, 277, 349, 466]).forEach((f, i) => this.tone(f, f * 1.01, .7, .13, 'sawtooth', i * .07)); break; }
      case 'go': case 'open': [523, 784].forEach((f, i) => this.tone(f, f, .25, .2, 'triangle', i * .12)); break;
      case 'captured': case 'check': [392, 523, 784].forEach((f, i) => this.tone(f, f, .35, .2, 'triangle', i * .11)); break; case 'overtime': [700, 700, 700].forEach((f, i) => this.tone(f, f * .98, .14, .2, 'square', i * .2)); break;
      case 'roundend': (me && e.team === me.team ? [523, 659, 784, 1046] : [392, 349, 311, 262]).forEach((f, i) => this.tone(f, f, .5, .22, 'triangle', i * .15)); break;
    }
  },
};
