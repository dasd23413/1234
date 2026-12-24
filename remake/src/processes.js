// processes.js — 《金匠小铺》V3 八道加工工序（技巧操作，非进度条等待）
// melt 熔金控温 / cast 浇铸 / quench 淬火 / forge 锻打 / shape 塑形 /
// engrave 精雕 / set 镶嵌 / polish 抛光。
// 接口兼容 v2：new ProcessStage(THREE, scene, anchors, audio,
//   {onScore(score,details), onProgress(p,hint), onFeedback(kind)})
//   start(stage, order, jewelry[, ctx]) / update(t,dt) /
//   pointerDown|Move|Up(x,y∈-1..1) / actionDown|Up / dispose()
//   cameraHint / focusPoint。ctx={tolerance:0..0.25, lossMult, design, route}：
//   tolerance 真实扩大各道判定区间，lossMult 放大损耗克数。
// 每道结算 details={stage,defects:[{id,label,severity}],lossGrams,
//   surface,form,patternDepth,note,...工序专属观测值}，且缺陷/表面/形变/
//   纹深同步写到 jewelry.userData 的可视化接口（若存在）。
// 音效仅用 audio.js 已有名字：click/success/fail/hammer/engrave/pour/
//   quench/gemSet + 循环 polish/furnace（全部可选链+try，音频不阻断玩法）。

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const clamp01 = (v) => clamp(v, 0, 1);
const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = (t) => 1 - Math.pow(1 - clamp01(t), 3);
const easeInOut = (t) => { t = clamp01(t); return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; };

export const PROCESS_STAGES = ['melt', 'cast', 'quench', 'forge', 'shape', 'engrave', 'set', 'polish'];

