// Three.js 3D 场景：现代明亮金工修复精品店（借鉴手机维修店 3D 场景：实体门店 + 柜台顾客 + 分区维修垫 + 洞洞板工具墙 + 首饰盒交付）
export function createScene3D(THREE, container, craft, CFG) {
  const { NX, NZ } = CFG.grid;
  const { L, W: BASE_W, H0 } = CFG.bar;
  const N = NX * NZ;
  const GROUND = 0.06;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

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
  renderer.setPixelRatio(isSoftwareGl ? Math.min(window.devicePixelRatio || 1, 1.35) : Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.style.touchAction = 'none';
  renderer.domElement.style.display = 'block';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xeae4da);
  scene.fog = new THREE.Fog(0xeae4da, 62, 148);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 220);

  // ---- 明亮精品店工作室环境贴图（确保亮色背景下 24K 金高光锐利饱满、反光层次自然） ----
  function makeEnvTexture() {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256;
    const g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#fffdf9');
    grad.addColorStop(0.28, '#eef3f9');
    grad.addColorStop(0.49, '#26303c');
    grad.addColorStop(0.66, '#cdbfa8');
    grad.addColorStop(1, '#574c3e');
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
    // 高对比镜面反射条：让抛光后的金面出现清晰的明暗倒影
    blob(252, 34, 30, 64, 'rgba(255,255,255,1)');
    blob(304, 42, 17, 50, 'rgba(170,198,228,0.85)');
    blob(468, 40, 34, 28, 'rgba(255,246,228,0.95)');
    g.fillStyle = 'rgba(20,26,34,0.85)'; g.fillRect(268, 96, 9, 62); g.fillRect(326, 96, 7, 58);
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
  scene.add(new THREE.HemisphereLight(0xfffaf2, 0xc8bba8, 1.08));
  const keyLight = new THREE.DirectionalLight(0xfff6e8, 2.05);
  keyLight.position.set(8, 16, 10);
  scene.add(keyLight);
  const fillLight = new THREE.DirectionalLight(0xdfeeff, 0.86);
  fillLight.position.set(-10, 9, -4);
  scene.add(fillLight);
  const rimLight = new THREE.DirectionalLight(0xfff1d6, 0.78);
  rimLight.position.set(0, 8, -12);
  scene.add(rimLight);

  // ---- 程序化纹理（拉丝法线 / 地板砖 / 暖橡木 / 大理石台面 / 墙面护墙板） ----
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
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
  const goldPolishMat = new THREE.MeshStandardMaterial({ color: 0xf4bd4b, metalness: 1, roughness: 0.10, envMapIntensity: 2.05 });
  const goldSatinMat = new THREE.MeshStandardMaterial({
    color: 0xeeb640, metalness: 1, roughness: 0.26, envMapIntensity: 1.8,
    normalMap: brushNormal, normalScale: new THREE.Vector2(0.55, 0.55)
  });
  const goldIngotMat = new THREE.MeshStandardMaterial({
    color: 0xf7c552, metalness: 1, roughness: 0.18, envMapIntensity: 1.95,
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

  // 精品工坊空气微尘：低密度金色浮尘，增强窗边体积感；实例化以控制绘制开销
  const moteCount = 28;
  const moteGeo = new THREE.SphereGeometry(0.022, 6, 5);
  const moteMat = new THREE.MeshBasicMaterial({
    color: 0xffe3a3, transparent: true, opacity: 0.34, depthWrite: false
  });
  const ambientMotes = new THREE.InstancedMesh(moteGeo, moteMat, moteCount);
  ambientMotes.frustumCulled = false;
  const moteDummy = new THREE.Object3D();
  const moteSeeds = Array.from({ length: moteCount }, (_, i) => ({
    x: -13.5 + ((i * 37) % 270) / 10,
    y: 0.65 + ((i * 19) % 69) / 10,
    z: -9.4 + ((i * 23) % 78) / 10,
    phase: i * 2.399,
    drift: 0.12 + (i % 5) * 0.035,
    size: 0.55 + (i % 4) * 0.18
  }));
  for (let i = 0; i < moteCount; i++) {
    moteDummy.position.set(moteSeeds[i].x, moteSeeds[i].y, moteSeeds[i].z);
    moteDummy.scale.setScalar(0.001);
    moteDummy.updateMatrix();
    ambientMotes.setMatrixAt(i, moteDummy.matrix);
  }
  ambientMotes.instanceMatrix.needsUpdate = true;
  scene.add(ambientMotes);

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
  const matGraphic = new THREE.Mesh(new THREE.PlaneGeometry(14.0, 8.2), new THREE.MeshStandardMaterial({ color: 0xc5d0d6, map: matTex, roughness: 0.72, metalness: 0.025, polygonOffset: true, polygonOffsetFactor: -1 }));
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

  // 全品类程序化首饰模型（参照实拍古法金饰造型）：展柜、顾客预览、加工过程、成品交付共用同一套造型
  function makeJewelryModel(catId, mat) {
    const g = new THREE.Group();
    const tubeRim = (shape, z, r, seg = 72, scale = 1) => {
      const pts2 = shape.getPoints(seg);
      const pts3 = pts2.map((p) => new THREE.Vector3(p.x * scale, p.y * scale, z));
      const curve = new THREE.CatmullRomCurve3(pts3, true, 'centripetal');
      return new THREE.Mesh(new THREE.TubeGeometry(curve, seg, r, 6, true), mat);
    };
    const rrShape = (w, h, r) => {
      const s = new THREE.Shape();
      const x = -w / 2, y = -h / 2;
      s.moveTo(x + r, y);
      s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
      s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
      s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
      return s;
    };
    if (catId === 'bangle') {
      // 古法实心手镯：圆润主体之外增加双道细边棱与低起伏珠点，避免单根圆管的玩具感。
      g.add(new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.072, 24, 96), mat));
      for (const z of [-0.052, 0.052]) {
        const rail = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.010, 8, 96), mat);
        rail.position.z = z; g.add(rail);
      }
      for (let k = 0; k < 32; k++) {
        const a = k / 32 * Math.PI * 2;
        const bead = new THREE.Mesh(new THREE.SphereGeometry(0.010, 8, 6), mat);
        bead.position.set(Math.cos(a) * 0.43, Math.sin(a) * 0.43, 0.069);
        g.add(bead);
      }
    } else if (catId === 'ring') {
      // 古法素圈宽边戒指：圆角矩形截面实心戒圈
      const prof = [[0.150, -0.075], [0.214, -0.078], [0.232, -0.060], [0.232, 0.060], [0.214, 0.078], [0.150, 0.075], [0.144, 0.050], [0.144, -0.050], [0.150, -0.075]].map(([x, y]) => new THREE.Vector2(x, y));
      const band = new THREE.Mesh(new THREE.LatheGeometry(prof, 72), mat);
      band.rotation.x = Math.PI / 2; g.add(band);
      // 戒圈正面增加窄幅双肩金棱，边缘高光能读出真实厚度与倒角。
      for (const z of [-0.052, 0.052]) {
        const shoulder = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.008, 8, 64), mat);
        shoulder.position.z = z; g.add(shoulder);
      }
    } else if (catId === 'stud') {
      // 金豆豆耳钉：一对光面金球 + 细耳针 + 蝴蝶耳堵
      for (const sx of [-0.17, 0.17]) {
        const sg = new THREE.Group(); sg.position.x = sx;
        const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.102, 0.035, 24), mat);
        bezel.rotation.x = Math.PI / 2; bezel.position.z = -0.018; sg.add(bezel);
        const ball = new THREE.Mesh(new THREE.SphereGeometry(0.108, 24, 18), mat);
        ball.scale.z = 0.94; ball.position.z = 0.012; sg.add(ball);
        const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.20, 10), mat);
        pin.rotation.x = Math.PI / 2; pin.position.z = -0.10; sg.add(pin);
        const clutch = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.050, 0.03, 12), mat);
        clutch.rotation.x = Math.PI / 2; clutch.position.z = -0.185; sg.add(clutch);
        g.add(sg);
      }
    } else if (catId === 'earring') {
      // 古法素圈耳环：一对圆环 + 下缘金珠点缀
      for (const ex of [-0.19, 0.19]) {
        const eg = new THREE.Group(); eg.position.x = ex;
        const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.036, 16, 64), mat);
        eg.add(hoop);
        // 耳环开合铰链与底部金珠形成清晰结构，不再像单一圆圈。
        const hingeCap = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), mat);
        hingeCap.position.set(0, 0.178, 0.018); eg.add(hingeCap);
        const bead = new THREE.Mesh(new THREE.SphereGeometry(0.048, 16, 12), mat);
        bead.scale.z = 0.85; bead.position.set(0, -0.18, 0.025); eg.add(bead);
        for (const da of [-0.38, 0.38]) {
          const dot = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), mat);
          dot.position.set(Math.sin(da) * 0.18, -Math.cos(da) * 0.18, 0.030); eg.add(dot);
        }
        const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.08, 10), mat);
        hinge.position.set(0, 0.18, 0); eg.add(hinge);
        g.add(eg);
      }
    } else if (catId === 'pendant') {
      // 古法祥云无事牌：圆角长方牌 + 立体包边 + 顶部如意云头 + 瓜子扣
      const sh = rrShape(0.42, 0.58, 0.095);
      const body = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.065, bevelEnabled: true, bevelSegments: 2, bevelSize: 0.016, bevelThickness: 0.016, curveSegments: 12 }), mat);
      body.position.set(0, -0.07, -0.0325); g.add(body);
      const rimM = tubeRim(sh, 0.042, 0.014, 64, 1); rimM.position.y = -0.07; g.add(rimM);
      // 顶部如意云头（双卷云 + 中心珠）
      for (const sx of [-0.085, 0.085]) {
        const curl = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.014, 6, 16, Math.PI * 1.55), mat);
        curl.position.set(sx, 0.225, 0.048); curl.rotation.z = sx < 0 ? -0.55 : Math.PI + 0.55; g.add(curl);
      }
      const cbead = new THREE.Mesh(new THREE.SphereGeometry(0.030, 10, 8), mat);
      cbead.position.set(0, 0.235, 0.052); g.add(cbead);
      const bail = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.016, 10, 24), mat);
      bail.position.set(0, 0.325, 0); g.add(bail);
      // 牌面中心增加浅浮雕圆章与对称卷草，给正面留出清晰的层级焦点。
      const medallion = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.112, 0.018, 32), mat);
      medallion.rotation.x = Math.PI / 2; medallion.position.set(0, 0.015, 0.061); g.add(medallion);
      const medallionRim = new THREE.Mesh(new THREE.TorusGeometry(0.108, 0.008, 8, 32), mat);
      medallionRim.position.set(0, 0.015, 0.075); g.add(medallionRim);
      for (const sx of [-1, 1]) {
        const curl = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.008, 6, 20, Math.PI * 1.35), mat);
        curl.position.set(sx * 0.105, -0.105, 0.066); curl.rotation.z = sx < 0 ? 0.35 : Math.PI - 0.35; g.add(curl);
      }
    } else if (catId === 'necklace') {
      // 扁椭圆细链：连续芯链 + 56 个交错链节 + 龙虾扣 + 水滴形莲纹吊坠
      const rx = 0.345, ry = 0.315, cy = 0.055;
      const n = 56;
      g.userData.chainLinkCount = n;
      const pts = [];
      for (let k = 0; k <= 96; k++) { const a = (k / 96) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * rx, cy + Math.sin(a) * ry, 0)); }
      const chainCurve = new THREE.CatmullRomCurve3(pts, true);
      const chainCore = new THREE.Mesh(new THREE.TubeGeometry(chainCurve, 96, 0.0075, 6, true), mat);
      chainCore.position.z = -0.002; g.add(chainCore);
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2;
        const pivot = new THREE.Group();
        pivot.position.set(Math.cos(a) * rx, cy + Math.sin(a) * ry, 0);
        pivot.rotation.z = Math.atan2(Math.cos(a) * ry, -Math.sin(a) * rx);
        const link = new THREE.Mesh(new THREE.TorusGeometry(0.0215, 0.0066, 6, 12), mat);
        link.scale.set(1.58, 0.95, 1);
        link.rotation.x = (k % 2 === 0) ? 0 : Math.PI / 2;
        link.position.z = (k % 2 === 0) ? 0.004 : -0.004;
        pivot.add(link); g.add(pivot);
      }
      // 顶部龙虾扣 + 小连接环
      const topY = cy + ry;
      const clasp = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.008, 8, 18), mat);
      clasp.position.set(0, topY + 0.026, 0); clasp.scale.set(1, 1.38, 1); g.add(clasp);
      const claspRing = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.0055, 6, 14), mat);
      claspRing.position.set(0.050, topY + 0.028, 0); g.add(claspRing);
      // 吊坠：单圈吊环 + 水滴外框 + 内盘 + 莲瓣浮雕
      const bottomY = cy - ry;
      const bail = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.0085, 8, 18), mat);
      bail.position.set(0, bottomY - 0.018, 0.002); bail.scale.set(0.9, 1.25, 1); g.add(bail);
      const py = bottomY - 0.132;
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.096, 0.045, 28), mat);
      disc.rotation.x = Math.PI / 2; disc.scale.set(0.88, 1.0, 1.10); disc.position.set(0, py, 0); g.add(disc);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.096, 0.012, 10, 36), mat);
      rim.position.set(0, py, 0.020); rim.scale.set(0.88, 1.10, 1); g.add(rim);
      const innerPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.060, 0.066, 0.022, 24), mat);
      innerPlate.rotation.x = Math.PI / 2; innerPlate.scale.set(0.88, 1.08, 1); innerPlate.position.set(0, py, 0.026); g.add(innerPlate);
      const lotusRing = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.0065, 8, 26), mat);
      lotusRing.position.set(0, py + 0.004, 0.040); g.add(lotusRing);
      for (let k = 0; k < 8; k++) {
        const a = k / 8 * Math.PI * 2;
        const petal = new THREE.Mesh(new THREE.SphereGeometry(0.0135, 8, 6), mat);
        petal.scale.set(0.78, 1.28, 0.45);
        petal.position.set(Math.cos(a) * 0.022, py + 0.004 + Math.sin(a) * 0.026, 0.041);
        petal.rotation.z = a - Math.PI / 2; g.add(petal);
      }
      const boss = new THREE.Mesh(new THREE.SphereGeometry(0.015, 10, 8), mat);
      boss.scale.z = 0.62; boss.position.set(0, py + 0.004, 0.047); g.add(boss);
    } else if (catId === 'lock') {
      // 如意云头锁形：饱满轮廓 + 立体包边 + 内层浮板 + 中心团花 + 双坠
      const sh = new THREE.Shape();
      sh.moveTo(0, 0.34);
      sh.bezierCurveTo(0.10, 0.42, 0.22, 0.36, 0.26, 0.25);
      sh.bezierCurveTo(0.40, 0.35, 0.56, 0.24, 0.50, 0.08);
      sh.bezierCurveTo(0.56, -0.04, 0.50, -0.22, 0.34, -0.24);
      sh.bezierCurveTo(0.28, -0.36, 0.10, -0.38, 0, -0.30);
      sh.bezierCurveTo(-0.10, -0.38, -0.28, -0.36, -0.34, -0.24);
      sh.bezierCurveTo(-0.50, -0.22, -0.56, -0.04, -0.50, 0.08);
      sh.bezierCurveTo(-0.56, 0.24, -0.40, 0.35, -0.26, 0.25);
      sh.bezierCurveTo(-0.22, 0.36, -0.10, 0.42, 0, 0.34);
      const body = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.085, bevelEnabled: true, bevelSegments: 2, bevelSize: 0.022, bevelThickness: 0.022, curveSegments: 16 }), mat);
      body.position.z = -0.0425; g.add(body);
      g.add(tubeRim(sh, 0.05, 0.016, 80, 1));
      // 内层浮板（同轮廓缩小）
      const inner = new THREE.Shape();
      inner.moveTo(0, 0.26);
      inner.bezierCurveTo(0.08, 0.32, 0.17, 0.27, 0.20, 0.19);
      inner.bezierCurveTo(0.31, 0.26, 0.42, 0.18, 0.38, 0.06);
      inner.bezierCurveTo(0.43, -0.03, 0.38, -0.17, 0.26, -0.18);
      inner.bezierCurveTo(0.21, -0.27, 0.08, -0.28, 0, -0.22);
      inner.bezierCurveTo(-0.08, -0.28, -0.21, -0.27, -0.26, -0.18);
      inner.bezierCurveTo(-0.38, -0.17, -0.43, -0.03, -0.38, 0.06);
      inner.bezierCurveTo(-0.42, 0.18, -0.31, 0.26, -0.20, 0.19);
      inner.bezierCurveTo(-0.17, 0.27, -0.08, 0.32, 0, 0.26);
      const plate = new THREE.Mesh(new THREE.ExtrudeGeometry(inner, { depth: 0.035, bevelEnabled: true, bevelSegments: 1, bevelSize: 0.012, bevelThickness: 0.012, curveSegments: 16 }), mat);
      plate.position.z = 0.055; g.add(plate);
      g.add(tubeRim(inner, 0.10, 0.010, 72, 1));
      // 中心福寿团纹 + 四角卷云 + 顶部如意锁头
      const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.017, 8, 30), mat);
      ring1.position.set(0, 0.0, 0.105); g.add(ring1);
      const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 8, 24), mat);
      ring2.position.set(0, 0.0, 0.112); g.add(ring2);
      for (let k = 0; k < 8; k++) {
        const a = k / 8 * Math.PI * 2;
        const petal = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), mat);
        petal.scale.set(0.8, 1.3, 0.5);
        petal.position.set(Math.cos(a) * 0.072, Math.sin(a) * 0.072, 0.118);
        petal.rotation.z = a - Math.PI / 2; g.add(petal);
      }
      const boss = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.045, 0.035, 12), mat);
      boss.rotation.x = Math.PI / 2; boss.position.set(0, 0, 0.123); g.add(boss);
      // 四角如意卷云纹（仿花丝镂空质感）
      for (const [sx, sy, rot] of [[-0.31, 0.07, -0.6], [0.31, 0.07, Math.PI + 0.6], [-0.26, -0.15, 0.6], [0.26, -0.15, Math.PI - 0.6]]) {
        const curl = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.012, 6, 16, Math.PI * 1.55), mat);
        curl.position.set(sx, sy, 0.09); curl.rotation.z = rot; g.add(curl);
      }
      for (const [sx, sy] of [[-0.42, 0.0], [0.42, 0.0]]) {
        const bead = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), mat);
        bead.position.set(sx, sy, 0.08); g.add(bead);
      }
      // 如意锁头 + 顶部挂环 + 底部五颗金珠流苏
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 0.075, 14), mat);
      cap.position.set(0, 0.355, 0.02); g.add(cap);
      const bail = new THREE.Mesh(new THREE.TorusGeometry(0.060, 0.017, 10, 24), mat);
      bail.position.set(0, 0.425, 0); g.add(bail);
      for (const sx of [-0.27, -0.135, 0, 0.135, 0.27]) {
        const l1 = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.008, 6, 14), mat);
        l1.position.set(sx, -0.325 - Math.abs(sx) * 0.05, 0.012); g.add(l1);
        const ball = new THREE.Mesh(new THREE.SphereGeometry(0.040, 12, 9), mat);
        ball.position.set(sx, -0.385 - Math.abs(sx) * 0.05, 0.012);
        ball.scale.set(0.95, 1.08, 0.95); g.add(ball);
      }
    } else if (catId === 'buddha') {
      // 古法佛牌：竖版圆角牌 + 卷云纹包边 + 头光连珠 + 盘坐佛像高浮雕 + 莲座 + 顶部挂环
      const sh = new THREE.Shape();
      sh.moveTo(0, 0.47);
      sh.bezierCurveTo(0.17, 0.47, 0.29, 0.35, 0.30, 0.17);
      sh.lineTo(0.30, -0.34); sh.quadraticCurveTo(0.30, -0.43, 0.20, -0.43);
      sh.lineTo(-0.20, -0.43); sh.quadraticCurveTo(-0.30, -0.43, -0.30, -0.34);
      sh.lineTo(-0.30, 0.17); sh.bezierCurveTo(-0.29, 0.35, -0.17, 0.47, 0, 0.47);
      const body = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.075, bevelEnabled: true, bevelSegments: 2, bevelSize: 0.018, bevelThickness: 0.018, curveSegments: 18 }), mat);
      body.position.z = -0.0375; g.add(body);
      g.add(tubeRim(sh, 0.048, 0.017, 88, 1));
      const innerSh = new THREE.Shape();
      innerSh.moveTo(0, 0.40);
      innerSh.bezierCurveTo(0.14, 0.40, 0.245, 0.30, 0.255, 0.15);
      innerSh.lineTo(0.255, -0.29); innerSh.quadraticCurveTo(0.255, -0.37, 0.17, -0.37);
      innerSh.lineTo(-0.17, -0.37); innerSh.quadraticCurveTo(-0.255, -0.37, -0.255, -0.29);
      innerSh.lineTo(-0.255, 0.15); innerSh.bezierCurveTo(-0.245, 0.30, -0.14, 0.40, 0, 0.40);
      g.add(tubeRim(innerSh, 0.058, 0.008, 80, 0.97));
      // 四角卷云纹（仿古法錾刻边框）
      for (const [sx, sy, rot] of [[-0.195, 0.315, -0.8], [0.195, 0.315, Math.PI + 0.8], [-0.21, -0.06, 0.6], [0.21, -0.06, Math.PI - 0.6]]) {
        const curl = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.010, 6, 14, Math.PI * 1.5), mat);
        curl.position.set(sx, sy, 0.054); curl.rotation.z = rot; g.add(curl);
      }
      const ellShape = (cx, cy, rx, ry) => {
        const s = new THREE.Shape();
        s.absellipse(cx, cy, rx, ry, 0, Math.PI * 2, false, 0);
        return s;
      };
      const relief = (shape2, depth, z, bevel = 0.008) => {
        const m = new THREE.Mesh(new THREE.ExtrudeGeometry(shape2, { depth, bevelEnabled: true, bevelSegments: 1, bevelSize: bevel, bevelThickness: bevel, curveSegments: 14 }), mat);
        m.position.z = z; g.add(m); return m;
      };
      // 头光双环 + 连珠
      const halo1 = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.013, 8, 40), mat);
      halo1.position.set(0, 0.155, 0.060); g.add(halo1);
      const halo2 = new THREE.Mesh(new THREE.TorusGeometry(0.232, 0.007, 6, 44), mat);
      halo2.position.set(0, 0.155, 0.056); g.add(halo2);
      for (let k = 0; k < 22; k++) {
        const a = k / 22 * Math.PI * 2;
        const bead = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 6), mat);
        bead.position.set(Math.cos(a) * 0.205, 0.155 + Math.sin(a) * 0.205, 0.072); g.add(bead);
      }
      // 佛首 + 肉髻 + 长耳（头身比例按实拍佛牌放大头部）
      relief(ellShape(0, 0.175, 0.092, 0.110), 0.034, 0.056, 0.010);
      relief(ellShape(0, 0.298, 0.036, 0.036), 0.028, 0.056, 0.008);
      relief(ellShape(0, 0.252, 0.076, 0.022), 0.020, 0.070, 0.005);
      for (const sx of [-0.100, 0.100]) relief(ellShape(sx, 0.148, 0.019, 0.056), 0.022, 0.056, 0.006);
      // 盘坐佛像：颈、双肩、袈裟、盘腿
      relief(ellShape(0, 0.058, 0.050, 0.030), 0.026, 0.056, 0.006);
      const robeSh = new THREE.Shape();
      robeSh.moveTo(-0.050, 0.072);
      robeSh.bezierCurveTo(-0.095, 0.032, -0.155, 0.018, -0.180, -0.045);
      robeSh.bezierCurveTo(-0.205, -0.105, -0.185, -0.165, -0.150, -0.195);
      robeSh.lineTo(0.150, -0.195);
      robeSh.bezierCurveTo(0.185, -0.165, 0.205, -0.105, 0.180, -0.045);
      robeSh.bezierCurveTo(0.155, 0.018, 0.095, 0.032, 0.050, 0.072);
      robeSh.closePath();
      relief(robeSh, 0.036, 0.056, 0.010);
      // 盘腿（宽于袈裟下摆，形成清晰的双盘底坐姿）与结印双手
      relief(ellShape(0, -0.228, 0.228, 0.068), 0.032, 0.082, 0.009);
      for (const sx of [-0.165, 0.165]) relief(ellShape(sx, -0.222, 0.060, 0.046), 0.030, 0.078, 0.008);
      relief(ellShape(0, -0.112, 0.064, 0.024), 0.032, 0.092, 0.007);
      for (let r = 0; r < 2; r++) {
        const fold = new THREE.Mesh(new THREE.TorusGeometry(0.105 + r * 0.032, 0.006, 5, 20, Math.PI * 0.48), mat);
        fold.position.set(0, -0.070 - r * 0.028, 0.094); fold.rotation.z = Math.PI * 0.26; g.add(fold);
      }
      // 莲座：横台 + 九瓣尖莲瓣
      relief(ellShape(0, -0.322, 0.232, 0.026), 0.028, 0.062, 0.006);
      for (let k = 0; k < 9; k++) {
        const px = -0.192 + k * 0.048;
        const petal = relief(ellShape(px, -0.352 - Math.abs(px) * 0.05, 0.028, 0.052), 0.026, 0.070, 0.005);
        petal.rotation.z = -px * 1.2;
      }
      // 鼻梁 + 白毫（简练五官，避免小尺寸糊成一团）
      relief(ellShape(0, 0.164, 0.009, 0.024), 0.018, 0.088, 0.003);
      const urna = new THREE.Mesh(new THREE.SphereGeometry(0.007, 8, 6), mat);
      urna.position.set(0, 0.214, 0.100); g.add(urna);
      // 顶部挂环 + 牌头
      const bailBase = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.055, 0.055, 12), mat);
      bailBase.position.set(0, 0.465, 0.01); g.add(bailBase);
      const bail = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.015, 10, 22), mat);
      bail.position.set(0, 0.52, 0); g.add(bail);
    }
    return g;
  }

  function buildJewelrySet(mat) {
    const grp = new THREE.Group();
    const ids = ['bangle', 'ring', 'stud', 'earring', 'pendant', 'necklace', 'lock', 'buddha'];
    const parts = {};
    for (const id of ids) {
      parts[id] = makeJewelryModel(id, mat);
      parts[id].visible = false;
      grp.add(parts[id]);
    }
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
  const fingerGeo = new THREE.CapsuleGeometry(0.035, 0.105, 3, 7);
  const makeCustomerHand = () => {
    const hand = new THREE.Group();
    const palm = new THREE.Mesh(handGeo, custSkinMat);
    palm.scale.set(0.88, 0.78, 0.72);
    hand.add(palm);
    for (let i = 0; i < 4; i++) {
      const finger = new THREE.Mesh(fingerGeo, custSkinMat);
      finger.position.set(-0.092 + i * 0.061, -0.105, 0.012);
      finger.rotation.z = (i - 1.5) * 0.075;
      hand.add(finger);
    }
    const thumb = new THREE.Mesh(fingerGeo, custSkinMat);
    thumb.position.set(-0.145, -0.015, 0.018);
    thumb.rotation.z = -0.85;
    hand.add(thumb);
    return hand;
  };
  const custArmPivotL = new THREE.Group();
  custArmPivotL.position.set(-0.80, 2.46, 0.02);
  custArmPivotL.add(new THREE.Mesh(armJointGeo, custCoatMat));
  const armL = new THREE.Mesh(armSleeveGeo, custCoatMat); armL.position.set(0, -0.34, 0); custArmPivotL.add(armL);
  const handL = makeCustomerHand(); handL.position.set(0, -0.72, 0); custArmPivotL.add(handL);
  custArmPivotL.rotation.z = -0.10;
  custGrp.add(custArmPivotL);

  const custArmPivotR = new THREE.Group();
  custArmPivotR.position.set(0.80, 2.46, 0.02);
  custArmPivotR.add(new THREE.Mesh(armJointGeo, custCoatMat));
  const armR = new THREE.Mesh(armSleeveGeo, custCoatMat); armR.position.set(0, -0.34, 0); custArmPivotR.add(armR);
  const handR = makeCustomerHand(); handR.position.set(0, -0.72, 0); custArmPivotR.add(handR);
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
  // 碎金料堆：多颗不规则金豆/金粒，冷态不发光，随加热逐颗红热并塌缩
  const scrapPile = new THREE.Group();
  {
    let sd = 9041; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    const spots = [[0, 0.56, 0], [0.62, 0.40, 0.25], [-0.58, 0.38, 0.30], [0.24, 0.36, -0.62], [-0.32, 0.35, -0.54],
      [0.90, 0.22, -0.30], [-0.92, 0.20, -0.18], [0.55, 0.24, 0.78], [-0.46, 0.22, 0.82], [0.10, 0.78, 0.12],
      [-0.22, 0.72, -0.10], [1.08, 0.16, 0.44], [-1.02, 0.15, 0.48], [0.36, 0.16, 1.02], [-0.32, 0.15, 1.04]];
    for (let i = 0; i < spots.length; i++) {
      const s = spots[i];
      const rad = 0.26 + rnd() * 0.26;
      const chunk = new THREE.Mesh(new THREE.IcosahedronGeometry(rad, 1), scrapMat);
      chunk.position.set(s[0] * 1.02, s[1], s[2] * 0.98);
      chunk.scale.set(0.9 + rnd() * 0.35, 0.62 + rnd() * 0.28, 0.85 + rnd() * 0.35);
      chunk.rotation.set(rnd() * 3.1, rnd() * 3.1, rnd() * 3.1);
      scrapPile.add(chunk);
    }
  }
  scrapPile.position.y = 0.16; crucible.add(scrapPile);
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
  const moldBase = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.5, 2.1), moldMat); moldBase.position.y = 0.25; moldGrp.add(moldBase);
  const moldCavity = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.3, 1.2), new THREE.MeshStandardMaterial({ color: 0x13151a, roughness: 0.85, metalness: 0.2 })); moldCavity.position.y = 0.42; moldGrp.add(moldCavity);
  // 分段模槽：18 个独立金水格，随浇铸瞄准位置逐格充填
  const CAST_SEGS = (CFG.cast && CFG.cast.SEGS) || 18;
  const moldSegMat = new THREE.MeshStandardMaterial({ color: 0xffd24a, metalness: 0.9, roughness: 0.16, emissive: 0xff8a20, emissiveIntensity: 1.0 });
  const moldSegMeshes = [];
  const moldRimMat = new THREE.MeshStandardMaterial({ color: 0x3a414d, roughness: 0.5, metalness: 0.55 });
  for (let ms = 0; ms < CAST_SEGS; ms++) {
    const sm = new THREE.Mesh(new THREE.BoxGeometry(5.9 / CAST_SEGS * 0.92, 0.26, 1.02), moldSegMat);
    sm.position.set(-2.95 + (ms + 0.5) * (5.9 / CAST_SEGS), 0.48, 0);
    sm.visible = false;
    moldGrp.add(sm); moldSegMeshes.push(sm);
  }
  // 模槽两侧压条，明确“模具”结构
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.16, 0.16), moldRimMat);
    rail.position.set(0, 0.62, side * 0.62); moldGrp.add(rail);
  }
  const moldPool = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.24, 1.05), meltPoolMat.clone()); moldPool.position.y = 0.48; moldPool.visible = false; moldGrp.add(moldPool);
  moldGrp.position.set(0.7, GROUND, 3.0); moldGrp.visible = false; scene.add(moldGrp);

  const streamMat = new THREE.MeshStandardMaterial({ color: 0xffc83c, metalness: 0.85, roughness: 0.12, emissive: 0xff8a18, emissiveIntensity: 1.8 });
  const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.11, 1, 12), streamMat); stream.visible = false; scene.add(stream);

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
  const steamVel = new Float32Array(SN * 3);
  let steamEmitAcc = 0;
  for (let i = 0; i < SN; i++) steamPos[i * 3 + 1] = -20;
  const steamGeo = new THREE.BufferGeometry(); const steamAttr = new THREE.BufferAttribute(steamPos, 3); steamAttr.setUsage(THREE.DynamicDrawUsage); steamGeo.setAttribute('position', steamAttr);
  const steam = new THREE.Points(steamGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.15, transparent: true, opacity: 0.78, depthWrite: false })); steam.frustumCulled = false; steam.visible = false; scene.add(steam);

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
  // 工具火花按真实时间发射，避免不同帧率下特效密度变化。
  let bendSparkAcc = 0, polishSparkAcc = 0, polishWaveAcc = 0, engraveSparkAcc = 0;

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
      const spd = (1.1 + Math.random() * 2.1) * speedScale;
      sparkPos[i * 3] = wx; sparkPos[i * 3 + 1] = wy + 0.08; sparkPos[i * 3 + 2] = wz;
      sparkVel[i * 3] = Math.cos(a) * spd;
      sparkVel[i * 3 + 1] = (1.3 + Math.random() * 1.9) * speedScale;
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
    normalMap: brushNormal, normalScale: new THREE.Vector2(0.30, 0.30),
    color: 0xffd36b, envMapIntensity: 1.72, emissive: new THREE.Color(1, 0.36, 0.08), emissiveIntensity: 0, side: THREE.DoubleSide
  });
  const workMesh = new THREE.Mesh(geo, goldMat); workMesh.frustumCulled = false; workGroup.add(workMesh);

  const bendGuide = new THREE.Mesh(
    new THREE.RingGeometry(1.02, 1.15, 64),
    new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
  );
  bendGuide.rotation.x = -Math.PI / 2; bendGuide.position.y = 0.04; bendGuide.visible = false; workGroup.add(bendGuide);

  // ---- 金器固定装置：环形件用火漆碗+三爪卡盘，平面件用木垫板+铜夹口 ----
  const fixtureGrp = new THREE.Group(); workGroup.add(fixtureGrp);
  const fixSteelMat = new THREE.MeshStandardMaterial({ color: 0x2b313a, metalness: 0.72, roughness: 0.42, envMapIntensity: 1.15 });
  const fixClawMat = new THREE.MeshStandardMaterial({ color: 0x4a525e, metalness: 0.62, roughness: 0.5, envMapIntensity: 1.0 });
  const ringFixGrp = new THREE.Group(); fixtureGrp.add(ringFixGrp);
  const fixChuck = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.12, 0.16, 36), fixSteelMat);
  fixChuck.position.y = -0.085; ringFixGrp.add(fixChuck);
  const fixPitch = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.9, 0.05, 32), new THREE.MeshStandardMaterial({ color: 0x3a2b22, roughness: 0.78, metalness: 0.12 }));
  fixPitch.position.y = 0.005; ringFixGrp.add(fixPitch);
  const fixProngs = [];
  for (let fp = 0; fp < 3; fp++) {
    const pg = new THREE.Group();
    const pr = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.18, 0.18), fixClawMat);
    pr.position.set(0, 0.05, 0); pg.add(pr);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 12), fixSteelMat);
    cap.position.set(0, -0.09, 0); pg.add(cap);
    ringFixGrp.add(pg); fixProngs.push(pg);
  }
  const flatFixGrp = new THREE.Group(); fixtureGrp.add(flatFixGrp);
  const fixBoard = new THREE.Mesh(new THREE.BoxGeometry(1, 0.085, 1), new THREE.MeshStandardMaterial({ color: 0x6f5137, roughness: 0.86, metalness: 0.02, envMapIntensity: 0.55 }));
  fixBoard.position.y = -0.06; flatFixGrp.add(fixBoard);
  const fixJawMat = new THREE.MeshStandardMaterial({ color: 0x9a7a4a, metalness: 0.58, roughness: 0.42, envMapIntensity: 1.0 });
  const fixJawL = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.11, 1), fixJawMat);
  const fixJawR = fixJawL.clone();
  fixJawL.position.y = 0.0; fixJawR.position.y = 0.0; flatFixGrp.add(fixJawL, fixJawR);
  // 项链专用平铺垫盘：深色金属外盘 + 绒面内垫 + 两侧低矮压条，避免三爪卡盘与链条尺寸错位
  const neckFixGrp = new THREE.Group(); fixtureGrp.add(neckFixGrp);
  const neckTray = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.03, 0.10, 48), fixSteelMat);
  neckTray.scale.set(0.90, 1, 1.0); neckTray.position.y = -0.045; neckFixGrp.add(neckTray);
  const neckPadMat = new THREE.MeshStandardMaterial({ color: 0x2f3a36, roughness: 0.94, metalness: 0.04, envMapIntensity: 0.6 });
  const neckPad = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.94, 0.035, 48), neckPadMat);
  neckPad.scale.set(0.90, 1, 1.0); neckPad.position.y = 0.018; neckFixGrp.add(neckPad);
  // 竖屏 workGroup 转了 90°：压条放在局部 z 轴两侧，投影后落在屏幕左右，不遮挡下方吊坠
  for (const sz of [-1, 1]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.07, 0.075), fixClawMat);
    bar.position.set(0.0, 0.065, sz * 0.88); neckFixGrp.add(bar);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.11), neckPadMat);
    pad.position.set(0.0, 0.105, sz * 0.87); neckFixGrp.add(pad);
  }
  neckFixGrp.visible = false;
  // 夹具整体抬到台面之上，避免木垫板/卡盘沉进桌面被遮挡
  fixtureGrp.position.y = 0.06;
  fixtureGrp.visible = false;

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

  // 项链编链：链环沿弧线逐步生成 + 底部吊坠牌
  const chainLinkGrp = new THREE.Group();
  const chainLinks = [];
  for (let k = 0; k < 14; k++) {
    const lk = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.032, 6, 14), goldPolishMat);
    lk.visible = false; chainLinkGrp.add(lk); chainLinks.push(lk);
  }
  chainLinkGrp.visible = false; workGroup.add(chainLinkGrp);
  const chainPendant = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.24, 0.07, 8), goldPolishMat);
  chainPendant.visible = false; workGroup.add(chainPendant);
  const chainPendantBail = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.017, 8, 16), goldPolishMat);
  chainPendantBail.visible = false; workGroup.add(chainPendantBail);

  // 新增品类（长命锁/佛像牌/项链）：同一套模型贯穿塑形→精雕→抛光→复称→成品，不再在结果页突然换模型
  const specialWorkMat = new THREE.MeshStandardMaterial({
    color: 0xffc247, metalness: 1, roughness: 0.34, envMapIntensity: 1.7,
    emissive: new THREE.Color(1, 0.36, 0.08), emissiveIntensity: 0
  });
  const ghostWorkMat = new THREE.MeshBasicMaterial({ visible: false, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const specialWorkGrp = new THREE.Group();
  specialWorkGrp.rotation.x = -Math.PI / 2;
  specialWorkGrp.position.y = 0.14;
  specialWorkGrp.visible = false;
  workGroup.add(specialWorkGrp);
  // 特殊品类（长命锁/佛像牌/项链）局部工艺贴图层：精雕沟槽、瑕疵、抛光镜面斑与烧痕实时可见
  const spOvCanvas = document.createElement('canvas'); spOvCanvas.width = 192; spOvCanvas.height = 192;
  const spOvCtx = spOvCanvas.getContext('2d');
  const spArtCanvas = document.createElement('canvas'); spArtCanvas.width = 192; spArtCanvas.height = 192;
  const spArtCtx = spArtCanvas.getContext('2d');
  const spMaskCanvas = document.createElement('canvas'); spMaskCanvas.width = NX; spMaskCanvas.height = NZ;
  const spMaskCanvas2 = document.createElement('canvas'); spMaskCanvas2.width = 192; spMaskCanvas2.height = 192;
  const spMaskCtx2 = spMaskCanvas2.getContext('2d');
  const spOvTex = new THREE.CanvasTexture(spOvCanvas);
  if (THREE.SRGBColorSpace) spOvTex.colorSpace = THREE.SRGBColorSpace;
  spOvTex.minFilter = THREE.LinearFilter; spOvTex.magFilter = THREE.LinearFilter; spOvTex.generateMipmaps = false;
  const spOvMat = new THREE.MeshBasicMaterial({ map: spOvTex, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const spOvMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), spOvMat);
  spOvMesh.renderOrder = 4; spOvMesh.visible = false;
  const SP_OV = {
    lock:     { w: 0.80, h: 0.60, y: 0.02, z: 0.205, r: 0.16 },
    buddha:   { w: 0.46, h: 0.68, y: 0.02, z: 0.185, r: 0.14 },
    necklace: { w: 1.05, h: 1.02, y: -0.07, z: 0.12, r: 0 }
  };
  let spOvKey = '';

  // 干净纹样线稿：guide 为青蓝描线指引，groove 为刻完后深金沟槽 + 窄高光
  function applySpClip(ctx, catId) {
    const W = 192, H = 192;
    ctx.beginPath();
    if (catId === 'necklace') {
      const clipPath = new Path2D();
      clipPath.ellipse(W / 2, 72, 74, 69, 0, 0, Math.PI * 2);
      clipPath.ellipse(W / 2, 72, 47, 43, 0, 0, Math.PI * 2);
      clipPath.moveTo(78 + 23, 164);
      clipPath.ellipse(78, 164, 23, 26, 0, 0, Math.PI * 2);
      ctx.clip(clipPath, 'evenodd');
    } else {
      ctx.ellipse(W / 2, H / 2, W * 0.47, H * 0.47, 0, 0, Math.PI * 2);
      ctx.clip();
    }
  }
  function drawSpMotif(ctx, catId, style) {
    const line = style === 'guide';
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const stroke = (w, a) => {
      if (line) { ctx.strokeStyle = 'rgba(116,236,255,' + a + ')'; ctx.lineWidth = w; }
      else { ctx.strokeStyle = 'rgba(84,40,8,' + a + ')'; ctx.lineWidth = w; }
    };
    const hi = () => { ctx.strokeStyle = 'rgba(255,241,190,0.62)'; ctx.lineWidth = 1; };
    const circle = (cx, cy, r, w, a = 0.95) => { stroke(w, a); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke(); if (!line) { ctx.save(); ctx.translate(0.8, 0.8); hi(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke(); ctx.restore(); } };
    if (catId === 'necklace') {
      // 链圈：沿椭圆带画连续小回纹卷草，不涂满整圈
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * Math.PI * 2;
        const cx = 96 + Math.cos(a) * 60.5, cy = 72 + Math.sin(a) * 56;
        const s = 5.2;
        stroke(2.2, 0.9);
        ctx.beginPath(); ctx.arc(cx, cy, s, a - 1.25, a + 1.25); ctx.stroke();
        if (!line) { hi(); ctx.beginPath(); ctx.arc(cx + 0.6, cy + 0.6, s, a - 1.0, a + 1.0); ctx.stroke(); }
      }
      // 吊坠：莲瓣 + 双环 + 花心
      circle(78, 164, 17, 2.5); circle(78, 164, 10.5, 2.0);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.save(); ctx.translate(78, 164); ctx.rotate(a);
        stroke(2.2, 0.9); ctx.beginPath(); ctx.ellipse(0, -12.2, 3.0, 5.2, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
      stroke(2.4, 0.95); ctx.beginPath(); ctx.arc(78, 164, 2.6, 0, Math.PI * 2); ctx.fillStyle = line ? 'rgba(116,236,255,0.95)' : 'rgba(84,40,8,0.95)'; ctx.fill();
    } else if (catId === 'lock') {
      // 长命锁：如意云头边框 + 内圈 + 中心寿结 + 四角盘长结
      const rr = (x, y, w, h, r) => { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r); ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath(); ctx.stroke(); };
      stroke(2.6, 0.92); rr(30, 30, 132, 132, 30);
      stroke(1.8, 0.8); rr(41, 41, 110, 110, 22);
      circle(96, 96, 30, 2.4); circle(96, 96, 12, 2.2);
      // 中心十字结 + 斜向寿字几何纹
      stroke(2.4, 0.92);
      for (let i = 0; i < 4; i++) {
        ctx.save(); ctx.translate(96, 96); ctx.rotate(i * Math.PI / 2);
        ctx.beginPath(); ctx.moveTo(0, -27); ctx.lineTo(0, -15); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-8, -21); ctx.lineTo(8, -21); ctx.stroke();
        ctx.restore();
      }
      // 四角回卷云纹
      for (let sx of [-1, 1]) for (let sy of [-1, 1]) {
        const cx = 96 + sx * 51, cy = 96 + sy * 51;
        stroke(2.0, 0.85); ctx.beginPath(); ctx.arc(cx, cy, 10, 0, Math.PI * 1.45); ctx.stroke();
      }
    } else {
      // 佛像牌：头光双环 + 肉髻/面部 + 双肩 + 莲座
      circle(96, 70, 42, 2.6); circle(96, 70, 33, 2.0);
      circle(96, 68, 20, 2.4);
      circle(96, 38, 8.5, 2.2);
      stroke(2.4, 0.92);
      ctx.beginPath(); ctx.moveTo(54, 128); ctx.quadraticCurveTo(96, 96, 138, 128); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(60, 143); ctx.quadraticCurveTo(96, 118, 132, 143); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(96, 90); ctx.lineTo(96, 112); ctx.stroke();
      // 莲座花瓣
      for (let i = 0; i < 7; i++) {
        const a = (-1 + i / 3) * 0.5;
        ctx.save(); ctx.translate(96, 150); ctx.rotate(a * 0.55);
        stroke(2.0, 0.85); ctx.beginPath(); ctx.ellipse(0, -5, 5.5, 12, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
    }
  }
  function paintSpMasked(catId, map, invert, style, targetCtx) {
    const W = 192, H = 192;
    spArtCtx.clearRect(0, 0, W, H);
    spArtCtx.save();
    applySpClip(spArtCtx, catId);
    drawSpMotif(spArtCtx, catId, style);
    spArtCtx.restore();
    // 由 96×24 工艺覆盖数据生成遮罩，双线性放大后只揭示已刻/未刻部分
    const mctx = spMaskCanvas.getContext('2d');
    const idata = mctx.createImageData(NX, NZ);
    for (let k = 0; k < NX * NZ; k++) {
      const ev = map ? Math.max(0, Math.min(1, map[k])) : 0;
      const a = invert ? (1 - ev) : ev;
      idata.data[k * 4] = 255; idata.data[k * 4 + 1] = 255; idata.data[k * 4 + 2] = 255;
      idata.data[k * 4 + 3] = Math.round(a * 255);
    }
    mctx.putImageData(idata, 0, 0);
    spMaskCtx2.clearRect(0, 0, W, H);
    spMaskCtx2.imageSmoothingEnabled = true;
    spMaskCtx2.drawImage(spMaskCanvas, 0, 0, W, H);
    spArtCtx.globalCompositeOperation = 'destination-in';
    spArtCtx.drawImage(spMaskCanvas2, 0, 0);
    spArtCtx.globalCompositeOperation = 'source-over';
    targetCtx.drawImage(spArtCanvas, 0, 0);
  }

  function updateSpecialOverlay(catId, cr, mode) {
    const cfgO = SP_OV[catId];
    if (!cfgO || !cr || (mode !== 'engrave' && mode !== 'polish')) { spOvMesh.visible = false; return; }
    // 先把贴片放到与完整模型一致的位置和朝向，供指针拾取与后续显示共用
    spOvMesh.scale.set(cfgO.w, cfgO.h, 1);
    spOvMesh.position.set(0, cfgO.y, cfgO.z);
    spOvMesh.rotation.z = (catId === 'necklace') ? -Math.PI / 2 : 0;
    // 项链已取消精雕：链节与吊坠的镜面变化由材质 roughness 直接表现；不叠加方形贴片，避免游离白斑和逐帧纹理上传卡顿
    if (catId === 'necklace') { spOvMesh.visible = false; return; }
    spOvMesh.visible = true;
    const ver = cr.version || 0;
    // 覆盖度按 4% 分桶刷新：原来每 1% 就重绘 192x192 并上传纹理，手机抛光时明显卡顿
    const pv = (cr.polishMetrics ? Math.floor((cr.polishMetrics().coverage || 0) * 25) : 0);
    const key = mode === 'polish'
      ? (catId + '|polish|' + pv + '|' + ((cr.burnWarn || 0) > 0.35 ? 1 : 0))
      : (catId + '|engrave|' + ver + '|' + (cr.engraveDefect ? cr.engraveDefect.length : 0));
    if (key === spOvKey) return;
    spOvKey = key;
    const W = 192, H = 192, ctx = spOvCtx;
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    applySpClip(ctx, catId);
    const egMap = cr.engraveMap, defect = cr.engraveDefect, rough = cr.rough, burned = cr.burned;
    const sample = (arr, ci, cj) => {
      if (!arr) return 0;
      ci = Math.max(0, Math.min(NX - 1.001, ci)); cj = Math.max(0, Math.min(NZ - 1.001, cj));
      const i0 = Math.floor(ci), j0 = Math.floor(cj), fu = ci - i0, fv = cj - j0;
      const a = arr[i0 * NZ + j0], b = arr[(i0 + 1) * NZ + j0], c2 = arr[i0 * NZ + j0 + 1], d2 = arr[(i0 + 1) * NZ + j0 + 1];
      return (a * (1 - fu) + b * fu) * (1 - fv) + (c2 * (1 - fu) + d2 * fu) * fv;
    };
    const hash = (x, y) => { const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return s - Math.floor(s); };
    if (mode === 'engrave') {
      ctx.restore();
      // 未刻区域显示青蓝线稿指引；已刻区域换成深金沟槽 + 窄高光，干净不脏
      paintSpMasked(catId, egMap, true, 'guide', ctx);
      paintSpMasked(catId, egMap, false, 'groove', ctx);
      // 偏离纹样的乱刀瑕疵：只保留稀疏细痕
      ctx.save(); applySpClip(ctx, catId);
      for (let py = 4; py < H - 4; py += 4) for (let px = 4; px < W - 4; px += 4) {
        const ci = (px / W) * (NX - 1), cj = (1 - py / H) * (NZ - 1);
        if (sample(defect, ci, cj) > 0.16 && hash(px, py) < 0.18) {
          ctx.strokeStyle = 'rgba(132,48,20,0.55)'; ctx.lineWidth = 0.9;
          ctx.beginPath(); ctx.moveTo(px - 2, py + 1.6); ctx.lineTo(px + 2.4, py - 1.4); ctx.stroke();
        }
      }
      ctx.restore();
      spOvTex.needsUpdate = true;
      return;
    }
    // 抛光层：保留氧化发乌、镜面亮斑与烧糊表现
    for (let py = 2; py < H - 2; py += 2) {
      for (let px = 2; px < W - 2; px += 2) {
        const u = px / W, v = 1 - py / H;
        const fade = Math.max(0, Math.min(1, Math.min((u - 0.04) / 0.12, (0.96 - u) / 0.12), Math.min((v - 0.04) / 0.12, (0.96 - v) / 0.12)));
        if (fade <= 0.01) continue;
        const ci = u * (NX - 1), cj = v * (NZ - 1);
        const bi = Math.round(ci), bj = Math.round(cj), bk = Math.max(0, Math.min(N - 1, bi * NZ + bj));
        if (burned && burned[bk]) {
          ctx.fillStyle = 'rgba(40,18,8,' + (0.62 * fade).toFixed(3) + ')'; ctx.fillRect(px, py, 2.4, 2.4);
        } else {
          const rv = sample(rough, ci, cj);
          if (rv < 0.36) {
            const a = Math.min(0.24, (0.36 - rv) * 0.72) * fade;
            ctx.fillStyle = 'rgba(255,247,216,' + a.toFixed(3) + ')'; ctx.fillRect(px, py, 2.2, 2.2);
            if (rv < 0.16 && hash(px * 1.7, py) < 0.10) {
              ctx.strokeStyle = 'rgba(255,255,244,' + (0.42 * fade).toFixed(3) + ')';
              ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(px - 2.4, py + 2.0); ctx.lineTo(px + 2.6, py - 2.0); ctx.stroke();
            }
          }
        }
      }
    }
    ctx.restore();
    spOvTex.needsUpdate = true;
  }
  let specialWorkHolder = null, specialWorkModel = null, specialWorkCat = '';
  function ensureSpecialWorkModel(catId) {
    if (specialWorkCat === catId && specialWorkModel) return;
    while (specialWorkGrp.children.length) {
      const ch = specialWorkGrp.children.pop();
      if (ch === spOvMesh) continue;
      ch.traverse((o) => { if (o.isMesh && o.geometry && o.geometry.dispose) o.geometry.dispose(); });
    }
    specialWorkHolder = new THREE.Group();
    // 竖屏下 workGroup.rotation.y=π/2 会让平面模型横躺；项链再转 -90° 让吊坠落在屏幕下方
    specialWorkHolder.rotation.z = (catId === 'necklace') ? -Math.PI / 2 : 0;
    specialWorkModel = makeJewelryModel(catId, specialWorkMat);
    specialWorkHolder.add(specialWorkModel);
    specialWorkGrp.add(specialWorkHolder);
    spOvMesh.visible = false;
    specialWorkGrp.add(spOvMesh);
    spOvKey = '';
    specialWorkCat = catId;
  }

  function syncWork(bendP, craftRef) {
    const cr = craftRef || craft;
    const h = cr.h, temp = cr.temp, rough = cr.rough, burned = cr.burned;
    const egMap = cr.engraveMap, egMask = cr.engraveMask;
    // 评分仍按 CFG.engrave.DEPTH 计算；网格位移单独收敛到更真实的浅刻槽，避免 96×24 网格被拉成锯齿
    const egDepthScale = Math.min(0.034, ((CFG.engrave && CFG.engrave.DEPTH) ? CFG.engrave.DEPTH : 0.068) * 0.36);
    const cat = cr.catMeta ? cr.catMeta() : { id: 'bangle', shape: 'ring', lengthScale: 1, widthScale: 1, thickScale: 1 };
    const shape = cat.shape || 'ring';
    curShape = shape;
    const isSpecialRes = cat.id === 'lock' || cat.id === 'buddha' || cat.id === 'necklace';
    const wScale = (cr.spec && cr.spec.widthScale) ? cr.spec.widthScale : 1.0;
    const lScale = cat.lengthScale || 1.0;
    const tScale = cat.thickScale || 1.0;
    const Lcat = L * lScale;
    Wcur = BASE_W * (cat.widthScale || 1.0) * wScale;
    let Hcat = H0 * tScale;
    if (cat.id === 'ring') {
      // 戒指戒圈收细：避免工作台模型变成厚重的橙色甜甜圈
      Wcur *= 0.62; Hcat *= 0.50;
    }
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
      pendantBail.visible = shape === 'plaque' && p > 0.72 && !isSpecialRes;
      pendantHalo.visible = shape === 'plaque' && p > 0.72 && !isSpecialRes;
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
      chainLinkGrp.visible = false;
      chainPendant.visible = false;
      chainPendantBail.visible = false;
    } else {
      // 环状弯折：手镯/戒指 360° 全闭圆；耳环 305° 流光 C 圈带锥度；项链 220° 编链弧
      const maxArc = shape === 'chain' ? Math.PI * 1.22 : (shape === 'hoop' ? Math.PI * 1.70 : Math.PI * 2);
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
      ringMount.visible = false; // 素圈工序不叠加旧戒托，避免抛光台旁出现游离金色楔块
      earringWire.visible = shape === 'hoop' && p > 0.72;
      earringDrop.visible = shape === 'hoop' && p > 0.72;
      if (earringWire.visible) {
        earringWire.position.set(0, yBase, czOff + R * 0.88);
        earringWire.rotation.set(Math.PI / 2, 0, -Math.PI * 0.08);
        earringDrop.position.set(0, yBase, czOff - R - Hcat * 0.52 - 0.14);
        earringDrop.rotation.set(Math.PI / 2, 0, 0);
      }
      // 项链：旧程序化编链只用于 2D 备用路径；3D 特殊品类用 specialWorkModel，避免两套模型叠在一起
      const legacyChain = shape === 'chain' && !isSpecialRes;
      chainLinkGrp.visible = legacyChain;
      if (legacyChain) {
        const nL = chainLinks.length;
        const shown = Math.max(0, Math.min(nL, Math.ceil(p * nL + 0.001)));
        for (let k = 0; k < nL; k++) {
          const lk = chainLinks[k];
          lk.visible = k < shown && p > 0.12;
          if (!lk.visible) continue;
          const uu = nL > 1 ? k / (nL - 1) : 0.5;
          const aa = (uu - 0.5) * A;
          lk.position.set(R * Math.sin(aa), yBase + 0.055, czOff - R * Math.cos(aa));
          lk.rotation.set(k % 2 ? Math.PI / 2 : 0, -aa, k % 2 ? 0 : Math.PI / 2);
        }
        const showPendant = legacyChain && p > 0.72;
        chainPendant.visible = showPendant;
        chainPendantBail.visible = showPendant;
        if (showPendant) {
          const pz = czOff - R - Hcat * 0.55;
          chainPendant.position.set(0, yBase + 0.02, pz);
          chainPendant.scale.setScalar(1 + (1 - p) * 0.8);
          chainPendantBail.position.set(0, yBase + 0.06, pz + Hcat * 0.42);
          chainPendantBail.rotation.x = Math.PI / 2;
        }
      } else {
        chainPendant.visible = false;
        chainPendantBail.visible = false;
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
    const egDef = cr.engraveDefect || null;
    for (let k = 0; k < N; k++) {
      const ev = egMap ? egMap[k] : 0;
      const em = egMask ? egMask[k] : 0;
      const df = egDef ? egDef[k] : 0;
      // 取雕刻深度的局部梯度，给沟槽肩部增加窄而克制的金色切削高光。
      const ei = Math.floor(k / NZ), ej = k % NZ;
      const eL = egMap ? egMap[Math.max(0, ei - 1) * NZ + ej] : 0;
      const eR = egMap ? egMap[Math.min(NX - 1, ei + 1) * NZ + ej] : 0;
      const eD = egMap ? egMap[ei * NZ + Math.max(0, ej - 1)] : 0;
      const eU = egMap ? egMap[ei * NZ + Math.min(NZ - 1, ej + 1)] : 0;
      const egRim = Math.min(1, Math.hypot(eR - eL, eU - eD) * 3.2);
      if (cr.stage === 'melt') {
        tempColor(temp[k], _c);
      } else if (showHeatCue) {
        const diff = h[k] - targetH;
        if (diff > 0.04) {
          const f = Math.min(1, (diff - 0.04) / 0.22);
          _c[0] = 0.94 - f * 0.16; _c[1] = 0.72 - f * 0.24; _c[2] = 0.30 - f * 0.14;
        } else if (diff < -0.05) {
          const f = Math.min(1, (-0.05 - diff) / 0.18);
          _c[0] = 0.98; _c[1] = 0.72 - f * 0.34; _c[2] = 0.32 - f * 0.18;
        } else {
          _c[0] = 1.0; _c[1] = 0.88; _c[2] = 0.46;
        }
      } else if (cr.stage === 'engrave') {
        if (ev > 0.06) {
          // 已雕刻凹槽：深褐金槽底，和亮金表面形成明显明暗凹差
          _c[0] = 0.44 - ev * 0.22;
          _c[1] = 0.25 - ev * 0.14;
          _c[2] = 0.05 - ev * 0.02;
        } else if (em > 0.25) {
          // 激光描线指引轮廓
          _c[0] = 0.52; _c[1] = 0.94; _c[2] = 1.0;
        } else {
          _c[0] = 0.99; _c[1] = 0.82; _c[2] = 0.42;
        }
      } else if (burned && burned[k]) {
        _c[0] = 0.34; _c[1] = 0.16; _c[2] = 0.07;
      } else if (cr.stage === 'polish') {
        // 氧化发乌 → 镜面足金：暗哑区更沉，抛亮区拉满高饱和亮金
        const dull = Math.max(0, Math.min(1, (rough[k] - 0.10) / 0.52));
        // 未抛光区用哑光香槟金氧化膜，而不是高饱和橙铜色
        _c[0] = 0.84 - dull * 0.16;
        _c[1] = 0.80 - dull * 0.18;
        _c[2] = 0.64 - dull * 0.16;
      } else {
        _c[0] = 0.99; _c[1] = 0.82; _c[2] = 0.42;
      }
      if (cr.stage !== 'engrave' && ev > 0.05) {
        const sh = 1 - ev * 0.48;
        _c[0] *= sh; _c[1] *= sh; _c[2] *= sh * 0.90;
      }
      if (cr.stage === 'engrave' && ev > 0.035) {
        // 沟槽边缘反射暖金切削光，沟底保持深色；不改实际雕刻深度和评分数据。
        const rim = egRim * Math.min(1, ev * 2.4);
        _c[0] += (1.0 - _c[0]) * rim * 0.30;
        _c[1] += (0.72 - _c[1]) * rim * 0.24;
        _c[2] += (0.30 - _c[2]) * rim * 0.18;
      }
      // 偏离纹样的乱刀划痕：始终保留为暗红褐瑕疵，抛亮后也看得见
      if (df > 0.025) {
        const f = Math.min(1, df * 1.5);
        _c[0] = _c[0] * (1 - f * 0.72) + 0.30 * f * 0.72;
        _c[1] = _c[1] * (1 - f * 0.78) + 0.15 * f * 0.78;
        _c[2] = _c[2] * (1 - f * 0.82) + 0.07 * f * 0.82;
      }
      colArr[k * 3] = _c[0]; colArr[k * 3 + 1] = _c[1]; colArr[k * 3 + 2] = _c[2];
      colArr[(N + k) * 3] = _c[0] * 0.74; colArr[(N + k) * 3 + 1] = _c[1] * 0.74; colArr[(N + k) * 3 + 2] = _c[2] * 0.74;
      // 切削沟底保留轻微哑光，与抛光平面形成材质反差，细节随雕刻深度自然增强。
      const grooveRough = cr.stage === 'engrave' ? Math.max(rough[k], Math.min(0.72, 0.34 + ev * 0.30)) : rough[k];
      const rv = Math.round(Math.max(0, Math.min(1, (burned && burned[k]) ? Math.max(0.84, grooveRough) : grooveRough)) * 255);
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
  let giftRevealT = 0, giftRevealActive = false;
  const standLight = new THREE.PointLight(0xfff2db, 0, 15, 2); standLight.position.set(-3.5, 5.2, 3.5); scene.add(standLight);

  // ---- 成品专属精品陈列台：黑曜石底座、香槟金双层转盘与品类适配托座 ----
  // 与工件分离，避免改变加工网格、命中坐标和成品检查手势。
  const displayStage = new THREE.Group();
  displayStage.position.set(-4.2, GROUND, 2.2);
  const displayDarkMat = new THREE.MeshStandardMaterial({ color: 0x202a35, roughness: 0.34, metalness: 0.34, envMapIntensity: 1.15 });
  const displayVelvetMat = new THREE.MeshStandardMaterial({ color: 0x344052, roughness: 0.88, metalness: 0.02 });
  const displayBase = new THREE.Mesh(new THREE.CylinderGeometry(1.72, 1.88, 0.28, 64), displayDarkMat);
  displayBase.position.y = 0.14; displayStage.add(displayBase);
  const displayBaseTrim = new THREE.Mesh(new THREE.TorusGeometry(1.72, 0.035, 10, 72), brassMat);
  displayBaseTrim.rotation.x = Math.PI / 2; displayBaseTrim.position.y = 0.29; displayStage.add(displayBaseTrim);
  const displayTop = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.58, 0.12, 64), displayVelvetMat);
  displayTop.position.y = 0.34; displayStage.add(displayTop);
  const displayTopRim = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.022, 8, 72), goldPolishMat);
  displayTopRim.rotation.x = Math.PI / 2; displayTopRim.position.y = 0.405; displayStage.add(displayTopRim);
  const displayInlay = new THREE.Mesh(new THREE.CircleGeometry(1.28, 64), new THREE.MeshStandardMaterial({ color: 0x596273, roughness: 0.72, metalness: 0.08 }));
  displayInlay.rotation.x = -Math.PI / 2; displayInlay.position.y = 0.407; displayStage.add(displayInlay);
  // 八枚微型黄铜定位钉形成精密珠宝展台的环形刻度。
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2;
    const pin = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), brassMat);
    pin.position.set(Math.cos(a) * 1.16, 0.435, Math.sin(a) * 1.16);
    displayStage.add(pin);
  }
  // 中央软垫按品类切换：戒指托、环形托、耳饰双托、吊坠/长命锁托。
  const displaySupports = {};
  const supportPillow = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.20, 0.82), displayVelvetMat);
  supportPillow.position.set(0, 0.57, 0);
  supportPillow.rotation.x = -0.06;
  displaySupports.ring = new THREE.Group(); displaySupports.ring.add(supportPillow.clone());
  const ringCushion = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.36, 0.42, 28), displayDarkMat);
  ringCushion.position.set(0, 0.78, 0); displaySupports.ring.add(ringCushion);
  displaySupports.bangle = new THREE.Group(); displaySupports.bangle.add(supportPillow.clone());
  const bangleRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.15, 24), displayDarkMat);
  bangleRoll.position.set(0, 0.92, 0); displaySupports.bangle.add(bangleRoll);
  displaySupports.stud = new THREE.Group();
  for (const x of [-0.34, 0.34]) {
    const studPad = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.23, 0.18, 20), displayDarkMat);
    studPad.position.set(x, 0.55, 0); displaySupports.stud.add(studPad);
  }
  displaySupports.earring = new THREE.Group(); displaySupports.earring.add(supportPillow.clone());
  const earringBar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.10, 0.12), brassMat);
  earringBar.position.set(0, 0.88, -0.12); displaySupports.earring.add(earringBar);
  displaySupports.pendant = new THREE.Group(); displaySupports.pendant.add(supportPillow.clone());
  const pendantRest = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.72, 0.16), displayDarkMat);
  pendantRest.position.set(0, 0.88, -0.22); displaySupports.pendant.add(pendantRest);
  displaySupports.necklace = new THREE.Group();
  const necklaceBust = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.58, 0.90, 28), displayVelvetMat);
  necklaceBust.position.set(0, 0.88, -0.28); displaySupports.necklace.add(necklaceBust);
  displaySupports.lock = new THREE.Group(); displaySupports.lock.add(supportPillow.clone());
  const lockRest = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.16, 0.28), displayDarkMat);
  lockRest.position.set(0, 0.72, 0); displaySupports.lock.add(lockRest);
  displaySupports.buddha = displaySupports.pendant.clone();
  for (const g of Object.values(displaySupports)) { g.visible = false; displayStage.add(g); }
  scene.add(displayStage);
  const displayAccentLight = new THREE.PointLight(0xffe4ae, 0, 12, 2);
  displayAccentLight.position.set(-4.2, 4.6, 2.0); scene.add(displayAccentLight);
  let activeDisplaySupport = '';

  const weldLight = new THREE.PointLight(0xffe7a8, 0, 16, 2); weldLight.position.set(0, 1.8, 0); scene.add(weldLight);
  const polishLight = new THREE.PointLight(0xfff6e5, 0, 10, 2); scene.add(polishLight);
  // 抛光专用移动软箱反射光：在金面上扫出连续高光，帮助玩家读出抛光前后的粗糙度差异。
  const polishSweepLight = new THREE.DirectionalLight(0xffedcf, 0);
  polishSweepLight.position.set(0, 7.5, 5.5);
  polishSweepLight.target.position.set(0, GROUND + 0.25, 0);
  scene.add(polishSweepLight, polishSweepLight.target);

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
  // 火枪以喷嘴尖端为本地坐标基准（y=0.85），整枪在 1 倍火焰长度时火舌尖端正好落在 group 原点；
  // 摆放时把 group 原点贴到指针命中的金面，这样火舌与坩埚/金料不会错位。
  const torch = new THREE.Group();
  const torchTankMat = new THREE.MeshStandardMaterial({ color: 0x2f3a48, roughness: 0.42, metalness: 0.7 });
  const torchTank = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 1.55, 20), torchTankMat);
  torchTank.position.set(0.78, 2.02, 0); torchTank.rotation.z = -0.95; torch.add(torchTank);
  const tankCap = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.30, 0.34, 16), brassMat);
  tankCap.position.set(0.26, 1.86, 0); tankCap.rotation.z = -0.62; torch.add(tankCap);
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.14, 1.12, 14), brassMat);
  nozzle.position.set(0.10, 1.40, 0); nozzle.rotation.z = -0.22; torch.add(nozzle);
  const nozzleTip = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.11, 0.16, 14), brassMat);
  nozzleTip.position.set(0.0, 0.88, 0); torch.add(nozzleTip);
  const flameAnchor = new THREE.Group(); flameAnchor.position.set(0, 0.85, 0); torch.add(flameAnchor);
  const flameGeo = new THREE.ConeGeometry(0.25, 0.85, 16, 1, true); flameGeo.rotateX(Math.PI); flameGeo.translate(0, -0.425, 0);
  const flame = new THREE.Mesh(flameGeo, new THREE.MeshBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.78, depthWrite: false, side: THREE.DoubleSide }));
  flame.renderOrder = 10; flameAnchor.add(flame);
  const flameCoreGeo = new THREE.ConeGeometry(0.11, 0.52, 12, 1, true); flameCoreGeo.rotateX(Math.PI); flameCoreGeo.translate(0, -0.26, 0);
  const flameCore = new THREE.Mesh(flameCoreGeo, new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide }));
  flameCore.renderOrder = 11; flameAnchor.add(flameCore);
  const flameBlueGeo = new THREE.ConeGeometry(0.08, 0.26, 10, 1, true); flameBlueGeo.rotateX(Math.PI); flameBlueGeo.translate(0, -0.13, 0);
  const flameBlue = new THREE.Mesh(flameBlueGeo, new THREE.MeshBasicMaterial({ color: 0x60a5fa, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
  flameBlue.renderOrder = 12; flameAnchor.add(flameBlue);
  const torchLight = new THREE.PointLight(0x60a5fa, 0, 12, 2); torchLight.position.y = 0.30; torch.add(torchLight);
  torch.scale.setScalar(0.68);
  torch.visible = false; scene.add(torch);

  const PN = 48; const pPos = new Float32Array(PN * 3), pLife = new Float32Array(PN), pVel = new Float32Array(PN * 3);
  for (let i = 0; i < PN; i++) pPos[i * 3 + 1] = -20;
  const pGeo = new THREE.BufferGeometry(); const pAttr = new THREE.BufferAttribute(pPos, 3); pAttr.setUsage(THREE.DynamicDrawUsage); pGeo.setAttribute('position', pAttr);
  const particles = new THREE.Points(pGeo, new THREE.PointsMaterial({ color: 0x93c5fd, size: 0.15, transparent: true, opacity: 0.85, depthWrite: false })); particles.frustumCulled = false; scene.add(particles);

  // 金匠平衡锤：锤面底面落在本地 y=0，缩放后与工件表面精确接触
  const hammer = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 3.1, 14), new THREE.MeshStandardMaterial({ color: 0x7a4a22, roughness: 0.5, metalness: 0.08 }));
  handle.position.set(0, 0.42, 1.88); handle.rotation.x = Math.PI / 2 - 0.13; hammer.add(handle);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.95, 14), new THREE.MeshStandardMaterial({ color: 0x2d2a2a, roughness: 0.8, metalness: 0.05 }));
  grip.position.set(0, 0.61, 2.72); grip.rotation.x = Math.PI / 2 - 0.13; hammer.add(grip);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.30, 16), brassMat);
  collar.position.set(0, 0.42, 0.38); collar.rotation.x = Math.PI / 2; hammer.add(collar);
  const headMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, metalness: 0.88, roughness: 0.34, envMapIntensity: 1.1 });
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.82, 1.42), headMat); head.position.set(0, 0.42, 0); hammer.add(head);
  const face = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.37, 0.20, 20), headMat); face.position.set(0, 0.10, 0); hammer.add(face);
  const faceCap = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.33, 0.045, 20), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.98, roughness: 0.12, envMapIntensity: 1.8 }));
  faceCap.position.set(0, 0.022, 0); hammer.add(faceCap);
  hammer.scale.setScalar(0.43);
  hammer.visible = false; scene.add(hammer);

  // 电动旋转抛光笔（修手机感十足的握笔型打磨工具）
  const rotaryPen = new THREE.Group();
  const penGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.17, 2.0, 20), new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.38, metalness: 0.55, envMapIntensity: 1.1 }));
  penGrip.position.set(0.66, 1.02, 0); penGrip.rotation.z = -0.52; rotaryPen.add(penGrip);
  const penBand = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.16, 20), brassMat);
  penBand.position.set(0.86, 1.42, 0); penBand.rotation.z = -0.52; rotaryPen.add(penBand);
  const penChuck = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.08, 0.72, 16), chromeMat);
  penChuck.position.set(0.19, 0.27, 0); penChuck.rotation.z = -0.52; rotaryPen.add(penChuck);
  // 棉布抛光轮中心就在本地原点，半径 0.34（缩放后 0.17）即接触面
  const buffTip = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.27, 0.34, 24), new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.86, metalness: 0.02 }));
  buffTip.rotation.z = -0.52; rotaryPen.add(buffTip);
  const buffCore = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.36, 16), chromeMat);
  buffCore.rotation.z = -0.52; rotaryPen.add(buffCore);
  rotaryPen.scale.setScalar(0.34);
  rotaryPen.visible = false; scene.add(rotaryPen);

  // 高频微雕电刻笔（深蓝钛身 + 金铜环 + 旋转金刚石微雕针）
  const engravePen = new THREE.Group();
  const egBody = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 1.85, 20), new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.3, metalness: 0.55 }));
  egBody.position.set(0.62, 0.94, 0); egBody.rotation.z = -0.48; engravePen.add(egBody);
  const egRing = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.16, 18), brassMat);
  egRing.position.set(0.23, 0.34, 0); egRing.rotation.z = -0.48; engravePen.add(egRing);
  const egChuck = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.07, 0.34, 16), chromeMat);
  egChuck.position.set(0.11, 0.16, 0); egChuck.rotation.z = -0.48; engravePen.add(egChuck);
  // 微雕针尖（0.03, 0.02），整支笔按 0.52 缩放，笔尖几乎贴着工件表面落刀
  const burTip = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.24, 12), new THREE.MeshStandardMaterial({ color: 0xe5edf7, metalness: 0.98, roughness: 0.08, envMapIntensity: 1.9 }));
  burTip.position.set(0.03, 0.04, 0); burTip.rotation.z = Math.PI - 0.48; engravePen.add(burTip);
  engravePen.scale.setScalar(0.40);
  const engraveLight = new THREE.PointLight(0x93c5fd, 0, 10, 2);
  scene.add(engraveLight);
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
    const lxJ = (i - 2.5) * 0.80;
    const holder = new THREE.Group();
    holder.position.set(lxJ, 1.52, 0.12);
    holder.visible = false;
    jewelCab.add(holder);
    jewelShowSlots.push({ grp: holder, cat: '' });
  }
  function fillJewelSlot(i, catId) {
    const slot = jewelShowSlots[i];
    if (!slot || slot.cat === catId) return;
    while (slot.grp.children.length) {
      const ch = slot.grp.children.pop();
      ch.traverse((o) => { if (o.isMesh && o.geometry && o.geometry.dispose) o.geometry.dispose(); });
    }
    let model;
    if (catId && catId !== 'empty') model = makeJewelryModel(catId, goldPolishMat);
    else return;
    const SHOW_SCALE = { bangle: 0.62, ring: 0.78, stud: 0.90, earring: 0.86, pendant: 0.76, necklace: 0.66, lock: 0.68, buddha: 0.74 };
    const SHOW_Y = { bangle: 0.0, ring: -0.14, stud: -0.18, earring: -0.10, pendant: -0.05, necklace: 0.07, lock: 0.0, buddha: 0.01 };
    model.scale.setScalar(SHOW_SCALE[catId] || 0.7);
    model.position.y = SHOW_Y[catId] || 0;
    slot.grp.add(model); slot.cat = catId;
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

  function updateCamera(dt, md, stage, recArg, craftRef) {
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
      const meltCasting = craftRef && craftRef.meltPhase === 'cast';
      const meltDone = craftRef && craftRef.meltPhase === 'done';
      if (meltCasting) {
        // 浇铸镜头：从侧上方看，能读出坩埚倾角、浇注流与模槽逐格充填（正对坩埚口会看不到倾斜）
        const dmc = Math.max(d, portrait ? 19.2 : 11.8);
        const aimOff = craftRef.castAim != null ? (craftRef.castAim - 0.5) * 1.2 : 0;
        if (portrait) {
          _camDesired.set(2.8 + aimOff, dmc * 0.36, dmc * 0.80);
          _lookDesired.set(0.75 + aimOff * 0.25, 0.96, 1.85);
        } else {
          _camDesired.set(3.2 + aimOff, dmc * 0.42, dmc * 0.84);
          _lookDesired.set(0.85 + aimOff * 0.4, 0.90, 1.85);
        }
      } else if (meltDone) {
        // 淬火镜头：切到水盆近景，看清铸条入水、蒸汽与降温
        if (portrait) {
          _camDesired.set(-3.8, 7.6, 10.8);
          _lookDesired.set(-4.9, 1.30, 2.80);
        } else {
          _camDesired.set(-3.4, 6.0, 9.2);
          _lookDesired.set(-4.8, 1.20, 2.80);
        }
      } else {
        // 熔金镜头：竖屏按坩埚+条模宽度拉远，完整看到碎金堆、火枪与坩埚
        const dm = Math.max(d, portrait ? 20.0 : 12.0);
        if (portrait) {
          _camDesired.set(0.0, dm * 0.86, dm * 0.50);
          _lookDesired.set(0.15, 0.55, 1.65);
        } else {
          _camDesired.set(-1.2, dm * 0.74, dm * 0.86);
          _lookDesired.set(-1.1, 0.58, 1.45);
        }
      }
    } else if (stage === 'hammer') {
      // 锻打镜头：拉远到铁砧+金条+锤同框，避免锤头占满屏幕
      const dmh = Math.max(d, portrait ? 10.2 : 7.6);
      _camDesired.set(0.10, dmh * 0.68, dmh * 0.80);
      _lookDesired.set(0.03, 0.32, 0.22);
    } else if (stage === 'bend') {
      const db = Math.max(3.8, Math.min(d * 0.58, 6.6));
      _camDesired.set(0, db * 0.82, db * 0.62);
      _lookDesired.set(0, 0.22, 0);
    } else if (stage === 'engrave' || stage === 'polish') {
      // 精雕/抛光镜头：收紧一档让环件占屏约 1/2 宽；平面件抬高观看，避免裁切
      const flatShape = curShape === 'stud' || curShape === 'plaque';
      const isNeckCam = craftRef && craftRef.category === 'necklace';
      if (isNeckCam) {
        // 项链横向平铺：略微俯视居中，给右侧抛光笔留空间但不裁掉链圈
        const dn = portrait ? 5.2 : 5.6;
        _camDesired.set(0.15, dn * 0.80, dn * 0.56);
        _lookDesired.set(0.0, 0.16, -0.02);
      } else if (flatShape) {
        const df = Math.max(portrait ? 6.8 : 5.9, Math.min(d * 0.62, 8.0));
        _camDesired.set(0.55, df * 0.58, df * 0.74);
        _lookDesired.set(0.02, portrait ? 1.5 : 1.32, 0.10);
      } else {
        const de = Math.max(portrait ? 3.35 : 2.85, Math.min(d * 0.34, portrait ? 4.4 : 4.0));
        _camDesired.set(0.40, de * 0.58, de * 0.74);
        _lookDesired.set(0.02, portrait ? 0.50 : 0.45, 0.06);
      }
    } else {
      _camDesired.set(0, d * 0.62, d * 0.74);
      _lookDesired.set(-0.3, 0.55, 0.4);
    }

    // 工序电影化镜头：轻微的轨道呼吸与构图偏移，保持指针命中区域稳定，不改变玩法相机逻辑。
    if (md === 'work') {
      if (stage === 'melt') {
        _camDesired.x += Math.sin(time * 0.34) * 0.075;
        _camDesired.y += Math.sin(time * 0.27 + 0.6) * 0.035;
        _lookDesired.x += Math.sin(time * 0.34 + 0.4) * 0.035;
      } else if (stage === 'hammer' || stage === 'bend') {
        const cadence = stage === 'hammer' ? 0.42 : 0.30;
        _camDesired.x += Math.sin(time * cadence) * 0.055;
        _camDesired.z += Math.cos(time * cadence * 0.72) * 0.035;
        _lookDesired.x += Math.sin(time * cadence + 0.5) * 0.025;
      } else if (stage === 'engrave' || stage === 'polish') {
        _camDesired.x += Math.sin(time * 0.24) * 0.035;
        _camDesired.y += Math.sin(time * 0.31 + 0.8) * 0.025;
        _lookDesired.x += Math.sin(time * 0.24 + 0.6) * 0.018;
      }
    } else if (md === 'result' || md === 'done') {
      // 成品展示采用缓慢的侧向环绕感，配合既有金属环境反射，不旋转工件本身。
      const revealPhase = time * 0.16;
      _camDesired.x += Math.sin(revealPhase) * (portrait ? 0.18 : 0.26);
      _camDesired.z += (Math.cos(revealPhase) - 1) * (portrait ? 0.10 : 0.14);
      _lookDesired.x += Math.sin(revealPhase + 0.35) * 0.045;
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
    if (md === 'shop' || md === 'order') {
      // 店铺待机镜头加入极轻的呼吸式构图漂移，避免静态监控镜头感。
      _lookPos.x += Math.sin(time * 0.22) * 0.055;
      _lookPos.y += Math.sin(time * 0.31 + 0.7) * 0.025;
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
    // 特殊品类（项链/长命锁/佛像牌）精雕抛光：指针命中与完整模型同位的贴片平面，
    // 否则 workMesh 已隐藏时射线会落回地面，工具离项链很远且笔刷对不上链节。
    if ((stage === 'polish' || stage === 'engrave') && spOvMesh && spOvMesh.parent && specialWorkGrp && specialWorkGrp.visible) {
      spOvMesh.updateWorldMatrix(true, false);
      const sh = ray.intersectObject(spOvMesh, false);
      if (sh.length) {
        const sp = sh[0].point;
        const ol = spOvMesh.worldToLocal(_localVec.copy(sp));
        return { u: clamp(ol.x + 0.5, 0, 1), v: clamp(ol.y + 0.5, 0, 1), px: sp.x, py: sp.y, pz: sp.z };
      }
      return null;
    }
    if ((stage === 'polish' || stage === 'engrave' || stage === 'hammer') && workMesh.visible) {
      const its = ray.intersectObject(workMesh, false);
      if (its.length) {
        const p = its[0].point;
        if (stage === 'hammer') {
          workGroup.worldToLocal(_localVec.copy(p));
          const hu = _localVec.x / Lcur + 0.5, hv = _localVec.z / Wcur + 0.5;
          if (hu >= -0.03 && hu <= 1.03 && hv >= -0.08 && hv <= 1.08) {
            return { u: clamp(hu, 0, 1), v: clamp(hv, 0, 1), px: p.x, py: p.y, pz: p.z };
          }
          return null;
        }
        const f = its[0].faceIndex; const cells = 2 * (NX - 1) * (NZ - 1);
        let u = 0.5, v = 0.5;
        if (f < cells) { const ci = Math.floor(f / 2); const i = Math.floor(ci / (NZ - 1)), j = ci % (NZ - 1); u = (i + 0.5) / (NX - 1); v = (j + 0.5) / (NZ - 1); }
        return { u, v, px: p.x, py: p.y, pz: p.z };
      }
      return null;
    }
    if (stage === 'melt') {
      // 熔金：直接命中坩埚内真实金料/金池表面，而不是吊在埚口的虚拟平面，
      // 否则俯视镜头下射线会因视差提前命中，导致火焰与金料位置对不上。
      let meltHit = null;
      const meltTargets = meltPool.visible ? [scrapPile, meltPool] : [scrapPile];
      const mh = ray.intersectObjects(meltTargets, true);
      if (mh.length) meltHit = mh[0].point;
      else {
        pickPlane.constant = -(GROUND + 0.42);
        if (ray.ray.intersectPlane(pickPlane, hit)) meltHit = hit;
      }
      if (!meltHit) return null;
      const u = (meltHit.x + 1.5) / 3, v = (meltHit.z + 1.5) / 3;
      // 严格限制在坩埚范围内，越界不响应（修复火焰/拾取溢出坩埚导致的均匀度异常）
      if (u < 0 || u > 1 || v < 0 || v > 1) return null;
      return { u: Math.min(1, u), v: Math.min(1, v), px: meltHit.x, py: meltHit.y, pz: meltHit.z };
    }
    let py = GROUND + 0.3;
    if (stage === 'hammer') py = GROUND + meanH * H0;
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

  function updateSteam(dt, active, ox, oy, oz, spreadX, spreadZ, rate, riseSpeed) {
    if (!active) {
      steamEmitAcc = 0;
      for (let i = 0; i < SN; i++) {
        if (steamLife[i] > 0) { steamLife[i] = 0; steamPos[i * 3 + 1] = -20; }
      }
      steamAttr.needsUpdate = true;
      return;
    }
    // 按真实时间发射蒸汽，避免高帧率下蒸汽过密、低帧率下断续。
    steamEmitAcc += dt * rate;
    while (steamEmitAcc >= 1) {
      steamEmitAcc -= 1;
      let slot = -1;
      for (let i = 0; i < SN; i++) { if (steamLife[i] <= 0) { slot = i; break; } }
      if (slot < 0) break;
      const i3 = slot * 3;
      steamLife[slot] = 0.62 + Math.random() * 0.48;
      steamPos[i3] = ox + (Math.random() - 0.5) * spreadX;
      steamPos[i3 + 1] = oy;
      steamPos[i3 + 2] = oz + (Math.random() - 0.5) * spreadZ;
      steamVel[i3] = (Math.random() - 0.5) * 0.72;
      steamVel[i3 + 1] = riseSpeed * (0.82 + Math.random() * 0.36);
      steamVel[i3 + 2] = (Math.random() - 0.5) * 0.72;
    }
    for (let i = 0; i < SN; i++) {
      if (steamLife[i] <= 0) continue;
      steamLife[i] -= dt;
      const i3 = i * 3;
      const drag = Math.exp(-0.55 * dt);
      steamVel[i3] *= drag;
      steamVel[i3 + 2] *= drag;
      steamVel[i3 + 1] += dt * 0.28;
      steamPos[i3] += steamVel[i3] * dt;
      steamPos[i3 + 1] += steamVel[i3 + 1] * dt;
      steamPos[i3 + 2] += steamVel[i3 + 2] * dt;
      if (steamLife[i] <= 0) steamPos[i3 + 1] = -20;
    }
    steamAttr.needsUpdate = true;
  }
  let lastVer = -1, lastCraft = null, lastSyncStage = '', strikeT = 0, time = 0, prevMode = 'shop', prevStage = 'melt';
  let ptr = { u: 0.5, v: 0.5, px: 0, py: 0, pz: 0 };
  let castAnimT = -1, quenchAnimT = -1, quenchWaveFired = 0, weldFlash = 0;
  let strikePower = 1, strikeDur = 0.17;
  let pendingStrikePoint = null, pendingStrikeImpact = false, pendingStrikeCallback = null;
  let hammerContactT = 0, hammerRippleT = 0;
  const hammerContactMat = new THREE.MeshBasicMaterial({ color: 0xffe3a0, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
  const hammerContactRing = new THREE.Mesh(new THREE.RingGeometry(0.12, 0.23, 32), hammerContactMat);
  hammerContactRing.rotation.x = -Math.PI / 2;
  hammerContactRing.visible = false;
  hammerContactRing.renderOrder = 8;
  scene.add(hammerContactRing);
  const hammerRippleMat = new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
  const hammerRippleRing = new THREE.Mesh(new THREE.RingGeometry(0.19, 0.235, 40), hammerRippleMat);
  hammerRippleRing.rotation.x = -Math.PI / 2;
  hammerRippleRing.visible = false;
  hammerRippleRing.renderOrder = 9;
  scene.add(hammerRippleRing);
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
    strike(u, v, worldPt, power, onImpact) {
      strikePower = clamp(power == null ? 1 : power, 0.4, 1.15);
      strikeDur = strikePower >= 0.8 ? 0.22 : 0.16;
      strikeT = 1; bounceT = strikePower;
      pendingStrikePoint = worldPt ? { px: worldPt.px, py: worldPt.py, pz: worldPt.pz } : null;
      pendingStrikeImpact = true;
      pendingStrikeCallback = typeof onImpact === 'function' ? onImpact : null;
      ptr.u = u; ptr.v = v;
      if (worldPt) { ptr.px = worldPt.px; ptr.py = worldPt.py; ptr.pz = worldPt.pz; }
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
      // 空气微尘沿窗边缓慢漂浮；工序中降低存在感，避免干扰精细操作
      ambientMotes.visible = !inRec;
      const moteVisibility = shopLike ? 1 : 0.58;
      moteMat.opacity = (shopLike ? 0.34 : 0.20);
      for (let i = 0; i < moteCount; i++) {
        const m = moteSeeds[i];
        const driftT = time * m.drift + m.phase;
        moteDummy.position.set(
          m.x + Math.sin(driftT * 0.72) * 0.34,
          0.65 + ((m.y - 0.65 + time * (0.10 + (i % 3) * 0.025)) % 6.9),
          m.z + Math.cos(driftT * 0.54) * 0.24
        );
        const pulse = 0.72 + Math.sin(time * 1.7 + m.phase) * 0.28;
        const s = 0.022 * m.size * pulse * moteVisibility;
        moteDummy.scale.setScalar(s);
        moteDummy.rotation.set(driftT * 0.2, driftT * 0.13, 0);
        moteDummy.updateMatrix();
        ambientMotes.setMatrixAt(i, moteDummy.matrix);
      }
      ambientMotes.instanceMatrix.needsUpdate = true;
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
            it.grp.position.set(it.worldX * (1 - ef * 0.65), it.baseY + 1.15 * ef, it.worldZ + 1.25 * ef);
            it.grp.rotation.set(ef * 0.22, ef * Math.PI * 0.55, ef * 0.12);
            it.grp.scale.setScalar(1 + 0.45 * ef);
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
        jewelShowSlots[i].grp.visible = shopLike && i < (shopState.showcase || 0);
        if (jewelShowSlots[i].grp.visible && shopState.showcaseCats) fillJewelSlot(i, shopState.showcaseCats[i] || 'bangle');
      }
      if (shopLike) {
        applyShopLayout();
        barCab.rotation.y = (portrait ? 0.28 : 0.36) + Math.sin(time * 0.8) * 0.03;
        jewelCab.rotation.y = (portrait ? -0.28 : -0.36) + Math.sin(time * 0.8 + 1.2) * 0.03;
        for (let i = 0; i < jewelShowSlots.length; i++) {
          if (jewelShowSlots[i].grp.visible) jewelShowSlots[i].grp.rotation.y = Math.sin(time * 1.1 + i * 0.9) * 0.28;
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

      updateCamera(dt, md, stage, rec, craftRef);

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
        // 轻微呼吸与眨眼，减少顾客站桩感；幅度克制，避免影响现有表情演出。
        custTorso.scale.y = 1 + Math.sin(time * 2.05) * 0.006;
        const blinkPulse = Math.pow(Math.max(0, Math.sin(time * 0.73 + 0.8)), 34);
        eyeL.scale.y = eyeR.scale.y = 1 - blinkPulse * 0.92;
        browL.rotation.z = browTilt;
        browR.rotation.z = -browTilt;
        const smileK = custReactT > 0 && custReactType === 'happy' ? 1 : (showDeliveryCust ? 0.82 : 0.58);
        mouthMesh.scale.set(1, smileK, 1);
        mouthMesh.rotation.z = Math.PI + (custReactT > 0 && custReactType === 'annoyed' ? 0.28 : 0);
        custArmPivotL.rotation.x = armRotLX;
        custArmPivotR.rotation.x = armRotRX;
        // 手腕与手指跟随情绪动作：展示时掌心微开，开心时轻轻挥手，避免手臂像硬杆。
        const gesturePulse = custReactT > 0 && custReactType === 'happy'
          ? Math.sin((1 - custReactT / 0.95) * Math.PI * 5) : 0;
        handL.rotation.set(-0.12 + gesturePulse * 0.18, 0.08, -0.08 + gesturePulse * 0.22);
        handR.rotation.set(-0.10 - gesturePulse * 0.16, -0.06, 0.08 - gesturePulse * 0.20);
        handL.scale.setScalar(showDeliveryCust ? 1.04 : 1);
        handR.scale.setScalar(showDeliveryCust ? 1.04 : 1);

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
      headMat.color.setHex(0x6b7280); headMat.roughness = 0.34; headMat.envMapIntensity = 1.1;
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
      crucible.visible = (inMelt && meltPhase !== 'done') || recRefineSmelt;
      moldGrp.visible = inMelt && meltPhase !== 'done';
      quenchGrp.visible = inMelt && !!craftRef && craftRef.meltPhase === 'done';
      quenchBarGrp.visible = false;
      quenchLight.intensity = 0;
      if (inMelt && craftRef) {
        const mm = craftRef.meltMetrics();
        const avgT = mm.tAvg;
        const heat = Math.max(0, Math.min(1, (avgT - 300) / 700));
        // 冷态碎金不发光；达到红热温度后才开始泛橙红，温度越高越亮
        scrapMat.emissiveIntensity = heat * 0.95;
        // 暗金 → 橙红 → 亮金：随温度渐变（sRGB 设色，避免发白发粉）
        const hO = ss(0.10, 0.52, heat), hW = ss(0.55, 1.0, heat);
        setSRGB(scrapMat.emissive, 1, 0.22 + hW * 0.18, 0.02 + hW * 0.06);
        setSRGB(scrapMat.color, 0.72 + hO * 0.16 + hW * 0.07, 0.45 + hO * 0.10 + hW * 0.08, 0.13 + hO * 0.02 + hW * 0.05);
        // 碎金堆随熔化覆盖度塌缩变扁并下沉，金池从缝隙中逐渐摊开
        const cov = mm.coverage || 0;
        scrapPile.scale.set(Math.max(0.55, 1 - cov * 0.32), Math.max(0.06, 1 - cov * 1.22), Math.max(0.55, 1 - cov * 0.32));
        scrapPile.position.y = 0.16 - cov * 0.10;
        const poolR = 0.50 + 0.62 * Math.pow(Math.max(0, cov), 0.5);
        meltPool.visible = cov > 0.018;
        meltPool.scale.set(poolR, 1, poolR);
        meltPoolMat.roughness = 0.14 - cov * 0.05;
        meltPoolMat.emissiveIntensity = 0.55 + heat * 0.45 + Math.sin(time * 11) * 0.08;
        const basePoolS = poolR;
        // 金水保持金橙→亮黄，不推到纯白过曝
        setSRGB(meltPoolMat.emissive, 1, 0.28 + hW * 0.18, 0.02 + hW * 0.06);
        setSRGB(meltPoolMat.color, 1, 0.48 + hW * 0.12, 0.05 + hW * 0.10);
        // 坩埚本体随温度泛出暗红余晖（石墨黑主体，不整块变红/粉白）
        crucMat.emissiveIntensity = heat * 0.10;
        setSRGB(crucMat.emissive, 0.62, 0.06 + hO * 0.08, 0.01 + hW * 0.02);
        setSRGB(crucMat.color, 0.10 + heat * 0.02, 0.11 + heat * 0.01, 0.13 + heat * 0.01);
        // 坩埚外壁感应线圈随温度发亮，强化火候反馈
        coilMat.emissiveIntensity = inMelt ? heat * 1.5 : coilMat.emissiveIntensity;
        heatRingMat.opacity = (mm.warn || 0) * (0.48 + 0.25 * Math.sin(time * 18));

        if (meltPhase === 'cast' && craftRef) {
          // 交互式浇铸：坩埚随瞄准横移、随倾斜角倾倒，金水逐格填满模槽
          if (castAnimT < 0) castAnimT = 0;
          castAnimT += dt;
          const cm = craftRef.castMetrics ? craftRef.castMetrics() : { segs: [], cover: 0, tilt: 0, aim: 0.5 };
          const tilt = clamp(craftRef.castTilt || 0, 0, 1);
          const aim = craftRef.castAim == null ? 0.5 : clamp(craftRef.castAim, 0, 1);
          const liftT = ss(0.0, 0.42, castAnimT);
          const flow = tilt;
          const pourActive = liftT > 0.68 && flow > 0.045;
          const cc = CFG.cast || {};
          const turb = flow > (cc.TURB_LO || 0.78) ? (flow - (cc.TURB_LO || 0.78)) / (1 - (cc.TURB_LO || 0.78)) : 0;
          const cx = 0.7 + (aim - 0.5) * 5.0 * liftT;
          crucible.position.set(cx, GROUND + 1.45 * liftT + Math.sin(time * 9) * 0.02 * flow, 1.05 * liftT);
          crucible.rotation.set(1.30 * tilt * liftT, 0, turb > 0 ? Math.sin(time * 34) * 0.05 * turb : 0);
          crucible.updateMatrixWorld(true);
          const drainS = basePoolS * Math.max(0.05, 1 - cm.cover * 0.92);
          meltPool.scale.set(drainS, 1 + Math.sin(time * 14) * 0.08, drainS);
          meltPool.visible = true;
          scrapPile.visible = cm.cover < 0.38;
          scrapPile.scale.setScalar(Math.max(0.16, 1 - mm.coverage * 0.75 - cm.cover * 0.35));
          moldPool.visible = false;
          // 分段模槽逐格显影与亮金高度
          for (let ms = 0; ms < moldSegMeshes.length; ms++) {
            const f = cm.segs && cm.segs[ms] != null ? cm.segs[ms] : 0;
            const sm = moldSegMeshes[ms];
            sm.visible = f > 0.012;
            if (sm.visible) {
              sm.scale.set(1, 0.16 + 0.84 * f, 0.88 + 0.12 * f);
              sm.position.y = 0.44 + 0.09 * f;
            }
          }
          moldMat.emissiveIntensity = 0.18 + cm.cover * 0.55;
          moldSegMat.emissiveIntensity = 0.75 + turb * 0.9 + Math.sin(time * 16) * 0.10;
          setSRGB(moldSegMat.color, 1, 0.68 - turb * 0.10, 0.22 - turb * 0.06);
          setSRGB(moldSegMat.emissive, 1, 0.42, 0.06);

          stream.visible = pourActive;
          if (stream.visible) {
            spoutAnchor.getWorldPosition(_spoutPos);
            const tx = 0.7 + (aim - 0.5) * 5.8;
            _moldTarget.set(tx, GROUND + 0.52, 3.0);
            _streamVec.subVectors(_moldTarget, _spoutPos);
            const len = Math.max(0.15, _streamVec.length());
            stream.position.copy(_spoutPos).addScaledVector(_streamVec, 0.5);
            const thick = 0.86 + flow * 1.08 + turb * (Math.random() - 0.3) * 0.30;
            stream.scale.set(thick * (1 + Math.sin(time * 40 + tx * 7) * 0.12), len, thick);
            stream.quaternion.setFromUnitVectors(_upVec, _streamVec.normalize());
            if (Math.random() < 0.55 + flow * 0.35) spawnSparks(tx + (Math.random() - 0.5) * 0.35, GROUND + 0.56, 3.0 + (Math.random() - 0.5) * 0.25, 3, 0.85 + turb * 0.4);
            if (Math.random() < 0.16) spawnWave(tx, GROUND + 0.58, 3.0, 0.55 + flow * 0.4, 0xffd166);
          }
          quenchLight.position.set(pourActive ? 0.7 + (aim - 0.5) * 5.6 : 0.7, GROUND + 1.15, 2.75);
          quenchLight.color.setHex(0xff9a2a);
          quenchLight.intensity = pourActive ? 28 + flow * 24 : 10;
        } else if (meltPhase === 'done') {
          stream.visible = false;
          scrapPile.visible = false;
          meltPool.visible = false;
          crucible.position.lerp(_crucHome, Math.min(1, dt * 8));
          crucible.rotation.x += (0 - crucible.rotation.x) * Math.min(1, dt * 8);
          crucible.rotation.z += (0 - crucible.rotation.z) * Math.min(1, dt * 8);
          moldPool.visible = false;
          moldMat.emissiveIntensity = Math.max(0, moldMat.emissiveIntensity - dt * 0.5);
          moldSegMat.emissiveIntensity = Math.max(0.2, 1.1 - dt * 0.7);
          for (const sm of moldSegMeshes) sm.visible = false;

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
          updateSteam(dt, inWater, -5.6, GROUND + 1.0, 2.8, 2.2, 2.2, 34, 2.35);
        } else {
          castAnimT = -1; quenchAnimT = -1; quenchWaveFired = 0;
          stream.visible = false; steam.visible = false; updateSteam(dt, false, 0, 0, 0, 0, 0, 0, 0);
          scrapPile.visible = true;
          moldPool.visible = false; moldPool.scale.set(1, 1, 1); moldMat.emissiveIntensity = 0;
          for (const sm of moldSegMeshes) sm.visible = false;
          moldSegMat.emissiveIntensity = 0.9;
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
          updateSteam(dt, steam.visible && coolT < 0.75, 0.7, GROUND + 0.55, 3.0, 1.4, 0.8, 24, 2.0);
          quenchLight.position.set(0.7, GROUND + 1.4, 3.0);
          quenchLight.color.setHex(0xff9a2a);
          quenchLight.intensity = pourActive ? 26 : 10 * (1 - coolT);
        } else {
          stream.visible = false; steam.visible = false; updateSteam(dt, false, 0, 0, 0, 0, 0, 0, 0);
          rmPool.visible = false; moldMat.emissiveIntensity = 0;
          meltPool.scale.set(0.4 + 0.6 * Math.min(1, rp * 1.5), 1 + Math.sin(time * 12) * 0.06, 0.4 + 0.6 * Math.min(1, rp * 1.5));
          crucible.rotation.set(0, 0, 0); crucible.position.set(0, GROUND, 0);
        }
      } else {
        castAnimT = -1; quenchAnimT = -1; quenchWaveFired = 0;
        stream.visible = false; steam.visible = false; updateSteam(dt, false, 0, 0, 0, 0, 0, 0, 0); heatRingMat.opacity = 0;
        recDrossGrp.visible = false; rmPool.visible = false;
        crucible.rotation.set(0, 0, 0); crucible.position.set(0, GROUND, 0);
      }

      const isFlatPiece = curShape === 'stud' || curShape === 'plaque';
      // 新增品类：同一件模型从塑形阶段一路做到成品，模型形状全程一致
      const resCat = craftRef ? (craftRef.category || 'bangle') : 'bangle';
      const isSpecialCat = resCat === 'lock' || resCat === 'buddha' || resCat === 'necklace';
      const useSpecial = showWork && craftRef && isSpecialCat && (inBend || inEngrave || inPolish || inWeigh || resultLike);
      if (useSpecial) ensureSpecialWorkModel(resCat);
      workMesh.visible = showWork;
      workMesh.material = useSpecial ? ghostWorkMat : goldMat;
      if (useSpecial) {
        specialWorkGrp.visible = true;
        const baseS = resCat === 'lock' ? 2.20 : (resCat === 'buddha' ? 1.84 : 1.85);
        let sc = resultLike ? baseS * 0.65 : baseS;
        if (inBend && !resultLike) {
          const pp = clamp(craftRef.bendProgress || 0, 0, 1);
          specialWorkGrp.visible = pp > 0.02;
          sc *= 0.72 + 0.28 * pp;
        }
        // 项链：链节随编链进度逐步长出，吊坠到后段出现
        if (resCat === 'necklace' && specialWorkModel && specialWorkModel.userData.chainLinkCount) {
          const nL = specialWorkModel.userData.chainLinkCount;
          const showP = (inEngrave || inPolish || inWeigh || resultLike) ? 1 : clamp(craftRef.bendProgress || 0, 0, 1);
          for (let k = 0; k < specialWorkModel.children.length; k++) {
            const ch = specialWorkModel.children[k];
            if (k < nL) ch.visible = showP > 0.05 && k < Math.ceil(showP * nL + 0.001);
            else ch.visible = showP > 0.72;
          }
        }
        specialWorkGrp.scale.setScalar(sc);
        specialWorkGrp.position.y = resCat === 'necklace' ? 0.11 : 0.14;
        // 与各工序同步的材质变化：精雕偏亚光、抛光逐步出镜面、复称/成品镜面足金
        const pc = (inPolish && craftRef.polishMetrics) ? clamp(craftRef.polishMetrics().coverage || 0, 0, 1) : 0;
        if (resultLike || inWeigh) {
          specialWorkMat.roughness = 0.12; specialWorkMat.envMapIntensity = 2.05; specialWorkMat.emissiveIntensity = 0;
        } else if (inPolish) {
          specialWorkMat.roughness = 0.36 - pc * 0.27; specialWorkMat.envMapIntensity = 1.45 + pc * 0.60;
          const bw = craftRef.burnWarn || 0;
          if (bw > 0.35) { specialWorkMat.emissive.setRGB(1, 0.22, 0.04); specialWorkMat.emissiveIntensity = (bw - 0.35) * 0.7; }
          else { specialWorkMat.emissive.setRGB(1, 0.36, 0.08); specialWorkMat.emissiveIntensity = 0; }
        } else if (inEngrave) {
          specialWorkMat.roughness = 0.30; specialWorkMat.envMapIntensity = 1.65; specialWorkMat.emissiveIntensity = 0;
        } else {
          specialWorkMat.roughness = 0.36; specialWorkMat.envMapIntensity = 1.7; specialWorkMat.emissiveIntensity = 0;
        }
        // 精雕/抛光时叠加局部沟槽、瑕疵、镜面与烧痕贴图，保证操作真实改变表面
        if (!resultLike && !inWeigh && (inEngrave || inPolish)) updateSpecialOverlay(resCat, craftRef, inEngrave ? 'engrave' : 'polish');
        else spOvMesh.visible = false;
        // 隐藏旧配件，避免和完整模型重叠
        pendantBail.visible = false; pendantHalo.visible = false; ringMount.visible = false;
        studPost.visible = false; earringWire.visible = false; earringDrop.visible = false;
        chainLinkGrp.visible = false; chainPendant.visible = false; chainPendantBail.visible = false;
      } else {
        specialWorkGrp.visible = false;
        spOvMesh.visible = false;
      }
      // 抛光芯棒只在平面件时隐藏；圆环/手镯直接平放台面操作，避免巨大银色圆柱挡住工件
      mandrel.visible = false;
      fixtureGrp.visible = false;
      bendGuide.visible = inBend && !isFlatPiece && craftRef && !craftRef.bendDone;
      // 新陈列台取代旧大礼盒底板；两者同坐标，旧盒体必须隐藏以免遮挡首饰。\n      giftBox.visible = false;
      displayStage.visible = resultLike;
      const displayCat = (craftRef && craftRef.category) || resCat || 'ring';
      for (const [cat, support] of Object.entries(displaySupports)) support.visible = resultLike && cat === displayCat;
      if (resultLike) {
        if (activeDisplaySupport !== displayCat) activeDisplaySupport = displayCat;
        displayStage.rotation.y = Math.sin(time * 0.22) * 0.025;
        displayAccentLight.intensity = 8 + 4 * Math.sin(Math.min(1, giftRevealT) * Math.PI * 0.5);
      } else {
        activeDisplaySupport = '';
        displayStage.rotation.y = 0;
        displayAccentLight.intensity = 0;
      }
      if (resultLike) {
        if (!giftRevealActive) {
          giftRevealActive = true;
          giftRevealT = 0;
          giftBox.scale.setScalar(0.82);
          giftBox.rotation.y = -0.08;
        }
        giftRevealT = Math.min(1, giftRevealT + dt / 0.62);
        const revealE = 1 - Math.pow(1 - giftRevealT, 3);
        giftBox.scale.setScalar(1);
        giftBox.position.y = GROUND;
        giftBox.rotation.y = 0;
        displayStage.scale.setScalar(0.82 + 0.18 * revealE);
        displayStage.position.y = GROUND + Math.sin(revealE * Math.PI) * 0.08;
        standLight.intensity = 25 + 13 * revealE;
      } else {
        giftRevealActive = false;
        giftRevealT = 0;
        giftBox.scale.setScalar(1);
        giftBox.position.y = GROUND;
        giftBox.rotation.y = 0;
        displayStage.scale.setScalar(1);
        displayStage.position.y = GROUND;
        standLight.intensity = 0;
        displayAccentLight.intensity = 0;
      }

      if (bounceT > 0) bounceT = Math.max(0, bounceT - dt * 7.5);
      const squashY = bounceT > 0 ? (1 - 0.14 * Math.sin(Math.PI * bounceT)) : 1;
      const squashXZ = bounceT > 0 ? (1 + 0.05 * Math.sin(Math.PI * bounceT)) : 1;

      if (showWork && craftRef) {
        // 锤击数值在输入帧先结算；3D 网格延迟到锤头接触后同步，避免金属先凹下、锤子后落下。
        const waitForHammerContact = inHammer && pendingStrikeImpact;
        if (!waitForHammerContact) {
          if (craftRef.version !== lastVer || craftRef !== lastCraft || prevStage !== stage || prevMode !== md || lastSyncStage !== stage) {
            lastVer = craftRef.version; lastCraft = craftRef; lastSyncStage = stage;
            syncWork(inEngrave || inPolish || inWeigh || resultLike ? 1 : bendP, craftRef);
          } else if (inBend) {
            syncWork(bendP, craftRef);
          }
        }
        if (inEngrave || inPolish) {
          workGroup.position.x += (0 - workGroup.position.x) * Math.min(1, dt * 8);
          workGroup.position.z += (0 - workGroup.position.z) * Math.min(1, dt * 8);
          if (isFlatPiece) {
            workGroup.position.y += (GROUND + 1.2 - workGroup.position.y) * Math.min(1, dt * 8);
            workGroup.rotation.x += (0.86 - workGroup.rotation.x) * Math.min(1, dt * 8);
            if (!extra.touching) workGroup.rotation.y += (Math.sin(time * 0.45) * 0.22 - workGroup.rotation.y) * Math.min(1, dt * 6);
          } else if (resCat === 'necklace') {
            // 项链精雕/抛光固定竖直朝屏，避免模型持续旋转导致链圈和描线目标乱跑
            workGroup.position.y += (GROUND - workGroup.position.y) * Math.min(1, dt * 8);
            workGroup.rotation.x += (0 - workGroup.rotation.x) * Math.min(1, dt * 8);
            workGroup.rotation.y += (Math.PI / 2 - workGroup.rotation.y) * Math.min(1, dt * 7);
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
          const revealScale = giftRevealActive ? 0.94 + 0.06 * (1 - Math.pow(1 - giftRevealT, 3)) : 1;
          workGroup.scale.setScalar(revealScale);
        } else if (inWeigh) {
          workGroup.position.x += (0 - workGroup.position.x) * Math.min(1, dt * 6);
          workGroup.position.z += (0 - workGroup.position.z) * Math.min(1, dt * 6);
          workGroup.rotation.x += (0 - workGroup.rotation.x) * Math.min(1, dt * 6);
          workGroup.position.y += (GROUND + 0.86 - workGroup.position.y) * Math.min(1, dt * 6);
          workGroup.scale.set(1, 1, 1);
        } else {
          const tgtYaw = (portrait && !useSpecial) ? Math.PI / 2 : 0;
          workGroup.rotation.y += (tgtYaw - workGroup.rotation.y) * Math.min(1, dt * 9);
          workGroup.position.x += (0 - workGroup.position.x) * Math.min(1, dt * 7);
          workGroup.position.z += (0 - workGroup.position.z) * Math.min(1, dt * 7);
          workGroup.position.y += (GROUND - workGroup.position.y) * Math.min(1, dt * 7);
          workGroup.rotation.x += (0 - workGroup.rotation.x) * Math.min(1, dt * 7);
          workGroup.scale.set(squashXZ, squashY, squashXZ);
        }

        // 工件固定夹具：锻打/平面件用木垫板+两端铜夹口；精雕/抛光的环件用火漆碗+三爪卡盘
        const showFixture = (inHammer || inEngrave || inPolish) && !resultLike;
        fixtureGrp.visible = showFixture;
        if (showFixture) {
          const flatMode = inHammer || isFlatPiece;
          const neckMode = resCat === 'necklace' && !inHammer;
          ringFixGrp.visible = !flatMode && !neckMode;
          flatFixGrp.visible = flatMode && !neckMode;
          neckFixGrp.visible = neckMode;
          if (neckMode) {
            neckFixGrp.position.y = 0.0;
          } else if (flatMode) {
            const halfL = Math.max(0.30, Lcur * 0.5), halfW = Math.max(0.26, Wcur * 0.5);
            fixBoard.scale.set(halfL * 2 + 0.32, 1, halfW * 2 + 0.34);
            fixJawL.scale.set(1, 1, halfW * 2 + 0.24);
            fixJawR.scale.set(1, 1, halfW * 2 + 0.24);
            fixJawL.position.set(-(halfL + 0.07), 0.005, 0);
            fixJawR.position.set(halfL + 0.07, 0.005, 0);
            fixBoard.material.color.setHex(0x6f5137);
          } else {
            const ringR = Math.max(0.26, Lcur / (Math.PI * 2));
            const sR = Math.max(0.36, ringR + 0.24);
            ringFixGrp.scale.set(sR, 1, sR);
            const prR = Math.max(0.55, (ringR + Wcur * 0.16) / sR);
            for (let fp = 0; fp < 3; fp++) {
              const ang = fp / 3 * Math.PI * 2 + Math.PI / 6;
              fixProngs[fp].position.set(Math.cos(ang) * prR, 0.06, Math.sin(ang) * prR);
              fixProngs[fp].rotation.y = -ang + Math.PI / 2;
              fixProngs[fp].scale.setScalar(1 / Math.max(0.75, sR * 0.92));
            }
          }
        }

        let glow = 0;
        if (inHammer && craftRef.annealGlow > 0.02) { glow = craftRef.annealGlow * 0.95; goldMat.emissive.setRGB(1, 0.28, 0.06); }
        else if (weldFlash > 0) { glow = weldFlash * 1.6; goldMat.emissive.setRGB(1, 0.86, 0.45); weldFlash = Math.max(0, weldFlash - dt * 2.2); }
        else if (inPolish && (craftRef.burnWarn || 0) > 0.35) { glow = (craftRef.burnWarn - 0.35) * 0.7; goldMat.emissive.setRGB(1, 0.22, 0.04); }
        else goldMat.emissive.setRGB(1, 0.36, 0.08);
        goldMat.emissiveIntensity = glow;
        // 材质随工序变化：抛光越亮反射越强、原始刷痕越淡；成品呈现镜面足金
        if (inPolish) {
          const pmv = craftRef.polishMetrics ? craftRef.polishMetrics() : { coverage: 0, score: 0 };
          const pc = clamp(pmv.coverage || 0, 0, 1);
          goldMat.envMapIntensity = 1.55 + pc * 0.65;
          goldMat.normalScale.setScalar(0.27 - pc * 0.21);
        } else if (resultLike || inWeigh) {
          goldMat.envMapIntensity = 2.0;
          goldMat.normalScale.setScalar(0.12);
        } else if (inEngrave) {
          goldMat.envMapIntensity = 1.62;
          goldMat.normalScale.setScalar(0.24);
        } else {
          goldMat.envMapIntensity = 1.72;
          goldMat.normalScale.setScalar(0.30);
        }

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
      // 特殊品类在精雕/抛光时使用完整加厚模型，工具尖端补偿到模型正面，避免陷进金面
      if (useSpecial && (inEngrave || inPolish)) _contact.y += (resCat === 'necklace') ? 0.03 : (resCat === 'buddha' ? 0.17 : 0.15);
      if (!toolInit) { toolPos.copy(_contact); toolInit = true; }
      if (inMelt) toolPos.copy(_contact); else toolPos.lerp(_contact, Math.min(1, dt * 16));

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
      // 火枪 group 原点=满火时火舌尖端，直接贴在指针命中的金面；旋转以舌尖为轴，只让枪身倾斜不带动舌尖漂移
      if (annealOn) {
        torch.position.set(Math.sin(time * 2.6) * 1.6, GROUND + 0.58, Math.cos(time * 2.0) * 0.4);
        torch.rotation.set(-0.22, 0, 0.18);
      } else if (recTorchOn) {
        torch.position.set(toolPos.x, toolPos.y + 0.05, toolPos.z);
        torch.rotation.set(-0.34, 0, 0.16);
      } else {
        torch.position.set(toolPos.x, toolPos.y + 0.02, toolPos.z);
        torch.rotation.set(-0.34, 0, 0.20);
      }
      // 火焰与照明使用同一组连续波形，避免逐帧随机缩放造成的“闪烁噪点”，让火焰像稳定燃烧而非抖动贴片。
      const flamePulse = Math.sin(time * 23.0) * 0.045 + Math.sin(time * 37.0 + 0.8) * 0.025;
      const flameSway = Math.sin(time * 8.5) * 0.035 + Math.sin(time * 13.0 + 1.2) * 0.018;
      torchLight.intensity = heating ? 40 + Math.sin(time * 42) * 6 + flamePulse * 28 : ((inMelt || recTorchOn) ? 5 : 0);
      flameAnchor.rotation.z = heating ? flameSway : Math.sin(time * 2.4) * 0.012;
      let heatFlameK = 0.35;
      if (inMelt && craftRef) heatFlameK = Math.max(0, Math.min(1, (craftRef.meltMetrics().tAvg - 250) / 750));
      else if (recTorchOn) heatFlameK = Math.max(0, Math.min(1, ((rec.temp || 25) - 100) / 900));
      setSRGB(torchLight.color, 0.48 + heatFlameK * 0.5, 0.62 - heatFlameK * 0.2, 1.0 - heatFlameK * 0.8);
      const fk = heating ? (0.92 + heatFlameK * 0.26) : 0.40;
      const showFlame = torch.visible;
      flame.visible = heating; flameCore.visible = heating; flameBlue.visible = showFlame;
      if (heating) {
        const flameWidth = 1 + flamePulse;
        const flameHeight = 1 + flamePulse * 1.8 + Math.sin(time * 17.0) * 0.035;
        flame.scale.set(fk * flameWidth, fk * flameHeight, fk * flameWidth);
        flameCore.scale.setScalar(0.64 + heatFlameK * 0.34 + flamePulse * 0.55);
        flameBlue.scale.setScalar(0.72 + heatFlameK * 0.18 + flamePulse * 0.35);
        // 低温蓝焰 → 高温橙黄焰，避免过曝发白
        setSRGB(flame.material.color, 0.50 + heatFlameK * 0.50, 0.74 + heatFlameK * 0.22, 1.0 - heatFlameK * 0.52);
        flame.material.opacity = 0.88 + heatFlameK * 0.08;
        setSRGB(flameCore.material.color, 1.0, 0.96, 0.80 + heatFlameK * 0.16);
        flameCore.material.opacity = 0.96;
        setSRGB(flameBlue.material.color, 0.32, 0.62, 1.0);
        flameBlue.material.opacity = 0.72 - heatFlameK * 0.42;
        if (inMelt && heatFlameK > 0.72 && Math.random() < 0.55) spawnSparks(toolPos.x, toolPos.y + 0.18, toolPos.z, 2, 0.95);
        for (let i = 0; i < PN; i++) if (pLife[i] <= 0 && Math.random() < 0.32) {
          pLife[i] = 0.25 + Math.random() * 0.26;
          const a = Math.random() * Math.PI * 2, r = Math.random() * 0.32;
          pPos[i * 3] = toolPos.x + Math.cos(a) * r; pPos[i * 3 + 1] = toolPos.y + 0.1; pPos[i * 3 + 2] = toolPos.z + Math.sin(a) * r;
          pVel[i * 3] = (Math.random() - 0.5) * 1.4; pVel[i * 3 + 1] = 1.8 + Math.random() * 2.4; pVel[i * 3 + 2] = (Math.random() - 0.5) * 1.4;
        }
      } else if (showFlame) {
        // 未按压时的蓝焰引火，让玩家一眼看出火枪喷嘴位置与朝向
        const pilotFlicker = 1 + Math.sin(time * 11.0) * 0.025;
        flame.scale.set(0.55 * pilotFlicker, 0.62 * (1 + Math.sin(time * 14.0) * 0.035), 0.55 * pilotFlicker);
        flameBlue.scale.setScalar(0.92 + Math.sin(time * 9.0) * 0.025);
        setSRGB(flame.material.color, 0.45, 0.70, 1.0);
        flame.material.opacity = 0.58;
        setSRGB(flameBlue.material.color, 0.42, 0.72, 1.0);
        flameBlue.material.opacity = 0.78;
      }
      let anyP = false;
      for (let i = 0; i < PN; i++) if (pLife[i] > 0) {
        anyP = true; pLife[i] -= dt;
        pPos[i * 3] += pVel[i * 3] * dt; pPos[i * 3 + 1] += pVel[i * 3 + 1] * dt; pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt;
        if (pLife[i] <= 0) pPos[i * 3 + 1] = -20;
      }
      if (anyP) pAttr.needsUpdate = true;

      // 若玩家在锤击接触前切换工序/离开工作台，取消待触发事件，避免下一单播放过期音效或火花。
      if (!inHammer && pendingStrikeImpact) {
        pendingStrikeImpact = false;
        pendingStrikePoint = null;
        pendingStrikeCallback = null;
        strikeT = 0;
      }
      hammer.visible = inHammer && hasPtr;
      if (inHammer) {
        const strikeWasActive = strikeT > 0;
        if (strikeT > 0) strikeT = Math.max(0, strikeT - dt / strikeDur);
        // 锤面底边落在本地 y=0：抬起量随落锤归零，重击抬得更高、砸得更沉
        const lift = strikeT > 0 ? (0.48 + strikePower * 0.34) * Math.pow(strikeT, 1.65) : 0;
        hammer.position.set(toolPos.x, toolPos.y + lift + 0.012, toolPos.z);
        hammer.rotation.x = strikeT > 0 ? -0.22 * strikeT : 0;
        hammer.rotation.z = strikeT > 0 ? Math.sin(strikeT * Math.PI) * 0.055 : 0;
        // 视觉/音效/震动统一在锤头抵达工件的接触帧触发，而不是举锤开始时提前爆发。
        if (strikeWasActive && strikeT <= 0 && pendingStrikeImpact) {
          const p = pendingStrikePoint;
          const heavy = strikePower >= 0.8;
          if (p) {
            spawnSparks(p.px, p.py, p.pz, heavy ? 30 : 10, 0.85 + strikePower * 0.6);
            spawnWave(p.px, p.py, p.pz, 1.1 + strikePower * 1.5, heavy ? 0xffd166 : 0xffe6a3);
            // 接触瞬间给锤击点一个短促的金属压痕反光；工件真实形变在本帧后由 syncWork 写入网格。
            hammerContactRing.position.set(p.px, p.py + 0.045, p.pz);
            hammerContactRing.scale.setScalar(0.22);
            hammerContactMat.color.setHex(heavy ? 0xffd166 : 0xffe3a0);
            hammerContactMat.opacity = heavy ? 0.86 : 0.62;
            hammerContactT = 1;
            hammerContactRing.visible = true;
            // 第二道更细的外扩应力环稍后跟进，形成金属受力向外传递的连续读感。
            hammerRippleRing.position.set(p.px, p.py + 0.048, p.pz);
            hammerRippleRing.scale.setScalar(0.16);
            hammerRippleMat.color.setHex(heavy ? 0xffc45c : 0xffe6ae);
            hammerRippleMat.opacity = heavy ? 0.66 : 0.44;
            hammerRippleT = 1;
            hammerRippleRing.visible = true;
          }
          shakeAmt = Math.min(0.34, shakeAmt + (heavy ? 0.18 : 0.08));
          pendingStrikeImpact = false;
          pendingStrikePoint = null;
          const impactCallback = pendingStrikeCallback;
          pendingStrikeCallback = null;
          if (impactCallback) { try { impactCallback(); } catch (e) { console.warn('锻打接触反馈回调失败', e); } }
        }
      }

      if (hammerContactT > 0) {
        hammerContactT = Math.max(0, hammerContactT - dt / 0.24);
        const eased = 1 - Math.pow(1 - hammerContactT, 2);
        hammerContactRing.scale.setScalar(0.22 + (1 - eased) * 1.12);
        hammerContactMat.opacity = (hammerContactT > 0 ? 0.86 : 0) * Math.pow(hammerContactT, 1.35);
        if (hammerContactT <= 0 || !inHammer) {
          hammerContactT = 0;
          hammerContactRing.visible = false;
          hammerContactMat.opacity = 0;
        }
      }
      if (hammerRippleT > 0) {
        hammerRippleT = Math.max(0, hammerRippleT - dt / 0.34);
        const rippleE = 1 - Math.pow(1 - hammerRippleT, 2);
        hammerRippleRing.scale.setScalar(0.16 + (1 - rippleE) * 1.48);
        hammerRippleMat.opacity = (hammerRippleT > 0 ? 0.66 : 0) * Math.pow(hammerRippleT, 1.5);
        if (hammerRippleT <= 0 || !inHammer) {
          hammerRippleT = 0;
          hammerRippleRing.visible = false;
          hammerRippleMat.opacity = 0;
        }
      }

      const bending = inBend && pointer && pointer.down && craftRef && !craftRef.bendDone;
      bendToolGrp.visible = inBend && hasPtr && (!craftRef || !craftRef.bendDone);
      if (bendToolGrp.visible) {
        const ang = Math.atan2(toolPos.x, toolPos.z);
        bendToolGrp.position.set(toolPos.x, toolPos.y + (bending ? 0.075 : 0.24), toolPos.z);
        bendToolGrp.rotation.set(0, -ang + Math.PI / 2, bending ? -0.13 : 0);
        bendToolGrp.scale.setScalar(0.86);
        if (bending) {
          bendSparkAcc += dt;
          while (bendSparkAcc >= 0.085) { bendSparkAcc -= 0.085; spawnSparks(toolPos.x, toolPos.y + 0.06, toolPos.z, 2, 0.55); }
        } else bendSparkAcc = 0;
      } else bendSparkAcc = 0;

      // 电动旋转抛光笔
      const polishing = inPolish && pointer && pointer.down && pointer.u != null;
      if (inPolish && craftRef) {
        const sweep = time * 0.42;
        polishSweepLight.position.set(workGroup.position.x + Math.sin(sweep) * 4.8, GROUND + 7.2, workGroup.position.z + 4.8 + Math.cos(sweep) * 1.2);
        polishSweepLight.target.position.set(workGroup.position.x, workGroup.position.y + 0.28, workGroup.position.z);
        // 复用本帧已计算的反射强度，避免为了灯光额外重复扫描抛光网格。
        polishSweepLight.intensity = 0.24 + Math.max(0, goldMat.envMapIntensity - 1.55) * 0.52;
      } else {
        polishSweepLight.intensity = 0;
      }
      rotaryPen.visible = inPolish && hasPtr;
      if (inPolish && hasPtr) {
        const ang = Math.atan2(toolPos.x, toolPos.z);
        const radX = Math.sin(ang), radZ = Math.cos(ang);
        // 抛光轮中心落在表面上方一个轮半径，接触点与指针 raycast 命中点重合
        rotaryPen.position.set(toolPos.x + radX * 0.05, toolPos.y + 0.115, toolPos.z + radZ * 0.05);
        rotaryPen.rotation.y = -ang + Math.PI / 2;
        buffTip.rotation.y += dt * (polishing ? 46 : 8);
        polishLight.position.set(toolPos.x + radX * 0.9, toolPos.y + 0.75, toolPos.z + radZ * 0.9);
        polishLight.intensity = polishing ? 26 : 8;
        if (polishing) {
          polishSparkAcc += dt; polishWaveAcc += dt;
          while (polishSparkAcc >= 0.085) { polishSparkAcc -= 0.085; spawnSparks(toolPos.x, toolPos.y + 0.02, toolPos.z, 2, 0.62); }
          while (polishWaveAcc >= 0.12) { polishWaveAcc -= 0.12; spawnWave(toolPos.x, toolPos.y + 0.01, toolPos.z, 0.42, 0xfff3c4); }
        } else { polishSparkAcc = 0; polishWaveAcc = 0; }
      } else {
        polishLight.intensity = 0;
        polishSparkAcc = 0; polishWaveAcc = 0;
      }

      // 高频微雕电刻笔
      const engraving = inEngrave && pointer && pointer.down && pointer.u != null;
      engravePen.visible = inEngrave && hasPtr;
      if (inEngrave && hasPtr) {
        const ang = Math.atan2(toolPos.x, toolPos.z);
        const radX = Math.sin(ang), radZ = Math.cos(ang);
        // 微雕针尖贴住 raycast 命中的表面槽位，随走笔移动
        engravePen.position.set(toolPos.x + radX * 0.03, toolPos.y + 0.015, toolPos.z + radZ * 0.03);
        engravePen.rotation.y = -ang + Math.PI / 2;
        burTip.rotation.y += dt * (engraving ? 64 : 12);
        engraveLight.position.set(toolPos.x + radX * 0.75, toolPos.y + 0.58, toolPos.z + radZ * 0.75);
        engraveLight.intensity = engraving ? 24 : 6;
        if (engraving) {
          engraveSparkAcc += dt;
          while (engraveSparkAcc >= 0.075) { engraveSparkAcc -= 0.075; spawnSparks(toolPos.x, toolPos.y + 0.015, toolPos.z, 2, 0.62); }
        } else engraveSparkAcc = 0;
      } else {
        engraveLight.intensity = 0;
        engraveSparkAcc = 0;
      }

      if (!inPolish && !inEngrave) {
        let any = false;
        for (let i = 0; i < DP; i++) if (dustLife[i] > 0) { dustLife[i] = 0; dustPos[i * 3 + 1] = -20; dustMesh.setMatrixAt(i, zeroM); any = true; }
        if (any) dustMesh.instanceMatrix.needsUpdate = true;
      }
      if (polishing || engraving) {
        dustAcc += dt * (engraving ? 20 : 16);
        while (dustAcc >= 1) {
          dustAcc -= 1; const i = dustCursor; dustCursor = (dustCursor + 1) % DP; dustLife[i] = 0.8;
          const a = Math.random() * Math.PI * 2;
          dustPos[i * 3] = toolPos.x + Math.cos(a) * 0.18; dustPos[i * 3 + 1] = toolPos.y + 0.07; dustPos[i * 3 + 2] = toolPos.z + Math.sin(a) * 0.18;
          dustVel[i * 3] = Math.cos(a) * (0.5 + Math.random() * 0.45); dustVel[i * 3 + 1] = 0.32 + Math.random() * 0.5; dustVel[i * 3 + 2] = Math.sin(a) * (0.5 + Math.random() * 0.45);
        }
      }
      let dustChanged = false;
      for (let i = 0; i < DP; i++) {
        if (dustLife[i] <= 0) continue; dustChanged = true; dustLife[i] -= dt; dustVel[i * 3 + 1] -= 6.5 * dt;
        dustPos[i * 3] += dustVel[i * 3] * dt; dustPos[i * 3 + 1] += dustVel[i * 3 + 1] * dt; dustPos[i * 3 + 2] += dustVel[i * 3 + 2] * dt;
        if (dustPos[i * 3 + 1] <= GROUND + 0.1 || dustLife[i] <= 0) { dustLife[i] = 0; dustPos[i * 3 + 1] = -20; dustMesh.setMatrixAt(i, zeroM); }
        else { dustDummy.position.set(dustPos[i * 3], dustPos[i * 3 + 1], dustPos[i * 3 + 2]); dustDummy.scale.setScalar(Math.max(0.05, dustLife[i] / 1.2) * 0.11); dustDummy.rotation.set(time * 3 + i, i, 0); dustDummy.updateMatrix(); dustMesh.setMatrixAt(i, dustDummy.matrix); }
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
          dustDummy.scale.set(0.15 + f * 0.10, 0.15 + f * 0.10, 0.16 + f * 0.22);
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