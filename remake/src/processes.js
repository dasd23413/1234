// processes.js — 《金匠小铺》重制版五道工序小游戏
// melt 熔炼浇铸 / forge 锻打 / engrave 雕刻 / set 镶嵌 / polish 抛光。
// 无外部依赖、不 import 其他 remake 模块：THREE 由构造参数注入，
// 音频走注入的 AudioEngine（可为 null），评分/进度/震动走 callbacks。
//
// 约定：场景相机大致位于 +Z 方向看向工作台；anchors 为 Vector3
// （benchTop 台面 / furnace 熔炉 / polishMachine 抛光机）。
// 输入坐标 x,y 为 -1..1 归一化（x 右正、y 上正）。

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const easeInOut = (t) => {
  t = clamp(t, 0, 1);
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
};

const METAL_COLORS = {
  gold: 0xd8a83c, yellow: 0xd8a83c, yellowgold: 0xd8a83c,
  rose: 0xd99a7c, rosegold: 0xd99a7c, pink: 0xd99a7c,
  silver: 0xc9ccd4, white: 0xe3e5ea, whitegold: 0xe3e5ea,
  platinum: 0xd6d9de, copper: 0xb87333,
};
const GEM_COLORS = {
  ruby: 0xc1122f, red: 0xc1122f, sapphire: 0x1d4fa3, blue: 0x1d4fa3,
  emerald: 0x0e8a52, green: 0x0e8a52, diamond: 0xeef4ff, white: 0xeef4ff,
  amethyst: 0x7d3fb0, purple: 0x7d3fb0, topaz: 0xe0a51e, yellow: 0xe0a51e,
  aquamarine: 0x54c4c9, pink: 0xe87aa8, opal: 0xdfe8e4, black: 0x22242a,
};

