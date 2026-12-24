// 《金匠小铺》重制版 — 温暖写实金匠工作室场景
// 无 import、无外部依赖：只使用调用方传入的 THREE 与 mats（见 materials.js）。
//
// 坐标约定：地面 y=0；房间 x∈[-6,6]，z∈[-4.5,4.5]；后墙 z=-4.5；
// 相机大致在 z=+7 看向原点（正面无墙，保证视线通畅）。
// 中央工作台位于 (0,0,-0.8)，台面高约 1.05。

export function buildWorkshop(THREE, mats) {
  const group = new THREE.Group();
  group.name = 'workshop';

  const animated = {
    furnaceGlow: null,   // 炉口发光材质（update 中呼吸）
    furnaceLight: null,  // 炉火点光
    flames: [],          // 炉内火焰锥体
    polishWheel: null,   // 抛光轮（可旋转）
    polishSpeed: 2.4,    // 抛光轮怠速转速 rad/s，设 0 可停转
    lampLights: [],      // 两盏吊灯 PointLight
    lampGroups: [],      // 吊灯摆动支点（天花锚点）
    sun: null,           // 窗户方向光（castShadow）
    dust: null,          // 窗光尘埃 Points
  };

  // -------------------------------------------------------------------------
  // 本地材质（不 import materials.js，避免耦合；金属/宝石在此自建）
  // -------------------------------------------------------------------------
  const metal = (color, roughness = 0.24) => new THREE.MeshStandardMaterial({
    color, metalness: 1.0, roughness, envMapIntensity: 1.5,
  });
  const gold = metal(0xe9b64f, 0.22);
  const goldSoft = metal(0xdbab54, 0.38);
  const roseGold = metal(0xe3a58d, 0.26);
  const silver = metal(0xd8dce1, 0.2);
  const gem = (color) => new THREE.MeshPhysicalMaterial({
    color, metalness: 0, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.06,
    ior: 2.3, envMapIntensity: 2.4, flatShading: true, transparent: true, opacity: 0.95,
    emissive: new THREE.Color(color).multiplyScalar(0.12),
  });
  const ruby = gem(0xb01e32);
  const emerald = gem(0x1d7a4a);
  const sapphire = gem(0x2450a8);
  const warmBulb = new THREE.MeshStandardMaterial({
    color: 0xffdfae, emissive: 0xffbe6e, emissiveIntensity: 2.6, roughness: 0.4,
  });
  const windowGlowMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0 });
  const windowSkyMat = new THREE.MeshBasicMaterial({ color: 0xffe9c2 });
  const silhouetteMat = new THREE.MeshBasicMaterial({ color: 0xb97e4e });
  const darkOpening = new THREE.MeshBasicMaterial({ color: 0x140b06 });
  const bookMats = [0x6e2f2a, 0x33503f, 0x2e4460, 0x7a5a2e, 0x54383e].map((c) =>
    new THREE.MeshStandardMaterial({ color: c, roughness: 0.82, envMapIntensity: 0.35 }));

  const M = {
    floor: mats.floorWood, dark: mats.darkWood, light: mats.lightWood,
    mid: mats.midWood || mats.lightWood, wall: mats.wall, accent: mats.wallAccent,
    marble: mats.marble, brass: mats.brass, steel: mats.steel, iron: mats.ironDark,
    leather: mats.leather, green: mats.fabricGreen, cream: mats.fabricCream,
    glass: mats.glass, ceramic: mats.ceramic, paper: mats.paper,
    plant: mats.plantGreen, black: mats.blackMetal,
    rug: mats.rug || mats.fabricGreen, stone: mats.stone || mats.ironDark,
    charcoal: mats.charcoal || mats.blackMetal,
    terracotta: mats.terracotta || mats.leather,
    red: mats.redPaint || mats.leather,
  };

  // -------------------------------------------------------------------------
  // 几何小助手
  // -------------------------------------------------------------------------
  function finish(mesh, parent, x, y, z, o = {}) {
    mesh.position.set(x, y, z);
    if (o.rx) mesh.rotation.x = o.rx;
    if (o.ry) mesh.rotation.y = o.ry;
    if (o.rz) mesh.rotation.z = o.rz;
    if (o.sx !== undefined || o.sy !== undefined || o.sz !== undefined) {
      mesh.scale.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1);
    }
    mesh.castShadow = o.cast !== undefined ? o.cast : true;
    mesh.receiveShadow = o.recv !== undefined ? o.recv : true;
    if (o.name) mesh.name = o.name;
    parent.add(mesh);
    return mesh;
  }
  const box = (p, w, h, d, x, y, z, mat, o) =>
    finish(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat), p, x, y, z, o);
  const cyl = (p, rt, rb, h, x, y, z, mat, o = {}) =>
    finish(new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, o.seg || 20), mat), p, x, y, z, o);
  const sph = (p, r, x, y, z, mat, o = {}) =>
    finish(new THREE.Mesh(new THREE.SphereGeometry(r, o.seg || 18, o.seg2 || 14), mat), p, x, y, z, o);
  const cone = (p, r, h, x, y, z, mat, o = {}) =>
    finish(new THREE.Mesh(new THREE.ConeGeometry(r, h, o.seg || 20), mat), p, x, y, z, o);
  const torus = (p, r, tube, x, y, z, mat, o = {}) =>
    finish(new THREE.Mesh(
      new THREE.TorusGeometry(r, tube, o.tubeSeg || 12, o.seg || 36, o.arc || Math.PI * 2), mat),
    p, x, y, z, o);
  const plane = (p, w, h, x, y, z, mat, o = {}) =>
    finish(new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat), p, x, y, z,
      { cast: false, ...o });

  // 金条：四棱台（梯形截面）
  function goldBar(p, x, y, z, s = 1, ry = 0, mat = gold) {
    const m = finish(new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.13, 0.075, 4), mat),
      p, x, y, z, { ry: ry + Math.PI / 4 });
    m.scale.set(1.9 * s, s, 1.05 * s);
    return m;
  }
  // 小碟 / 小碗（圆台 + 内凹感的深色圆面）
  function dish(p, x, y, z, r = 0.14, mat = M.ceramic) {
    cyl(p, r, r * 0.55, 0.045, x, y, z, mat, { seg: 24 });
    cyl(p, r * 0.82, r * 0.82, 0.012, x, y + 0.02, z, M.charcoal, { seg: 24, cast: false });
  }
  // 玻璃罐：罐身 + 盖 + 内容物
  function jar(p, x, y, z, r = 0.09, h = 0.22, fillMat = goldSoft, fillRatio = 0.55) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    p.add(g);
    cyl(g, r, r * 0.94, h, 0, h / 2, 0, M.glass, { seg: 20, cast: false, recv: false });
    cyl(g, r * 0.86, r * 0.86, h * fillRatio, 0, (h * fillRatio) / 2 + 0.012, 0, fillMat, { seg: 16 });
    cyl(g, r * 1.04, r * 1.04, 0.03, 0, h + 0.015, 0, M.dark, { seg: 20 });
    torus(g, r * 0.98, 0.008, 0, h - 0.012, 0, M.brass, { rx: Math.PI / 2 });
    return g;
  }
  // 书：一排书脊（随机高矮/颜色/微倾）
  function bookRow(p, x, y, z, count, ry = 0) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = ry;
    p.add(g);
    let cx = 0;
    for (let i = 0; i < count; i++) {
      const w = 0.035 + ((i * 37) % 10) * 0.004;
      const h = 0.24 + ((i * 53) % 10) * 0.014;
      box(g, w, h, 0.17, cx + w / 2, h / 2, 0, bookMats[i % bookMats.length],
        { rz: i === count - 1 ? -0.1 : 0 });
      box(g, w * 0.7, 0.018, 0.172, cx + w / 2, h - 0.045, 0, goldSoft, { cast: false });
      cx += w + 0.006;
    }
    return g;
  }
  // 绿植：陶盆 + 茎 + 扁椭球叶片簇
  function plant(p, x, z, s = 1, baseY = 0) {
    const g = new THREE.Group();
    g.position.set(x, baseY, z);
    g.scale.setScalar(s);
    p.add(g);
    cyl(g, 0.21, 0.15, 0.34, 0, 0.17, 0, M.terracotta, { seg: 20 });
    cyl(g, 0.23, 0.23, 0.07, 0, 0.36, 0, M.terracotta, { seg: 20 });
    cyl(g, 0.19, 0.19, 0.03, 0, 0.4, 0, M.charcoal, { seg: 20, cast: false });
    cyl(g, 0.025, 0.04, 0.55, 0, 0.66, 0, M.dark, { seg: 10 });
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2 + (i % 3) * 0.35;
      const tier = i % 3;
      const r = 0.16 + tier * 0.13;
      const y = 0.92 + tier * 0.22 + ((i * 29) % 10) * 0.012;
      sph(g, 0.16, Math.cos(a) * r, y, Math.sin(a) * r, M.plant,
        { sx: 1.5, sy: 0.42, sz: 0.75, ry: -a, rz: 0.5 - tier * 0.22, seg: 12, seg2: 8 });
    }
    sph(g, 0.2, 0, 1.42, 0, M.plant, { sy: 0.8, seg: 14, seg2: 10 });
    return g;
  }

  // -------------------------------------------------------------------------
  // 工具造型（锤 / 钳 / 锉 / 刷 / 剪 / 螺丝刀 / 镊子）——简化但有轮廓
  // 约定：工具沿 +Y 为“头”，挂墙时直接贴墙；平放时调用方旋转。
  // -------------------------------------------------------------------------
  function hammer(p, x, y, z, s = 1, o = {}) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.scale.setScalar(s);
    if (o.rx) g.rotation.x = o.rx;
    if (o.ry) g.rotation.y = o.ry;
    if (o.rz) g.rotation.z = o.rz;
    p.add(g);
    cyl(g, 0.021, 0.027, 0.42, 0, 0, 0, M.light, { seg: 12 });
    cyl(g, 0.03, 0.03, 0.05, 0, -0.2, 0, M.leather, { seg: 12 });
    box(g, 0.17, 0.055, 0.055, 0.01, 0.235, 0, M.steel);
    cyl(g, 0.032, 0.032, 0.06, 0.105, 0.235, 0, M.steel, { rz: Math.PI / 2, seg: 14 });
    box(g, 0.07, 0.04, 0.045, -0.1, 0.25, 0, M.steel, { rz: 0.35 }); // 羊角
    return g;
  }
  function pliers(p, x, y, z, s = 1, o = {}) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.scale.setScalar(s);
    if (o.rx) g.rotation.x = o.rx;
    if (o.ry) g.rotation.y = o.ry;
    if (o.rz) g.rotation.z = o.rz;
    p.add(g);
    for (const side of [-1, 1]) {
      cyl(g, 0.016, 0.021, 0.24, side * 0.045, -0.13, 0, M.red, { rz: side * 0.2, seg: 10 });
      box(g, 0.032, 0.17, 0.02, side * 0.022, 0.1, 0, M.steel, { rz: -side * 0.13 });
      cone(g, 0.02, 0.09, side * 0.008, 0.21, 0, M.steel, { rz: -side * 0.1, seg: 10, sz: 0.55 });
    }
    cyl(g, 0.026, 0.026, 0.034, 0, 0.005, 0, M.iron, { rx: Math.PI / 2, seg: 14 });
    return g;
  }
  function fileTool(p, x, y, z, s = 1, o = {}) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.scale.setScalar(s);
    if (o.rx) g.rotation.x = o.rx;
    if (o.ry) g.rotation.y = o.ry;
    if (o.rz) g.rotation.z = o.rz;
    p.add(g);
    cyl(g, 0.024, 0.03, 0.15, 0, -0.16, 0, M.dark, { seg: 12 });
    torus(g, 0.028, 0.006, 0, -0.085, 0, M.brass, { rx: Math.PI / 2 });
    box(g, 0.038, 0.3, 0.009, 0, 0.07, 0, M.steel);
    cone(g, 0.02, 0.06, 0, 0.25, 0, M.steel, { seg: 4, sz: 0.3, ry: Math.PI / 4 });
    for (let i = 0; i < 5; i++) {
      box(g, 0.04, 0.006, 0.011, 0, -0.04 + i * 0.055, 0, M.iron, { cast: false });
    }
    return g;
  }
  function brush(p, x, y, z, s = 1, o = {}) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.scale.setScalar(s);
    if (o.rx) g.rotation.x = o.rx;
    if (o.ry) g.rotation.y = o.ry;
    if (o.rz) g.rotation.z = o.rz;
    p.add(g);
    cyl(g, 0.017, 0.023, 0.3, 0, -0.06, 0, M.light, { seg: 12 });
    cyl(g, 0.026, 0.026, 0.055, 0, 0.115, 0, M.brass, { seg: 14 });
    cone(g, 0.028, 0.13, 0, 0.205, 0, M.cream, { seg: 14, sz: 0.6 });
    return g;
  }
  function scissors(p, x, y, z, s = 1, o = {}) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.scale.setScalar(s);
    if (o.rx) g.rotation.x = o.rx;
    if (o.ry) g.rotation.y = o.ry;
    if (o.rz) g.rotation.z = o.rz;
    p.add(g);
    for (const side of [-1, 1]) {
      torus(g, 0.042, 0.009, side * 0.045, -0.16, 0, M.iron, { seg: 20 });
      cone(g, 0.02, 0.3, side * 0.018, 0.05, 0, M.steel,
        { rz: side * 0.09, seg: 8, sz: 0.28 });
    }
    cyl(g, 0.014, 0.014, 0.026, 0, -0.08, 0, M.brass, { rx: Math.PI / 2, seg: 12 });
    return g;
  }
  function screwdriver(p, x, y, z, s = 1, o = {}) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.scale.setScalar(s);
    if (o.rx) g.rotation.x = o.rx;
    if (o.ry) g.rotation.y = o.ry;
    if (o.rz) g.rotation.z = o.rz;
    p.add(g);
    cyl(g, 0.026, 0.03, 0.15, 0, -0.14, 0, M.green, { seg: 14 });
    cyl(g, 0.009, 0.009, 0.24, 0, 0.055, 0, M.steel, { seg: 10 });
    box(g, 0.02, 0.035, 0.006, 0, 0.19, 0, M.steel);
    return g;
  }
  function tweezers(p, x, y, z, s = 1, o = {}) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.scale.setScalar(s);
    if (o.rx) g.rotation.x = o.rx;
    if (o.ry) g.rotation.y = o.ry;
    if (o.rz) g.rotation.z = o.rz;
    p.add(g);
    for (const side of [-1, 1]) {
      box(g, 0.014, 0.3, 0.005, side * 0.016, 0, 0, M.steel, { rz: -side * 0.055 });
    }
    box(g, 0.045, 0.035, 0.008, 0, -0.155, 0, M.steel);
    return g;
  }

  // =========================================================================
  // 房间：地板 / 墙 / 护墙板 / 踢脚线 / 横梁 / 地毯
  // =========================================================================
  const room = new THREE.Group();
  room.name = 'room';
  group.add(room);

  box(room, 12.4, 0.1, 9.4, 0, -0.05, 0, M.floor, { cast: false, name: 'floor' });
  // 地板边缘收边（相机侧可见的地板厚度）
  box(room, 12.4, 0.1, 0.08, 0, -0.05, 4.68, M.dark, { cast: false });

  // 后墙与侧墙（正面开放）
  box(room, 12.4, 4.5, 0.2, 0, 2.25, -4.6, M.wall, { cast: false, name: 'backWall' });
  box(room, 0.2, 4.5, 9.4, -6.1, 2.25, 0, M.wall, { cast: false, name: 'leftWall' });
  box(room, 0.2, 4.5, 9.4, 6.1, 2.25, 0, M.wall, { cast: false, name: 'rightWall' });
  // 后半部天花（前半开放，避免遮挡相机俯视）
  box(room, 12.4, 0.14, 4.9, 0, 4.52, -2.25, M.wall, { cast: false });

  // 护墙板：下半部墨绿 + 装饰框线；上沿木压条
  function wainscot(width, x, z, ry) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    room.add(g);
    box(g, width, 1.14, 0.045, 0, 0.57, 0, M.accent, { cast: false });
    box(g, width, 0.07, 0.08, 0, 1.17, 0.01, M.dark, { cast: false });
    box(g, width, 0.16, 0.07, 0, 0.08, 0.01, M.dark, { cast: false }); // 踢脚线
    const panels = Math.max(2, Math.round(width / 1.7));
    for (let i = 0; i < panels; i++) {
      const px = -width / 2 + (i + 0.5) * (width / panels);
      const pw = width / panels - 0.42;
      box(g, pw, 0.035, 0.02, px, 0.94, 0.035, M.dark, { cast: false });
      box(g, pw, 0.035, 0.02, px, 0.3, 0.035, M.dark, { cast: false });
      box(g, 0.035, 0.68, 0.02, px - pw / 2, 0.62, 0.035, M.dark, { cast: false });
      box(g, 0.035, 0.68, 0.02, px + pw / 2, 0.62, 0.035, M.dark, { cast: false });
    }
    // 挂画线（高处细木条）
    box(g, width, 0.045, 0.05, 0, 3.72, 0.005, M.dark, { cast: false });
    box(g, width, 0.1, 0.09, 0, 4.38, 0.01, M.dark, { cast: false }); // 顶角线
    return g;
  }
  wainscot(12, 0, -4.48, 0);
  wainscot(9, -5.98, 0, Math.PI / 2);
  wainscot(9, 5.98, 0, -Math.PI / 2);

  // 天花横梁 + 梁托
  for (const bz of [-3.6, -1.8, 0, 1.8, 3.6]) {
    box(room, 12.2, 0.26, 0.3, 0, 4.3, bz, M.dark, { cast: false });
    for (const bx of [-5.7, 5.7]) {
      box(room, 0.34, 0.42, 0.36, bx, 4.02, bz, M.dark, { cast: false });
    }
  }

  // 地毯（工作台与顾客区下方）
  box(room, 5.8, 0.025, 3.7, 0, 0.013, 0.55, M.rug, { cast: false, name: 'rug' });
  for (let i = 0; i < 26; i++) {
    const fx = -2.75 + i * 0.22;
    box(room, 0.03, 0.012, 0.16, fx, 0.008, 2.47, M.cream, { cast: false });
    box(room, 0.03, 0.012, 0.16, fx, 0.008, -1.37, M.cream, { cast: false });
  }

  // =========================================================================
  // 左侧大窗（后墙左侧）：窗框 / 窗棂 / 暖光玻璃 / 窗外景 / 窗帘 / 窗台盆栽
  // =========================================================================
  const win = new THREE.Group();
  win.name = 'window';
  win.position.set(-4.25, 0, -4.5);
  group.add(win);
  {
    const W = 2.15;
    const H = 2.75;
    const cy = 2.32; // 窗中心高（1.0 ~ 3.7）
    // 窗洞凹进 + 窗外暖色发光面（天空渐层用两块面拼）
    box(win, W + 0.24, H + 0.24, 0.1, 0, cy, 0.02, M.dark, { cast: false });
    plane(win, W, H, 0, cy, 0.075, windowSkyMat, { recv: false });
    plane(win, W, H * 0.52, 0, cy - H * 0.24, 0.08, windowGlowMat, { recv: false });
    // 窗外剪影：远山 + 屋顶 + 太阳
    sph(win, 0.34, 0.55, cy + 0.72, 0.085, new THREE.MeshBasicMaterial({ color: 0xfff0cd }),
      { cast: false, recv: false, sz: 0.1 });
    sph(win, 0.95, -0.75, cy - 1.28, 0.09, silhouetteMat, { cast: false, recv: false, sy: 0.55, sz: 0.08 });
    sph(win, 0.8, 0.72, cy - 1.34, 0.09, silhouetteMat, { cast: false, recv: false, sy: 0.5, sz: 0.08 });
    box(win, 0.62, 0.42, 0.02, -0.55, cy - 1.12, 0.095, silhouetteMat, { cast: false, recv: false });
    cone(win, 0.48, 0.3, -0.55, cy - 0.76, 0.095, silhouetteMat,
      { cast: false, recv: false, seg: 4, ry: Math.PI / 4, sz: 0.12 });
    box(win, 0.5, 0.34, 0.02, 0.48, cy - 1.18, 0.095, silhouetteMat, { cast: false, recv: false });
    cone(win, 0.4, 0.26, 0.48, cy - 0.88, 0.095, silhouetteMat,
      { cast: false, recv: false, seg: 4, ry: Math.PI / 4, sz: 0.12 });
    // 半透明暖光玻璃面
    const glassPane = plane(win, W, H, 0, cy, 0.14,
      new THREE.MeshPhysicalMaterial({
        color: 0xffe3b0, transparent: true, opacity: 0.22, roughness: 0.08,
        metalness: 0, envMapIntensity: 1.2, side: THREE.DoubleSide, depthWrite: false,
        emissive: 0xffb85e, emissiveIntensity: 0.35,
      }), { recv: false });
    glassPane.name = 'windowGlass';
    // 窗框与窗棂
    const frameMat = M.dark;
    box(win, W + 0.16, 0.11, 0.14, 0, cy + H / 2 + 0.03, 0.12, frameMat);
    box(win, W + 0.16, 0.11, 0.14, 0, cy - H / 2 - 0.03, 0.12, frameMat);
    box(win, 0.11, H + 0.16, 0.14, -W / 2 - 0.03, cy, 0.12, frameMat);
    box(win, 0.11, H + 0.16, 0.14, W / 2 + 0.03, cy, 0.12, frameMat);
    for (const mx of [-W / 6, W / 6]) box(win, 0.055, H, 0.07, mx, cy, 0.13, frameMat);
    box(win, 0.07, H, 0.08, 0, cy, 0.13, frameMat); // 中竖框（对开窗）
    for (const my of [-H / 4, 0, H / 4]) box(win, W, 0.055, 0.07, 0, cy + my, 0.13, frameMat);
    // 对开窗把手
    for (const side of [-1, 1]) {
      cyl(win, 0.014, 0.014, 0.16, side * 0.09, cy - 0.1, 0.2, M.brass, { seg: 10 });
      sph(win, 0.026, side * 0.09, cy - 0.01, 0.2, M.brass, { seg: 12 });
    }
    // 窗台 + 小盆栽 + 小罐
    box(win, W + 0.42, 0.07, 0.34, 0, cy - H / 2 - 0.12, 0.2, M.light);
    box(win, W + 0.3, 0.09, 0.1, 0, cy - H / 2 - 0.2, 0.1, M.dark);
    plant(win, -0.72, 0.22, 0.42, cy - H / 2 - 0.085);
    plant(win, 0.78, 0.2, 0.34, cy - H / 2 - 0.085);
    jar(win, 0.28, cy - H / 2 - 0.085, 0.22, 0.07, 0.17, goldSoft, 0.5);
    bookRow(win, -0.32, cy - H / 2 - 0.085, 0.2, 4);
    // 窗帘杆 + 两侧垂帘（扁圆柱拼出褶皱）
    cyl(win, 0.022, 0.022, W + 0.9, 0, cy + H / 2 + 0.24, 0.3, M.brass,
      { rz: Math.PI / 2, seg: 12 });
    for (const side of [-1, 1]) {
      sph(win, 0.05, side * (W / 2 + 0.48), cy + H / 2 + 0.24, 0.3, M.brass, { seg: 14 });
      for (let i = 0; i < 5; i++) {
        const cxp = side * (W / 2 + 0.13) + side * i * 0.075;
        cyl(win, 0.055, 0.07, H + 0.28, cxp, cy + 0.02, 0.3 - (i % 2) * 0.035,
          i % 2 ? M.green : M.cream, { seg: 12, sz: 0.55 });
      }
      torus(win, 0.13, 0.018, side * (W / 2 + 0.27), cy - 0.55, 0.3, goldSoft,
        { rx: Math.PI / 2, sz: 0.6 }); // 束带
    }
    // 窗光光束（极淡的加色面，暗示阳光斜射入室）
    const shaftMat = new THREE.MeshBasicMaterial({
      color: 0xffd9a0, transparent: true, opacity: 0.05,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    const shaft = plane(group, 2.1, 5.2, -3.15, 1.85, -2.55, shaftMat,
      { recv: false, name: 'lightShaft' });
    shaft.rotation.set(0.62, 0.38, 0.18);
    const shaft2 = plane(group, 1.3, 4.6, -3.7, 1.7, -2.8, shaftMat, { recv: false });
    shaft2.rotation.set(0.62, 0.38, 0.18);
    shaft2.material = shaftMat.clone();
    shaft2.material.opacity = 0.035;
  }

  // =========================================================================
  // 中央工作台（0,0,-0.8），台面高 1.05
  // =========================================================================
  const bench = new THREE.Group();
  bench.name = 'workbench';
  bench.position.set(0, 0, -0.8);
  group.add(bench);
  const BENCH_TOP = 1.05;
  {
    // 厚台面 + 边缘倒角条 + 前沿黄铜包边
    box(bench, 3.3, 0.13, 1.25, 0, BENCH_TOP - 0.065, 0, M.light, { name: 'benchTop' });
    box(bench, 3.42, 0.045, 1.37, 0, BENCH_TOP - 0.145, 0, M.dark);
    box(bench, 3.3, 0.025, 0.03, 0, BENCH_TOP - 0.03, 0.635, M.brass, { cast: false });
    // 桌腿（带收分）+ 横撑 + 下层搁板
    for (const lx of [-1.48, 1.48]) {
      for (const lz of [-0.48, 0.48]) {
        cyl(bench, 0.075, 0.055, 0.92, lx, 0.46, lz, M.dark, { seg: 14 });
        cyl(bench, 0.095, 0.095, 0.06, lx, 0.89, lz, M.dark, { seg: 14 });
        sph(bench, 0.062, lx, 0.05, lz, M.dark, { seg: 12 });
      }
    }
    box(bench, 2.96, 0.07, 0.06, 0, 0.22, 0.48, M.dark);
    box(bench, 2.96, 0.07, 0.06, 0, 0.22, -0.48, M.dark);
    box(bench, 0.06, 0.07, 0.96, -1.48, 0.22, 0, M.dark);
    box(bench, 0.06, 0.07, 0.96, 1.48, 0.22, 0, M.dark);
    box(bench, 2.9, 0.045, 0.92, 0, 0.3, 0, M.mid);
    // 下层搁板上的木箱 / 书 / 材料盒
    box(bench, 0.62, 0.3, 0.44, -1.0, 0.475, 0, M.mid);
    box(bench, 0.66, 0.05, 0.48, -1.0, 0.65, 0, M.dark);
    torus(bench, 0.07, 0.012, -1.0, 0.55, 0.24, M.brass, { arc: Math.PI, rz: 0 });
    bookRow(bench, -0.28, 0.325, -0.08, 7);
    box(bench, 0.55, 0.22, 0.4, 0.95, 0.435, 0.02, M.green);
    box(bench, 0.59, 0.045, 0.44, 0.95, 0.565, 0.02, M.dark);
    sph(bench, 0.028, 0.95, 0.5, 0.23, M.brass, { seg: 12 });

    // 正面抽屉排（顾客侧 z+）：三抽屉 + 面板线框 + 拉手 + 锁孔
    box(bench, 3.0, 0.34, 0.95, 0, 0.74, 0.02, M.mid);
    for (let i = 0; i < 3; i++) {
      const dx = -1.0 + i * 1.0;
      box(bench, 0.9, 0.27, 0.04, dx, 0.74, 0.51, M.light);
      box(bench, 0.78, 0.018, 0.015, dx, 0.845, 0.535, M.dark, { cast: false });
      box(bench, 0.78, 0.018, 0.015, dx, 0.635, 0.535, M.dark, { cast: false });
      box(bench, 0.018, 0.2, 0.015, dx - 0.39, 0.74, 0.535, M.dark, { cast: false });
      box(bench, 0.018, 0.2, 0.015, dx + 0.39, 0.74, 0.535, M.dark, { cast: false });
      cyl(bench, 0.013, 0.013, 0.3, dx, 0.76, 0.575, M.brass, { rz: Math.PI / 2, seg: 10 });
      for (const hx of [-0.14, 0.14]) {
        cyl(bench, 0.011, 0.011, 0.05, dx + hx, 0.76, 0.55, M.brass, { rx: Math.PI / 2, seg: 8 });
      }
      cyl(bench, 0.018, 0.018, 0.02, dx, 0.665, 0.535, M.iron, { rx: Math.PI / 2, seg: 12 });
    }
    // 金匠侧（z-）膝部空间上方的小抽屉
    box(bench, 1.1, 0.16, 0.035, 0, 0.82, -0.47, M.light);
    sph(bench, 0.026, 0, 0.82, -0.5, M.brass, { seg: 12 });

    // —— 台面布置 ——
    const ty = BENCH_TOP;
    // 中央皮垫（加工区）+ 缝线边
    box(bench, 1.25, 0.022, 0.78, 0, ty + 0.011, 0.02, M.leather, { name: 'leatherPad' });
    box(bench, 1.29, 0.012, 0.82, 0, ty + 0.005, 0.02, M.green, { cast: false });
    // 皮垫上的半成品金环 + 宝石 + 镊子
    torus(bench, 0.055, 0.011, -0.12, ty + 0.045, 0.08, gold, { rx: Math.PI / 2 - 0.35 });
    sph(bench, 0.02, -0.12, ty + 0.1, 0.045, ruby, { seg: 8, seg2: 6 });
    torus(bench, 0.05, 0.01, 0.16, ty + 0.035, -0.1, silver, { rx: Math.PI / 2 });
    tweezers(bench, 0.34, ty + 0.03, 0.14, 0.85, { rx: Math.PI / 2, rz: 0.5 });
    fileTool(bench, -0.42, ty + 0.03, -0.12, 0.8, { rx: Math.PI / 2, rz: -0.35 });
    // 小铁砧
    const anvil = new THREE.Group();
    anvil.position.set(-0.78, ty, 0.18);
    anvil.rotation.y = 0.4;
    bench.add(anvil);
    box(anvil, 0.3, 0.05, 0.16, 0, 0.025, 0, M.iron);
    box(anvil, 0.14, 0.1, 0.12, -0.02, 0.1, 0, M.iron);
    box(anvil, 0.36, 0.07, 0.13, 0.02, 0.185, 0, M.steel);
    cone(anvil, 0.055, 0.2, 0.29, 0.185, 0, M.steel, { rz: -Math.PI / 2, seg: 16 });
    goldBar(anvil, -0.05, 0.245, 0, 0.55, 0.2);
    hammer(bench, -0.95, ty + 0.035, -0.22, 0.9, { rx: Math.PI / 2, rz: 0.9 });
    pliers(bench, 0.62, ty + 0.03, 0.3, 0.85, { rx: Math.PI / 2, rz: -0.6 });
    brush(bench, 0.5, ty + 0.028, -0.3, 0.8, { rx: Math.PI / 2, rz: 1.15 });

    // 金条 / 金粒小盘（左）
    dish(bench, -1.32, ty + 0.025, -0.3, 0.17, M.brass);
    goldBar(bench, -1.38, ty + 0.085, -0.32, 0.8, 0.25);
    goldBar(bench, -1.24, ty + 0.085, -0.26, 0.8, -0.2);
    goldBar(bench, -1.31, ty + 0.145, -0.29, 0.8, 0.05);
    dish(bench, -1.28, ty + 0.025, 0.32, 0.13, M.ceramic);
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4;
      const r = 0.03 + (i % 4) * 0.018;
      sph(bench, 0.016 + (i % 3) * 0.004, -1.28 + Math.cos(a) * r, ty + 0.062,
        0.32 + Math.sin(a) * r, gold, { seg: 10, seg2: 8 });
    }
    jar(bench, -1.48, ty, 0.02, 0.075, 0.19, goldSoft, 0.6);
    jar(bench, 1.42, ty, -0.38, 0.07, 0.17, silver, 0.45);

    // 记录本（摊开两页 + 字行 + 铅笔）右前
    const book = new THREE.Group();
    book.position.set(1.08, ty + 0.012, 0.3);
    book.rotation.y = -0.28;
    bench.add(book);
    box(book, 0.52, 0.018, 0.36, 0, 0, 0, M.red);
    for (const side of [-1, 1]) {
      const page = box(book, 0.24, 0.012, 0.33, side * 0.125, 0.016, 0, M.paper,
        { rz: -side * 0.045 });
      page.castShadow = false;
      for (let ln = 0; ln < 6; ln++) {
        box(book, 0.17, 0.003, 0.012, side * 0.125, 0.026, -0.12 + ln * 0.045,
          M.charcoal, { cast: false, rz: -side * 0.045 });
      }
    }
    cyl(book, 0.009, 0.009, 0.24, 0.34, 0.02, 0.05, M.red, { rx: Math.PI / 2, rz: 0.3, seg: 8 });
    cone(book, 0.009, 0.035, 0.375, 0.02, -0.065, M.light, { rx: -Math.PI / 2, seg: 8 });

    // 天平（右后）
    const scale = new THREE.Group();
    scale.position.set(1.18, ty, -0.28);
    scale.rotation.y = 0.25;
    bench.add(scale);
    cyl(scale, 0.11, 0.14, 0.035, 0, 0.018, 0, M.dark, { seg: 20 });
    cyl(scale, 0.014, 0.02, 0.42, 0, 0.24, 0, M.brass, { seg: 12 });
    sph(scale, 0.028, 0, 0.47, 0, M.brass, { seg: 14 });
    const beam = new THREE.Group();
    beam.position.y = 0.44;
    beam.rotation.z = 0.045;
    scale.add(beam);
    cyl(beam, 0.008, 0.008, 0.62, 0, 0, 0, M.brass, { rz: Math.PI / 2, seg: 10 });
    for (const side of [-1, 1]) {
      for (const ca of [-0.5, 0.5]) {
        cyl(beam, 0.0035, 0.0035, 0.17, side * 0.29 + ca * 0.035, -0.085, ca * 0.05,
          M.iron, { rz: ca * 0.42, rx: ca * 0.3, seg: 6, cast: false });
      }
      cyl(beam, 0.085, 0.05, 0.025, side * 0.29, -0.18, 0, M.brass, { seg: 20 });
    }
    goldBar(beam, -0.29, -0.145, 0, 0.45, 0.3);
    cyl(beam, 0.03, 0.035, 0.045, 0.29, -0.145, 0, M.iron, { seg: 14 }); // 砝码

    // 台灯（左后，关节臂 + 墨绿灯罩 + 暖光）
    const lamp = new THREE.Group();
    lamp.position.set(-1.42, ty, -0.42);
    bench.add(lamp);
    cyl(lamp, 0.11, 0.13, 0.035, 0, 0.018, 0, M.black, { seg: 20 });
    cyl(lamp, 0.016, 0.016, 0.52, 0.07, 0.28, 0, M.black, { rz: -0.28, seg: 10 });
    sph(lamp, 0.032, 0.145, 0.53, 0, M.brass, { seg: 14 });
    cyl(lamp, 0.014, 0.014, 0.46, 0.31, 0.64, 0.02, M.black, { rz: -1.05, seg: 10 });
    const shade = cone(lamp, 0.13, 0.17, 0.52, 0.72, 0.04, M.green, { seg: 24, rz: 0.85 });
    shade.material = M.green;
    sph(lamp, 0.038, 0.56, 0.68, 0.04, warmBulb, { cast: false, seg: 14 });
    const deskLight = new THREE.PointLight(0xffc98a, 5.5, 3.4, 2);
    deskLight.position.set(0.56, 0.66, 0.04);
    lamp.add(deskLight);

    // 放大镜支架（中右后）
    const mag = new THREE.Group();
    mag.position.set(0.55, ty, -0.42);
    bench.add(mag);
    cyl(mag, 0.09, 0.11, 0.03, 0, 0.015, 0, M.black, { seg: 20 });
    cyl(mag, 0.013, 0.013, 0.4, -0.05, 0.22, 0, M.steel, { rz: 0.26, seg: 10 });
    sph(mag, 0.028, -0.1, 0.41, 0, M.brass, { seg: 12 });
    cyl(mag, 0.011, 0.011, 0.3, 0.03, 0.47, 0.03, M.steel, { rz: -1.15, seg: 10 });
    const ring = torus(mag, 0.115, 0.014, 0.19, 0.52, 0.05, M.brass, { rx: 0.9, seg: 36 });
    ring.name = 'magnifier';
    cyl(mag, 0.108, 0.108, 0.006, 0.19, 0.52, 0.05, M.glass,
      { rx: Math.PI / 2 + 0.9, seg: 32, cast: false, recv: false });

    // 茶杯 + 小托盘半成品（右端）
    cyl(bench, 0.05, 0.04, 0.075, 1.48, ty + 0.038, 0.34, M.ceramic, { seg: 18 });
    cyl(bench, 0.045, 0.045, 0.008, 1.48, ty + 0.072, 0.34,
      new THREE.MeshStandardMaterial({ color: 0x4a2c18, roughness: 0.25 }), { seg: 18, cast: false });
    torus(bench, 0.032, 0.008, 1.535, ty + 0.04, 0.34, M.ceramic, { seg: 18 });
    box(bench, 0.5, 0.025, 0.34, -0.15, ty + 0.013, -0.42, M.dark);
    box(bench, 0.44, 0.012, 0.28, -0.15, ty + 0.03, -0.42, M.green, { cast: false });
    for (let i = 0; i < 4; i++) {
      torus(bench, 0.042, 0.009, -0.3 + i * 0.11, ty + 0.055, -0.42,
        i % 2 ? roseGold : gold, { rx: 0.5, seg: 28 });
    }
  }

  // 金匠圆凳（台后）+ 顾客椅两把（台前）
  function stool(x, z, ry, withBack) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    group.add(g);
    cyl(g, 0.27, 0.27, 0.07, 0, 0.62, 0, M.leather, { seg: 24 });
    cyl(g, 0.29, 0.29, 0.035, 0, 0.575, 0, M.dark, { seg: 24 });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      cyl(g, 0.026, 0.02, 0.58, Math.cos(a) * 0.2, 0.29, Math.sin(a) * 0.2, M.dark,
        { seg: 10, rz: Math.cos(a) * 0.12, rx: -Math.sin(a) * 0.12 });
    }
    torus(g, 0.21, 0.014, 0, 0.18, 0, M.dark, { rx: Math.PI / 2 });
    if (withBack) {
      for (const side of [-1, 1]) {
        cyl(g, 0.022, 0.022, 0.52, side * 0.2, 0.9, -0.24, M.dark, { seg: 10, rx: 0.1 });
      }
      box(g, 0.5, 0.2, 0.045, 0, 1.08, -0.27, M.leather, { rx: 0.1 });
      box(g, 0.54, 0.05, 0.05, 0, 1.2, -0.285, M.dark, { rx: 0.1 });
    }
    return g;
  }
  stool(0.15, -2.0, 0.15, false);
  stool(-1.75, 0.95, Math.PI + 0.25, true);
  stool(1.85, 1.05, Math.PI - 0.3, true);

  // =========================================================================
  // 后墙工具架（中央偏右，工作台正后方）
  // =========================================================================
  const toolWall = new THREE.Group();
  toolWall.name = 'toolWall';
  toolWall.position.set(0.25, 0, -4.42);
  group.add(toolWall);
  {
    box(toolWall, 3.7, 1.85, 0.07, 0, 2.25, 0, M.mid, { name: 'pegboard' });
    box(toolWall, 3.86, 0.09, 0.11, 0, 3.21, 0.01, M.dark);
    box(toolWall, 3.86, 0.09, 0.11, 0, 1.29, 0.01, M.dark);
    box(toolWall, 0.09, 1.95, 0.11, -1.88, 2.25, 0.01, M.dark);
    box(toolWall, 0.09, 1.95, 0.11, 1.88, 2.25, 0.01, M.dark);
    // 洞洞板孔阵（小深色圆点）
    for (let ix = 0; ix < 17; ix++) {
      for (let iy = 0; iy < 8; iy++) {
        cyl(toolWall, 0.011, 0.011, 0.012, -1.68 + ix * 0.21, 1.52 + iy * 0.21, 0.04,
          M.charcoal, { rx: Math.PI / 2, seg: 8, cast: false });
      }
    }
    // 顶部横杆 + 挂钩
    cyl(toolWall, 0.016, 0.016, 3.5, 0, 3.02, 0.14, M.brass, { rz: Math.PI / 2, seg: 12 });

    const hangers = [
      { fn: hammer, x: -1.5, s: 1.05 }, { fn: pliers, x: -1.08, s: 1.0 },
      { fn: fileTool, x: -0.68, s: 1.0 }, { fn: scissors, x: -0.3, s: 1.0 },
      { fn: brush, x: 0.06, s: 1.05 }, { fn: screwdriver, x: 0.4, s: 1.0 },
      { fn: hammer, x: 0.78, s: 0.85 }, { fn: pliers, x: 1.14, s: 0.9 },
      { fn: fileTool, x: 1.5, s: 0.9 },
    ];
    for (const h of hangers) {
      cyl(toolWall, 0.008, 0.008, 0.14, h.x, 2.98, 0.1, M.steel,
        { rx: Math.PI / 2 - 0.35, seg: 8 });
      torus(toolWall, 0.028, 0.006, h.x, 2.9, 0.15, M.brass, { seg: 16 });
      h.fn(toolWall, h.x, 2.58, 0.13, h.s, { rz: Math.PI }); // 头朝下悬挂
      // 小标签牌
      box(toolWall, 0.17, 0.075, 0.012, h.x, 2.06, 0.06, M.paper, { cast: false });
      box(toolWall, 0.12, 0.014, 0.014, h.x, 2.075, 0.062, M.charcoal, { cast: false });
      box(toolWall, 0.09, 0.012, 0.014, h.x, 2.04, 0.062, M.charcoal, { cast: false });
    }
    // 下排：小锯 / 戒指棒 / 量具
    const saw = new THREE.Group();
    saw.position.set(-1.35, 1.72, 0.12);
    toolWall.add(saw);
    box(saw, 0.62, 0.11, 0.012, 0, 0, 0, M.steel);
    for (let i = 0; i < 14; i++) {
      cone(saw, 0.016, 0.035, -0.28 + i * 0.043, -0.07, 0, M.steel,
        { rx: Math.PI, seg: 4, sz: 0.3 });
    }
    box(saw, 0.13, 0.17, 0.04, -0.42, 0.01, 0, M.dark);
    torus(saw, 0.05, 0.014, -0.42, 0.01, 0.01, M.dark, { seg: 18 });
    cone(toolWall, 0.035, 0.62, -0.45, 1.72, 0.12, M.light, { rz: Math.PI / 2 + 0.06, seg: 14 });
    torus(toolWall, 0.045, 0.01, -0.58, 1.75, 0.13, gold, { ry: 0.3, seg: 24 }); // 戒指棒上的环
    torus(toolWall, 0.13, 0.011, 0.25, 1.74, 0.12, M.brass, { arc: Math.PI * 1.25, rz: 2.4 });
    box(toolWall, 0.5, 0.045, 0.012, 0.95, 1.78, 0.1, M.light, { rz: -0.05 }); // 木尺
    for (let i = 0; i < 10; i++) {
      box(toolWall, 0.008, 0.025, 0.014, 0.74 + i * 0.047, 1.79 - i * 0.002, 0.1,
        M.charcoal, { cast: false });
    }
    brush(toolWall, 1.45, 1.72, 0.12, 0.8, { rz: Math.PI });
    tweezers(toolWall, 1.68, 1.72, 0.12, 0.85, { rz: Math.PI });

    // 工具架下长搁板：罐 / 盒 / 刷筒
    box(toolWall, 3.7, 0.06, 0.34, 0, 1.2, 0.16, M.dark);
    for (const bx of [-1.6, 0, 1.6]) {
      box(toolWall, 0.07, 0.24, 0.26, bx, 1.05, 0.12, M.dark, { rx: 0.2 });
    }
    jar(toolWall, -1.55, 1.23, 0.16, 0.085, 0.2, goldSoft, 0.65);
    jar(toolWall, -1.3, 1.23, 0.16, 0.075, 0.17, silver, 0.5);
    jar(toolWall, -1.08, 1.23, 0.16, 0.07, 0.15, roseGold, 0.4);
    box(toolWall, 0.62, 0.2, 0.26, 0.62, 1.23 + 0.1, 0.16, M.green);
    box(toolWall, 0.66, 0.04, 0.3, 0.62, 1.45, 0.16, M.dark);
    sph(toolWall, 0.026, 0.62, 1.34, 0.31, M.brass, { seg: 12 });
    cyl(toolWall, 0.09, 0.075, 0.2, 1.25, 1.33, 0.16, M.ceramic, { seg: 18 }); // 笔筒
    brush(toolWall, 1.21, 1.52, 0.16, 0.75, { rz: 0.16 });
    screwdriver(toolWall, 1.3, 1.52, 0.17, 0.75, { rz: -0.14 });
    fileTool(toolWall, 1.27, 1.5, 0.13, 0.7, { rz: 0.05 });
    bookRow(toolWall, 1.45, 1.23, 0.16, 4);
  }

  // =========================================================================
  // 右侧展示柜：木框 + 玻璃 + 层板 + 射灯 + 陈列首饰（本地自建金属材质）
  // =========================================================================
  const display = new THREE.Group();
  display.name = 'displayCase';
  display.position.set(4.2, 0, -3.82);
  group.add(display);
  function ringOnStand(p, x, y, z, mat, gemMat) {
    cyl(p, 0.055, 0.07, 0.025, x, y + 0.012, z, M.dark, { seg: 18 });
    cone(p, 0.032, 0.11, x, y + 0.08, z, M.cream, { seg: 16 });
    torus(p, 0.045, 0.009, x, y + 0.145, z, mat, { seg: 30 });
    if (gemMat) sph(p, 0.017, x, y + 0.195, z, gemMat, { seg: 8, seg2: 6 });
  }
  function necklaceBust(p, x, y, z, mat, gemMat) {
    cyl(p, 0.11, 0.14, 0.03, x, y + 0.015, z, M.dark, { seg: 20 });
    sph(p, 0.15, x, y + 0.24, z, M.green, { sy: 1.35, sz: 0.72, seg: 20, seg2: 14 });
    cyl(p, 0.055, 0.075, 0.12, x, y + 0.47, z, M.green, { seg: 16 });
    torus(p, 0.115, 0.006, x, y + 0.33, z + 0.045, mat,
      { rx: 0.35, arc: Math.PI * 1.15, rz: Math.PI * 0.92, seg: 40 });
    cone(p, 0.026, 0.06, x, y + 0.185, z + 0.115, gemMat, { rx: Math.PI, seg: 8 });
    sph(p, 0.014, x, y + 0.225, z + 0.115, mat, { seg: 10 });
  }
  {
    const W = 2.7;
    const D = 0.72;
    // 底柜：双开门 + 抽屉 + 大理石台面
    box(display, W, 0.82, D, 0, 0.47, 0, M.dark);
    box(display, W + 0.1, 0.06, D + 0.1, 0, 0.91, 0, M.marble);
    box(display, W + 0.06, 0.12, D + 0.04, 0, 0.06, 0, M.black);
    for (const side of [-1, 1]) {
      box(display, 1.18, 0.58, 0.04, side * 0.64, 0.42, D / 2 + 0.01, M.mid);
      box(display, 1.0, 0.42, 0.02, side * 0.64, 0.42, D / 2 + 0.035, M.dark, { cast: false });
      sph(display, 0.03, side * 0.12, 0.42, D / 2 + 0.06, M.brass, { seg: 14 });
    }
    box(display, W - 0.24, 0.15, 0.04, 0, 0.78, D / 2 + 0.01, M.mid);
    for (const hx of [-0.85, 0, 0.85]) {
      cyl(display, 0.012, 0.012, 0.26, hx, 0.78, D / 2 + 0.055, M.brass,
        { rz: Math.PI / 2, seg: 10 });
    }
    // 玻璃罩：四立柱 + 顶框 + 前/侧/顶玻璃 + 背板
    const gy0 = 0.94;
    const gy1 = 2.62;
    const gh = gy1 - gy0;
    box(display, W - 0.12, gh, 0.045, 0, gy0 + gh / 2, -D / 2 + 0.05, M.green, { cast: false });
    for (const px of [-W / 2 + 0.06, W / 2 - 0.06]) {
      for (const pz of [-D / 2 + 0.06, D / 2 - 0.06]) {
        box(display, 0.075, gh, 0.075, px, gy0 + gh / 2, pz, M.dark);
        sph(display, 0.045, px, gy1 + 0.1, pz, M.brass, { seg: 14 });
      }
    }
    box(display, W + 0.08, 0.12, D + 0.08, 0, gy1 + 0.04, 0, M.dark);
    box(display, W - 0.3, 0.05, 0.04, 0, gy1 + 0.04, D / 2 + 0.045, M.brass, { cast: false });
    const glassOpts = { cast: false, recv: false };
    box(display, W - 0.14, gh - 0.06, 0.015, 0, gy0 + gh / 2, D / 2 - 0.06, M.glass, glassOpts);
    box(display, 0.015, gh - 0.06, D - 0.14, -W / 2 + 0.06, gy0 + gh / 2, 0, M.glass, glassOpts);
    box(display, 0.015, gh - 0.06, D - 0.14, W / 2 - 0.06, gy0 + gh / 2, 0, M.glass, glassOpts);
    box(display, W - 0.14, 0.015, D - 0.14, 0, gy1 - 0.03, 0, M.glass, glassOpts);
    // 层板（玻璃层板 + 黄铜托）两层
    const shelfYs = [gy0 + 0.02, gy0 + 0.58, gy0 + 1.12];
    for (let i = 1; i < shelfYs.length; i++) {
      box(display, W - 0.26, 0.022, D - 0.22, 0, shelfYs[i], 0, M.glass, glassOpts);
      box(display, W - 0.26, 0.018, 0.03, 0, shelfYs[i] - 0.02, D / 2 - 0.13, M.brass, { cast: false });
    }
    // 陈列：底层项链座 + 金条；中层戒指排 + 手镯；顶层项链 + 耳环架
    necklaceBust(display, -0.85, shelfYs[0], 0.02, gold, ruby);
    necklaceBust(display, 0.85, shelfYs[0], 0.02, silver, sapphire);
    box(display, 0.62, 0.05, 0.4, 0, shelfYs[0] + 0.025, 0.02, M.red);
    goldBar(display, -0.14, shelfYs[0] + 0.09, 0.02, 1.0, 0.12);
    goldBar(display, 0.15, shelfYs[0] + 0.09, 0.0, 1.0, -0.1);
    goldBar(display, 0.0, shelfYs[0] + 0.165, 0.01, 1.0, 0.02);
    const ringMats = [gold, roseGold, silver, gold, roseGold];
    const ringGems = [ruby, null, sapphire, emerald, null];
    for (let i = 0; i < 5; i++) {
      ringOnStand(display, -1.0 + i * 0.5, shelfYs[1] + 0.012, 0.1, ringMats[i], ringGems[i]);
    }
    for (let i = 0; i < 3; i++) {
      torus(display, 0.085, 0.013, -0.55 + i * 0.55, shelfYs[1] + 0.1, -0.16,
        i === 1 ? silver : gold, { rx: 0.25, seg: 36 });
      cyl(display, 0.02, 0.03, 0.05, -0.55 + i * 0.55, shelfYs[1] + 0.035, -0.16, M.dark, { seg: 12 });
    }
    necklaceBust(display, -0.8, shelfYs[2] + 0.012, 0.0, roseGold, emerald);
    // 耳环架
    const earringStand = new THREE.Group();
    earringStand.position.set(0.15, shelfYs[2] + 0.012, 0.05);
    display.add(earringStand);
    cyl(earringStand, 0.09, 0.11, 0.025, 0, 0.012, 0, M.dark, { seg: 18 });
    cyl(earringStand, 0.012, 0.012, 0.34, 0, 0.19, 0, M.brass, { seg: 10 });
    cyl(earringStand, 0.008, 0.008, 0.44, 0, 0.36, 0, M.brass, { rz: Math.PI / 2, seg: 8 });
    for (let i = 0; i < 4; i++) {
      const ex = -0.16 + i * 0.107;
      torus(earringStand, 0.028, 0.005, ex, 0.3, 0, i % 2 ? silver : gold, { seg: 20 });
      sph(earringStand, 0.014, ex, 0.255, 0, i % 2 ? sapphire : ruby, { seg: 8, seg2: 6 });
    }
    // 顶层小金冠摆件（环 + 尖齿 + 宝石）
    const crown = new THREE.Group();
    crown.position.set(0.92, shelfYs[2] + 0.012, 0.02);
    display.add(crown);
    cyl(crown, 0.13, 0.15, 0.03, 0, 0.015, 0, M.red, { seg: 20 });
    torus(crown, 0.11, 0.022, 0, 0.09, 0, gold, { rx: Math.PI / 2, seg: 36 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      cone(crown, 0.02, 0.09, Math.cos(a) * 0.11, 0.15, Math.sin(a) * 0.11, gold, { seg: 8 });
      sph(crown, 0.013, Math.cos(a) * 0.11, 0.205, Math.sin(a) * 0.11,
        i % 2 ? ruby : emerald, { seg: 8, seg2: 6 });
    }
    // 价格小牌
    for (const px of [-0.85, 0, 0.85]) {
      box(display, 0.16, 0.09, 0.01, px, shelfYs[0] + 0.06, 0.27, M.paper, { rx: -0.25, cast: false });
    }
    // 顶部射灯排：灯杯 + 发光面 + 一盏真实 SpotLight
    for (let i = 0; i < 3; i++) {
      const lx = -0.85 + i * 0.85;
      cyl(display, 0.045, 0.06, 0.09, lx, gy1 - 0.09, 0.16, M.black,
        { seg: 16, rx: 0.5 });
      cyl(display, 0.042, 0.042, 0.012, lx, gy1 - 0.125, 0.185, warmBulb,
        { seg: 16, rx: 0.5, cast: false });
    }
    const spot = new THREE.SpotLight(0xffd9a3, 14, 4.5, 0.85, 0.55, 1.6);
    spot.position.set(0, gy1 - 0.08, 0.2);
    spot.target.position.set(0, gy0 + 0.3, -0.05);
    display.add(spot);
    display.add(spot.target);
    animated.displaySpot = spot;
  }

  // =========================================================================
  // 左侧熔炼区：小熔炉 + 烟囱 + 坩埚钳 + 模具台 + 煤堆
  // =========================================================================
  const furnace = new THREE.Group();
  furnace.name = 'furnace';
  furnace.position.set(-4.75, 0, -1.55);
  furnace.rotation.y = 0.5; // 炉口朝向房间中央/相机
  group.add(furnace);
  {
    cyl(furnace, 0.62, 0.72, 0.18, 0, 0.09, 0, M.stone, { seg: 24 });
    cyl(furnace, 0.52, 0.6, 0.95, 0, 0.65, 0, M.iron, { seg: 24, name: 'furnaceBody' });
    // 炉身铆钉箍环
    for (const ry of [0.32, 0.68, 1.02]) {
      torus(furnace, ry === 0.32 ? 0.585 : 0.545, 0.022, 0, ry, 0, M.black,
        { rx: Math.PI / 2, seg: 36 });
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      sph(furnace, 0.02, Math.cos(a) * 0.555, 0.68, Math.sin(a) * 0.555, M.brass,
        { seg: 10, seg2: 8 });
    }
    cyl(furnace, 0.4, 0.52, 0.22, 0, 1.23, 0, M.iron, { seg: 24 }); // 炉肩
    cyl(furnace, 0.16, 0.16, 1.5, -0.12, 2.0, -0.1, M.iron, { seg: 18 }); // 烟囱
    cyl(furnace, 0.2, 0.16, 0.16, -0.12, 2.8, -0.1, M.black, { seg: 18 });
    torus(furnace, 0.165, 0.018, -0.12, 1.55, -0.1, M.black, { rx: Math.PI / 2, seg: 24 });
    torus(furnace, 0.165, 0.018, -0.12, 2.35, -0.1, M.black, { rx: Math.PI / 2, seg: 24 });
    // 炉口：拱形门框 + 黑洞 + 发光炉膛 + 火焰锥 + 煤块
    const mouth = new THREE.Group();
    mouth.position.set(0, 0.62, 0.52);
    furnace.add(mouth);
    torus(mouth, 0.27, 0.045, 0, 0, 0.02, M.stone, { seg: 32 });
    cyl(mouth, 0.27, 0.27, 0.06, 0, 0, -0.02, darkOpening,
      { rx: Math.PI / 2, seg: 28, cast: false });
    const glowMat = new THREE.MeshStandardMaterial({
      color: 0xff7a26, emissive: 0xff6a14, emissiveIntensity: 2.4, roughness: 0.6,
    });
    animated.furnaceGlow = glowMat;
    cyl(mouth, 0.21, 0.21, 0.04, 0, -0.03, 0.005, glowMat,
      { rx: Math.PI / 2, seg: 28, cast: false, name: 'furnaceGlowDisc' });
    const flameMat = new THREE.MeshStandardMaterial({
      color: 0xffc04d, emissive: 0xff9a1e, emissiveIntensity: 3.2,
      transparent: true, opacity: 0.92, roughness: 0.5,
    });
    animated.flameMat = flameMat;
    for (let i = 0; i < 5; i++) {
      const fx = -0.12 + i * 0.06;
      const flame = cone(mouth, 0.045 - Math.abs(i - 2) * 0.007, 0.3, fx, 0.05, 0.045,
        flameMat, { seg: 12, cast: false });
      flame.userData.phase = i * 1.37;
      animated.flames.push(flame);
    }
    for (let i = 0; i < 7; i++) {
      sph(mouth, 0.038, -0.14 + i * 0.047, -0.17 + (i % 2) * 0.03, 0.05,
        i % 3 ? M.charcoal : glowMat, { seg: 10, seg2: 8, sy: 0.75 });
    }
    // 炉门（半开，铰链在侧）+ 把手
    const door = new THREE.Group();
    door.position.set(-0.3, 0, 0.06);
    door.rotation.y = -0.85;
    mouth.add(door);
    cyl(door, 0.26, 0.26, 0.035, 0.27, 0, 0, M.iron, { rx: Math.PI / 2, seg: 28 });
    torus(door, 0.17, 0.016, 0.27, 0, 0.03, M.black, { seg: 28 });
    sph(door, 0.035, 0.47, 0, 0.05, M.dark, { seg: 12 });
    // 炉火点光
    const fireLight = new THREE.PointLight(0xff8a3a, 9, 5.5, 2);
    fireLight.position.set(0, 0.7, 0.95);
    furnace.add(fireLight);
    animated.furnaceLight = fireLight;
    // 炉顶坩埚 + 侧面风箱
    cyl(furnace, 0.13, 0.09, 0.18, 0.22, 1.42, 0.12, M.charcoal, { seg: 18 });
    cyl(furnace, 0.115, 0.115, 0.02, 0.22, 1.5, 0.12, glowMat, { seg: 18, cast: false });
    const bellows = new THREE.Group();
    bellows.position.set(0.68, 0.55, -0.15);
    bellows.rotation.z = -0.18;
    furnace.add(bellows);
    box(bellows, 0.5, 0.07, 0.34, 0, 0.09, 0, M.mid);
    box(bellows, 0.5, 0.07, 0.34, 0, -0.09, 0, M.mid);
    box(bellows, 0.44, 0.12, 0.28, 0.02, 0, 0, M.leather);
    cyl(bellows, 0.03, 0.05, 0.3, -0.38, 0, 0, M.iron, { rz: Math.PI / 2, seg: 12 });
    box(bellows, 0.22, 0.045, 0.07, 0.34, 0.12, 0, M.dark);
    box(bellows, 0.22, 0.045, 0.07, 0.34, -0.12, 0, M.dark);
    // 坩埚钳靠在炉边
    const tongs = new THREE.Group();
    tongs.position.set(0.52, 0.42, 0.42);
    tongs.rotation.set(0.35, 0.3, 0.5);
    furnace.add(tongs);
    for (const side of [-1, 1]) {
      cyl(tongs, 0.013, 0.016, 0.85, side * 0.035, 0, 0, M.iron,
        { rz: side * 0.07, seg: 10 });
      torus(tongs, 0.055, 0.011, side * 0.02, 0.46, 0, M.iron,
        { arc: Math.PI, rz: side > 0 ? -0.4 : Math.PI + 0.4, seg: 18 });
    }
    cyl(tongs, 0.024, 0.024, 0.04, 0, 0.12, 0, M.brass, { rx: Math.PI / 2, seg: 12 });
  }
  // 模具台（熔炉旁）
  const moldTable = new THREE.Group();
  moldTable.position.set(-4.55, 0, 0.05);
  moldTable.rotation.y = 0.22;
  group.add(moldTable);
  {
    box(moldTable, 1.25, 0.09, 0.62, 0, 0.82, 0, M.stone);
    box(moldTable, 1.32, 0.05, 0.68, 0, 0.76, 0, M.dark);
    for (const lx of [-0.52, 0.52]) {
      for (const lz of [-0.22, 0.22]) {
        box(moldTable, 0.09, 0.74, 0.09, lx, 0.37, lz, M.dark);
      }
    }
    box(moldTable, 1.05, 0.05, 0.5, 0, 0.18, 0, M.mid);
    // 铸锭模具：石墨块 + 金色凹槽 + 已脱模金条
    for (let i = 0; i < 3; i++) {
      const mx = -0.38 + i * 0.38;
      box(moldTable, 0.3, 0.07, 0.2, mx, 0.9, -0.12, M.charcoal);
      goldBar(moldTable, mx, 0.945, -0.12, 0.85, 0);
    }
    goldBar(moldTable, -0.3, 0.9, 0.16, 0.9, 0.3);
    goldBar(moldTable, -0.05, 0.9, 0.18, 0.9, -0.15);
    dish(moldTable, 0.38, 0.885, 0.15, 0.12, M.iron);
    cyl(moldTable, 0.09, 0.07, 0.16, 0.52, 0.945, -0.14, M.charcoal, { seg: 16 });
    // 下层煤块筐
    cyl(moldTable, 0.3, 0.24, 0.3, -0.25, 0.36, 0, M.mid, { seg: 18 });
    torus(moldTable, 0.3, 0.018, -0.25, 0.5, 0, M.dark, { rx: Math.PI / 2, seg: 24 });
    for (let i = 0; i < 9; i++) {
      sph(moldTable, 0.055, -0.38 + (i % 3) * 0.13, 0.52 + (i > 5 ? 0.05 : 0),
        -0.1 + Math.floor(i / 3) * 0.1, M.charcoal, { seg: 9, seg2: 7 });
    }
    jar(moldTable, 0.35, 0.205, 0.05, 0.09, 0.22, goldSoft, 0.5);
  }
  // 水淬桶
  cyl(group, 0.24, 0.19, 0.42, -3.7, 0.21, -0.55, M.iron, { seg: 20 });
  torus(group, 0.24, 0.016, -3.7, 0.42, -0.55, M.black, { rx: Math.PI / 2, seg: 24 });
  cyl(group, 0.215, 0.215, 0.015, -3.7, 0.4, -0.55,
    new THREE.MeshPhysicalMaterial({ color: 0x2e4a52, roughness: 0.1, envMapIntensity: 1.4 }),
    { seg: 20, cast: false });

  // =========================================================================
  // 右侧抛光机：机身 + 可旋转抛光轮 + 防护罩
  // =========================================================================
  const polish = new THREE.Group();
  polish.name = 'polishMachine';
  polish.position.set(4.95, 0, -0.55);
  polish.rotation.y = -0.55;
  group.add(polish);
  {
    // 机柜底座（抽屉 + 门）
    box(polish, 1.05, 0.78, 0.62, 0, 0.44, 0, M.green);
    box(polish, 1.14, 0.06, 0.7, 0, 0.86, 0, M.dark);
    box(polish, 1.1, 0.1, 0.66, 0, 0.05, 0, M.black);
    box(polish, 0.86, 0.18, 0.035, 0, 0.7, 0.325, M.mid);
    cyl(polish, 0.012, 0.012, 0.3, 0, 0.7, 0.365, M.brass, { rz: Math.PI / 2, seg: 10 });
    box(polish, 0.86, 0.42, 0.035, 0, 0.36, 0.325, M.mid);
    box(polish, 0.7, 0.3, 0.02, 0, 0.36, 0.345, M.green, { cast: false });
    sph(polish, 0.028, 0.36, 0.36, 0.37, M.brass, { seg: 12 });
    // 机身支柱 + 电机（横置圆柱 + 散热片）
    box(polish, 0.34, 0.22, 0.4, -0.12, 1.0, 0, M.iron);
    const motor = new THREE.Group();
    motor.position.set(-0.12, 1.28, 0);
    polish.add(motor);
    cyl(motor, 0.19, 0.19, 0.52, 0, 0, 0, M.iron, { rz: Math.PI / 2, seg: 24 });
    for (let i = 0; i < 7; i++) {
      torus(motor, 0.2, 0.014, -0.21 + i * 0.07, 0, 0, M.black,
        { ry: Math.PI / 2, seg: 28 });
    }
    cyl(motor, 0.13, 0.17, 0.12, -0.32, 0, 0, M.black, { rz: Math.PI / 2, seg: 20 });
    box(motor, 0.2, 0.11, 0.16, 0, 0.23, 0, M.black); // 接线盒
    cyl(motor, 0.035, 0.035, 0.2, 0.34, 0, 0, M.steel, { rz: Math.PI / 2, seg: 14 }); // 主轴
    // 抛光轮（animated.polishWheel，绕 X 轴旋转）
    const wheel = new THREE.Group();
    wheel.position.set(0.48, 1.28, 0);
    wheel.name = 'polishWheel';
    polish.add(wheel);
    cyl(wheel, 0.27, 0.27, 0.11, 0, 0, 0, M.cream, { rz: Math.PI / 2, seg: 36 });
    cyl(wheel, 0.275, 0.275, 0.035, 0, 0, 0, M.leather, { rz: Math.PI / 2, seg: 36 });
    for (const wx of [-0.062, 0.062]) {
      cyl(wheel, 0.09, 0.09, 0.018, wx, 0, 0, M.brass, { rz: Math.PI / 2, seg: 24 });
    }
    cyl(wheel, 0.032, 0.032, 0.17, 0, 0, 0, M.steel, { rz: Math.PI / 2, seg: 14 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      sph(wheel, 0.016, 0.075, Math.cos(a) * 0.06, Math.sin(a) * 0.06, M.iron,
        { seg: 10, seg2: 8 });
    }
    animated.polishWheel = wheel;
    // 防护罩：上半弧形罩（圆环段 + 两侧挡板）+ 托架
    torus(polish, 0.31, 0.035, 0.48, 1.28, 0, M.red,
      { ry: Math.PI / 2, arc: Math.PI * 1.05, rz: 0, seg: 36 });
    const guard = finish(new THREE.Mesh(
      new THREE.CylinderGeometry(0.315, 0.315, 0.17, 28, 1, true, 0, Math.PI), M.red),
    polish, 0.48, 1.28, 0, { rz: Math.PI / 2 });
    guard.material = new THREE.MeshStandardMaterial({
      color: 0x8e332c, roughness: 0.5, metalness: 0.2,
      side: THREE.DoubleSide, envMapIntensity: 0.6,
    });
    guard.rotation.set(0, 0, Math.PI / 2); // 半圆柱罩开口朝下，罩住轮顶
    box(polish, 0.05, 0.3, 0.05, 0.48, 1.62, -0.2, M.iron, { rx: 0.4 });
    // 集尘盘 + 待抛光戒指 + 抛光蜡块
    box(polish, 0.55, 0.035, 0.5, 0.42, 0.91, 0.05, M.steel);
    torus(polish, 0.05, 0.01, 0.3, 0.955, 0.16, gold, { rx: Math.PI / 2, seg: 28 });
    torus(polish, 0.045, 0.009, 0.45, 0.955, 0.2, silver, { rx: Math.PI / 2, seg: 28 });
    box(polish, 0.16, 0.05, 0.07, -0.38, 0.915, 0.18, M.green, { ry: 0.4 }); // 抛光蜡
    box(polish, 0.16, 0.05, 0.07, -0.4, 0.915, 0.02, M.red, { ry: -0.2 });
    // 开关盒（红绿按钮）
    box(polish, 0.2, 0.26, 0.09, -0.42, 1.08, 0.28, M.black, { rx: -0.25 });
    cyl(polish, 0.032, 0.032, 0.03, -0.47, 1.13, 0.335,
      new THREE.MeshStandardMaterial({ color: 0x2e7a3e, emissive: 0x1d5a2a, emissiveIntensity: 0.7 }),
      { rx: Math.PI / 2 - 0.25, seg: 16 });
    cyl(polish, 0.032, 0.032, 0.03, -0.36, 1.13, 0.335,
      new THREE.MeshStandardMaterial({ color: 0xa52a22, emissive: 0x6e140e, emissiveIntensity: 0.6 }),
      { rx: Math.PI / 2 - 0.25, seg: 16 });
    // 侧面小砂轮
    cyl(polish, 0.14, 0.14, 0.05, -0.52, 1.28, 0, M.stone, { rz: Math.PI / 2, seg: 28 });
    torus(polish, 0.155, 0.02, -0.52, 1.28, 0, M.iron,
      { ry: Math.PI / 2, arc: Math.PI, seg: 28 });
  }

  // =========================================================================
  // 吊灯两盏（工作台上方）：支点在天花，update 中轻微摆动
  // =========================================================================
  for (const lx of [-1.35, 1.35]) {
    const pivot = new THREE.Group();
    pivot.position.set(lx, 4.42, -0.8);
    pivot.name = 'pendantLamp';
    group.add(pivot);
    cyl(pivot, 0.07, 0.1, 0.07, 0, -0.03, 0, M.black, { seg: 16 });
    cyl(pivot, 0.012, 0.012, 1.25, 0, -0.68, 0, M.black, { seg: 8 });
    for (let i = 0; i < 6; i++) {
      torus(pivot, 0.028, 0.007, 0, -0.18 - i * 0.19, 0, M.iron,
        { ry: (i % 2) * Math.PI / 2, seg: 14 });
    }
    cyl(pivot, 0.035, 0.05, 0.1, 0, -1.34, 0, M.brass, { seg: 14 });
    // 墨绿搪瓷灯罩（外）+ 奶白内衬 + 黄铜边
    const shadeOuter = finish(new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.34, 0.3, 28, 1, true), M.green),
    pivot, 0, -1.52, 0, {});
    shadeOuter.material = new THREE.MeshStandardMaterial({
      color: 0x2c4a38, roughness: 0.42, metalness: 0.25,
      side: THREE.DoubleSide, envMapIntensity: 0.7,
    });
    torus(pivot, 0.34, 0.014, 0, -1.67, 0, M.brass, { rx: Math.PI / 2, seg: 36 });
    sph(pivot, 0.085, 0, -1.68, 0, warmBulb, { cast: false, seg: 18, sy: 1.15 });
    const light = new THREE.PointLight(0xffc98a, 16, 11, 2);
    light.position.set(0, -1.78, 0);
    pivot.add(light);
    animated.lampLights.push(light);
    animated.lampGroups.push(pivot);
  }

  // =========================================================================
  // 陈设：门 / 抽屉柜 / 书架 / 壁画证书 / 时钟 / 绿植 / 材料箱 / 边几托盘
  // =========================================================================
  // 右墙木门（带玻璃小窗、门把手、门垫、挂钩上的围裙）
  const doorGroup = new THREE.Group();
  doorGroup.name = 'door';
  doorGroup.position.set(5.96, 0, 2.5);
  doorGroup.rotation.y = -Math.PI / 2;
  group.add(doorGroup);
  {
    box(doorGroup, 1.14, 2.5, 0.12, 0, 1.25, -0.02, M.dark, { cast: false });
    box(doorGroup, 0.98, 2.34, 0.07, 0, 1.19, 0.03, M.mid);
    box(doorGroup, 0.62, 0.78, 0.03, 0, 1.78, 0.07, M.dark, { cast: false });
    box(doorGroup, 0.52, 0.68, 0.02, 0, 1.78, 0.085, M.glass, { cast: false, recv: false });
    box(doorGroup, 0.045, 0.68, 0.025, 0, 1.78, 0.09, M.dark, { cast: false });
    box(doorGroup, 0.52, 0.045, 0.025, 0, 1.78, 0.09, M.dark, { cast: false });
    plane(doorGroup, 0.5, 0.66, 0, 1.78, 0.075,
      new THREE.MeshBasicMaterial({ color: 0xe8c493 }), { recv: false });
    for (const py of [0.95, 0.42]) {
      box(doorGroup, 0.66, 0.44, 0.025, 0, py, 0.07, M.dark, { cast: false });
      box(doorGroup, 0.54, 0.33, 0.02, 0, py, 0.085, M.mid, { cast: false });
    }
    sph(doorGroup, 0.045, -0.38, 1.08, 0.12, M.brass, { seg: 16 });
    cyl(doorGroup, 0.02, 0.02, 0.07, -0.38, 1.08, 0.08, M.brass, { rx: Math.PI / 2, seg: 12 });
    cyl(doorGroup, 0.022, 0.022, 0.03, -0.38, 0.92, 0.075, M.iron, { rx: Math.PI / 2, seg: 12 });
    box(doorGroup, 0.5, 0.14, 0.02, 0, 2.28, 0.075, M.brass, { cast: false }); // 门牌
    box(doorGroup, 0.4, 0.035, 0.022, 0, 2.28, 0.078, M.charcoal, { cast: false });
    // 门垫
    box(doorGroup, 1.1, 0.025, 0.6, 0, 0.013, 0.48, M.leather, { cast: false });
    // 门边挂钩 + 围裙
    for (let i = 0; i < 3; i++) {
      sph(doorGroup, 0.026, -0.95 + i * 0.22, 1.85, 0.06, M.brass, { seg: 12 });
    }
    box(doorGroup, 0.52, 0.78, 0.03, -0.73, 1.32, 0.07, M.leather);
    box(doorGroup, 0.4, 0.3, 0.035, -0.73, 1.05, 0.085, M.dark, { cast: false });
    torus(doorGroup, 0.11, 0.012, -0.73, 1.8, 0.07, M.leather, { arc: Math.PI, seg: 20 });
  }

  // 左墙多抽屉材料柜
  const drawerCabinet = new THREE.Group();
  drawerCabinet.name = 'drawerCabinet';
  drawerCabinet.position.set(-5.62, 0, 2.1);
  drawerCabinet.rotation.y = Math.PI / 2;
  group.add(drawerCabinet);
  {
    box(drawerCabinet, 1.7, 2.05, 0.5, 0, 1.12, 0, M.dark);
    box(drawerCabinet, 1.8, 0.07, 0.58, 0, 2.18, 0, M.light);
    box(drawerCabinet, 1.76, 0.14, 0.54, 0, 0.07, 0, M.black);
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 3; col++) {
        const dx = -0.54 + col * 0.54;
        const dy = 0.42 + row * 0.37;
        box(drawerCabinet, 0.48, 0.31, 0.035, dx, dy, 0.26,
          (row + col) % 2 ? M.mid : M.light);
        box(drawerCabinet, 0.2, 0.07, 0.015, dx, dy + 0.07, 0.282, M.paper, { cast: false });
        box(drawerCabinet, 0.14, 0.016, 0.017, dx, dy + 0.07, 0.283, M.charcoal, { cast: false });
        torus(drawerCabinet, 0.045, 0.009, dx, dy - 0.07, 0.29, M.brass,
          { arc: Math.PI, rz: Math.PI, seg: 20 });
      }
    }
    jar(drawerCabinet, -0.55, 2.215, 0, 0.09, 0.22, goldSoft, 0.55);
    box(drawerCabinet, 0.05, 0.34, 0.4, 0.15, 2.39, 0, M.red);
    box(drawerCabinet, 0.45, 0.28, 0.36, 0.55, 2.36, 0, M.green);
    sph(drawerCabinet, 0.028, 0.55, 2.36, 0.2, M.brass, { seg: 12 });
  }

  // 后墙窄书架（工具架与展示柜之间）
  const shelf = new THREE.Group();
  shelf.position.set(2.62, 0, -4.18);
  group.add(shelf);
  {
    for (const side of [-1, 1]) box(shelf, 0.06, 2.3, 0.34, side * 0.42, 1.15, 0, M.dark);
    box(shelf, 0.9, 0.06, 0.38, 0, 2.32, 0, M.dark);
    box(shelf, 0.9, 0.12, 0.36, 0, 0.06, 0, M.dark);
    const shelfYs = [0.12, 0.68, 1.24, 1.8];
    for (const sy of shelfYs) box(shelf, 0.84, 0.045, 0.34, 0, sy, 0, M.mid);
    bookRow(shelf, -0.36, 0.145, 0, 9);
    jar(shelf, 0.24, 0.145, 0.02, 0.08, 0.2, silver, 0.5);
    bookRow(shelf, -0.36, 0.705, 0, 6);
    box(shelf, 0.34, 0.24, 0.26, 0.2, 0.825, 0, M.leather);
    box(shelf, 0.37, 0.04, 0.29, 0.2, 0.965, 0, M.dark);
    jar(shelf, -0.26, 1.265, 0, 0.075, 0.18, goldSoft, 0.7);
    jar(shelf, -0.05, 1.265, 0.02, 0.065, 0.15, roseGold, 0.45);
    plant(shelf, 0.26, 0, 0.36, 1.265);
    bookRow(shelf, -0.36, 1.825, 0, 8);
    sph(shelf, 0.11, 0.27, 1.95, 0, M.ceramic, { seg: 18 }); // 瓷瓶
    cyl(shelf, 0.045, 0.07, 0.14, 0.27, 2.1, 0, M.ceramic, { seg: 16 });
  }

  // 壁画 / 证书框 / 价目板
  function framedArt(x, y, z, ry, w, h, draw) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = ry;
    group.add(g);
    box(g, w + 0.09, h + 0.09, 0.05, 0, 0, 0, M.dark);
    box(g, w + 0.02, h + 0.02, 0.055, 0, 0, 0.004, goldSoft, { cast: false });
    plane(g, w, h, 0, 0, 0.035, M.paper, { cast: false });
    draw(g, w, h);
    return g;
  }
  // 风景画（左墙）
  framedArt(-5.94, 2.55, -0.4, Math.PI / 2, 1.25, 0.85, (g) => {
    plane(g, 1.25, 0.5, 0, 0.17, 0.04,
      new THREE.MeshBasicMaterial({ color: 0xe9c48d }), { recv: false });
    sph(g, 0.11, 0.32, 0.24, 0.045, new THREE.MeshBasicMaterial({ color: 0xfff0cd }),
      { cast: false, recv: false, sz: 0.08 });
    sph(g, 0.55, -0.35, -0.32, 0.045, new THREE.MeshStandardMaterial({ color: 0x5d6b52, roughness: 1 }),
      { cast: false, sy: 0.55, sz: 0.06 });
    sph(g, 0.48, 0.38, -0.36, 0.045, new THREE.MeshStandardMaterial({ color: 0x44503c, roughness: 1 }),
      { cast: false, sy: 0.5, sz: 0.06 });
  });
  // 证书（后墙，工具架左侧上方）
  framedArt(-2.35, 2.95, -4.44, 0, 0.72, 0.95, (g) => {
    torus(g, 0.13, 0.016, 0, 0.28, 0.045, goldSoft, { seg: 28 });
    sph(g, 0.045, 0, 0.28, 0.045, ruby, { seg: 8, seg2: 6 });
    for (let i = 0; i < 5; i++) {
      box(g, 0.46 - (i % 2) * 0.1, 0.022, 0.01, 0, 0.05 - i * 0.09, 0.04,
        M.charcoal, { cast: false });
    }
    cyl(g, 0.055, 0.055, 0.012, 0.2, -0.36, 0.045, M.red, { rx: Math.PI / 2, seg: 20, cast: false });
  });
  // 价目/订单黑板（右墙）
  framedArt(5.94, 2.5, 0.6, -Math.PI / 2, 1.1, 1.35, (g) => {
    plane(g, 1.1, 1.35, 0, 0, 0.038,
      new THREE.MeshStandardMaterial({ color: 0x2b332c, roughness: 0.95 }), { recv: false });
    for (let i = 0; i < 7; i++) {
      box(g, 0.55, 0.025, 0.01, -0.18, 0.5 - i * 0.16, 0.045, M.cream, { cast: false });
      box(g, 0.22, 0.025, 0.01, 0.36, 0.5 - i * 0.16, 0.045, goldSoft, { cast: false });
    }
    torus(g, 0.07, 0.01, 0, 0.58, 0.045, gold, { seg: 24 });
  });

  // 挂钟（后墙左上）
  const clock = new THREE.Group();
  clock.position.set(-2.35, 3.95, -4.42);
  group.add(clock);
  cyl(clock, 0.3, 0.3, 0.07, 0, 0, 0, M.dark, { rx: Math.PI / 2, seg: 32 });
  cyl(clock, 0.26, 0.26, 0.075, 0, 0, 0.005, M.paper, { rx: Math.PI / 2, seg: 32, cast: false });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    box(clock, 0.018, i % 3 === 0 ? 0.055 : 0.032, 0.01,
      Math.sin(a) * 0.215, Math.cos(a) * 0.215, 0.045, M.charcoal,
      { rz: -a, cast: false });
  }
  box(clock, 0.028, 0.16, 0.012, 0.045, 0.055, 0.05, M.black, { rz: -0.9, cast: false });
  box(clock, 0.02, 0.22, 0.012, -0.03, 0.09, 0.052, M.black, { rz: 0.35, cast: false });
  sph(clock, 0.025, 0, 0, 0.055, M.brass, { seg: 12 });

  // 边几 + 半成品托盘（工作台左侧）
  const sideTable = new THREE.Group();
  sideTable.position.set(-2.55, 0, -0.75);
  group.add(sideTable);
  {
    cyl(sideTable, 0.46, 0.46, 0.05, 0, 0.78, 0, M.marble, { seg: 28 });
    cyl(sideTable, 0.48, 0.48, 0.03, 0, 0.745, 0, M.dark, { seg: 28 });
    cyl(sideTable, 0.045, 0.06, 0.68, 0, 0.4, 0, M.dark, { seg: 14 });
    cyl(sideTable, 0.3, 0.34, 0.05, 0, 0.025, 0, M.dark, { seg: 24 });
    box(sideTable, 0.62, 0.03, 0.42, 0, 0.82, 0, M.dark, { ry: 0.15 });
    box(sideTable, 0.56, 0.014, 0.36, 0, 0.84, 0, M.green, { ry: 0.15, cast: false });
    for (let i = 0; i < 3; i++) {
      ringOnStand(sideTable, -0.18 + i * 0.18, 0.845, 0.02,
        [gold, silver, roseGold][i], [emerald, null, ruby][i]);
    }
    jar(sideTable, 0.3, 0.805, -0.24, 0.065, 0.15, goldSoft, 0.5);
  }

  // 材料木箱 / 麻袋（角落堆放）
  function crate(x, z, ry, y = 0, s = 1) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = ry;
    g.scale.setScalar(s);
    group.add(g);
    box(g, 0.72, 0.5, 0.52, 0, 0.25, 0, M.mid);
    for (const cy of [0.08, 0.25, 0.42]) {
      box(g, 0.75, 0.07, 0.55, 0, cy, 0, M.dark, { cast: false });
    }
    for (const cx of [-0.32, 0.32]) box(g, 0.07, 0.52, 0.55, cx, 0.26, 0, M.dark, { cast: false });
    return g;
  }
  crate(-5.35, 3.85, 0.3);
  crate(-5.3, 3.8, -0.12, 0.52, 0.85);
  crate(5.45, -2.1, -0.25);
  sph(group, 0.34, 5.3, 0.3, 3.85, M.cream, { sy: 0.92, seg: 18, seg2: 12 }); // 麻袋
  torus(group, 0.16, 0.035, 5.3, 0.58, 3.85, M.leather, { rx: Math.PI / 2, seg: 20 });
  plant(group, -5.35, -3.75, 1.15);
  plant(group, 5.45, 3.9, 0.95);
  plant(group, -3.15, -3.95, 0.8);
  plant(group, 2.95, 3.75, 0.7);

  // =========================================================================
  // 光照：低强度环境光 + 窗户方向光（阴影）+ 吊灯/炉火/展示柜已在各处添加
  // =========================================================================
  const hemi = new THREE.HemisphereLight(0xffe6c4, 0x4a3421, 0.55);
  group.add(hemi);
  const ambient = new THREE.AmbientLight(0xffd9b0, 0.22);
  group.add(ambient);

  const sun = new THREE.DirectionalLight(0xffd2a0, 3.1);
  sun.name = 'windowSun';
  sun.position.set(-4.25, 3.4, -3.2);
  sun.target.position.set(1.6, 0.4, 1.8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -8;
  sun.shadow.camera.right = 8;
  sun.shadow.camera.top = 7;
  sun.shadow.camera.bottom = -5;
  sun.shadow.camera.near = 0.5;
  sun.shadow.camera.far = 22;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.025;
  sun.shadow.radius = 4;
  group.add(sun);
  group.add(sun.target);
  animated.sun = sun;
  animated.hemi = hemi;

  // 相机侧极弱暖填充（避免正面全黑，不投阴影）
  const fill = new THREE.PointLight(0xffe0bb, 6, 16, 2);
  fill.position.set(0, 3.2, 6.2);
  group.add(fill);
  animated.fill = fill;

  // =========================================================================
  // 窗光尘埃粒子（Points，在光束体积内缓慢飘动）
  // =========================================================================
  const DUST_COUNT = 340;
  const dustPos = new Float32Array(DUST_COUNT * 3);
  const dustBase = new Float32Array(DUST_COUNT * 3);
  const dustPhase = new Float32Array(DUST_COUNT);
  let seed = 987654321;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < DUST_COUNT; i++) {
    // 沿窗->室内斜光束分布：t 越大越深入房间、越低
    const t = rnd();
    const x = -4.25 + t * 3.4 + (rnd() - 0.5) * 1.9;
    const y = 3.1 - t * 2.3 + (rnd() - 0.5) * 1.1;
    const z = -4.1 + t * 3.6 + (rnd() - 0.5) * 1.2;
    dustBase[i * 3] = x;
    dustBase[i * 3 + 1] = Math.max(0.25, y);
    dustBase[i * 3 + 2] = z;
    dustPhase[i] = rnd() * Math.PI * 2;
  }
  dustPos.set(dustBase);
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({
    color: 0xffe2b0, size: 0.032, sizeAttenuation: true,
    transparent: true, opacity: 0.5, depthWrite: false,
    blending: THREE.AdditiveBlending,
  }));
  dust.name = 'windowDust';
  dust.frustumCulled = false;
  group.add(dust);
  animated.dust = dust;

  // =========================================================================
  // 锚点
  // =========================================================================
  const anchors = {
    benchTop: new THREE.Vector3(0, BENCH_TOP + 0.03, -0.8),
    furnace: new THREE.Vector3(-4.75, 0.75, -1.55),
    polishMachine: new THREE.Vector3(4.95, 1.15, -0.55),
    displayCase: new THREE.Vector3(4.2, 1.7, -3.82),
    door: new THREE.Vector3(5.9, 1.2, 2.5),
    customerSpot: new THREE.Vector3(1.7, 0, 1.55),
    smithSpot: new THREE.Vector3(0.15, 0, -2.0),
    toolWall: new THREE.Vector3(0.25, 2.25, -4.35),
    windowPos: new THREE.Vector3(-4.25, 2.32, -4.4),
    moldTable: new THREE.Vector3(-4.55, 0.9, 0.05),
    drawerCabinet: new THREE.Vector3(-5.6, 1.2, 2.1),
    sideTable: new THREE.Vector3(-2.55, 0.85, -0.75),
  };

  // =========================================================================
  // 动画更新：炉火呼吸 / 火焰跳动 / 吊灯微摆与光强微动 / 尘埃飘动 / 抛光轮
  // =========================================================================
  function update(t, dt) {
    const step = Math.min(dt || 0.016, 0.05);
    // 炉火呼吸（多频正弦叠加，接近真实火光闪烁）
    const flicker = 0.82
      + 0.13 * Math.sin(t * 7.3)
      + 0.09 * Math.sin(t * 13.7 + 1.7)
      + 0.06 * Math.sin(t * 2.1 + 0.5);
    if (animated.furnaceGlow) animated.furnaceGlow.emissiveIntensity = 2.4 * flicker;
    if (animated.flameMat) animated.flameMat.emissiveIntensity = 3.2 * flicker;
    if (animated.furnaceLight) animated.furnaceLight.intensity = 9 * flicker;
    for (const flame of animated.flames) {
      const p = flame.userData.phase || 0;
      const s = 0.88 + 0.22 * Math.sin(t * 9 + p) + 0.1 * Math.sin(t * 17 + p * 2);
      flame.scale.set(1, Math.max(0.55, s), 1);
      flame.rotation.z = 0.09 * Math.sin(t * 6.2 + p);
      flame.position.y = 0.05 + 0.02 * Math.sin(t * 11 + p);
    }
    // 吊灯轻微摆动 + 光强微动（两盏相位错开）
    animated.lampGroups.forEach((pivot, i) => {
      pivot.rotation.z = 0.016 * Math.sin(t * 0.85 + i * 2.1);
      pivot.rotation.x = 0.011 * Math.sin(t * 0.63 + i * 1.4);
    });
    animated.lampLights.forEach((light, i) => {
      light.intensity = 16 * (1 + 0.035 * Math.sin(t * 5.1 + i * 3.3)
        + 0.02 * Math.sin(t * 11.7 + i));
    });
    // 抛光轮怠速旋转（绕自身 X 轴）
    if (animated.polishWheel && animated.polishSpeed) {
      animated.polishWheel.rotation.x += animated.polishSpeed * step;
    }
    // 窗光尘埃缓慢飘动
    if (animated.dust) {
      const pos = animated.dust.geometry.attributes.position;
      const arr = pos.array;
      for (let i = 0; i < DUST_COUNT; i++) {
        const p = dustPhase[i];
        arr[i * 3] = dustBase[i * 3] + 0.14 * Math.sin(t * 0.22 + p)
          + 0.05 * Math.sin(t * 0.7 + p * 2);
        arr[i * 3 + 1] = dustBase[i * 3 + 1] + 0.11 * Math.sin(t * 0.17 + p * 1.7)
          - 0.04 * ((t * 0.03 + p) % 1);
        arr[i * 3 + 2] = dustBase[i * 3 + 2] + 0.12 * Math.cos(t * 0.19 + p);
      }
      pos.needsUpdate = true;
      animated.dust.material.opacity = 0.42 + 0.1 * Math.sin(t * 0.4);
    }
  }

  return { group, anchors, animated, update };
}
