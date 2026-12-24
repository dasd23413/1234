// audio.js — 《金匠小铺》重制版程序化音频引擎
// 无外部依赖、无音频资源文件：全部音效用 WebAudio 振荡器 + 噪声缓冲 +
// 滤波器 + 增益包络实时合成。AudioContext 惰性创建（首次 resume/play
// 时才建），以满足浏览器自动播放策略；环境不支持 WebAudio 时静默降级。

const LOOP_NAMES = new Set(['polish', 'furnace', 'ambient']);

export class AudioEngine {
  constructor() {
    this.ctx = null;          // AudioContext（惰性）
    this.master = null;       // 主增益节点
    this.muted = false;
    this._loops = new Map();  // name -> { gain, sources: [] }
    this._noiseBuffer = null; // 缓存的白噪声缓冲
    this._failed = false;     // 创建失败后不再重试，避免反复抛错
  }

  // ------------------------------------------------------------------
  // 基础：上下文创建 / 恢复 / 静音
  // ------------------------------------------------------------------

  /** 惰性创建 AudioContext 与主增益链；不支持时返回 null（静默降级）。 */
  _ensure() {
    if (this.ctx) return this.ctx;
    if (this._failed) return null;
    try {
      const AC = (typeof globalThis !== 'undefined' &&
        (globalThis.AudioContext || globalThis.webkitAudioContext)) || null;
      if (!AC) { this._failed = true; return null; }
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5; // 主音量克制在 0.5
      // 轻压缩防止多音效叠加爆音；老浏览器没有则直连。
      if (typeof this.ctx.createDynamicsCompressor === 'function') {
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -18;
        comp.ratio.value = 6;
        this.master.connect(comp);
        comp.connect(this.ctx.destination);
      } else {
        this.master.connect(this.ctx.destination);
      }
    } catch (e) {
      this.ctx = null;
      this.master = null;
      this._failed = true;
      return null;
    }
    return this.ctx;
  }

