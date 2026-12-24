// 《金匠小铺》V3 · 主流程与 UI 整合
// 状态机：menu → morning → enter → talk → design → plan → process → inspect → result
//         → (下一位顾客 | evening) → morning …
// 铁律：每个决策真实改变后续——沟通改预算/期望，设计改难度/成本/建议价，
// 报价改接单率，路线改品质上限/损耗/容错，检验结果改实际支付与口碑。
import * as THREE from '../../three.module.min.js';
import { createMaterials, applyEnvironment } from './materials.js';
import { buildWorkshop } from './workshop.js';
import { buildJewelry } from './jewelry.js';
import { createCharacter } from './characters.js';
import { CameraDirector } from './camera.js';
import { ProcessStage } from './processes.js';
import { AudioEngine } from './audio.js';
import {
  SAVE_KEY, V2_SAVE_KEY, OLD_SAVE_KEY, STAGE_NAMES, STAGE_HINTS,
  migrateSave, defaultSave, upgradeTool, toolUpgradeCost, endDay,
} from './logic.js';
import {
  DESIGN_OPTIONS, defaultDesign, evaluateDesign, acceptChance,
  createWorkpiece, applyStageResult, inspectWorkpiece, patternUnlocked,
} from './design.js';
import { createOrderV3, applyTalk, settleOrder } from './orders.js';
import {
  nextGoldPrice, buyMetal, sellScrap, buyGem, checkInventory, consumeInventory,
  chapterFor, checkChapter, CHAPTERS, ROUTES, applyRoute, routeUnlocked,
  SHOP_UPGRADES, buyShopUpgrade, shopUpgradeCost, shopEffects, BRAND_STYLES, setBrandStyle,
} from './economy.js';
import { SKILLS, gainSkill, toleranceBonus, lossReduction, stageSkill } from './skills.js';
import { rollEvent, applyEventChoice } from './events.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const shotMode = !!params.get('shot'); // 截图/调试模式不写存档，避免污染真实进度
const ALL_STAGES = ['melt', 'cast', 'quench', 'forge', 'shape', 'engrave', 'set', 'polish'];
const ACTION_LABELS = {
  melt: '按住升温', cast: '浇铸', quench: '淬火', forge: '敲',
  shape: '整形', engrave: '按住拖动', set: '落座', polish: '按住抛光',
};
const DESIGN_GROUPS = [
  { key: 'profiles', field: 'profile', label: '轮廓' },
  { key: 'purities', field: 'purity', label: '金属纯度' },
  { key: 'gemTypes', field: 'gemType', label: '宝石种类' },
  { key: 'settings', field: 'setting', label: '镶嵌方式' },
  { key: 'patterns', field: 'pattern', label: '纹样' },
  { key: 'finishes', field: 'finish', label: '表面处理' },
];

// ---------- 通用小工具（对逻辑模块返回形状做宽容归一） ----------
const fmt = (n) => Math.round(Number(n) || 0).toLocaleString();
const money = (n) => '¥' + fmt(n);
const clamp01 = (v) => Math.min(1, Math.max(0, Number(v) || 0));
const asRatio = (v) => (v == null ? null : Number(v) > 1 ? Number(v) / 100 : Number(v));
const pctText = (v) => (v == null ? '—' : Math.round(asRatio(v) * 100) + '%');
const signed = (n) => (n >= 0 ? '+' : '−') + fmt(Math.abs(n));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** 选项表归一：数组 / 对象映射 / 字符串数组 → [{id,name,...}] */
function optList(raw) {
  if (Array.isArray(raw)) {
    return raw.map((o) => (typeof o === 'string'
      ? { id: o, name: o }
      : { ...o, id: o.id ?? o.key ?? o.value, name: o.name ?? o.label ?? o.id ?? o.key }));
  }
  if (raw && typeof raw === 'object') {
    return Object.entries(raw).map(([id, o]) => (typeof o === 'string'
      ? { id, name: o }
      : { ...o, id, name: o.name ?? o.label ?? id }));
  }
  return [];
}
const optName = (list, id) => list.find((o) => o.id === id)?.name ?? id ?? '—';
const stageName = (s) => STAGE_NAMES?.[s] ?? s;

/** 设计字段读写：兼容 profile / profileId 等命名 */
function getDesignField(design, field) {
  if (!design) return undefined;
  return design[field] ?? design[field + 'Id'] ?? (field === 'gemType' ? design.gem : undefined);
}
function setDesignField(design, field, id) {
  design[field] = id;
  design[field + 'Id'] = id;
  if (field === 'gemType') design.gem = id;
}
function getGemCount(design) {
  const v = design?.gemCount ?? design?.count
    ?? (Array.isArray(design?.gems) ? design.gems.length : design?.gems);
  return Number.isFinite(v) ? v : 1;
}
function setGemCount(design, n) {
  design.gemCount = n;
  design.count = n;
  if (!Array.isArray(design.gems)) design.gems = n;
}

// ---------- 全局状态 ----------
let save = loadSave();
let renderer, scene, camera, director, workshop, audio;
let smith = null, customer = null, jewelry = null, stand = null, processStage = null;
let state = 'menu';
let order = null;            // 当前订单（沟通后预算/期望会被改写）
let design = null;           // 当前设计方案
let evalResult = null;       // evaluateDesign 结果（设计面板实时预览）
let routeId = null;          // 选定的工艺路线
let routedEval = null;       // applyRoute 后的评估（品质上限/损耗/工时已改）
let workpiece = null;        // 工件数据，逐道工序累积缺陷与损耗
let inspection = null;       // 检验结果
let quotedPrice = 0;         // 玩家报价（谈定后锁定）
let quoteAccepted = false;   // 报价已被顾客接受（改设计不再重谈价）
let retainUsed = false;      // 降价挽留只许一次
let talked = false;          // 本单是否已沟通
let consumed = false;        // 材料是否已扣（防重复扣）
let stageIndex = 0, stageScores = [], totalDefects = 0, totalLossGrams = 0;
let skillLevelUps = [];      // 本单技能升级记录，结算时展示
let customersSeen = 0;       // 今日已接待（婉拒/被拒也占一位）
let dayStats = freshDayStats();
let pendingGold = null;      // 晚间预告的明日金价，次晨生效
let eveningRent = 0, eveningDay = 1, eveningLedger = null;
let lastGoldTrend = null; // cloneSave 会丢未知字段，金价涨跌只存会话内
let selectedGemType = null;  // 采购宝石的当前选择
let shake = 0, lastT = performance.now(), fpsAcc = 0, fpsN = 0, fpsTimer = 0, degraded = false;
let rngState = (Date.now() % 2147483647) || 1;
const rng = () => { rngState = (rngState * 16807) % 2147483647; return (rngState - 1) / 2147483646; };

function freshDayStats() {
  return { completed: 0, rejected: 0, declined: 0, gross: 0, material: 0, net: 0, rep: 0 };
}
function loadSave() {
  try {
    return migrateSave(
      localStorage.getItem(OLD_SAVE_KEY),
      localStorage.getItem(V2_SAVE_KEY),
      localStorage.getItem(SAVE_KEY),
    );
  } catch { return defaultSave(); }
}
function persist() {
  if (shotMode) return;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* 隐私模式等静默 */ }
}
function toast(msg) {
  const el = $('toast');
  el.textContent = msg; el.classList.remove('hidden');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.add('hidden'), 3000);
}
const CARDS = ['morningCard', 'talkCard', 'designCard', 'planCard', 'inspectCard', 'resultCard', 'eveningCard'];
function showOnly(id) {
  for (const c of CARDS) $(c).classList.toggle('hidden', c !== id);
}
function hideCards() { for (const c of CARDS) $(c).classList.add('hidden'); }

/** 店铺效果（扩建改每日顾客数，设备改工序容错） */
function effects() {
  let fx = {};
  try { fx = shopEffects(save) || {}; } catch { fx = {}; }
  return {
    meltTolerance: Number(fx.meltTolerance) || 0,
    forgeTolerance: Number(fx.forgeTolerance) || 0,
    repMult: Number(fx.repMult) || 1,
    // 契约默认 3 位/日；若 economy 返回 1+扩建等级的口径则换算为 3 起、上限 4
    ordersPerDay: (() => { const v = Math.round(Number(fx.ordersPerDay) || 3);
      return v >= 3 ? v : Math.min(4, 2 + Math.max(1, v)); })(),
    collectorBonus: Number(fx.collectorBonus) || 0,
  };
}
function inventory() {
  const inv = save.inventory || {};
  return {
    gold24: Number(inv.gold24) || 0, gold18: Number(inv.gold18) || 0,
    silver: Number(inv.silver) || 0, scrapGrams: Number(inv.scrapGrams) || 0,
    gems: inv.gems && typeof inv.gems === 'object' ? inv.gems : {},
  };
}
function refreshTopbar() {
  const inv = inventory();
  $('sDay').textContent = save.day;
  $('sCash').textContent = fmt(save.cash);
  $('sRep').textContent = save.reputation;
  const trend = lastGoldTrend?.changePct;
  $('sGoldPrice').textContent = save.goldPrice
    ? fmt(save.goldPrice) + (trend ? (trend > 0 ? ' ↑' : ' ↓') : '') : '—';
  $('sGoldStock').textContent = (inv.gold24 + inv.gold18).toFixed(1) + 'g';
  $('sTool').textContent = 'Lv' + save.toolLevel;
  document.querySelectorAll('.btnUpgradeTool').forEach((b) => {
    b.textContent = save.toolLevel >= 5 ? '工具已满级'
      : `升级工具 Lv${save.toolLevel + 1}（${money(toolUpgradeCost(save))}）`;
  });
}

