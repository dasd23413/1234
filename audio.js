// 极简 WebAudio 合成音效：锤击、火焰、抛光、结算提示音，无外部音频文件
export class Sfx {
  constructor() {
    this.enabled = true;
    this.ctx = null;
    this.noise = null;
    this.loops = {};
  }

  _ctx() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { this.ctx = new AC(); } catch (e) { return null; }
      const len = this.ctx.sampleRate * 1.2;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noise = buf;
    }
    if (this.ctx.state === 'suspended') { this.ctx.resume().catch(() => {}); }
    return this.ctx;
  }

  unlock() { this._ctx(); }

  toggle() {
    this.enabled = !this.enabled;
    if (!this.enabled) {
      Object.keys(this.loops).forEach((k) => this.loop(k, 0, 0, 0));
      if (this.ctx) this.ctx.suspend().catch(() => {});
    } else {
      if (this.ctx) this.ctx.resume().catch(() => {});
      this._ctx();
    }
    return this.enabled;
  }

  click() {
    const c = this._ctx(); if (!c) return;
    const t = c.currentTime;
    const o = c.createOscillator(); const g = c.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(880, t); o.frequency.exponentialRampToValueAtTime(520, t + 0.06);
    g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.1);
  }

  hammer() {
    const c = this._ctx(); if (!c) return;
    const t = c.currentTime;
    // 金属敲击：低频体 + 高频泛音
    const o = c.createOscillator(); const g = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(190 + Math.random() * 30, t);
    o.frequency.exponentialRampToValueAtTime(62, t + 0.16);
    g.gain.setValueAtTime(0.32, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.24);
    const o2 = c.createOscillator(); const g2 = c.createGain();
    o2.type = 'triangle'; o2.frequency.setValueAtTime(1650 + Math.random() * 300, t);
    g2.gain.setValueAtTime(0.10, t); g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    o2.connect(g2).connect(c.destination); o2.start(t); o2.stop(t + 0.14);
    const s = c.createBufferSource(); s.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2400; f.Q.value = 1.2;
    const g3 = c.createGain(); g3.gain.setValueAtTime(0.18, t); g3.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    s.connect(f).connect(g3).connect(c.destination); s.start(t); s.stop(t + 0.1);
  }

  chime(ok) {
    const c = this._ctx(); if (!c) return;
    const notes = ok ? [523.25, 659.25, 783.99] : [392, 311.13];
    notes.forEach((f, i) => {
      const t = c.currentTime + i * 0.11;
      const o = c.createOscillator(); const g = c.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
      o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.45);
    });
  }

  // 持续循环音：name α 火焰 / 抛光 / 锤打环境
  loop(name, on, freq, gain, q) {
    const c = this.enabled ? this.ctx : null;
    if (!c || !this.noise) return;
    let L = this.loops[name];
    if (!L) {
      const src = c.createBufferSource(); src.buffer = this.noise; src.loop = true;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq || 1200; f.Q.value = q || 0.7;
      const g = c.createGain(); g.gain.value = 0;
      src.connect(f).connect(g).connect(c.destination);
      src.start();
      L = this.loops[name] = { src, f, g };
    }
    const t = c.currentTime;
    L.g.gain.cancelScheduledValues(t);
    L.g.gain.setTargetAtTime(on ? (gain || 0.05) : 0, t, 0.08);
    if (freq) L.f.frequency.setTargetAtTime(freq, t, 0.1);
  }
}