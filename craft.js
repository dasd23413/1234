// 加工数据层：厚度图 h / 粗糙度图 rough / 温度图 temp 与模拟规则
// 3D 场景与 2D 备用模式共用同一份数据与判定，保证两种模式评分口径一致。
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class Craft {
  constructor(cfg, opts = {}) {
    this.cfg = cfg;
    this.NX = cfg.grid.NX;
    this.NZ = cfg.grid.NZ;
    this.N = this.NX * this.NZ;
    this._tmp = new Float32Array(this.N);
    this.version = 0;
    this.upgrades = Object.assign({ studio: 0, furnace: 0, hammer: 0, engraver: 0, polisher: 0, recovery: 0, vault: 0 }, opts.upgrades || {});
    this.staff = Object.assign({ apprentice: false, polisher: false, manager: false }, opts.staff || {});
    this.jobType = opts.jobType || 'bespoke';
    this.category = opts.category || (opts.spec && opts.spec.category) || 'bangle';
    this.spec = Object.assign({ finish: 'mirror', pattern: 'none', category: this.category, targetReduce: cfg.hammer.TARGET_REDUCE, widthScale: 1.0, label: '镜面极简素圈' }, opts.spec || {});
    this.resetAll();
  }

  catMeta() {
    const cats = this.cfg.categories || {};
    return cats[this.category] || cats.bangle || { id: 'bangle', name: '手镯', shape: 'ring', lengthScale: 1, widthScale: 1, thickScale: 1 };
  }

  _roughBase() {
    const p = this.cfg.polish;
    this.rough.fill(p.R0);
    for (let i = 0; i < this.NX; i++) {
      this.rough[i * this.NZ] = p.R0 + 0.10;
      this.rough[i * this.NZ + this.NZ - 1] = p.R0 + 0.10;
    }
  }

  resetAll() {
    const m = this.cfg.melt;
    this.h = new Float32Array(this.N).fill(1.0);
    this.mark = new Float32Array(this.N);
    this.rough = new Float32Array(this.N);
    this._roughBase();
    this.temp = new Float32Array(this.N).fill(m.T_AMBIENT);
    this.band = new Float32Array(this.N);
    this.heat = new Float32Array(this.N);
    this.burned = new Uint8Array(this.N);
    this.overheatMelt = 0;
    this._meltOverTimer = 0;
    this.overheatWarn = 0;
    this.burnWarn = 0;
    this._lastU = null;
    this._lastV = null;
    this._speed = 0;
    this.burnCount = 0;
    this.meanH = 1;
    this.strikeCount = 0;
    // 熔金子阶段：heat → cast → done
    this.meltPhase = 'heat';
    this.moldTemp = m.MOLD_START;
    this.splash = 0;
    this.splashPenalty = 0;
    this._meltSnap = null;
    // 锻打：加工硬化（0 软 ~ 1 硬）与退火发光
    this.hardness = 0;
    this.annealGlow = 0;
    // 抛光
    this.waveCount = 0;
    this.burnishPhase = false;
    this.surfacePhase = 'wheel';
    this.phaseCov = new Float32Array(this.N);
    this._polishSpeed = 0;
    this._lastPU = null;
    this._lastPV = null;
    this._waveCd = 0;
    // 卷圆
    this.bendProgress = 0;
    this.bendDone = false;
    this._weldShown = false;
    // 雕刻
    this.engraveMap = new Float32Array(this.N);
    this.engraveMask = new Float32Array(this.N);
    this.engraveOver = 0;
    this._buildEngraveMask(this.spec.pattern || 'none');
    this.weighValue = 0;
    this.stage = 'melt';
    this.applyJobPreset();
    this.version++;
  }

  hasEngrave() {
    return !!(this.spec && this.spec.pattern && this.spec.pattern !== 'none');
  }

  _buildEngraveMask(pattern) {
    this.engraveMask.fill(0);
    if (!pattern || pattern === 'none') return;
    const { NX, NZ } = this;
    for (let i = 0; i < NX; i++) {
      const u = i / (NX - 1);
      for (let j = 0; j < NZ; j++) {
        const v = j / (NZ - 1);
        const k = i * NZ + j;
        let hit = false;
        if (pattern === 'scroll') {
          const w1 = 0.5 + 0.24 * Math.sin(u * Math.PI * 10);
          const w2 = 0.5 - 0.24 * Math.sin(u * Math.PI * 10);
          hit = Math.abs(v - w1) < 0.12 || Math.abs(v - w2) < 0.095 || Math.abs(v - 0.10) < 0.045 || Math.abs(v - 0.90) < 0.045;
        } else if (pattern === 'diamond') {
          const a = ((u * 8 + v * 1.2) % 1 + 1) % 1;
          const b = ((u * 8 - v * 1.2) % 1 + 1) % 1;
          hit = Math.abs(a - 0.5) < 0.14 || Math.abs(b - 0.5) < 0.14 || Math.abs(v - 0.12) < 0.05 || Math.abs(v - 0.88) < 0.05;
        } else if (pattern === 'heart') {
          const cu = (((u * 6) % 1 + 1) % 1) * 2.4 - 1.2;
          const cv = (0.5 - v) * 2.5 + 0.18;
          const hEq = Math.pow(cu * cu + cv * cv - 0.65, 3) - cu * cu * cv * cv * cv;
          hit = (hEq <= 0.06 && hEq >= -0.34) || (Math.abs(v - 0.5) < 0.055 && Math.abs(cu) > 0.72);
        } else if (pattern === 'meander') {
          const fx = ((u * 8) % 1 + 1) % 1;
          const fy = v;
          const step1 = (fx < 0.16 && fy > 0.12 && fy < 0.88) || (fx > 0.84 && fy > 0.28 && fy < 0.88);
          const step2 = (fy > 0.28 && fy < 0.42 && fx > 0.28 && fx < 0.84) || (fy > 0.58 && fy < 0.72 && fx > 0.28 && fx < 0.70);
          const step3 = (fx > 0.28 && fx < 0.42 && fy > 0.28 && fy < 0.72) || (fx > 0.56 && fx < 0.70 && fy > 0.42 && fy < 0.72);
          hit = fy < 0.11 || fy > 0.89 || step1 || step2 || step3;
        } else if (pattern === 'lotus') {
          const pu = (((u * 6) % 1 + 1) % 1) * 2 - 1;
          const pu2 = (((u * 6 + 0.5) % 1 + 1) % 1) * 2 - 1;
          const p1 = Math.abs(v - (0.20 + 0.56 * (1 - pu * pu))) < 0.105;
          const p2 = Math.abs(v - (0.80 - 0.56 * (1 - pu2 * pu2))) < 0.105;
          const bead = (pu * pu + Math.pow((v - 0.5) * 2.2, 2)) < 0.18;
          hit = p1 || p2 || bead;
        } else if (pattern === 'dragon') {
          const su1 = (((u * 10) % 1 + 1) % 1) * 2 - 1;
          const su2 = (((u * 10 + 0.5) % 1 + 1) % 1) * 2 - 1;
          const r1 = Math.hypot(su1, (v - 0.26) * 2.2);
          const r2 = Math.hypot(su2, (v - 0.66) * 2.2);
          hit = Math.abs(r1 - 0.82) < 0.17 || Math.abs(r2 - 0.82) < 0.17 || Math.abs(v - 0.09) < 0.045 || Math.abs(v - 0.91) < 0.045;
        } else if (pattern === 'bamboo') {
          const lu = ((u * 5) % 1 + 1) % 1;
          const node = Math.abs(lu - 0.5) < 0.08 && Math.abs(v - 0.5) < 0.36;
          const stalk = Math.abs(v - 0.34) < 0.075 || Math.abs(v - 0.66) < 0.075;
          const leaf = Math.abs((v - 0.5) - (lu - 0.5) * 0.9) < 0.09 && Math.abs(lu - 0.5) < 0.28;
          hit = node || stalk || leaf;
        } else if (pattern === 'constellation') {
          const ku = (((u * 6) % 1 + 1) % 1) * 2 - 1;
          const kv = (v - 0.5) * 2;
          const star = (Math.abs(ku) < 0.16 && Math.abs(kv) < 0.68) || (Math.abs(kv) < 0.20 && Math.abs(ku) < 0.62) || (Math.abs(ku) + Math.abs(kv) < 0.46);
          const rail = Math.abs(v - 0.13) < 0.055 || Math.abs(v - 0.87) < 0.055;
          hit = star || rail;
        }
        this.engraveMask[k] = hit ? 1 : 0;
      }
    }
  }

  applyJobPreset() {
    if (this.jobType === 'refurb') {
      // 翻新单：已成型的旧暗哑手镯（轻微划痕高粗糙度），直接进入抛光焕新
      const targetH = 1 - (this.spec.targetReduce || this.cfg.hammer.TARGET_REDUCE);
      this.h.fill(targetH);
      this.meltPhase = 'done';
      this._meltSnap = { coverage: 1, even: 1, score: 96, tMax: 940, tAvg: 940, overheat: 0, warn: 0, ready: true, complete: true };
      this.bendProgress = 1;
      this.bendDone = true;
      this._weldShown = true;
      for (let i = 0; i < this.NX; i++) {
        for (let j = 0; j < this.NZ; j++) {
          const k = i * this.NZ + j;
          const scratch = 0.08 * Math.sin(i * 0.7 + j * 1.1);
          this.rough[k] = clamp(this.cfg.polish.R0 + 0.14 + scratch, 0.48, 0.85);
        }
      }
      this.stage = 'polish';
    } else if (this.jobType === 'repair') {
      // 整形焊修单：局部磕扁凹凸 + 未焊合，需要锻打整形 → 卷圆焊合 → 抛光
      this.meltPhase = 'done';
      this._meltSnap = { coverage: 1, even: 1, score: 95, tMax: 940, tAvg: 940, overheat: 0, warn: 0, ready: true, complete: true };
      const targetH = 1 - (this.spec.targetReduce || this.cfg.hammer.TARGET_REDUCE);
      for (let i = 0; i < this.NX; i++) {
        const u = i / (this.NX - 1);
        const bulge = 0.13 * Math.exp(-Math.pow((u - 0.5) / 0.28, 2)) + 0.06 * Math.sin(u * Math.PI * 3);
        for (let j = 0; j < this.NZ; j++) {
          const k = i * this.NZ + j;
          this.h[k] = clamp(targetH + 0.09 + bulge, 0.65, 1.08);
          this.rough[k] = this.cfg.polish.R0;
        }
      }
      this.bendProgress = 0.72;
      this.bendDone = false;
      this.stage = 'hammer';
    } else if (this.jobType === 'engrave') {
      // 精雕铭刻单：素圈已成型抛亮，直接进入微雕纹饰工序
      const targetH = 1 - (this.spec.targetReduce || this.cfg.hammer.TARGET_REDUCE);
      this.h.fill(targetH);
      this.meltPhase = 'done';
      this._meltSnap = { coverage: 1, even: 1, score: 96, tMax: 940, tAvg: 940, overheat: 0, warn: 0, ready: true, complete: true };
      this.bendProgress = 1;
      this.bendDone = true;
      this._weldShown = true;
      this.rough.fill(0.14);
      if (!this.hasEngrave()) {
        this.spec.pattern = 'scroll';
        this._buildEngraveMask('scroll');
      }
      this.stage = 'engrave';
    }
  }

  // 返工：把指定工序及其之后的工序重置
  resetAfter(which) {
    if (which === 'melt') { this.resetAll(); return; }
    if (which === 'hammer') {
      this.h.fill(1.0);
      this.mark.fill(0);
      this._roughBase();
      this.heat.fill(0);
      this.burned.fill(0);
      this.burnCount = 0;
      this.burnWarn = 0;
      this.meanH = 1;
      this.strikeCount = 0;
      this.hardness = 0;
      this.annealGlow = 0;
      this.bendProgress = 0;
      this.bendDone = false;
      this._weldShown = false;
      this._lastU = null;
      this._lastV = null;
      this.version++;
      return;
    }
    if (which === 'engrave') {
      this.engraveMap.fill(0);
      this.engraveOver = 0;
      this._buildEngraveMask(this.spec.pattern || 'none');
      this.version++;
      return;
    }
    this._roughBase();
    this.heat.fill(0);
    this.burned.fill(0);
    this.burnCount = 0;
    this.burnWarn = 0;
    this.waveCount = 0;
    this.burnishPhase = false;
    this.surfacePhase = 'wheel';
    this.phaseCov = new Float32Array(this.N);
    this._polishSpeed = 0;
    this._lastPU = null;
    this._lastPV = null;
    this.version++;
  }

  idx(i, j) { return i * this.NZ + j; }

  // ---------------- 熔金 ----------------
  heatMold(dt) {
    if (this.meltPhase !== 'heat') return;
    const m = this.cfg.melt;
    this.moldTemp = Math.min(1000, this.moldTemp + m.MOLD_HEAT * dt);
  }

  cast() {
    if (this.meltPhase !== 'heat') return { ok: false };
    const m = this.cfg.melt;
    if (!this.meltMetrics().ready) return { ok: false };
    this.moldTemp = m.MOLD_READY;
    this.meltPhase = 'cast';
    this._meltSnap = this._calcMelt();
    this.version++;
    return { ok: true, splash: 0, moldTemp: Math.round(this.moldTemp) };
  }

  coolMelt() {
    if (this.meltPhase !== 'cast') return;
    const m = this.cfg.melt;
    this.temp.fill(m.T_AMBIENT);
    this.band.fill(0);
    this.overheatWarn = 0;
    this.meltPhase = 'done';
    this.version++;
  }

  melt(dt, u, v, active) {
    if (this.meltPhase !== 'heat') return;
    const { NX, NZ } = this;
    const m = this.cfg.melt;
    const furnLv = this.upgrades.furnace || 0;
    const appBoost = this.staff.apprentice ? 1.20 : 1.0;
    const heatK = (furnLv > 0 ? m.HEAT_K * 1.30 : m.HEAT_K) * appBoost;
    const bandHi = furnLv > 0 ? m.T_BAND_HI + 45 : m.T_BAND_HI;
    const tMax = furnLv > 0 ? m.T_MAX + 40 : m.T_MAX;
    const overHold = m.OVERHEAT_HOLD + (furnLv > 0 ? 1.0 : 0);

    if (active && u != null) this.moldTemp = Math.min(1000, this.moldTemp + m.MOLD_AMBIENT * dt);
    if (this._lastU == null) { this._lastU = u; this._lastV = v; }
    if (active && u != null) {
      const ci = clamp(u, 0, 1) * (NX - 1);
      const cj = clamp(v, 0, 1) * (NZ - 1);
      const R = m.RADIUS;
      const i0 = Math.max(0, Math.floor(ci - 2 * R)), i1 = Math.min(NX - 1, Math.ceil(ci + 2 * R));
      const j0 = Math.max(0, Math.floor(cj - 2 * R)), j1 = Math.min(NZ - 1, Math.ceil(cj + 2 * R));
      for (let i = i0; i <= i1; i++) {
        for (let j = j0; j <= j1; j++) {
          const d2 = ((i - ci) * (i - ci) + (j - cj) * (j - cj)) / (R * R);
          if (d2 < 4) {
            const k = this.idx(i, j);
            const w = Math.exp(-0.5 * d2);
            const kk = 1 - Math.exp(-heatK * w * dt);
            this.temp[k] = Math.min(m.T_HARD, this.temp[k] + (m.T_TORCH - this.temp[k]) * kk);
          }
        }
      }
    }
    const kd = Math.min(0.22, m.DIFFUSE * dt);
    for (let i = 0; i < NX; i++) {
      const iu = i > 0 ? i - 1 : 0, id = i < NX - 1 ? i + 1 : NX - 1;
      for (let j = 0; j < NZ; j++) {
        const k = i * NZ + j;
        const t = this.temp[k];
        const l = this.temp[i * NZ + (j > 0 ? j - 1 : 0)];
        const r = this.temp[i * NZ + (j < NZ - 1 ? j + 1 : NZ - 1)];
        const up = this.temp[iu * NZ + j];
        const dn = this.temp[id * NZ + j];
        let nt = t + kd * ((l + r + up + dn) * 0.25 - t);
        let cool = m.COOL_RATE;
        if (t > tMax) cool *= 5; else if (t > bandHi) cool *= 3.5;
        if (t > m.T_AMBIENT) nt -= cool * dt;
        nt = Math.max(m.T_AMBIENT, nt);
        this._tmp[k] = nt;
        if (nt >= m.T_BAND_LO && nt <= bandHi) this.band[k] += dt;
        else if (nt > bandHi && nt <= tMax) this.band[k] += dt * 0.5;
      }
    }
    this.temp.set(this._tmp);

    let moving = this._speed || 0;
    if (u != null && this._lastU != null) {
      const du = u - this._lastU, dv = v - this._lastV;
      const inst = Math.min(2, Math.sqrt(du * du + dv * dv) / Math.max(dt, 1e-3));
      moving += (inst - moving) * (1 - Math.exp(-dt / 0.25));
    }
    if (u == null) moving = 0;
    this._speed = moving;
    if (u != null) { this._lastU = u; this._lastV = v; }

    if (active && u != null) {
      const ci = clamp(u, 0, 1) * (NX - 1), cj = clamp(v, 0, 1) * (NZ - 1);
      const i0 = Math.floor(ci), j0 = Math.floor(cj), i1 = Math.min(NX - 1, i0 + 1), j1 = Math.min(NZ - 1, j0 + 1);
      const fu = ci - i0, fv = cj - j0;
      const tipT = (this.temp[i0 * NZ + j0] * (1 - fu) + this.temp[i1 * NZ + j0] * fu) * (1 - fv)
                 + (this.temp[i0 * NZ + j1] * (1 - fu) + this.temp[i1 * NZ + j1] * fu) * fv;
      if (tipT > tMax && moving < m.OVERHEAT_SPEED) {
        this._meltOverTimer += dt;
        this.overheatWarn = clamp(this._meltOverTimer / overHold, 0, 1);
        if (this._meltOverTimer > overHold) {
          if (this.overheatMelt < 3) this.overheatMelt++;
          this._meltOverTimer = 0;
          this.overheatWarn = 1;
          const R = m.RADIUS;
          for (let i = Math.max(0, Math.floor(ci - 2 * R)); i <= Math.min(NX - 1, Math.ceil(ci + 2 * R)); i++) {
            for (let j = Math.max(0, Math.floor(cj - 2 * R)); j <= Math.min(NZ - 1, Math.ceil(cj + 2 * R)); j++) {
              const d2 = ((i - ci) * (i - ci) + (j - cj) * (j - cj)) / (R * R);
              if (d2 < 4) {
                const k = i * NZ + j;
                this.temp[k] = Math.min(this.temp[k], tMax);
              }
            }
          }
        }
      } else {
        this._meltOverTimer = Math.max(0, this._meltOverTimer - dt * 2);
        this.overheatWarn = clamp(this._meltOverTimer / overHold, 0, 1);
      }
    } else {
      this._meltOverTimer = Math.max(0, this._meltOverTimer - dt * 2);
      this.overheatWarn = clamp(this._meltOverTimer / overHold, 0, 1);
    }
    this.version++;
  }

  meltMetrics() {
    const base = this._calcMelt();
    if (this.meltPhase !== 'heat' && this._meltSnap) {
      return {
        ...this._meltSnap,
        phase: this.meltPhase,
        moldTemp: this.moldTemp,
        moldReady: this.moldTemp >= this.cfg.melt.MOLD_READY,
        splash: this.splash,
        ready: this._meltSnap.coverage >= 0.9
      };
    }
    return base;
  }

  _calcMelt() {
    const { N } = this;
    const m = this.cfg.melt;
    let sum = 0, sum2 = 0, tSum = 0, tMax = 0;
    for (let k = 0; k < N; k++) {
      const b = Math.min(1, this.band[k] / m.BAND_HOLD);
      sum += b; sum2 += b * b;
      const t = this.temp[k];
      tSum += t; if (t > tMax) tMax = t;
    }
    const cov = sum / N;
    const mean = cov;
    const sd = Math.sqrt(Math.max(0, sum2 / N - mean * mean));
    const even = cov > 0.02 ? 1 - clamp(sd / (mean + 0.02) / 0.55, 0, 1) : 0;
    const score = clamp(100 * (0.72 * cov + 0.28 * even) - 15 * this.overheatMelt - this.splashPenalty, 0, 100);
    return {
      coverage: cov, even, score, tMax, tAvg: tSum / N, overheat: this.overheatMelt,
      warn: this.overheatWarn,
      ready: cov >= 0.9, complete: cov >= 0.985, phase: this.meltPhase, moldTemp: this.moldTemp,
      moldReady: this.moldTemp >= m.MOLD_READY, splash: this.splash
    };
  }

  // ---------------- 锻打 ----------------
  hammerStrike(u, v) {
    const { NX, NZ } = this;
    const hm = this.cfg.hammer;
    const hamLv = this.upgrades.hammer || 0;
    const R = hamLv === 2 ? hm.RADIUS * 0.85 : hamLv === 1 ? hm.RADIUS * 0.92 : hm.RADIUS;
    const hardStep = hamLv === 2 ? hm.HARD_STEP * 0.65 : hamLv === 1 ? hm.HARD_STEP * 0.85 : hm.HARD_STEP;
    const ci = clamp(u, 0, 1) * (NX - 1);
    const cj = clamp(v, 0, 1) * (NZ - 1);
    const i0 = Math.max(0, Math.floor(ci - 2 * R)), i1 = Math.min(NX - 1, Math.ceil(ci + 2 * R));
    const j0 = Math.max(0, Math.floor(cj - 2 * R)), j1 = Math.min(NZ - 1, Math.ceil(cj + 2 * R));
    const hardFac = 1 - hm.HARD_SLOW * clamp((this.hardness - hm.HARD_LO) / (1 - hm.HARD_LO), 0, 1);
    const appBoost = this.staff.apprentice ? 1.15 : 1.0;
    const effDepth = hm.DEPTH * hardFac * appBoost;
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const dj = (j - cj) * 0.62;
        const d2 = ((i - ci) * (i - ci) + dj * dj) / (R * R);
        if (d2 < 4) {
          const w = Math.exp(-0.5 * d2);
          const k = this.idx(i, j);
          this.h[k] = Math.max(hm.MIN_H, this.h[k] - effDepth * w);
          this.mark[k] = Math.min(1, this.mark[k] + 0.55 * w);
          const r = this.cfg.polish;
          this.rough[k] = Math.min(1, Math.max(this.rough[k], r.R0 + 0.25 * this.mark[k]));
        }
      }
    }
    this.hardness = Math.min(1, this.hardness + hardStep);
    this.strikeCount++;
    this.version++;
  }

  anneal(dt) {
    const hm = this.cfg.hammer;
    this.hardness = Math.max(0, this.hardness - hm.ANNEAL_RATE * dt);
    this.annealGlow = Math.min(1, this.annealGlow + dt * 4);
    this.version++;
  }

  bend(deltaAngle) {
    if (this.bendDone) return;
    this.bendProgress = Math.min(1, this.bendProgress + Math.abs(deltaAngle) / (Math.PI * 2) * 1.85);
    if (this.bendProgress >= 1) { this.bendProgress = 1; this.bendDone = true; }
    this.version++;
  }

  hammerMetrics() {
    const { NX, NZ, N } = this;
    const hm = this.cfg.hammer;
    const hamLv = this.upgrades.hammer || 0;
    const unifTol = hm.UNIF_TOL * (hamLv === 2 ? 1.28 : hamLv === 1 ? 1.12 : 1.0);
    const targetRed = this.spec.targetReduce || hm.TARGET_REDUCE;

    let sum = 0;
    for (let k = 0; k < N; k++) sum += this.h[k];
    const mean = sum / N;
    let vs = 0;
    for (let k = 0; k < N; k++) { const d = this.h[k] - mean; vs += d * d; }
    const sd = Math.sqrt(vs / N);
    const progress = clamp((1 - mean) / targetRed, 0, 1);
    const unif = clamp(1 - (sd / Math.max(0.2, mean)) / unifTol, 0, 1);

    const R = 3;
    const tmp = new Float32Array(N), bl = new Float32Array(N);
    for (let i = 0; i < NX; i++) {
      for (let j = 0; j < NZ; j++) {
        let s = 0, c = 0;
        for (let d = -R; d <= R; d++) { const jj = j + d; if (jj >= 0 && jj < NZ) { s += this.h[i * NZ + jj]; c++; } }
        tmp[i * NZ + j] = s / c;
      }
    }
    for (let i = 0; i < NX; i++) {
      for (let j = 0; j < NZ; j++) {
        let s = 0, c = 0;
        for (let d = -R; d <= R; d++) { const ii = i + d; if (ii >= 0 && ii < NX) { s += tmp[ii * NZ + j]; c++; } }
        bl[i * NZ + j] = s / c;
      }
    }
    let curvSum = 0;
    for (let i = 0; i < NX; i++) {
      const iu = i > 0 ? i - 1 : i, id = i < NX - 1 ? i + 1 : i;
      for (let j = 0; j < NZ; j++) {
        const jm = j > 0 ? j - 1 : j, jp = j < NZ - 1 ? j + 1 : j;
        const c = bl[i * NZ + j];
        curvSum += Math.abs(bl[iu * NZ + j] - 2 * c + bl[id * NZ + j])
                 + Math.abs(bl[i * NZ + jm] - 2 * c + bl[i * NZ + jp]);
      }
    }
    const curv = curvSum / N;
    const flat = clamp(1 - curv / hm.CURV_MAX, 0, 1);
    const scoreH = clamp(100 * unif * Math.min(1, progress / 0.92), 0, 100);
    const scoreFlat = clamp(100 * flat * Math.min(1, progress / 0.92), 0, 100);
    return {
      progress, unif, flat, scoreH, scoreFlat, meanH: mean, sd, curv,
      ready: progress >= 0.90, complete: progress >= 0.995, hardness: this.hardness
    };
  }

  // ---------------- 表面精修（布轮抛光 + 定制丝绒拉丝） ----------------
  polish(dt, u, v, active) {
    const { NX, NZ, N } = this;
    const p = this.cfg.polish;
    const polLv = this.upgrades.polisher || 0;
    const staffPol = this.staff.polisher ? 1.35 : 1.0;
    const rate = (polLv > 0 ? p.RATE * 1.45 : p.RATE) * (this.staff.polisher ? 1.15 : 1.0);
    const heatCool = (polLv > 0 ? p.HEAT_COOL * 1.40 : p.HEAT_COOL) * staffPol;
    const rMin = this.spec.finish === 'satin' ? 0.18 : p.R_MIN;

    this.surfacePhase = 'wheel';
    this.burnishPhase = false;
    if (!this.phaseCov) this.phaseCov = new Float32Array(N);
    if (active && u != null) {
      const ci = clamp(u, 0, 1) * (NX - 1);
      const cj = clamp(v, 0, 1) * (NZ - 1);
      const R = p.RADIUS;
      const i0 = Math.max(0, Math.floor(ci - 2 * R)), i1 = Math.min(NX - 1, Math.ceil(ci + 2 * R));
      const j0 = Math.max(0, Math.floor(cj - 2 * R)), j1 = Math.min(NZ - 1, Math.ceil(cj + 2 * R));
      for (let i = i0; i <= i1; i++) {
        for (let j = j0; j <= j1; j++) {
          const d2 = ((i - ci) * (i - ci) + (j - cj) * (j - cj)) / (R * R);
          if (d2 < 4) {
            const w = Math.exp(-0.5 * d2);
            const k = this.idx(i, j);
            this.rough[k] = Math.max(rMin, this.rough[k] - rate * dt * w);
            this.phaseCov[k] = Math.min(1, this.phaseCov[k] + dt * w * 3.0);
            this.heat[k] = Math.min(8, this.heat[k] + dt * w * (polLv > 0 ? 0.85 : 1.0));
          }
        }
      }
    }
    let maxHeat = 0;
    for (let k = 0; k < N; k++) {
      if (this.heat[k] > 0) this.heat[k] = Math.max(0, this.heat[k] - dt * heatCool);
      if (this.heat[k] > maxHeat) maxHeat = this.heat[k];
      if (this.heat[k] > p.HEAT_LIMIT && !this.burned[k]) {
        this.burned[k] = 1;
        this.burnCount++;
        this.rough[k] = Math.min(p.R0, this.rough[k] + p.BURN_ADD);
      }
    }
    this.burnWarn = clamp((maxHeat - p.HEAT_LIMIT * 0.45) / (p.HEAT_LIMIT * 0.55), 0, 1);
    this.version++;
  }

  polishMetrics() {
    const { N } = this;
    const p = this.cfg.polish;
    const rMin = this.spec.finish === 'satin' ? 0.18 : p.R_MIN;
    let cov = 0, roughSum = 0;
    for (let k = 0; k < N; k++) {
      cov += clamp((p.R0 - this.rough[k]) / (p.R0 - rMin), 0, 1);
      roughSum += this.rough[k];
    }
    cov /= N;
    const avgR = roughSum / N;
    const penalty = Math.min(p.BURN_PENALTY_MAX, this.burnCount * p.BURN_PENALTY);
    const score = clamp(100 * cov - penalty, 0, 100);
    return {
      coverage: cov, score, avgR, burnCount: this.burnCount, warn: this.burnWarn,
      waveCount: 0, phase: this.spec.finish === 'satin' ? '丝绒柔光抛' : '布轮镜面抛',
      surfacePhase: 'wheel', uiCov: cov,
      ready: cov >= 0.88, complete: cov >= 0.985, burnish: false
    };
  }

  // ---------------- 精雕花纹 ----------------
  engrave(dt, u, v, active) {
    if (!active || u == null || !this.hasEngrave()) return;
    const { NX, NZ } = this;
    const eg = this.cfg.engrave || { RADIUS: 7.4, RATE: 5.2 };
    const lv = this.upgrades.engraver || 0;
    const rate = eg.RATE * (lv > 0 ? 1.40 : 1.0);
    const R = eg.RADIUS;
    const ci = clamp(u, 0, 1) * (NX - 1);
    const cj = clamp(v, 0, 1) * (NZ - 1);
    const i0 = Math.max(0, Math.floor(ci - 2 * R)), i1 = Math.min(NX - 1, Math.ceil(ci + 2 * R));
    const j0 = Math.max(0, Math.floor(cj - 2 * R)), j1 = Math.min(NZ - 1, Math.ceil(cj + 2 * R));
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const d2 = ((i - ci) * (i - ci) + (j - cj) * (j - cj)) / (R * R);
        if (d2 < 4) {
          const w = Math.exp(-0.5 * d2);
          const k = this.idx(i, j);
          if (this.engraveMask[k] > 0.25) {
            this.engraveMap[k] = Math.min(1, this.engraveMap[k] + rate * dt * w);
          } else if (lv === 0 && d2 < 0.65) {
            this.engraveOver = Math.min(10, this.engraveOver + dt * 0.15);
          }
        }
      }
    }
    this.version++;
  }

  engraveMetrics() {
    const { N } = this;
    const eg = this.cfg.engrave || { TARGET_COV: 0.84 };
    if (!this.hasEngrave()) {
      return { coverage: 1, score: 100, ready: true, complete: true, pattern: 'none' };
    }
    let cnt = 0, sum = 0;
    for (let k = 0; k < N; k++) {
      if (this.engraveMask[k] > 0.25) {
        cnt++;
        sum += this.engraveMap[k];
      }
    }
    const cov = cnt > 0 ? sum / cnt : 1;
    const penalty = Math.min(8, this.engraveOver);
    const score = clamp(100 * cov - penalty, 0, 100);
    return {
      coverage: cov,
      score,
      ready: cov >= eg.TARGET_COV,
      complete: cov >= 0.96,
      pattern: this.spec.pattern
    };
  }

  // ---------------- 汇总 ----------------
  summary() {
    const mm = this.meltMetrics();
    const hm = this.hammerMetrics();
    const em = this.engraveMetrics();
    const pm = this.polishMetrics();
    const w = this.cfg.score.weights;
    let total = (w.melt * mm.score + w.hammer * hm.scoreH + w.flat * hm.scoreFlat + w.polish * pm.score) / 100;
    if (this.jobType === 'refurb') {
      total = pm.score;
    } else if (this.jobType === 'engrave') {
      total = em.score;
    } else if (this.jobType === 'repair') {
      total = (0.35 * hm.scoreH + 0.25 * hm.scoreFlat + 0.40 * pm.score);
    } else if (this.hasEngrave()) {
      total = (0.15 * mm.score + 0.25 * hm.scoreH + 0.15 * hm.scoreFlat + 0.20 * em.score + 0.25 * pm.score);
    }
    return { melt: mm, hammer: hm, engrave: em, polish: pm, total: Math.round(total * 10) / 10 };
  }

  worstStage() {
    const mm = this.meltMetrics();
    const hm = this.hammerMetrics();
    const em = this.engraveMetrics();
    const pm = this.polishMetrics();
    if (this.jobType === 'refurb') return 'polish';
    if (this.jobType === 'engrave') return 'engrave';
    if (this.jobType === 'repair') {
      const parts = [
        ['hammer', 0.35 * (1 - hm.scoreH / 100) + 0.25 * (1 - hm.scoreFlat / 100)],
        ['polish', 0.40 * (1 - pm.score / 100)]
      ];
      parts.sort((a, b) => b[1] - a[1]);
      return parts[0][0];
    }
    const parts = [
      ['melt', 0.15 * (1 - mm.score / 100)],
      ['hammer', (this.hasEngrave() ? 0.25 : 0.30) * (1 - hm.scoreH / 100) + (this.hasEngrave() ? 0.15 : 0.20) * (1 - hm.scoreFlat / 100)],
      ['polish', (this.hasEngrave() ? 0.25 : 0.35) * (1 - pm.score / 100)]
    ];
    if (this.hasEngrave()) parts.push(['engrave', 0.20 * (1 - em.score / 100)]);
    parts.sort((a, b) => b[1] - a[1]);
    return parts[0][0];
  }

  // 根据本次加工过程与损耗，生成三类磨损金料（边角剪料 / 打磨金粉 / 氧化灰渣）
  scrapBreakdown(weight, feed, reworks = 0, failed = false) {
    const r2 = (v) => Math.round(Math.max(0, v) * 100) / 100;
    const jt = this.jobType || 'bespoke';
    const rwExtra = reworks * (jt === 'bespoke' ? weight * 0.02 : 0.12);
    const ashExtra = this.overheatMelt * 0.08 + Math.min(0.25, this.burnCount * 0.04);
    let edge = 0, dust = 0, ash = 0;

    if (jt === 'bespoke') {
      const base = Math.max(0.25, (feed || weight) - weight) + rwExtra;
      edge = base * 0.56;
      dust = base * (this.hasEngrave() ? 0.34 : 0.28) + (this.hasEngrave() ? 0.12 : 0.04);
      ash = base * 0.16 + ashExtra;
      if (failed) {
        // 定制失败：整件废坯回收到磨损池（约 78% 拆解为边角料与灰渣）
        edge += weight * 0.58;
        ash += weight * 0.20;
      }
    } else if (jt === 'repair') {
      edge = 0.16 + rwExtra * 0.6;
      dust = 0.15 + rwExtra * 0.4;
      ash = 0.07 + ashExtra;
    } else if (jt === 'engrave') {
      edge = 0.04;
      dust = 0.26 + rwExtra;
      ash = 0.03;
    } else {
      edge = 0.02;
      dust = 0.18 + rwExtra * 0.5;
      ash = 0.03 + ashExtra * 0.6;
    }
    return { edge: r2(edge), dust: r2(dust), ash: r2(ash) };
  }
}