// ---------- 场景骨架（沿用 v2：渲染 / 画质降级 / 指针转发） ----------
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
  $('menuSaveInfo').textContent = save.migratedFromOld || save.migratedFrom
    ? `已迁移旧存档：第 ${save.day} 日 · 资金 ${money(save.cash)}（旧存档未改动）`
    : (save.ordersDone > 0
      ? `第 ${save.day} 日 · 已完成 ${save.ordersDone} 单 · 声望 ${save.reputation}`
      : '第一次开店：先备料，再迎第一位顾客。');

  requestAnimationFrame(frame);

  const shot = params.get('shot');
  if (shot) setTimeout(() => debugJump(shot), 60);
  window.__remake = {
    get state() { return state; },
    get save() { return save; },
    get order() { return order; },
    get design() { return design; },
    get evalResult() { return evalResult; },
    get routedEval() { return routedEval; },
    get workpiece() { return workpiece; },
    get inspection() { return inspection; },
    get quotedPrice() { return quotedPrice; },
    startGame, debugJump,
    debugAcceptDesign: () => { if (state === 'design') { quoteAccepted = true; showPlan(); } },
    debugFinishStage: (score = 0.9, details = {}) => {
      if (state === 'process') onStageDone(currentStages()[stageIndex], score, details);
    },
  };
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

  // 早晨 / 晚间
  $('btnStartDay').onclick = () => { audio.play?.('bell'); startDay(); };
  $('btnNextDay').onclick = () => { audio.play?.('click'); nextDay(); };
  $('btnSellScrap').onclick = () => doSellScrap();
  $('btnBuyGem').onclick = () => doBuyGem();
  $('btnBuyGemPlan').onclick = () => doBuyGem();
  document.querySelectorAll('[data-buy]').forEach((b) => {
    b.onclick = () => { const [key, grams] = b.dataset.buy.split(':'); doBuyMetal(key, Number(grams)); };
  });
  document.querySelectorAll('.btnUpgradeTool').forEach((b) => { b.onclick = () => doUpgradeTool(); });
  document.querySelectorAll('[data-open-skills]').forEach((b) => { b.onclick = () => showSkills(); });
  $('btnCloseSkills').onclick = () => $('skillsCard').classList.add('hidden');

  // 沟通
  $('btnDeclineTalk').onclick = () => { audio.play?.('paper'); declineCustomer(); };
  $('btnToDesign').onclick = () => { audio.play?.('click'); showDesign(); };

  // 设计报价
  $('btnBackTalk').onclick = () => { audio.play?.('paper'); showTalk(true); };
  $('btnConfirmQuote').onclick = () => confirmQuote();
  $('btnRetain').onclick = () => retainCustomer();
  $('btnSendAway').onclick = () => { dayStats.rejected += 1; customerLeaves('顾客摇摇头，推门离开了'); };
  $('btnSuggested').onclick = () => setQuotedPrice(evalResult?.suggestedPrice ?? quotedPrice);
  $('btnPriceMinus').onclick = () => setQuotedPrice(quotedPrice - priceStep());
  $('btnPricePlus').onclick = () => setQuotedPrice(quotedPrice + priceStep());
  $('desPriceRange').addEventListener('input', (e) => setQuotedPrice(Number(e.target.value), true));

  // 工艺规划
  $('btnBackDesign').onclick = () => { audio.play?.('paper'); showDesign(true); };
  $('btnStartCraft').onclick = () => startCraft();

  // 检验 / 结算
  $('btnDeliver').onclick = () => { audio.play?.('coin'); showResult(); };
  $('btnNext').onclick = () => { audio.play?.('click'); finishCustomer(); };

  // 指针转发给工序（沿用 v2）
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
  enterMorning();
}

// ---------- 章节 / 品牌解锁 ----------
function chapterInfo() {
  let ch = null;
  try { ch = chapterFor(save); } catch { ch = null; }
  if (ch && typeof ch === 'object') {
    return {
      num: Number(ch.index ?? ch.id ?? ch.level ?? ch.chapter ?? save.chapter ?? 1) || 1,
      name: ch.name ?? ch.title ?? `第 ${save.chapter ?? 1} 章`,
      goal: ch.goal ?? ch.desc ?? ch.objective ?? ch.description ?? '',
      targetRep: ch.targetRep ?? ch.goalRep ?? ch.repTarget ?? null,
    };
  }
  const num = Number(ch ?? save.chapter ?? 1) || 1;
  const info = (CHAPTERS || [])[num - 1] || {};
  const next = (CHAPTERS || [])[num];
  return {
    num, name: info.name || `第 ${num} 章`,
    goal: next ? `下一章「${next.name}」需声望 ${next.repGoal}、完成 ${next.ordersGoal} 单` : (info.unlock || ''),
    targetRep: next?.repGoal ?? null,
  };
}
function chapterLine() {
  const ch = chapterInfo();
  const progress = ch.targetRep ? `声望 ${save.reputation} / ${ch.targetRep}` : `声望 ${save.reputation}`;
  return `章节「${ch.name}」${ch.goal ? '：' + ch.goal : ''}（${progress}）`;
}
function brandUnlocked() {
  return chapterInfo().num >= 2 || (save.reputation || 0) >= 50;
}

// ---------- 早晨准备：金价决定采购成本，库存决定能不能开工 ----------
function enterMorning(opts = {}) {
  state = 'morning';
  dayStats = freshDayStats();
  customersSeen = 0;
  clearJewelry();
  if (customer) { scene.remove(customer.group); customer = null; }
  renderMorning();
  showOnly('morningCard');
  director.goTo('workshop', { duration: 1.4 });
  if (!opts.skipEvent) maybeEvent('morning');
}
function goldTrendText() {
  const t = lastGoldTrend;
  if (!save.goldPrice) return '金价 —';
  if (!t || !t.changePct) return `金价 ${money(save.goldPrice)}/g`;
  const pct = Math.abs(t.changePct <= 1 ? t.changePct * 100 : t.changePct).toFixed(1);
  return `金价 ${money(save.goldPrice)}/g ${t.changePct > 0 ? '↑' : '↓'} ${pct}%`;
}
function gemTypeOptions() {
  return optList(DESIGN_OPTIONS?.gemTypes)
    .filter((o) => !/none|无/i.test(String(o.id)) && !/无/.test(String(o.name)));
}
function renderInventory(el) {
  const inv = inventory();
  const gemNames = gemTypeOptions();
  const gemText = Object.entries(inv.gems)
    .filter(([, n]) => Number(n) > 0)
    .map(([id, n]) => `${optName(gemNames, id)}×${n}`).join(' ') || '无';
  el.innerHTML = [
    ['24K 金', inv.gold24.toFixed(1) + 'g'], ['18K 金', inv.gold18.toFixed(1) + 'g'],
    ['银', inv.silver.toFixed(1) + 'g'], ['废料', inv.scrapGrams.toFixed(1) + 'g'],
    ['宝石', gemText], ['资金', money(save.cash)],
  ].map(([k, v]) => `<div><em>${k}</em><b>${esc(v)}</b></div>`).join('');
}
function renderMorning() {
  $('morTitle').textContent = `第 ${save.day} 日 · 早晨准备`;
  $('morGold').textContent = goldTrendText();
  $('morChapter').textContent = `${chapterLine()}。今日预计接待 ${effects().ordersPerDay} 位顾客——先看金价备料，库存不足开工时会被卡住。`;
  renderInventory($('morInv'));
  $('btnSellScrap').textContent = `卖废料（${inventory().scrapGrams.toFixed(1)}g）`;
  // 宝石采购选择
  const gems = gemTypeOptions();
  if (!selectedGemType || !gems.some((g) => g.id === selectedGemType)) selectedGemType = gems[0]?.id ?? null;
  $('morGemChips').innerHTML = gems.map((g) =>
    `<button type="button" class="chipBtn ${g.id === selectedGemType ? 'on' : ''}" data-gem="${esc(g.id)}">${esc(g.name)}</button>`).join('');
  $('morGemChips').querySelectorAll('[data-gem]').forEach((b) => {
    b.onclick = () => { selectedGemType = b.dataset.gem; renderMorning(); };
  });
  renderShop($('morShop'));
  renderBrand($('morBrand'));
  refreshTopbar();
}
function startDay() {
  hideCards();
  spawnCustomer();
}

