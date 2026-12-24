// camera.js — 《金匠小铺》重制版：相机导演
// 无外部依赖（不 import THREE，只操作 camera.position / camera.lookAt）。
//   const director = new CameraDirector(camera);
//   director.goTo('bench', { duration: 1.6 });
//   director.startOrbit(targetVec, radius, height, speed); director.stopOrbit();
//   director.setAspect(w / h);          // 竖屏自动拉远
//   director.update(dt, t);             // 每帧调用
// 场景约定：工作台在原点附近，台面高约 0.95，顾客站在 +X 侧，熔炉在 -X 后方。

const clamp = (v, a, b) => Math.min(b, Math.max(a, b));
const lerp = (a, b, t) => a + (b - a) * t;
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function vec(v, fallback = { x: 0, y: 0, z: 0 }) {
  if (!v) return { ...fallback };
  return { x: v.x ?? fallback.x, y: v.y ?? fallback.y, z: v.z ?? fallback.z };
}

// 预设机位：pos 相机位置 / target 注视点
export const CAMERA_PRESETS = {
  // 主菜单：工作室全景，缓慢漂移
  menu:     { pos: { x: 4.6, y: 2.8, z: 6.2 },  target: { x: -0.4, y: 1.05, z: -1.1 } },
  // 经营全景
  workshop: { pos: { x: 3.9, y: 2.6, z: 5.6 },  target: { x: -0.3, y: 1.0, z: -1.0 } },
  // 工作台中景（加工 / 对话）台面加工点 (0,1.08,-0.8)
  bench:    { pos: { x: 1.7, y: 1.95, z: 1.9 }, target: { x: 0, y: 1.05, z: -0.8 } },
  // 加工近景（看清首饰与工具）
  closeup:  { pos: { x: 1.35, y: 1.95, z: 1.25 }, target: { x: 0, y: 1.02, z: -0.8 } },
  // 特写（镶嵌 / 抛光细节）
  detail:   { pos: { x: 0.95, y: 1.75, z: 0.75 }, target: { x: 0, y: 1.02, z: -0.8 } },
  // 成品展示（配合 startOrbit 旋转，或首饰自身旋转）
  showcase: { pos: { x: 1.5, y: 1.85, z: 1.35 }, target: { x: 0, y: 1.05, z: -0.8 } },
  // 交付顾客（顾客站位 (1.7,0,1.55)，金匠在台后）
  delivery: { pos: { x: 3.4, y: 2.0, z: 4.3 }, target: { x: 0.7, y: 1.1, z: 0.2 } },
  // 熔炼近景（熔炉锚点 (-4.75,0.75,-1.55)）
  furnace:  { pos: { x: -2.9, y: 1.7, z: 0.6 }, target: { x: -4.6, y: 0.85, z: -1.4 } },
};

export class CameraDirector {
  constructor(camera, opts = {}) {
    this.camera = camera;
    this.presets = CAMERA_PRESETS;
    this.current = opts.preset && CAMERA_PRESETS[opts.preset] ? opts.preset : 'menu';
    const preset = CAMERA_PRESETS[this.current];
    // basePos/baseTarget 是未做竖屏拉远的逻辑机位，实际相机位置每帧由此导出
    this.basePos = vec(preset.pos);
    this.baseTarget = vec(preset.target);
    this.transition = null;   // {fromPos, fromTarget, toPos, toTarget, duration, elapsed, onDone, resolve}
    this.orbit = null;        // {target, radius, heightY, speed, angle}
    this.aspect = opts.aspect ?? 16 / 9;
    this.time = 0;
    this.menuDrift = opts.menuDrift !== false;
    this._apply(0);
  }

  // 竖屏（aspect < 1）时按比例拉远，横屏不拉近（factor >= 1）
  get distanceFactor() {
    if (this.aspect >= 1) return 1;
    return clamp(Math.pow(1 / this.aspect, 0.72), 1, 2.1);
  }

  setAspect(a) {
    if (a > 0) this.aspect = a;
    this._apply(this.time);
  }

  /**
   * 平滑转场到预设机位。
   * opts: { duration=1.6, targetOverride, posOverride, onDone }
   * 返回 Promise，转场完成（或被新转场打断）时 resolve。
   */
  goTo(name, opts = {}) {
    const preset = CAMERA_PRESETS[name] || CAMERA_PRESETS.workshop;
    this.current = CAMERA_PRESETS[name] ? name : 'workshop';
    this.orbit = null;
    const duration = Math.max(0.01, opts.duration ?? 1.6);
    let resolveFn;
    const promise = new Promise((resolve) => { resolveFn = resolve; });
    if (this.transition) this.transition.resolve(); // 打断旧转场
    this.transition = {
      fromPos: { ...this.basePos },
      fromTarget: { ...this.baseTarget },
      toPos: vec(opts.posOverride, preset.pos),
      toTarget: vec(opts.targetOverride, preset.target),
      duration,
      elapsed: 0,
      onDone: opts.onDone,
      resolve: resolveFn,
    };
    return promise;
  }

