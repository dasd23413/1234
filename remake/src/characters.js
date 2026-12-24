// characters.js — 《金匠小铺》V3：程序化角色（顾客 / 金匠）
// 无外部依赖。调用方传入 THREE 命名空间。
//   createCharacter(THREE, { role: 'customer'|'smith', seed }) ->
//   { group, update(t, dt), setEmotion(name), gesture(name),
//     walkTo(pos, duration, onDone), faceTowards(vec), headLook(vec|null) }
// gesture：give/receive/wave/work/think（v2）+ inspect 举起成品端详、
//   present 双手递出成品（V3，成品检查/交付演出）；work 时右手持工具、
//   左手扶工件，姿势随敲击节奏起伏。比例微调：头身比约 1:7.2 更自然。
// 总高约 1.7 单位，脚底在 group 原点，面朝 +Z。所有动画在 update 内推进。

// ---------------------------------------------------------------- 工具

function mulberry32(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
// 角度插值（走最短弧）
function lerpAngle(a, b, t) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
// 手势包络：0->1 抬起、保持、1->0 放下
function envelope(t, rise = 0.28, fall = 0.72) {
  if (t < rise) return smooth(t / rise);
  if (t > fall) return smooth((1 - t) / (1 - fall));
  return 1;
}

const SKIN = [0xf6cfa5, 0xeebd93, 0xdfa878, 0xc98a5e, 0xa96b42, 0x8a5433];
const HAIR = [0x2b2118, 0x4a3120, 0x6e4a26, 0x9c6b30, 0xc9a24b, 0x8d8d94, 0x3a3f4a, 0x7a2e22];
const TOPS = [0x4a6fa5, 0xb5533c, 0x3f7d5c, 0xd9a441, 0x7a5fa0, 0x44546a, 0xc26d8d, 0x5b8a8a, 0xe0d6c2, 0x8a4b2f];
const BOTTOMS = [0x3a4256, 0x5a4632, 0x2e3138, 0x6b705c, 0x7d8590, 0x4a3a52, 0x8a6d4b];
const SHOES = [0x3a2c20, 0x22242a, 0x6e4a26, 0x8a8f98, 0xb5533c, 0xe8e4da];
const ACCENTS = [0xd7263d, 0xd9a441, 0x12a594, 0x8b5cf6, 0xe8e4da, 0x2f6fd0];

// ---------------------------------------------------------------- 主入口

export function createCharacter(THREE, opts = {}) {
  const role = opts.role === 'smith' ? 'smith' : 'customer';
  const seed = (opts.seed ?? 1) >>> 0;
  const rand = mulberry32(seed * 7919 + (role === 'smith' ? 104729 : 31));
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];

  const skinColor = pick(SKIN);
  const hairColor = pick(HAIR);
  const topColor = role === 'smith' ? pick([0x8a7a63, 0x6b705c, 0x7d6a55, 0x5a6b7d]) : pick(TOPS);
  const bottomColor = pick(BOTTOMS);
  const shoeColor = pick(SHOES);
  const accentColor = pick(ACCENTS);
  const hairStyle = role === 'smith'
    ? pick(['short', 'bun', 'short', 'cap-hair'])
    : pick(['short', 'bun', 'long', 'curly', 'ponytail', 'bald', 'mohawk']);
  const build = 0.92 + rand() * 0.18;      // 体型宽窄
  const heightScale = 0.96 + rand() * 0.07;

  const mat = (color, rough = 0.85) => new THREE.MeshStandardMaterial({
    color, roughness: rough, metalness: 0,
  });
  const skinMat = mat(skinColor, 0.65);
  const hairMat = mat(hairColor, 0.9);
  const topMat = mat(topColor, 0.9);
  const bottomMat = mat(bottomColor, 0.92);
  const shoeMat = mat(shoeColor, 0.7);
  const accentMat = mat(accentColor, 0.8);
  const darkMat = mat(0x1c1a18, 0.5);

  // 胶囊（旧版 THREE 无 CapsuleGeometry 时退回圆柱）
  function capsule(r, len, material) {
    let geo;
    if (THREE.CapsuleGeometry) geo = new THREE.CapsuleGeometry(r, len, 6, 16);
    else geo = new THREE.CylinderGeometry(r, r, len + r * 2, 16);
    return new THREE.Mesh(geo, material);
  }
  function ball(r, material, w = 20, h = 14) {
    return new THREE.Mesh(new THREE.SphereGeometry(r, w, h), material);
  }
  function box(w, h, d, material) {
    return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  }

  // ================================================================ 骨架
  // 比例：总高 ~1.7，头高 ~0.235（头身比约 1:7.2，V3 微调更自然）
  const group = new THREE.Group();
  group.name = `character:${role}:${seed}`;
  const body = new THREE.Group();          // 呼吸 / 起伏 / 跳跃作用层
  group.add(body);

  const HIP_Y = 0.92, SHOULDER_Y = 1.38, NECK_Y = 1.44, HEAD_Y = 1.565;
  const HEAD_R = 0.116;

  const hips = new THREE.Group();
  hips.position.y = HIP_Y;
  body.add(hips);

  // ---- 躯干：胶囊微收腰 + 骨盆
  const torso = capsule(0.155 * build, 0.30, topMat);
  torso.position.y = HIP_Y + 0.24;
  torso.scale.set(1.12, 1, 0.78);
  body.add(torso);
  const pelvis = capsule(0.145 * build, 0.08, bottomMat);
  pelvis.position.y = HIP_Y + 0.01;
  pelvis.scale.set(1.08, 0.85, 0.8);
  body.add(pelvis);
  // 衣领
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.022, 10, 24), accentMat);
  collar.rotation.x = Math.PI / 2 - 0.25;
  collar.position.set(0, SHOULDER_Y + 0.045, 0.01);
  body.add(collar);
  // 脖子
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.052, 0.1, 14), skinMat);
  neck.position.y = NECK_Y - 0.01;
  body.add(neck);

  // ---- 头（枢轴在颈部，便于点头 / 转头）
  const head = new THREE.Group();
  head.position.y = NECK_Y;
  body.add(head);
  const skull = ball(HEAD_R, skinMat, 28, 22);
  skull.position.y = HEAD_Y - NECK_Y;
  skull.scale.set(0.92, 1.04, 0.96);
  head.add(skull);
  const jaw = ball(HEAD_R * 0.78, skinMat, 22, 16);
  jaw.position.set(0, HEAD_Y - NECK_Y - 0.055, 0.022);
  jaw.scale.set(0.88, 0.8, 0.9);
  head.add(jaw);
  // 耳朵
  for (const s of [-1, 1]) {
    const ear = ball(0.028, skinMat, 12, 10);
    ear.scale.set(0.45, 0.85, 0.65);
    ear.position.set(s * HEAD_R * 0.92, HEAD_Y - NECK_Y - 0.01, 0);
    head.add(ear);
  }
  // 鼻子
  const nose = ball(0.02, skinMat, 12, 10);
  nose.scale.set(0.8, 1.1, 1.15);
  nose.position.set(0, HEAD_Y - NECK_Y - 0.018, HEAD_R * 0.95);
  head.add(nose);
  // 眼睛（眨眼靠 scale.y）
  const eyes = [];
  for (const s of [-1, 1]) {
    const white = ball(0.021, mat(0xf8f6f0, 0.35), 14, 10);
    white.scale.set(1, 1.15, 0.55);
    white.position.set(s * 0.046, HEAD_Y - NECK_Y + 0.022, HEAD_R * 0.88);
    head.add(white);
    const pupil = ball(0.0105, darkMat, 12, 10);
    pupil.scale.set(1, 1.15, 0.5);
    pupil.position.set(s * 0.046, HEAD_Y - NECK_Y + 0.022, HEAD_R * 0.985);
    head.add(pupil);
    eyes.push({ white, pupil, side: s });
  }
  // 眉毛（表情驱动角度 / 高度）
  const brows = [];
  for (const s of [-1, 1]) {
    const brow = box(0.045, 0.009, 0.01, hairMat);
    brow.position.set(s * 0.047, HEAD_Y - NECK_Y + 0.062, HEAD_R * 0.9);
    head.add(brow);
    brows.push({ mesh: brow, side: s, baseY: brow.position.y });
  }
  // 嘴：小 torus 弧，笑 = 下弧，难过 = 上弧，惊讶 = 缩成小圈
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.006, 8, 24, Math.PI),
                               mat(0x9c4a3c, 0.6));
  mouth.position.set(0, HEAD_Y - NECK_Y - 0.062, HEAD_R * 0.86);
  mouth.rotation.z = Math.PI; // 下半弧 = 微笑
  head.add(mouth);
  // 脸颊腮红（顾客更常见）
  if (role === 'customer' && rand() < 0.55) {
    for (const s of [-1, 1]) {
      const cheek = ball(0.026, mat(0xe89a8a, 0.9), 12, 10);
      cheek.scale.set(1, 0.7, 0.35);
      cheek.position.set(s * 0.075, HEAD_Y - NECK_Y - 0.038, HEAD_R * 0.78);
      head.add(cheek);
    }
  }

  // ---- 发型
  const hairGroup = new THREE.Group();
  hairGroup.position.y = HEAD_Y - NECK_Y;
  head.add(hairGroup);
  function hairCap(rScale = 1.04, theta = 1.85, yOff = 0.018, zOff = -0.012) {
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(HEAD_R * rScale, 26, 18, 0, Math.PI * 2, 0, theta), hairMat);
    cap.scale.set(0.95, 1.05, 0.99);
    cap.position.set(0, yOff, zOff);
    cap.rotation.x = -0.16;
    hairGroup.add(cap);
    return cap;
  }
  if (hairStyle === 'short') hairCap();
  else if (hairStyle === 'cap-hair') { hairCap(1.05, 1.6); }
  else if (hairStyle === 'bun') {
    hairCap(1.03, 1.95);
    const bun = ball(0.062, hairMat, 18, 14);
    bun.position.set(0, 0.115, -0.085);
    hairGroup.add(bun);
  } else if (hairStyle === 'long') {
    hairCap(1.05, 2.1);
    const back = capsule(0.115, 0.34, hairMat);
    back.scale.set(1.05, 1, 0.62);
    back.position.set(0, -0.20, -0.085);
    hairGroup.add(back);
    for (const s of [-1, 1]) {
      const strand = capsule(0.035, 0.22, hairMat);
      strand.position.set(s * 0.105, -0.16, 0.045);
      hairGroup.add(strand);
    }
  } else if (hairStyle === 'ponytail') {
    hairCap(1.03, 1.95);
    const tail = capsule(0.045, 0.26, hairMat);
    tail.position.set(0, -0.10, -0.145);
    tail.rotation.x = 0.35;
    hairGroup.add(tail);
    const tie = ball(0.032, accentMat, 12, 10);
    tie.position.set(0, 0.075, -0.115);
    hairGroup.add(tie);
  } else if (hairStyle === 'curly') {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const puff = ball(0.052 + rand() * 0.02, hairMat, 12, 10);
      puff.position.set(Math.cos(a) * 0.088, 0.075 + Math.sin(i * 2.7) * 0.035,
                        Math.sin(a) * 0.088 - 0.01);
      hairGroup.add(puff);
    }
    const top = ball(0.095, hairMat, 16, 12);
    top.scale.set(1, 0.75, 1);
    top.position.y = 0.115;
    hairGroup.add(top);
  } else if (hairStyle === 'mohawk') {
    for (let i = 0; i < 7; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.11, 8), hairMat);
      spike.position.set(0, 0.135 - Math.abs(i - 3) * 0.012, 0.085 - i * 0.028);
      spike.rotation.x = -0.25 + i * 0.07;
      hairGroup.add(spike);
    }
  }
  // bald：什么都不加

  // ---- 配饰（按 seed 确定性）
  const accessory = role === 'smith'
    ? pick(['headband', 'glasses', 'none', 'headband'])
    : pick(['glasses', 'hat', 'scarf', 'earrings', 'cap', 'none', 'glasses', 'scarf']);
  if (accessory === 'glasses') {
    const frameMat = mat(0x2e2a26, 0.4);
    for (const s of [-1, 1]) {
      const lens = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.005, 8, 28), frameMat);
      lens.position.set(s * 0.047, HEAD_Y - NECK_Y + 0.022, HEAD_R * 0.97);
      head.add(lens);
      const temple = box(0.006, 0.006, 0.11, frameMat);
      temple.position.set(s * 0.082, HEAD_Y - NECK_Y + 0.04, 0.045);
      head.add(temple);
    }
    const bridge = box(0.028, 0.006, 0.006, frameMat);
    bridge.position.set(0, HEAD_Y - NECK_Y + 0.032, HEAD_R * 0.98);
    head.add(bridge);
  } else if (accessory === 'hat') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.21, 0.016, 28), accentMat);
    brim.position.y = HEAD_Y - NECK_Y + 0.095;
    brim.rotation.z = 0.06;
    head.add(brim);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.12, 0.11, 24), accentMat);
    crown.position.y = HEAD_Y - NECK_Y + 0.15;
    crown.rotation.z = 0.06;
    head.add(crown);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.122, 0.124, 0.03, 24), darkMat);
    band.position.y = HEAD_Y - NECK_Y + 0.112;
    band.rotation.z = 0.06;
    head.add(band);
  } else if (accessory === 'cap') {
    const capTop = new THREE.Mesh(
      new THREE.SphereGeometry(HEAD_R * 1.08, 24, 14, 0, Math.PI * 2, 0, 1.45), accentMat);
    capTop.position.y = HEAD_Y - NECK_Y + 0.02;
    capTop.scale.set(0.96, 1, 1);
    head.add(capTop);
    const peak = box(0.13, 0.014, 0.11, accentMat);
    peak.position.set(0, HEAD_Y - NECK_Y + 0.075, HEAD_R + 0.045);
    peak.rotation.x = 0.12;
    head.add(peak);
  } else if (accessory === 'headband') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(HEAD_R * 0.98, 0.026, 10, 28), accentMat);
    band.rotation.x = Math.PI / 2 - 0.35;
    band.position.y = HEAD_Y - NECK_Y + 0.055;
    band.scale.set(0.95, 1, 1);
    head.add(band);
    const knot = ball(0.03, accentMat, 12, 10);
    knot.position.set(0.1, HEAD_Y - NECK_Y + 0.1, -0.04);
    head.add(knot);
  } else if (accessory === 'scarf') {
    const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.038, 12, 26), accentMat);
    wrap.rotation.x = Math.PI / 2 - 0.15;
    wrap.position.y = NECK_Y - 0.015;
    body.add(wrap);
    const tail = box(0.085, 0.24, 0.028, accentMat);
    tail.position.set(0.075, SHOULDER_Y - 0.16, 0.145);
    tail.rotation.z = 0.1;
    body.add(tail);
  } else if (accessory === 'earrings') {
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xd9a441, metalness: 1, roughness: 0.3 });
    for (const s of [-1, 1]) {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.005, 8, 22), goldMat);
      hoop.position.set(s * HEAD_R * 0.94, HEAD_Y - NECK_Y - 0.055, 0);
      hoop.rotation.y = Math.PI / 2;
      head.add(hoop);
    }
  }

  // ---- 手臂（肩枢轴 -> 上臂 -> 肘枢轴 -> 前臂 -> 手）
  function makeArm(side) { // side: -1 左, +1 右
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.185 * build, SHOULDER_Y, 0);
    body.add(shoulder);
    const pad = ball(0.068 * build, topMat, 16, 12); // 肩头
    shoulder.add(pad);
    const upper = capsule(0.052 * build, 0.19, topMat); // 袖子
    upper.position.y = -0.15;
    shoulder.add(upper);
    const elbow = new THREE.Group();
    elbow.position.y = -0.29;
    shoulder.add(elbow);
    const foreMat = role === 'smith' ? accentMat : (rand() < 0.5 ? topMat : skinMat);
    const fore = capsule(0.042 * build, 0.17, foreMat); // 金匠是袖套
    fore.position.y = -0.135;
    elbow.add(fore);
    if (role === 'smith') { // 袖套口松紧带
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.012, 8, 20), darkMat);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.y = -0.235;
      elbow.add(cuff);
    }
    const hand = ball(0.048, skinMat, 16, 12);
    hand.scale.set(0.82, 1.15, 0.95);
    hand.position.y = -0.305;
    elbow.add(hand);
    // 拇指小球，握持感
    const thumb = ball(0.02, skinMat, 10, 8);
    thumb.position.set(-side * 0.035, -0.28, 0.03);
    elbow.add(thumb);
    return { shoulder, elbow, hand, side };
  }
  const armL = makeArm(-1);
  const armR = makeArm(1);

  // 右手工具（work 手势时显现：小锤/刻刀合一的工匠工具，握持姿势）
  const handTool = new THREE.Group();
  {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.019, 0.3, 10),
                                mat(0x8a5a34, 0.85));
    grip.position.y = -0.1;
    const headBlock = box(0.05, 0.055, 0.13,
      new THREE.MeshStandardMaterial({ color: 0x9aa0a8, metalness: 0.9, roughness: 0.35 }));
    headBlock.position.y = -0.26;
    handTool.add(grip, headBlock);
    handTool.position.set(0, -0.3, 0.03);
    handTool.rotation.x = 0.5;
    handTool.visible = false;
    armR.elbow.add(handTool);
  }
  // 左手托盘（inspect/present 时托着成品的小托盘，成品检查演出）
  const handTray = new THREE.Group();
  {
    const trayMat = new THREE.MeshStandardMaterial({
      color: 0xd9a441, metalness: 1, roughness: 0.35 });
    const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.085, 0.018, 24), trayMat);
    const cushion = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.02, 24),
                                   mat(0x5c2432, 0.95));
    cushion.position.y = 0.016;
    handTray.add(tray, cushion);
    handTray.position.set(0, -0.33, 0.05);
    handTray.visible = false;
    armL.elbow.add(handTray);
  }

  // ---- 腿（髋枢轴 -> 大腿 -> 膝枢轴 -> 小腿 -> 鞋）
  function makeLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.095 * build, HIP_Y - 0.02, 0);
    body.add(hip);
    const thigh = capsule(0.075 * build, 0.28, bottomMat);
    thigh.position.y = -0.22;
    hip.add(thigh);
    const knee = new THREE.Group();
    knee.position.y = -0.45;
    hip.add(knee);
    const shin = capsule(0.056 * build, 0.27, bottomMat);
    shin.position.y = -0.21;
    knee.add(shin);
    const shoe = box(0.095, 0.06, 0.23, shoeMat);
    shoe.position.set(0, -0.415, 0.045);
    knee.add(shoe);
    const toe = ball(0.048, shoeMat, 14, 10);
    toe.scale.set(0.98, 0.62, 1.1);
    toe.position.set(0, -0.42, 0.15);
    knee.add(toe);
    const sole = box(0.1, 0.022, 0.25, mat(0xe8e4da, 0.9));
    sole.position.set(0, -0.45, 0.045);
    knee.add(sole);
    return { hip, knee, side };
  }
  const legL = makeLeg(-1);
  const legR = makeLeg(1);
  // 脚底约在 y=0：0.88 - 0.43 - 0.45 - 0.011 ≈ -0.011，微抬修正
  body.position.y = 0.012;

  // ---- 金匠围裙 + 工具
  if (role === 'smith') {
    const apronMat = mat(pick([0x6e4a2f, 0x4a3a2c, 0x5c4a38]), 0.95);
    const bib = box(0.27 * build, 0.34, 0.028, apronMat);
    bib.position.set(0, SHOULDER_Y - 0.17, 0.128);
    bib.rotation.x = 0.05;
    body.add(bib);
    const skirt = box(0.34 * build, 0.46, 0.026, apronMat);
    skirt.position.set(0, HIP_Y - 0.16, 0.135);
    skirt.rotation.x = 0.07;
    body.add(skirt);
    const pocket = box(0.15, 0.13, 0.02, apronMat);
    pocket.position.set(0.05, HIP_Y - 0.13, 0.155);
    body.add(pocket);
    // 脖带 + 腰带
    for (const s of [-1, 1]) {
      const strap = box(0.035, 0.2, 0.012, apronMat);
      strap.position.set(s * 0.085, SHOULDER_Y + 0.02, 0.085);
      strap.rotation.x = -0.5;
      strap.rotation.z = -s * 0.35;
      body.add(strap);
    }
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.165 * build, 0.02, 8, 28), apronMat);
    belt.rotation.x = Math.PI / 2;
    belt.scale.set(1.1, 0.82, 1);
    belt.position.y = HIP_Y + 0.07;
    body.add(belt);
    // 腰间小锤子
    const hammer = new THREE.Group();
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.2, 10),
                                  mat(0x8a6d4b, 0.9));
    const headBlock = box(0.045, 0.045, 0.11,
                          new THREE.MeshStandardMaterial({ color: 0x9aa0a8, metalness: 0.9, roughness: 0.35 }));
    headBlock.position.y = 0.11;
    hammer.add(handle, headBlock);
    hammer.position.set(-0.21 * build, HIP_Y - 0.06, 0.03);
    hammer.rotation.z = 0.35;
    body.add(hammer);
  } else if (rand() < 0.4) {
    // 部分顾客带小包
    const bag = box(0.17, 0.2, 0.07, accentMat);
    bag.position.set(-0.24 * build, HIP_Y - 0.02, 0.02);
    bag.rotation.z = 0.08;
    body.add(bag);
    const strap = box(0.025, 0.42, 0.012, accentMat);
    strap.position.set(-0.2 * build, SHOULDER_Y - 0.18, 0.06);
    strap.rotation.z = 0.28;
    body.add(strap);
  }

  group.scale.setScalar(heightScale);
  group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });

  // ================================================================ 动画状态
  const state = {
    time: 0,
    yaw: 0, targetYaw: 0,
    blinkTimer: 1 + rand() * 2.5, blinkPhase: -1,
    emotion: 'neutral',
    emo: { browAngle: 0, browY: 0, mouthRot: Math.PI, mouthScale: 0.75, headPitch: 0, eyeScale: 1 },
    emoTarget: null,
    hopTimer: -1, nodTimer: -1,
    walk: null,            // {from, to, duration, elapsed, onDone}
    walkPhase: 0, walkBlend: 0,
    gestures: [],          // 队列 [{name, duration, elapsed}]
    headLookTarget: null,  // THREE.Vector3 世界坐标或 null
    headYaw: 0, headPitch: 0,
  };
  const EMOTIONS = {
    neutral: { browAngle: 0.05, browY: 0, mouthRot: Math.PI, mouthScale: 0.72, headPitch: 0, eyeScale: 1 },
    happy:   { browAngle: -0.18, browY: 0.012, mouthRot: Math.PI, mouthScale: 1.25, headPitch: -0.06, eyeScale: 0.72 },
    wow:     { browAngle: -0.3, browY: 0.03, mouthRot: Math.PI, mouthScale: 0.55, headPitch: -0.12, eyeScale: 1.35 },
    sad:     { browAngle: 0.42, browY: 0.006, mouthRot: 0.15, mouthScale: 0.85, headPitch: 0.22, eyeScale: 0.85 },
  };
  state.emoTarget = { ...EMOTIONS.neutral };

  const GESTURE_DURATIONS = {
    give: 1.6, receive: 1.6, wave: 1.8, work: 2.4, think: 2.0,
    inspect: 2.8, present: 2.2,
  };

  function setEmotion(name) {
    if (!EMOTIONS[name]) name = 'neutral';
    state.emotion = name;
    state.emoTarget = { ...EMOTIONS[name] };
    if (name === 'happy') { state.hopTimer = 0; state.nodTimer = 0; }
    if (name === 'wow') state.hopTimer = 0; // 小小一跳
  }

  function gesture(name) {
    if (!GESTURE_DURATIONS[name]) return;
    state.gestures.push({ name, duration: GESTURE_DURATIONS[name], elapsed: 0 });
  }

  function walkTo(pos, duration = 2, onDone) {
    const to = new THREE.Vector3(pos.x ?? 0, pos.y ?? group.position.y, pos.z ?? 0);
    state.walk = {
      from: group.position.clone(), to,
      duration: Math.max(0.1, duration), elapsed: 0, onDone,
    };
    const dx = to.x - group.position.x, dz = to.z - group.position.z;
    if (dx * dx + dz * dz > 1e-6) state.targetYaw = Math.atan2(dx, dz);
  }

  function faceTowards(vec) {
    const dx = (vec.x ?? 0) - group.position.x;
    const dz = (vec.z ?? 0) - group.position.z;
    if (dx * dx + dz * dz > 1e-8) state.targetYaw = Math.atan2(dx, dz);
  }

  function headLook(vec) {
    state.headLookTarget = vec
      ? new THREE.Vector3(vec.x ?? 0, vec.y ?? HEAD_Y, vec.z ?? 0)
      : null;
  }

  // 手势姿态：返回两臂的肩/肘旋转偏移（叠加在 idle 姿态上）
  function gesturePose(name, t, time) {
    // 姿态约定：shoulder.rotation.x 负 = 手臂前抬；z = 外展；elbow.x 负 = 屈肘前抬
    const e = envelope(t);
    const P = {
      L: { sx: 0, sz: 0, ex: 0 }, R: { sx: 0, sz: 0, ex: 0 },
      bow: 0, headTilt: 0, headPitch: 0,
    };
    if (name === 'give') {           // 右手递出，掌心向上感 + 微鞠躬
      P.R.sx = -1.25 * e; P.R.ex = -0.25 * e; P.R.sz = -0.1 * e;
      P.L.sx = -0.25 * e; P.L.ex = -0.5 * e;
      P.bow = 0.14 * e;
    } else if (name === 'receive') { // 双手前伸接物
      P.L.sx = -0.95 * e; P.L.ex = -0.45 * e; P.L.sz = 0.22 * e;
      P.R.sx = -0.95 * e; P.R.ex = -0.45 * e; P.R.sz = -0.22 * e;
      P.bow = 0.1 * e;
    } else if (name === 'wave') {    // 右手高举挥动
      P.R.sx = -2.75 * e; P.R.sz = -0.35 * e;
      P.R.ex = (-0.25 + Math.sin(time * 11) * 0.45 * e) * e;
      P.headTilt = 0.1 * e;
    } else if (name === 'work') {    // 右手持工具敲打/打磨，左手扶工件
      // 敲击节奏：抬起蓄势慢、落下快（非对称波形），身体随之起伏
      const phase = (time * 1.9) % 1;
      const strike = phase < 0.62
        ? smooth(phase / 0.62) * 0.5            // 缓慢抬起
        : 0.5 - smooth((phase - 0.62) / 0.38) * 0.72; // 快速落下过冲
      P.R.sx = (-1.02 + strike * 0.55) * e;
      P.R.ex = (-0.62 - strike * 0.5) * e;
      P.R.sz = -0.12 * e;
      // 左手压住工件，几乎不动，只随敲击轻颤
      const tremor = Math.sin(time * 19) * 0.012 * e;
      P.L.sx = (-0.88 + tremor) * e; P.L.ex = (-0.78) * e; P.L.sz = 0.18 * e;
      P.bow = (0.24 + strike * 0.05) * e;
      P.headTilt = 0.04 * e;
      P.headPitch = 0.3 * e; // 低头盯工件
    } else if (name === 'inspect') { // 举起成品端详：右手高举微转，左手托盘，头凑近
      const turn = Math.sin(time * 1.4) * 0.16 * e; // 缓慢转动成品看反光
      P.R.sx = (-1.72 + turn) * e; P.R.ex = (-0.85 - turn * 0.6) * e; P.R.sz = -0.2 * e;
      P.L.sx = (-0.72) * e; P.L.ex = (-1.05) * e; P.L.sz = 0.3 * e;
      P.bow = 0.08 * e;
      P.headTilt = (0.14 + Math.sin(time * 0.9) * 0.05) * e;
      P.headPitch = -0.17 * e; // 抬头看举起的成品
    } else if (name === 'present') { // 双手递出成品：托盘前送 + 微鞠躬
      P.L.sx = (-1.08) * e; P.L.ex = (-0.32) * e; P.L.sz = 0.26 * e;
      P.R.sx = (-1.08) * e; P.R.ex = (-0.32) * e; P.R.sz = -0.26 * e;
      P.bow = 0.2 * e;
      P.headTilt = -0.03 * e;
      P.headPitch = 0.1 * e;
    } else if (name === 'think') {   // 右手托腮，头微歪
      P.R.sx = -0.55 * e; P.R.ex = -2.25 * e; P.R.sz = -0.15 * e;
      P.L.sx = -0.3 * e; P.L.ex = -1.15 * e; P.L.sz = 0.3 * e;
      P.headTilt = 0.16 * e; P.bow = 0.05 * e;
    }
    return P;
  }

  // ================================================================ update
  const _v = new THREE.Vector3();

  function update(t, dt) {
    if (dt === undefined || dt === null) dt = 1 / 60;
    dt = clamp(dt, 0, 0.1);
    state.time += dt;
    const time = (t !== undefined && t !== null) ? t : state.time;

    // ---- 行走
    let walking = false;
    if (state.walk) {
      const w = state.walk;
      w.elapsed += dt;
      const k = clamp(w.elapsed / w.duration, 0, 1);
      const e = k < 0.12 ? smooth(k / 0.12) * 0.12 / 1 : k; // 起步缓入，主体匀速
      const posK = k >= 1 ? 1 : lerp(k, e, 0.35);
      group.position.lerpVectors(w.from, w.to, posK);
      walking = k < 1;
      const dist = w.from.distanceTo(w.to);
      const speed = dist / w.duration;
      state.walkPhase += dt * (4.2 + speed * 3.2);
      if (k >= 1) {
        group.position.copy(w.to);
        state.walk = null;
        if (w.onDone) w.onDone();
      }
    }
    state.walkBlend = lerp(state.walkBlend, walking ? 1 : 0, clamp(dt * 7, 0, 1));
    const wb = state.walkBlend;
    const swing = Math.sin(state.walkPhase) * 0.55 * wb;

    // ---- 朝向
    state.yaw = lerpAngle(state.yaw, state.targetYaw, clamp(dt * (walking ? 6 : 4), 0, 1));
    group.rotation.y = state.yaw;

    // ---- 手势队列
    let pose = null;
    let gestureName = null;
    if (state.gestures.length) {
      const g = state.gestures[0];
      g.elapsed += dt;
      const gt = clamp(g.elapsed / g.duration, 0, 1);
      pose = gesturePose(g.name, gt, time);
      gestureName = g.name;
      if (gt >= 1) state.gestures.shift();
    }
    // 工具/托盘随手势显现（work 持工具，inspect/present 托成品）
    handTool.visible = gestureName === 'work';
    handTray.visible = gestureName === 'inspect' || gestureName === 'present';

    // ---- 表情插值
    const ek = clamp(dt * 8, 0, 1);
    for (const key of Object.keys(state.emo)) {
      state.emo[key] = lerp(state.emo[key], state.emoTarget[key], ek);
    }
    for (const b of brows) {
      b.mesh.rotation.z = -b.side * state.emo.browAngle;
      b.mesh.position.y = b.baseY + state.emo.browY;
    }
    // wow 时嘴变成小圆（torus 弧缩放 + 拉长）
    const wowK = state.emotion === 'wow' ? 1 : 0;
    mouth.rotation.z = state.emo.mouthRot;
    mouth.scale.set(state.emo.mouthScale * (1 - wowK * 0.45),
                    state.emo.mouthScale * (1 + wowK * 0.5), 1);

    // ---- 眨眼（随机间隔）
    state.blinkTimer -= dt;
    if (state.blinkTimer <= 0 && state.blinkPhase < 0) {
      state.blinkPhase = 0;
      state.blinkTimer = 1.6 + rand() * 3.2;
    }
    let blinkScale = 1;
    if (state.blinkPhase >= 0) {
      state.blinkPhase += dt / 0.22;
      blinkScale = 1 - Math.sin(clamp(state.blinkPhase, 0, 1) * Math.PI) * 0.92;
      if (state.blinkPhase >= 1) state.blinkPhase = -1;
    }
    for (const eye of eyes) {
      const sy = blinkScale * state.emo.eyeScale;
      eye.white.scale.y = 1.15 * sy;
      eye.pupil.scale.y = 1.15 * sy;
    }

    // ---- 呼吸 / idle 重心 / 跳跃点头
    const breath = Math.sin(time * 1.7 + seed) * 0.5 + 0.5;
    torso.scale.set(1.12 * (1 + breath * 0.022), 1, 0.78 * (1 + breath * 0.035));
    let hopY = 0, nodPitch = 0;
    if (state.hopTimer >= 0) {
      state.hopTimer += dt / 0.55;
      if (state.hopTimer >= 1) state.hopTimer = -1;
      else hopY = Math.sin(state.hopTimer * Math.PI) * 0.055;
    }
    if (state.nodTimer >= 0) {
      state.nodTimer += dt / 0.9;
      if (state.nodTimer >= 1) state.nodTimer = -1;
      else nodPitch = Math.sin(state.nodTimer * Math.PI * 3) * 0.09 *
                      (1 - state.nodTimer);
    }
    const idleSway = Math.sin(time * 0.55 + seed * 1.7) * 0.012 * (1 - wb);
    body.position.y = 0.012 + hopY + Math.abs(Math.cos(state.walkPhase)) * 0.035 * wb
                      + breath * 0.004;
    body.position.x = idleSway + Math.sin(state.walkPhase) * 0.012 * wb;
    body.rotation.z = Math.sin(time * 0.55 + seed * 1.7) * 0.014 * (1 - wb)
                      + Math.sin(state.walkPhase) * 0.03 * wb;
    body.rotation.x = (pose ? pose.bow : 0) + wb * 0.06; // 手势鞠躬 / 行走前倾

    // ---- 头部：微转 / 注视 / 表情姿态
    let wantYaw = Math.sin(time * 0.42 + seed * 2.3) * 0.14 * (1 - wb);
    let wantPitch = Math.sin(time * 0.63 + seed) * 0.045 + state.emo.headPitch + nodPitch
      + (pose ? pose.headPitch : 0);
    if (state.headLookTarget) {
      _v.copy(state.headLookTarget);
      group.updateMatrixWorld();
      group.worldToLocal(_v); // 局部坐标已除去 heightScale
      const dx = _v.x, dy = _v.y - HEAD_Y, dz = _v.z;
      wantYaw = clamp(Math.atan2(dx, Math.max(dz, 0.001)), -0.85, 0.85);
      wantPitch = clamp(-Math.atan2(dy, Math.hypot(dx, dz)), -0.5, 0.6) + nodPitch;
    }
    const hk = clamp(dt * 6, 0, 1);
    state.headYaw = lerp(state.headYaw, wantYaw, hk);
    state.headPitch = lerp(state.headPitch, wantPitch, hk);
    head.rotation.y = state.headYaw;
    head.rotation.x = state.headPitch;
    head.rotation.z = (pose ? pose.headTilt : 0) + Math.sin(time * 0.5 + seed) * 0.02;

    // ---- 手臂：idle 垂摆 + 行走摆臂 + 手势叠加
    const armIdle = Math.sin(time * 1.7 + seed) * 0.03;
    for (const arm of [armL, armR]) {
      const s = arm.side;
      const p = pose ? (s < 0 ? pose.L : pose.R) : { sx: 0, sz: 0, ex: 0 };
      const walkSwing = (s < 0 ? swing : -swing) * 0.75;
      const gestureWeight = pose ? 1 : 0;
      arm.shoulder.rotation.x = lerp(
        -0.06 + armIdle + walkSwing, p.sx, gestureWeight * (1 - wb * 0.7));
      arm.shoulder.rotation.z = s * (0.10 + breath * 0.012) + p.sz;
      arm.elbow.rotation.x = lerp(
        -0.18 - breath * 0.03 + Math.max(0, -walkSwing) * 0.4,
        p.ex, gestureWeight * (1 - wb * 0.7));
      arm.elbow.rotation.y = s * -0.06;
    }

    // ---- 腿：行走摆动 + 膝弯曲，idle 微站姿
    for (const leg of [legL, legR]) {
      const s = leg.side;
      const phase = state.walkPhase + (s < 0 ? 0 : Math.PI);
      leg.hip.rotation.x = Math.sin(phase) * 0.55 * wb;
      leg.hip.rotation.z = s * 0.035;
      leg.knee.rotation.x = Math.max(0, -Math.cos(phase)) * 0.75 * wb + 0.02;
    }
    hips.position.y = HIP_Y - wb * 0.02;
  }

  return {
    group, update, setEmotion, gesture, walkTo, faceTowards, headLook,
    role, seed,
    get emotion() { return state.emotion; },
    get isWalking() { return !!state.walk; },
  };
}