// ---------- 店铺升级 / 品牌风格（真实改容错、客流、口碑） ----------
function shopLevel(id) {
  const src = save.shopUpgrades ?? save.shop ?? save.upgrades ?? {};
  const v = src?.[id];
  return Number(v?.level ?? v) || 0;
}
function shopCostText(up, level) {
  const max = Number(up.maxLevel ?? up.max) || null;
  if (max && level >= max) return '已满级';
  let cost = null;
  try { cost = shopUpgradeCost(save, up.id); } catch { cost = null; }
  if (Number.isFinite(cost)) return `升级 ${money(cost)}`;
  return '升级';
}
function renderShop(el) {
  const ups = optList(SHOP_UPGRADES);
  if (!ups.length) { el.innerHTML = '<p class="prefsLine">暂无可升级项目。</p>'; return; }
  el.innerHTML = ups.map((up) => {
    const lv = shopLevel(up.id);
    const max = Number(up.maxLevel ?? up.max) || null;
    const desc = up.desc ?? up.effect ?? up.description ?? '';
    return `<div class="shopItem"><div class="sInfo">
      <div class="sName">${esc(up.name)}<span class="lv">Lv${lv}${max ? ' / ' + max : ''}</span></div>
      ${desc ? `<div class="sDesc">${esc(desc)}</div>` : ''}
    </div><button type="button" class="chipBtn gold" data-shop="${esc(up.id)}"
      ${max && lv >= max ? 'disabled' : ''}>${esc(shopCostText(up, lv))}</button></div>`;
  }).join('');
  el.querySelectorAll('[data-shop]').forEach((b) => { b.onclick = () => doShopUpgrade(b.dataset.shop); });
}
function doShopUpgrade(id) {
  let r;
  try { r = buyShopUpgrade(save, id); } catch (e) { toast('升级失败：' + e.message); return; }
  if (r?.save) save = r.save;
  if (r && r.ok === false) { toast(r.message || '资金不足，无法升级'); return; }
  persist(); audio.play?.('coin');
  toast(r?.message || '店铺升级完成，效果已生效');
  refreshTopbar();
  if (state === 'morning') renderMorning();
  if (state === 'evening') renderEvening();
}
function renderBrand(el) {
  const styles = optList(BRAND_STYLES);
  if (!brandUnlocked()) {
    el.innerHTML = '<span class="prefsLine">章节达到第 2 章或声望 ≥ 50 后解锁品牌风格（会影响口碑与高端客流）。</span>';
    return;
  }
  if (!styles.length) { el.innerHTML = '<span class="prefsLine">暂无品牌风格。</span>'; return; }
  const current = save.brandStyle ?? save.brand ?? null;
  el.innerHTML = styles.map((s) =>
    `<button type="button" class="chipBtn ${s.id === current ? 'on' : ''}" data-brand="${esc(s.id)}"
      title="${esc(s.desc ?? '')}">${esc(s.name)}${s.desc ? `<small>${esc(s.desc)}</small>` : ''}</button>`).join('');
  el.querySelectorAll('[data-brand]').forEach((b) => {
    b.onclick = () => {
      let r;
      try { r = setBrandStyle(save, b.dataset.brand); } catch (e) { toast(e.message); return; }
      save = r?.save ?? r ?? save;
      persist(); audio.play?.('click');
      toast(r?.message || `品牌风格已设为「${optName(styles, b.dataset.brand)}」`);
      if (state === 'morning') renderMorning();
      if (state === 'evening') renderEvening();
    };
  });
}
function doUpgradeTool() {
  const r = upgradeTool(save);
  if (r.ok) {
    save = r.save; persist(); audio.play?.('coin');
    toast(`工具升级到 Lv${save.toolLevel}，制作容错与工费都更好了`);
  } else {
    toast(save.toolLevel >= 5 ? '工具已满级' : `资金不足，升级需要 ${money(toolUpgradeCost(save))}`);
  }
  refreshTopbar();
}

// ---------- 采购（花钱换库存，开工时真实消耗） ----------
function applyBuyResult(r, fallbackMsg) {
  if (r?.save) save = r.save;
  if (r && r.ok === false) { toast(r.message || '采购失败'); return false; }
  persist(); audio.play?.('coin');
  toast(r?.message || fallbackMsg);
  refreshTopbar();
  if (state === 'morning') renderMorning();
  if (state === 'plan') renderPlan();
  return true;
}
function doBuyMetal(key, grams) {
  let r;
  try { r = buyMetal(save, key, grams); } catch (e) { toast('采购失败：' + e.message); return; }
  applyBuyResult(r, `已购入 ${grams}g`);
}
function doBuyGem() {
  if (!selectedGemType) { toast('没有可采购的宝石种类'); return; }
  let r;
  try { r = buyGem(save, selectedGemType, 1); } catch (e) { toast('采购失败：' + e.message); return; }
  applyBuyResult(r, '已购入 1 颗宝石');
}
function doSellScrap() {
  let r;
  try { r = sellScrap(save); } catch (e) { toast('出售失败：' + e.message); return; }
  applyBuyResult(r, '废料已回收');
}

// ---------- 技能面板（容错/减损真实生效） ----------
function showSkills() {
  const list = optList(SKILLS);
  $('skillsList').innerHTML = list.map((sk) => {
    const cur = save.skills?.[sk.id] ?? {};
    const level = Number(cur.level ?? cur) || 0;
    const xp = Number(cur.xp) || 0;
    let tol = 0;
    try { tol = Number(toleranceBonus(save.skills, sk.id)) || 0; } catch { tol = 0; }
    return `<div class="skillItem">
      <div class="skTop"><span class="skName">${esc(sk.name)}</span>
      <span class="skLv">Lv${level} · XP ${fmt(xp)}${tol > 0 ? ` · 容错 +${tol.toFixed(2)}` : ''}</span></div>
      ${sk.desc ? `<div class="skDesc">${esc(sk.desc)}</div>` : ''}
      <div class="barTrack"><i style="width:${Math.min(100, xp % 100)}%"></i></div>
    </div>`;
  }).join('') || '<p class="prefsLine">暂无技能数据。</p>';
  $('skillsCard').classList.remove('hidden');
  audio.play?.('paper');
}

// ---------- 事件（选择真实改存档） ----------
function maybeEvent(phase) {
  let ev = null;
  try { ev = rollEvent(rng, save, phase); } catch { ev = null; }
  if (!ev || !Array.isArray(ev.choices) || !ev.choices.length) return;
  $('evTitle').textContent = ev.title || '突发事件';
  $('evDesc').textContent = ev.desc || '';
  $('evChoices').innerHTML = ev.choices.map((c) =>
    `<button type="button" class="talkOpt" data-ev="${esc(c.id)}">${esc(c.label)}${c.hint ? `<small>${esc(c.hint)}</small>` : ''}</button>`).join('');
  $('evChoices').querySelectorAll('[data-ev]').forEach((b) => {
    b.onclick = () => {
      let r;
      try { r = applyEventChoice(save, ev, b.dataset.ev, rng); } catch (e) { toast(e.message); }
      if (r?.save) save = r.save;
      persist(); refreshTopbar();
      $('eventCard').classList.add('hidden');
      audio.play?.('click');
      if (r?.message) toast(r.message);
      if (state === 'morning') renderMorning();
      if (state === 'evening') renderEvening();
    };
  });
  $('eventCard').classList.remove('hidden');
}

