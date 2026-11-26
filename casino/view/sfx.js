// Arcadia Casino : sons synthétisés (WebAudio), aucun fichier. Effets par DDVolume 'fx', ambiance de salle par 'music'.
export class Sfx {
  constructor() { this.ctx = null; this.amb = null; }

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.fx = DDVolume.gain(this.ctx, 'fx'); this.fx.connect(this.ctx.destination);
    this.music = DDVolume.gain(this.ctx, 'music'); this.music.connect(this.ctx.destination);
    this.ambience();
  }

  tone(freq, dur, { type = 'sine', vol = 0.2, at = 0, slide = 0, out = this.fx } = {}) {
    const c = this.ctx; if (!c) return;
    const t = c.currentTime + at;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
  }

  noise(dur, { vol = 0.2, at = 0, hp = 2000 } = {}) {
    const c = this.ctx; if (!c) return;
    const t = c.currentTime + at;
    const b = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = b; f.type = 'highpass'; f.frequency.value = hp; g.gain.value = vol;
    s.connect(f).connect(g).connect(this.fx); s.start(t);
  }

  play(name, opt = {}) {
    if (!this.ctx) return;
    switch (name) {
      case 'tease': for (let i = 0; i < 10; i++) this.tone(300 + i * 60, 0.14, { type: 'triangle', vol: 0.05, at: i * 0.13 }); break; // suspense : ça monte
      case 'huff': // souffle du Grand Méchant Loup sur les maisons
        this.tone(110, 0.75, { type: 'sawtooth', vol: 0.07, slide: 0.45 });
        this.noise(0.85, { vol: 0.22, hp: 500 });
        this.noise(0.55, { vol: 0.16, at: 0.2, hp: 900 });
        break;
      case 'bigwin': // fanfare et pluie de pièces
        [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.3, { type: 'square', vol: 0.06, at: i * 0.14 }));
        for (let i = 0; i < 30; i++) this.tone(1800 + ((i * 337) % 900), 0.06, { type: 'triangle', vol: 0.04, at: 0.9 + i * 0.09 });
        break;
      case 'peg': this.noise(0.03, { vol: 0.18, hp: 2200 }); this.tone(1800, 0.03, { type: 'square', vol: 0.03 }); break; // téton de la grande roue
      case 'tick': this.noise(0.02, { vol: 0.12, at: opt.at || 0, hp: 3500 }); break;              // cran du rouleau
      case 'stop': this.tone(140, 0.12, { type: 'square', vol: 0.12, at: opt.at || 0, slide: 0.6 }); this.noise(0.05, { vol: 0.15, at: opt.at || 0, hp: 800 }); break;
      case 'lever': this.tone(220, 0.25, { type: 'sawtooth', vol: 0.06, slide: 0.4 }); this.noise(0.15, { vol: 0.1, hp: 1200 }); break;
      case 'coin': [1318, 1760].forEach((f, i) => this.tone(f, 0.18, { type: 'triangle', vol: 0.12, at: i * 0.07 })); break;
      case 'win': [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.22, { type: 'triangle', vol: 0.15, at: i * 0.09 })); break;
      case 'big': for (let i = 0; i < 14; i++) this.tone([784, 988, 1175, 1568][i % 4], 0.16, { type: 'square', vol: 0.07, at: i * 0.08 }); break;
      case 'chime': this.tone(880, 0.6, { vol: 0.15 }); this.tone(1320, 0.8, { vol: 0.1, at: 0.12 }); break;
      case 'deny': this.tone(180, 0.2, { type: 'square', vol: 0.08 }); break;
      case 'ui': this.tone(660, 0.05, { type: 'triangle', vol: 0.08 }); break;
    }
  }

  // ambiance de salle : un murmure filtré et, de temps en temps, une machine qui tinte au loin
  ambience() {
    const c = this.ctx;
    const len = c.sampleRate * 4, b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { last = last * 0.98 + (Math.random() * 2 - 1) * 0.02; d[i] = last * 3; }
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = b; s.loop = true; f.type = 'bandpass'; f.frequency.value = 500; f.Q.value = 0.6; g.gain.value = 0.35;
    s.connect(f).connect(g).connect(this.music); s.start();
    const ding = () => {
      if (!this.ctx) return;
      const base = [1046, 1175, 1318, 1568][Math.floor(Math.random() * 4)];
      for (let i = 0; i < 3; i++) this.tone(base * (1 + i * 0.25), 0.25, { type: 'triangle', vol: 0.025, at: i * 0.1, out: this.music });
      this.amb = setTimeout(ding, 3000 + Math.random() * 7000);
    };
    this.amb = setTimeout(ding, 2000);
  }

  dispose() { clearTimeout(this.amb); if (this.ctx) this.ctx.close(); this.ctx = null; }
}
