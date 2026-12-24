// jewelry.js — 《金匠小铺》重制版：程序化首饰模型
// 无外部依赖。调用方传入 THREE 命名空间。
//   buildJewelry(THREE, category, metal, opts) -> THREE.Group
//   group.userData.setRoughness(r)     抛光程度（金属材质 roughness）
//   group.userData.setFormProgress(p)  0 粗坯 -> 1 成品
//   group.userData.gemMesh / metalMeshes
// 模型中心在原点，整体尺寸约 0.35–0.6 单位，适合放在展示台 / 加工垫上旋转。

export const JEWELRY_CATEGORIES = ['ring', 'gemRing', 'necklace', 'bangle', 'pendant', 'earrings'];

// ---------------------------------------------------------------- 材质

const METALS = {
  gold:     { color: 0xd9a441, metalness: 1.0 },
  roseGold: { color: 0xe0a184, metalness: 1.0 },
  silver:   { color: 0xd8dce2, metalness: 1.0 },
  platinum: { color: 0xe8eaee, metalness: 1.0 },
  copper:   { color: 0xb87347, metalness: 1.0 },
  brass:    { color: 0xc9a24b, metalness: 1.0 },
};

const DEFAULT_GEMS = {
  ring: 0xd7263d, gemRing: 0x2f6fd0, necklace: 0x12a594,
  bangle: 0x8b5cf6, pendant: 0xd7263d, earrings: 0x12a594,
};

function metalMaterial(THREE, metal, roughness) {
  const def = METALS[metal] || METALS.gold;
  const Mat = THREE.MeshStandardMaterial || THREE.MeshPhongMaterial;
  return new Mat({
    color: def.color,
    metalness: def.metalness,
    roughness,
    envMapIntensity: 1.15,
  });
}

function gemMaterial(THREE, color) {
  // 物理材质：高光 + 轻微透光感，切面靠 flatShading 呈现。
  if (THREE.MeshPhysicalMaterial) {
    return new THREE.MeshPhysicalMaterial({
      color,
      metalness: 0,
      roughness: 0.05,
      flatShading: true,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
      ior: 2.1,
      transmission: 0.25,
      thickness: 0.12,
      envMapIntensity: 1.8,
      emissive: color,
      emissiveIntensity: 0.08,
    });
  }
  return new THREE.MeshStandardMaterial({
    color, metalness: 0.1, roughness: 0.08, flatShading: true,
    envMapIntensity: 1.6, emissive: color, emissiveIntensity: 0.12,
  });
}

// 确定性伪随机（粗坯抖动用，保证同一件首饰每次长得一样）
function seededRand(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const lerp = (a, b, t) => a + (b - a) * t;

// ---------------------------------------------------------------- 零件

// 有倒角的环形剖面（Lathe 绕 Y 轴），返回 mesh；调用方决定朝向。
// R: 环中心半径, thick: 径向厚度, width: 轴向宽度, bulge: 外圈微凸（戒圈外弧面）
function latheBand(THREE, mat, R, thick, width, bulge = 0) {
  const ch = Math.min(thick, width) * 0.32; // 倒角
  const ri = R - thick / 2, ro = R + thick / 2, hw = width / 2;
  const pts = [];
  const P = (x, y) => pts.push(new THREE.Vector2(x, y));
  P(ri, -hw + ch);
  P(ri + ch * 0.7, -hw);
  P(ro - ch, -hw);
  P(ro, -hw + ch);
  if (bulge > 0) P(ro + bulge, 0); // 外圈中部微凸，戒圈更圆润
  P(ro, hw - ch);
  P(ro - ch, hw);
  P(ri + ch * 0.7, hw);
  P(ri, hw - ch);
  P(ri, -hw + ch); // 闭合内壁
  const geo = new THREE.LatheGeometry(pts, 72);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

// 明亮式切割宝石：冠部截锥 + 腰棱 + 亭部锥，8 面 flatShading。
// 原点在腰棱中心，台面朝 +Y。radius 为腰棱半径。
function facetedGem(THREE, mat, radius) {
  const g = new THREE.Group();
  const seg = 8;
  const crownH = radius * 0.55, pavH = radius * 1.15;
  const crown = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.58, radius, crownH, seg, 1), mat);
  crown.position.y = crownH / 2;
  crown.rotation.y = Math.PI / seg;
  const pavilion = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius * 0.04, pavH, seg, 1), mat);
  pavilion.position.y = -pavH / 2;
  const table = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, radius * 0.06, seg, 1), mat);
  table.position.y = crownH;
  table.rotation.y = Math.PI / seg;
  g.add(crown, pavilion, table);
  g.userData.crownH = crownH;
  g.userData.pavH = pavH;
  return g;
}