// ---------- 顾客入场与沟通（对话改预算与期望） ----------
function resetOrderState() {
  design = null; evalResult = null; routeId = null; routedEval = null;
  workpiece = null; inspection = null; quotedPrice = 0;
  quoteAccepted = false; retainUsed = false; talked = false; consumed = false;
  stageIndex = 0; stageScores = []; totalDefects = 0; totalLossGrams = 0;
  skillLevelUps = [];
}
function spawnCustomer() {
  clearJewelry();
  resetOrderState();
  order = createOrderV3(rng, save);
  customersSeen += 1;
  if (customer) { scene.remove(customer.group); customer = null; }
  customer = createCharacter(THREE, { role: 'customer', seed: order.seed ?? customersSeen * 17 });
  const door = workshop.anchors.door || new THREE.Vector3(3.8, 0, 3.6);
  const spot = workshop.anchors.customerSpot || new THREE.Vector3(0.9, 0, 0.6);
  customer.group.position.copy(door);
  scene.add(customer.group);
  state = 'enter';
  hideCards();
  director.goTo('delivery', { duration: 1.4 });
  audio.play?.('bell');
  if (customer.walkTo) {
    customer.walkTo(spot, 2.2, () => {
      customer.faceTowards?.(benchTop());
      customer.gesture?.('wave');
      showTalk();
    });
  } else {
    customer.group.position.copy(spot);
    showTalk();
  }
}
function prefsText(prefs) {
  if (!prefs) return '';
  if (Array.isArray(prefs)) {
    return prefs.map((p) => (typeof p === 'string' ? p : p.label ?? p.name ?? p.text ?? '')).filter(Boolean).join('、');
  }
  if (typeof prefs === 'object') {
    const keyMap = { profile: ['profiles', '轮廓'], purity: ['purities', '纯度'], gemType: ['gemTypes', '宝石'],
      setting: ['settings', '镶嵌'], pattern: ['patterns', '纹样'], finish: ['finishes', '表面'] };
    return Object.entries(prefs).filter(([, v]) => v != null && v !== 'none').map(([k, v]) => {
      const m = keyMap[k];
      return m ? `${m[1]}·${optName(optList(DESIGN_OPTIONS?.[m[0]]), v)}` : `${k}：${v}`;
    }).join('、');
  }
  return String(prefs);
}
function showTalk(back = false) {
  state = 'talk';
  const diff = Math.min(5, Math.max(1, Math.round((Number(order.difficulty) || 2) / 2)));
  $('talkCustomer').textContent = order.customerName || '顾客';
  $('talkDiff').textContent = `难度 ${difficultyText(order.difficulty)} ` + '◆'.repeat(diff) + '◇'.repeat(5 - diff);
  $('talkType').textContent = order.typeName || order.type || '普通订单';
  $('talkDeadline').textContent = order.deadlineDays ? `截止 ${order.deadlineDays} 天内` : '不赶工期';
  $('talkStory').textContent = order.story || '';
  $('talkCat').textContent = order.categoryName || order.category || '—';
  $('talkMetal').textContent = order.metalName || order.metal || '—';
  $('talkGem').textContent = order.gemName || '无';
  $('talkBudget').textContent = money(order.budget);
  $('talkQuality').textContent = pctText(order.qualityReq);
  $('talkExpect').textContent = order.expectation == null ? '—' : pctText(order.expectation);
  const prefs = prefsText(order.prefs);
  $('talkPrefs').innerHTML = prefs ? `偏好：<b>${esc(prefs)}</b>` : '';
  if (!back) { $('talkReply').classList.add('hidden'); $('talkReply').textContent = ''; }
  const options = Array.isArray(order.talkOptions) ? order.talkOptions : [];
  $('talkOptions').innerHTML = options.map((o) =>
    `<button type="button" class="talkOpt" data-talk="${esc(o.id)}" ${talked ? 'disabled' : ''}>${esc(o.label)}</button>`).join('')
    || '<p class="prefsLine">顾客没什么特别想说的。</p>';
  $('talkOptions').querySelectorAll('[data-talk]').forEach((b) => {
    b.onclick = () => doTalk(b.dataset.talk);
  });
  $('btnToDesign').textContent = talked || !options.length ? '进入设计报价' : '不聊了，直接设计';
  showOnly('talkCard');
  director.goTo('bench', { duration: 1.3 });
}
function doTalk(optionId) {
  const option = (order.talkOptions || []).find((o) => o.id === optionId);
  const budgetBefore = Number(order.budget) || 0;
  const expectBefore = order.expectation;
  let r;
  try { r = applyTalk(order, optionId); } catch (e) { toast(e.message); return; }
  const next = r?.order ?? (r && r.budget != null ? r : order);
  order = next;
  talked = true;
  audio.play?.('paper');
  customer?.gesture?.('think');
  const reply = r?.reply ?? option?.reply ?? '顾客点了点头。';
  const budgetDelta = (Number(order.budget) || 0) - budgetBefore;
  const expectDelta = (order.expectation != null && expectBefore != null)
    ? Math.round((asRatio(order.expectation) - asRatio(expectBefore)) * 100) : null;
  const effectsText = [
    budgetDelta ? `预算 ${budgetBefore ? money(budgetBefore) + ' → ' : ''}<b>${money(order.budget)}</b>（${signed(budgetDelta)}）` : '',
    expectDelta ? `期望 ${expectDelta > 0 ? '提高' : '降低'} ${Math.abs(expectDelta)}%——交付品质更${expectDelta > 0 ? '不能马虎' : '容易让顾客满意'}` : '',
  ].filter(Boolean).join('；');
  const el = $('talkReply');
  el.innerHTML = `「${esc(reply)}」${effectsText ? '<br>' + effectsText : ''}`;
  el.classList.remove('hidden');
  $('talkBudget').textContent = money(order.budget);
  $('talkExpect').textContent = order.expectation == null ? '—' : pctText(order.expectation);
  $('talkOptions').querySelectorAll('[data-talk]').forEach((b) => {
    b.disabled = true;
    b.classList.toggle('on', b.dataset.talk === optionId);
  });
  $('btnToDesign').textContent = '进入设计报价';
}
function declineCustomer() {
  dayStats.declined += 1;
  customerLeaves('顾客点点头，推门离开了');
}
function customerLeaves(msg) {
  hideCards();
  customer?.setEmotion?.('sad');
  if (msg) toast(msg);
  director.stopOrbit?.();
  const door = workshop.anchors.door || new THREE.Vector3(3.8, 0, 3.6);
  const done = () => {
    if (customer) { scene.remove(customer.group); customer = null; }
    if (customersSeen >= effects().ordersPerDay) enterEvening();
    else spawnCustomer();
  };
  if (customer?.walkTo) customer.walkTo(door, 1.8, done);
  else done();
}

