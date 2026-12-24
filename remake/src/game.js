// 《金匠小铺》重制版 · 主流程整合（场景 / 角色 / 工序 / 经营 / UI）
import * as THREE from '../../three.module.min.js';
import { createMaterials, applyEnvironment } from './materials.js';
import { buildWorkshop } from './workshop.js';
import { buildJewelry } from './jewelry.js';
import { createCharacter } from './characters.js';
import { CameraDirector } from './camera.js';
import { ProcessStage } from './processes.js';
import { AudioEngine } from './audio.js';
import {
  SAVE_KEY, OLD_SAVE_KEY, STAGE_NAMES, STAGE_HINTS, CATEGORIES,
  migrateSave, createOrder, applyResult, upgradeTool, toolUpgradeCost, endDay, defaultSave,
} from './logic.js';

const $ = (id) => document.getElementById(id);
const ORDERS_PER_DAY = 3;
const params = new URLSearchParams(location.search);

let save = loadSave();
let renderer, scene, camera, director, workshop, audio;
let smith = null, customer = null, jewelry = null, stand = null, processStage = null;
let state = 'menu';
let order = null, stageIndex = 0, stageScores = [], ordersToday = 0;
let shake = 0, lastT = performance.now(), fpsAcc = 0, fpsN = 0, fpsTimer = 0, degraded = false;
let rngState = (Date.now() % 2147483647) || 1;
const rng = () => { rngState = (rngState * 16807) % 2147483647; return (rngState - 1) / 2147483646; };

function loadSave() {
  try {
    return migrateSave(localStorage.getItem(OLD_SAVE_KEY), localStorage.getItem(SAVE_KEY));
  } catch { return defaultSave(); }
}
function persist() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* 隐私模式等静默 */ }
}

function toast(msg) {
  const el = $('toast');
  el.textContent = msg; el.classList.remove('hidden');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.add('hidden'), 2600);
}

function refreshTopbar() {
  $('sDay').textContent = save.day;
  $('sCash').textContent = save.cash.toLocaleString();
  $('sRep').textContent = save.reputation;
  $('sTool').textContent = 'Lv' + save.toolLevel;
}

function init() {
  const canvas = $('gl');
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    if (!renderer.getContext()) throw new Error('no webgl context');
  } catch (e) {
    $('fatal').classList.remove('hidden');
    $('menu').classList.add('hidden');
    console.error(e);
    return;
  }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  applyQuality();

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 80);
  camera.position.set(0, 3.2, 9.5);
  try { applyEnvironment(THREE, renderer, scene); } catch (e) { console.warn('env', e); }

  const mats = createMaterials(THREE);
  workshop = buildWorkshop(THREE, mats);
  scene.add(workshop.group);

  // 加工展示座
  stand = new THREE.Group();
  const standMat = new THREE.MeshStandardMaterial({ color: 0x2c2118, roughness: 0.55, metalness: 0.1 });
  const cushion = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.07, 40),
    new THREE.MeshStandardMaterial({ color: 0x5d2330, roughness: 0.92 }));
  cushion.position.y = 0.05; cushion.castShadow = cushion.receiveShadow = true;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, 0.16, 24), standMat);
  stem.position.y = -0.06;
  stand.add(cushion, stem);
  const bt = benchTop();
  stand.position.set(bt.x, bt.y + 0.1, bt.z);
  scene.add(stand);

  smith = createCharacter(THREE, { role: 'smith', seed: 7 });
  const ss = workshop.anchors.smithSpot || new THREE.Vector3(0, 0, -1.9);
  smith.group.position.copy(ss);
  smith.faceTowards?.(new THREE.Vector3(bt.x, 1.2, bt.z + 2));
  scene.add(smith.group);

  director = new CameraDirector(camera);
  director.setAspect?.(innerWidth / innerHeight);
  director.goTo('menu', { duration: 0.1 });

  audio = new AudioEngine();
  audio.setMuted?.(save.muted);
  $('btnSound').textContent = save.muted ? '✕' : '♪';

  bindUI();
  onResize();
  addEventListener('resize', onResize);
  refreshTopbar();
  $('menuSaveInfo').textContent = save.migratedFromOld
    ? `已从旧版迁移：第 ${save.day} 日 · 资金 ${save.cash.toLocaleString()}（旧存档未改动）`
    : (save.ordersDone > 0 ? `第 ${save.day} 日 · 已完成 ${save.ordersDone} 单 · 声望 ${save.reputation}` : '第一次开店，从第一位顾客开始。');

  requestAnimationFrame(frame);

  // 截图 / 调试入口：?shot=workshop|process
  const shot = params.get('shot');
  if (shot === 'workshop' || shot === 'process') {
    startGame();
    if (shot === 'process') setTimeout(() => { if (state === 'order' || state === 'enter') acceptOrder(); }, 2200);
  }
  window.__remake = { get state() { return state; }, startGame, acceptOrder, get save() { return save; }, get order() { return order; }, debugFinishStage: (score = 0.9) => { if (state === 'process') onStageDone(order.stages[stageIndex], score); } };
}

