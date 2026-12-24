// 《金匠小铺》重制版 — 程序化材质
// 无外部依赖、无外部贴图：所有纹理均由 Canvas 2D 程序化生成。
// 只使用调用方传入的 THREE 命名空间。

// ---------------------------------------------------------------------------
// 工具：确定性伪随机（保证每次生成纹理一致，不闪烁）
// ---------------------------------------------------------------------------
function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function rng() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvas(w, h) {
  if (typeof document === 'undefined' || !document.createElement) return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function toTexture(THREE, canvas, repeatX = 1, repeatY = 1) {
  if (!canvas) return null;
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if ('colorSpace' in tex && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  else if (THREE.sRGBEncoding !== undefined) tex.encoding = THREE.sRGBEncoding;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

// ---------------------------------------------------------------------------
// 纹理绘制
// ---------------------------------------------------------------------------

// 通用木纹：底色 + 横向木纹波浪线 + 木节 + 细噪点
function woodCanvas({ size = 512, base, dark, light, seed = 7, grain = 90, knots = 4 }) {
  const c = makeCanvas(size, size);
  if (!c) return null;
  const ctx = c.getContext('2d');
  const rnd = makeRng(seed);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  // 大面积色带（木材早晚材）
  for (let i = 0; i < 26; i++) {
    const y = rnd() * size;
    const h = 8 + rnd() * 42;
    ctx.fillStyle = rnd() > 0.5 ? dark : light;
    ctx.globalAlpha = 0.05 + rnd() * 0.10;
    ctx.fillRect(0, y, size, h);
  }
  ctx.globalAlpha = 1;

  // 木纹线：带正弦扰动的横线
  for (let i = 0; i < grain; i++) {
    const y0 = rnd() * size;
    const amp = 1 + rnd() * 5;
    const freq = 0.004 + rnd() * 0.012;
    const phase = rnd() * Math.PI * 2;
    ctx.strokeStyle = rnd() > 0.28 ? dark : light;
    ctx.globalAlpha = 0.10 + rnd() * 0.30;
    ctx.lineWidth = 0.6 + rnd() * 1.9;
    ctx.beginPath();
    for (let x = 0; x <= size; x += 8) {
      const y = y0 + Math.sin(x * freq + phase) * amp + Math.sin(x * 0.05 + phase) * 0.7;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // 木节：同心椭圆
  for (let i = 0; i < knots; i++) {
    const kx = 40 + rnd() * (size - 80);
    const ky = 40 + rnd() * (size - 80);
    for (let r = 14; r > 2; r -= 2.5) {
      ctx.strokeStyle = dark;
      ctx.globalAlpha = 0.16 + (14 - r) * 0.02;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(kx, ky, r * 1.7, r, 0.15, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.ellipse(kx, ky, 4.5, 3, 0.15, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // 细噪点
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = rnd() > 0.5 ? dark : light;
    ctx.globalAlpha = 0.04 + rnd() * 0.08;
    ctx.fillRect(rnd() * size, rnd() * size, 1.6, 1.6);
  }
  ctx.globalAlpha = 1;
  return c;
}

// 地面木板：横向长板 + 板缝 + 每块板色差 + 错缝竖线
function floorCanvas(size = 512) {
  const c = makeCanvas(size, size);
  if (!c) return null;
  const ctx = c.getContext('2d');
  const rnd = makeRng(1234);
  const rows = 6;
  const rowH = size / rows;
  const tones = ['#8a5a34', '#96653c', '#7d512e', '#a06a3e', '#8f5f36', '#845631'];
  for (let r = 0; r < rows; r++) {
    ctx.fillStyle = tones[r % tones.length];
    ctx.fillRect(0, r * rowH, size, rowH);
    // 板内木纹
    for (let i = 0; i < 34; i++) {
      const y0 = r * rowH + rnd() * rowH;
      ctx.strokeStyle = rnd() > 0.3 ? '#5f3b1e' : '#c08b52';
      ctx.globalAlpha = 0.10 + rnd() * 0.26;
      ctx.lineWidth = 0.7 + rnd() * 1.6;
      ctx.beginPath();
      for (let x = 0; x <= size; x += 10) {
        const y = y0 + Math.sin(x * 0.01 + r * 2 + i) * 2.2;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // 错缝竖线（每行一处接头）
    const jointX = ((r * 197) % size + rnd() * 60) % size;
    ctx.fillStyle = 'rgba(46,28,14,0.85)';
    ctx.fillRect(jointX, r * rowH, 2.5, rowH);
    // 板缝 + 高光边
    ctx.fillStyle = 'rgba(40,24,12,0.9)';
    ctx.fillRect(0, r * rowH + rowH - 3, size, 3);
    ctx.fillStyle = 'rgba(255,214,160,0.16)';
    ctx.fillRect(0, r * rowH, size, 2);
    // 钉子
    ctx.fillStyle = 'rgba(50,36,24,0.8)';
    for (const nx of [18, size - 18]) {
      ctx.beginPath();
      ctx.arc(nx, r * rowH + rowH / 2, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // 磨损噪点
  for (let i = 0; i < 3200; i++) {
    ctx.fillStyle = rnd() > 0.5 ? '#5a3a20' : '#d2a068';
    ctx.globalAlpha = 0.03 + rnd() * 0.07;
    ctx.fillRect(rnd() * size, rnd() * size, 2, 2);
  }
  ctx.globalAlpha = 1;
  return c;
}

// 墙面：暖灰微纹理（细颗粒 + 极淡的竖向刷痕 + 暖色斑驳）
function wallCanvas({ size = 512, base, fleck, warm, seed = 31 }) {
  const c = makeCanvas(size, size);
  if (!c) return null;
  const ctx = c.getContext('2d');
  const rnd = makeRng(seed);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 60; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const r = 40 + rnd() * 130;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rnd() > 0.5 ? warm : fleck);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.05 + rnd() * 0.06;
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 9000; i++) {
    ctx.fillStyle = rnd() > 0.5 ? fleck : warm;
    ctx.globalAlpha = 0.04 + rnd() * 0.09;
    ctx.fillRect(rnd() * size, rnd() * size, 1.5, 1.5);
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 46; i++) {
    ctx.strokeStyle = fleck;
    ctx.globalAlpha = 0.03 + rnd() * 0.04;
    ctx.lineWidth = 2 + rnd() * 6;
    const x = rnd() * size;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + (rnd() - 0.5) * 18, size);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  return c;
}

// 大理石：奶白底 + 灰金脉络（随机游走折线 + 分叉）
function marbleCanvas(size = 512) {
  const c = makeCanvas(size, size);
  if (!c) return null;
  const ctx = c.getContext('2d');
  const rnd = makeRng(99);
  ctx.fillStyle = '#ece5d8';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 40; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const r = 50 + rnd() * 150;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rnd() > 0.5 ? '#f6f1e6' : '#ddd2bf');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.globalAlpha = 1;
  const vein = (x, y, angle, steps, width, color, alpha) => {
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x, y);
    let a = angle;
    let px = x;
    let py = y;
    for (let s = 0; s < steps; s++) {
      a += (rnd() - 0.5) * 0.55;
      px += Math.cos(a) * 9;
      py += Math.sin(a) * 9;
      ctx.lineTo(px, py);
      if (rnd() > 0.93 && width > 0.7) vein(px, py, a + (rnd() - 0.5) * 1.4, (steps - s) >> 1, width * 0.55, color, alpha * 0.8);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  };
  for (let i = 0; i < 9; i++) {
    vein(rnd() * size, rnd() * size, rnd() * Math.PI * 2, 46, 1.6 + rnd() * 1.6, '#8d8574', 0.5);
  }
  for (let i = 0; i < 6; i++) {
    vein(rnd() * size, rnd() * size, rnd() * Math.PI * 2, 38, 0.8 + rnd(), '#b49b62', 0.45);
  }
  for (let i = 0; i < 14; i++) {
    vein(rnd() * size, rnd() * size, rnd() * Math.PI * 2, 30, 0.6, '#a89c86', 0.3);
  }
  return c;
}

// 皮革 / 布料：细颗粒或经纬编织
function grainCanvas({ size = 256, base, dark, light, seed = 5, weave = false }) {
  const c = makeCanvas(size, size);
  if (!c) return null;
  const ctx = c.getContext('2d');
  const rnd = makeRng(seed);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  if (weave) {
    const step = 4;
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        const over = ((x + y) / step) % 2 === 0;
        ctx.fillStyle = over ? light : dark;
        ctx.globalAlpha = 0.16 + rnd() * 0.16;
        ctx.fillRect(x, y, step - 0.6, step - 0.6);
      }
    }
    ctx.globalAlpha = 1;
  }
  for (let i = 0; i < 7000; i++) {
    ctx.fillStyle = rnd() > 0.5 ? dark : light;
    ctx.globalAlpha = 0.05 + rnd() * 0.12;
    ctx.fillRect(rnd() * size, rnd() * size, 1.6, 1.6);
  }
  ctx.globalAlpha = 1;
  // 皮革的毛孔 / 布料的绒毛短线
  ctx.strokeStyle = dark;
  for (let i = 0; i < 900; i++) {
    ctx.globalAlpha = 0.05 + rnd() * 0.1;
    ctx.lineWidth = 0.7;
    const x = rnd() * size;
    const y = rnd() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rnd() - 0.5) * 7, y + (rnd() - 0.5) * 7);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  return c;
}

// 地毯：深红底 + 边框纹样 + 中央菱形阵列 + 磨损
function rugCanvas(w = 512, h = 320) {
  const c = makeCanvas(w, h);
  if (!c) return null;
  const ctx = c.getContext('2d');
  const rnd = makeRng(2024);
  ctx.fillStyle = '#6e2f2a';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#7d3830';
  ctx.fillRect(26, 26, w - 52, h - 52);
  ctx.strokeStyle = '#c9a35f';
  ctx.lineWidth = 3;
  ctx.strokeRect(14, 14, w - 28, h - 28);
  ctx.lineWidth = 1.6;
  ctx.strokeRect(34, 34, w - 68, h - 68);
  // 边框小菱形
  ctx.fillStyle = '#c9a35f';
  const diamond = (x, y, r) => {
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r, y);
    ctx.lineTo(x, y + r);
    ctx.lineTo(x - r, y);
    ctx.closePath();
    ctx.fill();
  };
  for (let x = 24; x < w; x += 32) { diamond(x, 24, 6); diamond(x, h - 24, 6); }
  for (let y = 24; y < h; y += 32) { diamond(24, y, 6); diamond(w - 24, y, 6); }
  // 中央纹样
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 5; col++) {
      const x = 84 + col * ((w - 168) / 4);
      const y = 70 + row * ((h - 140) / 2);
      ctx.strokeStyle = 'rgba(201,163,95,0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y - 26);
      ctx.lineTo(x + 34, y);
      ctx.lineTo(x, y + 26);
      ctx.lineTo(x - 34, y);
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = '#33503f';
      diamond(x, y, 11);
      ctx.fillStyle = '#e3c98a';
      diamond(x, y, 5);
    }
  }
  for (let i = 0; i < 9000; i++) {
    ctx.fillStyle = rnd() > 0.5 ? '#53221e' : '#96504a';
    ctx.globalAlpha = 0.05 + rnd() * 0.1;
    ctx.fillRect(rnd() * w, rnd() * h, 1.8, 1.8);
  }
  ctx.globalAlpha = 1;
  return c;
}

// 纸面：米白 + 纤维
function paperCanvas(size = 256) {
  const c = makeCanvas(size, size);
  if (!c) return null;
  const ctx = c.getContext('2d');
  const rnd = makeRng(77);
  ctx.fillStyle = '#f1e7d0';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = rnd() > 0.5 ? '#e2d3b2' : '#faf3e0';
    ctx.globalAlpha = 0.12 + rnd() * 0.2;
    ctx.fillRect(rnd() * size, rnd() * size, 2.4, 1.1);
  }
  ctx.globalAlpha = 1;
  return c;
}

// ---------------------------------------------------------------------------
// 金属 / 宝石（独立导出，供首饰等模块复用）
// ---------------------------------------------------------------------------
const METAL_COLORS = {
  gold: 0xe9b64f,
  roseGold: 0xe3a58d,
  whiteGold: 0xe9e4d8,
  silver: 0xd8dce1,
  copper: 0xc0784a,
};

export function metalMaterial(THREE, kind = 'gold', roughness = 0.25) {
  const color = METAL_COLORS[kind] !== undefined ? METAL_COLORS[kind] : METAL_COLORS.gold;
  return new THREE.MeshStandardMaterial({
    color,
    metalness: 1.0,
    roughness: Math.min(0.85, Math.max(0.03, roughness)),
    envMapIntensity: 1.45,
  });
}

export function gemMaterial(THREE, color) {
  const c = color instanceof THREE.Color ? color.clone() : new THREE.Color(color === undefined ? 0xb01e32 : color);
  // 不使用 transmission（性能），靠高 envMapIntensity + clearcoat + flatShading
  // 的刻面高光营造折射感。
  return new THREE.MeshPhysicalMaterial({
    color: c,
    metalness: 0.0,
    roughness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    ior: 2.3,
    reflectivity: 1.0,
    envMapIntensity: 2.4,
    flatShading: true,
    transparent: true,
    opacity: 0.94,
    emissive: c.clone().multiplyScalar(0.10),
    specularIntensity: 1.2,
  });
}

// ---------------------------------------------------------------------------
// 环境光照：程序化小环境场景 -> PMREM -> scene.environment
// ---------------------------------------------------------------------------
export function applyEnvironment(THREE, renderer, scene) {
  scene.background = new THREE.Color(0x1d130c);
  if (!renderer || !THREE.PMREMGenerator) return null;

  const env = new THREE.Scene();
  const panel = (w, h, x, y, z, color, intensity, rx = 0, ry = 0) => {
    const col = new THREE.Color(color).multiplyScalar(intensity);
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide }),
    );
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, 0);
    env.add(m);
    return m;
  };

  // 房间壳：暖深色，避免金属反射出纯黑
  const shell = new THREE.Mesh(
    new THREE.BoxGeometry(30, 16, 30),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0x3a2a1c), side: THREE.BackSide }),
  );
  shell.position.y = 4;
  env.add(shell);

  // 左侧大窗：主暖光面（高强度，在金属上形成明亮窗形高光）
  panel(9, 7, -11, 5.5, -2, 0xffd9a3, 7.5, 0, Math.PI / 2);
  panel(9, 1.1, -11, 8.6, -2, 0xfff3da, 10, 0, Math.PI / 2); // 窗顶亮边
  // 右侧冷补光面
  panel(8, 6, 11, 5, 2, 0xbccbe0, 2.2, 0, -Math.PI / 2);
  // 木色地面反光
  panel(24, 24, 0, -2.5, 0, 0x8a5a34, 1.15, -Math.PI / 2, 0);
  // 天花暖漫射 + 两条吊灯亮带（首饰上的条形高光）
  panel(20, 16, 0, 11, 0, 0xffe2b8, 1.1, Math.PI / 2, 0);
  panel(5, 0.9, -3.5, 10.4, 0, 0xffe9c4, 9, Math.PI / 2, 0);
  panel(5, 0.9, 3.5, 10.4, 0, 0xffe9c4, 9, Math.PI / 2, 0);
  // 后墙暖色展示柜光晕
  panel(10, 4, 4, 4.5, -12, 0xffc98a, 2.6, 0, 0);
  // 前方（相机侧）低强度暖填充，避免正面死黑
  panel(16, 8, 0, 5, 12, 0xffe6c8, 0.85, 0, Math.PI);

  const pmrem = new THREE.PMREMGenerator(renderer);
  if (pmrem.compileCubemapShader) pmrem.compileCubemapShader();
  const rt = pmrem.fromScene(env, 0.04);
  scene.environment = rt.texture;
  if ('environmentIntensity' in scene) scene.environmentIntensity = 0.85;
  pmrem.dispose();
  env.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) o.material.dispose();
  });
  return rt.texture;
}