// ---------- 设计报价（选择实时改难度/成本/建议价，报价改接单率） ----------
function evaluate() {
  try {
    evalResult = evaluateDesign(design, order, { goldPrice: save.goldPrice, skills: save.skills });
  } catch (e) {
    console.warn('evaluateDesign', e);
    evalResult = evalResult || { difficulty: 1, grams: 0, materialCost: 0, laborFee: 0, suggestedPrice: order.budget || 1000, stages: ALL_STAGES, qualityCap: 1, hours: 1 };
  }
  return evalResult;
}
function currentStages() {
  const stages = routedEval?.stages ?? evalResult?.stages;
  return Array.isArray(stages) && stages.length ? stages : ALL_STAGES;
}
function difficultyText(d) {
  if (d == null) return '—';
  return Number(d) <= 1 ? pctText(d) : Number(d).toFixed(1);
}
function showDesign(back = false) {
  state = 'design';
  if (!design) {
    design = { ...defaultDesign(order) };
    if (!design.category) design.category = order.category;
    evaluate();
    quotedPrice = Math.round(evalResult.suggestedPrice || order.budget || 1000);
    const lo = Math.max(50, Math.floor(Math.min(quotedPrice, order.budget || quotedPrice) * 0.4 / 10) * 10);
    const hi = Math.ceil(Math.max(quotedPrice, order.budget || quotedPrice) * 1.9 / 10) * 10;
    const range = $('desPriceRange');
    range.min = lo; range.max = hi; range.step = 10;
  } else {
    evaluate();
  }
  $('desTitle').textContent = `${order.customerName} 的${order.categoryName || ''}设计`;
  $('desBudget').textContent = `预算 ${money(order.budget)} · 品质要求 ${pctText(order.qualityReq)}`;
  $('desReject').classList.add('hidden');
  $('desMainBtns').classList.remove('hidden');
  $('btnBackTalk').disabled = quoteAccepted;
  $('btnConfirmQuote').textContent = quoteAccepted ? '确认设计，进入规划' : '确认报价';
  renderDesignGroups();
  renderEval();
  setQuotedPrice(quotedPrice, false, true);
  showOnly('designCard');
  director.goTo('bench', { duration: 1.2 });
  if (back) toast('价格已谈定锁定；改设计只会改变你的成本与难度');
}
function renderDesignGroups() {
  const wrap = $('desGroups');
  wrap.innerHTML = DESIGN_GROUPS.map((g) => {
    const options = optList(DESIGN_OPTIONS?.[g.key]);
    if (!options.length) return '';
    const current = getDesignField(design, g.field) ?? options[0].id;
    if (getDesignField(design, g.field) == null) setDesignField(design, g.field, current);
    const chips = options.map((o) => {
      let locked = false;
      if (g.key === 'patterns') {
        try { locked = !patternUnlocked(o.id, save.skills); } catch { locked = false; }
      }
      const sub = locked ? '技能未解锁' : (o.desc && String(o.desc).length <= 14 ? o.desc : '');
      return `<button type="button" class="chipBtn ${o.id === current ? 'on' : ''}"
        data-group="${g.field}" data-id="${esc(o.id)}" ${locked ? 'disabled' : ''}
        title="${esc(o.desc ?? '')}">${esc(o.name)}${sub ? `<small>${esc(sub)}</small>` : ''}</button>`;
    }).join('');
    return `<div class="designGroup"><div class="gLabel">${g.label}</div>
      <div class="chipWrap">${chips}</div></div>`;
  }).join('') + `<div class="designGroup"><div class="gLabel">宝石数量</div>
    <span class="stepper"><button type="button" class="stepBtn" id="btnGemMinus">−</button>
    <span class="stepVal" id="desGemCount">${getGemCount(design)} 颗</span>
    <button type="button" class="stepBtn" id="btnGemPlus">＋</button></span></div>`;
  wrap.querySelectorAll('[data-group]').forEach((b) => {
    b.onclick = () => {
      setDesignField(design, b.dataset.group, b.dataset.id);
      if (b.dataset.group === 'setting') {
        if (b.dataset.id === 'none') setGemCount(design, 0);
        else if (getGemCount(design) === 0) setGemCount(design, 1);
      }
      audio.play?.('click');
      evaluate();
      renderDesignGroups();
      renderEval();
      renderAccept();
    };
  });
  $('btnGemMinus').onclick = () => changeGemCount(-1);
  $('btnGemPlus').onclick = () => changeGemCount(1);
}
function changeGemCount(delta) {
  setGemCount(design, Math.min(9, Math.max(0, getGemCount(design) + delta)));
  if (getGemCount(design) > 0 && getDesignField(design, 'setting') === 'none') {
    const first = optList(DESIGN_OPTIONS?.settings).find((o) => o.id !== 'none');
    if (first) setDesignField(design, 'setting', first.id); // 有宝石必须有镶嵌，否则评估会忽略宝石
    renderDesignGroups();
  }
  audio.play?.('click');
  evaluate();
  const countEl = $('desGemCount');
  if (countEl) countEl.textContent = getGemCount(design) + ' 颗';
  renderEval();
  renderAccept();
}
function renderEval() {
  const ev = evalResult;
  const cells = [
    ['制作难度', difficultyText(ev.difficulty)],
    ['有效难度', difficultyText(ev.effectiveDifficulty ?? ev.difficulty)],
    ['用料克重', ev.grams != null ? Number(ev.grams).toFixed(1) + 'g' : '—'],
    ['材料费', money(ev.materialCost)],
    ['工费', money(ev.laborFee)],
    ['建议价', money(ev.suggestedPrice)],
    ['品质上限', pctText(ev.qualityCap)],
    ['预计工时', ev.hours != null ? Number(ev.hours).toFixed(1) + ' 小时' : '—'],
    ['顾客预算', money(order.budget)],
  ];
  $('desEval').innerHTML = cells.map(([k, v]) =>
    `<div><em>${k}</em><b class="${k === '建议价' ? 'gold' : ''}">${esc(v)}</b></div>`).join('');
  $('desStages').innerHTML = '工序链：<b>' + currentStages().map(stageName).join(' → ') + '</b>';
}
function priceStep() {
  return Math.max(10, Math.round((evalResult?.suggestedPrice || 1000) * 0.02 / 10) * 10);
}
function acceptRatio(price) {
  let v;
  try { v = acceptChance(evalResult, price, order); } catch { v = 0.5; }
  return clamp01(asRatio(v) ?? 0.5);
}
function setQuotedPrice(price, fromSlider = false, silent = false) {
  const range = $('desPriceRange');
  const lo = Number(range.min) || 50, hi = Number(range.max) || 99999;
  quotedPrice = Math.min(hi, Math.max(lo, Math.round(Number(price) || lo)));
  if (!fromSlider) range.value = quotedPrice;
  range.disabled = quoteAccepted;
  $('btnPriceMinus').disabled = quoteAccepted;
  $('btnPricePlus').disabled = quoteAccepted;
  $('btnSuggested').disabled = quoteAccepted;
  $('desPriceVal').textContent = money(quotedPrice);
  if (!silent) audio.play?.('click');
  renderAccept();
}
function renderAccept() {
  const ratio = acceptRatio(quotedPrice);
  const bar = $('desAcceptBar');
  bar.style.width = Math.round(ratio * 100) + '%';
  $('desAcceptVal').textContent = Math.round(ratio * 100) + '%';
  const profit = quotedPrice - (evalResult?.materialCost || 0);
  const vsBudget = quotedPrice - (order.budget || 0);
  const vsSuggested = quotedPrice - (evalResult?.suggestedPrice || quotedPrice);
  $('desProfit').innerHTML =
    `成交预计净利 <b>${money(profit)}</b>（报价 − 材料费）；` +
    (vsBudget > 0 ? `超出顾客预算 <b>${money(vsBudget)}</b>，接单率承压。`
      : `在顾客预算内，还差 <b>${money(-vsBudget)}</b> 到预算上限。`) +
    (vsSuggested !== 0 ? ` 比建议价${vsSuggested > 0 ? '高' : '低'} ${money(Math.abs(vsSuggested))}。` : ' 正好是建议价。') +
    (quoteAccepted ? ' 价格已谈定锁定。' : '');
}
function confirmQuote() {
  audio.play?.('click');
  if (quoteAccepted) { showPlan(); return; }
  const ratio = acceptRatio(quotedPrice);
  if (rng() < ratio) {
    quoteAccepted = true;
    customer?.setEmotion?.('happy');
    customer?.gesture?.('give');
    smith?.gesture?.('receive');
    toast(`顾客接受了 ${money(quotedPrice)} 的报价`);
    showPlan();
  } else {
    customer?.setEmotion?.('sad');
    customer?.gesture?.('think');
    audio.play?.('fail');
    const retainPrice = Math.round(quotedPrice * 0.88 / 10) * 10;
    const retainRatio = acceptRatio(retainPrice);
    $('desRejectLine').textContent =
      `「${money(quotedPrice)} 有点超出我的预算了……」顾客起身准备离开。你只有一次降价挽留的机会。`;
    $('btnRetain').textContent = retainUsed
      ? '已挽留过'
      : `降价至 ${money(retainPrice)} 挽留（成功率 ${Math.round(retainRatio * 100)}%）`;
    $('btnRetain').disabled = retainUsed;
    $('btnRetain').dataset.price = retainPrice;
    $('desReject').classList.remove('hidden');
    $('desMainBtns').classList.add('hidden');
  }
}
function retainCustomer() {
  if (retainUsed) return;
  retainUsed = true;
  quotedPrice = Number($('btnRetain').dataset.price) || quotedPrice;
  $('desPriceVal').textContent = money(quotedPrice);
  $('desPriceRange').value = quotedPrice;
  renderAccept();
  if (rng() < acceptRatio(quotedPrice)) {
    quoteAccepted = true;
    customer?.setEmotion?.('happy');
    toast(`顾客回头了：${money(quotedPrice)}，成交`);
    showPlan();
  } else {
    dayStats.rejected += 1;
    customerLeaves('降价也没能留住顾客');
  }
}