  /** 在用户手势（点击/按键）后调用，创建并恢复上下文。 */
  resume() {
    const ctx = this._ensure();
    if (!ctx) return;
    try {
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        const p = ctx.resume();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
    } catch (e) { /* 静默降级 */ }
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.ctx && this.master) {
      try {
        const t = this.ctx.currentTime;
        this.master.gain.cancelScheduledValues(t);
        this.master.gain.setTargetAtTime(this.muted ? 0 : 0.5, t, 0.03);
      } catch (e) { /* 静默 */ }
    }
  }

  isMuted() { return this.muted; }
  isLoopPlaying(name) { return this._loops.has(name); }

  // ------------------------------------------------------------------
  // 合成原语
  // ------------------------------------------------------------------

  _noise() {
    const ctx = this.ctx;
    if (this._noiseBuffer) return this._noiseBuffer;
    const len = Math.max(1, Math.floor(ctx.sampleRate * 2));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    // 带一点粉红化（简单低通积分），听感比纯白噪声柔和。
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.72 + white * 0.28;
      data[i] = last * 2.2;
    }
    this._noiseBuffer = buf;
    return buf;
  }

  /**
   * 单个振荡器音：freq -> freqEnd 滑音，attack/decay 包络。
   * opts: { type, freq, freqEnd, dur, vol, delay, attack }
   */
  _tone(opts) {
    const ctx = this.ctx;
    const t0 = ctx.currentTime + (opts.delay || 0);
    const dur = Math.max(0.02, opts.dur || 0.2);
    const osc = ctx.createOscillator();
    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(Math.max(20, opts.freq || 440), t0);
    if (opts.freqEnd) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.freqEnd), t0 + dur);
    }
    const g = ctx.createGain();
    const vol = opts.vol != null ? opts.vol : 0.2;
    const attack = Math.min(opts.attack != null ? opts.attack : 0.005, dur * 0.5);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  /**
   * 一段滤波噪声：opts { dur, vol, delay, filterType, freq, freqEnd, q, attack }
   */
  _noiseBurst(opts) {
    const ctx = this.ctx;
    const t0 = ctx.currentTime + (opts.delay || 0);
    const dur = Math.max(0.02, opts.dur || 0.2);
    const src = ctx.createBufferSource();
    src.buffer = this._noise();
    src.loop = true;
    src.playbackRate.value = opts.rate || 1;
    const filter = ctx.createBiquadFilter();
    filter.type = opts.filterType || 'bandpass';
    filter.frequency.setValueAtTime(opts.freq || 1200, t0);
    if (opts.freqEnd) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(30, opts.freqEnd), t0 + dur);
    }
    filter.Q.value = opts.q != null ? opts.q : 0.9;
    const g = ctx.createGain();
    const vol = opts.vol != null ? opts.vol : 0.2;
    const attack = Math.min(opts.attack != null ? opts.attack : 0.008, dur * 0.5);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    // 随机偏移起点，避免每次噪声完全一样。
    src.start(t0, Math.random() * 1.5);
    src.stop(t0 + dur + 0.05);
  }

  /** 金属敲击：一组非谐泛音衰减。base 基频，vol 总量。 */
  _metallic(base, vol, dur, delay) {
    const partials = [1, 2.76, 5.4, 8.9];
    const gains = [1, 0.55, 0.28, 0.12];
    for (let i = 0; i < partials.length; i++) {
      this._tone({
        type: 'sine',
        freq: base * partials[i],
        dur: dur / (1 + i * 0.7),
        vol: vol * gains[i],
        delay: delay || 0,
        attack: 0.002,
      });
    }
  }

  // ------------------------------------------------------------------
  // 一次性音效
  // ------------------------------------------------------------------

  /**
   * 播放一次性音效。name 见下方 switch；loop 类名字会转到 startLoop。
   * opts: { volume=1, pitch=1 } —— 音量倍率与音高倍率。
   * 无 AudioContext / 静音时静默返回，绝不抛错。
   */
  play(name, opts) {
    const o = opts || {};
    if (LOOP_NAMES.has(name)) { this.startLoop(name, o); return; }
    if (this.muted) return;
    if (!this._ensure()) return;
    this.resume();
    const v = (o.volume != null ? o.volume : 1);
    const p = (o.pitch != null ? o.pitch : 1);
    try {
      switch (name) {
        case 'click':
          this._tone({ type: 'triangle', freq: 1400 * p, freqEnd: 900 * p, dur: 0.06, vol: 0.10 * v });
          this._noiseBurst({ dur: 0.03, vol: 0.05 * v, filterType: 'highpass', freq: 3000 });
          break;

        case 'coin': // 金币/收款：两声清脆高音
          this._metallic(1560 * p, 0.10 * v, 0.35, 0);
          this._metallic(2090 * p, 0.10 * v, 0.45, 0.07);
          break;

        case 'success': // 小三和弦上行
          [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
            this._tone({ type: 'triangle', freq: f * p, dur: 0.5, vol: 0.13 * v, delay: i * 0.09, attack: 0.01 });
          });
          break;

        case 'fail': // 低沉下行
          this._tone({ type: 'sawtooth', freq: 220 * p, freqEnd: 130 * p, dur: 0.45, vol: 0.08 * v, attack: 0.02 });
          this._tone({ type: 'triangle', freq: 110 * p, freqEnd: 82 * p, dur: 0.5, vol: 0.12 * v, attack: 0.02 });
          break;

        case 'hammer': // 锤击：低频闷响 + 金属泛音 + 撞击噪声
          this._tone({ type: 'sine', freq: 150 * p, freqEnd: 55 * p, dur: 0.22, vol: 0.42 * v, attack: 0.002 });
          this._metallic(620 * p, 0.13 * v, 0.4, 0);
          this._noiseBurst({ dur: 0.07, vol: 0.20 * v, filterType: 'bandpass', freq: 2600, q: 0.7 });
          break;

        case 'engrave': // 雕刻刀刮擦：短促高频噪声扫频
          this._noiseBurst({
            dur: 0.14, vol: 0.10 * v, filterType: 'bandpass',
            freq: (3400 + Math.random() * 900) * p, freqEnd: 2100 * p, q: 2.2, attack: 0.02,
          });
          break;

        case 'pour': // 浇铸液体：中频噪声下扫 + 咕嘟气泡
          this._noiseBurst({
            dur: 1.1, vol: 0.16 * v, filterType: 'bandpass',
            freq: 900 * p, freqEnd: 380 * p, q: 1.1, attack: 0.12,
          });
          for (let i = 0; i < 5; i++) {
            const f = 300 + Math.random() * 500;
            this._tone({
              type: 'sine', freq: f * p, freqEnd: f * 1.8 * p,
              dur: 0.09, vol: 0.05 * v, delay: 0.15 + i * 0.18 + Math.random() * 0.06,
            });
          }
          break;

        case 'quench': // 淬火滋滋蒸汽：高通噪声长衰减 + 细碎爆裂
          this._noiseBurst({
            dur: 1.6, vol: 0.22 * v, filterType: 'highpass',
            freq: 3800, q: 0.5, attack: 0.03, rate: 1.4,
          });
          this._noiseBurst({
            dur: 1.2, vol: 0.12 * v, filterType: 'bandpass',
            freq: 5200, freqEnd: 2600, q: 1.4, attack: 0.02, rate: 1.7,
          });
          for (let i = 0; i < 7; i++) {
            this._noiseBurst({
              dur: 0.04, vol: 0.06 * v, filterType: 'highpass', freq: 5000,
              delay: Math.random() * 0.9, rate: 1.8,
            });
          }
          break;

        case 'gemSet': // 宝石落座：清脆一叮
          this._metallic(2630 * p, 0.12 * v, 0.7, 0);
          this._tone({ type: 'sine', freq: 5270 * p, dur: 0.4, vol: 0.05 * v, attack: 0.002 });
          break;

        case 'bell': // 顾客进门铃：两下摇铃
          this._metallic(1975 * p, 0.11 * v, 0.9, 0);
          this._metallic(1568 * p, 0.09 * v, 1.0, 0.16);
          break;

        case 'paper': // 纸张/订单翻动
          this._noiseBurst({
            dur: 0.28, vol: 0.11 * v, filterType: 'bandpass',
            freq: 1600, freqEnd: 3200, q: 0.8, attack: 0.05,
          });
          this._noiseBurst({
            dur: 0.2, vol: 0.07 * v, filterType: 'highpass', freq: 2400, delay: 0.1, attack: 0.04,
          });
          break;

        default:
          // 未知名字：给一个极轻的点击兜底，而不是报错。
          this._tone({ type: 'sine', freq: 880 * p, dur: 0.08, vol: 0.05 * v });
          break;
      }
    } catch (e) { /* 合成失败静默降级 */ }
  }

  // ------------------------------------------------------------------
  // 循环音效（polish / furnace / ambient）
  // ------------------------------------------------------------------

  /**
   * 启动循环音。重复启动同一名字直接忽略（防叠加）。
   * opts: { volume=1 }
   */
  startLoop(name, opts) {
    if (this._loops.has(name)) return;
    if (!this._ensure()) return;
    this.resume();
    const o = opts || {};
    const v = o.volume != null ? o.volume : 1;
    const ctx = this.ctx;
    try {
      const gain = ctx.createGain();
      gain.gain.value = 0.0001;
      gain.connect(this.master);
      const sources = [];

      const addNoise = (filterType, freq, q, level, rate) => {
        const src = ctx.createBufferSource();
        src.buffer = this._noise();
        src.loop = true;
        src.playbackRate.value = rate || 1;
        const filter = ctx.createBiquadFilter();
        filter.type = filterType;
        filter.frequency.value = freq;
        filter.Q.value = q;
        const g = ctx.createGain();
        g.gain.value = level;
        src.connect(filter);
        filter.connect(g);
        g.connect(gain);
        src.start(0, Math.random() * 1.5);
        sources.push(src);
        return { src, filter, g };
      };

      const addOsc = (type, freq, level) => {
        const osc = ctx.createOscillator();
        osc.type = type;
        osc.frequency.value = freq;
        const g = ctx.createGain();
        g.gain.value = level;
        osc.connect(g);
        g.connect(gain);
        osc.start();
        sources.push(osc);
        return { osc, g };
      };

      // LFO 调制某个 AudioParam，制造呼吸/闪烁感。
      const addLfo = (param, rateHz, depth) => {
        const lfo = ctx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.value = rateHz;
        const lg = ctx.createGain();
        lg.gain.value = depth;
        lfo.connect(lg);
        lg.connect(param);
        lfo.start();
        sources.push(lfo);
        return lfo;
      };

      let target = 0.1;
      if (name === 'polish') {
        // 抛光轮：中高频摩擦噪声 + 电机嗡鸣，音量克制。
        const n = addNoise('bandpass', 1900, 0.8, 0.5, 1.3);
        addLfo(n.filter.frequency, 2.3, 260);
        addOsc('sawtooth', 118, 0.035);
        addOsc('sine', 236, 0.03);
        target = 0.16 * v;
      } else if (name === 'furnace') {
        // 熔炉火声：低通噪声轰鸣 + 低频火苗起伏。
        const n = addNoise('lowpass', 320, 0.6, 0.9, 0.7);
        addLfo(n.filter.frequency, 0.6, 90);
        addLfo(n.g.gain, 1.7, 0.16);
        addNoise('bandpass', 900, 0.7, 0.10, 0.9);
        addOsc('sine', 52, 0.10);
        target = 0.20 * v;
      } else if (name === 'ambient') {
        // 工作室底噪：非常轻，几乎只是空气感。
        addNoise('lowpass', 480, 0.4, 0.6, 0.5);
        addOsc('sine', 50, 0.012);
        target = 0.028 * v;
      } else {
        // 未知 loop 名：通用柔和噪声兜底。
        addNoise('lowpass', 800, 0.5, 0.5, 1);
        target = 0.08 * v;
      }

      gain.gain.setTargetAtTime(Math.max(0.0002, target), ctx.currentTime, 0.25);
      this._loops.set(name, { gain, sources });
    } catch (e) { /* 静默降级 */ }
  }

  /** 停止某个循环音（淡出后停源）。未在播放时无操作。 */
  stopLoop(name) {
    const loop = this._loops.get(name);
    if (!loop) return;
    this._loops.delete(name);
    if (!this.ctx) return;
    try {
      const t = this.ctx.currentTime;
      loop.gain.gain.cancelScheduledValues(t);
      loop.gain.gain.setTargetAtTime(0.0001, t, 0.08);
      for (const s of loop.sources) {
        try { s.stop(t + 0.45); } catch (e) { /* 已停 */ }
      }
    } catch (e) { /* 静默 */ }
  }

  stopAllLoops() {
    for (const name of Array.from(this._loops.keys())) this.stopLoop(name);
  }

  /** 释放全部音频资源（切场景/卸载时）。 */
  dispose() {
    this.stopAllLoops();
    if (this.ctx) {
      try {
        const p = this.ctx.close && this.ctx.close();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch (e) { /* 静默 */ }
    }
    this.ctx = null;
    this.master = null;
    this._noiseBuffer = null;
  }
}

export default AudioEngine;