function benchTop() {
  return workshop?.anchors?.benchTop || new THREE.Vector3(0, 1.05, -0.8);
}

function applyQuality() {
  const mode = save.qualityMode || 'auto';
  const dprCap = mode === 'low' || degraded ? 1.25 : 2;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, dprCap));
  renderer.setSize(innerWidth, innerHeight);
  const sun = workshop?.animated?.sun;
  if (sun) sun.castShadow = !(mode === 'low' || degraded);
}

function onResize() {
  if (!renderer) return;
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  director?.setAspect?.(camera.aspect);
  applyQuality();
}

function bindUI() {
  $('btnContinue').onclick = () => { audio.resume?.(); audio.play?.('click'); startGame(); };
  $('btnNew').onclick = () => {
    audio.resume?.();
    save = { ...defaultSave(), muted: save.muted, qualityMode: save.qualityMode };
    persist(); refreshTopbar(); startGame();
  };
  $('btnAccept').onclick = () => { audio.play?.('click'); acceptOrder(); };
  $('btnDecline').onclick = () => { audio.play?.('paper'); declineOrder(); };
  $('btnNext').onclick = () => { audio.play?.('click'); nextCustomerOrDayEnd(); };
  $('btnUpgrade').onclick = () => {
    const r = upgradeTool(save);
    if (r.ok) { save = r.save; persist(); refreshTopbar(); audio.play?.('coin'); toast(`工具升级到 Lv${save.toolLevel}，工费与手感都更好了`); }
    else toast(save.toolLevel >= 5 ? '工具已满级' : `资金不足，升级需要 ${toolUpgradeCost(save).toLocaleString()}`);
    updateUpgradeBtn();
  };
  $('btnNextDay').onclick = () => { audio.play?.('bell'); $('dayCard').classList.add('hidden'); ordersToday = 0; spawnCustomer(); };
  $('btnSound').onclick = () => {
    save.muted = !save.muted; persist();
    audio.setMuted?.(save.muted);
    $('btnSound').textContent = save.muted ? '✕' : '♪';
  };
  $('btnQuality').onclick = () => {
    const modes = ['auto', 'high', 'low'];
    save.qualityMode = modes[(modes.indexOf(save.qualityMode || 'auto') + 1) % 3];
    degraded = false; persist(); applyQuality();
    toast('画质：' + ({ auto: '自动', high: '高', low: '省电' }[save.qualityMode]));
  };

  const canvas = $('gl');
  const norm = (e) => ({
    x: (e.clientX / innerWidth) * 2 - 1,
    y: -((e.clientY / innerHeight) * 2 - 1),
  });
  canvas.addEventListener('pointerdown', (e) => { if (state === 'process') { const p = norm(e); processStage?.pointerDown(p.x, p.y); } });
  canvas.addEventListener('pointermove', (e) => { if (state === 'process') { const p = norm(e); processStage?.pointerMove(p.x, p.y); } });
  addEventListener('pointerup', () => { if (state === 'process') processStage?.pointerUp(); actionUp(); });

  const btn = $('actionBtn');
  btn.addEventListener('pointerdown', (e) => { e.preventDefault(); btn.classList.add('held'); actionDown(); });
  btn.addEventListener('pointerup', () => { btn.classList.remove('held'); actionUp(); });
  btn.addEventListener('pointerleave', () => { btn.classList.remove('held'); });
  addEventListener('keydown', (e) => { if (e.code === 'Space' && !e.repeat) { e.preventDefault(); actionDown(); } });
  addEventListener('keyup', (e) => { if (e.code === 'Space') actionUp(); });
}