// ---------- 工艺规划（路线改品质上限/损耗/工时，库存不足不能开工） ----------
function routeList() { return optList(ROUTES); }
function routedEvalFor(id) {
  try {
    const r = applyRoute({ ...evalResult }, id);
    const ev = r?.eval ?? r;
    if (ev && (ev.stages || ev.qualityCap != null || ev.suggestedPrice != null)) return ev;
  } catch (e) { console.warn('applyRoute', e); }
  return evalResult;
}
function routeEffectText(route) {
  const labels = {
    qualityCapDelta: ['品质上限', (v) => (v >= 0 ? '+' : '−') + Math.abs(Math.round(asRatio(v) * 100)) + '%'],
    qualityCap: ['品质上限', (v) => pctText(v)],
    lossMult: ['损耗', (v) => '×' + Number(v).toFixed(2)],
    lossDelta: ['损耗', (v) => signed(v)],
    tolerance: ['容错', (v) => '+' + Number(v).toFixed(2)],
    toleranceBonus: ['容错', (v) => '+' + Number(v).toFixed(2)],
    toleranceDelta: ['容错', (v) => (v >= 0 ? '+' : '−') + Math.abs(Number(v)).toFixed(2)],
    laborMult: ['工费', (v) => '×' + Number(v).toFixed(2)],
    difficultyDelta: ['难度', (v) => (v >= 0 ? '+' : '') + Number(v).toFixed(1)],
    difficultyMult: ['难度', (v) => '×' + Number(v).toFixed(2)],
    hoursMult: ['工时', (v) => '×' + Number(v).toFixed(2)],
    hoursDelta: ['工时', (v) => (v >= 0 ? '+' : '') + Number(v).toFixed(1) + 'h'],
    priceMult: ['售价', (v) => '×' + Number(v).toFixed(2)],
    repMult: ['口碑', (v) => '×' + Number(v).toFixed(2)],
    materialMult: ['材料', (v) => '×' + Number(v).toFixed(2)],
    defectMult: ['缺陷', (v) => '×' + Number(v).toFixed(2)],
  };
  return Object.entries(labels)
    .filter(([k]) => Number.isFinite(route?.[k]))
    .map(([k, [label, f]]) => `${label} ${f(route[k])}`)
    .join(' · ');
}
function missingText(missing) {
  if (!missing) return '';
  if (typeof missing === 'string') return missing;
  if (Array.isArray(missing)) {
    return missing.map((m) => (typeof m === 'string' ? m
      : `${m.label ?? m.name ?? m.key ?? '材料'} 需要 ${m.need ?? '?'}，现有 ${m.have ?? 0}`)).join('；');
  }
  if (typeof missing === 'object') {
    return Object.entries(missing).map(([k, v]) => `${k} 还差 ${typeof v === 'object' ? JSON.stringify(v) : v}`).join('、');
  }
  return String(missing);
}
function showPlan() {
  state = 'plan';
  const routes = routeList();
  const usable = (r) => { try { return routeUnlocked(r.id, save.skills); } catch { return true; } };
  if (!routeId || !routes.some((r) => r.id === routeId && usable(r))) {
    routeId = routes.find(usable)?.id ?? routes[0]?.id ?? null;
  }
  renderPlan();
  showOnly('planCard');
  director.goTo('bench', { duration: 1.1 });
}
function renderPlan() {
  const routes = routeList();
  routedEval = routeId ? routedEvalFor(routeId) : evalResult;
  $('planTitle').textContent = `${order.customerName} 的${order.categoryName || ''} · 工艺规划`;
  $('planPrice').textContent = `已谈定 ${money(quotedPrice)}`;
  $('planRoutes').innerHTML = routes.map((r) => {
    const fx = routeEffectText(r);
    let unlocked = true;
    try { unlocked = routeUnlocked(r.id, save.skills); } catch { unlocked = true; }
    return `<button type="button" class="routeCard ${r.id === routeId ? 'on' : ''}" data-route="${esc(r.id)}" ${unlocked ? '' : 'disabled'}>
      <span class="rName">${esc(r.name)}${r.id === routeId ? '<span class="rTag">已选</span>' : unlocked ? '' : '<span class="rTag">技能未解锁</span>'}</span>
      ${r.desc ? `<span class="rDesc">${esc(r.desc)}</span>` : ''}
      ${fx ? `<span class="rFx">${esc(fx)}</span>` : ''}
    </button>`;
  }).join('') || '<p class="prefsLine">暂无工艺路线。</p>';
  $('planRoutes').querySelectorAll('[data-route]').forEach((b) => {
    b.onclick = () => { routeId = b.dataset.route; audio.play?.('click'); renderPlan(); };
  });
  const ev = routedEval, base = evalResult;
  const delta = (a, b, f) => (a != null && b != null && Math.abs(a - b) > 1e-9
    ? `（${f(a - b)}）` : '');
  const cells = [
    ['品质上限', pctText(ev.qualityCap) + delta(asRatio(ev.qualityCap), asRatio(base.qualityCap),
      (d) => (d > 0 ? '+' : '−') + Math.abs(Math.round(d * 100)) + '%')],
    ['有效难度', difficultyText(ev.effectiveDifficulty ?? ev.difficulty)],
    ['预计工时', ev.hours != null ? Number(ev.hours).toFixed(1) + ' 小时' : '—'],
    ['材料费', money(ev.materialCost)],
    ['用料克重', ev.grams != null ? Number(ev.grams).toFixed(1) + 'g' : '—'],
    ['成交预计净利', money(quotedPrice - (ev.materialCost || 0))],
  ];
  $('planEval').innerHTML = cells.map(([k, v]) => `<div><em>${k}</em><b>${esc(v)}</b></div>`).join('');
  let check = { ok: true };
  try { check = checkInventory(save, design, routedEval) || { ok: true }; } catch (e) { console.warn(e); }
  const inv = inventory();
  $('planInvCheck').innerHTML = check.ok
    ? `库存充足（24K ${inv.gold24.toFixed(1)}g · 18K ${inv.gold18.toFixed(1)}g · 银 ${inv.silver.toFixed(1)}g），开工时扣除材料。`
    : `<b>库存不足：${esc(missingText(check.missing) || '材料不够')}</b>。先补货，或返回改设计（降纯度/减宝石）。`;
  $('btnStartCraft').disabled = !check.ok;
  $('btnStartCraft').textContent = check.ok ? '开工制作' : '库存不足，无法开工';
}

// ---------- 制作（材料只扣一次，缺陷/损耗累积进工件，技能真实成长） ----------
function jewelryMetal() {
  const purity = String(getDesignField(design, 'purity') ?? order.metal ?? 'gold');
  if (/silver/i.test(purity)) return 'silver';
  if (/rose/i.test(purity)) return 'roseGold';
  if (/white|platinum/i.test(purity)) return 'whiteGold';
  if (/copper/i.test(purity)) return 'copper';
  return 'gold';
}
function buildPiece() {
  clearJewelry();
  jewelry = buildJewelry(THREE, order.category, jewelryMetal(), {
    gemColor: order.gemColor, roughness: 0.65, gemCount: getGemCount(design), design,
  });
  const bt = benchTop();
  jewelry.scale.setScalar(1.05);
  jewelry.position.set(bt.x, bt.y + 0.26, bt.z);
  jewelry.visible = false;
  jewelry.userData.setFormProgress?.(0);
  scene.add(jewelry);
}
function clearJewelry() {
  if (jewelry) { scene.remove(jewelry); jewelry = null; }
}
function startCraft() {
  let check = { ok: true };
  try { check = checkInventory(save, design, routedEval) || { ok: true }; } catch { /* 放行 */ }
  if (!check.ok) { toast('库存不足，先补货或改设计'); renderPlan(); return; }
  if (!consumed) {
    try {
      const r = consumeInventory(save, design, routedEval, workpiece);
      if (r?.save) save = r.save;
      consumed = true;
      persist(); refreshTopbar();
      toast(r?.recycledScrap > 0
        ? `材料已出库，回收废料 ${Number(r.recycledScrap).toFixed(1)}g`
        : '材料已从库存扣除，开始制作');
    } catch (e) {
      toast('材料出库失败：' + e.message);
      return;
    }
  }
  workpiece = createWorkpiece(order, design, routedEval);
  buildPiece();
  stageIndex = 0; stageScores = []; totalDefects = 0; totalLossGrams = 0; skillLevelUps = [];
  hideCards();
  customer?.gesture?.('give');
  smith?.gesture?.('receive');
  startStage();
}
function stageContext(stage) {
  let skillId = stage;
  try {
    const s = stageSkill(stage);
    skillId = typeof s === 'string' ? s : (s?.id ?? stage);
  } catch { /* 用 stage id */ }
  let tol = 0, lossRed = 0;
  try { tol = Number(toleranceBonus(save.skills, skillId)) || 0; } catch { tol = 0; }
  try { lossRed = Number(lossReduction(save.skills)) || 0; } catch { lossRed = 0; }
  const fx = effects();
  const shopTol = ['melt', 'cast', 'quench'].includes(stage) ? fx.meltTolerance
    : ['forge', 'shape'].includes(stage) ? fx.forgeTolerance : 0;
  const route = routeList().find((r) => r.id === routeId) || null;
  const routeTol = Number(routedEval?.toleranceDelta ?? routedEval?.toleranceBonus ?? route?.toleranceDelta ?? route?.toleranceBonus) || 0;
  const routeLoss = Number(routedEval?.lossMult ?? route?.lossMult) || 1;
  return {
    skillId,
    ctx: {
      tolerance: tol + shopTol + routeTol,
      lossMult: Math.min(1.5, Math.max(0.2, (1 - lossRed) * routeLoss)),
      design,
      route,
      routeId,
      difficulty: routedEval?.effectiveDifficulty ?? routedEval?.difficulty,
      qualityCap: routedEval?.qualityCap,
    },
  };
}
function startStage() {
  const stages = currentStages();
  const stage = stages[stageIndex];
  state = 'process';
  $('stageHud').classList.remove('hidden');
  $('actionBtn').classList.remove('hidden');
  $('stageName').textContent = `${stageName(stage)}（${stageIndex + 1}/${stages.length}）`;
  $('stageHint').textContent = STAGE_HINTS?.[stage] ?? '';
  $('stageSteps').innerHTML = stages.map((s, i) =>
    `<span class="${i < stageIndex ? 'done' : i === stageIndex ? 'on' : ''}">${stageName(s)}</span>`).join(' · ');
  setGauge(0, stage === 'melt');
  renderStageMeta();
  $('actionBtn').textContent = ACTION_LABELS[stage] ?? '操作';

  if (jewelry) {
    jewelry.visible = ['shape', 'engrave', 'set', 'polish'].includes(stage);
    jewelry.userData.setFormProgress?.(stageIndex / stages.length);
    if (stage === 'polish') jewelry.userData.setRoughness?.(0.65);
  }
  smith?.gesture?.('work');

  processStage?.dispose?.();
  processStage = new ProcessStage(THREE, scene, workshop.anchors, audio, {
    onScore: (score, details) => onStageDone(stage, score, details),
    onProgress: (p) => setGauge(p, stage === 'melt'),
    onFeedback: (kind) => { if (kind === 'shake') shake = Math.min(1, shake + 0.55); },
  });
  const { ctx } = stageContext(stage);
  processStage.start(stage, order, jewelry, ctx);
  const hintCam = processStage.cameraHint || (stage === 'melt' ? 'furnace' : 'closeup');
  const focus = processStage.focusPoint;
  const offsets = {
    melt: [1.9, 1.0, 2.3], cast: [1.9, 1.0, 2.3], quench: [1.7, 0.95, 2.2],
    forge: [1.6, 0.9, 2.1], polish: [-1.7, 0.85, 2.1],
  };
  if (focus && offsets[stage]) {
    const [ox, oy, oz] = offsets[stage];
    director.goTo(hintCam, {
      duration: 1.2,
      targetOverride: { x: focus.x, y: focus.y, z: focus.z },
      posOverride: { x: focus.x + ox, y: focus.y + oy, z: focus.z + oz },
    });
  } else {
    director.goTo(hintCam, { duration: 1.2 });
  }
}
function setGauge(p, showZone) {
  $('gaugeBar').style.width = `${Math.round(clamp01(p) * 100)}%`;
  const zone = $('gaugeZone');
  if (showZone) { zone.classList.remove('hidden'); zone.style.left = '72%'; zone.style.width = '20%'; }
  else zone.classList.add('hidden');
}
function renderStageMeta() {
  const avg = stageScores.length
    ? Math.round(stageScores.reduce((a, b) => a + b, 0) / stageScores.length * 100) : null;
  $('stageMeta').textContent =
    `缺陷 ${totalDefects} 处 · 损耗 ${totalLossGrams.toFixed(2)}g` +
    (avg != null ? ` · 已完成工序均分 ${avg}` : '') +
    ` · 品质上限 ${pctText(routedEval?.qualityCap)}`;
}
function onStageDone(stage, score, details = {}) {
  const s = clamp01(score);
  stageScores.push(s);
  const defects = Array.isArray(details?.defects) ? details.defects.length
    : Number(details?.defects) || 0;
  const loss = Number(details?.lossGrams) || 0;
  totalDefects += defects;
  totalLossGrams += loss;
  // 工件数据累积：缺陷与损耗会进入检验与结算
  try {
    const r = applyStageResult(workpiece, stage, { score: s, ...details });
    if (r && typeof r === 'object') workpiece = r.workpiece ?? r;
  } catch (e) { console.warn('applyStageResult', e); }
  // 技能成长：难度越高，练得越快；升级扩大后续容错
  try {
    const { skillId } = stageContext(stage);
    const g = gainSkill(save.skills, skillId, s,
      routedEval?.effectiveDifficulty ?? routedEval?.difficulty);
    if (g?.skills) save.skills = g.skills;
    if (g?.leveledUp) {
      skillLevelUps.push({ skillId, level: g.level });
      toast(`技能升级：${optName(optList(SKILLS), skillId)} Lv${g.level}，容错扩大`);
    }
    persist();
  } catch (e) { console.warn('gainSkill', e); }
  audio.play?.(s >= 0.65 ? 'success' : 'fail');
  toast(`${stageName(stage)}完成 · ${Math.round(s * 100)} 分` +
    (defects ? ` · 新增缺陷 ${defects} 处` : '') +
    (loss ? ` · 损耗 ${loss.toFixed(2)}g` : '') +
    (details?.note ? ` · ${details.note}` : ''));
  renderStageMeta();
  stageIndex += 1;
  if (stageIndex < currentStages().length) setTimeout(startStage, 650);
  else setTimeout(showInspect, 650);
}