function metalColor(metal) {
  if (typeof metal === 'number') return metal;
  if (typeof metal === 'string') {
    if (/玫瑰/.test(metal)) return METAL_COLORS.rosegold;
    if (/银|白金|铂/.test(metal)) return METAL_COLORS.silver;
    if (/铜/.test(metal)) return METAL_COLORS.copper;
    const key = metal.toLowerCase().replace(/[\s_-]/g, '');
    if (METAL_COLORS[key] != null) return METAL_COLORS[key];
    if (/^#?[0-9a-f]{6}$/i.test(metal)) return parseInt(metal.replace('#', ''), 16);
  }
  return METAL_COLORS.gold;
}

function gemColor(gem) {
  if (typeof gem === 'number') return gem;
  if (typeof gem === 'string') {
    if (/红/.test(gem)) return GEM_COLORS.ruby;
    if (/蓝/.test(gem)) return GEM_COLORS.sapphire;
    if (/绿/.test(gem)) return GEM_COLORS.emerald;
    if (/紫/.test(gem)) return GEM_COLORS.amethyst;
    if (/粉/.test(gem)) return GEM_COLORS.pink;
    if (/黄/.test(gem)) return GEM_COLORS.topaz;
    const key = gem.toLowerCase().replace(/[\s_-]/g, '');
    if (GEM_COLORS[key] != null) return GEM_COLORS[key];
    if (/^#?[0-9a-f]{6}$/i.test(gem)) return parseInt(gem.replace('#', ''), 16);
  }
  return GEM_COLORS.ruby;
}

// --------------------------------------------------------------------
// 内建粒子池：单个 THREE.Points + 环形复用。
// 火花/金屑用加色混合（颜色衰减即淡出），蒸汽/粉尘用普通混合。
// --------------------------------------------------------------------
class ParticlePool {
  constructor(THREE, parent, capacity, additive, size, opacity) {
    this.THREE = THREE;
    this.capacity = capacity;
    this.positions = new Float32Array(capacity * 3);
    this.colors = new Float32Array(capacity * 3);
    this.vel = new Float32Array(capacity * 3);
    this.life = new Float32Array(capacity);      // 剩余寿命
    this.maxLife = new Float32Array(capacity);
    this.gravity = new Float32Array(capacity);
    this.baseColor = new Float32Array(capacity * 3);
    this.cursor = 0;
    for (let i = 0; i < capacity; i++) this.positions[i * 3 + 1] = -999;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    const mat = new THREE.PointsMaterial({
      size: size || 0.035,
      vertexColors: true,
      transparent: true,
      opacity: opacity != null ? opacity : 0.95,
      depthWrite: false,
      sizeAttenuation: true,
    });
    if (additive && THREE.AdditiveBlending != null) mat.blending = THREE.AdditiveBlending;
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    if (parent) parent.add(this.points);
  }

  /**
   * 在 origin 处喷射 count 个粒子。
   * opts: { color, speed, spread, dir:{x,y,z}, up, gravity, life, jitter }
   */
  spawn(origin, count, opts) {
    const o = opts || {};
    const c = new this.THREE.Color(o.color != null ? o.color : 0xffc860);
    const speed = o.speed != null ? o.speed : 0.9;
    const spread = o.spread != null ? o.spread : 1;
    const dir = o.dir || { x: 0, y: 1, z: 0 };
    const jitter = o.jitter != null ? o.jitter : 0.02;
    for (let n = 0; n < count; n++) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % this.capacity;
      const i3 = i * 3;
      this.positions[i3] = origin.x + (Math.random() - 0.5) * jitter * 2;
      this.positions[i3 + 1] = origin.y + (Math.random() - 0.5) * jitter * 2;
      this.positions[i3 + 2] = origin.z + (Math.random() - 0.5) * jitter * 2;
      const s = speed * (0.35 + Math.random() * 0.85);
      this.vel[i3] = (dir.x + (Math.random() - 0.5) * 2 * spread) * s;
      this.vel[i3 + 1] = (dir.y + (Math.random() - 0.5) * 2 * spread + (o.up || 0)) * s;
      this.vel[i3 + 2] = (dir.z + (Math.random() - 0.5) * 2 * spread) * s;
      const life = (o.life || 0.7) * (0.55 + Math.random() * 0.8);
      this.life[i] = life;
      this.maxLife[i] = life;
      this.gravity[i] = o.gravity != null ? o.gravity : -2.4;
      const bright = 0.75 + Math.random() * 0.45;
      this.baseColor[i3] = c.r * bright;
      this.baseColor[i3 + 1] = c.g * bright;
      this.baseColor[i3 + 2] = c.b * bright;
    }
  }

  update(dt) {
    if (!(dt > 0)) return;
    const step = Math.min(dt, 0.1);
    let any = false;
    for (let i = 0; i < this.capacity; i++) {
      if (this.life[i] <= 0) continue;
      any = true;
      this.life[i] -= dt;
      const i3 = i * 3;
      if (this.life[i] <= 0) {
        this.positions[i3 + 1] = -999;
        this.colors[i3] = this.colors[i3 + 1] = this.colors[i3 + 2] = 0;
        continue;
      }
      this.vel[i3 + 1] += this.gravity[i] * step;
      // 轻微空气阻力，蒸汽/粉尘飘得更自然。
      const drag = Math.max(0, 1 - 1.1 * step);
      this.vel[i3] *= drag;
      this.vel[i3 + 2] *= drag;
      this.positions[i3] += this.vel[i3] * step;
      this.positions[i3 + 1] += this.vel[i3 + 1] * step;
      this.positions[i3 + 2] += this.vel[i3 + 2] * step;
      const fade = clamp(this.life[i] / this.maxLife[i], 0, 1);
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

// ====================================================================
// ProcessStage
// ====================================================================
export class ProcessStage {
  /**
   * @param THREE   three.js 命名空间
   * @param scene   THREE.Scene
   * @param anchors { benchTop, furnace, polishMachine } Vector3
   * @param audio   AudioEngine 或 null
   * @param callbacks { onScore(score01, detail), onProgress(p01, hint), onFeedback(kind) }
   */
  constructor(THREE, scene, anchors, audio, callbacks) {
    this.THREE = THREE;
    this.scene = scene;
    this.anchors = anchors || {};
    this.audio = audio || null;
    this.callbacks = callbacks || {};

    this.stage = null;
    this.order = null;
    this.jewelry = null;
    this.focusPoint = new THREE.Vector3(0, 1, 0);
    this.cameraHint = 'bench';
    this.progress = 0;
    this.finished = false;

    this._group = null;       // 本工序道具根节点
    this._sparks = null;      // 加色粒子池（火花/金屑/闪光）
    this._steam = null;       // 普通粒子池（蒸汽/粉尘）
    this._state = 'idle';     // 工序内部状态
    this._clock = 0;          // 工序内累计时间（秒）
    this._stateTime = 0;      // 当前状态持续时间
    this._lastT = null;
    this._pointer = { x: 0, y: 0, down: false };
    this._held = new Set();   // 按住来源：'pointer' | 'action'
    this._scoreSent = false;
    this._lastProgressSent = -1;
    this._lastHintSent = '';
    this._jewelryHome = null; // 首饰原始变换（dispose 时恢复）
    this._props = {};         // 工序道具引用
    this._data = {};          // 工序玩法数据
  }

  // ------------------------------------------------------------------
  // 对外接口
  // ------------------------------------------------------------------

  /**
   * 开始一道工序。stage: melt/forge/engrave/set/polish
   * order: { category, metal, gemColor }
   * jewelry: 已建好的首饰 group（melt/forge 可为 null，用坯料代替）
   */
  start(stage, order, jewelry) {
    this.dispose(); // 清掉上一道工序（如有）
    this.stage = stage;
    this.order = order || {};
    this.jewelry = jewelry || null;
    this.finished = false;
    this._scoreSent = false;
    this.progress = 0;
    this._clock = 0;
    this._stateTime = 0;
    this._lastT = null;
    this._held.clear();
    this._pointer.down = false;
    this._lastProgressSent = -1;
    this._lastHintSent = '';
    this._props = {};
    this._data = {};

    const THREE = this.THREE;
    this._group = new THREE.Group();
    this._group.name = 'process-' + stage;
    if (this.scene) this.scene.add(this._group);
    this._sparks = new ParticlePool(THREE, this._group, 700, true, 0.04, 0.95);
    this._steam = new ParticlePool(THREE, this._group, 500, false, 0.09, 0.32);

    if (this.jewelry) {
      this._jewelryHome = {
        pos: this.jewelry.position.clone(),
        rot: this.jewelry.rotation.clone ? this.jewelry.rotation.clone() : null,
        scale: this.jewelry.scale.clone(),
      };
    }

    switch (stage) {
      case 'melt': this._buildMelt(); break;
      case 'forge': this._buildForge(); break;
      case 'engrave': this._buildEngrave(); break;
      case 'set': this._buildSet(); break;
      case 'polish': this._buildPolish(); break;
      default:
        this.cameraHint = 'bench';
        this.focusPoint.copy(this._anchor('benchTop'));
        this._state = 'done';
        this._finish(0.5, { stage, note: 'unknown-stage' });
        break;
    }
    return this;
  }

  pointerDown(x, y) {
    this._pointer.x = clamp(x || 0, -1, 1);
    this._pointer.y = clamp(y || 0, -1, 1);
    this._pointer.down = true;
    this._press('pointer');
  }

  pointerMove(x, y) {
    const nx = clamp(x || 0, -1, 1);
    const ny = clamp(y || 0, -1, 1);
    const dx = nx - this._pointer.x;
    this._pointer.x = nx;
    this._pointer.y = ny;
    if (this.finished) return;
    if (this.stage === 'engrave' && this._pointer.down) this._engraveTrace();
    if (this.stage === 'polish') this._data.dragDX = (this._data.dragDX || 0) + Math.abs(dx);
  }

  pointerUp() {
    this._pointer.down = false;
    this._release('pointer');
  }

  actionDown() { this._press('action'); }
  actionUp() { this._release('action'); }

  /** 推进动画状态机。t 为外部时钟（秒，可选），dt 为帧间隔（秒）。 */
  update(t, dt) {
    let step = dt;
    if (step == null || !(step >= 0)) {
      step = (t != null && this._lastT != null) ? Math.max(0, t - this._lastT) : 0.016;
    }
    if (t != null) this._lastT = t;
    step = clamp(step, 0, 2); // 容忍快进，但防单帧爆炸
    if (!this._group) return;
    this._clock += step;
    this._stateTime += step;

    switch (this.stage) {
      case 'melt': this._updateMelt(step); break;
      case 'forge': this._updateForge(step); break;
      case 'engrave': this._updateEngrave(step); break;
      case 'set': this._updateSet(step); break;
      case 'polish': this._updatePolish(step); break;
      default: break;
    }
    if (this._sparks) this._sparks.update(step);
    if (this._steam) this._steam.update(step);
  }

  /** 清理道具与粒子、停循环音、恢复首饰原始变换。可重复调用。 */
  dispose() {
    this._stopLoops();
    if (this._sparks) { this._sparks.dispose(); this._sparks = null; }
    if (this._steam) { this._steam.dispose(); this._steam = null; }
    if (this._group) {
      if (this._group.parent) this._group.parent.remove(this._group);
      // 只释放本工序自建道具；jewelry 不挂在 _group 下，不会被误释放。
      this._group.traverse((obj) => {
        if (obj.geometry && obj.geometry.dispose) obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : (obj.material ? [obj.material] : []);
        for (const m of mats) if (m.dispose) m.dispose();
      });
      this._group = null;
    }
    if (this.jewelry && this._jewelryHome) {
      this.jewelry.position.copy(this._jewelryHome.pos);
      if (this._jewelryHome.rot && this.jewelry.rotation.copy) {
        this.jewelry.rotation.copy(this._jewelryHome.rot);
      }
      this.jewelry.scale.copy(this._jewelryHome.scale);
    }
    this._jewelryHome = null;
    this._held.clear();
    this._pointer.down = false;
    this._state = 'idle';
    this._props = {};
  }

  // ------------------------------------------------------------------
  // 通用小工具
  // ------------------------------------------------------------------

  _anchor(name) {
    const a = this.anchors[name];
    const THREE = this.THREE;
    if (!a) return new THREE.Vector3(0, 1, 0);
    if (a.isVector3 || (typeof a.x === 'number' && typeof a.clone === 'function' && !a.getWorldPosition)) {
      return a.clone();
    }
    if (a.getWorldPosition) return a.getWorldPosition(new THREE.Vector3());
    return new THREE.Vector3(a.x || 0, a.y || 0, a.z || 0);
  }

  _mat(color, opts) {
    const o = opts || {};
    return new this.THREE.MeshStandardMaterial({
      color,
      roughness: o.roughness != null ? o.roughness : 0.55,
      metalness: o.metalness != null ? o.metalness : 0.1,
      emissive: o.emissive != null ? o.emissive : 0x000000,
      emissiveIntensity: o.emissiveIntensity != null ? o.emissiveIntensity : 1,
      transparent: !!o.transparent,
      opacity: o.opacity != null ? o.opacity : 1,
      flatShading: !!o.flatShading,
    });
  }

  _mesh(geo, mat, x, y, z, parent) {
    const m = new this.THREE.Mesh(geo, mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = true;
    m.receiveShadow = true;
    (parent || this._group).add(m);
    return m;
  }

  _box(w, h, d, mat, x, y, z, parent) {
    return this._mesh(new this.THREE.BoxGeometry(w, h, d), mat, x, y, z, parent);
  }

  _cyl(rt, rb, h, mat, x, y, z, parent, seg) {
    return this._mesh(
      new this.THREE.CylinderGeometry(rt, rb, h, seg || 28), mat, x, y, z, parent);
  }

  _sphere(r, mat, x, y, z, parent) {
    return this._mesh(new this.THREE.SphereGeometry(r, 24, 18), mat, x, y, z, parent);
  }

  _light(color, intensity, distance, pos) {
    if (!this.THREE.PointLight) return null;
    const l = new this.THREE.PointLight(color, intensity, distance || 4, 1.8);
    l.position.copy(pos);
    this._group.add(l);
    return l;
  }

  _play(name, opts) {
    if (this.audio && this.audio.play) {
      try { this.audio.play(name, opts); } catch (e) { /* 音频不阻断玩法 */ }
    }
  }

  _startLoop(name) {
    if (this.audio && this.audio.startLoop) {
      try { this.audio.startLoop(name); } catch (e) { /* 静默 */ }
    }
  }

  _stopLoop(name) {
    if (this.audio && this.audio.stopLoop) {
      try { this.audio.stopLoop(name); } catch (e) { /* 静默 */ }
    }
  }

  _stopLoops() {
    this._stopLoop('polish');
    this._stopLoop('furnace');
  }

  _reportProgress(p, hint) {
    this.progress = clamp(p, 0, 1);
    if (Math.abs(this.progress - this._lastProgressSent) < 0.002 &&
        hint === this._lastHintSent) return;
    this._lastProgressSent = this.progress;
    this._lastHintSent = hint;
    if (this.callbacks.onProgress) {
      try { this.callbacks.onProgress(this.progress, hint); } catch (e) { /* 静默 */ }
    }
  }

  _feedback(kind) {
    if (this.callbacks.onFeedback) {
      try { this.callbacks.onFeedback(kind); } catch (e) { /* 静默 */ }
    }
  }

  /** 完成结算：只回调一次 onScore。 */
  _finish(score, detail) {
    if (this._scoreSent) return;
    this._scoreSent = true;
    this.finished = true;
    this._state = 'done';
    this._stopLoops();
    this._reportProgress(1, '完成');
    const s = clamp(score, 0, 1);
    if (this.callbacks.onScore) {
      try { this.callbacks.onScore(s, detail || { stage: this.stage }); } catch (e) { /* 静默 */ }
    }
  }

  _setState(state) {
    this._state = state;
    this._stateTime = 0;
  }

  /** 把外部首饰摆到台面上（保留其自身朝向，只挪位置并可选旋转）。 */
  _placeJewelry(pos, rotY) {
    if (!this.jewelry) return;
    this.jewelry.position.copy(pos);
    if (rotY != null) this.jewelry.rotation.y = rotY;
  }

  /** 无首饰时的替代坯料（圆环/圆盘），挂在道具组下随工序清理。 */
  _makeBlank(pos, kind) {
    const THREE = this.THREE;
    const mat = this._mat(metalColor(this.order.metal),
      { roughness: 0.35, metalness: 0.9 });
    let blank;
    if (kind === 'disc') {
      blank = this._cyl(0.34, 0.34, 0.07, mat, pos.x, pos.y, pos.z);
    } else {
      blank = this._mesh(new THREE.TorusGeometry(0.3, 0.085, 18, 40),
        mat, pos.x, pos.y, pos.z);
      blank.rotation.x = Math.PI / 2; // 平躺
    }
    return blank;
  }

  // 按下/松开的统一入口（pointer 与 action 按钮等价，防重复触发）
  _press(source) {
    if (this.finished || !this._group) return;
    const wasHeld = this._held.size > 0;
    this._held.add(source);
    if (this.audio && this.audio.resume) {
      try { this.audio.resume(); } catch (e) { /* 静默 */ }
    }
    switch (this.stage) {
      case 'melt':
        if (this._state === 'heat') this._data.heating = true;
        break;
      case 'forge':
        if (!wasHeld) this._forgeSwing();
        break;
      case 'engrave':
        // 指针按下开始描线；action 按下 = 提前结束结算。
        if (source === 'action') this._engraveFinish();
        else this._engraveTrace();
        break;
      case 'set':
        if (!wasHeld) this._setDrop();
        break;
      case 'polish':
        if (this._state === 'polish' && !wasHeld) this._startLoop('polish');
        break;
      default: break;
    }
  }

  _release(source) {
    const wasHeld = this._held.size > 0;
    this._held.delete(source);
    if (this.finished || !wasHeld || this._held.size > 0) return;
    // 全部松开才触发释放逻辑
    switch (this.stage) {
      case 'melt':
        if (this._state === 'heat' && this._data.heating) this._meltRelease();
        break;
      case 'polish':
        this._stopLoop('polish');
        break;
      default: break;
    }
  }

  // ==================================================================
  // 1) melt 熔炼浇铸
  // ==================================================================

  _buildMelt() {
    const THREE = this.THREE;
    const furnace = this._anchor('furnace');
    const bench = this._anchor('benchTop');
    this.cameraHint = 'furnace';
    // 坩埚在熔炉口上方，模具在旁侧台面上
    const cruciblePos = furnace.clone(); cruciblePos.y += 0.55;
    const moldPos = bench.clone();
    moldPos.x += (furnace.x <= bench.x ? 0.85 : -0.85);
    moldPos.y += 0.12;
    // 若两锚点重合，模具退到坩埚侧下方，保证浇铸动作看得见
    if (moldPos.distanceTo(cruciblePos) < 0.7) {
      moldPos.copy(cruciblePos).add(new THREE.Vector3(0.95, -0.45, 0.25));
    }
    this.focusPoint.copy(cruciblePos).lerp(moldPos, 0.35);

    const darkIron = this._mat(0x2e2a28, { roughness: 0.85, metalness: 0.4 });
    const ceramic = this._mat(0x4a3a30, { roughness: 0.95, metalness: 0.0 });

    // 炉口支架 + 火焰锥（加热时窜高）
    this._cyl(0.42, 0.5, 0.16, darkIron, furnace.x, furnace.y + 0.08, furnace.z);
    const flameMat = new THREE.MeshBasicMaterial({
      color: 0xff7a26, transparent: true, opacity: 0.75, depthWrite: false,
    });
    if (THREE.AdditiveBlending != null) flameMat.blending = THREE.AdditiveBlending;
    const flame = this._mesh(new THREE.ConeGeometry(0.34, 0.62, 24), flameMat,
      furnace.x, furnace.y + 0.42, furnace.z);
    flame.castShadow = false;
    const flameCore = this._mesh(new THREE.ConeGeometry(0.19, 0.44, 20),
      new THREE.MeshBasicMaterial({
        color: 0xffc84d, transparent: true, opacity: 0.85, depthWrite: false,
      }), furnace.x, furnace.y + 0.38, furnace.z);
    flameCore.castShadow = false;

    // 坩埚组（枢轴在埚口，便于浇铸倾斜）
    const crucible = new THREE.Group();
    crucible.position.copy(cruciblePos);
    this._group.add(crucible);
    this._cyl(0.26, 0.17, 0.36, ceramic, 0, -0.18, 0, crucible);
    this._mesh(new THREE.TorusGeometry(0.26, 0.028, 12, 32), darkIron, 0, 0, 0, crucible)
      .rotation.x = Math.PI / 2;
    // 长柄钳
    const handle = this._cyl(0.025, 0.025, 0.85, darkIron, -0.62, 0.1, 0, crucible);
    handle.rotation.z = Math.PI / 2 - 0.18;
    // 埚内金属：颜色随温度 黑→暗红→橙→亮黄
    const metalMat = this._mat(0x1a1512, {
      roughness: 0.45, metalness: 0.6, emissive: 0x000000, emissiveIntensity: 1,
    });
    const metal = this._cyl(0.215, 0.19, 0.1, metalMat, 0, -0.05, 0, crucible);
    // 初始金块（未熔时可见的几块小料）
    const chunkMat = this._mat(metalColor(this.order.metal),
      { roughness: 0.4, metalness: 0.9 });
    const chunks = new THREE.Group();
    crucible.add(chunks);
    [[-0.09, 0.02, 0.03], [0.08, 0.03, -0.05], [0.0, 0.07, 0.08]].forEach((p) => {
      const c = this._box(0.13, 0.09, 0.11, chunkMat, p[0], p[1], p[2], chunks);
      c.rotation.set(Math.random(), Math.random(), Math.random());
    });

    // 模具 + 铸锭（浇铸时金水填满）
    const mold = new THREE.Group();
    mold.position.copy(moldPos);
    this._group.add(mold);
    this._box(0.62, 0.18, 0.44, darkIron, 0, 0, 0, mold);
    this._box(0.48, 0.05, 0.3, this._mat(0x17130f, { roughness: 1 }), 0, 0.09, 0, mold);
    const ingotMat = this._mat(metalColor(this.order.metal), {
      roughness: 0.3, metalness: 0.9, emissive: 0xff8c2a, emissiveIntensity: 0,
    });
    const ingot = this._box(0.44, 0.09, 0.26, ingotMat, 0, 0.1, 0, mold);
    ingot.scale.y = 0.02;
    ingot.visible = false;

    // 金水细流（浇铸时显示，亮橙发光圆柱）
    const streamMat = new THREE.MeshBasicMaterial({ color: 0xffb03a, transparent: true, opacity: 0.95 });
    const stream = this._cyl(0.022, 0.03, 1, streamMat, moldPos.x, moldPos.y + 0.4, moldPos.z);
    stream.castShadow = false;
    stream.visible = false;

    const light = this._light(0xff8c3a, 0.4, 5, cruciblePos.clone().add(new THREE.Vector3(0, 0.3, 0.3)));

    this._props = { crucible, metal, metalMat, chunks, flame, flameCore, mold, ingot, ingotMat, stream, light };
    this._data = {
      temp: 0, heating: false, everHeated: false, score: 0,
      crucibleHome: cruciblePos.clone(), moldPos: moldPos.clone(),
      pourFrom: null, steamAcc: 0, sparkAcc: 0,
    };
    this._setState('heat');
    this._startLoop('furnace');
    this._reportProgress(0, '按住加热，温度到橙黄区松开浇铸');
  }

  _meltColor(temp) {
    // 黑 -> 暗红 -> 橙 -> 亮黄 的分段插值
    const THREE = this.THREE;
    const stops = [
      [0.0, new THREE.Color(0x1a1512)],
      [0.35, new THREE.Color(0x5a1408)],
      [0.55, new THREE.Color(0xb33a0c)],
      [0.75, new THREE.Color(0xf07d16)],
      [0.9, new THREE.Color(0xffb63e)],
      [1.0, new THREE.Color(0xffe27a)],
    ];
    for (let i = 1; i < stops.length; i++) {
      if (temp <= stops[i][0]) {
        const t = (temp - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]);
        return stops[i - 1][1].clone().lerp(stops[i][1], clamp(t, 0, 1));
      }
    }
    return stops[stops.length - 1][1].clone();
  }

  _meltRelease() {
    const d = this._data;
    d.heating = false;
    if (!d.everHeated || d.temp < 0.08) {
      // 几乎没加热就松开：不结算，提示继续（避免误触直接结束）
      this._reportProgress(d.temp, '还没烧热，按住继续加热');
      return;
    }
    // 温度区间评分：0.72–0.88 理想；过低未熔透、过高氧化烧损
    const t = d.temp;
    let score;
    if (t >= 0.72 && t <= 0.88) score = 1 - Math.abs(t - 0.8) / 0.08 * 0.12;
    else if (t < 0.72) score = clamp(0.25 + (t / 0.72) * 0.62, 0.1, 0.87);
    else score = clamp(0.92 - (t - 0.88) / 0.12 * 0.45, 0.4, 0.92);
    d.score = score;
    d.pourFrom = this._props.crucible.position.clone();
    this._setState('pour');
    this._play('pour');
    this._reportProgress(0.9, t > 0.9 ? '烧过头了，赶紧浇铸！' : '浇铸中…');
  }

  _updateMelt(dt) {
    const d = this._data;
    const p = this._props;
    const flicker = 0.85 + Math.sin(this._clock * 23) * 0.08 + Math.sin(this._clock * 41) * 0.07;

    if (this._state === 'heat') {
      if (d.heating && this._held.size > 0) {
        d.temp = clamp(d.temp + dt * 0.24, 0, 1); // 约 3.3 秒到理想区
        d.everHeated = true;
      } else {
        d.temp = clamp(d.temp - dt * 0.045, 0, 1); // 缓慢冷却
      }
      const col = this._meltColor(d.temp);
      p.metalMat.color.copy(col);
      p.metalMat.emissive.copy(col);
      p.metalMat.emissiveIntensity = d.temp * d.temp * 2.2;
      // 金块随熔化缩小下沉，液面微微隆起
      const melt01 = clamp((d.temp - 0.35) / 0.45, 0, 1);
      p.chunks.scale.setScalar(Math.max(0.01, 1 - melt01));
      p.chunks.position.y = -0.06 * melt01;
      p.metal.position.y = -0.05 + melt01 * 0.035;
      const flameScale = (d.heating ? 1.25 : 0.8) * flicker * (0.7 + d.temp * 0.5);
      p.flame.scale.set(1, flameScale, 1);
      p.flameCore.scale.set(1, flameScale * 0.95, 1);
      if (p.light) p.light.intensity = 0.4 + d.temp * 2.4 * flicker;
      // 高温冒火星与热气
      if (d.temp > 0.55) {
        d.sparkAcc += dt * (d.temp - 0.5) * 26;
        while (d.sparkAcc >= 1) {
          d.sparkAcc -= 1;
          const pos = p.crucible.position.clone();
          pos.y += 0.05;
          this._sparks.spawn(pos, 1, {
            color: 0xffa63e, speed: 0.55, spread: 0.5, up: 0.7,
            gravity: -0.6, life: 0.8, jitter: 0.14,
          });
        }
      }
      const hint = d.temp < 0.45 ? '按住加热，金属正在升温…'
        : d.temp < 0.72 ? '快到火候了，盯紧颜色…'
        : d.temp <= 0.88 ? '就是现在！松开浇铸'
        : '过热了！立刻松开';
      this._reportProgress(d.temp, hint);
    } else if (this._state === 'pour') {
      const T = 2.4;
      const k = clamp(this._stateTime / T, 0, 1);
      const moldPos = d.moldPos;
      // 坩埚移至模具上方并倾斜，末段回正
      const moveK = easeInOut(clamp(k / 0.3, 0, 1));
      const backK = easeInOut(clamp((k - 0.82) / 0.18, 0, 1));
      const above = moldPos.clone();
      above.y += 0.78;
      above.x -= 0.18;
      p.crucible.position.copy(d.pourFrom).lerp(above, moveK).lerp(d.crucibleHome, backK);
      const tilt = Math.sin(clamp((k - 0.18) / 0.62, 0, 1) * Math.PI);
      p.crucible.rotation.z = -tilt * 1.85; // 向模具方向倾倒
      p.flame.scale.set(1, 0.55 * flicker, 1);
      p.flameCore.scale.set(1, 0.5 * flicker, 1);
      if (p.light) p.light.intensity = 1.6 * flicker;

      const pouring = k > 0.3 && k < 0.8;
      p.stream.visible = pouring;
      if (pouring) {
        const topY = moldPos.y + 0.72;
        const botY = moldPos.y + 0.16;
        p.stream.position.set(moldPos.x, (topY + botY) / 2, moldPos.z);
        p.stream.scale.set(1 + Math.sin(this._clock * 30) * 0.15, topY - botY, 1);
        p.ingot.visible = true;
        const fill = clamp((k - 0.3) / 0.5, 0, 1);
        p.ingot.scale.y = 0.02 + fill * 0.98;
        p.ingotMat.emissiveIntensity = 1.6 * (1 - fill * 0.4);
        // 浇铸火花 + 蒸汽
        const hit = moldPos.clone(); hit.y += 0.18;
        this._sparks.spawn(hit, 2, {
          color: 0xffc860, speed: 0.7, spread: 1, up: 0.4, gravity: -2.6, life: 0.5,
        });
        d.steamAcc += dt * 22;
        while (d.steamAcc >= 1) {
          d.steamAcc -= 1;
          this._steam.spawn(hit, 1, {
            color: 0xd8dde2, speed: 0.35, spread: 0.6, up: 1.1,
            gravity: 0.55, life: 1.3, jitter: 0.16,
          });
        }
        if (!d.quenched && k > 0.45) {
          d.quenched = true;
          this._play('quench');
          this._feedback('shake');
        }
      }
      if (k >= 1) {
        p.stream.visible = false;
        p.crucible.rotation.z = 0;
        this._finish(d.score, {
          stage: 'melt', temperature: Math.round(d.temp * 1200),
          temp01: d.temp,
        });
      }
    }
  }

  // ==================================================================
  // 2) forge 锻打（节奏挥锤，共 6 锤）
  // ==================================================================

  _buildForge() {
    const THREE = this.THREE;
    const bench = this._anchor('benchTop');
    this.cameraHint = 'forge';
    const anvilPos = bench.clone();
    this.focusPoint.copy(anvilPos).add(new THREE.Vector3(0, 0.45, 0));

    const steel = this._mat(0x565d66, { roughness: 0.38, metalness: 0.9 });
    const darkSteel = this._mat(0x33383f, { roughness: 0.5, metalness: 0.85 });
    const wood = this._mat(0x7a5230, { roughness: 0.85, metalness: 0 });

    // 砧台：木墩 + 砧身 + 砧面 + 羊角
    this._cyl(0.42, 0.48, 0.3, wood, anvilPos.x, anvilPos.y + 0.15, anvilPos.z);
    this._box(0.34, 0.22, 0.34, darkSteel, anvilPos.x, anvilPos.y + 0.41, anvilPos.z);
    this._box(0.95, 0.16, 0.4, steel, anvilPos.x, anvilPos.y + 0.6, anvilPos.z);
    const horn = this._mesh(new THREE.ConeGeometry(0.17, 0.55, 24), steel,
      anvilPos.x + 0.68, anvilPos.y + 0.6, anvilPos.z);
    horn.rotation.z = -Math.PI / 2;

    // 金坯（热锻状态，带橙红余温）
    const blankMat = this._mat(metalColor(this.order.metal), {
      roughness: 0.42, metalness: 0.85, emissive: 0xb33a0c, emissiveIntensity: 0.55,
    });
    const blankPos = anvilPos.clone();
    blankPos.y += 0.76;
    let blank;
    const cat = String(this.order.category || '');
    if (/ring|戒/.test(cat)) {
      blank = this._cyl(0.2, 0.2, 0.16, blankMat, blankPos.x, blankPos.y, blankPos.z);
    } else {
      blank = this._box(0.42, 0.17, 0.3, blankMat, blankPos.x, blankPos.y, blankPos.z);
    }
    blank.rotation.y = 0.3;

    // 锤子：枢轴在柄端，锤头朝向金坯；静止时高高抬起
    const hammer = new THREE.Group();
    hammer.position.set(blankPos.x - 0.15, blankPos.y + 0.12, blankPos.z + 0.62);
    this._group.add(hammer);
    const handle = this._cyl(0.035, 0.042, 0.95, wood, 0, 0.42, 0, hammer);
    handle.rotation.x = 0.12;
    const head = this._box(0.34, 0.2, 0.2, darkSteel, 0.02, 0.88, -0.05, hammer);
    head.rotation.y = 0.15;
    this._box(0.1, 0.16, 0.16, steel, -0.2, 0.88, -0.05, hammer);
    hammer.rotation.x = -0.55; // 抬起姿态（锤头在金坯上方后侧）

    // 节奏目标圈：随节拍收缩，缩到金坯大小时敲下最佳
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffd98a, transparent: true, opacity: 0.85, depthWrite: false,
    });
    const ring = this._mesh(new THREE.TorusGeometry(0.34, 0.016, 10, 48), ringMat,
      blankPos.x, blankPos.y + 0.12, blankPos.z);
    ring.rotation.x = Math.PI / 2;
    ring.castShadow = false;

    const light = this._light(0xff9a4a, 0.9, 4, blankPos.clone().add(new THREE.Vector3(0, 0.5, 0.5)));

    this._props = { blank, blankMat, hammer, ring, ringMat, light, blankPos };
    this._data = {
      hits: 0, totalHits: 6, beatInterval: 0.9,
      nextBeat: 1.0,          // 第一拍在开始后 1 秒（留反应时间）
      scores: [], swingTime: -1, contactDone: true, lastSwingAt: -9,
    };
    this._setState('forge');
    this._reportProgress(0, '看准收缩的金圈，圈最小的瞬间敲下（共 6 锤）');
  }

  _forgeSwing() {
    const d = this._data;
    if (this._state !== 'forge') return;
    if (this._clock - d.lastSwingAt < 0.28) return; // 防连点/双通道重复
    if (d.hits >= d.totalHits) return;
    d.lastSwingAt = this._clock;
    // 以按下瞬间与最近节拍的偏差评分
    const dev = Math.abs(this._clock - d.nextBeat);
    const s = clamp(1 - dev / 0.45, 0.05, 1);
    d.scores.push(s);
    d.hits += 1;
    d.nextBeat += d.beatInterval;
    // 若玩家提前太多敲，下一拍仍按原节拍网格走，避免越敲越乱
    if (d.nextBeat < this._clock + 0.35) d.nextBeat = this._clock + d.beatInterval;
    d.swingTime = 0;
    d.contactDone = false;
    const hint = dev < 0.09 ? '完美一锤！' : dev < 0.2 ? '不错的节奏' : dev < 0.35 ? '有点偏…' : '敲早/晚了';
    this._reportProgress(d.hits / d.totalHits,
      d.hits >= d.totalHits ? '最后一锤！' : `${hint}（${d.hits}/${d.totalHits}）`);
  }

  _forgeContact() {
    const p = this._props;
    const d = this._data;
    this._play('hammer');
    this._feedback('shake');
    const pos = p.blankPos.clone();
    pos.y += 0.1;
    this._sparks.spawn(pos, 26, {
      color: 0xffc860, speed: 1.5, spread: 1, up: 0.55, gravity: -3.2, life: 0.55,
    });
    this._sparks.spawn(pos, 10, {
      color: 0xfff0b0, speed: 0.8, spread: 1, up: 0.8, gravity: -2, life: 0.4,
    });
    // 坯料被压扁延展，并微微转个角度（像师傅翻面）
    p.blank.scale.y = Math.max(0.42, p.blank.scale.y * 0.87);
    p.blank.scale.x *= 1.08;
    p.blank.scale.z *= 1.06;
    p.blank.rotation.y += (d.hits % 2 === 0 ? 0.22 : -0.16);
    p.blankMat.emissiveIntensity = 1.15; // 敲击处短暂更亮，随后冷却
    if (p.light) p.light.intensity = 2.0;
    if (d.hits >= d.totalHits) {
      this._setState('forgeDone');
    }
  }

  _updateForge(dt) {
    const d = this._data;
    const p = this._props;

    // 漏拍：超过节拍 0.45 秒没敲，记一次失误并推进节拍，避免卡死
    if (this._state === 'forge' && d.hits < d.totalHits &&
        this._clock > d.nextBeat + 0.45 && d.swingTime < 0) {
      d.scores.push(0.05);
      d.hits += 1;
      d.nextBeat += d.beatInterval;
      if (d.nextBeat < this._clock + 0.35) d.nextBeat = this._clock + d.beatInterval;
      this._reportProgress(d.hits / d.totalHits,
        d.hits >= d.totalHits ? '收尾…' : `漏了一拍（${d.hits}/${d.totalHits}）`);
      if (d.hits >= d.totalHits) this._setState('forgeDone');
    }

    // 目标圈：从大缩到金坯尺寸，节拍点最小，随后重置
    const phase = clamp(1 - (d.nextBeat - this._clock) / d.beatInterval, 0, 1);
    const ringScale = lerp(1.85, 1.0, phase);
    p.ring.scale.set(ringScale, ringScale, 1);
    p.ringMat.opacity = this._state === 'forge' ? 0.35 + phase * 0.6 : 0;
    p.ring.visible = this._state === 'forge';
    const dev = Math.abs(this._clock - d.nextBeat);
    p.ringMat.color.setHex(dev < 0.1 ? 0x9dff8a : 0xffd98a);

    // 锤子动画：抬起待命（轻微呼吸）→ 下砸 0.09s → 接触 → 回弹抬起
    if (d.swingTime >= 0) {
      d.swingTime += dt;
      const t = d.swingTime;
      if (t < 0.09) {
        const k = t / 0.09;
        p.hammer.rotation.x = lerp(-0.55, 0.62, k * k); // 加速下砸
      } else {
        if (!d.contactDone) {
          d.contactDone = true;
          p.hammer.rotation.x = 0.62;
          this._forgeContact();
        }
        const k = clamp((t - 0.09) / 0.42, 0, 1);
        // 回弹带一点过冲
        p.hammer.rotation.x = lerp(0.62, -0.55, easeOut(k)) +
          Math.sin(k * Math.PI) * -0.06;
        if (k >= 1) d.swingTime = -1;
      }
    } else {
      p.hammer.rotation.x = -0.55 + Math.sin(this._clock * 2.2) * 0.045;
    }

    // 坯料余温缓慢冷却
    p.blankMat.emissiveIntensity = Math.max(0.35,
      p.blankMat.emissiveIntensity - dt * 0.55);
    if (p.light) p.light.intensity = Math.max(0.8, p.light.intensity - dt * 3);

    if (this._state === 'forgeDone' && this._stateTime > 0.65) {
      const avg = d.scores.length
        ? d.scores.reduce((a, b) => a + b, 0) / d.totalHits : 0.5;
      this._finish(clamp(avg, 0.05, 1), {
        stage: 'forge', hits: d.hits, beatScores: d.scores.slice(),
      });
    }
  }

  // ==================================================================
  // 3) engrave 雕刻（沿纹样拖动描线）
  // ==================================================================

  _engravePattern(center) {
    // 按品类生成纹样点列：戒指走圆弧、项链/手镯走波浪、其余走螺旋
    const cat = String(this.order.category || '');
    const pts = [];
    const N = 72;
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1);
      let x, z;
      if (/ring|戒/.test(cat)) {
        const a = -Math.PI * 0.85 + t * Math.PI * 1.7;
        x = Math.cos(a) * 0.34;
        z = Math.sin(a) * 0.34;
      } else if (/necklace|bracelet|项链|手链|手镯/.test(cat)) {
        x = lerp(-0.48, 0.48, t);
        z = Math.sin(t * Math.PI * 4) * 0.16;
      } else {
        const a = t * Math.PI * 4.2;
        const r = 0.06 + t * 0.34;
        x = Math.cos(a) * r;
        z = Math.sin(a) * r;
      }
      pts.push(new this.THREE.Vector3(center.x + x, center.y, center.z + z));
    }
    return pts;
  }

  _buildEngrave() {
    const THREE = this.THREE;
    const bench = this._anchor('benchTop');
    this.cameraHint = 'benchClose';
    const padPos = bench.clone();
    padPos.y += 0.1;
    this.focusPoint.copy(padPos).add(new THREE.Vector3(0, 0.18, 0));

    // 皮垫
    this._cyl(0.62, 0.68, 0.12, this._mat(0x5a3d2a, { roughness: 0.95 }),
      padPos.x, padPos.y, padPos.z);
    this._cyl(0.55, 0.55, 0.03, this._mat(0x6e4c34, { roughness: 0.9 }),
      padPos.x, padPos.y + 0.07, padPos.z);

    const jewelPos = padPos.clone();
    jewelPos.y += 0.16;
    if (this.jewelry) this._placeJewelry(jewelPos, 0);
    else this._makeBlank(jewelPos, 'disc');

    // 纹样轨迹：淡色引导线 + 已刻部分的发光金点
    const traceY = jewelPos.y + 0.14;
    const center = new THREE.Vector3(padPos.x, traceY, padPos.z);
    const points = this._engravePattern(center);
    const lineGeo = new THREE.BufferGeometry().setFromPoints(points);
    const guide = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({
      color: 0x8a93a3, transparent: true, opacity: 0.45,
    }));
    this._group.add(guide);

    const donePositions = new Float32Array(points.length * 3);
    for (let i = 0; i < points.length; i++) donePositions[i * 3 + 1] = -999;
    const doneGeo = new THREE.BufferGeometry();
    doneGeo.setAttribute('position', new THREE.BufferAttribute(donePositions, 3));
    const doneMat = new THREE.PointsMaterial({
      color: 0xffd76a, size: 0.045, transparent: true, opacity: 0.98,
      depthWrite: false, sizeAttenuation: true,
    });
    if (THREE.AdditiveBlending != null) doneMat.blending = THREE.AdditiveBlending;
    const donePoints = new THREE.Points(doneGeo, doneMat);
    donePoints.frustumCulled = false;
    this._group.add(donePoints);

    // 雕刻刀：木柄 + 钢尖，刀尖指向轨迹点
    const knife = new THREE.Group();
    this._group.add(knife);
    const grip = this._cyl(0.04, 0.05, 0.42, this._mat(0x8a5a34, { roughness: 0.8 }),
      0, 0.3, 0, knife);
    grip.rotation.z = 0.5;
    const blade = this._mesh(new THREE.ConeGeometry(0.035, 0.24, 14),
      this._mat(0xb9c0ca, { roughness: 0.25, metalness: 0.95 }), 0.1, 0.1, 0, knife);
    blade.rotation.z = 2.65; // 尖朝下前方
    knife.position.copy(points[0]).add(new THREE.Vector3(0, 0.06, 0));

    this._props = { knife, points, donePositions, doneGeo, center, padPos };
    this._data = {
      covered: new Array(points.length).fill(false),
      coveredCount: 0, lastSoundAt: -9, lastIndex: 0, timeout: 35,
    };
    this._setState('engrave');
    this._reportProgress(0, '按住并沿淡色纹样拖动雕刻刀');
  }

  _engraveTrace() {
    if (this._state !== 'engrave' || this.finished) return;
    const p = this._props;
    const d = this._data;
    // 指针归一化坐标映射到垫面平面（y 上 = 远离相机 = -z）
    const target = new this.THREE.Vector3(
      p.center.x + this._pointer.x * 0.62,
      p.center.y,
      p.center.z - this._pointer.y * 0.5);
    // 找最近轨迹点
    let best = -1;
    let bestDist = Infinity;
    for (let i = 0; i < p.points.length; i++) {
      const dist = target.distanceTo(p.points[i]);
      if (dist < bestDist) { bestDist = dist; best = i; }
    }
    if (best < 0) return;
    // 刀尖跟随最近轨迹点（吸附），略带抬起
    p.knife.position.copy(p.points[best]).add(new this.THREE.Vector3(0, 0.05, 0));
    p.knife.rotation.y = Math.sin(this._clock * 9) * 0.06; // 刻划微颤
    d.lastIndex = best;
    if (bestDist > 0.34) return; // 离纹样太远，不算刻到

    // 覆盖该点及邻近点（刀口宽度）
    let newly = 0;
    for (let i = Math.max(0, best - 2); i <= Math.min(p.points.length - 1, best + 2); i++) {
      if (!d.covered[i]) {
        d.covered[i] = true;
        d.coveredCount += 1;
        newly += 1;
        p.donePositions[i * 3] = p.points[i].x;
        p.donePositions[i * 3 + 1] = p.points[i].y + 0.012;
        p.donePositions[i * 3 + 2] = p.points[i].z;
      }
    }
    if (newly > 0) {
      p.doneGeo.attributes.position.needsUpdate = true;
      // 金屑飞溅
      this._sparks.spawn(p.points[best], 3, {
        color: 0xffd76a, speed: 0.35, spread: 1, up: 0.5, gravity: -1.6, life: 0.45,
      });
    }
    // 刮擦声节流（约每 0.13 秒一声）
    if (this._clock - d.lastSoundAt > 0.13) {
      d.lastSoundAt = this._clock;
      this._play('engrave');
    }
    const coverage = d.coveredCount / p.points.length;
    this._reportProgress(coverage,
      coverage < 0.85 ? `已雕刻 ${Math.round(coverage * 100)}%，沿纹样继续`
        : '纹样完成！');
    if (coverage >= 0.85) this._engraveFinish();
  }

  _engraveFinish() {
    if (this._state !== 'engrave' || this.finished) return;
    const coverage = this._data.coveredCount / this._props.points.length;
    // 覆盖率映射评分：85% 视为满分线
    const score = clamp(0.15 + (coverage / 0.85) * 0.85, 0.1, 1);
    this._play('success', { volume: 0.6 });
    this._finish(score, { stage: 'engrave', coverage });
  }

  _updateEngrave(dt) {
    // 未按下时刀悬停在起点附近轻晃，提示可操作
    if (!this._pointer.down && this._state === 'engrave') {
      const p = this._props;
      const base = p.points[this._data.lastIndex] || p.points[0];
      p.knife.position.set(base.x, base.y + 0.1 + Math.sin(this._clock * 2.4) * 0.02, base.z);
    }
    // 超时保护：自动按当前覆盖率结算，避免卡死
    if (this._state === 'engrave' && this._clock > this._data.timeout) {
      this._engraveFinish();
    }
  }

  // ==================================================================
  // 4) set 镶嵌（摆动对齐，点按落座）
  // ==================================================================

  _buildSet() {
    const THREE = this.THREE;
    const bench = this._anchor('benchTop');
    this.cameraHint = 'benchClose';
    const padPos = bench.clone();
    padPos.y += 0.1;
    this.focusPoint.copy(padPos).add(new THREE.Vector3(0, 0.35, 0));

    // 戒座垫 + 固定座
    this._cyl(0.55, 0.62, 0.12, this._mat(0x3d3a44, { roughness: 0.9 }),
      padPos.x, padPos.y, padPos.z);
    const jewelPos = padPos.clone();
    jewelPos.y += 0.22;
    if (this.jewelry) this._placeJewelry(jewelPos, 0);
    else {
      const ring = this._makeBlank(jewelPos, 'ring');
      ring.position.y += 0.05;
    }

    // 戒座（爪镶底座）：小圆台 + 四爪
    const seatPos = padPos.clone();
    seatPos.y += 0.52;
    const metalMat = this._mat(metalColor(this.order.metal),
      { roughness: 0.28, metalness: 0.92 });
    this._cyl(0.16, 0.2, 0.09, metalMat, seatPos.x, seatPos.y - 0.1, seatPos.z);
    const claws = [];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const clawPivot = new THREE.Group();
      clawPivot.position.set(
        seatPos.x + Math.cos(a) * 0.15, seatPos.y - 0.06, seatPos.z + Math.sin(a) * 0.15);
      clawPivot.rotation.y = -a + Math.PI / 2;
      this._group.add(clawPivot);
      const claw = this._cyl(0.018, 0.026, 0.24, metalMat, 0, 0.12, 0, clawPivot);
      claw.rotation.x = 0.42; // 初始外张
      claws.push(claw);
    }

    // 对齐指示圈（宝石投影位置）：对齐时变绿
    const guideMat = new THREE.MeshBasicMaterial({
      color: 0xffd98a, transparent: true, opacity: 0.8, depthWrite: false,
    });
    const guide = this._mesh(new THREE.TorusGeometry(0.17, 0.014, 10, 40), guideMat,
      seatPos.x, seatPos.y + 0.02, seatPos.z);
    guide.rotation.x = Math.PI / 2;
    guide.castShadow = false;

    // 宝石 + 镊子组（左右摆动）
    const gemGroup = new THREE.Group();
    this._group.add(gemGroup);
    const gColor = gemColor(this.order.gemColor);
    const gemMat = this._mat(gColor, {
      roughness: 0.08, metalness: 0.1, emissive: gColor,
      emissiveIntensity: 0.35, transparent: true, opacity: 0.94, flatShading: true,
    });
    const gemGeo = THREE.OctahedronGeometry
      ? new THREE.OctahedronGeometry(0.17, 0)
      : new THREE.SphereGeometry(0.15, 18, 14);
    const gem = this._mesh(gemGeo, gemMat, 0, 0, 0, gemGroup);
    gem.scale.y = 1.25;
    // 镊子：两片钢片从上方收拢夹住宝石
    const steel = this._mat(0xaab2bd, { roughness: 0.3, metalness: 0.95 });
    [-1, 1].forEach((side) => {
      const arm = this._box(0.035, 0.78, 0.07, steel, side * 0.13, 0.48, 0, gemGroup);
      arm.rotation.z = side * -0.16;
    });
    this._box(0.3, 0.07, 0.09, steel, 0, 0.88, 0, gemGroup); // 镊子柄桥

    const light = this._light(0xffffff, 0.7, 4,
      seatPos.clone().add(new THREE.Vector3(0.4, 0.8, 0.6)));

    this._props = { gemGroup, gem, gemMat, claws, guide, guideMat, seatPos, light };
    this._data = {
      swingAmp: 0.42, swingSpeed: 2.1, offset: 0, score: 0,
      dropFrom: null, seated: false,
    };
    this._setState('aim');
    this._reportProgress(0, '宝石在摆动，对准戒座中心时点按落座');
  }

  _setDrop() {
    if (this._state !== 'aim') return;
    const d = this._data;
    const dev = Math.abs(d.offset) / d.swingAmp; // 0 正中 ~ 1 最偏
    d.score = clamp(1 - dev * 0.85, 0.15, 1);
    d.dropFrom = this._props.gemGroup.position.clone();
    this._setState('drop');
    this._reportProgress(0.7, dev < 0.12 ? '正中！落座中…' : dev < 0.4 ? '落座中…' : '有点偏，落座中…');
  }

  _updateSet(dt) {
    const d = this._data;
    const p = this._props;
    const seat = p.seatPos;

    if (this._state === 'aim') {
      // 宝石被镊子夹着左右摆动，带轻微上下浮动与倾斜
      d.offset = Math.sin(this._clock * d.swingSpeed) * d.swingAmp;
      p.gemGroup.position.set(
        seat.x + d.offset,
        seat.y + 0.55 + Math.sin(this._clock * d.swingSpeed * 2) * 0.03,
        seat.z);
      p.gemGroup.rotation.z = Math.cos(this._clock * d.swingSpeed) * 0.14;
      p.gem.rotation.y += dt * 1.4;
      const dev = Math.abs(d.offset) / d.swingAmp;
      p.guideMat.color.setHex(dev < 0.14 ? 0x9dff8a : dev < 0.4 ? 0xffd98a : 0xff9a7a);
      p.guide.position.x = seat.x + d.offset; // 投影圈跟随宝石
      const gs = 1 + dev * 0.5;
      p.guide.scale.set(gs, gs, 1);
      this._reportProgress(1 - dev * 0.6,
        dev < 0.14 ? '就是现在，点按落座！' : '宝石在摆动，对准戒座中心时点按落座');
    } else if (this._state === 'drop') {
      const T = 0.85;
      const k = clamp(this._stateTime / T, 0, 1);
      const target = seat.clone();
      target.y += 0.06;
      // 先横移对中，再加速下落（重力感）
      const pos = d.dropFrom.clone();
      pos.x = lerp(d.dropFrom.x, target.x, easeOut(clamp(k / 0.55, 0, 1)));
      pos.z = lerp(d.dropFrom.z, target.z, easeOut(clamp(k / 0.55, 0, 1)));
      const fallK = clamp((k - 0.25) / 0.75, 0, 1);
      pos.y = lerp(d.dropFrom.y, target.y, fallK * fallK);
      p.gemGroup.position.copy(pos);
      p.gemGroup.rotation.z *= (1 - k);
      p.guideMat.opacity = 0.8 * (1 - k);
      if (k >= 1 && !d.seated) {
        d.seated = true;
        this._play('gemSet');
        this._feedback('shake');
        const flashPos = seat.clone();
        flashPos.y += 0.12;
        this._sparks.spawn(flashPos, 34, {
          color: 0xffffff, speed: 0.9, spread: 1, up: 0.5, gravity: -0.8, life: 0.7,
        });
        this._sparks.spawn(flashPos, 18, {
          color: gemColor(this.order.gemColor), speed: 0.6, spread: 1,
          up: 0.6, gravity: -0.6, life: 0.9,
        });
        if (p.light) p.light.intensity = 2.6;
        this._setState('clamp');
      }
    } else if (this._state === 'clamp') {
      // 四爪合拢抱紧宝石，镊子松开上提淡出（上移）
      const k = clamp(this._stateTime / 0.8, 0, 1);
      for (const claw of p.claws) claw.rotation.x = lerp(0.42, -0.18, easeInOut(k));
      p.gemGroup.position.y = seat.y + 0.06 + easeInOut(k) * 0.0; // 宝石不动
      p.gemMat.emissiveIntensity = 0.35 + Math.sin(k * Math.PI) * 0.9;
      if (p.light) p.light.intensity = Math.max(0.7, p.light.intensity - dt * 3);
      if (this._stateTime > 1.05) {
        this._finish(d.score, {
          stage: 'set', alignment: clamp(1 - Math.abs(d.offset) / d.swingAmp, 0, 1),
        });
      }
    }
  }

  // ==================================================================
  // 5) polish 抛光（按住拖动接触抛光轮）
  // ==================================================================

  _buildPolish() {
    const THREE = this.THREE;
    const machine = this._anchor('polishMachine');
    this.cameraHint = 'polishMachine';
    const wheelPos = machine.clone();
    wheelPos.y += 0.55;
    this.focusPoint.copy(wheelPos).add(new THREE.Vector3(0, 0.05, 0.25));

    const bodyMat = this._mat(0x3f6b6e, { roughness: 0.45, metalness: 0.6 });
    const steel = this._mat(0x9aa2ac, { roughness: 0.32, metalness: 0.92 });
    const darkSteel = this._mat(0x33383f, { roughness: 0.5, metalness: 0.85 });

    // 机身：底座 + 电机筒 + 支架
    this._box(1.0, 0.22, 0.7, darkSteel, machine.x, machine.y + 0.11, machine.z);
    const motor = this._cyl(0.3, 0.3, 0.85, bodyMat, machine.x - 0.1, wheelPos.y, machine.z - 0.18);
    motor.rotation.z = Math.PI / 2;
    this._box(0.16, 0.5, 0.16, darkSteel, machine.x - 0.45, machine.y + 0.42, machine.z - 0.18);
    this._box(0.16, 0.5, 0.16, darkSteel, machine.x + 0.28, machine.y + 0.42, machine.z - 0.18);
    // 防护罩半弧（简化为斜板）
    const guard = this._box(0.95, 0.06, 0.55, steel, machine.x + 0.05, wheelPos.y + 0.52, machine.z - 0.02);
    guard.rotation.x = 0.35;

    // 抛光轮：轴沿 X，轮面朝向操作者（+Z 侧可见轮缘与侧面）
    const wheel = new THREE.Group();
    wheel.position.set(machine.x + 0.42, wheelPos.y, machine.z);
    this._group.add(wheel);
    const wheelMat = this._mat(0xb8a88e, { roughness: 0.95, metalness: 0 });
    const disc = this._cyl(0.46, 0.46, 0.2, wheelMat, 0, 0, 0, wheel, 40);
    disc.rotation.z = Math.PI / 2; // 圆柱轴转到 X
    const hub = this._cyl(0.11, 0.11, 0.28, steel, 0, 0, 0, wheel);
    hub.rotation.z = Math.PI / 2;
    // 轮面标记点，让旋转看得见
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      this._sphere(0.035, darkSteel, 0.11, Math.cos(a) * 0.32, Math.sin(a) * 0.32, wheel);
    }
    // 备用小轮（左侧，静止装饰）
    const wheel2 = this._cyl(0.34, 0.34, 0.16, this._mat(0x8e8272, { roughness: 0.95 }),
      machine.x - 0.62, wheelPos.y, machine.z);
    wheel2.rotation.z = Math.PI / 2;

    // 首饰悬在轮面前方，玩家按住时贴上去
    const jewelHome = new THREE.Vector3(wheel.position.x, wheelPos.y - 0.05, machine.z + 0.62);
    let blank = null;
    if (this.jewelry) this._placeJewelry(jewelHome, 0);
    else blank = this._makeBlank(jewelHome, 'ring');

    const light = this._light(0xfff2dd, 0.8, 4,
      wheelPos.clone().add(new THREE.Vector3(0.3, 0.7, 0.9)));

    this._props = { wheel, wheelMat, jewelHome, blank, light, machinePos: machine.clone() };
    this._data = {
      polish01: 0, contactTime: 0, dragDX: 0,
      bins: new Array(8).fill(0), // 左右拖动覆盖分箱（均匀度）
      wheelSpeed: 2.2, roughness: 0.65, timeout: 35, dustAcc: 0,
    };
    this._applyRoughness(0.65);
    this._setState('polish');
    this._reportProgress(0, '按住并左右拖动，让首饰贴着抛光轮');
  }

  _applyRoughness(r) {
    this._data.roughness = r;
    const j = this.jewelry;
    if (j && j.userData) {
      if (typeof j.userData.setRoughness === 'function') {
        try { j.userData.setRoughness(r); return; } catch (e) { /* 落到遍历 */ }
      }
    }
    const root = j || this._props.blank;
    if (root && root.traverse) {
      root.traverse((obj) => {
        const mats = Array.isArray(obj.material) ? obj.material : (obj.material ? [obj.material] : []);
        for (const m of mats) {
          if (m && 'roughness' in m && (m.metalness == null || m.metalness > 0.3)) {
            m.roughness = r;
          }
        }
      });
    }
  }

  _polishFinish(timedOut) {
    if (this.finished) return;
    const d = this._data;
    this._stopLoop('polish');
    // 完成即 0.75 起步 + 拖动覆盖均匀度 bonus（最多 +0.25）
    const coveredBins = d.bins.filter((b) => b > 0.15).length;
    const uniformity = coveredBins / d.bins.length;
    let score = 0.75 + uniformity * 0.25;
    if (timedOut) score = clamp(0.3 + d.polish01 * 0.55 + uniformity * 0.1, 0.1, 0.9);
    this._applyRoughness(lerp(0.65, 0.08, d.polish01));
    this._play('success', { volume: 0.6 });
    this._finish(score, {
      stage: 'polish', polish01: d.polish01, uniformity,
      roughness: this._data.roughness, timedOut: !!timedOut,
    });
  }

  _updatePolish(dt) {
    if (this._state !== 'polish') return;
    const d = this._data;
    const p = this._props;
    const held = this._held.size > 0;

    // 轮速：接触时被"吃住"略降、松开回升到怠速
    const targetSpeed = held ? 13 : 3.2;
    d.wheelSpeed = lerp(d.wheelSpeed, targetSpeed, clamp(dt * 3, 0, 1));
    p.wheel.rotation.x -= d.wheelSpeed * dt;

    // 首饰位置：左右跟随指针，按住时贴近轮面（z 减小），带接触微震
    const jewel = this.jewelry || p.blank;
    if (jewel) {
      const tx = p.jewelHome.x + this._pointer.x * 0.34;
      const ty = p.jewelHome.y + this._pointer.y * 0.14;
      const tz = p.jewelHome.z - (held ? 0.3 : 0);
      const k = clamp(dt * 10, 0, 1);
      jewel.position.x = lerp(jewel.position.x, tx, k);
      jewel.position.y = lerp(jewel.position.y, ty, k) +
        (held ? Math.sin(this._clock * 47) * 0.004 : 0);
      jewel.position.z = lerp(jewel.position.z, tz, k);
      jewel.rotation.z = lerp(jewel.rotation.z, this._pointer.x * -0.25, k);
    }

    if (held) {
      // 接触推进：左右拖动越活跃推进越快；原地按住推进很慢（鼓励均匀拖动）
      const dragRate = clamp(d.dragDX / Math.max(dt, 0.001), 0, 3); // 归一化坐标/秒
      const rate = 0.055 + clamp(dragRate, 0, 1.6) * 0.085;
      d.polish01 = clamp(d.polish01 + dt * rate, 0, 1);
      d.contactTime += dt;
      // 覆盖分箱：指针 x 落入哪一格就记接触时长
      const bin = clamp(Math.floor((this._pointer.x + 1) / 2 * d.bins.length),
        0, d.bins.length - 1);
      d.bins[bin] += dt;
      // 粗糙度 0.65 -> 0.08
      this._applyRoughness(lerp(0.65, 0.08, d.polish01));
      // 接触点火花/粉尘（轮缘与首饰之间）
      const contact = new this.THREE.Vector3(
        p.jewelHome.x + this._pointer.x * 0.34,
        p.jewelHome.y + 0.12,
        p.machinePos.z + 0.3);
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
      this._reportProgress(d.polish01,
        d.polish01 < 0.5 ? '贴住轮面，左右均匀拖动…' :
        d.polish01 < 0.9 ? '越来越亮了，继续均匀抛光…' : '快好了，最后几下…');
      if (d.polish01 >= 1) { this._polishFinish(false); return; }
    }
    d.dragDX = 0;

    // 超时保护：自动结算，避免卡死
    if (this._clock > d.timeout) this._polishFinish(true);
  }
}

export default ProcessStage;