// 水滴形宝石：Lathe 剖面（尖端朝 +Y，圆肚朝 -Y），多边形截面 + flatShading 出切面感。
function teardropGem(THREE, mat, radius, height) {
  const pts = [];
  const N = 14;
  for (let i = 0; i <= N; i++) {
    const t = i / N;                       // 0 底部 -> 1 尖端
    const y = -height / 2 + t * height;
    // 下半圆润、上半收尖的水滴剖面
    const r = radius * Math.sin(Math.PI * Math.pow(1 - t, 0.72)) * (1 - 0.25 * t);
    pts.push(new THREE.Vector2(Math.max(r, 0.0001), y));
  }
  const geo = new THREE.LatheGeometry(pts, 12);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  const g = new THREE.Group();
  g.add(mesh);
  return g;
}

// 椭圆蛋面宝石（吊坠用）：压扁的球 + 切面
function ovalGem(THREE, mat, rx, ry, rz) {
  const geo = new THREE.SphereGeometry(1, 14, 10);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.scale.set(rx, ry, rz);
  const g = new THREE.Group();
  g.add(mesh);
  return g;
}

function torus(THREE, mat, radius, tube, arc) {
  return new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 12, 64, arc), mat);
}

function ball(THREE, mat, r, w = 20, h = 14) {
  return new THREE.Mesh(new THREE.SphereGeometry(r, w, h), mat);
}

// 四爪镶：爪座 + 四根向内收的爪柱（带爪尖小球）。返回 {group, claws[]}
// claws 的 rotation 由 formProgress 驱动开合，枢轴在爪根部。
function fourProngSetting(THREE, mat, gemRadius, seatY) {
  const group = new THREE.Group();
  // 托座：上宽下窄的锥台 + 底圈
  const basket = new THREE.Mesh(
    new THREE.CylinderGeometry(gemRadius * 0.95, gemRadius * 0.42, gemRadius * 0.85, 24), mat);
  basket.position.y = seatY - gemRadius * 0.55;
  const collar = torus(THREE, mat, gemRadius * 0.46, gemRadius * 0.14);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = seatY - gemRadius * 0.98;
  group.add(basket, collar);

  const claws = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const pivot = new THREE.Group();
    pivot.position.set(Math.cos(a) * gemRadius * 0.92, seatY - gemRadius * 0.35,
                       Math.sin(a) * gemRadius * 0.92);
    pivot.rotation.y = -a + Math.PI / 2; // 让 pivot 的 +Z 指向环外
    const len = gemRadius * 1.05;
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(gemRadius * 0.13, gemRadius * 0.17, len, 10), mat);
    post.position.y = len / 2;
    const tip = ball(THREE, mat, gemRadius * 0.2, 12, 10);
    tip.position.y = len;
    pivot.add(post, tip);
    pivot.rotation.x = -0.16; // 成品：爪尖向内扣住宝石（绕 X 负转使顶部朝 -Z 即朝中心）
    group.add(pivot);
    claws.push(pivot);
  }
  return { group, claws, metalParts: [basket, collar] };
}

// ---------------------------------------------------------------- 主入口