// ---------- 检验（逐项对照订单要求，品质决定实际支付） ----------
function showInspect() {
  state = 'inspect';
  processStage?.dispose?.(); processStage = null;
  $('stageHud').classList.add('hidden');
  $('actionBtn').classList.add('hidden');
  if (jewelry) {
    jewelry.visible = true;
    jewelry.userData.setFormProgress?.(1);
    jewelry.userData.setRoughness?.(0.08);
  }
  try {
    inspection = inspectWorkpiece(workpiece, order, design, routedEval);
  } catch (e) {
    console.warn('inspectWorkpiece', e);
    const q = stageScores.length ? stageScores.reduce((a, b) => a + b, 0) / stageScores.length : 0.5;
    inspection = { items: [], quality: q, verdict: '', summary: '' };
  }
  smith?.gesture?.('inspect');
  $('insTitle').textContent = `${order.customerName} 的${order.categoryName || ''} · 检验`;
  $('insQuality').textContent = '品质 ' + pctText(inspection.quality);
  const verdictText = { pass: '检验通过，可以自信交付。', flawed: '带瑕交付：低于顾客要求，大概率被压价。',
    reject: '检验不通过：与要求差距过大，交付将明显压价并伤口碑。' }[inspection.verdict];
  $('insVerdict').textContent = verdictText || inspection.verdict
    || `订单要求品质 ${pctText(order.qualityReq)}，成品品质 ${pctText(inspection.quality)}。`;
  const items = Array.isArray(inspection.items) ? inspection.items : [];
  $('insItems').innerHTML = items.map((it) => `
    <li class="${it.ok ? 'ok' : 'warn'}"><span class="mark">${it.ok ? '✓' : '⚠'}</span>
    <span>${esc(it.label)}${it.note ? `<small>${esc(it.note)}</small>` : ''}</span>
    ${it.score != null ? `<span class="iScore">${pctText(it.score)}</span>` : ''}</li>`).join('')
    || `<li class="ok"><span class="mark">✓</span><span>整体完成度达标</span></li>`;
  $('insSummary').innerHTML =
    `${esc(inspection.summary || '')} 制作中共出现缺陷 <b>${totalDefects} 处</b>、损耗 <b>${totalLossGrams.toFixed(2)}g</b>，` +
    `已反映在品质里；交付时顾客按品质档位付款（谈定价 ${money(quotedPrice)}）。`;
  showOnly('inspectCard');
  const bt = benchTop();
  director.startOrbit?.(new THREE.Vector3(bt.x, bt.y + 0.26, bt.z), 1.55, bt.y + 0.8, 0.5);
}

// ---------- 交付结算（讲清因果：品质/缺陷/超预期如何改支付） ----------
function showResult() {
  state = 'result';
  let r;
  try {
    r = settleOrder(save, order, design, routedEval, inspection, quotedPrice);
  } catch (e) {
    console.warn('settleOrder', e);
    r = { save, gross: quotedPrice, materialCost: routedEval?.materialCost || 0, net: 0, repDelta: 0, tier: '', line: '' };
  }
  if (r?.save) save = r.save;
  // 制作损耗 70% 回收为废料入库存，可在早晨卖出（损耗→回收→现金闭环）
  const recovered = Math.round((workpiece?.lossGrams || 0) * 0.7 * 100) / 100;
  if (recovered > 0 && save.inventory) save.inventory.scrapGrams = Math.round(((save.inventory.scrapGrams || 0) + recovered) * 100) / 100;
  let chapterMsg = '';
  try {
    const ch = checkChapter(save);
    if (ch?.save) save = ch.save;
    if (ch?.advanced) chapterMsg = ch.message || '章节推进了！';
  } catch { /* 章节检查失败不阻塞结算 */ }
  persist(); refreshTopbar();
  dayStats.completed += 1;
  dayStats.gross += Number(r.gross) || 0;
  dayStats.material += Number(r.materialCost) || 0;
  dayStats.net += Number(r.net) || 0;
  dayStats.rep += Number(r.repDelta) || 0;

  const quality = asRatio(inspection?.quality) ?? 0;
  const req = asRatio(order.qualityReq) ?? 0;
  customer?.setEmotion?.(quality >= Math.max(0.8, req) ? 'wow' : quality >= req ? 'happy' : 'sad');
  smith?.gesture?.('present');
  customer?.gesture?.('receive');

  const tierName = typeof r.tier === 'string' ? r.tier : (r.tier?.name ?? '');
  $('resTitle').textContent = `${order.customerName} 的${order.categoryName || ''}`;
  $('resTier').textContent = tierName;
  $('resLine').textContent = r.line || (quality >= req
    ? '顾客捧着成品看了又看：“这就是我想要的样子。”'
    : '顾客勉强收下：“下次……希望能再细一点。”');
  $('resQuality').textContent = pctText(quality) + `（要求 ${pctText(req)}）`;
  $('resPrice').textContent = money(quotedPrice);
  $('resGross').textContent = money(r.gross);
  $('resCost').textContent = '−' + money(r.materialCost);
  $('resNet').textContent = signed(Number(r.net) || 0);
  $('resRep').textContent = signed(Number(r.repDelta) || 0);

  const payDelta = (Number(r.gross) || 0) - quotedPrice;
  const suggested = evalResult?.suggestedPrice || quotedPrice;
  const route = routeList().find((x) => x.id === routeId);
  const why = [];
  why.push(quality >= req
    ? `品质 <b>${pctText(quality)}</b> 超过顾客要求 <b>${pctText(req)}</b>${tierName ? `，评级「${esc(tierName)}」` : ''}，顾客愿意按更高档位付款。`
    : `品质 <b>${pctText(quality)}</b> 没达到顾客要求 <b>${pctText(req)}</b>，付款被压低，口碑也受影响。`);
  why.push(payDelta === 0
    ? `实际支付与谈定报价一致：<b>${money(r.gross)}</b>。`
    : `实际支付 <b>${money(r.gross)}</b>，比谈定报价 ${money(quotedPrice)} <span class="${payDelta > 0 ? 'up' : 'down'}">${payDelta > 0 ? '多' : '少'} ${money(Math.abs(payDelta))}</span>——差额来自品质档位，不是报价本身。`);
  if (totalDefects > 0 || totalLossGrams > 0) {
    why.push(`制作缺陷 <b>${totalDefects} 处</b>、材料损耗 <b>${totalLossGrams.toFixed(2)}g</b> 拉低了检验品质；少失误一次，支付档位就可能上一档。`);
  } else {
    why.push('全程零缺陷、零损耗，这是品质能冲高的原因。');
  }
  why.push(quotedPrice > suggested
    ? `报价比建议价高 <b>${money(quotedPrice - suggested)}</b>：成交时多赚了这部分，但当时承担了被拒的风险${retainUsed ? '（还用掉了降价挽留）' : ''}。`
    : quotedPrice < suggested
      ? `报价比建议价低 <b>${money(suggested - quotedPrice)}</b>：接单更稳，但少赚了这部分。`
      : '报价正好是建议价，风险与收益平衡。');
  if (route) {
    why.push(`工艺路线「${esc(route.name)}」把品质上限定在 <b>${pctText(routedEval?.qualityCap)}</b>（设计基础 ${pctText(evalResult?.qualityCap)}），材料费 ${money(r.materialCost)} 已从收入中扣除。`);
  }
  why.push(`声望 <b>${signed(Number(r.repDelta) || 0)}</b>，当前 ${save.reputation}——声望决定后续顾客类型与订单质量。`);
  if (chapterMsg) why.push(`<span class="up">${esc(chapterMsg)}</span>`);
  $('resWhy').innerHTML = why.map((w) => `<li>${w}</li>`).join('');

  const skillEl = $('resSkills');
  if (skillLevelUps.length) {
    skillEl.textContent = '技能成长：' + skillLevelUps
      .map((u) => `${optName(optList(SKILLS), u.skillId)} 升到 Lv${u.level}`).join('、')
      + '（后续同类工序容错更大）';
    skillEl.classList.remove('hidden');
  } else skillEl.classList.add('hidden');

  $('btnNext').textContent = customersSeen >= effects().ordersPerDay ? '打烊结算' : '迎下一位顾客';
  showOnly('resultCard');
}
function finishCustomer() {
  hideCards();
  director.stopOrbit?.();
  customer?.gesture?.('wave');
  const door = workshop.anchors.door || new THREE.Vector3(3.8, 0, 3.6);
  const done = () => {
    if (customer) { scene.remove(customer.group); customer = null; }
    clearJewelry();
    if (customersSeen >= effects().ordersPerDay) enterEvening();
    else spawnCustomer();
  };
  if (customer?.walkTo) customer.walkTo(door, 1.8, done);
  else done();
}

