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

  // ---- 明亮精品店工作室环境贴图（确保亮色背景下 24K 金高光锐利饱满、反光层次自然） ----
  function makeEnvTexture() {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256;
    const g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#fffdf9');
    grad.addColorStop(0.28, '#eef3f9');
    grad.addColorStop(0.49, '#333e4c');
    grad.addColorStop(0.66, '#dfd3be');
    grad.addColorStop(1, '#6c6050');
    g.fillStyle = grad; g.fillRect(0, 0, 512, 256);
    const blob = (x, y, rx, ry, col) => {
      g.save(); g.translate(x, y); g.scale(1, ry / rx);
      const rg = g.createRadialGradient(0, 0, 0, 0, 0, rx);
      rg.addColorStop(0, col); rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg; g.beginPath(); g.arc(0, 0, rx, 0, Math.PI * 2); g.fill();
      g.restore();
    };
    blob(116, 40, 105, 38, 'rgba(255,255,255,1)');
    blob(396, 52, 86, 32, 'rgba(235,246,255,0.96)');
    blob(256, 122, 136, 42, 'rgba(255,212,138,0.58)');
    blob(64, 152, 72, 22, 'rgba(255,232,185,0.42)');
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

  // 日光感三点布光 + 柔和轮廓光
  scene.add(new THREE.HemisphereLight(0xfffaf2, 0xc8bba8, 0.96));
  const keyLight = new THREE.DirectionalLight(0xfff6e8, 1.82);
  keyLight.position.set(8, 16, 10);
  scene.add(keyLight);
  const fillLight = new THREE.DirectionalLight(0xdfeeff, 0.72);
  fillLight.position.set(-10, 9, -4);
  scene.add(fillLight);
  const rimLight = new THREE.DirectionalLight(0xfff1d6, 0.62);
  rimLight.position.set(0, 8, -12);
  scene.add(rimLight);

  // ---- 程序化纹理（拉丝法线 / 地板砖 / 暖橡木 / 大理石台面 / 墙面护墙板） ----
  const maxAniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());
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
    t.anisotropy = maxAniso;
    return t;
  }
  function makeFloorTileTex() {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256;
    const cx = cv.getContext('2d');
    cx.fillStyle = '#e5ddd0'; cx.fillRect(0, 0, 256, 256);
    const cols = ['#e6ded1', '#dfd6c7', '#e9e2d6', '#dbd1c1'];
    let sd = 9187;
    const rn = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        cx.fillStyle = cols[Math.floor(rn() * cols.length)];
        cx.fillRect(x * 64 + 2, y * 64 + 2, 60, 60);
        cx.fillStyle = 'rgba(255,252,246,0.18)';
        cx.fillRect(x * 64 + 4, y * 64 + 4, 56, 14);
      }
    }
    cx.strokeStyle = 'rgba(130, 114, 92, 0.20)'; cx.lineWidth = 2;
    for (let i = 0; i <= 4; i++) {
      cx.beginPath(); cx.moveTo(i * 64, 0); cx.lineTo(i * 64, 256); cx.stroke();
      cx.beginPath(); cx.moveTo(0, i * 64); cx.lineTo(256, i * 64); cx.stroke();
    }
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(9, 7);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso;
    return t;
  }
  function makeWoodGrainTex() {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
    const cx = cv.getContext('2d');
    cx.fillStyle = '#d7b892'; cx.fillRect(0, 0, 256, 128);
    let sd = 3137;
    const rn = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    for (let y = 0; y < 128; y += 2) {
      const v = Math.sin(y * 0.19) * 8 + (rn() - 0.5) * 14;
      cx.fillStyle = v > 0 ? 'rgba(145, 102, 58, 0.12)' : 'rgba(255, 240, 218, 0.12)';
      cx.fillRect(0, y, 256, 2);
    }
    cx.strokeStyle = 'rgba(110, 74, 38, 0.15)'; cx.lineWidth = 1;
    for (let i = 0; i < 6; i++) {
      const yy = 10 + i * 20;
      cx.beginPath(); cx.moveTo(0, yy); cx.bezierCurveTo(80, yy + 4, 170, yy - 4, 256, yy + 1); cx.stroke();
    }
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 1);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso;
    return t;
  }
  function makeMarbleTex() {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256;
    const cx = cv.getContext('2d');
    const bg = cx.createLinearGradient(0, 0, 256, 256);
    bg.addColorStop(0, '#fcfaf6'); bg.addColorStop(1, '#f3ede2');
    cx.fillStyle = bg; cx.fillRect(0, 0, 256, 256);
    cx.strokeStyle = 'rgba(182, 162, 134, 0.24)'; cx.lineWidth = 1.6;
    for (let i = 0; i < 5; i++) {
      cx.beginPath();
      cx.moveTo(0, 32 + i * 44);
      cx.bezierCurveTo(78, 12 + i * 44, 168, 56 + i * 44, 256, 24 + i * 44);
      cx.stroke();
    }
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 1);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso;
    return t;
  }
  function makeWallPanelTex() {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256;
    const cx = cv.getContext('2d');
    const wg = cx.createLinearGradient(0, 0, 0, 256);
    wg.addColorStop(0, '#f5f0e7'); wg.addColorStop(0.65, '#eee7db'); wg.addColorStop(1, '#e6dccb');
    cx.fillStyle = wg; cx.fillRect(0, 0, 256, 256);
    cx.strokeStyle = 'rgba(186, 168, 142, 0.22)'; cx.lineWidth = 2;
    for (let x = 32; x < 256; x += 64) { cx.beginPath(); cx.moveTo(x, 160); cx.lineTo(x, 256); cx.stroke(); }
    cx.fillStyle = 'rgba(212, 164, 72, 0.35)'; cx.fillRect(0, 158, 256, 4);
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.repeat.set(5, 1);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso;
    return t;
  }
  const brushNormal = makeBrushedNormalTex();
  const floorTileTex = makeFloorTileTex();
  const woodGrainTex = makeWoodGrainTex();
  const marbleTex = makeMarbleTex();
  const wallPanelTex = makeWallPanelTex();

  // ---- 基础材质 ----
  const goldPolishMat = new THREE.MeshStandardMaterial({ color: 0xf6c860, metalness: 1, roughness: 0.10, envMapIntensity: 2.05 });
  const goldSatinMat = new THREE.MeshStandardMaterial({
    color: 0xeec162, metalness: 1, roughness: 0.26, envMapIntensity: 1.8,
    normalMap: brushNormal, normalScale: new THREE.Vector2(0.55, 0.55)
  });
  const goldIngotMat = new THREE.MeshStandardMaterial({
    color: 0xfad072, metalness: 1, roughness: 0.18, envMapIntensity: 1.95,
    normalMap: brushNormal, normalScale: new THREE.Vector2(0.35, 0.35), side: THREE.DoubleSide
  });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd8a84a, roughness: 0.24, metalness: 0.92, envMapIntensity: 1.55 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdbe2ea, roughness: 0.2, metalness: 0.92, envMapIntensity: 1.5 });
  const woodOakMat = new THREE.MeshStandardMaterial({ color: 0xe2c8a8, map: woodGrainTex, roughness: 0.58, metalness: 0.04, envMapIntensity: 0.62 });
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xfaf7f2, map: wallPanelTex, roughness: 0.84, metalness: 0.02, envMapIntensity: 0.45 });
  const slateMat = new THREE.MeshStandardMaterial({ color: 0x2d3a47, roughness: 0.52, metalness: 0.28, envMapIntensity: 0.78 });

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
  const floorMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(56, 44),
    new THREE.MeshStandardMaterial({ color: 0xf3ede2, map: floorTileTex, roughness: 0.68, metalness: 0.04 })
  );
  floorMesh.rotation.x = -Math.PI / 2; floorMesh.position.y = -4.2; shopRoom.add(floorMesh);

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(46, 18, 0.6), wallMat);
  backWall.position.set(0, 4.2, -11.2); shopRoom.add(backWall);

  // 墙腰黄铜装饰条（增加空间纵深层次）
  const wallRail = new THREE.Mesh(new THREE.BoxGeometry(45.8, 0.14, 0.12), brassMat);
  wallRail.position.set(0, 0.55, -10.86); shopRoom.add(wallRail);

  // 落地玻璃窗框（左后方采光 + 日光窗景纹理 + 窗格分割）
  const winFrame = new THREE.Mesh(new THREE.BoxGeometry(8.6, 8.2, 0.35), slateMat);
  winFrame.position.set(-10.5, 4.8, -10.8); shopRoom.add(winFrame);
  const winCv = document.createElement('canvas'); winCv.width = 256; winCv.height = 256;
  const wgx = winCv.getContext('2d');
  const wGrad = wgx.createLinearGradient(0, 0, 0, 256);
  wGrad.addColorStop(0, '#c7e6fb'); wGrad.addColorStop(0.6, '#eaf5fc'); wGrad.addColorStop(1, '#f7efe2');
  wgx.fillStyle = wGrad; wgx.fillRect(0, 0, 256, 256);
  wgx.fillStyle = 'rgba(255,255,255,0.28)';
  wgx.beginPath(); wgx.moveTo(0, 40); wgx.lineTo(130, 0); wgx.lineTo(200, 0); wgx.lineTo(0, 140); wgx.closePath(); wgx.fill();
  const winTex = new THREE.CanvasTexture(winCv); winTex.colorSpace = THREE.SRGBColorSpace;
  const winGlass = new THREE.Mesh(new THREE.PlaneGeometry(7.8, 7.4), new THREE.MeshBasicMaterial({ map: winTex }));
  winGlass.position.set(-10.5, 4.8, -10.6); shopRoom.add(winGlass);
  const winMullV = new THREE.Mesh(new THREE.BoxGeometry(0.18, 7.4, 0.14), slateMat);
  winMullV.position.set(-10.5, 4.8, -10.52); shopRoom.add(winMullV);
  const winMullH = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.18, 0.14), slateMat);
  winMullH.position.set(-10.5, 5.2, -10.52); shopRoom.add(winMullH);

  // 前台接待木质吧台（大理石台面 + 暖橡木立面 + 黄铜嵌线，分隔顾客区与工作台）
  const counterGrp = new THREE.Group();
  const counterBody = new THREE.Mesh(new THREE.BoxGeometry(26, 4.0, 2.2), woodOakMat);
  counterBody.position.set(0, -2.0, -4.7); counterGrp.add(counterBody);
  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(26.6, 0.24, 2.6), new THREE.MeshStandardMaterial({ color: 0xfdfbf7, map: marbleTex, roughness: 0.28, metalness: 0.06 }));
  counterTop.position.set(0, 0.1, -4.7); counterGrp.add(counterTop);
  const counterTrim = new THREE.Mesh(new THREE.BoxGeometry(26.6, 0.11, 2.65), brassMat);
  counterTrim.position.set(0, -0.04, -4.7); counterGrp.add(counterTrim);
  const counterFrontPlaque = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.08, 0.08), brassMat);
  counterFrontPlaque.position.set(0, -1.0, -3.58); counterGrp.add(counterFrontPlaque);
  shopRoom.add(counterGrp);

  // 店招匾额（实体黄铜外框 + ATELIER AURUM · 金匠小铺精工修复）
  const signFrame = new THREE.Mesh(new THREE.BoxGeometry(7.9, 1.92, 0.18), brassMat);
  signFrame.position.set(0, 8.2, -10.92); shopRoom.add(signFrame);
  const signCv = document.createElement('canvas'); signCv.width = 768; signCv.height = 176;
  const sgx = signCv.getContext('2d');
  const sGrad = sgx.createLinearGradient(0, 0, 0, 176);
  sGrad.addColorStop(0, '#273544'); sGrad.addColorStop(1, '#1b242f');
  sgx.fillStyle = sGrad; sgx.fillRect(0, 0, 768, 176);
  sgx.strokeStyle = '#ecc36d'; sgx.lineWidth = 6; sgx.strokeRect(10, 10, 748, 156);
  sgx.strokeStyle = 'rgba(236,195,109,0.35)'; sgx.lineWidth = 2; sgx.strokeRect(20, 20, 728, 136);
  sgx.fillStyle = '#d9b56c'; sgx.font = 'bold 22px sans-serif'; sgx.textAlign = 'center'; sgx.textBaseline = 'middle';
  sgx.fillText('A T E L I E R   A U R U M', 384, 52);
  sgx.fillStyle = '#fae5af'; sgx.font = 'bold 46px sans-serif';
  sgx.fillText('金匠小铺 · 精工修复', 384, 114);
  const signTex = new THREE.CanvasTexture(signCv); signTex.colorSpace = THREE.SRGBColorSpace;
  const shopSign = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 1.72), new THREE.MeshBasicMaterial({ map: signTex }));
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

  // ---- 左侧精工陈列墙架（简洁氛围装饰，无展柜备货交互） ----
  const decorShelfGrp = new THREE.Group();
  decorShelfGrp.position.set(-6.8, GROUND - 0.1, -2.9);
  decorShelfGrp.rotation.y = 0.34;
  scene.add(decorShelfGrp);

  const shelfBase = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.38, 2.2), woodOakMat);
  shelfBase.position.y = 0.19; decorShelfGrp.add(shelfBase);
  const shelfTop = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.14, 2.2), woodOakMat);
  shelfTop.position.y = 2.85; decorShelfGrp.add(shelfTop);
  const pillarGeo = new THREE.BoxGeometry(0.08, 2.45, 0.08);
  [[-2.8, 1.02], [2.8, 1.02], [-2.8, -1.02], [2.8, -1.02]].forEach(([px, pz]) => {
    const pil = new THREE.Mesh(pillarGeo, brassMat); pil.position.set(px, 1.62, pz); decorShelfGrp.add(pil);
  });
  const bustBase = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.48, 0.25, 24), slateMat);
  bustBase.position.set(-1.3, 0.50, 0); decorShelfGrp.add(bustBase);
  const bustNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 0.95, 24), new THREE.MeshStandardMaterial({ color: 0xf5efe6, roughness: 0.85 }));
  bustNeck.position.set(-1.3, 1.08, 0); decorShelfGrp.add(bustNeck);
  const bustRing = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.028, 12, 32), goldPolishMat);
  bustRing.rotation.x = Math.PI / 2 + 0.18; bustRing.position.set(-1.3, 1.05, 0.05); decorShelfGrp.add(bustRing);

  const certFrame = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.75, 0.12), woodOakMat);
  certFrame.position.set(1.25, 1.26, -0.35); certFrame.rotation.x = -0.18; decorShelfGrp.add(certFrame);
  const certInner = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 1.45), new THREE.MeshStandardMaterial({ color: 0xfef9ec, roughness: 0.7 }));
  certInner.position.set(1.25, 1.27, -0.28); certInner.rotation.x = -0.18; decorShelfGrp.add(certInner);
  const certSeal = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.03, 20), brassMat);
  certSeal.rotation.x = Math.PI / 2 - 0.18; certSeal.position.set(1.5, 0.82, -0.20); decorShelfGrp.add(certSeal);

  function buildJewelrySet(mat) {
    const grp = new THREE.Group();
    // 1. 手镯 bangle（纤细流线手镯 + 内沿珠边）
    const gBangle = new THREE.Group();
    gBangle.add(new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.048, 18, 56), mat));
    const bangleBead = new THREE.Mesh(new THREE.TorusGeometry(0.405, 0.013, 8, 48), mat);
    gBangle.add(bangleBead);
    grp.add(gBangle);

    // 2. 戒指 ring（精致细圈 + 戒肩 + 八角戒托 + 刻面主顶）
    const gRing = new THREE.Group();
    gRing.add(new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.040, 16, 44), mat));
    const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.062, 0.055, 8), mat);
    bezel.position.set(0, 0.24, 0); gRing.add(bezel);
    const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.052, 0), mat);
    crown.scale.set(1.1, 0.65, 1.1); crown.position.set(0, 0.28, 0); gRing.add(crown);
    gRing.visible = false; grp.add(gRing);

    // 3. 耳钉 stud（成对四爪包镶圆弧耳钉 + 蝴蝶扣背针）
    const gStud = new THREE.Group();
    [-0.17, 0.17].forEach((sx) => {
      const sg = new THREE.Group(); sg.position.set(sx, 0, 0);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.105, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.65), mat);
      cap.rotation.x = Math.PI / 2; sg.add(cap);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.020, 10, 24), mat);
      sg.add(rim);
      for (let p = 0; p < 4; p++) {
        const pa = (p / 4) * Math.PI * 2 + Math.PI / 4;
        const prong = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), mat);
        prong.position.set(Math.cos(pa) * 0.095, Math.sin(pa) * 0.095, 0.035);
        sg.add(prong);
      }
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.18, 8), mat);
      pin.rotation.x = Math.PI / 2; pin.position.z = -0.09; sg.add(pin);
      const clutch = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.024, 12), mat);
      clutch.rotation.x = Math.PI / 2; clutch.position.z = -0.15; sg.add(clutch);
      gStud.add(sg);
    });
    gStud.visible = false; grp.add(gStud);

    // 4. 耳环 earring（成对流线 C 圈 + 耳扣 + 垂坠水滴金珠）
    const gEarring = new THREE.Group();
    [-0.20, 0.20].forEach((ex) => {
      const eg = new THREE.Group(); eg.position.set(ex, 0, 0);
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.028, 14, 36, Math.PI * 1.65), mat);
      hoop.rotation.z = -Math.PI * 0.32; eg.add(hoop);
      const hook = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 8), mat);
      hook.position.set(0, 0.18, 0); hook.rotation.z = 0.55; eg.add(hook);
      const drop = new THREE.Mesh(new THREE.OctahedronGeometry(0.052, 1), mat);
      drop.scale.set(0.75, 1.35, 0.75); drop.position.set(0, -0.25, 0); eg.add(drop);
      gEarring.add(eg);
    });
    gEarring.visible = false; grp.add(gEarring);

    // 5. 吊坠 pendant（精雕八角牌面 + 外圈亮金包边 + 瓜子扣）
    const gPendant = new THREE.Group();
    const tag = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.055, 8), mat);
    tag.rotation.x = Math.PI / 2; gPendant.add(tag);
    const frame = new THREE.Mesh(new THREE.TorusGeometry(0.225, 0.022, 10, 8), mat);
    frame.rotation.z = Math.PI / 8; gPendant.add(frame);
    const bail = new THREE.Mesh(new THREE.TorusGeometry(0.064, 0.018, 10, 24), mat);
    bail.position.set(0, 0.27, 0); gPendant.add(bail);
    gPendant.visible = false; grp.add(gPendant);

    const parts = { bangle: gBangle, ring: gRing, stud: gStud, earring: gEarring, pendant: gPendant };
    return {
      grp,
      set(cat, m, wScale) {
        const key = parts[cat] ? cat : 'bangle';
        for (const k of Object.keys(parts)) parts[k].visible = (k === key);
        if (m) grp.traverse((o) => { if (o.isMesh) o.material = m; });
        const ws = wScale || 1;
        parts[key].scale.set(1, 1, key === 'bangle' || key === 'ring' ? ws : 1);
      }
    };
  }

  // ---- 柜台前的 3D 顾客模型（圆润肩线 + 垂臂手掌 + 表情 + 走入/队列动画）----
  const custGrp = new THREE.Group();
  custGrp.position.set(0, -1.15, -6.55);
  scene.add(custGrp);
  const custCoatMat = new THREE.MeshStandardMaterial({ color: 0x3b5998, roughness: 0.58 });
  const custAccentMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45 });
  const custSkinMat = new THREE.MeshStandardMaterial({ color: 0xf4ccb0, roughness: 0.56 });
  const custHairMat = new THREE.MeshStandardMaterial({ color: 0x261d18, roughness: 0.72 });

  const custTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.88, 2.35, 24), custCoatMat);
  custTorso.position.y = 1.35; custGrp.add(custTorso);
  const custShoulderDome = new THREE.Mesh(new THREE.SphereGeometry(0.68, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), custCoatMat);
  custShoulderDome.scale.set(1.02, 0.42, 0.84);
  custShoulderDome.position.y = 2.50; custGrp.add(custShoulderDome);
  const custNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.32, 16), custSkinMat);
  custNeck.position.y = 2.86; custGrp.add(custNeck);
  const custCollar = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.085, 12, 28), custAccentMat);
  custCollar.rotation.x = Math.PI / 2; custCollar.position.set(0, 2.68, 0.04); custGrp.add(custCollar);

  const custHeadGrp = new THREE.Group();
  custHeadGrp.position.set(0, 3.38, 0);
  custGrp.add(custHeadGrp);
  const custHead = new THREE.Mesh(new THREE.SphereGeometry(0.56, 24, 20), custSkinMat);
  custHeadGrp.add(custHead);
  const custHair = new THREE.Mesh(new THREE.SphereGeometry(0.60, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.58), custHairMat);
  custHair.position.set(0, 0.06, -0.04); custHair.rotation.x = -0.22; custHeadGrp.add(custHair);
  const eyeGeo = new THREE.SphereGeometry(0.055, 10, 10);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat); eyeL.position.set(-0.18, 0.02, 0.50); custHeadGrp.add(eyeL);
  const eyeR = new THREE.Mesh(eyeGeo, eyeMat); eyeR.position.set(0.18, 0.02, 0.50); custHeadGrp.add(eyeR);
  const browGeo = new THREE.BoxGeometry(0.14, 0.032, 0.04);
  const browL = new THREE.Mesh(browGeo, custHairMat); browL.position.set(-0.18, 0.14, 0.50); custHeadGrp.add(browL);
  const browR = new THREE.Mesh(browGeo, custHairMat); browR.position.set(0.18, 0.14, 0.50); custHeadGrp.add(browR);
  const mouthMesh = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.022, 8, 16, Math.PI), new THREE.MeshBasicMaterial({ color: 0xa15a4a }));
  mouthMesh.rotation.z = Math.PI; mouthMesh.position.set(0, -0.14, 0.52); custHeadGrp.add(mouthMesh);

  const armJointGeo = new THREE.SphereGeometry(0.18, 14, 12);
  const armSleeveGeo = new THREE.CapsuleGeometry(0.155, 0.52, 6, 12);
  const handGeo = new THREE.SphereGeometry(0.14, 12, 10);
  const custArmPivotL = new THREE.Group();
  custArmPivotL.position.set(-0.80, 2.46, 0.02);
  custArmPivotL.add(new THREE.Mesh(armJointGeo, custCoatMat));
  const armL = new THREE.Mesh(armSleeveGeo, custCoatMat); armL.position.set(0, -0.34, 0); custArmPivotL.add(armL);
  const handL = new THREE.Mesh(handGeo, custSkinMat); handL.position.set(0, -0.72, 0); custArmPivotL.add(handL);
  custArmPivotL.rotation.z = -0.10;
  custGrp.add(custArmPivotL);

  const custArmPivotR = new THREE.Group();
  custArmPivotR.position.set(0.80, 2.46, 0.02);
  custArmPivotR.add(new THREE.Mesh(armJointGeo, custCoatMat));
  const armR = new THREE.Mesh(armSleeveGeo, custCoatMat); armR.position.set(0, -0.34, 0); custArmPivotR.add(armR);
  const handR = new THREE.Mesh(handGeo, custSkinMat); handR.position.set(0, -0.72, 0); custArmPivotR.add(handR);
  custArmPivotR.rotation.z = 0.10;
  custGrp.add(custArmPivotR);

  // 背景排队等候顾客池（最多 3 位在后台站立晃动）
  const queuePool = [];
  const queueSpots = [[-2.5, -1.15, -8.3], [2.5, -1.15, -8.3], [-1.7, -1.15, -9.4]];
  for (let i = 0; i < 3; i++) {
    const qg = new THREE.Group();
    qg.position.set(queueSpots[i][0], queueSpots[i][1], queueSpots[i][2]);
    qg.rotation.y = queueSpots[i][0] < 0 ? 0.35 : -0.35;
    const qMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.65 });
    const qt = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.80, 2.2, 18), qMat);
    qt.position.y = 1.3; qg.add(qt);
    const qsd = new THREE.Mesh(new THREE.SphereGeometry(0.62, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), qMat);
    qsd.scale.set(1.02, 0.42, 0.84); qsd.position.y = 2.38; qg.add(qsd);
    const qn = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.20, 0.28, 12), custSkinMat);
    qn.position.y = 2.72; qg.add(qn);
    const qh = new THREE.Mesh(new THREE.SphereGeometry(0.52, 18, 14), custSkinMat);
    qh.position.y = 3.20; qg.add(qh);
    const qhr = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), custHairMat);
    qhr.position.set(0, 3.26, -0.04); qhr.rotation.x = -0.2; qg.add(qhr);
    qg.visible = false;
    scene.add(qg);
    queuePool.push({ grp: qg, coatMat: qMat, head: qh, spot: queueSpots[i] });
  }

  // 柜台上的客户托盘（深色外框 + 软绒垫 + 按品类切换的待修/定制样品）
  const custTray = new THREE.Group();
  const custTrayOuter = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.10, 1.35), new THREE.MeshStandardMaterial({ color: 0x263240, roughness: 0.72 }));
  custTray.add(custTrayOuter);
  const custTrayPad = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.04, 1.08), new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.92 }));
  custTrayPad.position.y = 0.05; custTray.add(custTrayPad);
  custTray.position.set(0, 0.27, -4.35); scene.add(custTray);
  const custSamplePreview = buildJewelrySet(goldPolishMat);
  custSamplePreview.grp.rotation.x = Math.PI / 2 - 0.15;
  custSamplePreview.grp.position.set(0, 0.42, -4.35);
  scene.add(custSamplePreview.grp);

  // ---- 3D 顾客对话气泡（显示当前顾客对白）----
  const bubbleCv = document.createElement('canvas'); bubbleCv.width = 512; bubbleCv.height = 256;
  const bubbleCtx = bubbleCv.getContext('2d');
  const bubbleTex = new THREE.CanvasTexture(bubbleCv); bubbleTex.colorSpace = THREE.SRGBColorSpace;
  const custBubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: bubbleTex, transparent: true, depthWrite: false, depthTest: false }));
  custBubble.scale.set(3.4, 1.7, 1); custBubble.visible = false; custBubble.renderOrder = 20; scene.add(custBubble);
  let bubbleShownText = '';
  const drawCustBubble = (text) => {
    bubbleCtx.clearRect(0, 0, 512, 256);
    const rr = (x, y, w, h, r) => {
      bubbleCtx.beginPath();
      bubbleCtx.moveTo(x + r, y); bubbleCtx.lineTo(x + w - r, y); bubbleCtx.quadraticCurveTo(x + w, y, x + w, y + r);
      bubbleCtx.lineTo(x + w, y + h - r); bubbleCtx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      bubbleCtx.lineTo(x + r, y + h); bubbleCtx.quadraticCurveTo(x, y + h, x, y + h - r);
      bubbleCtx.lineTo(x, y + r); bubbleCtx.quadraticCurveTo(x, y, x + r, y); bubbleCtx.closePath();
    };
    bubbleCtx.fillStyle = 'rgba(17,24,39,0.92)'; rr(8, 8, 496, 196, 28); bubbleCtx.fill();
    bubbleCtx.strokeStyle = '#e8be6b'; bubbleCtx.lineWidth = 6; bubbleCtx.stroke();
    bubbleCtx.beginPath(); bubbleCtx.moveTo(238, 204); bubbleCtx.lineTo(256, 244); bubbleCtx.lineTo(280, 204); bubbleCtx.closePath();
    bubbleCtx.fillStyle = 'rgba(17,24,39,0.92)'; bubbleCtx.fill();
    bubbleCtx.strokeStyle = '#e8be6b'; bubbleCtx.lineWidth = 5; bubbleCtx.stroke();
    bubbleCtx.fillStyle = '#fef3c7'; bubbleCtx.font = 'bold 34px "Microsoft YaHei", sans-serif'; bubbleCtx.textAlign = 'center'; bubbleCtx.textBaseline = 'middle';
    const chars = Array.from(text || '');
    const lines = []; let cur = '';
    for (const ch of chars) { if ((cur + ch).length > 12) { lines.push(cur); cur = ch; } else cur += ch; }
    if (cur) lines.push(cur);
    const shown = lines.slice(0, 3);
    shown.forEach((ln, i) => bubbleCtx.fillText(ln, 256, 104 + (i - (shown.length - 1) / 2) * 46));
    bubbleTex.needsUpdate = true;
  };

  // ---- 3D 高利贷商人「金链陈」（站在店门左侧）----
  const loanSharkGrp = new THREE.Group();
  const loanCoatMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.62, metalness: 0.12 });
  const loanBody = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.92, 2.4, 20), loanCoatMat); loanBody.position.y = 1.4; loanSharkGrp.add(loanBody);
  const loanShoulder = new THREE.Mesh(new THREE.SphereGeometry(0.74, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), loanCoatMat); loanShoulder.scale.set(1.04, 0.42, 0.86); loanShoulder.position.y = 2.56; loanSharkGrp.add(loanShoulder);
  const loanHead = new THREE.Mesh(new THREE.SphereGeometry(0.52, 22, 18), custSkinMat); loanHead.position.y = 3.32; loanSharkGrp.add(loanHead);
  const loanHat = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.42, 18), loanCoatMat); loanHat.position.y = 3.86; loanSharkGrp.add(loanHat);
  const loanBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.86, 0.08, 24), loanCoatMat); loanBrim.position.y = 3.66; loanSharkGrp.add(loanBrim);
  for (const sx of [-0.17, 0.17]) {
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.06), new THREE.MeshBasicMaterial({ color: 0x0f172a }));
    lens.position.set(sx, 3.36, 0.47); loanSharkGrp.add(lens);
  }
  const loanChain = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.075, 10, 30), new THREE.MeshStandardMaterial({ color: 0xf5c542, metalness: 0.95, roughness: 0.2, emissive: 0x5a3d05, emissiveIntensity: 0.35 }));
  loanChain.position.set(0, 2.64, 0.66); loanChain.rotation.x = 0.28; loanSharkGrp.add(loanChain);
  const loanPendant = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.08), loanChain.material); loanPendant.position.set(0, 2.16, 0.76); loanPendant.rotation.z = Math.PI / 4; loanSharkGrp.add(loanPendant);
  const loanArmL = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.72, 6, 12), loanCoatMat); loanArmL.position.set(-0.86, 1.82, 0.12); loanArmL.rotation.z = -0.28; loanSharkGrp.add(loanArmL);
  const loanArmR = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.72, 6, 12), loanCoatMat); loanArmR.position.set(0.86, 1.82, 0.12); loanArmR.rotation.z = 0.28; loanSharkGrp.add(loanArmR);
  const loanLabel = makeToolLabel('金链陈 · 放贷'); loanLabel.position.set(0, 4.55, 0); loanLabel.scale.set(2.5, 0.7, 1); loanSharkGrp.add(loanLabel);
  loanSharkGrp.position.set(-7.6, -1.15, -6.4); loanSharkGrp.rotation.y = 0.35; scene.add(loanSharkGrp);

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

  // ---- 3D 磨损回收与提纯工作台装置（收取残渣 → 熔炼/淘洗/折现 → 999金锭回收） ----
  const recTraysGrp = new THREE.Group();
  recTraysGrp.visible = false;
  scene.add(recTraysGrp);
  const recTrayZ = [-1.35, 0.35, 2.05];
  const recTrayItems = [];
  const recTrayRings = [];
  const trayRimMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.88, roughness: 0.24 });
  const trayDishMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.4, roughness: 0.65 });
  const recAshMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.35, roughness: 0.85, emissive: 0x92400e, emissiveIntensity: 0.08 });
  for (let i = 0; i < 3; i++) {
    const tg = new THREE.Group();
    tg.position.set(-3.55, GROUND, recTrayZ[i]);
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.76, 0.14, 28), trayDishMat);
    dish.position.y = 0.07; tg.add(dish);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.055, 10, 32), trayRimMat);
    rim.rotation.x = Math.PI / 2; rim.position.y = 0.14; tg.add(rim);
    const pileMat = i === 0 ? goldPolishMat : (i === 1 ? goldIngotMat : recAshMat);
    const pileGeo = i === 0
      ? makePileGeo(0.62, 0.42, 6, 20, 101 + i)
      : (i === 1 ? new THREE.ConeGeometry(0.62, 0.38, 24) : makePileGeo(0.60, 0.40, 7, 18, 307 + i));
    const pile = new THREE.Mesh(pileGeo, pileMat);
    pile.position.y = i === 1 ? 0.30 : 0.12;
    tg.add(pile);
    const glowRingMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
    const glowRing = new THREE.Mesh(new THREE.RingGeometry(0.92, 1.08, 32), glowRingMat);
    glowRing.rotation.x = -Math.PI / 2; glowRing.position.y = 0.03;
    tg.add(glowRing);
    recTraysGrp.add(tg);
    recTrayItems.push(pile);
    recTrayRings.push({ mesh: glowRing, mat: glowRingMat });
  }

  // 3D 收料聚料铜斗（步骤1收集时的中心聚料盘）
  const recCollectBowl = new THREE.Group();
  const rcbOuter = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.05, 0.72, 32, 1, true), brassMat);
  rcbOuter.position.y = 0.36; recCollectBowl.add(rcbOuter);
  const rcbBase = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.10, 32), slateMat);
  rcbBase.position.y = 0.05; recCollectBowl.add(rcbBase);
  const rcbPile = new THREE.Mesh(makePileGeo(1.18, 0.68, 8, 28, 777), scrapMat);
  rcbPile.position.y = 0.10; recCollectBowl.add(rcbPile);
  recCollectBowl.position.set(0.35, GROUND, 0.35);
  recCollectBowl.visible = false;
  scene.add(recCollectBowl);

  // 3D 扫金软毛刷（步骤1交互工具）
  const sweepBrush = new THREE.Group();
  const sbHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.5, 12), woodOakMat);
  sbHandle.position.set(0.65, 1.55, 0); sbHandle.rotation.z = -0.45; sweepBrush.add(sbHandle);
  const sbFerrule = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.12, 0.35, 14), brassMat);
  sbFerrule.position.set(0.12, 0.48, 0); sbFerrule.rotation.z = -0.45; sweepBrush.add(sbFerrule);
  const sbBristle = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.22, 0.42, 16), new THREE.MeshStandardMaterial({ color: 0xf6d48a, roughness: 0.9 }));
  sbBristle.position.set(-0.02, 0.18, 0); sbBristle.rotation.z = -0.45; sweepBrush.add(sbBristle);
  sweepBrush.visible = false;
  scene.add(sweepBrush);

  // 3D 熔炼浮渣（refine 模式 crucible 顶部黑渣）+ 迷你金锭模槽 & 成品 999 金条
  const recDrossGrp = new THREE.Group();
  const recDrossPieces = [];
  for (let i = 0; i < 6; i++) {
    const dp = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), recAshMat);
    const a = (i / 6) * Math.PI * 2;
    dp.position.set(Math.cos(a) * 0.62, 0.34, Math.sin(a) * 0.62);
    recDrossGrp.add(dp); recDrossPieces.push(dp);
  }
  recDrossGrp.visible = false;
  crucible.add(recDrossGrp);

  const recMoldGrp = new THREE.Group();
  const rmBase = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.44, 1.5), moldMat);
  rmBase.position.y = 0.22; recMoldGrp.add(rmBase);
  const rmCav = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.24, 0.96), new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 }));
  rmCav.position.y = 0.38; recMoldGrp.add(rmCav);
  const rmPool = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.20, 0.84), meltPoolMat.clone());
  rmPool.position.y = 0.42; rmPool.visible = false; recMoldGrp.add(rmPool);
  recMoldGrp.position.set(0.7, GROUND, 3.0);
  recMoldGrp.visible = false;
  scene.add(recMoldGrp);

  // 成品 999 足金小金条（浇注冷却后浮起旋转展示）
  const recIngotGrp = new THREE.Group();
  const ingotGeo = new THREE.CylinderGeometry(0.45, 0.56, 0.32, 4);
  ingotGeo.rotateY(Math.PI / 4);
  ingotGeo.scale(1.65, 1.0, 0.88);
  const ingotBar = new THREE.Mesh(ingotGeo, goldPolishMat);
  recIngotGrp.add(ingotBar);
  const stampCv = document.createElement('canvas'); stampCv.width = 128; stampCv.height = 64;
  const stx = stampCv.getContext('2d');
  stx.fillStyle = '#f4c45c'; stx.fillRect(0, 0, 128, 64);
  stx.strokeStyle = '#92400e'; stx.lineWidth = 4; stx.strokeRect(4, 4, 120, 56);
  stx.fillStyle = '#78350f'; stx.font = 'bold 28px sans-serif'; stx.textAlign = 'center'; stx.textBaseline = 'middle';
  stx.fillText('AU 999', 64, 33);
  const stampTex = new THREE.CanvasTexture(stampCv); stampTex.colorSpace = THREE.SRGBColorSpace;
  const ingotLabel = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.44), new THREE.MeshBasicMaterial({ map: stampTex }));
  ingotLabel.rotation.x = -Math.PI / 2; ingotLabel.position.y = 0.165;
  recIngotGrp.add(ingotLabel);
  recIngotGrp.position.set(0.7, GROUND + 0.55, 3.0);
  recIngotGrp.visible = false;
  // 1g 金豆豆成品（圆形小金豆，不是金条）
  const recBeanPool = [];
  const beanGeo2 = new THREE.SphereGeometry(0.36, 24, 18);
  for (let i = 0; i < 6; i++) {
    const bm = new THREE.Mesh(beanGeo2, goldPolishMat);
    bm.scale.set(0.95, 0.80, 0.90); bm.visible = false; recIngotGrp.add(bm); recBeanPool.push(bm);
  }
  scene.add(recIngotGrp);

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
  // 统一按 sRGB 设置颜色，避免 setRGB 误把数值当线性色导致颜色发白发粉
  const setSRGB = (c, r, g, b) => {
    if (THREE.SRGBColorSpace) c.setRGB(r, g, b, THREE.SRGBColorSpace); else c.setRGB(r, g, b);
  };
  let meanH = 1, Lcur = L, Wcur = BASE_W, curShape = 'ring';

  const _va = new THREE.Vector3(), _vb = new THREE.Vector3(), _vn = new THREE.Vector3();
  const _contact = new THREE.Vector3(), _projVec = new THREE.Vector3(), _localVec = new THREE.Vector3();
  const _lookPos = new THREE.Vector3(), _camDesired = new THREE.Vector3(), _lookDesired = new THREE.Vector3(), _lookTarget = new THREE.Vector3(0, 1.5, -2.5);
  const _sparkTarget = new THREE.Vector3();

  // 品类专属精细五金配件（吊坠瓜子扣+外边框、耳钉四爪+蝴蝶耳堵、耳环耳钩+水滴坠、戒指八角戒托）
  const pendantBail = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.046, 12, 28), goldPolishMat);
  pendantBail.visible = false; workGroup.add(pendantBail);

  const pendantHalo = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.08, 8), goldPolishMat);
  pendantHalo.rotation.x = -Math.PI / 2;
  pendantHalo.visible = false; workGroup.add(pendantHalo);

  const ringMount = new THREE.Group();
  const rmBezel = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.15, 8), goldPolishMat);
  rmBezel.position.y = 0.07; ringMount.add(rmBezel);
  const rmGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), goldPolishMat);
  rmGem.scale.set(1.05, 0.62, 1.05); rmGem.position.y = 0.18; ringMount.add(rmGem);
  ringMount.visible = false; workGroup.add(ringMount);

  const studPost = new THREE.Group();
  const studPin = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.56, 12), goldPolishMat);
  studPin.position.y = -0.30; studPost.add(studPin);
  const studClutch = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.06, 16), goldPolishMat);
  studClutch.position.y = -0.38; studPost.add(studClutch);
  const studProngs = [];
  for (let p = 0; p < 4; p++) {
    const pr = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), goldPolishMat);
    studPost.add(pr); studProngs.push(pr);
  }
  studPost.visible = false; workGroup.add(studPost);

  const earringWire = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.034, 10, 24, Math.PI * 1.15), goldPolishMat);
  earringWire.visible = false; workGroup.add(earringWire);
  const earringDrop = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 1), goldPolishMat);
  earringDrop.scale.set(0.76, 1.38, 0.76);
  earringDrop.visible = false; workGroup.add(earringDrop);

  function syncWork(bendP, craftRef) {
    const cr = craftRef || craft;
    const h = cr.h, temp = cr.temp, rough = cr.rough, burned = cr.burned;
    const egMap = cr.engraveMap, egMask = cr.engraveMask;
    const egDepthScale = (CFG.engrave && CFG.engrave.DEPTH) ? CFG.engrave.DEPTH : 0.068;
    const cat = cr.catMeta ? cr.catMeta() : { id: 'bangle', shape: 'ring', lengthScale: 1, widthScale: 1, thickScale: 1 };
    const shape = cat.shape || 'ring';
    curShape = shape;
    const wScale = (cr.spec && cr.spec.widthScale) ? cr.spec.widthScale : 1.0;
    const lScale = cat.lengthScale || 1.0;
    const tScale = cat.thickScale || 1.0;
    const Lcat = L * lScale;
    Wcur = BASE_W * (cat.widthScale || 1.0) * wScale;
    const Hcat = H0 * tScale;
    const targetH = 1 - ((cr.spec && cr.spec.targetReduce) ? cr.spec.targetReduce : CFG.hammer.TARGET_REDUCE);

    let sum = 0; for (let k = 0; k < N; k++) sum += h[k];
    meanH = sum / N; cr.meanH = meanH; Lcur = Lcat / meanH;
    const p = bendP;

    if (shape === 'stud' || shape === 'plaque') {
      // 平面塑形：耳钉呈四叶圆润枕面 + 微拱凸面；吊坠呈八角盾牌/圆牌浮雕
      for (let i = 0; i < NX; i++) {
        const u = i / (NX - 1);
        const nu = (u - 0.5) * 2;
        for (let j = 0; j < NZ; j++) {
          const v = j / (NZ - 1) - 0.5;
          const nv = v * 2;
          const k = i * NZ + j;
          const th = (meanH * 0.72 + h[k] * 0.28) * Hcat;
          const eg = egMap ? egMap[k] * egDepthScale : 0;
          const rad2 = nu * nu + nv * nv;
          let squeeze = 1;
          let dome = 0;
          if (shape === 'stud') {
            const ang = Math.atan2(nv, nu);
            const petal = 1 + 0.08 * Math.cos(4 * ang);
            squeeze = 1 - p * 0.24 * Math.pow(Math.min(1.4, Math.hypot(nu, nv)) / 1.4, 2) + p * 0.06 * (petal - 1);
            dome = p * 0.22 * Math.max(0, 1 - rad2 * 0.55);
          } else {
            squeeze = 1 - p * 0.22 * Math.pow(Math.abs(nu), 2.2) * Math.pow(Math.abs(nv), 2.2);
            dome = p * 0.13 * Math.max(0, 1 - rad2 * 0.48);
          }
          const edgeBevel = 1 - p * 0.35 * Math.pow(Math.max(Math.abs(nu), Math.abs(nv)), 4);
          const bx = nu * 0.5 * Lcur * squeeze;
          const bz = nv * 0.5 * Wcur * squeeze;
          const outerY = Math.max(0.02, th * edgeBevel + dome - eg);
          posArr[k * 3] = bx; posArr[k * 3 + 1] = outerY; posArr[k * 3 + 2] = bz;
          posArr[(N + k) * 3] = bx; posArr[(N + k) * 3 + 1] = 0; posArr[(N + k) * 3 + 2] = bz;
        }
      }
      pendantBail.visible = shape === 'plaque' && p > 0.72;
      pendantHalo.visible = shape === 'plaque' && p > 0.72;
      if (pendantBail.visible) {
        pendantBail.position.set(0, Hcat * 0.52, -Wcur * 0.48);
        pendantBail.rotation.set(0, Math.PI / 2, 0);
        pendantHalo.position.set(0, Hcat * 0.62, 0);
        pendantHalo.scale.set(Lcur * 0.48, Wcur * 0.48, 1);
      }
      studPost.visible = shape === 'stud' && p > 0.72;
      if (studPost.visible) {
        for (let pr = 0; pr < 4; pr++) {
          const pa = (pr / 4) * Math.PI * 2 + Math.PI / 4;
          studProngs[pr].position.set(Math.cos(pa) * Lcur * 0.36, Hcat * 0.95, Math.sin(pa) * Wcur * 0.36);
        }
      }
      ringMount.visible = false;
      earringWire.visible = false;
      earringDrop.visible = false;
    } else {
      // 环状弯折：手镯/戒指 360° 全闭圆；耳环 305° 流光 C 圈带锥度
      const maxArc = shape === 'hoop' ? Math.PI * 1.70 : Math.PI * 2;
      const A = Math.max(0.0001, p * maxArc);
      const R = Lcur / A;
      const czOff = R * (1 - p);
      const yBase = p * Wcur / 2;
      const closed = shape === 'ring' && p >= 0.999;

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
        const hoopTaper = shape === 'hoop' ? (1 + p * (0.28 - 0.68 * Math.pow(Math.abs(u - 0.5) * 2, 1.8))) : 1;
        for (let j = 0; j < NZ; j++) {
          const v = j / (NZ - 1) - 0.5;
          const k = i * NZ + j;
          const th = (meanH * 0.72 + h[k] * 0.28) * Hcat * hoopTaper;
          const eg = egMap ? egMap[k] * egDepthScale : 0;
          const outerOff = Math.max(0.03, th * (1 - 0.5 * p) - eg);
          const innerOff = Math.max(0.02, th * 0.5 * p);
          const wRow = Wcur * (shape === 'hoop' ? (0.62 + 0.38 * hoopTaper) : 1);
          const bx = cx + wx * v * wRow, by = yBase + wy * v * wRow, bz = cz + wz * v * wRow;
          posArr[k * 3] = bx + tx * outerOff; posArr[k * 3 + 1] = by + ty * outerOff; posArr[k * 3 + 2] = bz + tz * outerOff;
          posArr[(N + k) * 3] = bx - tx * innerOff; posArr[(N + k) * 3 + 1] = by - ty * innerOff; posArr[(N + k) * 3 + 2] = bz - tz * innerOff;
        }
      }
      pendantBail.visible = false;
      pendantHalo.visible = false;
      studPost.visible = false;
      ringMount.visible = cat.id === 'ring' && p > 0.72;
      if (ringMount.visible) {
        ringMount.position.set(0, yBase, czOff - R - Hcat * 0.44);
        ringMount.rotation.set(-Math.PI / 2, 0, 0);
      }
      earringWire.visible = shape === 'hoop' && p > 0.72;
      earringDrop.visible = shape === 'hoop' && p > 0.72;
      if (earringWire.visible) {
        earringWire.position.set(0, yBase, czOff + R * 0.88);
        earringWire.rotation.set(Math.PI / 2, 0, -Math.PI * 0.08);
        earringDrop.position.set(0, yBase, czOff - R - Hcat * 0.52 - 0.14);
        earringDrop.rotation.set(Math.PI / 2, 0, 0);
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

  // ---- 抛光芯棒与卷圆成型压棒 ----
  const mandrel = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.95, 4.4, 32), chromeMat);
  mandrel.position.y = 2.1; mandrel.visible = false; workGroup.add(mandrel);
  const bendToolGrp = new THREE.Group();
  const btHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 2.2, 16), woodOakMat);
  btHandle.position.set(0.55, 1.35, 0); btHandle.rotation.z = -0.45; bendToolGrp.add(btHandle);
  const btCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.35, 16), brassMat);
  btCollar.position.set(0.12, 0.42, 0); btCollar.rotation.z = -0.45; bendToolGrp.add(btCollar);
  const btRoller = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.32, 20), chromeMat);
  btRoller.position.set(0, 0.16, 0); btRoller.rotation.x = Math.PI / 2; bendToolGrp.add(btRoller);
  bendToolGrp.visible = false; scene.add(bendToolGrp);

  // ---- 精美天鹅绒首饰礼盒（成品鉴赏与交付，平展陈列无遮挡）----
  const giftBox = new THREE.Group();
  const boxOuterMat = new THREE.MeshStandardMaterial({ color: 0x22303e, roughness: 0.44, metalness: 0.16 });
  const boxVelvetMat = new THREE.MeshStandardMaterial({ color: 0xf7f2e8, roughness: 0.90 });
  const boxBase = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.56, 3.8), boxOuterMat);
  boxBase.position.y = 0.28; giftBox.add(boxBase);
  const boxRim = new THREE.Mesh(new THREE.BoxGeometry(4.26, 0.08, 3.86), brassMat);
  boxRim.position.y = 0.55; giftBox.add(boxRim);
  const boxPad = new THREE.Mesh(new THREE.BoxGeometry(3.65, 0.14, 3.25), boxVelvetMat);
  boxPad.position.y = 0.62; giftBox.add(boxPad);
  const boxLid = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.18, 2.5), boxOuterMat);
  boxLid.position.set(0, 0.96, -2.55); boxLid.rotation.x = -2.18; giftBox.add(boxLid);
  const boxLidTrim = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.05, 2.1), brassMat);
  boxLidTrim.position.set(0, 1.00, -2.50); boxLidTrim.rotation.x = -2.18; giftBox.add(boxLidTrim);
  const boxClasp = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.16, 0.14), brassMat);
  boxClasp.position.set(0, 0.52, 1.93); giftBox.add(boxClasp);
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
  const torchTankMat = new THREE.MeshStandardMaterial({ color: 0x2f3a48, roughness: 0.42, metalness: 0.7 });
  const torchTank = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 1.8, 20), torchTankMat);
  const tankPos = { x: 0.95, y: 1.32 };
  torchTank.position.set(tankPos.x, tankPos.y, 0); torchTank.rotation.z = -1.12; torch.add(torchTank);
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.16, 1.35, 14), brassMat);
  nozzle.position.set(0.12, 0.9, 0); nozzle.rotation.z = -0.18; torch.add(nozzle);
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.30, 1.35, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.8, blending: THREE.NormalBlending, depthWrite: false }));
  flame.rotation.x = Math.PI; flame.position.y = -0.44; torch.add(flame);
  const flameCore = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.78, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.9, blending: THREE.NormalBlending, depthWrite: false }));
  flameCore.rotation.x = Math.PI; flameCore.position.y = -0.24; torch.add(flameCore);
  const torchLight = new THREE.PointLight(0x60a5fa, 0, 12, 2); torchLight.position.y = -0.4; torch.add(torchLight);
  torch.scale.setScalar(0.62);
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
  rotaryPen.scale.setScalar(0.62);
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
  engravePen.scale.setScalar(0.62);
  engravePen.visible = false; scene.add(engravePen);

  // ---- 独立 3D 工具间：墙面洞洞板 + 5 件工具（tools 模式专用镜头） ----
  const toolWallGrp = new THREE.Group();
  const pegboard = new THREE.Mesh(new THREE.BoxGeometry(15, 5.6, 0.3), new THREE.MeshStandardMaterial({ color: 0x3b4a5a, roughness: 0.62, metalness: 0.28 }));
  pegboard.position.set(0, 5.0, -10.7); toolWallGrp.add(pegboard);
  const pegFrame = new THREE.Mesh(new THREE.BoxGeometry(15.6, 6.2, 0.16), new THREE.MeshStandardMaterial({ color: 0xc78d24, roughness: 0.35, metalness: 0.85 }));
  pegFrame.position.set(0, 5.0, -10.86); toolWallGrp.add(pegFrame);
  const toolWallLight = new THREE.PointLight(0xffe9b8, 26, 22, 2); toolWallLight.position.set(0, 6.2, -7.6); toolWallGrp.add(toolWallLight);
  const toolWallItems = [];
  function makeToolLabel(text) {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 72; const g = cv.getContext('2d');
    g.fillStyle = 'rgba(15,23,42,0.92)'; g.fillRect(0, 0, 256, 72);
    g.strokeStyle = '#e8be6b'; g.lineWidth = 4; g.strokeRect(3, 3, 250, 66);
    g.fillStyle = '#fef3c7'; g.font = 'bold 34px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, 128, 38);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    sp.scale.set(2.3, 0.65, 1); return sp;
  }
  const toolDefs = [
    { id: 'torch', name: '微火喷枪', make: (g) => {
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 1.7, 18), new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.32, metalness: 0.65 })); tank.position.set(-0.3, 0, 0); tank.rotation.z = -0.7; g.add(tank);
        const nz = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 1.2, 14), brassMat); nz.position.set(0.45, -0.35, 0); nz.rotation.z = 2.3; g.add(nz);
        const fl = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.7, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })); fl.position.set(0.95, -0.82, 0); fl.rotation.z = 2.3; g.add(fl);
      } },
    { id: 'hammer', name: '平衡锻锤', make: (g) => {
        const h = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 2.2, 14), new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.55 })); h.position.set(0, -0.35, 0); g.add(h);
        const headT = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.62, 0.62), new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9, roughness: 0.28 })); headT.position.set(0, 0.95, 0); g.add(headT);
      } },
    { id: 'mandrel', name: '卷圆芯棒', make: (g) => {
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.16, 2.4, 20), brassMat); rod.rotation.z = 0.5; g.add(rod);
        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.42, 18, 12), chromeMat); tip.position.set(-0.74, 0.9, 0); g.add(tip);
      } },
    { id: 'engravePen', name: '微雕电刻笔', make: (g) => {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.16, 2.0, 18), new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.3, metalness: 0.55 })); b.rotation.z = 0.35; g.add(b);
        const rg = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.22, 16), brassMat); rg.position.set(-0.42, -0.42, 0); rg.rotation.z = 0.35; g.add(rg);
        const bit = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.5, 12), chromeMat); bit.position.set(-0.72, -0.75, 0); bit.rotation.z = 0.35; g.add(bit);
      } },
    { id: 'rotaryPen', name: '旋转抛光笔', make: (g) => {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.2, 2.0, 18), new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.35, metalness: 0.4 })); b.rotation.z = 0.35; g.add(b);
        const buf = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.34, 0.46, 22), new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.9 })); buf.position.set(-0.78, -0.82, 0); buf.rotation.z = 0.35; g.add(buf);
      } }
  ];
  const toolWallXs = [-6, -3, 0, 3, 6];
  toolDefs.forEach((td, i) => {
    const holder = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.14, 30), new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.5, metalness: 0.6 }));
    holder.rotation.x = Math.PI / 2; holder.position.set(toolWallXs[i], 5.35, -10.5); toolWallGrp.add(holder);
    const glowRing = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.08, 10, 36), new THREE.MeshBasicMaterial({ color: 0xe8be6b, transparent: true, opacity: 0.65 }));
    glowRing.position.set(toolWallXs[i], 5.35, -10.38); toolWallGrp.add(glowRing);
    const g = new THREE.Group(); td.make(g);
    g.position.set(toolWallXs[i], 5.35, -10.2); toolWallGrp.add(g);
    const label = makeToolLabel(td.name); label.position.set(toolWallXs[i], 3.55, -10.35); toolWallGrp.add(label);
    toolWallItems.push({ id: td.id, name: td.name, grp: g, ring: glowRing, holder, label, baseY: 5.35, worldX: toolWallXs[i], worldY: 5.35, worldZ: -10.2, phase: i * 1.3 });
  });
  // 竖屏手机：把 5 件工具重排成 3+2 两行并收窄洞洞板，避免横排被屏幕裁掉
  function applyToolWallLayout() {
    const narrow = (camera.aspect || 1) < 0.78;
    if (narrow) {
      pegboard.scale.set(0.5, 1.38, 1); pegboard.position.y = 4.7;
      pegFrame.scale.set(0.5, 1.42, 1); pegFrame.position.y = 4.7;
    } else {
      pegboard.scale.set(1, 1, 1); pegboard.position.y = 5.0;
      pegFrame.scale.set(1, 1, 1); pegFrame.position.y = 5.0;
    }
    const xs = narrow ? [-2.42, 0, 2.42, -1.35, 1.35] : toolWallXs;
    const ys = narrow ? [7.05, 7.05, 7.05, 3.4, 3.4] : [5.35, 5.35, 5.35, 5.35, 5.35];
    const lys = narrow ? [5.3, 5.3, 5.3, 1.72, 1.72] : [3.55, 3.55, 3.55, 3.55, 3.55];
    toolWallItems.forEach((it, i) => {
      it.worldX = xs[i]; it.worldY = ys[i]; it.baseY = ys[i];
      it.holder.position.set(xs[i], ys[i], -10.5);
      it.ring.position.set(xs[i], ys[i], -10.38);
      it.grp.position.set(xs[i], ys[i], -10.2);
      it.label.position.set(xs[i], lys[i], -10.35);
      if (narrow) it.label.scale.set(1.86, 0.52, 1); else it.label.scale.set(2.3, 0.65, 1);
    });
  }
  toolWallGrp.visible = false; scene.add(toolWallGrp);

  // ---- 3D 展柜：金条展柜（左）+ 我的首饰展柜（右），均为 6 格玻璃柜 ----
  const showcaseGrp = new THREE.Group();
  const cabGlassMat = new THREE.MeshStandardMaterial({ color: 0xcfe8f5, transparent: true, opacity: 0.22, roughness: 0.08, metalness: 0.1, depthWrite: false });
  const cabFrameMat = new THREE.MeshStandardMaterial({ color: 0x2f3b47, roughness: 0.4, metalness: 0.55 });
  const barShowSlots = [], barBeanSlots = [], jewelShowSlots = [];
  function makeCabinet(side) {
    const cab = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.1, 2.0), woodOakMat); base.position.y = 0.55; cab.add(base);
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.12, 1.8), new THREE.MeshStandardMaterial({ color: 0xf5ead8, roughness: 0.6 })); shelf.position.y = 1.14; cab.add(shelf);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(5.0, 2.6, 1.8), cabGlassMat); glass.position.y = 2.45; cab.add(glass);
    const top = new THREE.Mesh(new THREE.BoxGeometry(5.3, 0.22, 2.05), cabFrameMat); top.position.y = 3.86; cab.add(top);
    for (const dx of [-2.5, 2.5]) for (const dz of [-0.86, 0.86]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.6, 0.16), cabFrameMat); post.position.set(dx, 2.45, dz); cab.add(post);
    }
    const lamp = new THREE.PointLight(side < 0 ? 0xfff0c2 : 0xffe4ec, 14, 9, 2); lamp.position.set(0, 3.55, 0.2); cab.add(lamp);
    const label = makeToolLabel(side < 0 ? '金条展柜' : '我的首饰展柜'); label.position.set(0, 4.45, 0.3); label.scale.set(2.6, 0.72, 1); cab.add(label);
    return cab;
  }
  const barCab = makeCabinet(-1); barCab.position.set(-7.6, GROUND, -7.8); barCab.rotation.y = 0.36; showcaseGrp.add(barCab);
  const jewelCab = makeCabinet(1); jewelCab.position.set(7.6, GROUND, -7.8); jewelCab.rotation.y = -0.36; showcaseGrp.add(jewelCab);
  for (let i = 0; i < 6; i++) {
    const col = i % 3, row = Math.floor(i / 3);
    const lx = (col - 1) * 1.5, lz = (row - 0.5) * 0.72;
    const barMesh = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.34, 0.42), goldIngotMat);
    barMesh.position.set(lx, 1.36, lz); barMesh.rotation.y = 0.22; barMesh.visible = false; barCab.add(barMesh); barShowSlots.push(barMesh);
    // 1g 金豆：圆润小金豆造型，而不是金条
    const beanMesh = new THREE.Mesh(new THREE.SphereGeometry(0.36, 22, 16), goldPolishMat);
    beanMesh.scale.set(1.0, 0.82, 0.9); beanMesh.position.set(lx, 1.56, lz); beanMesh.visible = false; barCab.add(beanMesh); barBeanSlots.push(beanMesh);
    const jType = i % 3;
    let jMesh;
    if (jType === 0) jMesh = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.09, 12, 28), goldPolishMat);
    else if (jType === 1) jMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.2, 20), goldPolishMat);
    else { jMesh = new THREE.Group(); for (let k = 0; k < 2; k++) { const e = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.07, 10, 24), goldPolishMat); e.position.set(k * 0.5 - 0.25, 0, 0); jMesh.add(e); } }
    jMesh.position.set(lx, 1.52, lz); jMesh.visible = false; jewelCab.add(jMesh); jewelShowSlots.push(jMesh);
  }
  // 展示底座小转台 + 可读标签光
  const boutiqueGlow = new THREE.PointLight(0xffd166, 0, 16, 2); boutiqueGlow.position.set(0, 6.5, -9.2); showcaseGrp.add(boutiqueGlow);
  showcaseGrp.visible = true; scene.add(showcaseGrp);

  const dayBg = new THREE.Color(0xeae4da), nightBg = new THREE.Color(0x36414e);
  const _bgTmp = new THREE.Color();
  let celebrateT = 0;
  const celebrateLight = new THREE.PointLight(0xffd166, 0, 18, 2); celebrateLight.position.set(0, GROUND + 1.6, 0.4); scene.add(celebrateLight);

  // ---- 相机运镜 ----
  let Wc = 1, Hc = 1, portrait = false, baseDist = 14;
  let camInit = false, shakeAmt = 0, bounceT = 0;

  function applyShopLayout() {
    const asp = camera.aspect || 1;
    if (asp < 0.78) {
      const cabScale = Math.max(0.68, Math.min(0.80, asp / 0.64));
      const cabX = Math.max(3.55, Math.min(4.45, asp * 7.8));
      barCab.position.set(-cabX, GROUND, -8.5);
      jewelCab.position.set(cabX, GROUND, -8.5);
      barCab.scale.setScalar(cabScale);
      jewelCab.scale.setScalar(cabScale);
      loanSharkGrp.position.x = -cabX + 0.65;
      loanSharkGrp.position.z = -6.7;
      loanSharkGrp.scale.setScalar(0.88);
      decorShelfGrp.position.set(-4.8, GROUND - 0.1, -3.1);
      decorShelfGrp.scale.setScalar(0.76);
    } else if (asp < 1.18) {
      barCab.position.set(-5.7, GROUND, -8.0);
      jewelCab.position.set(5.7, GROUND, -8.0);
      barCab.scale.setScalar(0.88);
      jewelCab.scale.setScalar(0.88);
      loanSharkGrp.position.x = -5.1;
      loanSharkGrp.position.z = -6.4;
      loanSharkGrp.scale.setScalar(0.94);
      decorShelfGrp.position.set(-6.0, GROUND - 0.1, -2.9);
      decorShelfGrp.scale.setScalar(0.88);
    } else {
      barCab.position.set(-7.6, GROUND, -7.8);
      jewelCab.position.set(7.6, GROUND, -7.8);
      barCab.scale.setScalar(0.96);
      jewelCab.scale.setScalar(0.96);
      loanSharkGrp.position.x = -6.6;
      loanSharkGrp.position.z = -6.4;
      loanSharkGrp.scale.setScalar(1.0);
      decorShelfGrp.position.set(-6.8, GROUND - 0.1, -2.9);
      decorShelfGrp.scale.setScalar(1.0);
    }
  }

  function computeBaseDist() {
    const vFov = camera.fov * Math.PI / 180, hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
    const ringDiam = 2 * (Lcur / (Math.PI * 1.9));
    const span = (curShape === 'stud' || curShape === 'plaque')
      ? Math.max(1.55, Math.max(Lcur, Wcur) * 1.18 + 0.55)
      : Math.max(1.85, Math.max(Lcur * 0.85, ringDiam + 1.25));
    const needH = portrait ? Math.max(3.6, span * 1.12) : span * 1.40;
    const needV = portrait ? span * 1.28 : Math.max(4.0, span * 1.05);
    baseDist = Math.max((needH / 2) / Math.tan(hFov / 2), (needV / 2) / Math.tan(vFov / 2)) + 1.25;
  }

  function resize() {
    Wc = container.clientWidth || 1; Hc = container.clientHeight || 1;
    renderer.setSize(Wc, Hc, false); renderer.domElement.style.width = Wc + 'px'; renderer.domElement.style.height = Hc + 'px';
    camera.aspect = Wc / Hc; portrait = camera.aspect < 0.95;
    camera.fov = portrait ? 54 : 42;
    applyShopLayout();
    applyToolWallLayout();
    if (prevMode !== 'result' && prevMode !== 'done') workGroup.rotation.y = portrait ? Math.PI / 2 : 0;
    computeBaseDist();
    if (!camInit) {
      camera.position.set(0.6, 6.6, 13.8);
      camera.lookAt(_lookTarget);
      camInit = true;
    }
    camera.updateProjectionMatrix();
  }

  function updateCamera(dt, md, stage, recArg) {
    computeBaseDist();
    const d = baseDist;
    const asp = camera.aspect || 1;
    if (md === 'tools') {
      if (asp < 0.78) {
        _camDesired.set(0, 5.1, 7.9);
        _lookDesired.set(0, 4.7, -10.4);
      } else {
        _camDesired.set(0, portrait ? 6.2 : 5.6, portrait ? 16.4 : 13.8);
        _lookDesired.set(0, 4.4, -9.5);
      }
    } else if (md === 'shop' || md === 'order') {
      if (asp < 0.78) {
        const pullZ = asp < 0.52 ? 20.6 : 18.6;
        _camDesired.set(0.0, 8.8, pullZ);
        _lookDesired.set(0.0, 0.75, -5.6);
      } else if (asp < 1.18) {
        _camDesired.set(0.2, 7.6, 16.2);
        _lookDesired.set(0.3, 1.5, -5.6);
      } else {
        _camDesired.set(0.9, 6.3, 13.6);
        _lookDesired.set(0.9, 2.0, -5.2);
      }
    } else if (md === 'recovery') {
      const rs = recArg ? recArg.stage : 'collect';
      if (rs === 'collect' || rs === 'empty') {
        if (portrait) {
          _camDesired.set(-1.4, 9.8, 12.2);
          _lookDesired.set(-1.35, 0.95, 0.55);
        } else {
          _camDesired.set(-1.4, 7.6, 8.6);
          _lookDesired.set(-1.4, 0.6, 0.5);
        }
      } else if (rs === 'recover') {
        _camDesired.set(0.5, 5.2, 7.4);
        _lookDesired.set(0.5, 0.8, 2.0);
      } else if (recArg && recArg.method === 'refine') {
        _camDesired.set(-0.8, 7.0, 8.8);
        _lookDesired.set(0.2, 0.8, 1.4);
      } else {
        _camDesired.set(0.2, 6.8, 7.6);
        _lookDesired.set(0.2, 0.6, 0.45);
      }
    } else if (md === 'result' || md === 'done') {
      if (portrait) {
        const dr = Math.max(d, 7.2);
        _camDesired.set(-3.4, dr * 0.56, dr * 0.88);
        _lookDesired.set(-4.2, -0.55, 2.45);
      } else {
        const dr = Math.max(d, 6.2);
        _camDesired.set(-1.3, dr * 0.48, dr * 0.84);
        _lookDesired.set(-2.2, 0.65, 2.1);
      }
    } else if (stage === 'melt') {
      // 熔金镜头：至少保持 12.5 单位距离，避免小件（戒指）时镜头怼进坩埚
      const dm = Math.max(d, portrait ? 14.5 : 12.5);
      if (portrait) {
        _camDesired.set(-1.0, dm * 0.80, dm * 0.76);
        _lookDesired.set(-1.2, 0.55, 1.5);
      } else {
        _camDesired.set(-1.2, dm * 0.78, dm * 0.84);
        _lookDesired.set(-1.1, 0.55, 1.5);
      }
    } else if (stage === 'hammer') {
      _camDesired.set(0, d * 0.60, d * 0.74);
      _lookDesired.set(0, 0.35, 0.3);
    } else if (stage === 'bend') {
      const db = Math.max(4.0, Math.min(d * 0.62, 7.5));
      _camDesired.set(0, db * 0.86, db * 0.60);
      _lookDesired.set(0, 0.22, 0);
    } else if (stage === 'engrave') {
      // 精雕镜头：留足距离并抬高注视点，避免吊坠/耳钉等平面件顶到 HUD、被画面裁切
      const de = Math.max(portrait ? 9.2 : 7.8, Math.min(d * 0.85, 10.5));
      _camDesired.set(0.9, de * 0.62, de * 0.70);
      _lookDesired.set(0, portrait ? 1.05 : 0.95, 0);
    } else if (stage === 'polish') {
      const dp = Math.max(portrait ? 9.2 : 7.8, Math.min(d * 0.85, 10.5));
      _camDesired.set(0.9, dp * 0.62, dp * 0.70);
      _lookDesired.set(0, portrait ? 1.05 : 0.95, 0);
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
  // 墙面工具间（tools 模式独立 3D 界面）与 3D 金条/首饰展柜（位于画面底部前方，见后文创建）
  const projectToScreen = (x, y, z) => {
    _projVec.set(x, y, z).project(camera);
    const w = container.clientWidth || 1, h = container.clientHeight || 1;
    return { x: (_projVec.x * 0.5 + 0.5) * w, y: (-_projVec.y * 0.5 + 0.5) * h };
  };

  function pick(cx, cy, stage, modeArg, recMethod, recStage) {
    const rect = renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const lx = cx - rect.left, ly = cy - rect.top;
    if (modeArg === 'tools') {
      ndc.x = (lx / rect.width) * 2 - 1; ndc.y = -(ly / rect.height) * 2 + 1;
      ray.setFromCamera(ndc, camera);
      for (const it of toolWallItems) {
        if (ray.intersectObject(it.grp, true).length) {
          return { kind: 'tool', id: it.id, u: null, v: null, px: it.worldX, py: it.worldY, pz: it.worldZ };
        }
      }
      let best = null, bestD = Infinity;
      for (const it of toolWallItems) {
        const sp = projectToScreen(it.worldX, it.worldY, it.worldZ);
        const d = Math.hypot(sp.x - lx, sp.y - ly);
        const R = Math.max(46, container.clientWidth * 0.085);
        if (d < R && d < bestD) { bestD = d; best = { kind: 'tool', id: it.id, u: null, v: null, px: it.worldX, py: it.worldY, pz: it.worldZ }; }
      }
      return best;
    }
    if (modeArg === 'shop') {
      const barSp = projectToScreen(barCab.position.x, GROUND + 1.6, barCab.position.z);
      const showSp = projectToScreen(jewelCab.position.x, GROUND + 1.6, jewelCab.position.z);
      const loanSp = projectToScreen(loanSharkGrp.position.x, 1.5, loanSharkGrp.position.z);
      const R = Math.max(42, container.clientWidth * 0.075);
      if (Math.hypot(barSp.x - lx, barSp.y - ly) < R) return { kind: 'bar', u: null, v: null };
      if (Math.hypot(showSp.x - lx, showSp.y - ly) < R) return { kind: 'showcase', u: null, v: null };
      if (Math.hypot(loanSp.x - lx, loanSp.y - ly) < R) return { kind: 'loan', u: null, v: null };
      return null;
    }
    ndc.x = (lx / rect.width) * 2 - 1; ndc.y = -(ly / rect.height) * 2 + 1;
    ray.setFromCamera(ndc, camera);
    if (modeArg === 'recovery') {
      let py = GROUND + 0.28;
      if (recStage === 'collect' || recStage === 'empty' || recStage === 'insufficient') py = GROUND + 0.25;
      else py = GROUND + 1.45;
      pickPlane.constant = -py;
      if (!ray.ray.intersectPlane(pickPlane, hit)) return null;
      let trayIdx = -1;
      for (let i = 0; i < 3; i++) {
        if (Math.hypot(hit.x - (-3.55), hit.z - recTrayZ[i]) <= 1.25) { trayIdx = i; break; }
      }
      if (hit.x < -6.4 || hit.x > 4.2 || hit.z < -3.4 || hit.z > 4.4) return null;
      const u = Math.max(0, Math.min(1, (hit.x + 2.2) / 4.8));
      const v = Math.max(0, Math.min(1, (hit.z + 2.2) / 4.8));
      return { u, v, px: hit.x, py: hit.y, pz: hit.z, trayIdx };
    }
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
      // 严格限制在坩埚范围内，越界不响应（修复火焰/拾取溢出坩埚导致的均匀度异常）
      if (u < 0 || u > 1 || v < 0 || v > 1) return null;
      return { u: Math.min(1, u), v: Math.min(1, v), px: hit.x, py: hit.y, pz: hit.z };
    }
    const u = _localVec.x / Lcur + 0.5, v = _localVec.z / Wcur + 0.5;
    if (u < -0.02 || u > 1.02 || v < -0.05 || v > 1.05) return null;
    return { u: Math.max(0, Math.min(1, u)), v: Math.max(0, Math.min(1, v)), px: hit.x, py: hit.y, pz: hit.z };
  }

  let lastVer = -1, lastCraft = null, strikeT = 0, time = 0, prevMode = 'shop', prevStage = 'melt';
  let ptr = { u: 0.5, v: 0.5, px: 0, py: 0, pz: 0 };
  let castAnimT = -1, quenchAnimT = -1, quenchWaveFired = 0, weldFlash = 0;
  let lastCustCid = null, custApproachT = 1, lastReactSeq = -1, custReactType = null, custReactT = 0;
  let inspectYaw = 0, inspectPitch = 0.35, inspectVelYaw = 0, inspectVelPitch = 0, inspectPauseT = 0;
  let prevReadyStage = '', prevReadyVal = false;
  const toolPos = new THREE.Vector3(); let toolInit = false;
  const _spoutPos = new THREE.Vector3(), _moldTarget = new THREE.Vector3(), _streamVec = new THREE.Vector3(), _upVec = new THREE.Vector3(0, 1, 0);
  const _crucHome = new THREE.Vector3(0, GROUND, 0);
  const ss = (a, b, x) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };

  const canvasEl = renderer.domElement;
  canvasEl.addEventListener('webglcontextlost', (e) => { e.preventDefault(); });

  const api = {
    dom: canvasEl, scene, renderer, camera, resize, pick,
    project(x, y, z) { return projectToScreen(x, y, z); },
    zScale: () => 1,
    setStage() {},
    orbitInspect(dx, dy) {
      inspectYaw += dx * 0.011;
      inspectPitch = Math.max(-0.2, Math.min(1.1, inspectPitch + dy * 0.009));
      inspectVelYaw = Math.max(-2.5, Math.min(2.5, dx * 0.14));
      inspectVelPitch = Math.max(-1.8, Math.min(1.8, dy * 0.10));
      inspectPauseT = 1.8;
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
    celebrate() {
      celebrateT = 1;
      const bx = workGroup.position.x, bz = workGroup.position.z;
      const my = GROUND + 1.0;
      spawnSparks(bx, my, bz, 36, 1.7);
      spawnSparks(bx, my + 0.4, bz, 20, 1.2);
      spawnWave(bx, my, bz, 3.4, 0xffe066);
      spawnWave(bx, my + 0.3, bz, 2.4, 0xfff7c2);
      shakeAmt = Math.min(0.22, shakeAmt + 0.12);
    },
    tick(dt, stage, pointer, craftRef, modeArg, upgradesArg, extraArg) {
      time += dt;
      const md = modeArg || 'work';
      const extra = extraArg || {};
      const shopLike = md === 'shop' || md === 'order';
      const resultLike = md === 'result' || md === 'done';
      const inRec = md === 'recovery';
      const rec = extra.rec || null;
      const hasPtr = pointer && pointer.u != null && (md === 'work' || inRec);
      api.resizeIfNeeded();
      if (craftRef) craftRef.stage = stage;

      const shopState = extra.shopState || {};
      toolWallGrp.visible = md === 'tools';
      pegGrp.visible = md !== 'tools';
      if (md === 'tools') {
        const tf = shopState.toolFly || null;
        for (const it of toolWallItems) {
          it.grp.position.set(it.worldX, it.baseY + Math.sin(time * 2.1 + it.phase) * 0.12, it.worldZ);
          it.grp.rotation.set(0, Math.sin(time * 1.6 + it.phase) * 0.25, 0);
          const sel = shopState.selectedTool === it.id;
          it.grp.scale.setScalar(sel ? 1.16 + Math.sin(time * 7) * 0.07 : 1);
          it.ring.material.opacity = sel ? 0.85 + Math.sin(time * 8) * 0.15 : 0.48;
          if (tf && tf.id === it.id) {
            const f = Math.max(0, Math.min(1, tf.f));
            const ef = f * f * (3 - 2 * f);
            it.grp.position.set(it.worldX * (1 - ef), it.baseY + (4.1 - it.baseY) * ef, it.worldZ + (3.2 - it.worldZ) * ef);
            it.grp.rotation.set(ef * 0.6, ef * Math.PI * 1.5, ef * 0.35);
            it.grp.scale.setScalar(1 + 1.0 * ef);
            it.ring.material.opacity = 1;
          }
        }
        toolWallLight.intensity = 24 + Math.sin(time * 3) * 4;
      }
      showcaseGrp.visible = shopLike;
      for (let i = 0; i < 6; i++) {
        const hasBar = shopLike && i < (shopState.bars || 0);
        const bg = (shopState.barList && shopState.barList[i]) || 5;
        const isBean = bg <= 1;
        barShowSlots[i].visible = hasBar && !isBean;
        if (barShowSlots[i].visible) barShowSlots[i].scale.setScalar(bg >= 10 ? 1.32 : 1);
        barBeanSlots[i].visible = hasBar && isBean;
        if (barBeanSlots[i].visible) barBeanSlots[i].rotation.y = time * 0.8 + i;
        jewelShowSlots[i].visible = shopLike && i < (shopState.showcase || 0);
      }
      if (shopLike) {
        applyShopLayout();
        barCab.rotation.y = (portrait ? 0.28 : 0.36) + Math.sin(time * 0.8) * 0.03;
        jewelCab.rotation.y = (portrait ? -0.28 : -0.36) + Math.sin(time * 0.8 + 1.2) * 0.03;
        for (let i = 0; i < jewelShowSlots.length; i++) {
          if (jewelShowSlots[i].visible) jewelShowSlots[i].rotation.y = Math.sin(time * 1.1 + i * 0.9) * 0.28;
        }
      }
      const nightK = Math.max(0, Math.min(1, shopState.night || 0));
      keyLight.intensity = 1.75 - nightK * 0.95;
      fillLight.intensity = 0.65 - nightK * 0.35;
      rimLight.intensity = 0.55 - nightK * 0.18;
      _bgTmp.copy(dayBg).lerp(nightBg, nightK);
      scene.background.copy(_bgTmp); scene.fog.color.copy(_bgTmp);
      boutiqueGlow.intensity = shopLike && shopState.boutique ? 18 + Math.sin(time * 2.4) * 4 : 0;
      if (celebrateT > 0) { celebrateT = Math.max(0, celebrateT - dt * 0.9); celebrateLight.intensity = celebrateT * 90; }
      else celebrateLight.intensity = 0;

      updateCamera(dt, md, stage, rec);

      coilGrp.visible = inRec && rec && rec.stage === 'smelt' && rec.method === 'refine';
      if (coilGrp.visible) {
        const ch = Math.max(0, Math.min(1, ((rec.temp || 25) - 180) / 880));
        coilMat.emissiveIntensity = 0.12 + ch * 1.9;
      } else {
        coilMat.emissiveIntensity = 0;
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
      custSamplePreview.grp.visible = showCust && shopLike;
      if (showCust && activeCust) {
        const custCat = activeCust.category || (activeCust.spec && activeCust.spec.category) || 'bangle';
        const custFinish = (activeCust.spec && activeCust.spec.finish) === 'satin' ? goldSatinMat : goldPolishMat;
        custSamplePreview.set(custCat, custFinish, (activeCust.spec && activeCust.spec.widthScale) || 1);
        custCoatMat.color.setHex(activeCust.color || 0x3b5998);
        custAccentMat.color.setHex(activeCust.accent || 0xe2e8f0);
        const walkT = custApproachT;
        const moveE = 1 - Math.pow(1 - walkT, 3);
        const isWalking = walkT < 0.99;
        const walkStep = isWalking ? Math.sin(walkT * Math.PI * 6) : 0;

        let cx = 4.6 * (1 - moveE);
        let cz = -6.55 - 1.5 * (1 - moveE);
        let cy = -1.15 + (isWalking ? Math.abs(walkStep) * 0.16 : Math.sin(time * 2.2) * 0.045);
        let headRotY = Math.sin(time * 1.1) * 0.12;
        let headRotX = isWalking ? 0 : Math.sin(time * 2.2) * 0.04;
        let armRotLX = isWalking ? walkStep * 0.45 : -0.26 + Math.sin(time * 2.0) * 0.05;
        let armRotRX = isWalking ? -walkStep * 0.45 : -0.52 + Math.sin(time * 3.4) * 0.14;
        let browTilt = 0;

        if (showDeliveryCust) {
          cx = -0.8; cz = -6.1;
          headRotX = Math.sin(time * 8) * 0.16;
          armRotLX = -0.95 + Math.sin(time * 6) * 0.14;
          armRotRX = -0.95 - Math.sin(time * 6) * 0.14;
          browTilt = 0.14;
        } else if (custReactT > 0) {
          const rf = custReactT / 0.95;
          if (custReactType === 'happy') {
            cy += Math.abs(Math.sin(rf * Math.PI * 3)) * 0.18;
            headRotX = Math.sin(rf * Math.PI * 4) * 0.22;
            armRotLX = -0.90 * Math.sin(rf * Math.PI);
            armRotRX = -1.05 * Math.sin(rf * Math.PI);
            browTilt = 0.18;
          } else if (custReactType === 'annoyed') {
            cz -= Math.sin(rf * Math.PI) * 0.45;
            headRotY = Math.sin(rf * Math.PI * 5) * 0.36;
            armRotLX = 0.15; armRotRX = 0.15;
            browTilt = -0.28;
          }
        }

        custGrp.position.set(cx, cy, cz);
        custGrp.rotation.y = isWalking ? -0.55 * (1 - moveE) : 0;
        custHeadGrp.rotation.set(headRotX, headRotY, 0);
        browL.rotation.z = browTilt;
        browR.rotation.z = -browTilt;
        custArmPivotL.rotation.x = armRotLX;
        custArmPivotR.rotation.x = armRotRX;

        custTray.position.set(0, 0.27, -4.35 - 0.9 * (1 - moveE));
        custSamplePreview.grp.position.set(0, 0.42, -4.35 - 0.9 * (1 - moveE));
        custSamplePreview.grp.rotation.z = time * 0.55;

        // 3D 对话气泡：仅在桌面宽屏显示（竖屏已有 HTML 顾客卡片，避免背景文字叠字干扰）
        const sayTxt = String(activeCust.say || activeCust.line || '').trim();
        const showBubble = !portrait && showCust && !isWalking && !!sayTxt;
        custBubble.visible = showBubble;
        if (showBubble) {
          if (sayTxt !== bubbleShownText) { bubbleShownText = sayTxt; drawCustBubble(sayTxt); }
          custBubble.position.set(cx, cy + 4.75 + Math.sin(time * 2.4) * 0.045, cz + 0.55);
        }
      } else {
        custBubble.visible = false;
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

      // 高利贷商人「金链陈」：门店左侧常驻，按视口收拢至视野内，打开借钱抽屉时金链发光招手
      loanSharkGrp.visible = shopLike;
      if (shopLike) {
        const lhot = !!shopState.loanOpen;
        loanSharkGrp.position.y = -1.15 + Math.sin(time * 1.8) * 0.035;
        loanSharkGrp.rotation.y = 0.35 + Math.sin(time * 1.1) * 0.06;
        loanChain.material.emissiveIntensity = lhot ? 0.85 + Math.sin(time * 6) * 0.35 : 0.38 + Math.sin(time * 2.2) * 0.12;
        loanChain.scale.setScalar(lhot ? 1.05 + Math.sin(time * 5) * 0.035 : 1);
        loanArmR.rotation.z = lhot ? 0.28 + Math.sin(time * 5) * 0.35 : 0.28;
      }

      decorShelfGrp.visible = !resultLike && !inRec;
      trayGrp.visible = !resultLike && !inRec;
      headMat.color.setHex(0x94a3b8); headMat.roughness = 0.26;
      torchTankMat.color.setHex(0x2f3a48);

      const inMelt = md === 'work' && stage === 'melt';
      const meltPhase = craftRef ? craftRef.meltPhase : 'heat';
      const inHammer = md === 'work' && stage === 'hammer';
      const inBend = md === 'work' && stage === 'bend';
      const inEngrave = md === 'work' && stage === 'engrave';
      const inPolish = md === 'work' && stage === 'polish';
      const inWeigh = md === 'work' && stage === 'weigh';
      const bendP = craftRef ? (stage === 'hammer' ? 0 : (craftRef.bendProgress || 0)) : 0;
      const showWork = inHammer || inBend || inEngrave || inPolish || inWeigh || resultLike;

      const recRefineSmelt = inRec && rec && (rec.stage === 'smelt' || rec.stage === 'recover') && rec.method === 'refine';
      crucible.visible = inMelt || recRefineSmelt;
      moldGrp.visible = inMelt;
      quenchGrp.visible = inMelt;
      quenchBarGrp.visible = false;
      quenchLight.intensity = 0;
      if (inMelt && craftRef) {
        const mm = craftRef.meltMetrics();
        const avgT = mm.tAvg;
        const heat = Math.max(0, Math.min(1, (avgT - 300) / 700));
        scrapMat.emissiveIntensity = 0.18 + heat * 0.95;
        // 暗金 → 橙红 → 亮金：随温度渐变（sRGB 设色，避免发白发粉）
        const hO = ss(0.10, 0.52, heat), hW = ss(0.55, 1.0, heat);
        setSRGB(scrapMat.emissive, 1, 0.26 + hW * 0.26, 0.04 + hW * 0.16);
        setSRGB(scrapMat.color, 0.62 + hO * 0.28 + hW * 0.08, 0.46 + hO * 0.18 + hW * 0.18, 0.16 + hO * 0.04 + hW * 0.16);
        scrapPile.scale.setScalar(Math.max(0.22, 1 - mm.coverage * 0.75));
        meltPool.visible = mm.coverage > 0.05;
        const basePoolS = Math.max(0.1, mm.coverage);
        meltPoolMat.emissiveIntensity = 0.55 + heat * 0.45 + Math.sin(time * 11) * 0.08;
        // 金水保持金橙→亮黄，不推到纯白过曝
        setSRGB(meltPoolMat.emissive, 1, 0.40 + hW * 0.22, 0.04 + hW * 0.10);
        setSRGB(meltPoolMat.color, 1, 0.54 + hW * 0.18, 0.10 + hW * 0.14);
        // 坩埚本体随温度泛出暗红余晖（石墨黑主体，不整块变红/粉白）
        crucMat.emissiveIntensity = heat * 0.38;
        setSRGB(crucMat.emissive, 0.72, 0.10 + hO * 0.10, 0.01 + hW * 0.02);
        setSRGB(crucMat.color, 0.14 + heat * 0.03, 0.15 + heat * 0.01, 0.18);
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
          crucible.position.lerp(_crucHome, Math.min(1, dt * 8));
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
      } else if (recRefineSmelt && rec) {
        const rp = rec.progress || 0;
        const heat = Math.max(0, Math.min(1, ((rec.temp || 25) - 220) / 840));
        scrapMat.emissiveIntensity = heat * 0.95;
        setSRGB(scrapMat.color, 0.86 + heat * 0.1, 0.68 + heat * 0.14, 0.32 + heat * 0.16);
        scrapPile.visible = rp < 0.55;
        scrapPile.scale.setScalar(Math.max(0.18, 1 - rp * 1.3));
        meltPool.visible = rp > 0.15;
        meltPoolMat.emissiveIntensity = 0.85 + heat * 1.1 + Math.sin(time * 12) * 0.18;
        recDrossGrp.visible = rec.stage === 'smelt' && rec.animPhase !== 'pour' && rp < 0.96;
        for (let di = 0; di < recDrossPieces.length; di++) {
          const ds = Math.max(0.05, 1 - rp * 1.05);
          recDrossPieces[di].scale.setScalar(ds);
          recDrossPieces[di].rotation.y = time * 1.4 + di;
          recDrossPieces[di].position.y = 0.30 + Math.sin(time * 5 + di) * 0.04;
        }
        heatRingMat.opacity = heat * (0.28 + 0.18 * Math.sin(time * 14));

        if (rec.animPhase === 'pour' || rec.stage === 'recover') {
          const pt = rec.stage === 'recover' ? 1.0 : Math.min(1, (rec.animT || 0) / 2.2);
          const liftT = ss(0.0, 0.22, pt);
          const tiltT = ss(0.16, 0.52, pt) * (1 - ss(0.68, 0.88, pt));
          const backT = ss(0.68, 0.92, pt);
          const pourActive = pt > 0.22 && pt < 0.68;
          const fillT = ss(0.24, 0.68, pt);
          const coolT = ss(0.68, 1.0, pt);

          crucible.position.set(0.7 * liftT * (1 - backT), GROUND + 2.4 * liftT * (1 - backT), 1.05 * liftT * (1 - backT));
          crucible.rotation.set(1.26 * tiltT, 0, 0);
          crucible.updateMatrixWorld(true);
          meltPool.scale.set(Math.max(0.06, 1 - fillT * 0.92), 1, Math.max(0.06, 1 - fillT * 0.92));

          stream.visible = pourActive;
          if (stream.visible) {
            spoutAnchor.getWorldPosition(_spoutPos);
            _moldTarget.set(0.7, GROUND + 0.44, 3.0);
            _streamVec.subVectors(_moldTarget, _spoutPos);
            const len = Math.max(0.2, _streamVec.length());
            stream.position.copy(_spoutPos).addScaledVector(_streamVec, 0.5);
            stream.scale.set(0.95 + Math.sin(time * 36) * 0.14, len, 0.95 + Math.cos(time * 36) * 0.14);
            stream.quaternion.setFromUnitVectors(_upVec, _streamVec.normalize());
            if (Math.random() < 0.65) spawnSparks(0.7 + (Math.random() - 0.5) * 0.4, GROUND + 0.48, 3.0, 2, 0.85);
          }
          rmPool.visible = fillT > 0.04 && coolT < 0.55;
          rmPool.scale.set(0.2 + 0.8 * fillT, 0.3 + 0.7 * fillT, 0.4 + 0.6 * fillT);
          moldMat.emissiveIntensity = 0.55 * fillT * (1 - coolT);

          steam.visible = coolT > 0.05 && coolT < 0.95;
          if (steam.visible) {
            for (let i = 0; i < SN; i++) {
              if (steamLife[i] <= 0 && coolT < 0.75 && Math.random() < 0.45) {
                steamLife[i] = 0.5 + Math.random() * 0.45;
                steamPos[i * 3] = 0.7 + (Math.random() - 0.5) * 1.4;
                steamPos[i * 3 + 1] = GROUND + 0.55;
                steamPos[i * 3 + 2] = 3.0 + (Math.random() - 0.5) * 0.8;
              }
              if (steamLife[i] > 0) {
                steamLife[i] -= dt;
                steamPos[i * 3 + 1] += dt * 2.4;
                if (steamLife[i] <= 0) steamPos[i * 3 + 1] = -20;
              }
            }
            steamAttr.needsUpdate = true;
          }
          quenchLight.position.set(0.7, GROUND + 1.4, 3.0);
          quenchLight.color.setHex(0xff9a2a);
          quenchLight.intensity = pourActive ? 26 : 10 * (1 - coolT);
        } else {
          stream.visible = false; steam.visible = false;
          rmPool.visible = false; moldMat.emissiveIntensity = 0;
          meltPool.scale.set(0.4 + 0.6 * Math.min(1, rp * 1.5), 1 + Math.sin(time * 12) * 0.06, 0.4 + 0.6 * Math.min(1, rp * 1.5));
          crucible.rotation.set(0, 0, 0); crucible.position.set(0, GROUND, 0);
        }
      } else {
        castAnimT = -1; quenchAnimT = -1; quenchWaveFired = 0;
        stream.visible = false; steam.visible = false; heatRingMat.opacity = 0;
        recDrossGrp.visible = false; rmPool.visible = false;
        crucible.rotation.set(0, 0, 0); crucible.position.set(0, GROUND, 0);
      }

      const isFlatPiece = curShape === 'stud' || curShape === 'plaque';
      workMesh.visible = showWork;
      // 抛光芯棒只在平面件时隐藏；圆环/手镯直接平放台面操作，避免巨大银色圆柱挡住工件
      mandrel.visible = false;
      bendGuide.visible = inBend && !isFlatPiece && craftRef && !craftRef.bendDone;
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
          if (isFlatPiece) {
            workGroup.position.y += (GROUND + 1.2 - workGroup.position.y) * Math.min(1, dt * 8);
            workGroup.rotation.x += (0.86 - workGroup.rotation.x) * Math.min(1, dt * 8);
            if (!extra.touching) workGroup.rotation.y += (Math.sin(time * 0.45) * 0.22 - workGroup.rotation.y) * Math.min(1, dt * 6);
          } else {
            workGroup.position.y += (GROUND - workGroup.position.y) * Math.min(1, dt * 8);
            workGroup.rotation.x += (0 - workGroup.rotation.x) * Math.min(1, dt * 8);
            if (!extra.touching) workGroup.rotation.y += dt * (inEngrave ? 0.20 : 0.25);
          }
          workGroup.scale.set(1, 1, 1);
        } else if (resultLike) {
          if (inspectPauseT > 0) inspectPauseT = Math.max(0, inspectPauseT - dt);
          else inspectYaw += dt * 0.42;
          inspectYaw += inspectVelYaw * dt;
          inspectPitch = Math.max(-0.2, Math.min(1.1, inspectPitch + inspectVelPitch * dt));
          const damp = Math.exp(-6.5 * dt);
          inspectVelYaw *= damp;
          inspectVelPitch *= damp;
          workGroup.rotation.y = inspectYaw;
          workGroup.position.x += (-4.2 - workGroup.position.x) * Math.min(1, dt * 5);
          workGroup.position.z += (2.2 - workGroup.position.z) * Math.min(1, dt * 5);
          workGroup.position.y += (GROUND + (isFlatPiece ? 1.15 : 0.85) - workGroup.position.y) * Math.min(1, dt * 5);
          workGroup.rotation.x += ((isFlatPiece ? 0.55 + inspectPitch * 0.5 : inspectPitch) - workGroup.rotation.x) * Math.min(1, dt * 6);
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

        if (md === 'work' && (inHammer || inEngrave || inPolish)) {
          const nowReady = inHammer ? craftRef.hammerMetrics().ready
            : (inEngrave ? craftRef.engraveMetrics().ready : craftRef.polishMetrics().ready);
          if (prevReadyStage !== stage) {
            prevReadyStage = stage; prevReadyVal = !!nowReady;
          } else if (!prevReadyVal && nowReady) {
            prevReadyVal = true;
            api.celebrate();
          } else if (!nowReady) {
            prevReadyVal = false;
          }
        } else {
          prevReadyStage = stage;
          prevReadyVal = false;
        }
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

      // ---- 3D 回收工作台各工位显隐与动画 ----
      recTraysGrp.visible = inRec && rec && (rec.stage === 'collect' || rec.stage === 'empty');
      recCollectBowl.visible = inRec && rec && rec.stage === 'collect';
      if (inRec && rec) {
        const rsc = rec.scrap || { edge: 0, dust: 0, ash: 0 };
        const col = rec.collected || { edge: 0, dust: 0, ash: 0 };
        const keys = ['edge', 'dust', 'ash'];
        for (let i = 0; i < 3; i++) {
          const g = rsc[keys[i]] || 0;
          const remRatio = Math.max(0, 1 - (col[keys[i]] || 0));
          const hasLeft = g > 0.005 && remRatio > 0.02;
          recTrayItems[i].visible = hasLeft;
          if (hasLeft) {
            const sc = Math.max(0.22, Math.min(1.25, Math.sqrt(g / 1.0) * remRatio));
            recTrayItems[i].scale.setScalar(sc);
          }
          recTrayRings[i].mesh.visible = rec.stage === 'collect' && hasLeft;
          if (recTrayRings[i].mesh.visible) {
            recTrayRings[i].mat.opacity = 0.35 + 0.35 * Math.sin(time * 5 + i);
          }
        }
        const avgCol = ((col.edge || 0) + (col.dust || 0) + (col.ash || 0)) / 3;
        rcbPile.visible = avgCol > 0.04;
        if (rcbPile.visible) rcbPile.scale.setScalar(0.25 + 0.85 * avgCol);
      }

      recMoldGrp.visible = recRefineSmelt;
      recIngotGrp.visible = inRec && rec && (
        (rec.method === 'refine' && (rec.stage === 'recover' || (rec.animPhase === 'pour' && (rec.animT || 0) > 1.45)))
      );
      if (recIngotGrp.visible) {
        const isDone = rec.stage === 'recover';
        recIngotGrp.position.set(0.7, GROUND + (isDone ? 0.78 + Math.sin(time * 2.8) * 0.08 : 0.44), 3.0);
        recIngotGrp.rotation.y = isDone ? time * 0.9 : 0;
        const rp = rec.slotPlan || rec.plan || [];
        const hasBarOut = rp.some((g) => g >= 5);
        const beanN = rp.filter((g) => g <= 1).length;
        ingotBar.visible = hasBarOut;
        ingotLabel.visible = hasBarOut;
        const beanPos = hasBarOut
          ? [[1.35, 0.02, 0.1], [-1.3, 0.02, 0], [1.3, 0.02, -0.35]]
          : [[0, 0.10, 0], [-0.62, 0.05, 0.28], [0.62, 0.05, 0.24], [-0.34, 0.04, -0.52], [0.38, 0.04, -0.48], [0, 0.16, 0.58]];
        for (let bi = 0; bi < recBeanPool.length; bi++) {
          const showB = bi < beanN;
          recBeanPool[bi].visible = showB;
          if (showB) {
            const bp = beanPos[bi % beanPos.length];
            recBeanPool[bi].position.set(bp[0], bp[1], bp[2]);
            const bs = hasBarOut ? 0.72 : 1.0;
            recBeanPool[bi].scale.set(0.95 * bs, 0.80 * bs, 0.90 * bs);
          }
        }
      }

      prevMode = md; prevStage = stage;

      if (pointer && pointer.u != null) {
        ptr.u = pointer.u; ptr.v = pointer.v;
        if (pointer.px != null) { ptr.px = pointer.px; ptr.py = pointer.py; ptr.pz = pointer.pz; }
      }
      _contact.set(ptr.px, ptr.py, ptr.pz);
      if (!toolInit) { toolPos.copy(_contact); toolInit = true; }
      toolPos.lerp(_contact, Math.min(1, dt * 16));

      sweepBrush.visible = inRec && rec && rec.stage === 'collect' && hasPtr;
      if (sweepBrush.visible) {
        const sweep = pointer && pointer.down ? Math.sin(time * 22) * 0.14 : 0;
        sweepBrush.position.set(toolPos.x, toolPos.y + 0.06, toolPos.z);
        sweepBrush.rotation.z = sweep;
        if (pointer && pointer.down && Math.random() < 0.35) {
          spawnSparks(toolPos.x, toolPos.y + 0.05, toolPos.z, 2, 0.65);
        }
      }

      const annealOn = inHammer && craftRef && craftRef.annealGlow > 0.02;
      const recTorchOn = inRec && rec && rec.stage === 'smelt' && rec.method === 'refine' && rec.animPhase !== 'pour' && hasPtr;
      torch.visible = (inMelt && hasPtr && meltPhase === 'heat') || annealOn || recTorchOn;
      const heating = ((inMelt || recTorchOn) && pointer && pointer.down && pointer.u != null) || annealOn;
      if (annealOn) torch.position.set(Math.sin(time * 2.6) * 1.6, GROUND + 2.0, Math.cos(time * 2.0) * 0.4);
      else torch.position.set(toolPos.x, toolPos.y + 0.72, toolPos.z);
      torchLight.intensity = heating ? 40 + Math.sin(time * 42) * 10 : ((inMelt || recTorchOn) ? 5 : 0);
      let heatFlameK = 0.35;
      if (inMelt && craftRef) heatFlameK = Math.max(0, Math.min(1, (craftRef.meltMetrics().tAvg - 250) / 750));
      else if (recTorchOn) heatFlameK = Math.max(0, Math.min(1, ((rec.temp || 25) - 100) / 900));
      setSRGB(torchLight.color, 0.48 + heatFlameK * 0.5, 0.62 - heatFlameK * 0.2, 1.0 - heatFlameK * 0.8);
      const fk = heating ? (0.42 + heatFlameK * 0.36) : 0.36;
      flame.visible = heating; flameCore.visible = heating;
      if (heating) {
        flame.scale.set(fk * (0.92 + Math.random() * 0.16), fk * (1.0 + Math.random() * 0.28), fk * (0.92 + Math.random() * 0.16));
        flameCore.scale.setScalar(0.5 + heatFlameK * 0.32 + Math.random() * 0.1);
        // 焰色限制在橙黄区间（按 sRGB 设色，避免高温发白）
        setSRGB(flame.material.color, 1, 0.44 + heatFlameK * 0.26, 0.05 + heatFlameK * 0.14);
        flame.material.opacity = 0.78;
        setSRGB(flameCore.material.color, 1, 0.78 + heatFlameK * 0.12, 0.36 + heatFlameK * 0.22);
        flameCore.material.opacity = 0.85;
        if (inMelt && heatFlameK > 0.75 && Math.random() < 0.5) spawnSparks(toolPos.x, toolPos.y + 0.2, toolPos.z, 2, 0.9);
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
        if (strikeT > 0) strikeT = Math.max(0, strikeT - dt / 0.16);
        const prog = 1 - strikeT;
        let offset = 0;
        if (strikeT > 0) {
          if (prog < 0.16) offset = -0.25 * (prog / 0.16);
          else if (prog < 0.36) offset = -0.25 + 1.25 * Math.pow((prog - 0.16) / 0.20, 2);
          else offset = 1.0 * (1 - (prog - 0.36) / 0.64);
        }
        hammer.position.set(toolPos.x, toolPos.y + 1.32 - offset * 1.24, toolPos.z);
        hammer.rotation.x = strikeT > 0 ? -0.44 * Math.max(-0.2, offset) : 0;
      }

      const bending = inBend && pointer && pointer.down && craftRef && !craftRef.bendDone;
      bendToolGrp.visible = inBend && hasPtr && (!craftRef || !craftRef.bendDone);
      if (bendToolGrp.visible) {
        const ang = Math.atan2(toolPos.x, toolPos.z);
        bendToolGrp.position.set(toolPos.x, toolPos.y + (bending ? 0.08 : 0.22), toolPos.z);
        bendToolGrp.rotation.set(0, -ang + Math.PI / 2, bending ? -0.18 : 0);
        if (bending && Math.random() < 0.22) spawnSparks(toolPos.x, toolPos.y + 0.06, toolPos.z, 2, 0.55);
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
        dustAcc += dt * (engraving ? 48 : 40);
        while (dustAcc >= 1) {
          dustAcc -= 1; const i = dustCursor; dustCursor = (dustCursor + 1) % DP; dustLife[i] = 1.2;
          const a = Math.random() * Math.PI * 2;
          dustPos[i * 3] = toolPos.x + Math.cos(a) * 0.3; dustPos[i * 3 + 1] = toolPos.y + 0.1; dustPos[i * 3 + 2] = toolPos.z + Math.sin(a) * 0.3;
          dustVel[i * 3] = Math.cos(a) * (1.2 + Math.random()); dustVel[i * 3 + 1] = 0.7 + Math.random(); dustVel[i * 3 + 2] = Math.sin(a) * (1.2 + Math.random());
        }
      }
      let dustChanged = false;
      for (let i = 0; i < DP; i++) {
        if (dustLife[i] <= 0) continue; dustChanged = true; dustLife[i] -= dt; dustVel[i * 3 + 1] -= 6.5 * dt;
        dustPos[i * 3] += dustVel[i * 3] * dt; dustPos[i * 3 + 1] += dustVel[i * 3 + 1] * dt; dustPos[i * 3 + 2] += dustVel[i * 3 + 2] * dt;
        if (dustPos[i * 3 + 1] <= GROUND + 0.1 || dustLife[i] <= 0) { dustLife[i] = 0; dustPos[i * 3 + 1] = -20; dustMesh.setMatrixAt(i, zeroM); }
        else { dustDummy.position.set(dustPos[i * 3], dustPos[i * 3 + 1], dustPos[i * 3 + 2]); dustDummy.scale.setScalar(Math.max(0.05, dustLife[i] / 1.2) * 0.16); dustDummy.rotation.set(time * 3 + i, i, 0); dustDummy.updateMatrix(); dustMesh.setMatrixAt(i, dustDummy.matrix); }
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
          dustDummy.scale.set(0.20 + f * 0.18, 0.20 + f * 0.18, 0.22 + f * 0.45);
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