export function buildJewelry(THREE, category, metal = 'gold', opts = {}) {
  if (!JEWELRY_CATEGORIES.includes(category)) category = 'ring';
  const baseScale = opts.scale ?? 1;
  let baseRoughness = opts.roughness ?? 0.3;
  const gemColor = opts.gemColor ?? DEFAULT_GEMS[category];

  const metalMat = metalMaterial(THREE, metal, baseRoughness);
  const gemMat = gemMaterial(THREE, gemColor);
  const rand = seededRand(category.length * 131 + String(metal).length * 17 + 7);

  const group = new THREE.Group();
  group.name = `jewelry:${category}`;
  const metalMeshes = [];
  let gemMesh = null;

  // --- formProgress 注册表：每个零件记录成品变换与粗坯偏移，p 时插值 ---
  const formParts = [];
  function reg(obj, rough = {}) {
    formParts.push({
      obj,
      fp: obj.position.clone(), fr: obj.rotation.clone(), fs: obj.scale.clone(),
      rp: obj.position.clone().add(new THREE.Vector3(
        rough.x || 0, rough.y || 0, rough.z || 0)),
      rr: new THREE.Euler(
        obj.rotation.x + (rough.rx || 0),
        obj.rotation.y + (rough.ry || 0),
        obj.rotation.z + (rough.rz || 0)),
      rs: obj.scale.clone().multiply(new THREE.Vector3(
        rough.sx ?? 1, rough.sy ?? 1, rough.sz ?? 1)),
    });
    return obj;
  }
  function addMetal(parent, mesh) {
    parent.add(mesh);
    mesh.traverse ? mesh.traverse((o) => { if (o.isMesh) metalMeshes.push(o); })
                  : metalMeshes.push(mesh);
    return mesh;
  }

  // ================================================================ 各品类
  if (category === 'ring' || category === 'gemRing') {
    const R = 0.21;
    const band = latheBand(THREE, metalMat, R, category === 'ring' ? 0.05 : 0.042,
                           category === 'ring' ? 0.095 : 0.07, 0.012);
    band.rotation.x = Math.PI / 2; // 立起来，戒孔朝向观众（+Z）
    addMetal(group, band);
    reg(band, { sx: 1.05, sy: 0.94, rz: 0.03 }); // 粗坯：略椭圆

    // 戒臂向戒头收分：顶部两侧小肩
    for (const s of [-1, 1]) {
      const shoulder = ball(THREE, metalMat, 0.034);
      shoulder.scale.set(1, 1.25, 0.9);
      shoulder.position.set(s * 0.075, R - 0.015, 0);
      addMetal(group, shoulder);
      reg(shoulder, { y: -0.02, sx: 1.3, sy: 0.75 });
    }

    if (category === 'ring') {
      // 素戒：印章式戒面（压扁圆台 + 内圈细线凹槽装饰）
      const face = new THREE.Mesh(
        new THREE.CylinderGeometry(0.085, 0.07, 0.035, 40), metalMat);
      face.scale.set(1.25, 1, 0.85);
      face.position.y = R + 0.028;
      addMetal(group, face);
      reg(face, { y: 0.025, rz: 0.1, sx: 1.12, sz: 1.12 });
      const groove = torus(THREE, metalMat, 0.068, 0.0045);
      groove.rotation.x = Math.PI / 2;
      groove.scale.set(1.25, 0.85, 1);
      groove.position.y = R + 0.047;
      addMetal(group, groove);
      reg(groove, { y: 0.05, rz: -0.08 });
      // 戒面中央一颗小宝石点缀（也让 gemMesh 有引用）
      gemMesh = facetedGem(THREE, gemMat, 0.032);
      gemMesh.position.y = R + 0.052;
      group.add(gemMesh);
      reg(gemMesh, { y: 0.07, rz: 0.25 });
    } else {
      // 宝石戒指：四爪镶 + 明亮式切割宝石
      const seatY = R + 0.075;
      const setting = fourProngSetting(THREE, metalMat, 0.085, seatY);
      group.add(setting.group);
      setting.metalParts.forEach((m) => metalMeshes.push(m));
      setting.claws.forEach((c) => {
        c.traverse((o) => { if (o.isMesh) metalMeshes.push(o); });
        reg(c, { rx: 0.42 }); // 粗坯：爪向外张开未合拢
      });
      gemMesh = facetedGem(THREE, gemMat, 0.082);
      gemMesh.position.y = seatY + 0.01;
      group.add(gemMesh);
      reg(gemMesh, { y: 0.085, rz: 0.18, rx: 0.1 }); // 粗坯：宝石未落座、悬高歪斜
    }
    group.position.y = -0.02;
  }

  else if (category === 'necklace') {
    // 珠链：沿悬链线感的弧线排小珠，大小交替，两端上扬
    const beads = 46;
    const beadGeo = new THREE.SphereGeometry(1, 14, 10);
    for (let i = 0; i < beads; i++) {
      const t = i / (beads - 1);            // 0 左端 -> 1 右端
      const a = lerp(-1, 1, t);             // -1..1
      const x = a * 0.27;
      const y = -0.16 + 0.42 * Math.pow(Math.abs(a), 2.1); // 中间垂低、两端高
      const r = 0.0135 + 0.0035 * (i % 2);
      const bead = new THREE.Mesh(beadGeo, metalMat);
      bead.scale.setScalar(r);
      bead.position.set(x, y, 0);
      addMetal(group, bead);
      // 粗坯：珠子位置参差、大小不一
      reg(bead, {
        x: (rand() - 0.5) * 0.03, y: (rand() - 0.5) * 0.035,
        sx: 0.75 + rand() * 0.6, sy: 0.75 + rand() * 0.6, sz: 0.75 + rand() * 0.6,
      });
    }
    // 链尾扣环
    for (const s of [-1, 1]) {
      const clasp = torus(THREE, metalMat, 0.022, 0.006);
      clasp.position.set(s * 0.285, 0.285, 0);
      addMetal(group, clasp);
      reg(clasp, { rz: s * 0.6, y: -0.03 });
    }
    // 吊坠：水滴宝石 + 包边 + 吊环，挂在弧线最低点
    const pendant = new THREE.Group();
    pendant.position.set(0, -0.245, 0);
    gemMesh = teardropGem(THREE, gemMat, 0.055, 0.15);
    gemMesh.scale.z = 0.62;
    pendant.add(gemMesh);
    reg(gemMesh, { y: -0.045, rz: 0.3 });
    const bezel = torus(THREE, metalMat, 0.058, 0.009);
    bezel.scale.set(1, 1.32, 0.7);
    bezel.position.y = -0.008;
    addMetal(pendant, bezel);
    reg(bezel, { sx: 1.15, sy: 1.1, rz: -0.12 });
    const bail = torus(THREE, metalMat, 0.02, 0.006);
    bail.position.y = 0.095;
    addMetal(pendant, bail);
    reg(bail, { rz: 0.5, y: 0.02 });
    group.add(pendant);
    reg(pendant, { rz: 0.14, y: -0.02 });
  }

  else if (category === 'bangle') {
    const R = 0.245;
    const band = latheBand(THREE, metalMat, R, 0.034, 0.115, 0.006);
    band.rotation.x = Math.PI / 2;
    addMetal(group, band);
    reg(band, { sx: 1.045, sy: 0.95, rz: -0.025 });
    // 两道纹样凹槽线圈（细 torus 贴在外圈上下缘）
    for (const s of [-1, 1]) {
      const line = torus(THREE, metalMat, R + 0.02, 0.0042);
      line.position.z = s * 0.042;
      addMetal(group, line);
      reg(line, { sx: 1.03, sy: 0.97, z: s * 0.012 });
    }
    // 正面一圈菱形纹样：小压扁菱形沿圆周排布，交替镶小宝石点
    const studs = 18;
    for (let i = 0; i < studs; i++) {
      const a = (i / studs) * Math.PI * 2;
      const x = Math.cos(a) * (R + 0.004), y = Math.sin(a) * (R + 0.004);
      if (i % 3 === 0) {
        const dot = ball(THREE, gemMat, 0.013, 10, 8);
        dot.position.set(x, y, 0.058);
        group.add(dot);
        if (!gemMesh) gemMesh = dot;
        reg(dot, { z: 0.03, sx: 1.4, sy: 1.4, sz: 1.4 });
      } else {
        const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.016), metalMat);
        diamond.scale.set(1, 1.5, 0.45);
        diamond.position.set(x, y, 0.056);
        diamond.rotation.z = a - Math.PI / 2;
        addMetal(group, diamond);
        reg(diamond, { rz: 0.5, z: 0.02, sx: 1.35, sy: 1.35 });
      }
    }
    // 开口镯头：两端圆珠收尾（顶部留小缺口感）
    for (const s of [-1, 1]) {
      const cap = ball(THREE, metalMat, 0.03);
      cap.position.set(s * 0.055, R + 0.01, 0);
      addMetal(group, cap);
      reg(cap, { x: s * 0.035, y: 0.02, sx: 1.3, sy: 0.8 });
    }
  }

  else if (category === 'pendant') {
    // 椭圆宝石 + 包边圈 + 背托 + 吊环 + 一小段珠链
    gemMesh = ovalGem(THREE, gemMat, 0.105, 0.14, 0.055);
    gemMesh.position.y = -0.045;
    group.add(gemMesh);
    reg(gemMesh, { y: 0.06, rz: 0.16, sx: 1.08, sy: 0.94 });
    const bezel = torus(THREE, metalMat, 0.125, 0.016);
    bezel.scale.set(0.92, 1.18, 0.75);
    bezel.position.y = -0.045;
    addMetal(group, bezel);
    reg(bezel, { sx: 1.1, sy: 1.06, rz: -0.07 });
    // 包边外圈一圈小珠滚边
    const dots = 26;
    for (let i = 0; i < dots; i++) {
      const a = (i / dots) * Math.PI * 2;
      const dot = ball(THREE, metalMat, 0.0095, 10, 8);
      dot.position.set(Math.cos(a) * 0.128, -0.045 + Math.sin(a) * 0.16, 0.012);
      addMetal(group, dot);
      reg(dot, { x: (rand() - 0.5) * 0.02, y: (rand() - 0.5) * 0.02, sx: 1.5, sy: 1.5, sz: 1.5 });
    }
    // 冠座 + 吊环
    const crown = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.07, 24), metalMat);
    crown.position.y = 0.125;
    addMetal(group, crown);
    reg(crown, { y: 0.03, rz: 0.2 });
    const bail = torus(THREE, metalMat, 0.034, 0.009);
    bail.position.y = 0.195;
    addMetal(group, bail);
    reg(bail, { rz: 0.55, y: 0.025 });
    // 顶部一小段链（暗示挂绳走向）
    for (let i = 0; i < 9; i++) {
      const t = i / 8, a = lerp(-1, 1, t);
      const bead = ball(THREE, metalMat, 0.011, 12, 9);
      bead.position.set(a * 0.17, 0.235 + 0.055 * Math.abs(a), 0);
      addMetal(group, bead);
      reg(bead, { y: (rand() - 0.5) * 0.03, sx: 1.4, sy: 1.4, sz: 1.4 });
    }
  }

  else if (category === 'earrings') {
    for (const s of [-1, 1]) {
      const ear = new THREE.Group();
      ear.position.x = s * 0.145;
      // 耳钩：CatmullRom 曲线扫掠出鱼钩形
      const hookPts = [
        new THREE.Vector3(0, -0.02, 0),
        new THREE.Vector3(0, 0.10, 0.005),
        new THREE.Vector3(s * 0.012, 0.20, -0.02),
        new THREE.Vector3(s * 0.03, 0.245, -0.07),
        new THREE.Vector3(s * 0.035, 0.20, -0.13),
        new THREE.Vector3(s * 0.03, 0.12, -0.145),
      ];
      const hook = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hookPts), 32, 0.006, 8), metalMat);
      addMetal(ear, hook);
      reg(hook, { rz: s * 0.12, sx: 1.1 });
      // 钩下小珠 + 连接环
      const bead = ball(THREE, metalMat, 0.018);
      bead.position.y = -0.035;
      addMetal(ear, bead);
      reg(bead, { sx: 1.45, sy: 0.8, sz: 1.45 });
      const link = torus(THREE, metalMat, 0.02, 0.0055);
      link.position.y = -0.075;
      addMetal(ear, link);
      reg(link, { rz: 0.6 });
      // 水滴宝石 + 金属帽盖
      const drop = teardropGem(THREE, gemMat, 0.052, 0.155);
      drop.scale.z = 0.66;
      drop.position.y = -0.185;
      ear.add(drop);
      reg(drop, { y: -0.05, rz: s * 0.28 });
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.055, 20), metalMat);
      cap.position.y = -0.105;
      addMetal(ear, cap);
      reg(cap, { y: 0.025, rz: -s * 0.3 });
      const rim = torus(THREE, metalMat, 0.05, 0.007);
      rim.scale.set(1, 1.35, 0.66);
      rim.position.y = -0.195;
      addMetal(ear, rim);
      reg(rim, { sx: 1.14, sy: 1.08, rz: s * 0.1 });
      group.add(ear);
      reg(ear, { rz: s * 0.07, y: s > 0 ? 0.018 : -0.012 }); // 粗坯：一对高低不齐
      if (!gemMesh) gemMesh = drop;
    }
    group.position.y = 0.01;
  }

  // ================================================================ 状态接口
  let formProgress = 1;

  function applyMaterial() {
    // 粗坯更哑光；抛光（setRoughness）在此基础上叠加
    const eff = Math.min(1, baseRoughness + (1 - formProgress) * 0.45);
    metalMat.roughness = eff;
    if (gemMat.roughness !== undefined) {
      gemMat.roughness = 0.05 + (1 - formProgress) * 0.35;
    }
    metalMat.needsUpdate = false;
  }

  function applyForm() {
    const p = formProgress;
    const e = p * p * (3 - 2 * p); // smoothstep，变化更自然
    for (const part of formParts) {
      part.obj.position.lerpVectors(part.rp, part.fp, e);
      part.obj.rotation.set(
        lerp(part.rr.x, part.fr.x, e),
        lerp(part.rr.y, part.fr.y, e),
        lerp(part.rr.z, part.fr.z, e));
      part.obj.scale.set(
        lerp(part.rs.x, part.fs.x, e),
        lerp(part.rs.y, part.fs.y, e),
        lerp(part.rs.z, part.fs.z, e));
    }
    // 整体粗坯感：略不规则缩放 + 微倾，成品归正
    const rough = 1 - e;
    group.scale.set(
      baseScale * (1 + rough * 0.035),
      baseScale * (1 - rough * 0.03),
      baseScale * (1 + rough * 0.02));
    group.rotation.z = rough * 0.035;
    applyMaterial();
  }

  group.userData.category = category;
  group.userData.metal = metal;
  group.userData.gemMesh = gemMesh;
  group.userData.metalMeshes = metalMeshes;
  group.userData.metalMaterial = metalMat;
  group.userData.gemMaterial = gemMat;

  group.userData.setRoughness = (r) => {
    baseRoughness = clamp01(r);
    applyMaterial();
  };
  group.userData.getRoughness = () => baseRoughness;
  group.userData.setFormProgress = (p) => {
    formProgress = clamp01(p);
    applyForm();
  };
  group.userData.getFormProgress = () => formProgress;

  group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  applyForm();
  return group;
}