const METAL_COLORS = {
  gold: 0xd8a83c, yellowgold: 0xd8a83c, rose: 0xd99a7c, rosegold: 0xd99a7c,
  silver: 0xc9ccd4, whitegold: 0xe3e5ea, platinum: 0xd6d9de, copper: 0xb87333,
};
const GEM_COLORS = {
  ruby: 0xc1122f, sapphire: 0x1d4fa3, emerald: 0x0e8a52, diamond: 0xeef4ff,
  amethyst: 0x7d3fb0, topaz: 0xe0a51e, aquamarine: 0x54c4c9, opal: 0xdfe8e4,
};
function metalColor(metal) {
  if (typeof metal === 'number') return metal;
  if (typeof metal === 'string') {
    if (/玫瑰/.test(metal)) return METAL_COLORS.rosegold;
    if (/银|白金|铂/.test(metal)) return METAL_COLORS.silver;
    if (/铜/.test(metal)) return METAL_COLORS.copper;
    const k = metal.toLowerCase().replace(/[\s_-]/g, '');
    if (METAL_COLORS[k] != null) return METAL_COLORS[k];
    if (/^#?[0-9a-f]{6}$/i.test(metal)) return parseInt(metal.replace('#', ''), 16);
  }
  return METAL_COLORS.gold;
}
function gemColorOf(gem) {
  if (typeof gem === 'number') return gem;
  if (typeof gem === 'string') {
    if (/红/.test(gem)) return GEM_COLORS.ruby;
    if (/蓝/.test(gem)) return GEM_COLORS.sapphire;
    if (/绿/.test(gem)) return GEM_COLORS.emerald;
    if (/紫/.test(gem)) return GEM_COLORS.amethyst;
    if (/黄/.test(gem)) return GEM_COLORS.topaz;
    const k = gem.toLowerCase().replace(/[\s_-]/g, '');
    if (GEM_COLORS[k] != null) return GEM_COLORS[k];
    if (/^#?[0-9a-f]{6}$/i.test(gem)) return parseInt(gem.replace('#', ''), 16);
  }
  return GEM_COLORS.ruby;
}
// 温度 0..1 -> 黑/暗红/橙/亮黄/发白（玩家靠颜色判火候的核心观测）
function tempColor(THREE, temp) {
  const stops = [
    [0, 0x241c16], [0.3, 0x571306], [0.5, 0xa83208], [0.68, 0xe86a12],
    [0.8, 0xffa62b], [0.9, 0xffcf5e], [1, 0xfff3c4],
  ];
  for (let i = 1; i < stops.length; i++) {
    if (temp <= stops[i][0]) {
      const t = (temp - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]);
      return new THREE.Color(stops[i - 1][1]).lerp(new THREE.Color(stops[i][1]), clamp01(t));
    }
  }
  return new THREE.Color(0xfff3c4);
}

// 内建粒子池（单 Points 环形复用；火花加色、蒸汽普通混合）
class ParticlePool {
  constructor(THREE, parent, capacity, additive, size, opacity) {
    this.THREE = THREE; this.capacity = capacity; this.cursor = 0;
    this.positions = new Float32Array(capacity * 3);
    this.colors = new Float32Array(capacity * 3);
    this.vel = new Float32Array(capacity * 3);
    this.life = new Float32Array(capacity);
    this.maxLife = new Float32Array(capacity);
    this.gravity = new Float32Array(capacity);
    this.baseColor = new Float32Array(capacity * 3);
    for (let i = 0; i < capacity; i++) this.positions[i * 3 + 1] = -999;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    const mat = new THREE.PointsMaterial({
      size: size || 0.035, vertexColors: true, transparent: true,
      opacity: opacity != null ? opacity : 0.95, depthWrite: false, sizeAttenuation: true,
    });
    if (additive && THREE.AdditiveBlending != null) mat.blending = THREE.AdditiveBlending;
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    if (parent) parent.add(this.points);
  }
  spawn(origin, count, opts) {
    const o = opts || {};
    const c = new this.THREE.Color(o.color != null ? o.color : 0xffc860);
    const speed = o.speed != null ? o.speed : 0.9;
    const spread = o.spread != null ? o.spread : 1;
    const dir = o.dir || { x: 0, y: 1, z: 0 };
    const jitter = o.jitter != null ? o.jitter : 0.02;
    for (let n = 0; n < count; n++) {
      const i = this.cursor; this.cursor = (this.cursor + 1) % this.capacity;
      const i3 = i * 3;
      this.positions[i3] = origin.x + (Math.random() - 0.5) * jitter * 2;
      this.positions[i3 + 1] = origin.y + (Math.random() - 0.5) * jitter * 2;
      this.positions[i3 + 2] = origin.z + (Math.random() - 0.5) * jitter * 2;
      const s = speed * (0.35 + Math.random() * 0.85);
      this.vel[i3] = (dir.x + (Math.random() - 0.5) * 2 * spread) * s;
      this.vel[i3 + 1] = (dir.y + (Math.random() - 0.5) * 2 * spread + (o.up || 0)) * s;
      this.vel[i3 + 2] = (dir.z + (Math.random() - 0.5) * 2 * spread) * s;
      const life = (o.life || 0.7) * (0.55 + Math.random() * 0.8);
      this.life[i] = life; this.maxLife[i] = life;
      this.gravity[i] = o.gravity != null ? o.gravity : -2.4;
      const b = 0.75 + Math.random() * 0.45;
      this.baseColor[i3] = c.r * b; this.baseColor[i3 + 1] = c.g * b; this.baseColor[i3 + 2] = c.b * b;
    }
  }
  update(dt) {
    if (!(dt > 0)) return;
    const step = Math.min(dt, 0.1);
    let any = false;
    for (let i = 0; i < this.capacity; i++) {
      if (this.life[i] <= 0) continue;
      any = true; this.life[i] -= dt;
      const i3 = i * 3;
      if (this.life[i] <= 0) {
        this.positions[i3 + 1] = -999;
        this.colors[i3] = this.colors[i3 + 1] = this.colors[i3 + 2] = 0;
        continue;
      }
      this.vel[i3 + 1] += this.gravity[i] * step;
      const drag = Math.max(0, 1 - 1.1 * step);
      this.vel[i3] *= drag; this.vel[i3 + 2] *= drag;
      this.positions[i3] += this.vel[i3] * step;
      this.positions[i3 + 1] += this.vel[i3 + 1] * step;
      this.positions[i3 + 2] += this.vel[i3 + 2] * step;
      const fade = clamp01(this.life[i] / this.maxLife[i]);
      this.colors[i3] = this.baseColor[i3] * fade;
      this.colors[i3 + 1] = this.baseColor[i3 + 1] * fade;
      this.colors[i3 + 2] = this.baseColor[i3 + 2] * fade;
    }
    if (any) {
      const pos = this.points.geometry.attributes.position;
      const col = this.points.geometry.attributes.color;
      if (pos) pos.needsUpdate = true;
      if (col) col.needsUpdate = true;
    }
  }
  dispose() {
    if (this.points.parent) this.points.parent.remove(this.points);
    if (this.points.geometry) this.points.geometry.dispose();
    if (this.points.material) this.points.material.dispose();
  }
}

export class ProcessStage {
  constructor(THREE, scene, anchors, audio, callbacks) {
    this.THREE = THREE; this.scene = scene;
    this.anchors = anchors || {}; this.audio = audio || null;
    this.callbacks = callbacks || {};
    this.stage = null; this.order = null; this.jewelry = null; this.ctx = {};
    this.focusPoint = new THREE.Vector3(0, 1, 0);
    this.cameraHint = 'bench'; this.progress = 0; this.finished = false;
    this._group = null; this._sparks = null; this._steam = null;
    this._state = 'idle'; this._clock = 0; this._stateTime = 0; this._lastT = null;
    this._pointer = { x: 0, y: 0, down: false, vx: 0, vy: 0, speed: 0 };
    this._held = new Set(); this._pressAt = 0; this._pressSource = null;
    this._scoreSent = false; this._lastProgressSent = -1; this._lastHintSent = '';
    this._jewelryHome = null; this._props = {}; this._data = {};
    this._tool = null; this._toolFrom = null; this._toolWork = null;
    this._toolHome = null; this._introT = 1; this._outro = null;
  }

  // ---------------------------------------------------------- 对外接口
  start(stage, order, jewelry, ctx) {
    this.dispose();
    this.stage = stage; this.order = order || {}; this.jewelry = jewelry || null;
    this.ctx = ctx || {};
    this.design = this.ctx.design || this.order.design || {};
    this.tolerance = clamp(this.ctx.tolerance != null ? this.ctx.tolerance : 0, 0, 0.25);
    this.lossMult = Math.max(0, this.ctx.lossMult != null ? this.ctx.lossMult : 1);
    this.finished = false; this._scoreSent = false; this.progress = 0;
    this._clock = 0; this._stateTime = 0; this._lastT = null;
    this._held.clear(); this._pointer.down = false;
    this._lastProgressSent = -1; this._lastHintSent = '';
    this._props = {}; this._data = {}; this._tool = null; this._outro = null; this._introT = 0;

    const THREE = this.THREE;
    this._group = new THREE.Group();
    this._group.name = 'process-' + stage;
    if (this.scene) this.scene.add(this._group);
    this._sparks = new ParticlePool(THREE, this._group, 800, true, 0.04, 0.95);
    this._steam = new ParticlePool(THREE, this._group, 600, false, 0.1, 0.34);
    if (this.jewelry) {
      this._jewelryHome = {
        pos: this.jewelry.position.clone(),
        rot: this.jewelry.rotation.clone ? this.jewelry.rotation.clone() : null,
        scale: this.jewelry.scale.clone(),
      };
    }
    const builders = {
      melt: '_buildMelt', cast: '_buildCast', quench: '_buildQuench',
      forge: '_buildForge', shape: '_buildShape', engrave: '_buildEngrave',
      set: '_buildSet', polish: '_buildPolish',
    };
    if (builders[stage]) this[builders[stage]]();
    else {
      this.cameraHint = 'bench';
      this.focusPoint.copy(this._anchor('benchTop'));
      this._complete(0.5, { note: 'unknown-stage', surface: 0.5, form: 0.5 });
    }
    return this;
  }

  pointerDown(x, y) {
    this._pointer.x = clamp(x || 0, -1, 1); this._pointer.y = clamp(y || 0, -1, 1);
    this._pointer.down = true; this._pointer.speed = 0;
    this._press('pointer');
  }
  pointerMove(x, y) {
    const nx = clamp(x || 0, -1, 1), ny = clamp(y || 0, -1, 1);
    const dx = nx - this._pointer.x, dy = ny - this._pointer.y;
    this._pointer.x = nx; this._pointer.y = ny;
    // 拖动距离累积，update 里换算成归一化坐标/秒（雕刻深度判定）
    this._pointer.vx = dx; this._pointer.vy = dy;
    this._pointer.distAcc = (this._pointer.distAcc || 0) + Math.hypot(dx, dy);
    if (this.finished || this._outro) return;
    if (this.stage === 'engrave' && this._pointer.down) this._engraveTrace();
    if (this.stage === 'polish') this._data.dragDX = (this._data.dragDX || 0) + Math.abs(dx);
    if (this.stage === 'shape' && this._pointer.down) this._shapeDrag();
    if (this.stage === 'set' && this._pointer.down) this._setDrag();
  }
  pointerUp() { this._pointer.down = false; this._release('pointer'); }
  actionDown() { this._press('action'); }
  actionUp() { this._release('action'); }

  update(t, dt) {
    let step = dt;
    if (step == null || !(step >= 0)) {
      step = (t != null && this._lastT != null) ? Math.max(0, t - this._lastT) : 0.016;
    }
    if (t != null) this._lastT = t;
    step = clamp(step, 0, 2);
    if (!this._group) return;
    this._clock += step; this._stateTime += step;
    if (step > 0.0001) {
      // 0.25s 滑动窗口拖速：稀疏/密集 pointermove 事件都得到真实速度
      const hist = this._pointer.speedHist || (this._pointer.speedHist = []);
      hist.push([this._pointer.distAcc || 0, step]);
      this._pointer.distAcc = 0;
      let distSum = 0, timeSum = 0;
      for (let i = hist.length - 1; i >= 0 && timeSum < 0.25; i--) {
        distSum += hist[i][0]; timeSum += hist[i][1];
      }
      while (hist.length > 40) hist.shift();
      this._pointer.speed = timeSum > 0 ? Math.min(3, distSum / timeSum) : 0;
    }

    if (this._outro) {
      // 工具放回工具墙/台面后才发分（衔接动画，0.38s）
      this._outro.t += step / 0.38;
      if (this._tool && this._toolHome) {
        const k = easeInOut(this._outro.t);
        this._tool.position.lerpVectors(this._outro.from, this._toolHome, k);
        this._tool.position.y += Math.sin(clamp01(this._outro.t) * Math.PI) * 0.35;
      }
      if (this._outro.t >= 1) {
        const o = this._outro; this._outro = null;
        this._finishNow(o.score, o.details);
      }
    } else {
      const updaters = {
        melt: '_updateMelt', cast: '_updateCast', quench: '_updateQuench',
        forge: '_updateForge', shape: '_updateShape', engrave: '_updateEngrave',
        set: '_updateSet', polish: '_updatePolish',
      };
      if (updaters[this.stage]) this[updaters[this.stage]](step);
      // 工具飞入：前 0.45s 覆盖工具位置（工序动画随后接管）
      if (this._tool && this._introT < 1) {
        this._introT = clamp01(this._introT + step / 0.45);
        const k = easeInOut(this._introT);
        this._tool.position.lerpVectors(this._toolFrom, this._toolWork, k);
        this._tool.position.y += Math.sin(k * Math.PI) * 0.3;
      }
    }
    if (this._sparks) this._sparks.update(step);
    if (this._steam) this._steam.update(step);
  }

  dispose() {
    this._stopLoops();
    if (this._sparks) { this._sparks.dispose(); this._sparks = null; }
    if (this._steam) { this._steam.dispose(); this._steam = null; }
    if (this._group) {
      if (this._group.parent) this._group.parent.remove(this._group);
      this._group.traverse((obj) => {
        if (obj.geometry && obj.geometry.dispose) obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : (obj.material ? [obj.material] : []);
        for (const m of mats) if (m.dispose) m.dispose();
      });
      this._group = null;
    }
    if (this.jewelry && this._jewelryHome) {
      this.jewelry.position.copy(this._jewelryHome.pos);
      if (this._jewelryHome.rot && this.jewelry.rotation.copy) this.jewelry.rotation.copy(this._jewelryHome.rot);
      this.jewelry.scale.copy(this._jewelryHome.scale);
    }
    this._jewelryHome = null; this._held.clear(); this._pointer.down = false;
    this._state = 'idle'; this._props = {}; this._tool = null; this._outro = null;
  }

  // ---------------------------------------------------------- 通用工具
  _anchor(name) {
    const a = this.anchors[name]; const THREE = this.THREE;
    if (!a) return new THREE.Vector3(0, 1, 0);
    if (a.isVector3 || (typeof a.x === 'number' && typeof a.clone === 'function' && !a.getWorldPosition)) return a.clone();
    if (a.getWorldPosition) return a.getWorldPosition(new THREE.Vector3());
    return new THREE.Vector3(a.x || 0, a.y || 0, a.z || 0);
  }
  _mat(color, opts) {
    const o = opts || {};
    return new this.THREE.MeshStandardMaterial({
      color, roughness: o.roughness != null ? o.roughness : 0.55,
      metalness: o.metalness != null ? o.metalness : 0.1,
      emissive: o.emissive != null ? o.emissive : 0x000000,
      emissiveIntensity: o.emissiveIntensity != null ? o.emissiveIntensity : 1,
      transparent: !!o.transparent, opacity: o.opacity != null ? o.opacity : 1,
      flatShading: !!o.flatShading,
    });
  }
  _mesh(geo, mat, x, y, z, parent) {
    const m = new this.THREE.Mesh(geo, mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = true; m.receiveShadow = true;
    (parent || this._group).add(m);
    return m;
  }
  _box(w, h, d, mat, x, y, z, parent) { return this._mesh(new this.THREE.BoxGeometry(w, h, d), mat, x, y, z, parent); }
  _cyl(rt, rb, h, mat, x, y, z, parent, seg) {
    return this._mesh(new this.THREE.CylinderGeometry(rt, rb, h, seg || 28), mat, x, y, z, parent);
  }
  _sphere(r, mat, x, y, z, parent) { return this._mesh(new this.THREE.SphereGeometry(r, 24, 18), mat, x, y, z, parent); }
  _light(color, intensity, distance, pos) {
    if (!this.THREE.PointLight) return null;
    const l = new this.THREE.PointLight(color, intensity, distance || 4, 1.8);
    l.position.copy(pos); this._group.add(l); return l;
  }
  _play(name, opts) { if (this.audio && this.audio.play) { try { this.audio.play(name, opts); } catch (e) { /* 静默 */ } } }
  _startLoop(name) { if (this.audio && this.audio.startLoop) { try { this.audio.startLoop(name); } catch (e) { /* 静默 */ } } }
  _stopLoop(name) { if (this.audio && this.audio.stopLoop) { try { this.audio.stopLoop(name); } catch (e) { /* 静默 */ } } }
  _stopLoops() { this._stopLoop('polish'); this._stopLoop('furnace'); }
  _reportProgress(p, hint) {
    this.progress = clamp01(p);
    if (Math.abs(this.progress - this._lastProgressSent) < 0.002 && hint === this._lastHintSent) return;
    this._lastProgressSent = this.progress; this._lastHintSent = hint;
    if (this.callbacks.onProgress) { try { this.callbacks.onProgress(this.progress, hint); } catch (e) { /* 静默 */ } }
  }
  _feedback(kind) {
    if (this.callbacks.onFeedback) { try { this.callbacks.onFeedback(kind); } catch (e) { /* 静默 */ } }
  }
  _setState(state) { this._state = state; this._stateTime = 0; }
  _placeJewelry(pos, rotY) {
    if (!this.jewelry) return;
    this.jewelry.position.copy(pos);
    if (rotY != null) this.jewelry.rotation.y = rotY;
  }
  _makeBlank(pos, kind) {
    const mat = this._mat(metalColor(this.order.metal), { roughness: 0.35, metalness: 0.9 });
    let blank;
    if (kind === 'disc') blank = this._cyl(0.34, 0.34, 0.07, mat, pos.x, pos.y, pos.z);
    else {
      blank = this._mesh(new this.THREE.TorusGeometry(0.3, 0.085, 18, 40), mat, pos.x, pos.y, pos.z);
      blank.rotation.x = Math.PI / 2;
    }
    return blank;
  }
  // 工具衔接：登记工具组，开始从工具墙飞入、结束放回
  _registerTool(obj, workPos) {
    this._tool = obj;
    this._toolWork = workPos.clone();
    const wall = this._anchor('toolWall');
    // 工具墙太远/与工位重合时退到台面侧上方，保证飞入可见但不穿场
    this._toolHome = wall.distanceTo(workPos) > 0.6
      ? wall.clone().add(new this.THREE.Vector3(0, -0.25, 0.55))
      : workPos.clone().add(new this.THREE.Vector3(-0.9, 0.75, 0.35));
    this._toolFrom = this._toolHome.clone();
    obj.position.copy(this._toolFrom);
    this._introT = 0;
  }
  _defect(id, label, severity) {
    return { id, label, severity: Math.round(clamp01(severity) * 1000) / 1000 };
  }
  // 统一结算：补齐 details 契约、损耗放大、缺陷/表面/形变同步模型、工具放回
  _complete(score, raw) {
    if (this._scoreSent || this._outro) return;
    const r = raw || {};
    const details = Object.assign({}, r, {
      stage: this.stage,
      defects: Array.isArray(r.defects) ? r.defects : [],
      lossGrams: Math.round(Math.max(0, (r.lossGrams || 0) * this.lossMult) * 1000) / 1000,
      surface: clamp01(r.surface != null ? r.surface : score),
      form: clamp01(r.form != null ? r.form : score),
      patternDepth: clamp01(r.patternDepth != null ? r.patternDepth : 0),
      note: r.note || '',
      tolerance: this.tolerance,
    });
    // 同步到工件模型：缺陷可视化 / 表面 / 形变 / 纹深（接口存在才调）
    const u = this.jewelry && this.jewelry.userData;
    if (u) {
      try { if (details.defects.length && u.setDefects) u.setDefects(details.defects); } catch (e) { /* 静默 */ }
      try { if (u.setSurface) u.setSurface(details.surface); } catch (e) { /* 静默 */ }
      try { if (r.form != null && u.setFormProgress) u.setFormProgress(details.form); } catch (e) { /* 静默 */ }
      try { if (r.patternDepth != null && u.setPatternDepth) u.setPatternDepth(details.patternDepth); } catch (e) { /* 静默 */ }
    }
    this._state = 'done';
    this._stopLoops();
    if (this._tool && this._group) {
      this._outro = {
        t: 0, score: clamp01(score), details,
        from: this._tool.position.clone(),
      };
    } else this._finishNow(clamp01(score), details);
  }
  _finishNow(score, details) {
    if (this._scoreSent) return;
    this._scoreSent = true; this.finished = true; this._state = 'done';
    this._stopLoops();
    this._reportProgress(1, '完成');
    if (this.callbacks.onScore) {
      try { this.callbacks.onScore(clamp01(score), details); } catch (e) { /* 静默 */ }
    }
  }
  // 区间评分：区间内近满分，区间外按距离衰减；tolerance 扩大区间
  _bandScore(v, lo, hi, falloff) {
    const t = this.tolerance;
    const L = lo - t * 0.5, H = hi + t * 0.5;
    if (v >= L && v <= H) {
      const mid = (lo + hi) / 2, half = Math.max(0.001, (hi - lo) / 2);
      return clamp01(1 - Math.abs(v - mid) / half * 0.1);
    }
    const dist = v < L ? L - v : v - H;
    return clamp01(1 - 0.1 - dist / (falloff || 0.35) * 0.9);
  }

  _press(source) {
    if (this.finished || this._outro || !this._group) return;
    const wasHeld = this._held.size > 0;
    this._held.add(source);
    if (!wasHeld) { this._pressAt = this._clock; this._pressSource = source; }
    if (this.audio && this.audio.resume) { try { this.audio.resume(); } catch (e) { /* 静默 */ } }
    if (wasHeld) return;
    switch (this.stage) {
      case 'melt': if (this._state === 'heat') this._data.heating = true; break;
      case 'cast': this._castPress(); break;
      case 'quench': this._quenchPress(); break;
      case 'forge': this._forgePress(); break;
      case 'shape': this._shapePress(source); break;
      case 'engrave':
        if (source === 'action') this._engraveFinish(false);
        else this._engraveTrace();
        break;
      case 'set': this._setGrab(); break;
      case 'polish':
        if (this._state === 'polish') { this._data.contact = true; this._startLoop('polish'); }
        break;
      default: break;
    }
  }
  _release(source) {
    const wasHeld = this._held.size > 0;
    this._held.delete(source);
    if (this.finished || this._outro || !wasHeld || this._held.size > 0) return;
    const heldFor = this._clock - this._pressAt;
    switch (this.stage) {
      case 'melt': if (this._state === 'heat' && this._data.heating) this._meltRelease(); break;
      case 'cast': this._castRelease(); break;
      case 'quench': this._quenchRelease(heldFor); break;
      case 'forge': this._forgeRelease(heldFor); break;
      case 'shape': this._shapeRelease(heldFor, source); break;
      case 'set': this._setRelease(); break;
      case 'polish': this._data.contact = false; this._stopLoop('polish'); break;
      default: break;
    }
  }

  // ==================================================================
  // 1) melt 熔金控温：观察金属颜色（暗红→橙→亮黄→发白）+ 火花密度，
  //    决策何时松开。过热=氧化损耗+表面缺陷；过低=未熔透夹渣。
  //    目标区间由 design.meltTarget / design.tempTarget 决定，默认 72–88%。
  // ==================================================================
  _buildMelt() {
    const THREE = this.THREE;
    const furnace = this._anchor('furnace');
    this.cameraHint = 'furnace';
    const cruciblePos = furnace.clone(); cruciblePos.y += 0.55;
    this.focusPoint.copy(cruciblePos);
    const darkIron = this._mat(0x2e2a28, { roughness: 0.85, metalness: 0.4 });
    const ceramic = this._mat(0x4a3a30, { roughness: 0.95 });
    this._cyl(0.42, 0.5, 0.16, darkIron, furnace.x, furnace.y + 0.08, furnace.z);
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xff7a26, transparent: true, opacity: 0.75, depthWrite: false });
    if (THREE.AdditiveBlending != null) flameMat.blending = THREE.AdditiveBlending;
    const flame = this._mesh(new THREE.ConeGeometry(0.34, 0.62, 24), flameMat, furnace.x, furnace.y + 0.42, furnace.z);
    flame.castShadow = false;
    const flameCore = this._mesh(new THREE.ConeGeometry(0.19, 0.44, 20),
      new THREE.MeshBasicMaterial({ color: 0xffc84d, transparent: true, opacity: 0.85, depthWrite: false }),
      furnace.x, furnace.y + 0.38, furnace.z);
    flameCore.castShadow = false;

    const crucible = new THREE.Group();
    this._group.add(crucible);
    this._cyl(0.26, 0.17, 0.36, ceramic, 0, -0.18, 0, crucible);
    this._mesh(new THREE.TorusGeometry(0.26, 0.028, 12, 32), darkIron, 0, 0, 0, crucible).rotation.x = Math.PI / 2;
    const handle = this._cyl(0.025, 0.025, 0.85, darkIron, -0.62, 0.1, 0, crucible);
    handle.rotation.z = Math.PI / 2 - 0.18;
    const metalMat = this._mat(0x241c16, { roughness: 0.45, metalness: 0.6, emissiveIntensity: 1 });
    const metal = this._cyl(0.215, 0.19, 0.1, metalMat, 0, -0.05, 0, crucible);
    const chunkMat = this._mat(metalColor(this.order.metal), { roughness: 0.4, metalness: 0.9 });
    const chunks = new THREE.Group(); crucible.add(chunks);
    [[-0.09, 0.02, 0.03], [0.08, 0.03, -0.05], [0, 0.07, 0.08]].forEach((p) => {
      const c = this._box(0.13, 0.09, 0.11, chunkMat, p[0], p[1], p[2], chunks);
      c.rotation.set(Math.random(), Math.random(), Math.random());
    });
    // 目标温度指示环：进入区间变绿（颜色仍是主观测，环是辅助）
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.8, depthWrite: false });
    const ring = this._mesh(new THREE.TorusGeometry(0.36, 0.014, 10, 48), ringMat,
      cruciblePos.x, cruciblePos.y + 0.16, cruciblePos.z);
    ring.rotation.x = Math.PI / 2; ring.castShadow = false;
    const light = this._light(0xff8c3a, 0.4, 5, cruciblePos.clone().add(new THREE.Vector3(0, 0.3, 0.3)));

    const target = this.design.meltTarget || this.design.tempTarget || [0.72, 0.88];
    this._props = { crucible, metal, metalMat, chunks, flame, flameCore, ring, ringMat, light, cruciblePos };
    this._data = {
      temp: 0.06, heating: false, everHeated: false, sparkAcc: 0, heatAcc: 0,
      lo: clamp01(target[0] != null ? target[0] : 0.72),
      hi: clamp01(target[1] != null ? target[1] : 0.88),
    };
    if (this._data.hi <= this._data.lo) { this._data.lo = 0.72; this._data.hi = 0.88; }
    this._registerTool(crucible, cruciblePos);
    this._setState('heat');
    this._startLoop('furnace');
    this._reportProgress(this._data.temp, '按住升温，看金属颜色：橙黄最亮时松开');
  }
  _meltRelease() {
    const d = this._data;
    d.heating = false;
    if (!d.everHeated || d.temp < 0.1) {
      this._reportProgress(d.temp, '还没烧热，按住继续升温');
      return;
    }
    const t = d.temp, tol = this.tolerance;
    const score = this._bandScore(t, d.lo, d.hi, 0.28);
    const defects = [];
    let loss = 0.02, note;
    if (t > d.hi + tol * 0.5) {
      const over = clamp01((t - d.hi) / 0.12);
      defects.push(this._defect('overheat-oxidation', '过热氧化（表面发暗、损耗增加）', 0.25 + over * 0.65));
      loss += 0.15 + over * 0.85;
      note = `温度冲到 ${Math.round(t * 100)}%，过热氧化，贵金属烧损`;
    } else if (t < d.lo - tol * 0.5) {
      const under = clamp01((d.lo - t) / 0.45);
      defects.push(this._defect('unmelted-inclusion', '未熔透夹渣（流动性不足）', 0.2 + under * 0.6));
      loss += under * 0.2;
      note = `温度只有 ${Math.round(t * 100)}%，未熔透就停火，夹渣`;
    } else note = `温度 ${Math.round(t * 100)}% 正落在目标区间，熔液干净透亮`;
    this._play(t > 0.95 ? 'fail' : 'success', { volume: 0.55 });
    this._complete(score, {
      defects, lossGrams: loss, note,
      surface: clamp01(1 - (defects[0] ? defects[0].severity * 0.7 : 0)),
      form: score, temp01: t, temperature: Math.round(400 + t * 900),
    });
  }
  _updateMelt(dt) {
    const d = this._data, p = this._props;
    if (this._state !== 'heat') return;
    const flicker = 0.85 + Math.sin(this._clock * 23) * 0.08 + Math.sin(this._clock * 41) * 0.07;
    if (d.heating && this._held.size > 0) {
      // 升温先快后慢但高温段仍窜升：越接近发白越要果断松手（技巧点）
      d.temp = clamp01(d.temp + dt * (0.13 + d.temp * 0.14));
      d.everHeated = true;
      if (d.temp >= 1) { this._meltRelease(); return; } // 烧到发白自动停火结算
    } else d.temp = clamp01(d.temp - dt * 0.03);
    const col = tempColor(this.THREE, d.temp);
    p.metalMat.color.copy(col); p.metalMat.emissive.copy(col);
    p.metalMat.emissiveIntensity = d.temp * d.temp * 2.4;
    const melt01 = clamp01((d.temp - 0.35) / 0.45);
    p.chunks.scale.setScalar(Math.max(0.01, 1 - melt01));
    p.chunks.position.y = -0.06 * melt01;
    p.metal.position.y = -0.05 + melt01 * 0.035;
    const fs = (d.heating ? 1.3 : 0.8) * flicker * (0.7 + d.temp * 0.5);
    p.flame.scale.set(1, fs, 1); p.flameCore.scale.set(1, fs * 0.95, 1);
    if (p.light) p.light.intensity = 0.4 + d.temp * 2.6 * flicker;
    const inBand = d.temp >= d.lo - this.tolerance * 0.5 && d.temp <= d.hi + this.tolerance * 0.5;
    p.ringMat.color.setHex(inBand ? 0x9dff8a : d.temp > d.hi ? 0xff6a4a : 0xffd98a);
    p.ring.scale.setScalar(1 + Math.sin(this._clock * 4) * 0.03);
    if (d.temp > 0.5) { // 火花/热浪：温度越高越密，过热肉眼可见
      d.sparkAcc += dt * (d.temp - 0.45) * 60;
      while (d.sparkAcc >= 1) {
        d.sparkAcc -= 1;
        const pos = p.crucible.position.clone(); pos.y += 0.05;
        this._sparks.spawn(pos, 1, {
          color: d.temp > 0.9 ? 0xfff0b0 : 0xffa63e, speed: 0.55, spread: 0.5,
          up: 0.8, gravity: -0.5, life: 0.8, jitter: 0.14,
        });
      }
      d.heatAcc += dt * 6;
      while (d.heatAcc >= 1) {
        d.heatAcc -= 1;
        const pos = p.crucible.position.clone(); pos.y += 0.1;
        this._steam.spawn(pos, 1, {
          color: 0xe8d8c8, speed: 0.25, spread: 0.5, up: 1.2, gravity: 0.6, life: 1.1, jitter: 0.16,
        });
      }
    }
    const hint = d.temp < d.lo - 0.18 ? '按住升温，金属由暗红转橙…'
      : d.temp < d.lo ? '接近火候，盯紧颜色…'
      : inBand ? '橙黄透亮——就是现在，松开！'
      : '发白过热了，立刻松开！';
    this._reportProgress(d.temp, hint);
  }

  // ==================================================================
  // 2) cast 浇铸：按住倾倒，指针左右控流速（左细右粗）。
  //    观察金液流柱粗细/飞溅/模具填充与冷却变色；流速过快飞溅损耗，
  //    过慢或中断=冷隔/浇铸不完整。金属在冷却，拖太久流不动。
  // ==================================================================
  _buildCast() {
    const THREE = this.THREE;
    const moldAnchor = this.anchors.moldTable ? this._anchor('moldTable') : this._anchor('furnace');
    this.cameraHint = 'furnace';
    const moldPos = moldAnchor.clone(); moldPos.y += 0.14;
    const cruciblePos = moldPos.clone().add(new THREE.Vector3(-0.55, 0.85, 0.15));
    this.focusPoint.copy(moldPos).lerp(cruciblePos, 0.4);
    const darkIron = this._mat(0x2e2a28, { roughness: 0.85, metalness: 0.4 });
    const ceramic = this._mat(0x4a3a30, { roughness: 0.95 });
    // 模具（形状由设计决定：profile 影响型腔轮廓）
    const profile = String(this.design.profile || 'classic');
    const mold = new THREE.Group(); mold.position.copy(moldPos); this._group.add(mold);
    this._box(0.72, 0.2, 0.5, darkIron, 0, 0, 0, mold);
    this._box(0.56, 0.06, 0.36, this._mat(0x17130f, { roughness: 1 }), 0, 0.1, 0, mold);
    const castMat = this._mat(metalColor(this.order.metal), {
      roughness: 0.3, metalness: 0.9, emissive: 0xff8c2a, emissiveIntensity: 0,
    });
    let castPiece;
    if (/slim|细/.test(profile)) castPiece = this._box(0.5, 0.08, 0.16, castMat, 0, 0.13, 0, mold);
    else if (/bold|宽|dome|圆/.test(profile)) {
      castPiece = this._cyl(0.24, 0.26, 0.09, castMat, 0, 0.13, 0, mold);
    } else castPiece = this._box(0.5, 0.09, 0.3, castMat, 0, 0.13, 0, mold);
    castPiece.scale.y = 0.02; castPiece.visible = false;
    // 浇口漏斗
    const funnel = this._mesh(new THREE.ConeGeometry(0.13, 0.16, 24, 1, true), darkIron, 0, 0.24, 0, mold);
    funnel.rotation.x = Math.PI;
    // 坩埚（工具，倾角随流速）
    const crucible = new THREE.Group(); this._group.add(crucible);
    this._cyl(0.24, 0.16, 0.34, ceramic, 0, -0.16, 0, crucible);
    const meltMat = this._mat(0xffa62b, { roughness: 0.35, metalness: 0.5, emissive: 0xff8c2a, emissiveIntensity: 1.6 });
    this._cyl(0.2, 0.18, 0.09, meltMat, 0, -0.04, 0, crucible);
    const handle = this._cyl(0.024, 0.024, 0.8, darkIron, -0.58, 0.08, 0, crucible);
    handle.rotation.z = Math.PI / 2 - 0.18;
    // 金液流柱（粗细=流速，连续可见）
    const streamMat = new THREE.MeshBasicMaterial({ color: 0xffb03a, transparent: true, opacity: 0.95 });
    const stream = this._cyl(0.02, 0.028, 1, streamMat, moldPos.x, moldPos.y + 0.5, moldPos.z);
    stream.castShadow = false; stream.visible = false;
    const light = this._light(0xff9a3a, 1.4, 5, cruciblePos.clone().add(new THREE.Vector3(0, 0.2, 0.4)));

    this._props = { crucible, meltMat, mold, castPiece, castMat, stream, streamMat, light, moldPos, cruciblePos };
    this._data = {
      fill: 0, pouring: false, flow: 0, temp: 0.85, splashLoss: 0,
      slowTime: 0, pauseTime: 0, interruptions: 0, everPoured: false,
      steamAcc: 0, timeout: 24, soundAt: -9,
    };
    this._registerTool(crucible, cruciblePos);
    this._setState('cast');
    this._reportProgress(0, '按住倾倒，指针左右控流速：流柱适中不断流');
  }
  _castPress() {
    const d = this._data;
    if (this._state !== 'cast') return;
    if (d.everPoured && d.fill > 0.02 && d.fill < 0.98) {
      d.interruptions += 1; // 中断续浇=冷隔风险（代价在结算）
    }
    d.pouring = true; d.everPoured = true;
    this._play('pour');
  }
  _castRelease() { this._data.pouring = false; }
  _castFinish() {
    const d = this._data, tol = this.tolerance;
    const defects = [];
    let loss = 0.02 + d.splashLoss;
    if (d.splashLoss > 0.12) {
      defects.push(this._defect('splash-loss', '浇铸飞溅损耗（流速过快）',
        clamp01(0.2 + d.splashLoss * 0.8)));
    }
    const incomplete = clamp01(1 - d.fill);
    if (incomplete > 0.04) {
      defects.push(this._defect('incomplete-cast', '浇铸不完整（型腔未填满）',
        clamp01(0.3 + incomplete * 0.9)));
      loss += incomplete * 0.3;
    }
    const coldShut = clamp01(d.slowTime * 0.16 + d.interruptions * 0.22 + d.pauseTime * 0.1 - tol * 0.8);
    if (coldShut > 0.18) {
      defects.push(this._defect('cold-shut', '冷隔纹（流速过慢/中断续浇）', coldShut));
    }
    const maxSev = defects.reduce((a, x) => Math.max(a, x.severity), 0);
    const score = clamp01(d.fill * 0.55 + (1 - coldShut) * 0.27 +
      clamp01(1 - d.splashLoss * 0.9) * 0.18 - maxSev * 0.12);
    const note = defects.length
      ? `填充 ${Math.round(d.fill * 100)}%，中断 ${d.interruptions} 次，飞溅损耗 ${d.splashLoss.toFixed(2)}g`
      : `一气呵成填满型腔，流柱稳定，几乎零飞溅`;
    this._play(score > 0.75 ? 'success' : 'fail', { volume: 0.55 });
    this._complete(score, {
      defects, lossGrams: loss, note, fill: d.fill,
      surface: clamp01(1 - coldShut * 0.6 - incomplete * 0.4),
      form: clamp01(d.fill - coldShut * 0.25),
    });
  }
  _updateCast(dt) {
    const d = this._data, p = this._props;
    if (this._state !== 'cast') return;
    // 金属持续冷却：拖延/中断让流动性下降（填充速率随温度衰减）
    d.temp = clamp01(d.temp - dt * 0.016);
    const fluidity = clamp01((d.temp - 0.25) / 0.5);
    const col = tempColor(this.THREE, 0.35 + d.temp * 0.55);
    p.meltMat.color.copy(col); p.meltMat.emissive.copy(col);
    p.meltMat.emissiveIntensity = 0.4 + d.temp * 1.5;
    // 流速目标：指针 x -1..1 -> 0.05..1.35；action 按住=中速 0.6
    const targetFlow = d.pouring
      ? (this._pressSource === 'action' && !this._pointer.down ? 0.6 : lerp(0.05, 1.35, (this._pointer.x + 1) / 2))
      : 0;
    d.flow = lerp(d.flow, targetFlow, clamp01(dt * 6)); // 倾角变化有惯性，要提前收
    const tol = this.tolerance;
    const flowLo = 0.42 - tol * 0.5, flowHi = 0.78 + tol * 0.5;
    if (d.pouring && d.flow > 0.03) {
      d.fill = clamp01(d.fill + dt * d.flow * 0.34 * (0.35 + fluidity * 0.85));
      if (d.flow > flowHi) { // 过快：飞溅损耗真实累积
        const excess = d.flow - flowHi;
        d.splashLoss += dt * excess * 0.55;
        const hit = p.moldPos.clone(); hit.y += 0.22;
        this._sparks.spawn(hit, Math.ceil(excess * 14), {
          color: 0xffc860, speed: 1.3, spread: 1.2, up: 0.7, gravity: -3, life: 0.55,
        });
        this._feedback('shake');
      }
      if (d.flow < flowLo) d.slowTime += dt; // 过慢：冷隔累积
      if (this._clock - d.soundAt > 1.1) { d.soundAt = this._clock; this._play('pour', { volume: 0.7 }); }
    } else if (d.everPoured && d.fill > 0.02 && d.fill < 0.98) {
      d.pauseTime += dt; // 中断期间型腔表面冷却
    }
    // 视觉：坩埚倾角/流柱粗细/填充高度/冷却变色全部同步真实状态
    p.crucible.rotation.z = -d.flow * 1.25;
    const pouringVis = d.flow > 0.05;
    p.stream.visible = pouringVis;
    if (pouringVis) {
      const topY = p.moldPos.y + 0.78, botY = p.moldPos.y + 0.2;
      p.stream.position.set(p.moldPos.x, (topY + botY) / 2, p.moldPos.z);
      const thick = 0.5 + d.flow * 1.5 + Math.sin(this._clock * 30) * 0.08;
      p.stream.scale.set(thick, topY - botY, thick);
      p.streamMat.color.copy(tempColor(this.THREE, 0.55 + d.temp * 0.4));
      const hit = p.moldPos.clone(); hit.y += 0.2;
      this._sparks.spawn(hit, 1, { color: 0xffc860, speed: 0.6, spread: 1, up: 0.4, gravity: -2.6, life: 0.45 });
      d.steamAcc += dt * 14;
      while (d.steamAcc >= 1) {
        d.steamAcc -= 1;
        this._steam.spawn(hit, 1, { color: 0xd8dde2, speed: 0.3, spread: 0.6, up: 1.1, gravity: 0.55, life: 1.2, jitter: 0.14 });
      }
    }
    p.castPiece.visible = d.fill > 0.01;
    p.castPiece.scale.y = 0.02 + d.fill * 0.98;
    const castCol = tempColor(this.THREE, clamp01(d.temp - d.fill * 0.25));
    p.castMat.emissive.copy(castCol);
    p.castMat.emissiveIntensity = clamp01(d.temp - 0.2) * 1.5;
    if (p.light) p.light.intensity = 0.7 + d.temp * 1.3;
    const hint = !d.everPoured ? '按住倾倒，指针左右控流速：流柱适中不断流'
      : !d.pouring ? '中断了！型腔在冷却，尽快续浇（冷隔风险）'
      : d.flow > flowHi ? '流太快，在飞溅！指针左移收流'
      : d.flow < flowLo ? '流太慢会冷隔，指针右移加大'
      : '流柱稳定，保持这个角度…';
    this._reportProgress(d.fill, hint);
    if (d.fill >= 1 || this._clock > d.timeout || (d.everPoured && fluidity <= 0.02)) {
      d.pouring = false; p.stream.visible = false;
      this._castFinish();
    }
  }

  // ==================================================================
  // 3) quench 淬火：工件温度沿曲线下降（颜色可见），在正确窗口选冷却方式：
  //    点按=水淬 / 长按(≥0.35s)=油淬 / 不操作=空冷。方式与时机错=裂纹/硬度不足。
  //    目标方式由 design.quenchMethod 决定（缺省按金属推断），hint 明示。
  // ==================================================================
  _buildQuench() {
    const THREE = this.THREE;
    const bench = this._anchor('benchTop');
    this.cameraHint = 'closeup';
    const bathPos = bench.clone(); bathPos.x += 0.55; bathPos.y += 0.05;
    const workPos = bench.clone(); workPos.x -= 0.35; workPos.y += 0.55;
    this.focusPoint.copy(workPos).lerp(bathPos, 0.4);
    const steel = this._mat(0x9aa2ac, { roughness: 0.32, metalness: 0.92 });
    const darkSteel = this._mat(0x33383f, { roughness: 0.5, metalness: 0.85 });
    // 淬火槽：水/油双格
    this._box(0.95, 0.34, 0.5, darkSteel, bathPos.x, bathPos.y + 0.1, bathPos.z);
    const water = this._box(0.4, 0.05, 0.4,
      this._mat(0x2f6fd0, { roughness: 0.15, transparent: true, opacity: 0.85 }),
      bathPos.x - 0.23, bathPos.y + 0.28, bathPos.z);
    const oil = this._box(0.4, 0.05, 0.4,
      this._mat(0x6e4a12, { roughness: 0.2, transparent: true, opacity: 0.92 }),
      bathPos.x + 0.23, bathPos.y + 0.28, bathPos.z);
    // 工具：长钳夹着热工件（工件颜色=温度计）
    const tongs = new THREE.Group(); this._group.add(tongs);
    [-1, 1].forEach((s) => {
      const arm = this._box(0.035, 0.035, 0.95, steel, s * 0.055, 0, -0.32, tongs);
      arm.rotation.y = s * 0.05;
    });
    this._sphere(0.045, darkSteel, 0, 0, 0.12, tongs);
    const pieceMat = this._mat(0xffa62b, { roughness: 0.4, metalness: 0.8, emissive: 0xff8c2a, emissiveIntensity: 1.8 });
    const piece = this._mesh(new THREE.TorusGeometry(0.19, 0.06, 16, 36), pieceMat, 0, -0.05, 0.34, tongs);
    piece.rotation.x = Math.PI / 2.4;
    const light = this._light(0xff9a3a, 1.6, 4, workPos.clone().add(new THREE.Vector3(0, 0.4, 0.5)));

    const metal = String(this.order.metal || '');
    let method = String(this.design.quenchMethod || this.design.quench || '');
    if (!/water|oil|air|水|油|空/.test(method)) {
      method = /银|silver/i.test(metal) ? 'water' : /玫瑰|rose/i.test(metal) ? 'oil' : 'oil';
    }
    method = /water|水/.test(method) ? 'water' : /air|空/.test(method) ? 'air' : 'oil';
    // 各方式理想入液温度窗口（容错扩大）
    const windows = { water: [0.74, 0.88], oil: [0.58, 0.74], air: [0.34, 0.52] };
    this._props = { tongs, piece, pieceMat, water, oil, light, bathPos, workPos };
    this._data = {
      temp: 0.94, method, window: windows[method], decided: false,
      pressTemp: null, steamAcc: 0, dipT: -1, chosen: null, chosenTemp: null,
    };
    this._registerTool(tongs, workPos);
    this._setState('cooling');
    const label = { water: '水淬（点按）', oil: '油淬（长按）', air: '空冷（不操作，等它自然降温）' }[method];
    this._reportProgress(0.94, `工件在降温，目标：${label}，看颜色选时机`);
  }
  _quenchPress() {
    const d = this._data;
    if (this._state !== 'cooling' || d.decided) return;
    d.pressTemp = d.temp; // 决策温度以按下瞬间为准，长按期间仍在降温（要预判）
  }
  _quenchRelease(heldFor) {
    const d = this._data;
    if (this._state !== 'cooling' || d.decided || d.pressTemp == null) return;
    const chosen = heldFor >= 0.35 ? 'oil' : 'water';
    // 入液温度以松开瞬间为准：长按油淬期间温度仍在降，要预判提前按下
    this._quenchDecide(chosen, d.temp);
  }
  _quenchDecide(chosen, atTemp) {
    const d = this._data;
    d.decided = true; d.chosen = chosen; d.chosenTemp = atTemp;
    this._setState('dip'); d.dipT = 0;
    this._play('quench');
    this._feedback('shake');
  }
  _quenchFinish() {
    const d = this._data, tol = this.tolerance;
    const [lo, hi] = d.window;
    const t = d.chosenTemp != null ? d.chosenTemp : d.temp;
    const timing = this._bandScore(t, lo, hi, 0.35);
    const rightMethod = d.chosen === d.method;
    const defects = [];
    let loss = 0.01;
    if (!rightMethod) {
      // 水淬过猛=裂纹；该水淬却油/空=硬度不足；该空冷却入液=变形
      if (d.chosen === 'water') {
        defects.push(this._defect('quench-crack', '淬火裂纹（冷却过猛）', 0.55 + clamp01(t - 0.7) * 0.4));
        loss += 0.25;
      } else if (d.method === 'water') {
        defects.push(this._defect('soft-hardness', '硬度不足（冷却太慢）', 0.45));
      } else {
        defects.push(this._defect('quench-distortion', '淬火变形（方式不当）', 0.4));
      }
    }
    if (t > hi + tol * 0.5) {
      defects.push(this._defect('quench-crack', '淬火裂纹（入液温度过高）',
        clamp01(0.3 + (t - hi) * 2.2)));
      loss += 0.18;
    } else if (t < lo - tol * 0.5) {
      defects.push(this._defect('soft-hardness', '硬度不足（错过淬火窗口）',
        clamp01(0.25 + (lo - t) * 1.6)));
    }
    // 去重同 id 取最重
    const byId = {};
    for (const df of defects) if (!byId[df.id] || df.severity > byId[df.id].severity) byId[df.id] = df;
    const finalDefects = Object.values(byId);
    const score = clamp01(timing * 0.65 + (rightMethod ? 0.35 : 0.05) -
      finalDefects.reduce((a, x) => a + x.severity, 0) * 0.18);
    const label = { water: '水淬', oil: '油淬', air: '空冷' };
    const note = `${label[d.chosen]}，入液温度 ${Math.round(t * 100)}%（目标 ${label[d.method]} ${Math.round(lo * 100)}–${Math.round(hi * 100)}%）`;
    this._play(score > 0.75 ? 'success' : 'fail', { volume: 0.55 });
    this._complete(score, {
      defects: finalDefects, lossGrams: loss, note,
      method: d.chosen, targetMethod: d.method, temp01: t,
      surface: clamp01(1 - finalDefects.reduce((a, x) => a + x.severity, 0) * 0.5),
      form: clamp01(score + 0.1),
    });
  }
  _updateQuench(dt) {
    const d = this._data, p = this._props;
    if (this._state === 'cooling') {
      // 降温曲线：高温段降得快、低温段趋缓（要预判长按的 0.35s）
      d.temp = clamp01(d.temp - dt * (0.035 + d.temp * 0.085));
      const col = tempColor(this.THREE, d.temp);
      p.pieceMat.color.copy(col); p.pieceMat.emissive.copy(col);
      p.pieceMat.emissiveIntensity = d.temp * d.temp * 2.2;
      if (p.light) p.light.intensity = 0.3 + d.temp * 1.8;
      p.tongs.position.y = p.workPos.y + Math.sin(this._clock * 2) * 0.015;
      if (d.temp > 0.6) { // 热气
        d.steamAcc += dt * 8;
        while (d.steamAcc >= 1) {
          d.steamAcc -= 1;
          const pos = p.workPos.clone(); pos.y += 0.1; pos.z += 0.34;
          this._steam.spawn(pos, 1, { color: 0xe8d8c8, speed: 0.2, spread: 0.5, up: 1, gravity: 0.5, life: 1, jitter: 0.1 });
        }
      }
      const [lo, hi] = d.window;
      const inWin = d.temp >= lo - this.tolerance * 0.5 && d.temp <= hi + this.tolerance * 0.5;
      const label = { water: '水淬：点按', oil: '油淬：长按（提前按下）', air: '空冷：别碰，等降温' }[d.method];
      this._reportProgress(d.temp, inWin ? `窗口到了——${label}！` : `降温中…目标 ${label}（${Math.round(lo * 100)}–${Math.round(hi * 100)}%）`);
      if (d.method === 'air' && d.temp <= hi) this._quenchDecide('air', d.temp);
      else if (d.temp <= 0.3) this._quenchDecide('air', d.temp); // 不操作=空冷
    } else if (this._state === 'dip') {
      d.dipT += dt;
      const k = clamp01(d.dipT / 1.15);
      const target = p.bathPos.clone();
      target.x += d.chosen === 'water' ? -0.23 : d.chosen === 'oil' ? 0.23 : -0.9;
      target.y += d.chosen === 'air' ? 0.35 : 0.32;
      target.z -= 0.34;
      const from = p.workPos;
      const dipCurve = Math.sin(clamp01(k / 0.75) * Math.PI); // 入液再提起
      p.tongs.position.lerpVectors(from, target, easeInOut(clamp01(k / 0.4)));
      p.tongs.position.y -= dipCurve * (d.chosen === 'air' ? 0.05 : 0.34);
      // 入液瞬间温度骤降（水最快、油次之、空冷最慢）+ 蒸汽量对应
      const rate = d.chosen === 'water' ? 1.5 : d.chosen === 'oil' ? 0.85 : 0.25;
      d.temp = clamp01(d.temp - dt * rate * dipCurve);
      const col = tempColor(this.THREE, d.temp);
      p.pieceMat.color.copy(col); p.pieceMat.emissive.copy(col);
      p.pieceMat.emissiveIntensity = d.temp * d.temp * 2.2;
      if (dipCurve > 0.35 && d.chosen !== 'air') {
        const pos = p.bathPos.clone();
        pos.x += d.chosen === 'water' ? -0.23 : 0.23; pos.y += 0.34;
        d.steamAcc += dt * (d.chosen === 'water' ? 70 : 38);
        while (d.steamAcc >= 1) {
          d.steamAcc -= 1;
          this._steam.spawn(pos, 1, {
            color: d.chosen === 'water' ? 0xeef2f5 : 0xd8c8a8, speed: 0.45,
            spread: 0.8, up: 1.5, gravity: 0.7, life: 1.4, jitter: 0.16,
          });
        }
        this._sparks.spawn(pos, 1, { color: 0xffc860, speed: 0.7, spread: 1, up: 0.6, gravity: -2.4, life: 0.4 });
      }
      this._reportProgress(1 - k * 0.3, d.chosen === 'air' ? '空冷中…' : '滋——淬火中…');
      if (k >= 1) this._quenchFinish();
    }
  }

  // ==================================================================
  // 4) forge 锻打：观察三段坯料厚度（左/中/右），指针 x 选落点，
  //    按住蓄力、松开挥锤。目标是三段均匀压到目标厚度：
  //    同一处打太多=局部过薄/裂边；力度过猛=裂纹；打太轻=厚度不达标。
  // ==================================================================
  _buildForge() {
    const THREE = this.THREE;
    const bench = this._anchor('benchTop');
    this.cameraHint = 'closeup';
    const anvilPos = bench.clone();
    this.focusPoint.copy(anvilPos).add(new THREE.Vector3(0, 0.5, 0));
    const steel = this._mat(0x565d66, { roughness: 0.38, metalness: 0.9 });
    const darkSteel = this._mat(0x33383f, { roughness: 0.5, metalness: 0.85 });
    const wood = this._mat(0x7a5230, { roughness: 0.85 });
    this._cyl(0.42, 0.48, 0.3, wood, anvilPos.x, anvilPos.y + 0.15, anvilPos.z);
    this._box(0.34, 0.22, 0.34, darkSteel, anvilPos.x, anvilPos.y + 0.41, anvilPos.z);
    this._box(1.05, 0.16, 0.42, steel, anvilPos.x, anvilPos.y + 0.6, anvilPos.z);
    const horn = this._mesh(new THREE.ConeGeometry(0.17, 0.55, 24), steel,
      anvilPos.x + 0.72, anvilPos.y + 0.6, anvilPos.z);
    horn.rotation.z = -Math.PI / 2;
    // 三段坯料：每段独立厚度，形变同步可见
    const blankY = anvilPos.y + 0.68;
    const segMats = [], segments = [];
    for (let i = 0; i < 3; i++) {
      const m = this._mat(metalColor(this.order.metal), {
        roughness: 0.42, metalness: 0.85, emissive: 0xb33a0c, emissiveIntensity: 0.55,
      });
      segMats.push(m);
      const seg = this._box(0.3, 0.17, 0.3, m, anvilPos.x + (i - 1) * 0.31, blankY + 0.085, anvilPos.z);
      segments.push(seg);
    }
    // 落点指示：悬在当前段上方的半透明锤影圈
    const aimMat = new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.75, depthWrite: false });
    const aim = this._mesh(new THREE.TorusGeometry(0.17, 0.013, 10, 40), aimMat,
      anvilPos.x, blankY + 0.22, anvilPos.z);
    aim.rotation.x = Math.PI / 2; aim.castShadow = false;
    // 锤子（工具）：枢轴在柄端
    const hammer = new THREE.Group(); this._group.add(hammer);
    const handle = this._cyl(0.035, 0.042, 0.95, wood, 0, 0.42, 0, hammer);
    handle.rotation.x = 0.12;
    this._box(0.34, 0.2, 0.2, darkSteel, 0.02, 0.88, -0.05, hammer);
    this._box(0.1, 0.16, 0.16, steel, -0.2, 0.88, -0.05, hammer);
    hammer.rotation.x = -0.55;
    const hammerWork = new THREE.Vector3(anvilPos.x - 0.05, blankY + 0.14, anvilPos.z + 0.62);
    const light = this._light(0xff9a4a, 0.9, 4, new THREE.Vector3(anvilPos.x, blankY + 0.6, anvilPos.z + 0.5));

    this._props = { segments, segMats, hammer, aim, aimMat, light, anvilPos, blankY, hammerWork };
    this._data = {
      thickness: [1, 1, 1], target: 0.56, hits: 0, maxHits: 9,
      charging: false, charge: 0, swingT: -1, contactDone: true,
      swingSeg: 1, swingPower: 0, crackRisk: 0, timeout: 45,
    };
    this._registerTool(hammer, hammerWork);
    this._setState('forge');
    this._reportProgress(0, '指针左右选落点，按住蓄力、松开挥锤：三段均匀压薄');
  }
  _forgeSegFromPointer() {
    return this._pointer.x < -0.34 ? 0 : this._pointer.x > 0.34 ? 2 : 1;
  }
  _forgePress() {
    const d = this._data;
    if (this._state !== 'forge' || d.swingT >= 0 || d.hits >= d.maxHits) return;
    d.charging = true; d.charge = 0;
    d.swingSeg = this._forgeSegFromPointer();
  }
  _forgeRelease(heldFor) {
    const d = this._data;
    if (this._state !== 'forge' || !d.charging) return;
    d.charging = false;
    // 蓄力：0.75s 蓄满；太短=轻敲，蓄满还不松=过猛（技巧在松手时机）
    d.swingPower = clamp01(heldFor / 0.75);
    d.swingSeg = this._forgeSegFromPointer();
    d.swingT = 0; d.contactDone = false;
    d.hits += 1;
  }
  _forgeContact() {
    const d = this._data, p = this._props;
    const seg = d.swingSeg, power = d.swingPower;
    this._play('hammer', { volume: 0.55 + power * 0.6 });
    this._feedback('shake');
    const pos = new this.THREE.Vector3(
      p.anvilPos.x + (seg - 1) * 0.31, p.blankY + 0.17 * d.thickness[seg] + 0.03, p.anvilPos.z);
    this._sparks.spawn(pos, Math.round(10 + power * 30), {
      color: 0xffc860, speed: 0.9 + power, spread: 1, up: 0.55, gravity: -3.2, life: 0.55,
    });
    // 形变：压薄本段、向两侧延展，邻段被带动轻微变薄
    const reduction = 0.05 + power * 0.27;
    d.thickness[seg] = Math.max(0.18, d.thickness[seg] - reduction);
    for (const n of [seg - 1, seg + 1]) {
      if (n >= 0 && n < 3) d.thickness[n] = Math.max(0.3, d.thickness[n] - reduction * 0.1);
    }
    if (power > 0.88) d.crackRisk += (power - 0.88) * 3.2; // 过猛蓄力=裂边风险
    if (d.thickness[seg] < d.target - 0.16) d.crackRisk += 0.25; // 过薄再打=裂
    p.segMats[seg].emissiveIntensity = 1.25;
    if (p.light) p.light.intensity = 1.2 + power * 1.4;
    const names = ['左段', '中段', '右段'];
    const done = d.thickness.every((t) => Math.abs(t - d.target) <= 0.09 + this.tolerance * 0.4);
    this._reportProgress(d.hits / d.maxHits,
      done ? '三段厚度均匀达标！' :
      `${names[seg]}厚度 ${Math.round(d.thickness[seg] * 100)}%（目标 ${Math.round(d.target * 100)}%），已打 ${d.hits} 锤`);
    if (done || d.hits >= d.maxHits) this._setState('forgeDone');
  }
  _forgeFinish() {
    const d = this._data, tol = this.tolerance;
    const defects = [];
    const thin = Math.min(...d.thickness), thick = Math.max(...d.thickness);
    const avgErr = d.thickness.reduce((a, t) => a + Math.abs(t - d.target), 0) / 3;
    const uneven = thick - thin;
    let loss = 0.03 + d.hits * 0.008;
    if (thin < d.target - 0.14 - tol * 0.4) {
      defects.push(this._defect('locally-thin', '局部过薄（同一处锤击过度）',
        clamp01(0.3 + (d.target - thin) * 1.8)));
      loss += 0.12;
    }
    if (thick > d.target + 0.2 + tol * 0.4) {
      defects.push(this._defect('uneven-thickness', '厚度不均（有的段没打透）',
        clamp01(0.25 + uneven * 1.1)));
    }
    if (d.crackRisk > 0.3) {
      defects.push(this._defect('forge-crack', '锻打裂边（力度过猛）', clamp01(d.crackRisk)));
      loss += 0.15;
    }
    const score = clamp01(1 - avgErr * 1.9 - uneven * 0.55 - clamp01(d.crackRisk) * 0.3);
    const note = `三段厚度 ${d.thickness.map((t) => Math.round(t * 100) + '%').join('/')}（目标 ${Math.round(d.target * 100)}%），共 ${d.hits} 锤`;
    this._play(score > 0.75 ? 'success' : 'fail', { volume: 0.55 });
    this._complete(score, {
      defects, lossGrams: loss, note, thickness: d.thickness.slice(), hits: d.hits,
      form: clamp01(1 - avgErr * 1.6 - uneven * 0.4),
      surface: clamp01(1 - clamp01(d.crackRisk) * 0.6),
    });
  }
  _updateForge(dt) {
    const d = this._data, p = this._props;
    // 段形变同步：高度=厚度，越薄越延展；余温冷却
    for (let i = 0; i < 3; i++) {
      const t = d.thickness[i];
      p.segments[i].scale.set(1 + (1 - t) * 0.28, t, 1 + (1 - t) * 0.18);
      p.segments[i].position.y = p.blankY + 0.085 * t;
      p.segMats[i].emissiveIntensity = Math.max(0.3, p.segMats[i].emissiveIntensity - dt * 0.6);
    }
    if (p.light) p.light.intensity = Math.max(0.8, p.light.intensity - dt * 3);
    const seg = d.charging || d.swingT >= 0 ? d.swingSeg : this._forgeSegFromPointer();
    p.aim.position.x = p.anvilPos.x + (seg - 1) * 0.31;
    p.aimMat.opacity = this._state === 'forge' ? 0.75 : 0;
    p.hammer.position.x = lerp(p.hammer.position.x,
      p.hammerWork.x + (seg - 1) * 0.31, clamp01(dt * 8));
    if (d.charging) {
      d.charge = clamp01((this._clock - this._pressAt) / 0.75);
      // 蓄力可视化：锤子越举越高、开始发抖（过蓄警告）
      p.hammer.rotation.x = -0.55 - d.charge * 0.55 +
        (d.charge > 0.88 ? Math.sin(this._clock * 55) * 0.03 : 0);
      p.aimMat.color.setHex(d.charge > 0.88 ? 0xff6a4a : d.charge > 0.4 ? 0x9dff8a : 0xffd98a);
      this._reportProgress(d.hits / d.maxHits,
        d.charge > 0.88 ? '蓄力过猛，松开会裂边！' : `蓄力 ${Math.round(d.charge * 100)}%，松开挥锤`);
    } else if (d.swingT >= 0) {
      d.swingT += dt;
      const t = d.swingT;
      const raise = -0.55 - d.swingPower * 0.55;
      if (t < 0.1) { // 挥动：加速下砸
        const k = t / 0.1;
        p.hammer.rotation.x = lerp(raise, 0.6, k * k);
      } else {
        if (!d.contactDone) { // 接触瞬间形变+音效+火花同步
          d.contactDone = true;
          p.hammer.rotation.x = 0.6;
          this._forgeContact();
        }
        const k = clamp01((t - 0.1) / 0.45); // 回弹
        p.hammer.rotation.x = lerp(0.6, -0.55, easeOut(k)) - Math.sin(k * Math.PI) * 0.05;
        if (k >= 1) d.swingT = -1;
      }
    } else {
      p.hammer.rotation.x = -0.55 + Math.sin(this._clock * 2.2) * 0.04;
      p.aimMat.color.setHex(0xffd98a);
    }
    if (this._state === 'forgeDone' && d.swingT < 0 && this._stateTime > 0.25) this._forgeFinish();
    else if (this._state === 'forge' && this._clock > d.timeout) this._forgeFinish();
  }

  // ==================================================================
  // 5) shape 塑形：按住拖动弯曲坯料，对照半透明目标轮廓影。
  //    拖过头=过度弯曲/回弹变形；不够=轮廓不达标；指针上下偏=扭曲不对称。
  //    松开即定型结算（决策点）；action 按住时长同样控制弯曲量。
  // ==================================================================
  _buildShape() {
    const THREE = this.THREE;
    const bench = this._anchor('benchTop');
    this.cameraHint = 'closeup';
    const basePos = bench.clone(); basePos.y += 0.28;
    this.focusPoint.copy(basePos).add(new THREE.Vector3(0, 0.15, 0));
    const steel = this._mat(0x9aa2ac, { roughness: 0.32, metalness: 0.92 });
    const darkSteel = this._mat(0x33383f, { roughness: 0.5, metalness: 0.85 });
    // 戒圈棒（mandrel）+ 底座
    this._cyl(0.3, 0.36, 0.14, darkSteel, basePos.x - 0.55, bench.y + 0.07, basePos.z);
    const mandrel = this._cyl(0.09, 0.13, 0.95, steel, basePos.x - 0.55, bench.y + 0.55, basePos.z);
    mandrel.rotation.z = 0.06;
    // 分段坯料条：9 段沿弧排布，弯曲量决定弧度（形变可见）
    const segMat = this._mat(metalColor(this.order.metal), { roughness: 0.35, metalness: 0.9 });
    const segments = [];
    for (let i = 0; i < 9; i++) {
      segments.push(this._box(0.16, 0.055, 0.13, segMat, basePos.x, basePos.y, basePos.z));
    }
    // 目标轮廓影（半透明弧线段）
    const ghostMat = new THREE.MeshBasicMaterial({
      color: 0x9dff8a, transparent: true, opacity: 0.32, depthWrite: false,
    });
    const ghost = [];
    for (let i = 0; i < 9; i++) {
      const g = this._box(0.16, 0.06, 0.14, ghostMat, basePos.x, basePos.y, basePos.z - 0.02);
      g.castShadow = false; ghost.push(g);
    }
    // 弯钳（工具）：两钳口夹住坯料右端，随拖动移动
    const pliers = new THREE.Group(); this._group.add(pliers);
    [-1, 1].forEach((s) => {
      const jaw = this._box(0.05, 0.04, 0.34, steel, s * 0.045, 0, 0.1, pliers);
      jaw.rotation.y = s * 0.1;
      const grip = this._cyl(0.028, 0.034, 0.5, this._mat(0x8a5a34, { roughness: 0.8 }),
        s * 0.09, -0.05, 0.48, pliers);
      grip.rotation.x = Math.PI / 2 - 0.15; grip.rotation.z = s * 0.12;
    });
    const pliersWork = basePos.clone().add(new THREE.Vector3(0.72, 0.02, 0));
    if (this.jewelry) this._placeJewelry(basePos.clone().add(new THREE.Vector3(0, -0.05, 0.42)), 0);

    const targetBend = clamp(this.design.targetBend != null ? this.design.targetBend : 0.62, 0.25, 0.95);
    this._props = { segments, ghost, ghostMat, pliers, basePos, pliersWork };
    this._data = {
      bend: 0.08, target: targetBend, dragging: false, twist: 0,
      maxBend: 0, timeout: 35, committed: false,
    };
    this._registerTool(pliers, pliersWork);
    this._setState('shape');
    this._layoutShape(this._props.ghost, targetBend, 0);
    this._layoutShape(segments, this._data.bend, 0);
    this._reportProgress(0, '按住向右拖动弯曲，对准绿色目标轮廓后松开定型');
  }
  _layoutShape(segs, bend, twist) {
    // bend 0=直条，1=闭合成圈；段沿圆弧排布，twist 让弧面上下错位
    const p = this._props, base = p.basePos;
    const totalAngle = bend * Math.PI * 1.85;
    const arcLen = 1.35;
    const R = totalAngle > 0.05 ? arcLen / totalAngle : 99;
    for (let i = 0; i < segs.length; i++) {
      const t = i / (segs.length - 1);
      const a = -totalAngle / 2 + t * totalAngle;
      let x, y;
      if (totalAngle > 0.05) {
        x = base.x + Math.sin(a) * R;
        y = base.y + (Math.cos(totalAngle / 2) - Math.cos(a)) * R + bend * 0.22;
      } else { x = base.x + (t - 0.5) * arcLen; y = base.y; }
      segs[i].position.set(x, y + Math.sin(t * Math.PI) * twist * 0.22, base.z);
      segs[i].rotation.z = -a;
      segs[i].rotation.x = twist * (t - 0.5) * 0.9;
    }
  }
  _shapePress() { if (this._state === 'shape') this._data.dragging = true; }
  _shapeDrag() {
    const d = this._data;
    if (this._state !== 'shape' || !d.dragging) return;
    // 指针 x -0.7..0.9 -> bend 0..1.15（可拖过头）；y 偏离中线=扭曲
    d.bend = clamp(lerp(0, 1.15, (this._pointer.x + 0.7) / 1.6), 0, 1.15);
    d.twist = clamp(this._pointer.y, -1, 1);
    d.maxBend = Math.max(d.maxBend, d.bend);
  }
  _shapeRelease(heldFor, source) {
    const d = this._data;
    if (this._state !== 'shape' || d.committed) return;
    if (source === 'action') { // action：按住时长决定弯曲量
      d.bend = clamp01(heldFor / 1.4) * 1.1;
      d.maxBend = Math.max(d.maxBend, d.bend);
    }
    if (heldFor < 0.12 && d.bend < 0.12) { // 误触不结算
      d.dragging = false;
      this._reportProgress(0, '按住拖动弯曲，对准绿色目标轮廓后松开');
      return;
    }
    d.committed = true; d.dragging = false;
    // 回弹：实际定型弯曲比拖动值回退 6%，拖过头回弹更多（要预留余量）
    const springback = 0.06 + Math.max(0, d.bend - d.target) * 0.22;
    d.finalBend = Math.max(0, d.bend - springback);
    this._setState('springback');
    this._play('click');
  }
  _shapeFinish() {
    const d = this._data, tol = this.tolerance;
    const err = d.finalBend - d.target;
    const defects = [];
    let loss = 0.01;
    if (err > 0.1 + tol * 0.5) {
      defects.push(this._defect('over-bent', '过度弯曲变形（轮廓收过头）',
        clamp01(0.3 + err * 1.7)));
      loss += 0.08;
    } else if (err < -0.1 - tol * 0.5) {
      defects.push(this._defect('under-bent', '弯曲不足（轮廓未成型）',
        clamp01(0.25 - err * 1.4)));
    }
    if (Math.abs(d.twist) > 0.45 + tol) {
      defects.push(this._defect('twisted-form', '扭曲不对称（拖动偏离中线）',
        clamp01((Math.abs(d.twist) - 0.45) * 1.1)));
    }
    if (d.maxBend > 1.02) {
      defects.push(this._defect('stress-mark', '应力痕（曾弯过极限）', 0.4));
      loss += 0.05;
    }
    const score = clamp01(this._bandScore(d.finalBend, d.target - 0.07, d.target + 0.07, 0.4) -
      Math.abs(d.twist) * 0.18 - (d.maxBend > 1.02 ? 0.12 : 0));
    const note = `定型弯曲 ${Math.round(d.finalBend * 100)}%（目标 ${Math.round(d.target * 100)}%，含回弹）`;
    // 形变同步到首饰模型
    if (this.jewelry && this.jewelry.userData && this.jewelry.userData.setFormProgress) {
      try { this.jewelry.userData.setFormProgress(clamp01(d.finalBend / d.target)); } catch (e) { /* 静默 */ }
    }
    this._play(score > 0.75 ? 'success' : 'fail', { volume: 0.55 });
    this._complete(score, {
      defects, lossGrams: loss, note, bend: d.finalBend, targetBend: d.target,
      form: score, surface: clamp01(1 - (d.maxBend > 1.02 ? 0.35 : 0)),
    });
  }
  _updateShape(dt) {
    const d = this._data, p = this._props;
    if (this._state === 'shape') {
      if (d.dragging && this._pressSource === 'action') {
        d.bend = clamp01((this._clock - this._pressAt) / 1.4) * 1.1;
        d.maxBend = Math.max(d.maxBend, d.bend);
      }
      this._layoutShape(p.segments, d.bend, d.twist * 0.6);
      const err = d.bend - 0.06 - d.target; // 含回弹预判的对齐度
      const aligned = Math.abs(err) <= 0.07 + this.tolerance * 0.5;
      p.ghostMat.color.setHex(aligned ? 0x9dff8a : err > 0 ? 0xff6a4a : 0xffd98a);
      p.ghostMat.opacity = aligned ? 0.55 : 0.3;
      p.pliers.position.x = p.pliersWork.x - d.bend * 0.35;
      p.pliers.position.y = p.pliersWork.y + d.bend * 0.3 + d.twist * 0.1;
      p.pliers.rotation.z = -d.bend * 0.8;
      this._reportProgress(clamp01(d.bend / Math.max(0.01, d.target)),
        aligned ? '与目标轮廓重合——松开定型（已含回弹）'
          : err > 0 ? '弯过头了，回一点…'
          : Math.abs(d.twist) > 0.45 ? '拖偏了会扭曲，回到中线'
          : '继续拖动弯曲，对准绿色轮廓…');
      if (this._clock > d.timeout) { d.finalBend = d.bend; this._shapeFinish(); }
    } else if (this._state === 'springback') {
      const k = clamp01(this._stateTime / 0.55);
      const shown = lerp(d.bend, d.finalBend, easeOut(k));
      this._layoutShape(p.segments, shown, d.twist * 0.6 * (1 - k * 0.4));
      if (k >= 1) this._shapeFinish();
    }
  }

  // ==================================================================
  // 6) engrave 精雕：沿设计纹样轨迹（藤蔓/水波/星芒）拖动刻刀。
  //    深度由拖动速度决定：太快=浅刻、太慢/停滞=过深伤胎；
  //    刻痕以凹槽点显现在表面，深度决定 patternDepth。
  // ==================================================================
  _engravePattern(center) {
    const pattern = String(this.design.pattern || '');
    const pts = []; const N = 72;
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1);
      let x, z;
      if (/wave|水波|波浪/.test(pattern)) {
        x = lerp(-0.5, 0.5, t); z = Math.sin(t * Math.PI * 5) * 0.17;
      } else if (/star|星芒|星/.test(pattern)) {
        // 星芒：中心向外放射折线（五角星一笔画近似）
        const a = -Math.PI / 2 + t * Math.PI * 4;
        const r = 0.1 + Math.abs(Math.sin(t * Math.PI * 5)) * 0.3;
        x = Math.cos(a) * r; z = Math.sin(a) * r * 0.82;
      } else if (/vine|藤蔓|藤/.test(pattern)) {
        x = lerp(-0.5, 0.5, t);
        z = Math.sin(t * Math.PI * 3) * 0.13 + Math.sin(t * Math.PI * 9) * 0.045;
      } else {
        const cat = String(this.order.category || '');
        if (/ring|戒/.test(cat)) {
          const a = -Math.PI * 0.85 + t * Math.PI * 1.7;
          x = Math.cos(a) * 0.34; z = Math.sin(a) * 0.34;
        } else if (/necklace|bracelet|项链|手链|手镯/.test(cat)) {
          x = lerp(-0.48, 0.48, t); z = Math.sin(t * Math.PI * 4) * 0.16;
        } else {
          const a = t * Math.PI * 4.2, r = 0.06 + t * 0.34;
          x = Math.cos(a) * r; z = Math.sin(a) * r;
        }
      }
      pts.push(new this.THREE.Vector3(center.x + x, center.y, center.z + z));
    }
    return pts;
  }
  _buildEngrave() {
    const THREE = this.THREE;
    const bench = this._anchor('benchTop');
    this.cameraHint = 'detail';
    const padPos = bench.clone(); padPos.y += 0.1;
    this.focusPoint.copy(padPos).add(new THREE.Vector3(0, 0.18, 0));
    this._cyl(0.62, 0.68, 0.12, this._mat(0x5a3d2a, { roughness: 0.95 }), padPos.x, padPos.y, padPos.z);
    this._cyl(0.55, 0.55, 0.03, this._mat(0x6e4c34, { roughness: 0.9 }), padPos.x, padPos.y + 0.07, padPos.z);
    const jewelPos = padPos.clone(); jewelPos.y += 0.16;
    if (this.jewelry) this._placeJewelry(jewelPos, 0);
    else this._makeBlank(jewelPos, 'disc');
    const center = new THREE.Vector3(padPos.x, jewelPos.y + 0.14, padPos.z);
    const points = this._engravePattern(center);
    const guide = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(points),
      new THREE.LineBasicMaterial({ color: 0x8a93a3, transparent: true, opacity: 0.45 }));
    this._group.add(guide);
    // 刻痕：每点一个小凹槽球，大小/暗度=深度（真实上表面）
    const grooveMat = this._mat(0x3a2c14, { roughness: 0.9, metalness: 0.3 });
    const grooves = points.map((pt) => {
      const g = this._sphere(0.02, grooveMat, pt.x, pt.y + 0.004, pt.z);
      g.scale.set(1.4, 0.35, 1); g.visible = false; g.castShadow = false;
      return g;
    });
    // 刻刀（工具）
    const knife = new THREE.Group(); this._group.add(knife);
    const grip = this._cyl(0.04, 0.05, 0.42, this._mat(0x8a5a34, { roughness: 0.8 }), 0, 0.3, 0, knife);
    grip.rotation.z = 0.5;
    const blade = this._mesh(new THREE.ConeGeometry(0.035, 0.24, 14),
      this._mat(0xb9c0ca, { roughness: 0.25, metalness: 0.95 }), 0.1, 0.1, 0, knife);
    blade.rotation.z = 2.65;
    const knifeWork = points[0].clone().add(new THREE.Vector3(0, 0.06, 0));
    this._props = { knife, points, grooves, center, padPos };
    this._data = {
      depth: new Array(points.length).fill(-1), coveredCount: 0,
      lastSoundAt: -9, lastIndex: 0, timeout: 40, offTrack: 0,
    };
    this._registerTool(knife, knifeWork);
    this._setState('engrave');
    this._reportProgress(0, '按住沿纹样拖动刻刀：匀速中速深度最佳，太快浅、停滞过深');
  }
  _engraveTrace() {
    if (this._state !== 'engrave' || this.finished) return;
    const p = this._props, d = this._data;
    const target = new this.THREE.Vector3(
      p.center.x + this._pointer.x * 0.62, p.center.y, p.center.z - this._pointer.y * 0.5);
    let best = -1, bestDist = Infinity;
    for (let i = 0; i < p.points.length; i++) {
      const dist = target.distanceTo(p.points[i]);
      if (dist < bestDist) { bestDist = dist; best = i; }
    }
    if (best < 0) return;
    p.knife.position.copy(p.points[best]).add(new this.THREE.Vector3(0, 0.05, 0));
    p.knife.rotation.y = Math.sin(this._clock * 9) * 0.06;
    d.lastIndex = best;
    if (bestDist > 0.34 + this.tolerance * 0.4) { d.offTrack += 1; return; }
    // 深度由拖速决定：约 0.35 归一化坐标/秒最佳；过快浅刻、过慢深伤
    const speed = this._pointer.speed;
    const depth = clamp(1.02 - speed * 1.05, 0.08, 1.2);
    let newly = 0;
    for (let i = Math.max(0, best - 2); i <= Math.min(p.points.length - 1, best + 2); i++) {
      if (d.depth[i] < 0) { d.coveredCount += 1; newly += 1; }
      // 中心点全深度、邻点浅一截；重刻中心只轻微加深（补刻有用，停滞过深）
      const dval = i === best ? depth : depth * 0.55;
      d.depth[i] = d.depth[i] < 0 ? dval
        : clamp(Math.max(d.depth[i], dval) + (i === best ? depth * 0.08 : 0), 0, 1.4);
      const g = p.grooves[i];
      g.visible = true;
      const s = 0.6 + d.depth[i] * 0.9;
      g.scale.set(1.4 * s, 0.35, s);
    }
    if (newly > 0) {
      this._sparks.spawn(p.points[best], 3, {
        color: 0xffd76a, speed: 0.35, spread: 1, up: 0.5, gravity: -1.6, life: 0.45,
      });
    }
    if (this._clock - d.lastSoundAt > 0.13) {
      d.lastSoundAt = this._clock;
      this._play('engrave');
    }
    const coverage = d.coveredCount / p.points.length;
    const depthHint = depth > 0.95 ? '太深了，加快拖动' : depth < 0.35 ? '太浅了，放慢拖动' : '深度正好';
    this._reportProgress(coverage,
      coverage < 0.85 ? `已刻 ${Math.round(coverage * 100)}%，${depthHint}` : '纹样完成！');
    if (coverage >= 0.85) this._engraveFinish(false);
  }
  _engraveFinish(timedOut) {
    if (this._state !== 'engrave' || this.finished) return;
    const d = this._data;
    const depths = d.depth.filter((v) => v >= 0);
    const coverage = d.coveredCount / this._props.points.length;
    const avgDepth = depths.length ? depths.reduce((a, b) => a + b, 0) / depths.length : 0;
    const tooDeep = depths.filter((v) => v > 0.95).length / Math.max(1, depths.length);
    const tooShallow = depths.filter((v) => v < 0.35).length / Math.max(1, depths.length);
    const defects = [];
    let loss = 0.015 + tooDeep * 0.1;
    if (tooDeep > 0.15) {
      defects.push(this._defect('engrave-too-deep', '雕刻过深伤胎', clamp01(0.25 + tooDeep * 0.9)));
    }
    if (tooShallow > 0.3) {
      defects.push(this._defect('engrave-too-shallow', '纹样过浅（抛光后会消失）',
        clamp01(0.2 + tooShallow * 0.7)));
    }
    if (coverage < 0.6) {
      defects.push(this._defect('pattern-incomplete', '纹样未刻完', clamp01(0.3 + (0.6 - coverage))));
    }
    const depthScore = this._bandScore(avgDepth, 0.45, 0.8, 0.5);
    const score = clamp01((coverage / 0.85) * 0.45 + depthScore * 0.55 -
      tooDeep * 0.25 - tooShallow * 0.12);
    const note = `覆盖 ${Math.round(coverage * 100)}%，平均深度 ${Math.round(avgDepth * 100)}%（过深 ${Math.round(tooDeep * 100)}% / 过浅 ${Math.round(tooShallow * 100)}%）`;
    this._play(score > 0.7 ? 'success' : 'fail', { volume: 0.55 });
    this._complete(score, {
      defects, lossGrams: loss, note, coverage,
      patternDepth: clamp01(avgDepth) * clamp01(coverage / 0.85),
      form: clamp01(coverage / 0.85), surface: clamp01(1 - tooDeep * 0.7),
      timedOut: !!timedOut,
    });
  }
  _updateEngrave(dt) {
    if (!this._pointer.down && this._state === 'engrave') {
      const p = this._props;
      const base = p.points[this._data.lastIndex] || p.points[0];
      p.knife.position.set(base.x, base.y + 0.1 + Math.sin(this._clock * 2.4) * 0.02, base.z);
    }
    if (this._state === 'engrave' && this._clock > this._data.timeout) this._engraveFinish(true);
  }

  // ==================================================================
  // 7) set 镶嵌：夹取宝石拖到镶口，位置+角度（指针上下）对准后松开落座，
  //    镶爪合拢。多颗逐颗完成；偏位落座=歪斜/松动，硬压=崩口。
  // ==================================================================
  _buildSet() {
    const THREE = this.THREE;
    const bench = this._anchor('benchTop');
    this.cameraHint = 'detail';
    const padPos = bench.clone(); padPos.y += 0.1;
    this.focusPoint.copy(padPos).add(new THREE.Vector3(0, 0.35, 0));
    this._cyl(0.55, 0.62, 0.12, this._mat(0x3d3a44, { roughness: 0.9 }), padPos.x, padPos.y, padPos.z);
    const jewelPos = padPos.clone(); jewelPos.y += 0.22;
    if (this.jewelry) this._placeJewelry(jewelPos, 0);
    else { const r = this._makeBlank(jewelPos, 'ring'); r.position.y += 0.05; }
    const seatPos = padPos.clone(); seatPos.y += 0.52;
    const metalMat = this._mat(metalColor(this.order.metal), { roughness: 0.28, metalness: 0.92 });
    this._cyl(0.16, 0.2, 0.09, metalMat, seatPos.x, seatPos.y - 0.1, seatPos.z);
    const setting = String(this.design.setting || 'prong');
    const claws = [];
    const clawCount = /bezel|包/.test(setting) ? 0 : /pave|密/.test(setting) ? 8 : 4;
    for (let i = 0; i < clawCount; i++) {
      const a = (i / clawCount) * Math.PI * 2 + Math.PI / 4;
      const pivot = new THREE.Group();
      pivot.position.set(seatPos.x + Math.cos(a) * 0.15, seatPos.y - 0.06, seatPos.z + Math.sin(a) * 0.15);
      pivot.rotation.y = -a + Math.PI / 2;
      this._group.add(pivot);
      const claw = this._cyl(0.016, 0.024, 0.24, metalMat, 0, 0.12, 0, pivot);
      claw.rotation.x = 0.42;
      claws.push(claw);
    }
    if (clawCount === 0) { // 包镶：整圈包边
      const bezel = this._mesh(new THREE.TorusGeometry(0.165, 0.035, 12, 36), metalMat,
        seatPos.x, seatPos.y + 0.02, seatPos.z);
      bezel.rotation.x = Math.PI / 2;
      claws.push(bezel);
    }
    const guideMat = new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.8, depthWrite: false });
    const guide = this._mesh(new THREE.TorusGeometry(0.17, 0.014, 10, 40), guideMat,
      seatPos.x, seatPos.y + 0.02, seatPos.z);
    guide.rotation.x = Math.PI / 2; guide.castShadow = false;
    // 宝石+镊子（工具）
    const gemGroup = new THREE.Group(); this._group.add(gemGroup);
    const gColor = gemColorOf(this.design.gemType || this.order.gemColor);
    const gemMat = this._mat(gColor, {
      roughness: 0.08, metalness: 0.1, emissive: gColor, emissiveIntensity: 0.35,
      transparent: true, opacity: 0.94, flatShading: true,
    });
    const gem = this._mesh(new THREE.OctahedronGeometry(0.17, 0), gemMat, 0, 0, 0, gemGroup);
    gem.scale.y = 1.25;
    const steel = this._mat(0xaab2bd, { roughness: 0.3, metalness: 0.95 });
    [-1, 1].forEach((side) => {
      const arm = this._box(0.035, 0.78, 0.07, steel, side * 0.13, 0.48, 0, gemGroup);
      arm.rotation.z = side * -0.16;
    });
    this._box(0.3, 0.07, 0.09, steel, 0, 0.88, 0, gemGroup);
    const gemWork = seatPos.clone().add(new THREE.Vector3(0.45, 0.55, 0));
    const light = this._light(0xffffff, 0.7, 4, seatPos.clone().add(new THREE.Vector3(0.4, 0.8, 0.6)));
    const gemCount = clamp(Math.round(this.design.gemCount || 1), 1, 5);
    this._props = { gemGroup, gem, gemMat, claws, guide, guideMat, seatPos, light, gemWork };
    this._data = {
      gemCount, seated: 0, scores: [], attempts: 0, grabbing: false,
      offsetX: 0.45, offsetY: 0, angle: 0, targetAngle: 0,
      dropFrom: null, seatedFlag: false, timeout: 45, chips: 0,
    };
    this._registerTool(gemGroup, gemWork);
    this._setState('aim');
    this._reportProgress(0, `夹住宝石拖到镶口正上方，上下调角度，对准变绿后松开（共 ${gemCount} 颗）`);
  }
  _setGrab() {
    if (this._state !== 'aim') return;
    this._data.grabbing = true;
    this._setDrag();
  }
  _setDrag() {
    const d = this._data;
    if (this._state !== 'aim' || !d.grabbing) return;
    // 指针 x=横向偏移，y=宝石角度（目标角度每颗不同，要观察对齐）
    d.offsetX = this._pointer.x * 0.55;
    d.angle = this._pointer.y * 0.9;
  }
  _setRelease() {
    const d = this._data, p = this._props;
    if (this._state !== 'aim' || !d.grabbing) return;
    d.grabbing = false;
    d.attempts += 1;
    const tol = this.tolerance;
    const posErr = Math.abs(d.offsetX);
    const angErr = Math.abs(d.angle - d.targetAngle);
    if (posErr > 0.34 + tol * 0.5) {
      // 离镶口太远松手：宝石弹回，不落座（可重试，但浪费时间）
      this._play('click');
      this._reportProgress(d.seated / d.gemCount, '离镶口太远，宝石没落座——拖到正上方再松开');
      return;
    }
    const posScore = clamp01(1 - posErr / (0.34 + tol * 0.5));
    const angScore = clamp01(1 - angErr / (0.9 + tol));
    const score = clamp01(posScore * 0.65 + angScore * 0.35);
    d.scores.push(score);
    if (posErr > 0.2 && angErr > 0.55) d.chips += 1; // 歪着硬压=崩口
    d.dropFrom = p.gemGroup.position.clone();
    d.seatedFlag = false;
    this._setState('drop');
    this._reportProgress((d.seated + 0.6) / d.gemCount,
      score > 0.85 ? '正中落座！' : score > 0.55 ? '落座中，略有偏差…' : '歪着落座，镶爪勉强抱住…');
  }
  _setFinish() {
    const d = this._data;
    const avg = d.scores.length ? d.scores.reduce((a, b) => a + b, 0) / d.gemCount : 0.2;
    const defects = [];
    let loss = 0.01;
    if (avg < 0.62) {
      defects.push(this._defect('gem-misaligned', '宝石歪斜/松动（对位不准）',
        clamp01(0.3 + (0.62 - avg) * 1.1)));
    }
    if (d.chips > 0) {
      defects.push(this._defect('gem-chipped', '宝石崩口（歪压硬落座）', clamp01(0.35 + d.chips * 0.25)));
      loss += 0.2 * d.chips;
    }
    if (d.seated < d.gemCount) {
      defects.push(this._defect('gem-missing', '宝石未镶满', 0.6));
    }
    const note = `镶嵌 ${d.seated}/${d.gemCount} 颗，尝试 ${d.attempts} 次，平均对位 ${Math.round(avg * 100)}%`;
    this._play(avg > 0.75 ? 'success' : 'fail', { volume: 0.55 });
    this._complete(clamp01(avg), {
      defects, lossGrams: loss, note, alignment: avg, gemCount: d.gemCount,
      form: clamp01(avg + 0.08), surface: clamp01(1 - d.chips * 0.3),
    });
  }
  _updateSet(dt) {
    const d = this._data, p = this._props, seat = p.seatPos;
    if (this._state === 'aim') {
      if (!d.grabbing) {
        // 未夹取时宝石被镊子夹着轻摆（旧行为兼容：点按即夹取当前位置）
        d.offsetX = Math.sin(this._clock * 1.6) * 0.4;
        d.angle = Math.sin(this._clock * 1.1) * 0.4;
      }
      p.gemGroup.position.set(seat.x + d.offsetX, seat.y + 0.55, seat.z);
      p.gem.rotation.y = d.angle;
      p.gem.rotation.z = (d.angle - d.targetAngle) * 0.5;
      const posErr = Math.abs(d.offsetX), angErr = Math.abs(d.angle - d.targetAngle);
      const aligned = posErr < 0.09 + this.tolerance * 0.4 && angErr < 0.22 + this.tolerance;
      p.guideMat.color.setHex(aligned ? 0x9dff8a : posErr < 0.2 ? 0xffd98a : 0xff9a7a);
      p.guide.position.x = seat.x + d.offsetX;
      p.guide.rotation.z = d.targetAngle; // 目标角度标记
      if (d.grabbing) {
        this._reportProgress(d.seated / d.gemCount,
          aligned ? '位置角度都对准——松开落座！'
            : posErr >= 0.09 ? '横向还没对准镶口中心'
            : '位置对了，上下拖动调宝石角度');
      }
      if (this._clock > d.timeout) this._setFinish();
    } else if (this._state === 'drop') {
      const k = clamp01(this._stateTime / 0.7);
      const target = seat.clone(); target.y += 0.06;
      target.x += d.offsetX * 0.35; // 偏差保留在落座位置上（可见歪斜）
      const pos = d.dropFrom.clone();
      pos.x = lerp(d.dropFrom.x, target.x, easeOut(clamp01(k / 0.55)));
      const fallK = clamp01((k - 0.2) / 0.8);
      pos.y = lerp(d.dropFrom.y, target.y, fallK * fallK);
      p.gemGroup.position.copy(pos);
      p.guideMat.opacity = 0.8 * (1 - k);
      if (k >= 1 && !d.seatedFlag) {
        d.seatedFlag = true;
        this._play('gemSet');
        this._feedback('shake');
        const flash = seat.clone(); flash.y += 0.12;
        this._sparks.spawn(flash, 30, { color: 0xffffff, speed: 0.9, spread: 1, up: 0.5, gravity: -0.8, life: 0.7 });
        if (p.light) p.light.intensity = 2.6;
        this._setState('clamp');
      }
    } else if (this._state === 'clamp') {
      const k = clamp01(this._stateTime / 0.75);
      for (const claw of p.claws) {
        if (claw.rotation && claw.geometry && claw.geometry.type !== 'TorusGeometry') {
          claw.rotation.x = lerp(0.42, -0.18, easeInOut(k)); // 镶爪合拢
        }
      }
      p.gemMat.emissiveIntensity = 0.35 + Math.sin(k * Math.PI) * 0.9;
      if (p.light) p.light.intensity = Math.max(0.7, p.light.intensity - dt * 3);
      if (this._stateTime > 0.95) {
        d.seated += 1;
        if (d.seated >= d.gemCount) { this._setFinish(); return; }
        // 下一颗：新目标角度，镶爪重新张开，宝石回到夹取位
        d.targetAngle = ((d.seated * 0.53) % 1.2) - 0.6;
        d.offsetX = 0.45; d.angle = 0;
        for (const claw of p.claws) {
          if (claw.geometry && claw.geometry.type !== 'TorusGeometry') claw.rotation.x = 0.42;
        }
        p.guideMat.opacity = 0.8;
        this._setState('aim');
        this._reportProgress(d.seated / d.gemCount, `第 ${d.seated + 1}/${d.gemCount} 颗，目标角度变了，看指示圈对齐`);
      }
    }
  }

  // ==================================================================
  // 8) polish 抛光：观察 8 块划痕暗斑，拖动覆盖逐块消除。
  //    压力由按住+停滞累积：原地久压=过热变色；轻扫=划痕不退；
  //    匀速拖动覆盖=光泽逐步增强（roughness 下降、反光增强）。
  // ==================================================================
  _buildPolish() {
    const THREE = this.THREE;
    const machine = this._anchor('polishMachine');
    this.cameraHint = 'bench';
    const wheelPos = machine.clone(); wheelPos.y += 0.55;
    this.focusPoint.copy(wheelPos).add(new THREE.Vector3(0, 0.05, 0.25));
    const bodyMat = this._mat(0x3f6b6e, { roughness: 0.45, metalness: 0.6 });
    const steel = this._mat(0x9aa2ac, { roughness: 0.32, metalness: 0.92 });
    const darkSteel = this._mat(0x33383f, { roughness: 0.5, metalness: 0.85 });
    this._box(1.0, 0.22, 0.7, darkSteel, machine.x, machine.y + 0.11, machine.z);
    const motor = this._cyl(0.3, 0.3, 0.85, bodyMat, machine.x - 0.1, wheelPos.y, machine.z - 0.18);
    motor.rotation.z = Math.PI / 2;
    this._box(0.16, 0.5, 0.16, darkSteel, machine.x - 0.45, machine.y + 0.42, machine.z - 0.18);
    this._box(0.16, 0.5, 0.16, darkSteel, machine.x + 0.28, machine.y + 0.42, machine.z - 0.18);
    const guard = this._box(0.95, 0.06, 0.55, steel, machine.x + 0.05, wheelPos.y + 0.52, machine.z - 0.02);
    guard.rotation.x = 0.35;
    const wheel = new THREE.Group();
    wheel.position.set(machine.x + 0.42, wheelPos.y, machine.z);
    this._group.add(wheel);
    const disc = this._cyl(0.46, 0.46, 0.2, this._mat(0xb8a88e, { roughness: 0.95 }), 0, 0, 0, wheel, 40);
    disc.rotation.z = Math.PI / 2;
    const hub = this._cyl(0.11, 0.11, 0.28, steel, 0, 0, 0, wheel);
    hub.rotation.z = Math.PI / 2;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      this._sphere(0.035, darkSteel, 0.11, Math.cos(a) * 0.32, Math.sin(a) * 0.32, wheel);
    }
    const jewelHome = new THREE.Vector3(wheel.position.x, wheelPos.y - 0.05, machine.z + 0.62);
    let blank = null;
    if (this.jewelry) this._placeJewelry(jewelHome, 0);
    else blank = this._makeBlank(jewelHome, 'ring');
    // 划痕暗斑：4 列 x 2 行，逐块被抛掉（玩家观察哪块还没亮）
    const scratchMat = this._mat(0x4a3a22, { roughness: 1, transparent: true, opacity: 0.85 });
    const patches = [];
    for (let row = 0; row < 2; row++) {
      for (let colI = 0; colI < 4; colI++) {
        const patch = this._sphere(0.085, scratchMat.clone(),
          jewelHome.x + (colI - 1.5) * 0.17, jewelHome.y + (row - 0.5) * 0.2, jewelHome.z + 0.16);
        patch.scale.set(1.25, 0.8, 0.3);
        patch.castShadow = false;
        patches.push(patch);
      }
    }
    // 抛光布/刷（工具）从工具墙飞入，接触时贴在首饰前方
    const cloth = new THREE.Group(); this._group.add(cloth);
    const pad = this._box(0.3, 0.2, 0.07, this._mat(0xe8e0cc, { roughness: 1 }), 0, 0, 0, cloth);
    pad.rotation.x = 0.2;
    this._cyl(0.035, 0.04, 0.4, this._mat(0x8a5a34, { roughness: 0.8 }), 0, 0.24, -0.05, cloth);
    const clothWork = jewelHome.clone().add(new THREE.Vector3(0, 0, 0.34));
    const light = this._light(0xfff2dd, 0.8, 4, wheelPos.clone().add(new THREE.Vector3(0.3, 0.7, 0.9)));
    this._props = { wheel, jewelHome, blank, patches, cloth, clothWork, light, machinePos: machine.clone() };
    this._data = {
      scratches: new Array(8).fill(1), heat: new Array(8).fill(0),
      contact: false, pressure: 0, dragDX: 0, wheelSpeed: 2.2,
      roughness: 0.65, timeout: 45, dustAcc: 0, overheat: 0,
    };
    this._registerTool(cloth, clothWork);
    this._applyRoughness(0.65);
    this._setState('polish');
    this._reportProgress(0, '按住贴轮并拖动覆盖暗斑：匀速移动出光，原地久压会过热变色');
  }
  _applyRoughness(r) {
    this._data.roughness = r;
    const j = this.jewelry;
    if (j && j.userData && typeof j.userData.setRoughness === 'function') {
      try { j.userData.setRoughness(r); return; } catch (e) { /* 落到遍历 */ }
    }
    const root = j || (this._props && this._props.blank);
    if (root && root.traverse) {
      root.traverse((obj) => {
        const mats = Array.isArray(obj.material) ? obj.material : (obj.material ? [obj.material] : []);
        for (const m of mats) {
          if (m && 'roughness' in m && (m.metalness == null || m.metalness > 0.3)) m.roughness = r;
        }
      });
    }
  }
  _polishFinish(timedOut) {
    if (this.finished || this._state !== 'polish') return;
    const d = this._data;
    this._stopLoop('polish');
    const avgScratch = d.scratches.reduce((a, b) => a + b, 0) / d.scratches.length;
    const cleared = d.scratches.filter((s) => s < 0.12).length / d.scratches.length;
    const defects = [];
    let loss = 0.02 + d.overheat * 0.12;
    if (avgScratch > 0.22) {
      defects.push(this._defect('remaining-scratches', '划痕未抛净（覆盖不均）',
        clamp01(0.25 + avgScratch * 0.8)));
    }
    if (d.overheat > 0.25) {
      defects.push(this._defect('polish-overheat', '抛光过热变色（原地久压）',
        clamp01(0.3 + d.overheat * 0.7)));
    }
    const surface = clamp01(1 - avgScratch * 0.9 - d.overheat * 0.35);
    const score = clamp01(surface * 0.75 + cleared * 0.25);
    this._applyRoughness(lerp(0.65, 0.07, surface));
    if (this.jewelry && this.jewelry.userData && this.jewelry.userData.setSurface) {
      try { this.jewelry.userData.setSurface(surface); } catch (e) { /* 静默 */ }
    }
    const note = `划痕消除 ${Math.round(cleared * 100)}%，表面光泽 ${Math.round(surface * 100)}%${d.overheat > 0.25 ? '，有过热变色' : ''}`;
    this._play(score > 0.75 ? 'success' : 'fail', { volume: 0.55 });
    this._complete(score, {
      defects, lossGrams: loss, note, surface,
      form: clamp01(score + 0.1), roughness: this._data.roughness,
      timedOut: !!timedOut,
    });
  }
  _updatePolish(dt) {
    if (this._state !== 'polish') return;
    const d = this._data, p = this._props;
    const held = this._held.size > 0 && d.contact;
    const targetSpeed = held ? 13 : 3.2;
    d.wheelSpeed = lerp(d.wheelSpeed, targetSpeed, clamp01(dt * 3));
    p.wheel.rotation.x -= d.wheelSpeed * dt;
    const jewel = this.jewelry || p.blank;
    if (jewel) {
      const k = clamp01(dt * 10);
      jewel.position.x = lerp(jewel.position.x, p.jewelHome.x + this._pointer.x * 0.3, k);
      jewel.position.y = lerp(jewel.position.y, p.jewelHome.y + this._pointer.y * 0.12, k) +
        (held ? Math.sin(this._clock * 47) * 0.003 : 0);
      jewel.position.z = lerp(jewel.position.z, p.jewelHome.z - (held ? 0.26 : 0), k);
      jewel.rotation.z = lerp(jewel.rotation.z, this._pointer.x * -0.22, k);
    }
    p.cloth.position.x = p.clothWork.x + this._pointer.x * 0.3;
    p.cloth.position.y = p.clothWork.y + this._pointer.y * 0.12;
    p.cloth.position.z = p.clothWork.z - (held ? 0.18 : 0);
    if (held) {
      // 压力：按住累积、拖动释放；停滞久压压力冲顶=过热
      const dragRate = clamp((d.dragDX || 0) / Math.max(dt, 0.001), 0, 3);
      d.dragSmooth = lerp(d.dragSmooth || 0, dragRate, clamp01(dt * 5));
      d.pressure = clamp01(d.pressure + dt * (d.dragSmooth > 0.3 ? -0.55 : 0.5));
      const colI = clamp(Math.floor((this._pointer.x + 1) / 2 * 4), 0, 3);
      const row = this._pointer.y > 0 ? 1 : 0;
      const idx = row * 4 + colI;
      // 消除速率：压力适中+移动最快；压力太低几乎不退，太高伤面
      const eff = (0.45 + d.pressure * 0.75) * (d.dragSmooth > 0.12 ? 1 : 0.35);
      d.scratches[idx] = Math.max(0, d.scratches[idx] - dt * 1.1 * eff);
      // 邻块被轮缘带到，缓慢变亮（鼓励覆盖而非死磕一块）
      for (const n of [idx - 1, idx + 1]) {
        if (n >= 0 && n < 8 && Math.floor(n / 4) === row) {
          d.scratches[n] = Math.max(0, d.scratches[n] - dt * 0.22 * eff);
        }
      }
      if (d.pressure > 0.82) { // 过压过热：该块变色缺陷累积
        d.heat[idx] += dt;
        if (d.heat[idx] > 0.7) d.overheat = clamp01(d.overheat + dt * 0.35);
        const contact = new this.THREE.Vector3(
          p.jewelHome.x + this._pointer.x * 0.3, p.jewelHome.y + 0.1, p.machinePos.z + 0.3);
        this._steam.spawn(contact, 1, {
          color: 0xd8b898, speed: 0.3, spread: 0.7, up: 0.9, gravity: 0.4, life: 1, jitter: 0.08,
        });
      }
      const avgScratch = d.scratches.reduce((a, b) => a + b, 0) / 8;
      this._applyRoughness(lerp(0.65, 0.07, 1 - avgScratch));
      const contact = new this.THREE.Vector3(
        p.jewelHome.x + this._pointer.x * 0.3, p.jewelHome.y + 0.12, p.machinePos.z + 0.3);
      this._sparks.spawn(contact, 2, {
        color: 0xffe2a0, speed: 0.85, spread: 1,
        dir: { x: 0.3, y: -0.7, z: 0.5 }, gravity: -2.4, life: 0.45,
      });
      d.dustAcc += dt * 16;
      while (d.dustAcc >= 1) {
        d.dustAcc -= 1;
        this._steam.spawn(contact, 1, {
          color: 0xcbbfa8, speed: 0.3, spread: 0.8,
          dir: { x: 0.2, y: -0.4, z: 0.6 }, gravity: -0.25, life: 1.1, jitter: 0.08,
        });
      }
      const cleared = d.scratches.filter((s) => s < 0.12).length;
      this._reportProgress(1 - avgScratch,
        d.pressure > 0.82 ? '压力过高，要过热变色了——拖动起来！'
          : cleared >= 8 ? '划痕全消，光泽出来了！'
          : `已抛净 ${cleared}/8 块，拖到还暗的区域`);
      if (d.scratches.every((s) => s < 0.1)) { this._polishFinish(false); return; }
    } else {
      d.pressure = Math.max(0, d.pressure - dt * 1.2);
    }
    d.dragDX = 0;
    // 暗斑视觉：透明度/大小随划痕量，热斑转褐
    for (let i = 0; i < 8; i++) {
      const patch = p.patches[i];
      const s = d.scratches[i];
      patch.visible = s > 0.03;
      patch.material.opacity = 0.15 + s * 0.7;
      patch.scale.set(1.25 * (0.4 + s * 0.6), 0.8 * (0.4 + s * 0.6), 0.3);
      if (d.heat[i] > 0.7) patch.material.color.setHex(0x7a4a20);
      patch.position.x = p.jewelHome.x + ((i % 4) - 1.5) * 0.17 + this._pointer.x * 0.3;
      patch.position.y = p.jewelHome.y + (Math.floor(i / 4) - 0.5) * 0.2 + this._pointer.y * 0.12;
    }
    if (p.light) {
      const avgScratch = d.scratches.reduce((a, b) => a + b, 0) / 8;
      p.light.intensity = 0.7 + (1 - avgScratch) * 1.1; // 越亮反光越强
    }
    if (this._clock > d.timeout) this._polishFinish(true);
  }
}

export default ProcessStage;