function actionDown() { if (state === 'process') processStage?.actionDown(); }
function actionUp() { if (state === 'process') processStage?.actionUp(); }

function startGame() {
  $('menu').classList.add('hidden');
  $('topbar').classList.remove('hidden');
  refreshTopbar();
  director.goTo('workshop', { duration: 1.6 });
  ordersToday = 0;
  spawnCustomer();
}

function spawnCustomer() {
  clearJewelry();
  order = createOrder(rng, save);
  stageScores = []; stageIndex = 0;
  if (customer) { scene.remove(customer.group); customer = null; }
  customer = createCharacter(THREE, { role: 'customer', seed: order.seed });
  const door = workshop.anchors.door || new THREE.Vector3(3.8, 0, 3.6);
  const spot = workshop.anchors.customerSpot || new THREE.Vector3(0.9, 0, 0.6);
  customer.group.position.copy(door);
  scene.add(customer.group);
  state = 'enter';
  director.goTo('delivery', { duration: 1.4 });
  audio.play?.('bell');
  customer.walkTo?.(spot, 2.2, () => {
    customer.faceTowards?.(benchTop());
    customer.gesture?.('wave');
    showOrder();
  });
  // walkTo 缺失时兜底
  if (!customer.walkTo) { customer.group.position.copy(spot); showOrder(); }
}

function showOrder() {
  state = 'order';
  $('ordCustomer').textContent = order.customerName;
  $('ordDiff').textContent = '难度 ' + '◆'.repeat(order.difficulty) + '◇'.repeat(3 - order.difficulty);
  $('ordStory').textContent = order.story;
  $('ordCat').textContent = order.categoryName;
  $('ordMetal').textContent = order.metalName;
  $('ordGem').textContent = order.stages.includes('set') ? order.gemName : '无';
  $('ordStages').textContent = order.stages.map((s) => STAGE_NAMES[s]).join(' · ');
  $('ordCost').textContent = order.materialCost.toLocaleString();
  $('ordReward').textContent = order.reward.toLocaleString();
  $('orderCard').classList.remove('hidden');
  director.goTo('bench', { duration: 1.3 });
}

function declineOrder() {
  $('orderCard').classList.add('hidden');
  customer?.setEmotion?.('sad');
  toast('顾客点点头，推门离开了');
  customerLeave(() => spawnCustomer());
}

function customerLeave(done) {
  const door = workshop.anchors.door || new THREE.Vector3(3.8, 0, 3.6);
  if (customer?.walkTo) customer.walkTo(door, 1.8, done);
  else done?.();
}

function acceptOrder() {
  if (!order) return;
  $('orderCard').classList.add('hidden');
  save.cash -= 0; // 材料成本在结算时统一扣，避免中途退出丢钱
  customer?.gesture?.('give');
  smith?.gesture?.('receive');
  // 成品模型先建好，粗坯形态，随工序推进
  clearJewelry();
  jewelry = buildJewelry(THREE, order.category, order.metal, { gemColor: order.gemColor, roughness: 0.65 });
  const bt = benchTop();
  jewelry.scale.setScalar(1.05);
  jewelry.position.set(bt.x, bt.y + 0.26, bt.z);
  jewelry.visible = false;
  jewelry.userData.setFormProgress?.(0);
  scene.add(jewelry);
  stageIndex = 0; stageScores = [];
  startStage();
}

