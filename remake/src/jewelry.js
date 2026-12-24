// jewelry.js — 《金匠小铺》V3：程序化首饰模型（设计驱动可见差异）
// 无外部依赖。调用方传入 THREE 命名空间。
//   buildJewelry(THREE, category, metal, opts) -> THREE.Group
//   opts 兼容 v2：{gemColor, roughness, scale}；V3 新增 opts.design =
//     {profile, pattern, finish, gemCount, gemType, setting, size}
//     profile 轮廓（slim/classic/bold/dome/flat）改变戒圈/镯身粗细弧面；
//     pattern 纹样（vine藤蔓/wave水波/star星芒）表面刻纹线条；
//     finish 表面处理（polished亮面/matte哑光/brushed拉丝/satin缎面/hammered锤纹）；
//     gemCount/gemType/setting（prong爪镶/bezel包镶/pave密镶）宝石数量与镶法；
//     size 尺寸（数字倍率或 S/M/L）。
//   group.userData.setRoughness(r)     抛光程度（金属材质 roughness）
//   group.userData.setFormProgress(p)  0 粗坯 -> 1 成品
//   group.userData.setPatternDepth(d)  纹样深度 0 无纹 -> 1 深刻（刻纹显隐/粗细）
//   group.userData.setDefects(defects) 缺陷可视化：裂纹线/暗斑/缺口/歪斜宝石
//   group.userData.setSurface(v)       表面光泽 0 粗糙暗哑 -> 1 镜面亮
//   group.userData.gemMesh / gemMeshes / metalMeshes / design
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

const GEM_TYPES = {
  ruby: 0xc1122f, sapphire: 0x1d4fa3, emerald: 0x0e8a52, diamond: 0xeef4ff,
  amethyst: 0x7d3fb0, topaz: 0xe0a51e, aquamarine: 0x54c4c9, opal: 0xdfe8e4,
  garnet: 0x7a1020, pearl: 0xf2ead8,
};
function gemTypeColor(gemType) {
  if (typeof gemType === 'number') return gemType;
  if (typeof gemType === 'string') {
    if (/红宝|石榴/.test(gemType)) return GEM_TYPES.ruby;
    if (/蓝宝/.test(gemType)) return GEM_TYPES.sapphire;
    if (/祖母绿|绿/.test(gemType)) return GEM_TYPES.emerald;
    if (/钻/.test(gemType)) return GEM_TYPES.diamond;
    if (/紫/.test(gemType)) return GEM_TYPES.amethyst;
    if (/珍珠/.test(gemType)) return GEM_TYPES.pearl;
    if (/黄/.test(gemType)) return GEM_TYPES.topaz;
    const k = gemType.toLowerCase().replace(/[\s_-]/g, '');
    if (GEM_TYPES[k] != null) return GEM_TYPES[k];
  }
  return null;
}
// 表面处理 -> 基础粗糙度 + 各向异性（拉丝的方向性反光）
const FINISHES = {
  polished: { roughness: 0.08, anisotropy: 0 },
  matte:    { roughness: 0.58, anisotropy: 0 },
  brushed:  { roughness: 0.34, anisotropy: 0.85 },
  satin:    { roughness: 0.42, anisotropy: 0.45 },
  hammered: { roughness: 0.4, anisotropy: 0.15 },
};
function finishOf(finish) {
  if (typeof finish === 'string') {
    if (/哑|matte/.test(finish)) return FINISHES.matte;
    if (/拉丝|brushed/.test(finish)) return FINISHES.brushed;
    if (/缎|satin/.test(finish)) return FINISHES.satin;
    if (/锤|hammered/.test(finish)) return FINISHES.hammered;
    if (/亮|polished|mirror/.test(finish)) return FINISHES.polished;
  }
  return null;
}