  /**
   * 围绕 target 缓慢旋转（成品展示）。
   * height: 若 >= target.y 视为相机绝对高度，否则视为高出 target 的偏移。
   * speed: 弧度/秒，正负决定方向。
   */
  startOrbit(target, radius = 1.8, height = 0.4, speed = 0.35) {
    const t = vec(target, this.baseTarget);
    const dx = this.basePos.x - t.x, dz = this.basePos.z - t.z;
    this.orbit = {
      target: t,
      radius: Math.max(0.1, radius),
      heightY: height >= t.y ? height : t.y + height,
      speed,
      angle: Math.atan2(dx, dz),
      blend: 0, // 从当前机位平滑接入轨道
      fromPos: { ...this.basePos },
      fromTarget: { ...this.baseTarget },
    };
    this.transition = null;
    this.current = 'showcase';
  }

  stopOrbit() {
    this.orbit = null;
  }

  get isTransitioning() { return !!this.transition; }
  get isOrbiting() { return !!this.orbit; }
  getTarget() { return { ...this.baseTarget }; }
  getPosition() { return { ...this.basePos }; }

  update(dt, t) {
    dt = clamp(dt ?? 1 / 60, 0, 0.1);
    this.time = (t !== undefined && t !== null) ? t : this.time + dt;

    if (this.transition) {
      const tr = this.transition;
      tr.elapsed += dt;
      const k = clamp(tr.elapsed / tr.duration, 0, 1);
      const e = easeInOutCubic(k);
      this.basePos = {
        x: lerp(tr.fromPos.x, tr.toPos.x, e),
        y: lerp(tr.fromPos.y, tr.toPos.y, e),
        z: lerp(tr.fromPos.z, tr.toPos.z, e),
      };
      this.baseTarget = {
        x: lerp(tr.fromTarget.x, tr.toTarget.x, e),
        y: lerp(tr.fromTarget.y, tr.toTarget.y, e),
        z: lerp(tr.fromTarget.z, tr.toTarget.z, e),
      };
      if (k >= 1) {
        this.transition = null;
        if (tr.onDone) tr.onDone();
        tr.resolve();
      }
    } else if (this.orbit) {
      const o = this.orbit;
      o.angle += o.speed * dt;
      o.blend = clamp(o.blend + dt / 1.1, 0, 1);
      const e = easeInOutCubic(o.blend);
      const orbitPos = {
        x: o.target.x + Math.sin(o.angle) * o.radius,
        y: o.heightY,
        z: o.target.z + Math.cos(o.angle) * o.radius,
      };
      this.basePos = {
        x: lerp(o.fromPos.x, orbitPos.x, e),
        y: lerp(o.fromPos.y, orbitPos.y, e),
        z: lerp(o.fromPos.z, orbitPos.z, e),
      };
      this.baseTarget = {
        x: lerp(o.fromTarget.x, o.target.x, e),
        y: lerp(o.fromTarget.y, o.target.y, e),
        z: lerp(o.fromTarget.z, o.target.z, e),
      };
    }

    this._apply(this.time);
  }

  _apply(time) {
    let pos = this.basePos;
    // menu 模式缓慢漂移：绕注视点小幅摆动 + 呼吸式升降
    if (this.menuDrift && this.current === 'menu' && !this.transition && !this.orbit) {
      const sway = Math.sin(time * 0.09) * 0.16;      // 水平摆角（弧度）
      const dx = this.basePos.x - this.baseTarget.x;
      const dz = this.basePos.z - this.baseTarget.z;
      const cos = Math.cos(sway), sin = Math.sin(sway);
      pos = {
        x: this.baseTarget.x + dx * cos - dz * sin,
        y: this.basePos.y + Math.sin(time * 0.13) * 0.12,
        z: this.baseTarget.z + dx * sin + dz * cos,
      };
    }
    // 竖屏拉远：沿「注视点 -> 相机」方向缩放距离（高度也随之抬升，保持俯角）
    const f = this.distanceFactor;
    const finalPos = f === 1 ? pos : {
      x: this.baseTarget.x + (pos.x - this.baseTarget.x) * f,
      y: this.baseTarget.y + (pos.y - this.baseTarget.y) * Math.min(f, 1.45),
      z: this.baseTarget.z + (pos.z - this.baseTarget.z) * f,
    };
    const cam = this.camera;
    if (!cam) return;
    if (cam.position && typeof cam.position.set === 'function') {
      cam.position.set(finalPos.x, finalPos.y, finalPos.z);
    } else if (cam.position) {
      cam.position.x = finalPos.x;
      cam.position.y = finalPos.y;
      cam.position.z = finalPos.z;
    }
    if (typeof cam.lookAt === 'function') {
      cam.lookAt(this.baseTarget.x, this.baseTarget.y, this.baseTarget.z);
    }
  }
}

export default CameraDirector;