function clearJewelry() {
  if (jewelry) { scene.remove(jewelry); jewelry = null; }
}

function startStage() {
  const stage = order.stages[stageIndex];
  state = 'process';
  $('stageHud').classList.remove('hidden');
  $('actionBtn').classList.remove('hidden');
  $('stageName').textContent = STAGE_NAMES[stage];
  $('stageHint').textContent = STAGE_HINTS[stage];
  $('stageSteps').innerHTML = order.stages.map((s, i) =>
    `<span class="${i === stageIndex ? 'on' : ''}">${i < stageIndex ? '●' : i === stageIndex ? '◉' : '○'}</span>`).join(' ');
  setGauge(0, stage === 'melt');
  $('actionBtn').textContent = { melt: '按住升温', forge: '敲', engrave: '按住拖动', set: '落座', polish: '按住抛光' }[stage];

  if (jewelry) {
    jewelry.visible = ['engrave', 'set', 'polish'].includes(stage);
    jewelry.userData.setFormProgress?.(stageIndex / order.stages.length);
    if (stage === 'polish') jewelry.userData.setRoughness?.(0.65);
  }
  smith?.gesture?.('work');

  processStage?.dispose?.();
  processStage = new ProcessStage(THREE, scene, workshop.anchors, audio, {
    onScore: (score) => onStageDone(stage, score),
    onProgress: (p) => setGauge(p, stage === 'melt'),
    onFeedback: (kind) => { if (kind === 'shake') shake = Math.min(1, shake + 0.55); },
  });
  processStage.start(stage, order, jewelry);
  const hintCam = processStage.cameraHint || (stage === 'melt' ? 'furnace' : 'closeup');
  const focus = processStage.focusPoint;
  if (focus && (stage === 'melt' || stage === 'polish')) {
    // 熔炼 / 抛光在工作室两侧，按工序焦点构图
    const off = stage === 'melt' ? new THREE.Vector3(1.9, 1.0, 2.3) : new THREE.Vector3(-1.7, 0.85, 2.1);
    director.goTo(hintCam, {
      duration: 1.2,
      targetOverride: { x: focus.x, y: focus.y, z: focus.z },
      posOverride: { x: focus.x + off.x, y: focus.y + off.y, z: focus.z + off.z },
    });
  } else {
    director.goTo(hintCam, { duration: 1.2 });
  }
}

function setGauge(p, showZone) {
  $('gaugeBar').style.width = `${Math.round(Math.min(1, Math.max(0, p)) * 100)}%`;
  const zone = $('gaugeZone');
  if (showZone) { zone.classList.remove('hidden'); zone.style.left = '72%'; zone.style.width = '20%'; }
  else zone.classList.add('hidden');
}

function onStageDone(stage, score) {
  stageScores.push(Math.min(1, Math.max(0, score)));
  audio.play?.(score >= 0.65 ? 'success' : 'fail');
  toast(`${STAGE_NAMES[stage]}完成 · ${Math.round(score * 100)} 分`);
  stageIndex += 1;
  if (stageIndex < order.stages.length) {
    setTimeout(startStage, 650);
  } else {
    setTimeout(showResult, 650);
  }
}

