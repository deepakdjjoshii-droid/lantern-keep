// All sound is synthesised live with Web Audio: no audio files, nothing to download.
const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);

export class Audio {
  constructor() {
    this.ctx = null;
    this.settings = { music: true, sfx: true, musicVol: 0.5, sfxVol: 0.8 };
    this.last = {};
    this.mood = 'menu';
    this.step = 0;
  }

  // Must be called from a touch/click handler (iOS rule).
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch (e) { /* older iOS */ }
      const ctx = this.ctx = new AC();
      this.master = ctx.createDynamicsCompressor();
      this.master.threshold.value = -14; this.master.ratio.value = 4;
      this.master.connect(ctx.destination);
      this.sfxGain = ctx.createGain(); this.sfxGain.connect(this.master);
      this.musicGain = ctx.createGain(); this.musicGain.connect(this.master);
      this.musicBus = ctx.createBiquadFilter(); this.musicBus.type = 'lowpass'; this.musicBus.frequency.value = 2600;
      this.musicBus.connect(this.musicGain);
      const len = ctx.sampleRate;
      this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.apply();
      this.nextTime = ctx.currentTime + 0.1;
      this.timer = setInterval(() => this.schedule(), 120);
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }

  suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {}); }

  setSettings(s) { Object.assign(this.settings, s); this.apply(); }
  apply() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, s = this.settings;
    this.sfxGain.gain.setTargetAtTime(s.sfx ? s.sfxVol * 0.9 : 0, t, 0.05);
    this.musicGain.gain.setTargetAtTime(s.music ? s.musicVol * 0.55 : 0, t, 0.3);
  }
  setMood(m) { this.mood = m; }

  // ---------- music: a gentle generative loop ----------
  schedule() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || !this.settings.music) { if (ctx) this.nextTime = ctx.currentTime + 0.1; return; }
    const moods = {
      menu:   { bpm: 76, root: 57, prog: [[0, 4, 7], [-3, 0, 4], [5, 9, 12], [7, 11, 14]] },
      meadow: { bpm: 92, root: 60, prog: [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]] },
      marsh:  { bpm: 88, root: 57, prog: [[0, 3, 7], [5, 8, 12], [3, 7, 10], [7, 10, 14]] },
      frost:  { bpm: 80, root: 62, prog: [[0, 3, 7], [8, 12, 15], [3, 7, 10], [10, 14, 17]] },
      boss:   { bpm: 112, root: 52, prog: [[0, 3, 7], [1, 5, 8], [0, 3, 7], [-2, 2, 5]] },
    };
    const m = moods[this.mood] || moods.menu;
    const beat = 60 / m.bpm / 2; // eighth notes
    while (this.nextTime < ctx.currentTime + 0.5) {
      const st = this.step++, t = this.nextTime;
      const bar = Math.floor(st / 8) % m.prog.length, pos = st % 8;
      const chord = m.prog[bar];
      if (pos === 0) {
        for (const n of chord) this.pad(NOTE(m.root + n - 12), t, beat * 8);
        this.bass(NOTE(m.root + chord[0] - 24), t, beat * 3);
      }
      if (pos === 4) this.bass(NOTE(m.root + chord[0] - 24), t, beat * 3);
      if (this.mood === 'boss' && pos % 2 === 0) this.drum(t, pos === 0 || pos === 4);
      // sparse melodic plucks
      const seed = Math.sin(st * 12.9898) * 43758.5453;
      const rnd = seed - Math.floor(seed);
      if (rnd < (this.mood === 'menu' ? 0.35 : 0.5)) {
        const n = chord[Math.floor(rnd * 97) % 3] + (rnd < 0.2 ? 12 : 0);
        this.pluck(NOTE(m.root + n + 12), t, 0.6);
      }
      this.nextTime += beat;
    }
  }

  pad(f, t, dur) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + 0.6); g.gain.linearRampToValueAtTime(0, t + dur);
    g.connect(this.musicBus);
    for (const det of [-6, 6]) {
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f; o.detune.value = det;
      o.connect(g); o.start(t); o.stop(t + dur + 0.05);
    }
  }
  bass(f, t, dur) {
    const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.16, t + 0.03); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.musicBus); o.start(t); o.stop(t + dur + 0.05);
  }
  pluck(f, t, dur) {
    const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = f;
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = f * 2; const g2 = ctx.createGain(); g2.gain.value = 0.25;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.07, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); o2.connect(g2); g2.connect(g); g.connect(this.musicBus);
    o.start(t); o2.start(t); o.stop(t + dur); o2.stop(t + dur);
  }
  drum(t, kick) {
    const ctx = this.ctx;
    if (kick) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.15);
      g.gain.setValueAtTime(0.3, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      o.connect(g); g.connect(this.musicBus); o.start(t); o.stop(t + 0.25);
    } else this.noiseHit(t, 0.05, 3000, 0.05, this.musicBus);
  }

  // ---------- sound effects ----------
  noiseHit(t, dur, freq, vol, dest = this.sfxGain, type = 'bandpass', q = 1) {
    const ctx = this.ctx, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = this.noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(dest);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
  }
  tone(t, f1, f2, dur, vol, type = 'sine') {
    const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f1, t); if (f2 !== f1) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.sfxGain); o.start(t); o.stop(t + dur + 0.02);
  }

  play(name, opts = {}) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || !this.settings.sfx) return;
    const now = ctx.currentTime;
    const gap = { arrow: 0.05, shard: 0.06, boom: 0.07, zap: 0.06, die: 0.04, hit: 0.04, coin: 0.05, heal: 0.3 }[name] || 0;
    if (gap && now - (this.last[name] || 0) < gap) return;
    this.last[name] = now;
    const t = now + 0.005;
    switch (name) {
      case 'arrow': this.noiseHit(t, 0.07, 2500 + Math.random() * 800, 0.12, undefined, 'bandpass', 2); break;
      case 'hit': this.tone(t, 900, 400, 0.05, 0.04, 'square'); break;
      case 'cannon': this.tone(t, 160, 50, 0.25, 0.25); this.noiseHit(t, 0.18, 700, 0.2, undefined, 'lowpass'); break;
      case 'boom': this.noiseHit(t, 0.35, 400, 0.28, undefined, 'lowpass'); this.tone(t, 90, 35, 0.3, 0.2); break;
      case 'shard': this.tone(t, 1800, 2600, 0.08, 0.05, 'triangle'); break;
      case 'frost': this.tone(t, 2400, 1600, 0.14, 0.04, 'sine'); this.noiseHit(t, 0.1, 6000, 0.05, undefined, 'highpass'); break;
      case 'zap': this.noiseHit(t, 0.18, 3500, 0.13, undefined, 'bandpass', 0.6); this.tone(t, 220, 110, 0.15, 0.06, 'sawtooth'); break;
      case 'die': this.tone(t, 500 + Math.random() * 200, 140, 0.12, 0.08, 'triangle'); break;
      case 'coin': this.tone(t, 1320, 1320, 0.06, 0.05, 'square'); this.tone(t + 0.05, 1760, 1760, 0.1, 0.05, 'square'); break;
      case 'build': [523, 659, 784].forEach((f, i) => this.tone(t + i * 0.06, f, f, 0.18, 0.09, 'triangle')); this.noiseHit(t, 0.12, 500, 0.12, undefined, 'lowpass'); break;
      case 'upgrade': [523, 659, 784, 1047].forEach((f, i) => this.tone(t + i * 0.055, f, f, 0.22, 0.09, 'triangle')); break;
      case 'sell': [784, 523].forEach((f, i) => this.tone(t + i * 0.07, f, f, 0.14, 0.07, 'triangle')); break;
      case 'tap': this.tone(t, 660, 660, 0.04, 0.05, 'sine'); break;
      case 'deny': this.tone(t, 200, 150, 0.15, 0.08, 'square'); break;
      case 'leak': this.tone(t, 180, 90, 0.4, 0.2, 'sawtooth'); this.noiseHit(t, 0.3, 300, 0.15, undefined, 'lowpass'); break;
      case 'heal': this.tone(t, 700, 1050, 0.25, 0.03, 'sine'); break;
      case 'wave': [392, 523, 659].forEach((f, i) => this.tone(t + i * 0.12, f, f, 0.35, 0.08, 'sawtooth')); break;
      case 'boss': [110, 104, 98].forEach((f, i) => this.tone(t + i * 0.35, f, f * 0.98, 0.6, 0.22, 'sawtooth')); break;
      case 'win': [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone(t + i * 0.13, f, f, 0.4, 0.1, 'triangle')); break;
      case 'lose': [392, 349, 311, 262].forEach((f, i) => this.tone(t + i * 0.22, f, f * 0.97, 0.5, 0.1, 'triangle')); break;
      case 'star': this.tone(t, 1047 * (opts.i ? 1 + opts.i * 0.25 : 1), 1568, 0.3, 0.08, 'triangle'); break;
    }
  }

  // Map game events to sounds.
  event(ev) {
    switch (ev.k) {
      case 'shoot':
        if (ev.kind === 'archer') this.play('arrow');
        else if (ev.kind === 'cannon') this.play('cannon');
        else if (ev.kind === 'frost') this.play('shard');
        break;
      case 'boom': this.play('boom'); break;
      case 'frost': this.play('frost'); break;
      case 'zap': this.play('zap'); break;
      case 'die': this.play('die'); break;
      case 'leak': this.play('leak'); break;
      case 'heal': this.play('heal'); break;
      case 'build': this.play('build'); break;
      case 'upgrade': this.play('upgrade'); break;
      case 'sell': this.play('sell'); break;
      case 'wave': this.play(ev.boss ? 'boss' : 'wave'); break;
      case 'win': this.play('win'); break;
      case 'lose': this.play('lose'); break;
    }
  }
}