// ---------- 晚间结算（租金/章节/明日金价预告/升级规划） ----------
function enterEvening(opts = {}) {
  state = 'evening';
  eveningDay = save.day;
  if (!opts.skipEndDay) {
    const r = endDay(save);
    eveningRent = Number(r?.rent) || 0;
    eveningLedger = r?.ledger || null;
    if (r?.save) save = r.save;
    try { pendingGold = nextGoldPrice(rng, save.goldPrice); } catch { pendingGold = null; }
    persist();
  } else {
    eveningRent = 0;
    try { pendingGold = nextGoldPrice(rng, save.goldPrice); } catch { pendingGold = null; }
  }
  renderEvening();
  showOnly('eveningCard');
  director.goTo('workshop', { duration: 1.6 });
  if (!opts.skipEvent) maybeEvent('evening');
}
function renderEvening() {
  const ledger = eveningLedger || {};
  const gross = Number(ledger.income ?? dayStats.gross) || 0;
  const material = Number(ledger.cost ?? dayStats.material) || 0;
  const net = gross - material || dayStats.net;
  $('eveTitle').textContent = `第 ${eveningDay} 日打烊`;
  $('eveGold').textContent = pendingGold
    ? `明日金价预告 ${money(pendingGold.price)}/g${pendingGold.changePct ? (pendingGold.changePct > 0 ? ' ↑' : ' ↓') : ''}`
    : '';
  const cells = [
    ['接待顾客', `${customersSeen} 位`],
    ['完成订单', `${ledger.orders ?? dayStats.completed} 单`],
    ['被拒/婉拒', `${dayStats.rejected + dayStats.declined} 单`],
    ['营业收入', money(gross)],
    ['材料成本', '−' + money(material)],
    ['订单净利', signed(net)],
    ['租金', eveningRent ? '−' + money(eveningRent) : '—'],
    ['声望变化', signed(dayStats.rep)],
    ['当前资金', money(save.cash)],
  ];
  $('eveStats').innerHTML = cells.map(([k, v]) => `<div><em>${k}</em><b>${esc(v)}</b></div>`).join('');
  $('eveChapter').textContent =
    `${chapterLine()}。${pendingGold ? '明日金价已预告，今晚决定要不要提前备料/升级。' : ''}`;
  renderShop($('eveShop'));
  renderBrand($('eveBrand'));
  refreshTopbar();
}
function nextDay() {
  if (pendingGold) {
    save.goldPrice = pendingGold.price;
    lastGoldTrend = { changePct: pendingGold.changePct, trend: pendingGold.trend };
    pendingGold = null;
  }
  persist(); refreshTopbar();
  hideCards();
  enterMorning();
}

// ---------- 主循环 ----------
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  const t = now / 1000;
  if (save.qualityMode === 'auto' && !degraded) {
    fpsAcc += dt; fpsN += 1; fpsTimer += dt;
    if (fpsTimer > 4) {
      if (fpsN / fpsAcc < 27) { degraded = true; applyQuality(); toast('已自动切换省电画质保证流畅'); }
      fpsAcc = 0; fpsN = 0; fpsTimer = 0;
    }
  }
  workshop?.update?.(t, dt);
  smith?.update?.(t, dt);
  customer?.update?.(t, dt);
  if (state === 'process') processStage?.update?.(t, dt);
  if (jewelry?.visible && (state === 'inspect' || state === 'result')) jewelry.rotation.y += dt * 0.7;
  director?.update?.(dt, t);
  if (shake > 0.01) {
    camera.position.x += (Math.random() - 0.5) * 0.03 * shake;
    camera.position.y += (Math.random() - 0.5) * 0.03 * shake;
    shake *= Math.pow(0.001, dt);
  }
  renderer.render(scene, camera);
}

// ---------- 截图 / 调试入口：?shot=morning|talk|design|process|inspect|evening ----------
function debugSetupOrder() {
  $('menu').classList.add('hidden');
  $('topbar').classList.remove('hidden');
  resetOrderState();
  order = createOrderV3(rng, save);
  customersSeen = Math.max(1, customersSeen);
  if (customer) { scene.remove(customer.group); customer = null; }
  customer = createCharacter(THREE, { role: 'customer', seed: order.seed ?? 3 });
  const spot = workshop.anchors.customerSpot || new THREE.Vector3(0.9, 0, 0.6);
  customer.group.position.copy(spot);
  customer.faceTowards?.(benchTop());
  scene.add(customer.group);
  design = { ...defaultDesign(order) };
  if (!design.category) design.category = order.category;
  evaluate();
  quotedPrice = Math.round(evalResult.suggestedPrice || order.budget || 1000);
  routeId = routeList()[0]?.id ?? null;
  routedEval = routeId ? routedEvalFor(routeId) : evalResult;
}
function debugJump(name) {
  $('menu').classList.add('hidden');
  $('topbar').classList.remove('hidden');
  refreshTopbar();
  if (name === 'morning' || name === 'workshop') { enterMorning({ skipEvent: true }); return; }
  if (name === 'evening') {
    customersSeen = effects().ordersPerDay;
    if (!dayStats.completed) dayStats = { completed: 2, rejected: 1, declined: 0, gross: 5200, material: 2100, net: 3100, rep: 12 };
    enterEvening({ skipEvent: true, skipEndDay: true });
    return;
  }
  debugSetupOrder();
  if (name === 'talk') { showTalk(); return; }
  if (name === 'design') { design = null; showDesign(); return; }
  if (name === 'plan') { quoteAccepted = true; showPlan(); return; }
  // process / inspect：不扣真实库存，直接驱动制作与检验
  quoteAccepted = true;
  consumed = true;
  workpiece = createWorkpiece(order, design, routedEval);
  buildPiece();
  hideCards();
  if (name === 'inspect') {
    for (const s of currentStages()) {
      stageScores.push(0.86);
      try {
        const r = applyStageResult(workpiece, s, { score: 0.86, defects: 0, lossGrams: 0.05 });
        if (r && typeof r === 'object') workpiece = r.workpiece ?? r;
      } catch { /* 调试数据 */ }
    }
    totalLossGrams = 0.4;
    showInspect();
    return;
  }
  stageIndex = 0;
  startStage();
}

init();