function showResult() {
  state = 'result';
  processStage?.dispose?.(); processStage = null;
  $('stageHud').classList.add('hidden');
  $('actionBtn').classList.add('hidden');
  if (jewelry) {
    jewelry.visible = true;
    jewelry.userData.setFormProgress?.(1);
    jewelry.userData.setRoughness?.(0.08);
  }
  const r = applyResult(save, order, stageScores);
  save = r.save; persist(); refreshTopbar();
  ordersToday += 1;
  audio.play?.('coin');
  customer?.setEmotion?.(r.quality >= 0.8 ? 'wow' : r.quality >= 0.55 ? 'happy' : 'sad');
  customer?.gesture?.('receive');
  smith?.gesture?.('give');

  $('resTitle').textContent = `${order.customerName} 的${order.categoryName}`;
  $('resQuality').textContent = r.tier.name;
  $('resLine').textContent = r.quality >= 0.8 ? '顾客捧着成品看了又看：“这就是我想要的样子。”'
    : r.quality >= 0.55 ? '顾客满意地点头：“做工很扎实，谢谢。”'
    : '顾客勉强收下：“下次……希望能再细一点。”';
  $('resScore').textContent = Math.round(r.quality * 100) + ' 分';
  $('resGross').textContent = '+' + r.gross.toLocaleString();
  $('resCost').textContent = '-' + order.materialCost.toLocaleString();
  $('resNet').textContent = (r.net >= 0 ? '+' : '') + r.net.toLocaleString();
  $('resRep').textContent = (r.tier.rep >= 0 ? '+' : '') + r.tier.rep;
  $('resCash').textContent = save.cash.toLocaleString();
  const unlockEl = $('resUnlock');
  if (r.newlyUnlocked.length) {
    unlockEl.textContent = '新品类解锁：' + r.newlyUnlocked.map((id) => CATEGORIES[id].name).join('、');
    unlockEl.classList.remove('hidden');
  } else unlockEl.classList.add('hidden');
  updateUpgradeBtn();
  $('btnNext').textContent = ordersToday >= ORDERS_PER_DAY ? '打烊结算' : '迎下一位顾客';
  $('resultCard').classList.remove('hidden');
  const bt = benchTop();
  director.startOrbit?.(new THREE.Vector3(bt.x, bt.y + 0.26, bt.z), 1.55, bt.y + 0.8, 0.5);
}

function updateUpgradeBtn() {
  $('btnUpgrade').textContent = save.toolLevel >= 5 ? '工具已满级' : `升级工具 Lv${save.toolLevel + 1}（${toolUpgradeCost(save).toLocaleString()}）`;
}

function nextCustomerOrDayEnd() {
  $('resultCard').classList.add('hidden');
  director.stopOrbit?.();
  customerLeave(() => {
    if (ordersToday >= ORDERS_PER_DAY) {
      const { rent, save: next } = endDay(save);
      save = next; persist(); refreshTopbar();
      state = 'dayEnd';
      $('dayTitle').textContent = `第 ${save.day - 1} 日打烊`;
      $('dayLine').textContent = `今天完成了 ${ORDERS_PER_DAY} 单，付掉租金 ${rent.toLocaleString()}。资金 ${save.cash.toLocaleString()}，声望 ${save.reputation}。关灯，明天继续。`;
      $('dayCard').classList.remove('hidden');
      director.goTo('workshop', { duration: 1.6 });
    } else {
      spawnCustomer();
    }
  });
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  const t = now / 1000;

  // 自动降级：持续低帧率时降像素比与阴影
  if (save.qualityMode === 'auto' && !degraded) {
    fpsAcc += dt; fpsN += 1; fpsTimer += dt;
    if (fpsTimer > 4) {
      const avgFps = fpsN / fpsAcc;
      if (avgFps < 27) { degraded = true; applyQuality(); toast('已自动切换省电画质保证流畅'); }
      fpsAcc = 0; fpsN = 0; fpsTimer = 0;
    }
  }

  workshop?.update?.(t, dt);
  smith?.update?.(t, dt);
  customer?.update?.(t, dt);
  if (state === 'process') processStage?.update?.(t, dt);
  if (jewelry?.visible && state === 'result') jewelry.rotation.y += dt * 0.7;
  director?.update?.(dt, t);
  if (shake > 0.01) {
    camera.position.x += (Math.random() - 0.5) * 0.03 * shake;
    camera.position.y += (Math.random() - 0.5) * 0.03 * shake;
    shake *= Math.pow(0.001, dt);
  }
  renderer.render(scene, camera);
}

init();
