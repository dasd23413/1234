// Three.js 3D 场景：现代明亮金工修复精品店（借鉴手机维修店 3D 场景：实体门店 + 柜台顾客 + 分区维修垫 + 洞洞板工具墙 + 首饰盒交付）
export function createScene3D(THREE, container, craft, CFG) {
  const { NX, NZ } = CFG.grid;
  const { L, W: BASE_W, H0 } = CFG.bar;
  const N = NX * NZ;
  const GROUND = 0.06;

  const isSoftwareGl = (() => {
    try {
      const gl = document.createElement('canvas').getContext('webgl2') || document.createElement('canvas').getContext('webgl');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param) || '');
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch (e) { return false; }
  })();

  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    alpha: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true
  });
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.style.touchAction = 'none';
  renderer.domElement.style.display = 'block';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xeae4da);
  scene.fog = new THREE.Fog(0xeae4da, 38, 92);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 220);

  // ---- 明亮精品店工作室环境贴图（确保亮色背景下 24K 金高光锐利饱满） ----
  function makeEnvTexture() {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256;
    const g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.35, '#e8eef5');
    grad.addColorStop(0.50, '#2a3340');
    grad.addColorStop(0.68, '#d4cab8');
    grad.addColorStop(1, '#6f6556');
    g.fillStyle = grad; g.fillRect(0, 0, 512, 256);
    const blob = (x, y, rx, ry, col) => {
      g.save(); g.translate(x, y); g.scale(1, ry / rx);
      const rg = g.createRadialGradient(0, 0, 0, 0, 0, rx);
      rg.addColorStop(0, col); rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg; g.beginPath(); g.arc(0, 0, rx, 0, Math.PI * 2); g.fill();
      g.restore();
    };
    blob(120, 42, 95, 36, 'rgba(255,255,255,1)');
    blob(390, 55, 80, 30, 'rgba(235,246,255,0.95)');
    blob(256, 128, 120, 40, 'rgba(255,205,130,0.45)');
    const tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
  const pmrem0 = new THREE.PMREMGenerator(renderer);
  const envSrcTex = makeEnvTexture();
  scene.environment = pmrem0.fromEquirectangular(envSrcTex).texture;
  envSrcTex.dispose();
  pmrem0.dispose();

  // 日光感三点布光
  scene.add(new THREE.HemisphereLight(0xfffaf2, 0xc4b8a6, 0.92));
  const keyLight = new THREE.DirectionalLight(0xfff5e4, 1.75);
  keyLight.position.set(8, 16, 10);
  scene.add(keyLight);
  const fillLight = new THREE.DirectionalLight(0xd8ecff, 0.65);
  fillLight.position.set(-10, 9, -4);
  scene.add(fillLight);
  const rimLight = new THREE.DirectionalLight(0xfff0d4, 0.55);
  rimLight.position.set(0, 8, -12);
  scene.add(rimLight);

  // ---- 程序化纹理 ----
  function makeBrushedNormalTex() {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
    const cx = cv.getContext('2d');
    cx.fillStyle = 'rgb(128,128,255)'; cx.fillRect(0, 0, 256, 128);
    let sd = 4099;
    const rn = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    for (let y = 0; y < 128; y++) {
      const n = Math.floor(114 + rn() * 28);
      cx.fillStyle = `rgb(128,${n},255)`;
      cx.fillRect(0, y, 256, 1);
    }
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(5, 1);
    t.colorSpace = THREE.NoColorSpace;
    t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    return t;
  }
  const brushNormal = makeBrushedNormalTex();

  // ---- 基础材质 ----
  const goldPolishMat = new THREE.MeshStandardMaterial({ color: 0xf4c45c, metalness: 1, roughness: 0.12, envMapIntensity: 1.9 });
  const goldSatinMat = new THREE.MeshStandardMaterial({
    color: 0xecc060, metalness: 1, roughness: 0.28, envMapIntensity: 1.7,
    normalMap: brushNormal, normalScale: new THREE.Vector2(0.55, 0.55)
  });
  const goldIngotMat = new THREE.MeshStandardMaterial({
    color: 0xf8cc6e, metalness: 1, roughness: 0.2, envMapIntensity: 1.85,
    normalMap: brushNormal, normalScale: new THREE.Vector2(0.35, 0.35), side: THREE.DoubleSide
  });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a448, roughness: 0.26, metalness: 0.9, envMapIntensity: 1.45 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdbe2ea, roughness: 0.2, metalness: 0.92, envMapIntensity: 1.5 });
  const woodOakMat = new THREE.MeshStandardMaterial({ color: 0xd7ba96, roughness: 0.64, metalness: 0.04, envMapIntensity: 0.55 });
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xf2ede4, roughness: 0.85, metalness: 0.02, envMapIntensity: 0.4 });
  const slateMat = new THREE.MeshStandardMaterial({ color: 0x33414e, roughness: 0.55, metalness: 0.25, envMapIntensity: 0.7 });

  function roundedRectShape(w, h, r) {
    const s = new THREE.Shape(); const x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    return s;
  }

  // ---- 实体门店建筑与前台柜台 ----
  const shopRoom = new THREE.Group();
  const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(56, 44), new THREE.MeshStandardMaterial({ color: 0xdfd7ca, roughness: 0.78 }));
  floorMesh.rotation.x = -Math.PI / 2; floorMesh.position.y = -4.2; shopRoom.add(floorMesh);

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(46, 18, 0.6), wallMat);
  backWall.position.set(0, 4.2, -11.2); shopRoom.add(backWall);

  // 落地玻璃窗框（左后方采光）
  const winFrame = new THREE.Mesh(new THREE.BoxGeometry(8.6, 8.2, 0.35), slateMat);
  winFrame.position.set(-10.5, 4.8, -10.8); shopRoom.add(winFrame);
  const winGlass = new THREE.Mesh(new THREE.PlaneGeometry(7.8, 7.4), new THREE.MeshBasicMaterial({ color: 0xdff2ff }));
  winGlass.position.set(-10.5, 4.8, -10.6); shopRoom.add(winGlass);

  // 前台接待木质吧台（分隔顾客区与你的维修台）
  const counterGrp = new THREE.Group();
  const counterBody = new THREE.Mesh(new THREE.BoxGeometry(26, 4.0, 2.2), woodOakMat);
  counterBody.position.set(0, -2.0, -4.7); counterGrp.add(counterBody);
  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(26.6, 0.24, 2.6), new THREE.MeshStandardMaterial({ color: 0xfaf7f2, roughness: 0.35, metalness: 0.05 }));
  counterTop.position.set(0, 0.1, -4.7); counterGrp.add(counterTop);
  const counterTrim = new THREE.Mesh(new THREE.BoxGeometry(26.6, 0.1, 2.64), brassMat);
  counterTrim.position.set(0, -0.04, -4.7); counterGrp.add(counterTrim);
  shopRoom.add(counterGrp);

  // 店招匾额（墙上 ATELIER AURUM · 金工修复）
  const signCv = document.createElement('canvas'); signCv.width = 512; signCv.height = 112;
  const sgx = signCv.getContext('2d');
  sgx.fillStyle = '#24303c'; sgx.fillRect(0, 0, 512, 112);
  sgx.strokeStyle = '#e8be6b'; sgx.lineWidth = 6; sgx.strokeRect(8, 8, 496, 96);
  sgx.fillStyle = '#f8dea0'; sgx.font = 'bold 34px sans-serif'; sgx.textAlign = 'center'; sgx.textBaseline = 'middle';
  sgx.fillText('金匠小铺 · 精工修复', 256, 56);
  const signTex = new THREE.CanvasTexture(signCv); signTex.colorSpace = THREE.SRGBColorSpace;
  const shopSign = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 1.65), new THREE.MeshBasicMaterial({ map: signTex }));
  shopSign.position.set(0, 8.2, -10.8); shopRoom.add(shopSign);

  // 洞洞板工具墙（手机维修店标志元素）
  const pegGrp = new THREE.Group();
  pegGrp.position.set(0, 4.4, -10.7);
  const pegCv = document.createElement('canvas'); pegCv.width = 256; pegCv.height = 128;
  const pcx = pegCv.getContext('2d');
  pcx.fillStyle = '#33414e'; pcx.fillRect(0, 0, 256, 128);
  pcx.fillStyle = '#1b242c';
  for (let y = 10; y < 124; y += 14) for (let x = 10; x < 248; x += 14) { pcx.beginPath(); pcx.arc(x, y, 2.2, 0, Math.PI * 2); pcx.fill(); }
  const pegTex = new THREE.CanvasTexture(pegCv); pegTex.colorSpace = THREE.SRGBColorSpace;
  const pegBoard = new THREE.Mesh(new THREE.BoxGeometry(9.6, 4.4, 0.18), new THREE.MeshStandardMaterial({ map: pegTex, roughness: 0.65 }));
  pegGrp.add(pegBoard);
  // 墙上挂工具：卡尺、夹钳、备用金圈、抛光头
  const wallCaliper = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.4, 0.08), chromeMat);
  wallCaliper.position.set(-3.2, 0.2, 0.16); pegGrp.add(wallCaliper);
  const wallJaw = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.22, 0.08), chromeMat);
  wallJaw.position.set(-3.0, 1.2, 0.16); pegGrp.add(wallJaw);
  for (let r = 0; r < 3; r++) {
    const wr = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.07, 12, 32), goldPolishMat);
    wr.position.set(-1.1 + r * 1.15, 0.7, 0.16); pegGrp.add(wr);
  }
  const wallPlier1 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.9, 10), new THREE.MeshStandardMaterial({ color: 0xd97736 }));
  wallPlier1.position.set(2.4, -0.3, 0.16); wallPlier1.rotation.z = 0.14; pegGrp.add(wallPlier1);
  const wallPlier2 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.9, 10), new THREE.MeshStandardMaterial({ color: 0xd97736 }));
  wallPlier2.position.set(2.7, -0.3, 0.16); wallPlier2.rotation.z = -0.14; pegGrp.add(wallPlier2);
  shopRoom.add(pegGrp);

  scene.add(shopRoom);

  // ---- 前景：高质感浅木工作台 + 手机维修店同款“防静电分区维修垫” ----
  const benchGroup = new THREE.Group();
  const benchTop = new THREE.Mesh(new THREE.BoxGeometry(28, 1.8, 11.5), woodOakMat);
  benchTop.position.set(0, -0.96, 1.4); benchGroup.add(benchTop);
  const benchTrim = new THREE.Mesh(new THREE.BoxGeometry(28.1, 0.18, 11.6), new THREE.MeshStandardMaterial({ color: 0xebdcc7, roughness: 0.45 }));
  benchTrim.position.set(0, -0.12, 1.4); benchGroup.add(benchTrim);
  scene.add(benchGroup);

  // 维修垫纹理（带分区刻度框与螺丝格线条）
  const matCv = document.createElement('canvas'); matCv.width = 512; matCv.height = 320;
  const mcx = matCv.getContext('2d');
  mcx.fillStyle = '#2d4452'; mcx.fillRect(0, 0, 512, 320);
  mcx.strokeStyle = 'rgba(176, 214, 232, 0.25)'; mcx.lineWidth = 2;
  mcx.strokeRect(14, 14, 484, 292);
  // 左侧 4 个零件小格框
  for (let i = 0; i < 4; i++) mcx.strokeRect(24, 24 + i * 68, 72, 58);
  // 底部精密刻度尺
  mcx.strokeStyle = '#e8be6b';
  for (let i = 0; i <= 40; i++) {
    const x = 120 + (i / 40) * 280;
    mcx.beginPath(); mcx.moveTo(x, 296); mcx.lineTo(x, i % 5 === 0 ? 276 : 286); mcx.stroke();
  }
  const matTex = new THREE.CanvasTexture(matCv); matTex.colorSpace = THREE.SRGBColorSpace;
  const matGeo = new THREE.ExtrudeGeometry(roundedRectShape(14.6, 8.8, 0.5), {
    depth: 0.08, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.06, bevelSegments: 3, curveSegments: 8
  });
  matGeo.translate(0, 0, -0.04); matGeo.rotateX(-Math.PI / 2); matGeo.computeBoundingBox();
  const matPad = new THREE.Mesh(matGeo, new THREE.MeshStandardMaterial({ color: 0x2b414f, roughness: 0.78, metalness: 0.08 }));
  matPad.position.set(0, -0.06 - matGeo.boundingBox.min.y, 0.6);
  scene.add(matPad);
  const matGraphic = new THREE.Mesh(new THREE.PlaneGeometry(14.0, 8.2), new THREE.MeshStandardMaterial({ map: matTex, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -1 }));
  matGraphic.rotation.x = -Math.PI / 2; matGraphic.position.set(0, GROUND + 0.03, 0.6);
  scene.add(matGraphic);

  // 分格零件托盘（装金粒、焊片、备用搭扣）
  const trayGrp = new THREE.Group();
  const trayBase = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.18, 4.4), chromeMat);
  trayBase.position.y = 0.09; trayGrp.add(trayBase);
  for (let s = 0; s < 3; s++) {
    const slotItem = new THREE.Mesh(
      s === 0 ? new THREE.DodecahedronGeometry(0.24) : s === 1 ? new THREE.BoxGeometry(0.42, 0.1, 0.3) : new THREE.TorusGeometry(0.22, 0.05, 10, 24),
      s === 2 ? goldPolishMat : goldIngotMat
    );
    slotItem.position.set(0, 0.24, -1.3 + s * 1.3);
    if (s === 2) slotItem.rotation.x = Math.PI / 2;
    trayGrp.add(slotItem);
  }
  trayGrp.position.set(-5.6, GROUND, 0.6);
  scene.add(trayGrp);

  // 桌面台式放大镜/精工灯（右后方）
  const lampGroup = new THREE.Group();
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 0.24, 28), slateMat);
  lampBase.position.y = 0.12; lampGroup.add(lampBase);
  const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 6.2, 12), chromeMat);
  lampStem.position.set(0, 3.1, 0); lampStem.rotation.z = 0.22; lampGroup.add(lampStem);
  const lampHead = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.11, 12, 40), slateMat);
  lampHead.position.set(-1.7, 6.0, 0.5); lampHead.rotation.set(0.75, 0.2, 0.3); lampGroup.add(lampHead);
  const lampLens = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.02, 0.05, 32), new THREE.MeshPhysicalMaterial({ color: 0xe6f4ff, transparent: true, opacity: 0.35, roughness: 0.05 }));
  lampLens.position.copy(lampHead.position); lampLens.rotation.copy(lampHead.rotation); lampLens.rotateX(Math.PI / 2); lampGroup.add(lampLens);
  lampGroup.position.set(7.8, GROUND, -2.6);
  scene.add(lampGroup);
  const lampLight = new THREE.PointLight(0xfff1d6, 26, 28, 2);
  lampLight.position.set(5.8, 5.8, -1.4);
  scene.add(lampLight);

  // ---- 玻璃展示柜（左侧靠墙陈列柜）----
  const showcaseGrp = new THREE.Group();
  showcaseGrp.position.set(-7.6, GROUND - 0.1, -2.4);
  showcaseGrp.rotation.y = 0.36;
  scene.add(showcaseGrp);

  const cabBase = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.42, 2.5), woodOakMat);
  cabBase.position.y = 0.21; showcaseGrp.add(cabBase);
  const cabTop = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.14, 2.5), woodOakMat);
  cabTop.position.y = 3.0; showcaseGrp.add(cabTop);
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xeaf6ff, transparent: true, opacity: 0.22, roughness: 0.06, metalness: 0.05,
    envMapIntensity: 1.2, depthWrite: false, side: THREE.DoubleSide
  });
  const cabGlassFront = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 2.46), glassMat);
  cabGlassFront.position.set(0, 1.68, 1.2); showcaseGrp.add(cabGlassFront);
  const pillarGeo = new THREE.BoxGeometry(0.08, 2.55, 0.08);
  [[-3.12, 1.18], [3.12, 1.18], [-3.12, -1.18], [3.12, -1.18]].forEach(([px, pz]) => {
    const pil = new THREE.Mesh(pillarGeo, brassMat); pil.position.set(px, 1.7, pz); showcaseGrp.add(pil);
  });

  const showcaseSlots = [];
  const slotX = [-1.95, 0, 1.95];
  for (let i = 0; i < 3; i++) {
    const sg = new THREE.Group();
    sg.position.set(slotX[i], 0.42, 0);
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.64, 0.34, 28), new THREE.MeshStandardMaterial({ color: 0xf8f5ef, roughness: 0.5 }));
    ped.position.y = 0.17; sg.add(ped);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.03, 8, 36), brassMat);
    rim.rotation.x = Math.PI / 2; rim.position.y = 0.34; sg.add(rim);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.09, 20, 64), goldPolishMat);
    ring.position.y = 0.88; ring.visible = false; sg.add(ring);
    const lockPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.04, 20), new THREE.MeshBasicMaterial({ color: 0x94a3b8 }));
    lockPlate.position.y = 0.36; sg.add(lockPlate);
    showcaseGrp.add(sg);
    showcaseSlots.push({ group: sg, ped, rim, ring, lockPlate });
  }

  // ---- 柜台前的 3D 顾客模型（走入动画 + 情绪点头/摇头 + 排队候客）----
  const custGrp = new THREE.Group();
  custGrp.position.set(0, -1.5, -6.4);
  scene.add(custGrp);
  const custCoatMat = new THREE.MeshStandardMaterial({ color: 0x3b5998, roughness: 0.62 });
  const custAccentMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 });
  const custSkinMat = new THREE.MeshStandardMaterial({ color: 0xf3cbb0, roughness: 0.6 });
  const custHairMat = new THREE.MeshStandardMaterial({ color: 0x261d18, roughness: 0.72 });

  const custTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.02, 2.5, 24), custCoatMat);
  custTorso.position.y = 1.45; custGrp.add(custTorso);
  const custCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.52, 0.5, 20), custAccentMat);
  custCollar.position.set(0, 2.55, 0.18); custGrp.add(custCollar);

  const custHeadGrp = new THREE.Group();
  custHeadGrp.position.set(0, 3.35, 0);
  custGrp.add(custHeadGrp);
  const custHead = new THREE.Mesh(new THREE.SphereGeometry(0.64, 24, 20), custSkinMat);
  custHeadGrp.add(custHead);
  const custHair = new THREE.Mesh(new THREE.SphereGeometry(0.68, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.58), custHairMat);
  custHair.position.set(0, 0.07, -0.05); custHair.rotation.x = -0.22; custHeadGrp.add(custHair);
  const eyeGeo = new THREE.SphereGeometry(0.065, 10, 10);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat); eyeL.position.set(-0.2, 0.03, 0.56); custHeadGrp.add(eyeL);
  const eyeR = new THREE.Mesh(eyeGeo, eyeMat); eyeR.position.set(0.2, 0.03, 0.56); custHeadGrp.add(eyeR);

  const armGeo = new THREE.CapsuleGeometry(0.20, 1.05, 6, 12);
  const custArmPivotL = new THREE.Group();
  custArmPivotL.position.set(-0.98, 2.25, 0.08);
  const armL = new THREE.Mesh(armGeo, custCoatMat); armL.position.set(0, -0.58, 0.24); armL.rotation.set(0.65, 0, 0.12);
  custArmPivotL.add(armL); custGrp.add(custArmPivotL);

  const custArmPivotR = new THREE.Group();
  custArmPivotR.position.set(0.98, 2.25, 0.08);
  const armR = new THREE.Mesh(armGeo, custCoatMat); armR.position.set(0, -0.58, 0.24); armR.rotation.set(0.65, 0, -0.12);
  custArmPivotR.add(armR); custGrp.add(custArmPivotR);

  // 背景排队等候顾客池（最多 3 位在后台站立晃动）
  const queuePool = [];
  const queueSpots = [[-3.8, -1.5, -8.1], [3.5, -1.5, -8.3], [-5.8, -1.5, -9.1]];
  for (let i = 0; i < 3; i++) {
    const qg = new THREE.Group();
    qg.position.set(queueSpots[i][0], queueSpots[i][1], queueSpots[i][2]);
    qg.rotation.y = queueSpots[i][0] < 0 ? 0.35 : -0.35;
    const qMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.68 });
    const qt = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.92, 2.35, 18), qMat);
    qt.position.y = 1.4; qg.add(qt);
    const qh = new THREE.Mesh(new THREE.SphereGeometry(0.58, 18, 14), custSkinMat);
    qh.position.y = 3.15; qg.add(qh);
    const qhr = new THREE.Mesh(new THREE.SphereGeometry(0.61, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), custHairMat);
    qhr.position.set(0, 3.22, -0.04); qhr.rotation.x = -0.2; qg.add(qhr);
    qg.visible = false;
    scene.add(qg);
    queuePool.push({ grp: qg, coatMat: qMat, head: qh, spot: queueSpots[i] });
  }

  // 柜台上的客户托盘（放着待修/定制样品圈）
  const custTray = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.1, 1.3), new THREE.MeshStandardMaterial({ color: 0x263240, roughness: 0.8 }));
  custTray.position.set(0, 0.27, -4.4); scene.add(custTray);
  const custSampleRing = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.08, 16, 48), goldPolishMat);
  custSampleRing.rotation.x = Math.PI / 2; custSampleRing.position.set(0, 0.38, -4.4); scene.add(custSampleRing);

  // ---- 雇佣助手（站在右侧辅助工位）----
  const staffGrp = new THREE.Group();
  staffGrp.position.set(8.8, -1.5, -5.8);
  staffGrp.rotation.y = -0.35;
  const staffBody = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.92, 2.35, 20), new THREE.MeshStandardMaterial({ color: 0x2d6a5c, roughness: 0.65 }));
  staffBody.position.y = 1.4; staffGrp.add(staffBody);
  const staffHead = new THREE.Mesh(new THREE.SphereGeometry(0.58, 20, 16), custSkinMat);
  staffHead.position.y = 3.15; staffGrp.add(staffHead);
  const staffCap = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.6, 0.28, 20), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
  staffCap.position.y = 3.55; staffGrp.add(staffCap);
  staffGrp.visible = false;
  scene.add(staffGrp);

  // ---- 熔金感应坩埚 + 碎金堆 + 条模 + 过水盆 ----
  const crucible = new THREE.Group();
  const crucMat = new THREE.MeshStandardMaterial({ color: 0x3b4048, roughness: 0.78, metalness: 0.22, side: THREE.DoubleSide });
  const crucBody = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.35, 1.55, 40, 1, true), crucMat);
  crucBody.position.y = 0.77; crucible.add(crucBody);
  const crucBottom = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.35, 0.12, 40), crucMat);
  crucBottom.position.y = 0.06; crucible.add(crucBottom);
  const crucRim = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.10, 10, 40), crucMat);
  crucRim.rotation.x = Math.PI / 2; crucRim.position.y = 1.55; crucible.add(crucRim);

  const coilGrp = new THREE.Group();
  const coilMat = new THREE.MeshStandardMaterial({ color: 0xd98042, metalness: 0.92, roughness: 0.25, emissive: 0xff5a1a, emissiveIntensity: 0 });
  for (let c = 0; c < 3; c++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.92, 0.08, 10, 44), coilMat);
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.45 + c * 0.36; coilGrp.add(ring);
  }
  coilGrp.visible = false; crucible.add(coilGrp);

  const scrapMat = new THREE.MeshStandardMaterial({ color: 0xdcae52, metalness: 0.9, roughness: 0.55, emissive: 0xff6a1a, emissiveIntensity: 0 });
  function makePileGeo(R, Hm, rings, segs, seed0) {
    let seed = seed0; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const pos = [], idx = []; pos.push(0, Hm, 0);
    for (let r = 1; r <= rings; r++) {
      const t = r / rings;
      for (let a = 0; a < segs; a++) {
        const ang = a / segs * Math.PI * 2;
        const macro = 0.7 + 0.2 * Math.sin(ang * 5 + t * 7) * Math.sin(ang * 3 - t * 4) + 0.1 * Math.sin(ang * 13 + t * 19);
        const grit = (rnd() - 0.5) * 0.34;
        const rr = R * Math.pow(t, 0.9) * (0.93 + rnd() * 0.14);
        const y = Math.max(0.004, Hm * Math.pow(1 - t, 1.5) * (macro + grit));
        pos.push(Math.cos(ang) * rr, y, Math.sin(ang) * rr);
      }
    }
    for (let a = 0; a < segs; a++) idx.push(0, 1 + (a + 1) % segs, 1 + a);
    for (let r = 1; r < rings; r++) {
      const o0 = 1 + (r - 1) * segs, o1 = 1 + r * segs;
      for (let a = 0; a < segs; a++) { const a1 = (a + 1) % segs; idx.push(o0 + a, o0 + a1, o1 + a1, o0 + a, o1 + a1, o1 + a); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  const scrapPile = new THREE.Mesh(makePileGeo(1.35, 0.95, 12, 48, 20261), scrapMat);
  scrapPile.position.y = 0.14; crucible.add(scrapPile);
  const meltPoolMat = new THREE.MeshStandardMaterial({ color: 0xffd052, metalness: 0.92, roughness: 0.12, emissive: 0xff9a2a, emissiveIntensity: 1 });
  const meltPool = new THREE.Mesh(new THREE.CylinderGeometry(1.36, 1.36, 0.14, 40), meltPoolMat);
  meltPool.position.y = 0.22; meltPool.visible = false; crucible.add(meltPool);

  const heatRingMat = new THREE.MeshBasicMaterial({ color: 0xff4422, transparent: true, opacity: 0, side: THREE.DoubleSide });
  const heatRing = new THREE.Mesh(new THREE.RingGeometry(1.82, 2.3, 48), heatRingMat);
  heatRing.rotation.x = -Math.PI / 2; heatRing.position.y = 0.05; crucible.add(heatRing);
  const spoutAnchor = new THREE.Object3D();
  spoutAnchor.position.set(0, 1.56, 1.72);
  crucible.add(spoutAnchor);
  crucible.position.set(0, GROUND, 0); scene.add(crucible);

  const moldGrp = new THREE.Group();
  const moldMat = new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.72, metalness: 0.2, emissive: 0xff6a1a, emissiveIntensity: 0 });
  const moldBase = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.5, 2.0), moldMat); moldBase.position.y = 0.25; moldGrp.add(moldBase);
  const moldCavity = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.3, 1.2), new THREE.MeshStandardMaterial({ color: 0x13151a, roughness: 0.85, metalness: 0.2 })); moldCavity.position.y = 0.42; moldGrp.add(moldCavity);
  const moldPool = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.24, 1.05), meltPoolMat.clone()); moldPool.position.y = 0.48; moldPool.visible = false; moldGrp.add(moldPool);
  moldGrp.position.set(0.7, GROUND, 3.0); moldGrp.visible = false; scene.add(moldGrp);

  const streamMat = new THREE.MeshStandardMaterial({ color: 0xffd24a, metalness: 0.9, roughness: 0.1, emissive: 0xffa020, emissiveIntensity: 1.6 });
  const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 1, 12), streamMat); stream.visible = false; scene.add(stream);

  const quenchGrp = new THREE.Group();
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 1.7, 1.2, 36, 1, true), new THREE.MeshStandardMaterial({ color: 0x242a34, roughness: 0.45, metalness: 0.6, side: THREE.DoubleSide })); basin.position.y = 0.6; quenchGrp.add(basin);
  const basinBottom = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 0.1, 36), slateMat); basinBottom.position.y = 0.05; quenchGrp.add(basinBottom);
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x3b82a6, roughness: 0.08, metalness: 0.35, transparent: true, opacity: 0.86 });
  const water = new THREE.Mesh(new THREE.CylinderGeometry(1.96, 1.96, 0.08, 36), waterMat); water.position.y = 0.95; quenchGrp.add(water);
  quenchGrp.position.set(-5.6, GROUND, 2.8); quenchGrp.visible = false; scene.add(quenchGrp);

  // 过水冷却用铸条与铁钳（从条模夹起，弧线移入水盆浸水淬火）
  const quenchBarGrp = new THREE.Group();
  const quenchBarMat = new THREE.MeshStandardMaterial({
    color: 0xffcf5c, metalness: 0.94, roughness: 0.22,
    emissive: 0xff6218, emissiveIntensity: 1.5, envMapIntensity: 1.6
  });
  const quenchBarMesh = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.28, 0.92), quenchBarMat);
  quenchBarGrp.add(quenchBarMesh);
  const tongArmL = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 3.2, 10), chromeMat);
  tongArmL.position.set(-0.2, 1.65, 0.14); tongArmL.rotation.z = -0.08; quenchBarGrp.add(tongArmL);
  const tongArmR = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 3.2, 10), chromeMat);
  tongArmR.position.set(-0.2, 1.65, -0.14); tongArmR.rotation.z = -0.08; quenchBarGrp.add(tongArmR);
  const tongGrip = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.36, 0.42), chromeMat);
  tongGrip.position.set(-0.35, 0.18, 0); quenchBarGrp.add(tongGrip);
  quenchBarGrp.visible = false;
  scene.add(quenchBarGrp);
  const quenchLight = new THREE.PointLight(0xff7a24, 0, 14, 2);
  scene.add(quenchLight);

  const SN = 64; const steamPos = new Float32Array(SN * 3), steamLife = new Float32Array(SN);
  for (let i = 0; i < SN; i++) steamPos[i * 3 + 1] = -20;
  const steamGeo = new THREE.BufferGeometry(); const steamAttr = new THREE.BufferAttribute(steamPos, 3); steamAttr.setUsage(THREE.DynamicDrawUsage); steamGeo.setAttribute('position', steamAttr);
  const steam = new THREE.Points(steamGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.85, transparent: true, opacity: 0.72, depthWrite: false })); steam.frustumCulled = false; steam.visible = false; scene.add(steam);

  // ---- 特效粒子池：金粉 + 拉长火花 + 冲击波环 ----
  const zeroM = new THREE.Matrix4().makeScale(0, 0, 0);
  const dustDummy = new THREE.Object3D();

  const DP = 64;
  const dustMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.05, 0), new THREE.MeshStandardMaterial({ color: 0xf4c864, metalness: 1, roughness: 0.25 }), DP);
  dustMesh.frustumCulled = false; scene.add(dustMesh);
  const dustPos = new Float32Array(DP * 3), dustVel = new Float32Array(DP * 3), dustLife = new Float32Array(DP);
  for (let i = 0; i < DP; i++) { dustPos[i * 3 + 1] = -20; dustMesh.setMatrixAt(i, zeroM); }
  let dustCursor = 0, dustAcc = 0;

  const SP = 72;
  const sparkMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.032, 0.032, 0.26),
    new THREE.MeshBasicMaterial({ color: 0xffe27a, toneMapped: false }),
    SP
  );
  sparkMesh.frustumCulled = false; scene.add(sparkMesh);
  const sparkPos = new Float32Array(SP * 3), sparkVel = new Float32Array(SP * 3), sparkLife = new Float32Array(SP), sparkMax = new Float32Array(SP);
  for (let i = 0; i < SP; i++) { sparkPos[i * 3 + 1] = -20; sparkMesh.setMatrixAt(i, zeroM); }
  let sparkCursor = 0;
  function spawnSparks(wx, wy, wz, count, speedScale = 1) {
    for (let s = 0; s < count; s++) {
      const i = sparkCursor; sparkCursor = (sparkCursor + 1) % SP;
      const life = 0.26 + Math.random() * 0.32;
      sparkLife[i] = life; sparkMax[i] = life;
      const a = Math.random() * Math.PI * 2;
      const spd = (2.2 + Math.random() * 4.0) * speedScale;
      sparkPos[i * 3] = wx; sparkPos[i * 3 + 1] = wy + 0.08; sparkPos[i * 3 + 2] = wz;
      sparkVel[i * 3] = Math.cos(a) * spd;
      sparkVel[i * 3 + 1] = (2.4 + Math.random() * 3.2) * speedScale;
      sparkVel[i * 3 + 2] = Math.sin(a) * spd;
    }
  }

  const WN = 6; const wavePool = [];
  for (let i = 0; i < WN; i++) {
    const wm = new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
    const wr = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.62, 36), wm);
    wr.rotation.x = -Math.PI / 2; wr.visible = false; scene.add(wr);
    wavePool.push({ mesh: wr, mat: wm, t: 0, maxT: 0.34, baseScale: 1 });
  }
  let waveCursor = 0;
  function spawnWave(wx, wy, wz, scale = 1.6, colorHex = 0xffd166) {
    const w = wavePool[waveCursor]; waveCursor = (waveCursor + 1) % WN;
    w.mesh.position.set(wx, wy + 0.06, wz);
    w.mesh.scale.setScalar(0.25);
    w.mat.color.setHex(colorHex); w.mat.opacity = 0.92;
    w.t = 0.001; w.maxT = 0.34; w.baseScale = scale;
    w.mesh.visible = true;
  }

  // ---- 工件网格（氧化发乌 → 镜面 24K 金对比）----
  const workGroup = new THREE.Group(); workGroup.position.y = GROUND; scene.add(workGroup);
  const posArr = new Float32Array(2 * N * 3), norArr = new Float32Array(2 * N * 3), colArr = new Float32Array(2 * N * 3), uvArr = new Float32Array(2 * N * 2);
  const idxArr = [];
  for (let i = 0; i < NX - 1; i++) for (let j = 0; j < NZ - 1; j++) { const a = i * NZ + j, b = i * NZ + j + 1, c = (i + 1) * NZ + j + 1, d = (i + 1) * NZ + j; idxArr.push(a, b, c, a, c, d); idxArr.push(N + a, N + c, N + b, N + a, N + d, N + c); }
  for (let i = 0; i < NX - 1; i++) for (const j of [0, NZ - 1]) { const a = i * NZ + j, b = (i + 1) * NZ + j; if (j === 0) idxArr.push(a, b, N + b, a, N + b, N + a); else idxArr.push(a, N + b, b, a, N + a, N + b); }
  for (let j = 0; j < NZ - 1; j++) for (const i of [0, NX - 1]) { const a = i * NZ + j, b = i * NZ + j + 1; if (i === 0) idxArr.push(a, N + a, N + b, a, N + b, b); else idxArr.push(a, b, N + b, a, N + b, N + a); }
  for (let k = 0; k < N; k++) { const i = Math.floor(k / NZ), j = k % NZ; const u = i / (NX - 1), v = j / (NZ - 1); uvArr[k * 2] = u; uvArr[k * 2 + 1] = v; uvArr[(N + k) * 2] = u; uvArr[(N + k) * 2 + 1] = v; }
  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(posArr, 3); posAttr.setUsage(THREE.DynamicDrawUsage);
  const norAttr = new THREE.BufferAttribute(norArr, 3); norAttr.setUsage(THREE.DynamicDrawUsage);
  const colAttr = new THREE.BufferAttribute(colArr, 3); colAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posAttr); geo.setAttribute('normal', norAttr); geo.setAttribute('color', colAttr); geo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2)); geo.setIndex(idxArr);
  const roughData = new Uint8Array(N * 4); const roughTex = new THREE.DataTexture(roughData, NX, NZ, THREE.RGBAFormat);
  roughTex.magFilter = THREE.LinearFilter; roughTex.minFilter = THREE.LinearFilter; roughTex.generateMipmaps = false; roughTex.needsUpdate = true;
  const goldMat = new THREE.MeshStandardMaterial({
    vertexColors: true, metalness: 1, roughness: 1, roughnessMap: roughTex,
    normalMap: brushNormal, normalScale: new THREE.Vector2(0.28, 0.28),
    color: 0xeeb852, envMapIntensity: 1.55, emissive: new THREE.Color(1, 0.36, 0.08), emissiveIntensity: 0, side: THREE.DoubleSide
  });
  const workMesh = new THREE.Mesh(geo, goldMat); workMesh.frustumCulled = false; workGroup.add(workMesh);

  const bendGuide = new THREE.Mesh(
    new THREE.RingGeometry(1.02, 1.15, 64),
    new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
  );
  bendGuide.rotation.x = -Math.PI / 2; bendGuide.position.y = 0.04; bendGuide.visible = false; workGroup.add(bendGuide);

  const TKEYS = [[25, 0.97, 0.76, 0.33], [430, 0.95, 0.6, 0.22], [700, 1, 0.42, 0.12], [860, 1, 0.66, 0.26], [935, 1, 0.93, 0.64], [1000, 1, 0.98, 0.84], [1070, 1, 0.52, 0.3]];
  function tempColor(t, out) {
    if (t <= TKEYS[0][0]) { out[0] = TKEYS[0][1]; out[1] = TKEYS[0][2]; out[2] = TKEYS[0][3]; return; }
    const last = TKEYS[TKEYS.length - 1];
    if (t >= last[0]) { out[0] = last[1]; out[1] = last[2]; out[2] = last[3]; return; }
    for (let i = 1; i < TKEYS.length; i++) if (t <= TKEYS[i][0]) {
      const a = TKEYS[i - 1], b = TKEYS[i], f = (t - a[0]) / (b[0] - a[0]);
      out[0] = a[1] + (b[1] - a[1]) * f; out[1] = a[2] + (b[2] - a[2]) * f; out[2] = a[3] + (b[3] - a[3]) * f; return;
    }
  }
  const _c = [0, 0, 0];
  let meanH = 1, Lcur = L, Wcur = BASE_W;

  const _va = new THREE.Vector3(), _vb = new THREE.Vector3(), _vn = new THREE.Vector3();
  const _contact = new THREE.Vector3(), _projVec = new THREE.Vector3(), _localVec = new THREE.Vector3();
  const _lookPos = new THREE.Vector3(), _camDesired = new THREE.Vector3(), _lookDesired = new THREE.Vector3(), _lookTarget = new THREE.Vector3(0, 1.5, -2.5);
  const _sparkTarget = new THREE.Vector3();

  function syncWork(bendP, craftRef) {
    const cr = craftRef || craft;
    const h = cr.h, temp = cr.temp, rough = cr.rough, burned = cr.burned;
    const egMap = cr.engraveMap, egMask = cr.engraveMask;
    const egDepthScale = (CFG.engrave && CFG.engrave.DEPTH) ? CFG.engrave.DEPTH : 0.068;
    const wScale = (cr.spec && cr.spec.widthScale) ? cr.spec.widthScale : 1.0;
    Wcur = BASE_W * wScale;
    const targetH = 1 - ((cr.spec && cr.spec.targetReduce) ? cr.spec.targetReduce : CFG.hammer.TARGET_REDUCE);

    let sum = 0; for (let k = 0; k < N; k++) sum += h[k];
    meanH = sum / N; cr.meanH = meanH; Lcur = L / meanH;
    const p = bendP;
    const A = Math.max(0.0001, p * Math.PI * 2);
    const R = Lcur / A;
    const czOff = R * (1 - p);
    const yBase = p * Wcur / 2;
    const closed = p >= 0.999;

    for (let i = 0; i < NX; i++) {
      let u = i / (NX - 1);
      if (closed && i === NX - 1) u = 0;
      const a = (u - 0.5) * A;
      const cx = R * Math.sin(a), cz = czOff - R * Math.cos(a);
      const rx = Math.sin(a), rz = -Math.cos(a);
      const tdx = rx * p, tdy = 1 - p, tdz = rz * p;
      const tl = Math.hypot(tdx, tdy, tdz) || 1;
      const tx = tdx / tl, ty = tdy / tl, tz = tdz / tl;
      const wx = 0, wy = p, wz = 1 - p;
      for (let j = 0; j < NZ; j++) {
        const v = j / (NZ - 1) - 0.5;
        const k = i * NZ + j;
        const th = h[k] * H0;
        const eg = egMap ? egMap[k] * egDepthScale : 0;
        const outerOff = Math.max(0.015, th * (1 - 0.5 * p) - eg);
        const innerOff = th * 0.5 * p;
        const bx = cx + wx * v * Wcur, by = yBase + wy * v * Wcur, bz = cz + wz * v * Wcur;
        posArr[k * 3] = bx + tx * outerOff; posArr[k * 3 + 1] = by + ty * outerOff; posArr[k * 3 + 2] = bz + tz * outerOff;
        posArr[(N + k) * 3] = bx - tx * innerOff; posArr[(N + k) * 3 + 1] = by - ty * innerOff; posArr[(N + k) * 3 + 2] = bz - tz * innerOff;
      }
    }

    for (let i = 0; i < NX; i++) {
      const iu = i > 0 ? i - 1 : i, id = i < NX - 1 ? i + 1 : i;
      for (let j = 0; j < NZ; j++) {
        const jm = j > 0 ? j - 1 : j, jp = j < NZ - 1 ? j + 1 : j;
        const k = i * NZ + j;
        const kd = id * NZ + j, ku = iu * NZ + j, kp = i * NZ + jp, km = i * NZ + jm;
        _va.set(posArr[kd * 3] - posArr[ku * 3], posArr[kd * 3 + 1] - posArr[ku * 3 + 1], posArr[kd * 3 + 2] - posArr[ku * 3 + 2]);
        _vb.set(posArr[kp * 3] - posArr[km * 3], posArr[kp * 3 + 1] - posArr[km * 3 + 1], posArr[kp * 3 + 2] - posArr[km * 3 + 2]);
        _vn.crossVectors(_vb, _va);
        if (_vn.y < 0 && p < 0.5) _vn.negate();
        _vn.normalize();
        norArr[k * 3] = _vn.x; norArr[k * 3 + 1] = _vn.y; norArr[k * 3 + 2] = _vn.z;
        norArr[(N + k) * 3] = -_vn.x; norArr[(N + k) * 3 + 1] = -_vn.y; norArr[(N + k) * 3 + 2] = -_vn.z;
      }
    }

    const showHeatCue = cr.stage === 'hammer' && cr.showHeatmap !== false;
    for (let k = 0; k < N; k++) {
      const ev = egMap ? egMap[k] : 0;
      const em = egMask ? egMask[k] : 0;
      if (cr.stage === 'melt') {
        tempColor(temp[k], _c);
      } else if (showHeatCue) {
        const diff = h[k] - targetH;
        if (diff > 0.04) {
          const f = Math.min(1, (diff - 0.04) / 0.22);
          _c[0] = 0.94 - f * 0.16; _c[1] = 0.76 - f * 0.24; _c[2] = 0.36 - f * 0.16;
        } else if (diff < -0.05) {
          const f = Math.min(1, (-0.05 - diff) / 0.18);
          _c[0] = 0.98; _c[1] = 0.72 - f * 0.34; _c[2] = 0.32 - f * 0.18;
        } else {
          _c[0] = 1.0; _c[1] = 0.88; _c[2] = 0.46;
        }
      } else if (cr.stage === 'engrave') {
        if (ev > 0.08) {
          // 已雕刻凹槽：古法做旧深金对比
          _c[0] = 0.98 - ev * 0.44;
          _c[1] = 0.80 - ev * 0.38;
          _c[2] = 0.40 - ev * 0.22;
        } else if (em > 0.25) {
          // 激光描线指引轮廓
          _c[0] = 0.56; _c[1] = 0.92; _c[2] = 1.0;
        } else {
          _c[0] = 0.98; _c[1] = 0.80; _c[2] = 0.40;
        }
      } else if (burned && burned[k]) {
        _c[0] = 0.65; _c[1] = 0.35; _c[2] = 0.18;
      } else if (cr.stage === 'polish') {
        // 氧化/划痕脏污对比：未抛光区域偏暗铜乌，抛亮瞬间变为耀眼足金！
        const dull = Math.max(0, Math.min(1, (rough[k] - 0.16) / 0.56));
        _c[0] = 0.99 - dull * 0.34;
        _c[1] = 0.84 - dull * 0.36;
        _c[2] = 0.44 - dull * 0.20;
      } else {
        _c[0] = 0.98; _c[1] = 0.80; _c[2] = 0.40;
      }
      if (cr.stage !== 'engrave' && ev > 0.05) {
        const sh = 1 - ev * 0.44;
        _c[0] *= sh; _c[1] *= sh; _c[2] *= sh * 0.92;
      }
      colArr[k * 3] = _c[0]; colArr[k * 3 + 1] = _c[1]; colArr[k * 3 + 2] = _c[2];
      colArr[(N + k) * 3] = _c[0] * 0.74; colArr[(N + k) * 3 + 1] = _c[1] * 0.74; colArr[(N + k) * 3 + 2] = _c[2] * 0.74;
      const rv = Math.round(Math.max(0, Math.min(1, rough[k])) * 255);
      roughData[k * 4] = rv; roughData[k * 4 + 1] = rv; roughData[k * 4 + 2] = rv; roughData[k * 4 + 3] = 255;
    }
    posAttr.needsUpdate = true; norAttr.needsUpdate = true; colAttr.needsUpdate = true;
    geo.computeBoundingSphere(); roughTex.needsUpdate = true;

    const ringR = Lcur / (Math.PI * 2);
    bendGuide.scale.setScalar(ringR);
    bendGuide.position.z = 0;
  }

  // ---- 抛光芯棒 ----
  const mandrel = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.95, 4.4, 32), chromeMat);
  mandrel.position.y = 2.1; mandrel.visible = false; workGroup.add(mandrel);

  // ---- 精美天鹅绒首饰礼盒（成品鉴赏与交付，借鉴修手机店完修装盒仪式感）----
  const giftBox = new THREE.Group();
  const boxOuterMat = new THREE.MeshStandardMaterial({ color: 0x1e2c3a, roughness: 0.45, metalness: 0.15 });
  const boxVelvetMat = new THREE.MeshStandardMaterial({ color: 0xf5efe6, roughness: 0.92 });
  const boxBase = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.72, 4.2), boxOuterMat);
  boxBase.position.y = 0.36; giftBox.add(boxBase);
  const boxPad = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.16, 3.6), boxVelvetMat);
  boxPad.position.y = 0.72; giftBox.add(boxPad);
  const boxLid = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.32, 4.2), boxOuterMat);
  boxLid.position.set(0, 2.35, -2.0); boxLid.rotation.x = -1.22; giftBox.add(boxLid);
  const boxClasp = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.18, 0.14), brassMat);
  boxClasp.position.set(0, 0.65, 2.12); giftBox.add(boxClasp);
  giftBox.position.set(-4.2, GROUND, 2.2);
  giftBox.visible = false;
  scene.add(giftBox);
  const standLight = new THREE.PointLight(0xfff2db, 0, 15, 2); standLight.position.set(-3.5, 5.2, 3.5); scene.add(standLight);

  const weldLight = new THREE.PointLight(0xffe7a8, 0, 16, 2); weldLight.position.set(0, 1.8, 0); scene.add(weldLight);
  const polishLight = new THREE.PointLight(0xfff6e5, 0, 10, 2); scene.add(polishLight);

  // ---- 电子秤 ----
  const scaleGrp = new THREE.Group();
  const scaleBody = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.68, 4.4), new THREE.MeshStandardMaterial({ color: 0xf3f5f8, roughness: 0.35, metalness: 0.25 })); scaleBody.position.y = 0.34; scaleGrp.add(scaleBody);
  const scalePlate = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 1.85, 0.14, 44), chromeMat); scalePlate.position.y = 0.76; scaleGrp.add(scalePlate);
  const scaleCanvas = document.createElement('canvas'); scaleCanvas.width = 320; scaleCanvas.height = 128; const scaleCtx = scaleCanvas.getContext('2d');
  const scaleTex = new THREE.CanvasTexture(scaleCanvas); scaleTex.colorSpace = THREE.SRGBColorSpace; let scaleShown = -1;
  function drawScale(v) {
    scaleCtx.fillStyle = '#0c1b15'; scaleCtx.fillRect(0, 0, 320, 128);
    scaleCtx.strokeStyle = '#10b981'; scaleCtx.lineWidth = 4; scaleCtx.strokeRect(4, 4, 312, 120);
    scaleCtx.fillStyle = '#6ee7b7'; scaleCtx.font = 'bold 54px monospace'; scaleCtx.textAlign = 'center'; scaleCtx.textBaseline = 'middle';
    scaleCtx.fillText(v.toFixed(2) + ' g', 160, 68);
    scaleTex.needsUpdate = true;
  }
  drawScale(0);
  const scaleDisplay = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.85), new THREE.MeshBasicMaterial({ map: scaleTex })); scaleDisplay.rotation.x = -Math.PI / 2; scaleDisplay.position.set(-1.5, 0.70, 1.5); scaleGrp.add(scaleDisplay);
  scaleGrp.position.set(0, GROUND, 0); scaleGrp.visible = false; scene.add(scaleGrp);

  // ---- 精密工具：微火枪 + 平衡锤 + 电动旋转抛光笔 ----
  const torch = new THREE.Group();
  const torchTankMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.34, metalness: 0.65 });
  const torchTank = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 1.8, 20), torchTankMat);
  torchTank.position.set(1.2, 2.4, 0); torchTank.rotation.z = -0.68; torch.add(torchTank);
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.16, 1.35, 14), brassMat);
  nozzle.position.set(0.12, 0.9, 0); nozzle.rotation.z = -0.18; torch.add(nozzle);
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.36, 1.55, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false }));
  flame.rotation.x = Math.PI; flame.position.y = -0.48; torch.add(flame);
  const flameCore = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.92, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xf0f9ff, transparent: true, opacity: 0.96, blending: THREE.AdditiveBlending, depthWrite: false }));
  flameCore.rotation.x = Math.PI; flameCore.position.y = -0.26; torch.add(flameCore);
  const torchLight = new THREE.PointLight(0x60a5fa, 0, 12, 2); torchLight.position.y = -0.4; torch.add(torchLight);
  torch.visible = false; scene.add(torch);

  const PN = 48; const pPos = new Float32Array(PN * 3), pLife = new Float32Array(PN), pVel = new Float32Array(PN * 3);
  for (let i = 0; i < PN; i++) pPos[i * 3 + 1] = -20;
  const pGeo = new THREE.BufferGeometry(); const pAttr = new THREE.BufferAttribute(pPos, 3); pAttr.setUsage(THREE.DynamicDrawUsage); pGeo.setAttribute('position', pAttr);
  const particles = new THREE.Points(pGeo, new THREE.PointsMaterial({ color: 0x93c5fd, size: 0.15, transparent: true, opacity: 0.85, depthWrite: false })); particles.frustumCulled = false; scene.add(particles);

  const hammer = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.21, 6.2, 14), new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.55 }));
  handle.position.set(0, 1.0, 3.2); handle.rotation.x = Math.PI / 2 - 0.15; hammer.add(handle);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.45, 16), brassMat);
  collar.position.set(0, 0.72, 0.35); collar.rotation.x = Math.PI / 2; hammer.add(collar);
  const headMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9, roughness: 0.28 });
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.05, 1.95), headMat); head.position.set(0, 0.55, 0); hammer.add(head);
  const face = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.48, 0.24, 18), headMat); face.position.set(0, 0.05, 0); hammer.add(face);
  hammer.visible = false; scene.add(hammer);

  // 电动旋转抛光笔（修手机感十足的握笔型打磨工具）
  const rotaryPen = new THREE.Group();
  const penGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 2.8, 20), new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.35, metalness: 0.4 }));
  penGrip.position.set(0.9, 1.4, 0); penGrip.rotation.z = -0.52; rotaryPen.add(penGrip);
  const penChuck = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.10, 0.9, 16), chromeMat);
  penChuck.position.set(0.22, 0.32, 0); penChuck.rotation.z = -0.52; rotaryPen.add(penChuck);
  const buffTip = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.32, 0.38, 24), new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.9 }));
  buffTip.rotation.z = -0.52; rotaryPen.add(buffTip);
  rotaryPen.visible = false; scene.add(rotaryPen);

  // 高频微雕电刻笔（深蓝钛身 + 金铜环 + 旋转金刚石微雕针）
  const engravePen = new THREE.Group();
  const egBody = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.14, 2.7, 20), new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.32, metalness: 0.55 }));
  egBody.position.set(0.85, 1.45, 0); egBody.rotation.z = -0.48; engravePen.add(egBody);
  const egRing = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.22, 18), brassMat);
  egRing.position.set(0.28, 0.48, 0); egRing.rotation.z = -0.48; engravePen.add(egRing);
  const burTip = new THREE.Mesh(new THREE.ConeGeometry(0.10, 0.45, 12), chromeMat);
  burTip.position.set(0.06, 0.10, 0); burTip.rotation.z = Math.PI - 0.48; engravePen.add(burTip);
  const engraveLight = new THREE.PointLight(0x93c5fd, 0, 10, 2);
  scene.add(engraveLight);
  engravePen.visible = false; scene.add(engravePen);

  // ---- 相机运镜 ----
  let Wc = 1, Hc = 1, portrait = false, baseDist = 14;
  let camInit = false, shakeAmt = 0, bounceT = 0;

  function computeBaseDist() {
    const vFov = camera.fov * Math.PI / 180, hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
    const span = Math.max(Lcur, 2 * (Lcur / (Math.PI * 2)) + 3.2);
    const needH = portrait ? 7.2 : span * 1.5;
    const needV = portrait ? span * 1.38 : 8.2;
    baseDist = Math.max((needH / 2) / Math.tan(hFov / 2), (needV / 2) / Math.tan(vFov / 2)) + 2.0;
  }

  function resize() {
    Wc = container.clientWidth || 1; Hc = container.clientHeight || 1;
    renderer.setSize(Wc, Hc, false); renderer.domElement.style.width = Wc + 'px'; renderer.domElement.style.height = Hc + 'px';
    camera.aspect = Wc / Hc; portrait = camera.aspect < 0.95;
    if (prevMode !== 'result' && prevMode !== 'done') workGroup.rotation.y = portrait ? Math.PI / 2 : 0;
    computeBaseDist();
    if (!camInit) {
      camera.position.set(0.4, 7.6, 12.2);
      camera.lookAt(_lookTarget);
      camInit = true;
    }
    camera.updateProjectionMatrix();
  }

  function updateCamera(dt, md, stage) {
    computeBaseDist();
    const d = baseDist;
    if (md === 'shop' || md === 'order') {
      if (portrait) {
        _camDesired.set(0.2, 8.2, 14.5);
        _lookDesired.set(0, 2.2, -5.2);
      } else {
        _camDesired.set(0.6, 6.8, 11.4);
        _lookDesired.set(-0.6, 2.3, -5.0);
      }
    } else if (md === 'result' || md === 'done') {
      if (portrait) {
        _camDesired.set(-4.2, d * 0.50, d * 0.72);
        _lookDesired.set(-4.2, 0.9, 2.2);
      } else {
        _camDesired.set(-2.0, d * 0.48, d * 0.78);
        _lookDesired.set(-2.2, 1.0, 2.0);
      }
    } else if (stage === 'melt') {
      _camDesired.set(-1.5, d * 0.72, d * 0.90);
      _lookDesired.set(-1.5, 0.75, 1.65);
    } else if (stage === 'hammer') {
      _camDesired.set(0, d * 0.60, d * 0.74);
      _lookDesired.set(0, 0.35, 0.3);
    } else if (stage === 'bend') {
      _camDesired.set(0, d * 0.76, d * 0.60);
      _lookDesired.set(0, 0.4, 1.6);
    } else if (stage === 'engrave') {
      _camDesired.set(1.6, d * 0.48, d * 0.66);
      _lookDesired.set(0, 1.45, 0.2);
    } else if (stage === 'polish') {
      _camDesired.set(1.8, d * 0.50, d * 0.68);
      _lookDesired.set(0, 1.5, 0.2);
    } else {
      _camDesired.set(0, d * 0.62, d * 0.74);
      _lookDesired.set(-0.3, 0.55, 0.4);
    }

    const k = 1 - Math.exp(-5.8 * dt);
    camera.position.lerp(_camDesired, k);
    _lookTarget.lerp(_lookDesired, k);

    if (shakeAmt > 0.002) {
      const sx = (Math.random() - 0.5) * shakeAmt;
      const sy = (Math.random() - 0.5) * shakeAmt * 0.8;
      _lookPos.set(_lookTarget.x + sx * 0.6, _lookTarget.y + sy * 0.6, _lookTarget.z);
      camera.position.x += sx; camera.position.y += sy;
      shakeAmt *= Math.exp(-16 * dt);
    } else {
      shakeAmt = 0;
      _lookPos.copy(_lookTarget);
    }
    camera.lookAt(_lookPos);
  }

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), hit = new THREE.Vector3();
  const pickPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  function pick(cx, cy, stage) {
    const rect = renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    ndc.x = ((cx - rect.left) / rect.width) * 2 - 1; ndc.y = -((cy - rect.top) / rect.height) * 2 + 1;
    ray.setFromCamera(ndc, camera);
    if ((stage === 'polish' || stage === 'engrave') && workMesh.visible) {
      const its = ray.intersectObject(workMesh, false);
      if (its.length) {
        const f = its[0].faceIndex; const cells = 2 * (NX - 1) * (NZ - 1);
        let u = 0.5, v = 0.5;
        if (f < cells) { const ci = Math.floor(f / 2); const i = Math.floor(ci / (NZ - 1)), j = ci % (NZ - 1); u = (i + 0.5) / (NX - 1); v = (j + 0.5) / (NZ - 1); }
        const p = its[0].point;
        return { u, v, px: p.x, py: p.y, pz: p.z };
      }
      return null;
    }
    let py = GROUND + 0.3;
    if (stage === 'melt') py = GROUND + 1.5;
    else if (stage === 'hammer') py = GROUND + meanH * H0;
    else if (stage === 'bend') py = GROUND + 0.6;
    pickPlane.constant = -py;
    if (!ray.ray.intersectPlane(pickPlane, hit)) return null;
    if (stage === 'bend') return { u: 0, v: 0, px: hit.x, py: hit.y, pz: hit.z };
    workGroup.worldToLocal(_localVec.copy(hit));
    if (stage === 'melt') {
      const u = (_localVec.x + 1.5) / 3, v = (_localVec.z + 1.5) / 3;
      if (u < -0.1 || u > 1.1 || v < -0.1 || v > 1.1) return null;
      return { u: Math.max(0, Math.min(1, u)), v: Math.max(0, Math.min(1, v)), px: hit.x, py: hit.y, pz: hit.z };
    }
    const u = _localVec.x / Lcur + 0.5, v = _localVec.z / Wcur + 0.5;
    if (u < -0.06 || u > 1.06 || v < -0.12 || v > 1.12) return null;
    return { u: Math.max(0, Math.min(1, u)), v: Math.max(0, Math.min(1, v)), px: hit.x, py: hit.y, pz: hit.z };
  }

  let lastVer = -1, lastCraft = null, strikeT = 0, time = 0, prevMode = 'shop', prevStage = 'melt';
  let ptr = { u: 0.5, v: 0.5, px: 0, py: 0, pz: 0 };
  let castAnimT = -1, quenchAnimT = -1, quenchWaveFired = 0, weldFlash = 0;
  let lastCustCid = null, custApproachT = 1, lastReactSeq = -1, custReactType = null, custReactT = 0;
  let inspectYaw = 0, inspectPitch = 0.35;
  const toolPos = new THREE.Vector3(); let toolInit = false;
  const _spoutPos = new THREE.Vector3(), _moldTarget = new THREE.Vector3(), _streamVec = new THREE.Vector3(), _upVec = new THREE.Vector3(0, 1, 0);
  const ss = (a, b, x) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };

  const canvasEl = renderer.domElement;
  canvasEl.addEventListener('webglcontextlost', (e) => { e.preventDefault(); });

  const api = {
    dom: canvasEl, scene, renderer, camera, resize, pick,
    project(x, y, z) {
      _projVec.set(x, y, z).project(camera);
      const w = container.clientWidth || 1, h = container.clientHeight || 1;
      return { x: (_projVec.x * 0.5 + 0.5) * w, y: (-_projVec.y * 0.5 + 0.5) * h };
    },
    zScale: () => 1,
    setStage() {},
    orbitInspect(dx, dy) {
      inspectYaw += dx * 0.01;
      inspectPitch = Math.max(-0.2, Math.min(1.1, inspectPitch + dy * 0.008));
    },
    strike(u, v, worldPt) {
      strikeT = 1; bounceT = 1;
      shakeAmt = Math.min(0.28, shakeAmt + 0.14);
      ptr.u = u; ptr.v = v;
      if (worldPt) {
        ptr.px = worldPt.px; ptr.py = worldPt.py; ptr.pz = worldPt.pz;
        spawnSparks(worldPt.px, worldPt.py, worldPt.pz, 18, 1.15);
        spawnWave(worldPt.px, worldPt.py, worldPt.pz, 1.85, 0xffd166);
      }
    },
    tick(dt, stage, pointer, craftRef, modeArg, upgradesArg, extraArg) {
      time += dt;
      const md = modeArg || 'work';
      const upg = upgradesArg || (craftRef && craftRef.upgrades) || {};
      const extra = extraArg || {};
      const shopLike = md === 'shop' || md === 'order';
      const resultLike = md === 'result' || md === 'done';
      const hasPtr = pointer && pointer.u != null && md === 'work';
      api.resizeIfNeeded();
      if (craftRef) craftRef.stage = stage;

      updateCamera(dt, md, stage);

      const studioLv = upg.studio || 0;
      const slotsUnlocked = studioLv >= 2 ? 3 : studioLv >= 1 ? 2 : 1;
      coilGrp.visible = (upg.furnace || 0) > 0;
      if (coilGrp.visible) {
        coilMat.emissiveIntensity = (md === 'work' && stage === 'melt') ? (0.35 + 0.25 * Math.sin(time * 8)) : 0.06;
      }

      // 3D 顾客走入、情绪反应与背景排队动画
      const activeCust = extra.activeCustomer || null;
      const showDeliveryCust = md === 'done' && !extra.hideCustomer;
      const showCust = (shopLike || showDeliveryCust) && !!activeCust;
      if (activeCust && activeCust.cid !== lastCustCid) {
        lastCustCid = activeCust.cid;
        custApproachT = 0;
      }
      if (extra.custReact && extra.custReact.seq !== lastReactSeq) {
        lastReactSeq = extra.custReact.seq;
        custReactType = extra.custReact.type;
        custReactT = 0.95;
        if (custReactType === 'happy') {
          spawnSparks(0, 0.7, -4.8, 14, 0.85);
          spawnWave(0, 0.36, -4.4, 1.5, 0xfcd34d);
        }
      }
      if (custReactT > 0) custReactT = Math.max(0, custReactT - dt);
      custApproachT = Math.min(1, custApproachT + dt / 0.68);

      custGrp.visible = showCust;
      custTray.visible = showCust && shopLike;
      custSampleRing.visible = showCust && shopLike;
      if (showCust && activeCust) {
        custCoatMat.color.setHex(activeCust.color || 0x3b5998);
        custAccentMat.color.setHex(activeCust.accent || 0xe2e8f0);
        const walkT = custApproachT;
        const moveE = 1 - Math.pow(1 - walkT, 3);
        const isWalking = walkT < 0.99;
        const walkStep = isWalking ? Math.sin(walkT * Math.PI * 6) : 0;
        const lowPatience = (activeCust.patience || 2) <= 1;

        let cx = 4.6 * (1 - moveE);
        let cz = -6.4 - 1.5 * (1 - moveE);
        let cy = -1.5 + (isWalking ? Math.abs(walkStep) * 0.16 : Math.sin(time * (lowPatience ? 4.4 : 2.2)) * 0.05);
        let headRotY = Math.sin(time * 1.1) * 0.12;
        let headRotX = isWalking ? 0 : Math.sin(time * 2.2) * 0.04;
        let armRotLX = isWalking ? walkStep * 0.55 : -0.15 + Math.sin(time * 2.0) * 0.05;
        let armRotRX = isWalking ? -walkStep * 0.55 : -0.45 + Math.sin(time * 3.4) * 0.16;

        if (showDeliveryCust) {
          cx = -0.8; cz = -5.8;
          headRotX = Math.sin(time * 8) * 0.16;
          armRotLX = -0.9 + Math.sin(time * 6) * 0.12;
          armRotRX = -0.9 - Math.sin(time * 6) * 0.12;
        } else if (custReactT > 0) {
          const rf = custReactT / 0.95;
          if (custReactType === 'happy') {
            cy += Math.abs(Math.sin(rf * Math.PI * 3)) * 0.18;
            headRotX = Math.sin(rf * Math.PI * 4) * 0.22;
            armRotLX = -0.85 * Math.sin(rf * Math.PI);
            armRotRX = -1.05 * Math.sin(rf * Math.PI);
          } else if (custReactType === 'annoyed') {
            cz -= Math.sin(rf * Math.PI) * 0.45;
            headRotY = Math.sin(rf * Math.PI * 5) * 0.36;
            armRotLX = 0.2; armRotRX = 0.2;
          }
        } else if (lowPatience && !isWalking) {
          headRotY = Math.sin(time * 3.2) * 0.22;
          armRotLX = -0.35 + Math.sin(time * 5.0) * 0.12;
        }

        custGrp.position.set(cx, cy, cz);
        custGrp.rotation.y = isWalking ? -0.55 * (1 - moveE) : 0;
        custHeadGrp.rotation.set(headRotX, headRotY, 0);
        custArmPivotL.rotation.x = armRotLX;
        custArmPivotR.rotation.x = armRotRX;

        custTray.position.set(0, 0.27, -4.4 - 0.9 * (1 - moveE));
        custSampleRing.position.set(0, 0.38, -4.4 - 0.9 * (1 - moveE));
        custSampleRing.rotation.z = time * 0.7;
      }

      // 背景排队顾客
      const queueList = extra.queueCustomers || [];
      for (let i = 0; i < queuePool.length; i++) {
        const qp = queuePool[i];
        const qc = shopLike ? queueList[i] : null;
        qp.grp.visible = !!qc;
        if (qc) {
          qp.coatMat.color.setHex(qc.color || 0x64748b);
          qp.grp.position.y = qp.spot[1] + Math.sin(time * 2.0 + i * 1.7) * 0.04;
          qp.head.rotation.y = Math.sin(time * 0.9 + i * 2.1) * 0.18;
        }
      }

      const staff = extra.staff || {};
      const autoJobs = extra.autoJobs || [];
      staffGrp.visible = shopLike && !!staff.apprentice;
      if (staffGrp.visible) {
        const busy = autoJobs.length > 0;
        staffGrp.position.y = -1.5 + Math.sin(time * (busy ? 7 : 2)) * (busy ? 0.08 : 0.03);
      }

      // 展柜同步
      const showcase = extra.showcase || [];
      showcaseGrp.visible = !resultLike;
      for (let i = 0; i < 3; i++) {
        const sl = showcaseSlots[i];
        const unlocked = i < slotsUnlocked;
        sl.lockPlate.visible = !unlocked;
        sl.rim.visible = unlocked;
        const item = unlocked ? showcase[i] : null;
        if (item) {
          sl.ring.visible = true;
          sl.ring.material = (item.finishKey === 'satin') ? goldSatinMat : goldPolishMat;
          sl.ring.scale.set(1, 1, item.widthScale || 1);
          sl.ring.rotation.y = time * 0.75 + i * 1.4;
          sl.ring.rotation.x = 0.22 * Math.sin(time * 0.9 + i);
        } else {
          sl.ring.visible = false;
        }
      }

      const hamLv = upg.hammer || 0;
      if (hamLv === 2) { headMat.color.setHex(0xe8be6b); headMat.roughness = 0.18; }
      else if (hamLv === 1) { headMat.color.setHex(0xcfd7e0); headMat.roughness = 0.22; }
      else { headMat.color.setHex(0x94a3b8); headMat.roughness = 0.28; }
      torchTankMat.color.setHex((upg.furnace || 0) > 0 ? 0xd97706 : 0x2563eb);

      const inMelt = md === 'work' && stage === 'melt';
      const meltPhase = craftRef ? craftRef.meltPhase : 'heat';
      const inHammer = md === 'work' && stage === 'hammer';
      const inBend = md === 'work' && stage === 'bend';
      const inEngrave = md === 'work' && stage === 'engrave';
      const inPolish = md === 'work' && stage === 'polish';
      const inWeigh = md === 'work' && stage === 'weigh';
      const bendP = craftRef ? (stage === 'hammer' ? 0 : (craftRef.bendProgress || 0)) : 0;
      const showWork = inHammer || inBend || inEngrave || inPolish || inWeigh || resultLike;

      crucible.visible = inMelt;
      moldGrp.visible = inMelt;
      quenchGrp.visible = inMelt;
      quenchBarGrp.visible = false;
      quenchLight.intensity = 0;
      if (inMelt && craftRef) {
        const mm = craftRef.meltMetrics();
        const avgT = mm.tAvg;
        const heat = Math.max(0, Math.min(1, (avgT - 300) / 700));
        scrapMat.emissiveIntensity = heat * 1.35;
        scrapMat.color.setRGB(0.86 + heat * 0.14, 0.68 + heat * 0.2, 0.32 + heat * 0.3);
        scrapPile.scale.setScalar(Math.max(0.22, 1 - mm.coverage * 0.75));
        meltPool.visible = mm.coverage > 0.05;
        const basePoolS = Math.max(0.1, mm.coverage);
        meltPoolMat.emissiveIntensity = 0.85 + heat * 0.9 + Math.sin(time * 11) * 0.18;
        heatRingMat.opacity = (mm.warn || 0) * (0.48 + 0.25 * Math.sin(time * 18));

        if (meltPhase === 'cast') {
          if (castAnimT < 0) castAnimT = 0;
          castAnimT += dt;
          const t = Math.min(1, castAnimT / 1.40);
          const liftT = ss(0.0, 0.28, t);
          const tiltT = ss(0.18, 0.62, t);
          const pourActive = t > 0.24 && t < 0.92;
          const fillT = ss(0.28, 0.94, t);

          crucible.position.set(0.7 * liftT, GROUND + 2.45 * liftT, 1.05 * liftT);
          crucible.rotation.set(1.28 * tiltT, 0, 0);
          crucible.updateMatrixWorld(true);
          const drainS = basePoolS * Math.max(0.08, 1 - fillT * 0.88);
          meltPool.scale.set(drainS, 1 + Math.sin(time * 14) * 0.08, drainS);
          scrapPile.visible = fillT < 0.4;

          stream.visible = pourActive;
          if (stream.visible) {
            spoutAnchor.getWorldPosition(_spoutPos);
            _moldTarget.set(0.7, GROUND + 0.50, 3.0);
            _streamVec.subVectors(_moldTarget, _spoutPos);
            const len = Math.max(0.2, _streamVec.length());
            stream.position.copy(_spoutPos).addScaledVector(_streamVec, 0.5);
            stream.scale.set(1.0 + Math.sin(time * 36) * 0.14, len, 1.0 + Math.cos(time * 36) * 0.14);
            stream.quaternion.setFromUnitVectors(_upVec, _streamVec.normalize());
            if (Math.random() < 0.65) spawnSparks(0.7 + (Math.random() - 0.5) * 0.8, GROUND + 0.56, 3.0, 3, 0.85);
          }
          moldPool.visible = fillT > 0.02;
          moldPool.scale.set(0.12 + 0.88 * fillT, 0.25 + 0.75 * fillT, 0.4 + 0.6 * fillT);
          moldMat.emissiveIntensity = 0.65 * fillT;
          quenchLight.position.set(0.7, GROUND + 1.5, 3.0);
          quenchLight.color.setHex(0xff9a2a);
          quenchLight.intensity = pourActive ? 28 : 12;
        } else if (meltPhase === 'done') {
          stream.visible = false;
          scrapPile.visible = false;
          meltPool.visible = false;
          crucible.position.lerp(new THREE.Vector3(0, GROUND, 0), Math.min(1, dt * 8));
          crucible.rotation.x += (0 - crucible.rotation.x) * Math.min(1, dt * 8);
          moldPool.visible = false;
          moldMat.emissiveIntensity = Math.max(0, moldMat.emissiveIntensity - dt * 0.5);

          if (quenchAnimT < 0) { quenchAnimT = 0; quenchWaveFired = 0; }
          quenchAnimT += dt;
          const t = Math.min(1, quenchAnimT / 1.50);
          const liftT = ss(0.0, 0.20, t);
          const moveT = ss(0.18, 0.48, t);
          const dipT = ss(0.45, 0.62, t);
          const pullT = ss(0.84, 1.0, t);
          const coolT = ss(0.50, 0.88, t);

          const bx = 0.7 + (-5.6 - 0.7) * moveT;
          const bz = 3.0 + (2.8 - 3.0) * moveT;
          const arcY = Math.sin(moveT * Math.PI) * 0.75;
          const by = GROUND + 0.48 + liftT * 2.75 + arcY - dipT * 2.60 + pullT * 0.85;

          quenchBarGrp.visible = true;
          quenchBarGrp.position.set(bx, by, bz);
          quenchBarGrp.rotation.set(0, 0, 0.22 * moveT * (1 - pullT * 0.4));
          quenchBarMat.emissiveIntensity = 1.5 * (1 - coolT);

          quenchLight.position.set(bx, by + 0.5, bz);
          quenchLight.color.setHex(coolT > 0.6 ? 0x93c5fd : 0xff7a24);
          quenchLight.intensity = 26 * (1 - coolT * 0.75);

          const inWater = t >= 0.48 && t <= 0.96;
          if (t >= 0.50 && quenchWaveFired === 0) {
            quenchWaveFired = 1;
            spawnWave(-5.6, GROUND + 0.99, 2.8, 2.6, 0xe0f2fe);
            spawnSparks(-5.6, GROUND + 1.02, 2.8, 18, 1.05);
          } else if (t >= 0.64 && quenchWaveFired === 1) {
            quenchWaveFired = 2;
            spawnWave(-5.6, GROUND + 0.99, 2.8, 2.2, 0xa5f3fc);
          }
          water.position.y = inWater ? 0.95 + Math.sin(time * 28) * 0.05 * (1 - pullT) : 0.95;
          waterMat.color.setHex(inWater && t < 0.82 ? 0x7dd3fc : 0x3b82a6);

          steam.visible = t >= 0.46;
          if (steam.visible) {
            for (let i = 0; i < SN; i++) {
              if (steamLife[i] <= 0 && inWater && Math.random() < 0.58) {
                steamLife[i] = 0.65 + Math.random() * 0.55;
                steamPos[i * 3] = -5.6 + (Math.random() - 0.5) * 2.2;
                steamPos[i * 3 + 1] = GROUND + 1.0;
                steamPos[i * 3 + 2] = 2.8 + (Math.random() - 0.5) * 2.2;
              }
              if (steamLife[i] > 0) {
                steamLife[i] -= dt;
                steamPos[i * 3 + 1] += dt * (2.6 + Math.random() * 1.1);
                steamPos[i * 3] += (Math.random() - 0.5) * dt * 1.4;
                steamPos[i * 3 + 2] += (Math.random() - 0.5) * dt * 1.4;
                if (steamLife[i] <= 0) steamPos[i * 3 + 1] = -20;
              }
            }
            steamAttr.needsUpdate = true;
          }
        } else {
          castAnimT = -1; quenchAnimT = -1; quenchWaveFired = 0;
          stream.visible = false; steam.visible = false;
          scrapPile.visible = true;
          moldPool.visible = false; moldPool.scale.set(1, 1, 1); moldMat.emissiveIntensity = 0;
          water.position.y = 0.95; waterMat.color.setHex(0x3b82a6);
          meltPool.scale.set(basePoolS, 1 + Math.sin(time * 12) * 0.08, basePoolS);
          crucible.rotation.set(0, 0, 0); crucible.position.set(0, GROUND, 0);
        }
      } else {
        castAnimT = -1; quenchAnimT = -1; quenchWaveFired = 0;
        stream.visible = false; steam.visible = false; heatRingMat.opacity = 0;
        crucible.rotation.set(0, 0, 0); crucible.position.set(0, GROUND, 0);
      }

      workMesh.visible = showWork;
      mandrel.visible = inEngrave || inPolish;
      bendGuide.visible = inBend && craftRef && !craftRef.bendDone;
      giftBox.visible = resultLike;
      standLight.intensity = resultLike ? 38 : 0;

      if (bounceT > 0) bounceT = Math.max(0, bounceT - dt * 7.5);
      const squashY = bounceT > 0 ? (1 - 0.14 * Math.sin(Math.PI * bounceT)) : 1;
      const squashXZ = bounceT > 0 ? (1 + 0.05 * Math.sin(Math.PI * bounceT)) : 1;

      if (showWork && craftRef) {
        if (craftRef.version !== lastVer || craftRef !== lastCraft || prevStage !== stage) {
          lastVer = craftRef.version; lastCraft = craftRef;
          syncWork(inEngrave || inPolish || inWeigh || resultLike ? 1 : bendP, craftRef);
        } else if (inBend) {
          syncWork(bendP, craftRef);
        }
        if (inEngrave || inPolish) {
          workGroup.position.x += (0 - workGroup.position.x) * Math.min(1, dt * 8);
          workGroup.position.z += (0 - workGroup.position.z) * Math.min(1, dt * 8);
          workGroup.position.y += (GROUND - workGroup.position.y) * Math.min(1, dt * 8);
          workGroup.rotation.x += (0 - workGroup.rotation.x) * Math.min(1, dt * 8);
          workGroup.rotation.y += dt * (inEngrave ? 0.20 : 0.25);
          workGroup.scale.set(1, 1, 1);
        } else if (resultLike) {
          inspectYaw += dt * 0.42;
          workGroup.rotation.y = inspectYaw;
          workGroup.position.x += (-4.2 - workGroup.position.x) * Math.min(1, dt * 5);
          workGroup.position.z += (2.2 - workGroup.position.z) * Math.min(1, dt * 5);
          workGroup.position.y += (GROUND + 0.85 - workGroup.position.y) * Math.min(1, dt * 5);
          workGroup.rotation.x += (inspectPitch - workGroup.rotation.x) * Math.min(1, dt * 6);
          workGroup.scale.set(1, 1, 1);
        } else if (inWeigh) {
          workGroup.position.x += (0 - workGroup.position.x) * Math.min(1, dt * 6);
          workGroup.position.z += (0 - workGroup.position.z) * Math.min(1, dt * 6);
          workGroup.rotation.x += (0 - workGroup.rotation.x) * Math.min(1, dt * 6);
          workGroup.position.y += (GROUND + 0.86 - workGroup.position.y) * Math.min(1, dt * 6);
          workGroup.scale.set(1, 1, 1);
        } else {
          const tgtYaw = portrait ? Math.PI / 2 : 0;
          workGroup.rotation.y += (tgtYaw - workGroup.rotation.y) * Math.min(1, dt * 9);
          workGroup.position.x += (0 - workGroup.position.x) * Math.min(1, dt * 7);
          workGroup.position.z += (0 - workGroup.position.z) * Math.min(1, dt * 7);
          workGroup.position.y += (GROUND - workGroup.position.y) * Math.min(1, dt * 7);
          workGroup.rotation.x += (0 - workGroup.rotation.x) * Math.min(1, dt * 7);
          workGroup.scale.set(squashXZ, squashY, squashXZ);
        }

        let glow = 0;
        if (inHammer && craftRef.annealGlow > 0.02) { glow = craftRef.annealGlow * 0.95; goldMat.emissive.setRGB(1, 0.28, 0.06); }
        else if (weldFlash > 0) { glow = weldFlash * 1.6; goldMat.emissive.setRGB(1, 0.86, 0.45); weldFlash = Math.max(0, weldFlash - dt * 2.2); }
        else if (inPolish && (craftRef.burnWarn || 0) > 0.35) { glow = (craftRef.burnWarn - 0.35) * 0.7; goldMat.emissive.setRGB(1, 0.22, 0.04); }
        else goldMat.emissive.setRGB(1, 0.36, 0.08);
        goldMat.emissiveIntensity = glow;
      }

      if (inBend && craftRef && craftRef.bendDone && weldFlash <= 0 && !craftRef._weldShown) {
        craftRef._weldShown = true;
        weldFlash = 1.1;
        shakeAmt = Math.min(0.3, shakeAmt + 0.22);
        spawnSparks(0, GROUND + 0.55, 0, 34, 1.5);
        spawnWave(0, GROUND + 0.55, 0, 3.2, 0xfff0a8);
      }
      if (!inBend && craftRef) craftRef._weldShown = false;
      weldLight.intensity = weldFlash * 60;

      scaleGrp.visible = inWeigh;
      if (inWeigh && craftRef) {
        const wv = craftRef.weighValue || 0;
        if (Math.abs(wv - scaleShown) > 0.005) { scaleShown = wv; drawScale(wv); }
      }

      prevMode = md; prevStage = stage;

      if (pointer && pointer.u != null) {
        ptr.u = pointer.u; ptr.v = pointer.v;
        if (pointer.px != null) { ptr.px = pointer.px; ptr.py = pointer.py; ptr.pz = pointer.pz; }
      }
      _contact.set(ptr.px, ptr.py, ptr.pz);
      if (!toolInit) { toolPos.copy(_contact); toolInit = true; }
      toolPos.lerp(_contact, Math.min(1, dt * 16));

      const annealOn = inHammer && craftRef && craftRef.annealGlow > 0.02;
      torch.visible = (inMelt && hasPtr && meltPhase === 'heat') || annealOn;
      const heating = (inMelt && pointer && pointer.down && pointer.u != null) || annealOn;
      if (annealOn) torch.position.set(Math.sin(time * 2.6) * 1.6, GROUND + 2.0, Math.cos(time * 2.0) * 0.4);
      else torch.position.set(toolPos.x, toolPos.y + 1.45, toolPos.z);
      torchLight.intensity = heating ? 48 + Math.sin(time * 42) * 12 : (inMelt ? 6 : 0);
      flame.visible = heating; flameCore.visible = heating;
      if (heating) {
        flame.scale.set(0.9 + Math.random() * 0.3, 0.85 + Math.random() * 0.35, 0.9 + Math.random() * 0.3);
        for (let i = 0; i < PN; i++) if (pLife[i] <= 0 && Math.random() < 0.32) {
          pLife[i] = 0.25 + Math.random() * 0.26;
          const a = Math.random() * Math.PI * 2, r = Math.random() * 0.32;
          pPos[i * 3] = toolPos.x + Math.cos(a) * r; pPos[i * 3 + 1] = toolPos.y + 0.1; pPos[i * 3 + 2] = toolPos.z + Math.sin(a) * r;
          pVel[i * 3] = (Math.random() - 0.5) * 1.4; pVel[i * 3 + 1] = 1.8 + Math.random() * 2.4; pVel[i * 3 + 2] = (Math.random() - 0.5) * 1.4;
        }
      }
      let anyP = false;
      for (let i = 0; i < PN; i++) if (pLife[i] > 0) {
        anyP = true; pLife[i] -= dt;
        pPos[i * 3] += pVel[i * 3] * dt; pPos[i * 3 + 1] += pVel[i * 3 + 1] * dt; pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt;
        if (pLife[i] <= 0) pPos[i * 3 + 1] = -20;
      }
      if (anyP) pAttr.needsUpdate = true;

      hammer.visible = inHammer && hasPtr;
      if (inHammer) {
        if (strikeT > 0) strikeT = Math.max(0, strikeT - dt / 0.14);
        const prog = 1 - strikeT;
        const slam = strikeT > 0 ? (prog < 0.28 ? Math.pow(prog / 0.28, 2) : 1 - (prog - 0.28) / 0.72) : 0;
        hammer.position.set(toolPos.x, toolPos.y + 1.32 - slam * 1.24, toolPos.z);
        hammer.rotation.x = strikeT > 0 ? -0.42 * slam : 0;
      }

      // 电动旋转抛光笔
      const polishing = inPolish && pointer && pointer.down && pointer.u != null;
      rotaryPen.visible = inPolish && hasPtr;
      if (inPolish && hasPtr) {
        const ang = Math.atan2(toolPos.x, toolPos.z);
        const radX = Math.sin(ang), radZ = Math.cos(ang);
        rotaryPen.position.set(toolPos.x + radX * 0.45, toolPos.y + 0.12, toolPos.z + radZ * 0.45);
        rotaryPen.rotation.y = -ang + Math.PI / 2;
        buffTip.rotation.y += dt * (polishing ? 42 : 8);
        polishLight.position.set(toolPos.x + radX * 1.4, toolPos.y + 0.8, toolPos.z + radZ * 1.4);
        polishLight.intensity = polishing ? 24 : 8;
        if (polishing && Math.random() < 0.26) spawnSparks(toolPos.x, toolPos.y, toolPos.z, 2, 0.75);
      } else {
        polishLight.intensity = 0;
      }

      // 高频微雕电刻笔
      const engraving = inEngrave && pointer && pointer.down && pointer.u != null;
      engravePen.visible = inEngrave && hasPtr;
      if (inEngrave && hasPtr) {
        const ang = Math.atan2(toolPos.x, toolPos.z);
        const radX = Math.sin(ang), radZ = Math.cos(ang);
        engravePen.position.set(toolPos.x + radX * 0.24, toolPos.y + 0.08, toolPos.z + radZ * 0.24);
        engravePen.rotation.y = -ang + Math.PI / 2;
        burTip.rotation.y += dt * (engraving ? 60 : 12);
        engraveLight.position.set(toolPos.x + radX * 1.2, toolPos.y + 0.7, toolPos.z + radZ * 1.2);
        engraveLight.intensity = engraving ? 22 : 6;
        if (engraving && Math.random() < 0.42) spawnSparks(toolPos.x, toolPos.y, toolPos.z, 3, 0.9);
      } else {
        engraveLight.intensity = 0;
      }

      if (!inPolish && !inEngrave) {
        let any = false;
        for (let i = 0; i < DP; i++) if (dustLife[i] > 0) { dustLife[i] = 0; dustPos[i * 3 + 1] = -20; dustMesh.setMatrixAt(i, zeroM); any = true; }
        if (any) dustMesh.instanceMatrix.needsUpdate = true;
      }
      if (polishing || engraving) {
        dustAcc += dt * (engraving ? 115 : 95);
        while (dustAcc >= 1) {
          dustAcc -= 1; const i = dustCursor; dustCursor = (dustCursor + 1) % DP; dustLife[i] = 1.2;
          const a = Math.random() * Math.PI * 2;
          dustPos[i * 3] = toolPos.x + Math.cos(a) * 0.35; dustPos[i * 3 + 1] = toolPos.y + 0.1; dustPos[i * 3 + 2] = toolPos.z + Math.sin(a) * 0.35;
          dustVel[i * 3] = Math.cos(a) * (1.2 + Math.random()); dustVel[i * 3 + 1] = 0.7 + Math.random(); dustVel[i * 3 + 2] = Math.sin(a) * (1.2 + Math.random());
        }
      }
      let dustChanged = false;
      for (let i = 0; i < DP; i++) {
        if (dustLife[i] <= 0) continue; dustChanged = true; dustLife[i] -= dt; dustVel[i * 3 + 1] -= 6.5 * dt;
        dustPos[i * 3] += dustVel[i * 3] * dt; dustPos[i * 3 + 1] += dustVel[i * 3 + 1] * dt; dustPos[i * 3 + 2] += dustVel[i * 3 + 2] * dt;
        if (dustPos[i * 3 + 1] <= GROUND + 0.1 || dustLife[i] <= 0) { dustLife[i] = 0; dustPos[i * 3 + 1] = -20; dustMesh.setMatrixAt(i, zeroM); }
        else { dustDummy.position.set(dustPos[i * 3], dustPos[i * 3 + 1], dustPos[i * 3 + 2]); dustDummy.scale.setScalar(0.9 + Math.random() * 0.7); dustDummy.rotation.set(time * 3 + i, i, 0); dustDummy.updateMatrix(); dustMesh.setMatrixAt(i, dustDummy.matrix); }
      }
      if (dustChanged) dustMesh.instanceMatrix.needsUpdate = true;

      let sparkChanged = false;
      for (let i = 0; i < SP; i++) {
        if (sparkLife[i] <= 0) continue;
        sparkChanged = true; sparkLife[i] -= dt; sparkVel[i * 3 + 1] -= 10.5 * dt;
        sparkPos[i * 3] += sparkVel[i * 3] * dt; sparkPos[i * 3 + 1] += sparkVel[i * 3 + 1] * dt; sparkPos[i * 3 + 2] += sparkVel[i * 3 + 2] * dt;
        if (sparkPos[i * 3 + 1] <= GROUND || sparkLife[i] <= 0) {
          sparkLife[i] = 0; sparkPos[i * 3 + 1] = -20; sparkMesh.setMatrixAt(i, zeroM);
        } else {
          const sx = sparkPos[i * 3], sy = sparkPos[i * 3 + 1], sz = sparkPos[i * 3 + 2];
          dustDummy.position.set(sx, sy, sz);
          _sparkTarget.set(sx + sparkVel[i * 3], sy + sparkVel[i * 3 + 1], sz + sparkVel[i * 3 + 2]);
          dustDummy.lookAt(_sparkTarget);
          const f = sparkLife[i] / (sparkMax[i] || 0.35);
          dustDummy.scale.set(0.65 + f * 0.65, 0.65 + f * 0.65, 0.6 + f * 1.8);
          dustDummy.updateMatrix();
          sparkMesh.setMatrixAt(i, dustDummy.matrix);
        }
      }
      if (sparkChanged) sparkMesh.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < WN; i++) {
        const w = wavePool[i];
        if (!w.mesh.visible) continue;
        w.t += dt;
        const p = w.t / w.maxT;
        if (p >= 1) { w.mesh.visible = false; }
        else {
          w.mesh.scale.setScalar(0.25 + p * w.baseScale);
          w.mat.opacity = 0.9 * (1 - p) * (1 - p);
        }
      }

      renderer.render(scene, camera);
    }
  };

  let lastW = 0, lastH = 0;
  api.resizeIfNeeded = function () {
    const w = container.clientWidth || 1, h = container.clientHeight || 1;
    if (w !== lastW || h !== lastH) { lastW = w; lastH = h; resize(); }
  };
  resize();
  syncWork(0, craft);
  return api;
}