function metalMaterial(THREE, metal, roughness, anisotropy) {
  const def = METALS[metal] || METALS.gold;
  // 物理材质支持各向异性（拉丝/缎面方向反光）；不支持时退回标准材质
  if (THREE.MeshPhysicalMaterial) {
    const mat = new THREE.MeshPhysicalMaterial({
      color: def.color,
      metalness: def.metalness,
      roughness,
      envMapIntensity: 1.2,
      clearcoat: 0.25,
      clearcoatRoughness: 0.3,
    });
    if (anisotropy && 'anisotropy' in mat) mat.anisotropy = anisotropy;
    return mat;
  }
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
  const design = opts.design || {};
  const sizeScale = typeof design.size === 'number' ? design.size
    : design.size === 'S' ? 0.85 : design.size === 'L' ? 1.16 : 1;
  const baseScale = (opts.scale ?? 1) * sizeScale;
  const finish = finishOf(design.finish);
  let baseRoughness = opts.roughness ?? (finish ? finish.roughness : 0.3);
  const gemColor = opts.gemColor ?? gemTypeColor(design.gemType) ?? DEFAULT_GEMS[category];
  // 轮廓 profile -> 厚度/宽度/弧面系数（戒圈、镯身直接受影响）
  const profile = String(design.profile || 'classic');
  const profileF = /slim|细/.test(profile) ? { thick: 0.72, width: 0.8, bulge: 0.5 }
    : /vintage|复古/.test(profile) ? { thick: 1.15, width: 1.1, bulge: 1.8 }
    : /bold|宽|厚/.test(profile) ? { thick: 1.4, width: 1.3, bulge: 1 }
    : /dome|圆|凸/.test(profile) ? { thick: 1.1, width: 1.05, bulge: 2.6 }
    : /flat|平/.test(profile) ? { thick: 0.95, width: 1.2, bulge: 0.05 }
    : { thick: 1, width: 1, bulge: 1 };

  const metalMat = metalMaterial(THREE, metal, baseRoughness, finish ? finish.anisotropy : 0);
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
    const band = latheBand(THREE, metalMat, R,
                           (category === 'ring' ? 0.05 : 0.042) * profileF.thick,
                           (category === 'ring' ? 0.095 : 0.07) * profileF.width,
                           0.012 * profileF.bulge);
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
    const band = latheBand(THREE, metalMat, R, 0.034 * profileF.thick,
                           0.115 * profileF.width, 0.006 * profileF.bulge);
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

  // ================================================================ V3 设计叠加层
  // 主宝石锚点（各品类近似位置），供镶法/多宝石/缺陷定位
  const GEM_ANCHOR = {
    ring: { x: 0, y: 0.285, z: 0.02, r: 0.05 },
    gemRing: { x: 0, y: 0.3, z: 0, r: 0.085 },
    necklace: { x: 0, y: -0.245, z: 0.04, r: 0.055 },
    bangle: { x: 0, y: 0.245, z: 0.06, r: 0.045 },
    pendant: { x: 0, y: -0.045, z: 0.055, r: 0.11 },
    earrings: { x: 0, y: -0.185, z: 0.04, r: 0.052 },
  }[category];
  const gemMeshes = gemMesh ? [gemMesh] : [];

  // ---- 纹样刻纹：沿表面走线的凹槽管（藤蔓/水波/星芒形状不同）
  const patternMat = new (THREE.MeshStandardMaterial || THREE.MeshPhongMaterial)({
    color: 0x4a3418, roughness: 0.85, metalness: 0.4, transparent: true, opacity: 0.9,
  });
  const patternGroup = new THREE.Group();
  patternGroup.name = 'pattern';
  group.add(patternGroup);
  {
    const pattern = String(design.pattern || '');
    const pts = [];
    const N = 64;
    const isBand = category === 'ring' || category === 'gemRing' || category === 'bangle';
    const bandR = category === 'bangle' ? 0.265 : 0.232;
    const bandZ = category === 'bangle' ? 0.062 : 0.05;
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1);
      if (isBand) {
        const a = -Math.PI * 0.92 + t * Math.PI * 1.84;
        let rOff = 0, zOff = 0;
        if (/wave|水波|波浪/.test(pattern)) zOff = Math.sin(t * Math.PI * 8) * 0.02;
        else if (/star|星芒|星/.test(pattern)) rOff = Math.abs(Math.sin(t * Math.PI * 10)) * 0.028;
        else if (/vine|藤蔓|藤/.test(pattern)) {
          rOff = Math.sin(t * Math.PI * 6) * 0.016;
          zOff = Math.cos(t * Math.PI * 6) * 0.014;
        }
        pts.push(new THREE.Vector3(
          Math.cos(a) * (bandR + rOff), Math.sin(a) * (bandR + rOff), bandZ + zOff));
      } else {
        const cx = GEM_ANCHOR.x, cy = GEM_ANCHOR.y, cz = GEM_ANCHOR.z + 0.035;
        let x, y;
        if (/wave|水波|波浪/.test(pattern)) {
          x = cx + lerp(-0.11, 0.11, t); y = cy + Math.sin(t * Math.PI * 4) * 0.035;
        } else if (/star|星芒|星/.test(pattern)) {
          const a = -Math.PI / 2 + t * Math.PI * 4;
          const r = 0.025 + Math.abs(Math.sin(t * Math.PI * 5)) * 0.085;
          x = cx + Math.cos(a) * r; y = cy + Math.sin(a) * r;
        } else if (/vine|藤蔓|藤/.test(pattern)) {
          x = cx + lerp(-0.11, 0.11, t);
          y = cy + Math.sin(t * Math.PI * 3) * 0.04 + Math.sin(t * Math.PI * 9) * 0.012;
        } else {
          const a = t * Math.PI * 2;
          x = cx + Math.cos(a) * 0.09; y = cy + Math.sin(a) * 0.11;
        }
        pts.push(new THREE.Vector3(x, y, cz));
      }
    }
    if (pattern && !/none|无|plain|素/.test(pattern)) {
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 128, 0.0045, 6), patternMat);
      patternGroup.add(tube);
      // 藤蔓加小叶点、星芒加中心点，纹样一眼可辨
      if (/vine|藤/.test(pattern)) {
        for (let i = 4; i < N; i += 8) {
          const leaf = ball(THREE, patternMat, 0.011, 10, 8);
          leaf.scale.set(1.5, 0.7, 0.4);
          leaf.position.copy(pts[i]);
          leaf.rotation.z = i * 0.7;
          patternGroup.add(leaf);
        }
      }
    }
  }

  // ---- 锤纹表面：小凹点（hammered finish 可见差异）
  if (finish === FINISHES.hammered) {
    const dimpleMat = new (THREE.MeshStandardMaterial || THREE.MeshPhongMaterial)({
      color: 0x8a6a30, roughness: 0.7, metalness: 0.8, transparent: true, opacity: 0.55,
    });
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      const d = ball(THREE, dimpleMat, 0.014, 10, 8);
      const isBand = category === 'ring' || category === 'gemRing' || category === 'bangle';
      if (isBand) {
        const R = category === 'bangle' ? 0.262 : 0.23;
        d.position.set(Math.cos(a) * R, Math.sin(a) * R, category === 'bangle' ? 0.06 : 0.048);
      } else {
        d.position.set(GEM_ANCHOR.x + Math.cos(a) * 0.1,
                       GEM_ANCHOR.y + Math.sin(a) * 0.12, GEM_ANCHOR.z + 0.03);
      }
      d.scale.z = 0.35;
      patternGroup.add(d);
    }
  }

  // ---- 镶嵌方式 + 多颗宝石
  {
    const setting = String(design.setting || '');
    const gemCount = Math.max(1, Math.min(9, Math.round(design.gemCount ?? opts.gemCount ?? 1)));
    if (/bezel|包镶|包/.test(setting)) {
      const bezel = torus(THREE, metalMat, GEM_ANCHOR.r * 1.08, GEM_ANCHOR.r * 0.22);
      bezel.position.set(GEM_ANCHOR.x, GEM_ANCHOR.y, GEM_ANCHOR.z);
      addMetal(group, bezel);
    } else if (/pave|密镶|密/.test(setting)) {
      // 密镶：一圈小宝石围主石
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const dot = ball(THREE, gemMat, GEM_ANCHOR.r * 0.3, 10, 8);
        dot.position.set(
          GEM_ANCHOR.x + Math.cos(a) * GEM_ANCHOR.r * 1.35,
          GEM_ANCHOR.y + Math.sin(a) * GEM_ANCHOR.r * 1.35,
          GEM_ANCHOR.z + 0.01);
        group.add(dot);
        gemMeshes.push(dot);
      }
    } else if (/prong|爪/.test(setting) && category !== 'gemRing') {
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const claw = ball(THREE, metalMat, GEM_ANCHOR.r * 0.24, 10, 8);
        claw.position.set(
          GEM_ANCHOR.x + Math.cos(a) * GEM_ANCHOR.r * 0.95,
          GEM_ANCHOR.y + Math.sin(a) * GEM_ANCHOR.r * 0.95,
          GEM_ANCHOR.z + GEM_ANCHOR.r * 0.45);
        addMetal(group, claw);
      }
    }
    // 副石：gemCount>1 时沿主石两侧弧排（数量真实可见）
    for (let i = 1; i < gemCount; i++) {
      const side = i % 2 === 1 ? -1 : 1;
      const rank = Math.ceil(i / 2);
      const r = GEM_ANCHOR.r * (0.62 - rank * 0.07);
      const extra = facetedGem(THREE, gemMat, Math.max(0.018, r));
      extra.position.set(
        GEM_ANCHOR.x + side * rank * GEM_ANCHOR.r * 1.55,
        GEM_ANCHOR.y - rank * GEM_ANCHOR.r * 0.32,
        GEM_ANCHOR.z);
      extra.rotation.x = Math.PI / 2.6;
      group.add(extra);
      gemMeshes.push(extra);
    }
  }

  // ---- 缺陷可视化层（setDefects 重建）
  const defectGroup = new THREE.Group();
  defectGroup.name = 'defects';
  group.add(defectGroup);
  let currentDefects = [];

  // ================================================================ 状态接口
  let formProgress = 1;
  let patternDepth = design.pattern ? 0.75 : 0;
  let surfaceValue = clamp01(1 - baseRoughness);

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
  group.userData.design = design;
  group.userData.gemMesh = gemMesh;
  group.userData.gemMeshes = gemMeshes;
  group.userData.metalMeshes = metalMeshes;
  group.userData.metalMaterial = metalMat;
  group.userData.gemMaterial = gemMat;
  group.userData.patternGroup = patternGroup;
  group.userData.defectGroup = defectGroup;

  group.userData.setRoughness = (r) => {
    baseRoughness = clamp01(r);
    surfaceValue = clamp01(1 - baseRoughness);
    applyMaterial();
  };
  group.userData.getRoughness = () => baseRoughness;
  group.userData.setFormProgress = (p) => {
    formProgress = clamp01(p);
    applyForm();
  };
  group.userData.getFormProgress = () => formProgress;

  // 表面光泽：0 粗糙暗哑 -> 1 镜面；同步 roughness 与反光强度
  group.userData.setSurface = (v) => {
    surfaceValue = clamp01(v);
    baseRoughness = lerp(0.72, 0.06, surfaceValue);
    if ('envMapIntensity' in metalMat) metalMat.envMapIntensity = 0.7 + surfaceValue * 0.9;
    applyMaterial();
  };
  group.userData.getSurface = () => surfaceValue;

  // 纹样深度：刻纹由几乎不可见 -> 深暗凹槽（透明度+粗细感+前凸）
  group.userData.setPatternDepth = (d) => {
    patternDepth = clamp01(d);
    patternGroup.visible = patternDepth > 0.02 && patternGroup.children.length > 0;
    patternMat.opacity = 0.12 + patternDepth * 0.88;
    const s = 0.75 + patternDepth * 0.45;
    patternGroup.scale.set(1, 1, s);
  };
  group.userData.getPatternDepth = () => patternDepth;

  // 缺陷可视化：检验时能指认——裂纹线/暗斑/缺口/划痕/歪斜宝石
  group.userData.setDefects = (defects) => {
    currentDefects = Array.isArray(defects) ? defects : [];
    // 清空旧缺陷层
    while (defectGroup.children.length) {
      const child = defectGroup.children[0];
      defectGroup.remove(child);
      if (child.geometry && child.geometry.dispose) child.geometry.dispose();
      const mats = Array.isArray(child.material) ? child.material
        : (child.material ? [child.material] : []);
      for (const m of mats) if (m.dispose) m.dispose();
    }
    if (gemMesh) gemMesh.rotation.z = 0;
    const Mat = THREE.MeshStandardMaterial || THREE.MeshPhongMaterial;
    currentDefects.forEach((defect, idx) => {
      const sev = clamp01(defect && defect.severity != null ? defect.severity : 0.5);
      if (sev <= 0.03) return;
      const key = `${defect.id || ''} ${defect.label || ''}`;
      // 确定性落点：绕主石/戒面分布，同一缺陷每次位置一致
      const a = idx * 2.4 + 0.6;
      const cx = GEM_ANCHOR.x + Math.cos(a) * 0.13;
      const cy = GEM_ANCHOR.y + Math.sin(a) * 0.1 - 0.04;
      const cz = GEM_ANCHOR.z + 0.055;
      if (/crack|裂|cold-shut|冷隔|stress|应力/.test(key)) {
        // 锯齿裂纹线
        const pts = [];
        const len = 0.1 + sev * 0.16;
        for (let i = 0; i <= 6; i++) {
          const t = i / 6;
          pts.push(new THREE.Vector3(
            cx + (t - 0.5) * len,
            cy + Math.sin(t * Math.PI * 3 + idx) * 0.018 * (1 + sev),
            cz));
        }
        const crack = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.0035 + sev * 0.004, 5),
          new Mat({ color: 0x1a1208, roughness: 1, metalness: 0 }));
        defectGroup.add(crack);
      } else if (/thin|过薄|dent|凹/.test(key)) {
        const dent = ball(THREE, new Mat({
          color: 0x6a5228, roughness: 0.9, metalness: 0.6, transparent: true, opacity: 0.75,
        }), 0.045 + sev * 0.05, 14, 10);
        dent.scale.set(1.5, 0.75, 0.3);
        dent.position.set(cx, cy, cz);
        defectGroup.add(dent);
      } else if (/incomplete|不完整|missing|未镶|缺|chip|崩|notch/.test(key)) {
        // 缺口：深色楔块咬掉一块轮廓
        const notch = new THREE.Mesh(
          new THREE.BoxGeometry(0.05 + sev * 0.07, 0.04 + sev * 0.05, 0.05),
          new Mat({ color: 0x241a10, roughness: 1, metalness: 0.2 }));
        notch.position.set(cx + 0.06, cy + 0.05, cz);
        notch.rotation.z = 0.6;
        defectGroup.add(notch);
      } else if (/misalign|歪|松动|loose/.test(key)) {
        if (gemMesh) gemMesh.rotation.z = (0.12 + sev * 0.3) * (idx % 2 ? -1 : 1);
        const gap = ball(THREE, new Mat({
          color: 0x2a2016, roughness: 1, transparent: true, opacity: 0.7,
        }), 0.03 + sev * 0.03, 12, 9);
        gap.scale.set(1.4, 0.6, 0.35);
        gap.position.set(GEM_ANCHOR.x + 0.07, GEM_ANCHOR.y - 0.05, cz);
        defectGroup.add(gap);
      } else if (/scratch|划痕|shallow|过浅/.test(key)) {
        // 一组平行细划痕
        for (let i = 0; i < 4; i++) {
          const line = new THREE.Mesh(
            new THREE.BoxGeometry(0.13 + sev * 0.08, 0.004, 0.004),
            new Mat({ color: 0x5a4626, roughness: 1, transparent: true, opacity: 0.5 + sev * 0.4 }));
          line.position.set(cx, cy + (i - 1.5) * 0.018, cz);
          line.rotation.z = 0.35 + idx * 0.2;
          defectGroup.add(line);
        }
      } else {
        // 暗斑类：氧化/过热变色/夹渣/飞溅/硬度不足/扭曲等统一暗斑+小点
        const spot = ball(THREE, new Mat({
          color: /overheat|过热|oxid|氧化/.test(key) ? 0x7a4a20 : 0x3d2c18,
          roughness: 1, metalness: 0.2, transparent: true, opacity: 0.45 + sev * 0.45,
        }), 0.04 + sev * 0.055, 16, 12);
        spot.scale.set(1.35, 0.85, 0.3);
        spot.position.set(cx, cy, cz);
        defectGroup.add(spot);
        for (let i = 0; i < 3; i++) {
          const dot = ball(THREE, spot.material, 0.012 + sev * 0.012, 10, 8);
          dot.scale.z = 0.35;
          dot.position.set(cx + Math.cos(a + i * 2.1) * 0.09,
                           cy + Math.sin(a + i * 2.1) * 0.06, cz);
          defectGroup.add(dot);
        }
      }
    });
    return currentDefects;
  };
  group.userData.getDefects = () => currentDefects.slice();

  group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  applyForm();
  group.userData.setPatternDepth(patternDepth);
  return group;
}