// ---------------------------------------------------------------------------
// 主材质表
// ---------------------------------------------------------------------------
export function createMaterials(THREE) {
  const floorTex = toTexture(THREE, floorCanvas(512), 3, 2.25);
  const darkWoodTex = toTexture(THREE, woodCanvas({
    base: '#5a3a22', dark: '#3c2513', light: '#7d5433', seed: 11, grain: 110, knots: 3,
  }), 1.6, 1.6);
  const lightWoodTex = toTexture(THREE, woodCanvas({
    base: '#b0824f', dark: '#86602f', light: '#d0a56c', seed: 23, grain: 95, knots: 4,
  }), 1.6, 1.6);
  const midWoodTex = toTexture(THREE, woodCanvas({
    base: '#8a5c34', dark: '#65401f', light: '#ad7c47', seed: 41, grain: 100, knots: 3,
  }), 1.6, 1.6);
  const wallTex = toTexture(THREE, wallCanvas({
    base: '#cbb99e', fleck: '#a9926f', warm: '#e8dcc2', seed: 31,
  }), 3, 1.4);
  const wallAccentTex = toTexture(THREE, wallCanvas({
    base: '#5d6b52', fleck: '#44503c', warm: '#7c8a6c', seed: 53,
  }), 2.4, 1);
  const marbleTex = toTexture(THREE, marbleCanvas(512), 1, 1);
  const leatherTex = toTexture(THREE, grainCanvas({
    base: '#5b3a26', dark: '#3e2716', light: '#7d543a', seed: 5, weave: false,
  }), 2, 2);
  const greenFabricTex = toTexture(THREE, grainCanvas({
    base: '#33503f', dark: '#22382c', light: '#48684f', seed: 9, weave: true,
  }), 3, 3);
  const creamFabricTex = toTexture(THREE, grainCanvas({
    base: '#e4d6b8', dark: '#c3ad84', light: '#f4ecd6', seed: 13, weave: true,
  }), 3, 3);
  const rugTex = toTexture(THREE, rugCanvas(512, 320), 1, 1);
  const paperTex = toTexture(THREE, paperCanvas(256), 1, 1);
  const leafTex = toTexture(THREE, grainCanvas({
    base: '#3d6b35', dark: '#284a22', light: '#5c8f4a', seed: 17, weave: false,
  }), 1.5, 1.5);

  const std = (opts) => new THREE.MeshStandardMaterial(opts);

  const mats = {
    floorWood: std({
      map: floorTex, bumpMap: floorTex, bumpScale: 0.035,
      roughness: 0.62, metalness: 0.0, envMapIntensity: 0.55,
    }),
    darkWood: std({
      map: darkWoodTex, bumpMap: darkWoodTex, bumpScale: 0.02,
      roughness: 0.58, metalness: 0.0, envMapIntensity: 0.6,
    }),
    lightWood: std({
      map: lightWoodTex, bumpMap: lightWoodTex, bumpScale: 0.018,
      roughness: 0.55, metalness: 0.0, envMapIntensity: 0.65,
    }),
    // 额外：中调木（工作台主体等），不属于必需清单但场景组会用到
    midWood: std({
      map: midWoodTex, bumpMap: midWoodTex, bumpScale: 0.02,
      roughness: 0.6, metalness: 0.0, envMapIntensity: 0.6,
    }),
    wall: std({
      map: wallTex, bumpMap: wallTex, bumpScale: 0.01,
      roughness: 0.94, metalness: 0.0, envMapIntensity: 0.35,
    }),
    wallAccent: std({
      map: wallAccentTex, bumpMap: wallAccentTex, bumpScale: 0.01,
      roughness: 0.9, metalness: 0.0, envMapIntensity: 0.35,
    }),
    marble: new THREE.MeshPhysicalMaterial({
      map: marbleTex, roughness: 0.22, metalness: 0.0,
      clearcoat: 0.55, clearcoatRoughness: 0.25, envMapIntensity: 0.9,
    }),
    brass: std({ color: 0xb08a3e, metalness: 1.0, roughness: 0.34, envMapIntensity: 1.3 }),
    steel: std({ color: 0xb9bec6, metalness: 1.0, roughness: 0.32, envMapIntensity: 1.25 }),
    ironDark: std({ color: 0x3a3a3e, metalness: 0.9, roughness: 0.52, envMapIntensity: 0.9 }),
    leather: std({
      map: leatherTex, bumpMap: leatherTex, bumpScale: 0.03,
      roughness: 0.78, metalness: 0.0, envMapIntensity: 0.45,
    }),
    fabricGreen: std({
      map: greenFabricTex, bumpMap: greenFabricTex, bumpScale: 0.02,
      roughness: 0.96, metalness: 0.0, envMapIntensity: 0.3,
    }),
    fabricCream: std({
      map: creamFabricTex, bumpMap: creamFabricTex, bumpScale: 0.02,
      roughness: 0.96, metalness: 0.0, envMapIntensity: 0.3,
    }),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0xdfeeea, metalness: 0.0, roughness: 0.06,
      transparent: true, opacity: 0.18, envMapIntensity: 1.6,
      clearcoat: 1.0, clearcoatRoughness: 0.08, ior: 1.5,
      side: THREE.DoubleSide, depthWrite: false,
    }),
    ceramic: new THREE.MeshPhysicalMaterial({
      color: 0xf0e9dc, roughness: 0.28, metalness: 0.0,
      clearcoat: 0.7, clearcoatRoughness: 0.2, envMapIntensity: 0.85,
    }),
    paper: std({
      map: paperTex, roughness: 0.92, metalness: 0.0, envMapIntensity: 0.3,
      side: THREE.DoubleSide,
    }),
    plantGreen: std({
      map: leafTex, bumpMap: leafTex, bumpScale: 0.018,
      color: 0xbfd8b0, roughness: 0.85, metalness: 0.0, envMapIntensity: 0.35,
      side: THREE.DoubleSide,
    }),
    blackMetal: std({ color: 0x1e1e22, metalness: 0.85, roughness: 0.45, envMapIntensity: 0.9 }),
    // —— 额外材质（场景组内部使用）——
    rug: std({ map: rugTex, bumpMap: rugTex, bumpScale: 0.02, roughness: 0.98, envMapIntensity: 0.25 }),
    stone: std({ color: 0x8d8378, roughness: 0.92, metalness: 0.0, envMapIntensity: 0.3 }),
    charcoal: std({ color: 0x232120, roughness: 0.95, metalness: 0.05, envMapIntensity: 0.25 }),
    terracotta: std({ color: 0xa55f3d, roughness: 0.85, metalness: 0.0, envMapIntensity: 0.35 }),
    redPaint: std({ color: 0x8e332c, roughness: 0.5, metalness: 0.15, envMapIntensity: 0.6 }),
  };

  return mats;
}
