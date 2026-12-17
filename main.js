import { CFG } from './config.js?v=20261216i';
import { Craft } from './craft.js?v=20261216i';
import { Sfx } from './audio.js?v=20261216i';
import { createScene2D } from './fallback2d.js?v=20261216i';

const $ = (id) => document.getElementById(id);
const fmt = (n, d = 0) => Number(n).toLocaleString('zh-CN', { minimumFractionDigits: d, maximumFractionDigits: d });
const round2 = (x) => Math.round(x * 100) / 100;
const round1 = (x) => Math.round(x * 10) / 10;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const STAGE_NAME = { melt: '熔金', hammer: '锻打', bend: '塑形', engrave: '精雕', polish: '抛光', weigh: '成品复称' };

// ================= 存档与状态 (v4 精工门店经营版) =================
const SAVE_KEY = 'jjxp_save_v4';
const LEGACY_KEYS = ['jjxp_save_v3', 'jjxp_save_v2', 'jjxp_save_v1'];

function freshLedger() {
  return { orderRev: 0, tradeRev: 0, scrapRev: 0, matCost: 0, penaltyOut: 0, depositIn: 0, ordersDone: 0, ordersFailed: 0 };
}
function freshScrap() {
  return { edge: 0.45, dust: 0.25, ash: 0.10 };
}

function freshState() {
  const e = CFG.economy;
  return {
    v: 4,
    day: 1,
    goldPrice: e.price0,
    priceHist: [e.price0],
    eventId: 'steady',
    cash: e.startCash,
    stock: e.startStock,
    avgCost: e.price0,
    scrap: freshScrap(),
    rep: 0,
    orders: 0,
    failedOrders: 0,
    streak90: 0,
    audio: true,
    eggs: {},
    dailyPropEggs: { day: 1, sign_polish: false, tray_sweep: false, lamp_wish: false },
    bankrupt: false,
    customersDay: 0,
    customers: [],
    dailyLedger: freshLedger(),
    lastReport: null,
    active: null,
    gallery: []
  };
}

function loadState() {
  try {
    let raw = localStorage.getItem(SAVE_KEY);
    if (!raw) {
      for (const k of LEGACY_KEYS) {
        raw = localStorage.getItem(k);
        if (raw) break;
      }
    }
    if (!raw) return freshState();
    const o = JSON.parse(raw);
    if (!o || ![1, 2, 3, 4].includes(o.v)) return freshState();
    const st = Object.assign(freshState(), o);
    st.v = 4;
    st.dailyLedger = Object.assign(freshLedger(), o.dailyLedger || {});
    st.scrap = Object.assign({ edge: 0, dust: 0, ash: 0 }, o.scrap || {});
    st.eggs = o.eggs && typeof o.eggs === 'object' ? o.eggs : {};
    st.dailyPropEggs = Object.assign({ day: st.day, sign_polish: false, tray_sweep: false, lamp_wish: false }, o.dailyPropEggs || {});
    if (!Number.isFinite(st.avgCost) || st.avgCost <= 0) st.avgCost = st.goldPrice;
    if (!Array.isArray(st.priceHist) || !st.priceHist.length) st.priceHist = [st.goldPrice];
    if (!Array.isArray(st.customers)) st.customers = [];
    if (!Number.isFinite(st.customersDay)) {
      st.customersDay = (st.customers.length && st.customers[0].day === st.day) ? st.day : 0;
    }
    if (!Array.isArray(st.gallery)) st.gallery = [];
    return st;
  } catch (e) { return freshState(); }
}

let S = loadState();
function save() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) {}
}

function b64enc(str) {
  const b = new TextEncoder().encode(str);
  let s = '';
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s);
}
function b64dec(b64) {
  const s = atob(b64);
  const b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return new TextDecoder().decode(b);
}

// ================= 经济、客群与废料工具函数 =================
function repLevel() {
  let cur = CFG.repLevels[0];
  for (const r of CFG.repLevels) if (S.rep >= r.min) cur = r;
  return cur;
}
function dailyRent() { return CFG.economy.dailyRentBase; }
function stockCap() { return CFG.economy.stockCap; }
function totalScrap() {
  const sc = S.scrap || {};
  return round2((sc.edge || 0) + (sc.dust || 0) + (sc.ash || 0));
}
function currentEvent() { return CFG.events.find((ev) => ev.id === S.eventId) || CFG.events[0]; }
function feedOf(w, jobType = 'bespoke') {
  if (jobType === 'refurb') return 0;
  if (jobType === 'engrave') return 0.2;
  if (jobType === 'repair') return 0.5;
  return round2(w * CFG.economy.feedFactor);
}
function tierOf(total) { return CFG.tiers.find((t) => total >= t.min) || CFG.tiers[CFG.tiers.length - 1]; }
function catOf(id) { return (CFG.categories && CFG.categories[id]) || CFG.categories.bangle; }

function calcPenalty(o) {
  const jt = o.jobType || 'bespoke';
  if (jt === 'bespoke') {
    return Math.round(((o.weight || 0) * (o.S || S.goldPrice) + (o.fee || 0)) * CFG.economy.penaltyBespoke);
  }
  return Math.round((o.fee || 0) * CFG.economy.penaltyService);
}

function addScrap(part) {
  if (!S.scrap) S.scrap = { edge: 0, dust: 0, ash: 0 };
  S.scrap.edge = round2((S.scrap.edge || 0) + (part.edge || 0));
  S.scrap.dust = round2((S.scrap.dust || 0) + (part.dust || 0));
  S.scrap.ash = round2((S.scrap.ash || 0) + (part.ash || 0));
}

function unlockEgg(eggId, msg) {
  const first = !S.eggs[eggId];
  S.eggs[eggId] = { count: ((S.eggs[eggId] && S.eggs[eggId].count) || 0) + 1, day: S.day };
  const def = CFG.easterEggs.find((x) => x.id === eggId);
  const title = def ? def.name : '隐藏彩蛋';
  toast((first ? `✨ 发现彩蛋「${title}」！` : `✨ 彩蛋「${title}」：`) + msg);
  return first;
}

function hydrateCustomer(c) {
  const tpl = CFG.customers.find((t) => t.id === c.archetype) || CFG.customers[0];
  const category = c.category || (c.spec && c.spec.category) || (tpl.cats && tpl.cats[0]) || 'bangle';
  const spec = c.spec ? { ...tpl.spec, ...c.spec, category } : { ...tpl.spec, category };
  return {
    ...c,
    category,
    isEgg: !!tpl.isEgg,
    eggId: tpl.eggId || null,
    jobType: c.jobType || tpl.jobType || 'bespoke',
    line: c.line || tpl.line,
    color: c.color || tpl.color,
    accent: c.accent || tpl.accent,
    spec
  };
}

function makeCustomer(idx, forceId = null, forceCat = null) {
  const ev = currentEvent();
  const eggChance = (S.day >= 2 && !forceId && Math.random() < 0.22);
  const pool = CFG.customers.filter((c) => {
    if (forceId) return c.id === forceId;
    if (eggChance) return !!c.isEgg;
    if (c.isEgg) return false;
    if (c.id === 'collector') return S.rep >= 60;
    if (c.id === 'rush_vip') return S.day >= 2 || S.rep >= 20;
    return true;
  });
  const tpl = pool[Math.floor(Math.random() * pool.length)] || CFG.customers[0];
  const catPool = (tpl.cats && tpl.cats.length) ? tpl.cats : ['bangle'];
  const category = forceCat || catPool[Math.floor(Math.random() * catPool.length)];
  const cat = catOf(category);
  const weights = cat.weights || [14, 16, 18, 20];
  let weight = weights[Math.floor(Math.random() * weights.length)];
  if (tpl.id === 'collector') weight = Math.round(weight * 1.25);
  const baseFee = (400 + weight * 14) * cat.feeMult * tpl.feeMult * ev.feeMod;
  const fee = Math.round(baseFee / 10) * 10;
  return {
    cid: `c_${S.day}_${Date.now().toString(36)}_${idx}_${Math.floor(Math.random() * 99)}`,
    archetype: tpl.id,
    isEgg: !!tpl.isEgg,
    eggId: tpl.eggId || null,
    category,
    name: tpl.name,
    jobType: tpl.jobType || 'bespoke',
    line: tpl.line,
    color: tpl.color,
    accent: tpl.accent,
    weight,
    fee,
    baseFee: fee,
    S: Math.round(S.goldPrice * CFG.economy.settleFactor),
    minScore: tpl.minScore,
    patience: tpl.patience,
    maxPatience: tpl.patience,
    haggled: false,
    repMult: tpl.repMult * ev.repMod,
    spec: { ...tpl.spec, category },
    day: S.day
  };
}

function ensureCustomers() {
  const ev = currentEvent();
  const targetCount = CFG.economy.dailyCustomerBase + (ev.extraCust || 0);
  if (S.customersDay !== S.day) {
    const arr = [];
    for (let i = 0; i < targetCount; i++) {
      let force = null;
      let forceCat = null;
      if (S.day === 1) {
        if (i === 0) { force = 'office'; forceCat = 'ring'; }
        else if (i === 1) { force = 'engraver'; forceCat = 'pendant'; }
      } else if (i === 0 && ev.id === 'wedding') {
        force = 'couple';
        forceCat = 'ring';
      }
      arr.push(makeCustomer(i, force, forceCat));
    }
    S.customers = arr;
    S.customersDay = S.day;
    save();
  } else {
    S.customers = S.customers.map(hydrateCustomer);
  }
  return S.customers;
}

// ================= 运行时 =================
let scene = null, sceneMode = '3d';
let craft = new Craft(CFG);
let sfx = new Sfx();
sfx.enabled = S.audio !== false;
let mode = 'boot';          // shop | work | result | done | recovery
let shopDrawer = null;      // null | 'market' | 'eggs'
let selectedCid = null;
let saveModal = null;       // null | { type: 'export'|'import', code: '' }
let stage = 'melt';
let reworks = 0;
let result = null;
let live = null;
let lastHudT = 0;
let lastStrike = 0;
let weighT = 0;
const WEIGH_DUR = 0.85;
let annealHeld = false;
let pointer = { u: null, v: null, down: false, lastX: 0, lastY: 0, downX: 0, downY: 0, trayIdx: -1 };
let custReact = { seq: 0, type: null };
let deliveredCust = null;
let rec = {
  stage: 'collect',
  method: 'refine',
  collected: { edge: 0, dust: 0, ash: 0 },
  progress: 0,
  temp: 25,
  swirl: 0,
  animPhase: null,
  animT: 0,
  fee: 0,
  yieldG: 0,
  toStock: 0,
  excessCash: 0,
  cashGain: 0,
  committed: false
};

function activeCustomer() {
  const list = S.customers.length ? S.customers.map(hydrateCustomer) : (S.customersDay !== S.day ? ensureCustomers() : []);
  if (!list.length) { selectedCid = null; return null; }
  const found = selectedCid ? list.find((c) => c.cid === selectedCid) : null;
  if (found) return found;
  selectedCid = list[0].cid;
  return list[0];
}

function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.add('hidden'), 3000);
}

// ================= 模拟经营交互逻辑 =================
function negotiateCustomer(cid) {
  const c = S.customers.find((x) => x.cid === cid);
  if (!c || c.haggled || c.patience <= 0) return;
  const chance = 0.58;
  c.haggled = true;
  if (Math.random() < chance) {
    c.fee = Math.round((c.fee * 1.15) / 10) * 10;
    custReact = { seq: custReact.seq + 1, type: 'happy' };
    sfx.chime(true);
    toast(`议价成功！「${c.name}」认可手艺，工费提升至 ${fmt(c.fee)} 币`);
  } else {
    c.patience -= 1;
    custReact = { seq: custReact.seq + 1, type: 'annoyed' };
    sfx.click();
    if (c.patience <= 0) {
      S.customers = S.customers.filter((x) => x.cid !== cid);
      selectedCid = null;
      S.rep = Math.max(0, round1(S.rep - CFG.economy.haggleLeaveRepLoss));
      toast(`「${c.name}」失去耐心愤然离店！声望 −${CFG.economy.haggleLeaveRepLoss}`);
    } else {
      toast(`议价未成，客人耐心降至 ${c.patience}/${c.maxPatience}`);
    }
  }
  save(); render();
}

function cyclePattern(cid) {
  const c = S.customers.find((x) => x.cid === cid);
  if (!c || (c.jobType !== 'engrave' && c.jobType !== 'bespoke')) return;
  const ids = CFG.engravePatterns.map((p) => p.id);
  const pool = c.jobType === 'engrave' ? ids : ['none', ...ids];
  const cur = (c.spec && c.spec.pattern) || 'none';
  const nextId = pool[(pool.indexOf(cur) + 1) % pool.length];
  if (!c.spec) c.spec = {};
  c.spec.pattern = nextId;
  const patObj = CFG.engravePatterns.find((p) => p.id === nextId);
  if (nextId === 'none') {
    c.spec.label = c.spec.finish === 'satin' ? '古法拉丝柔光' : '极简光面高定';
  } else {
    c.spec.label = c.jobType === 'engrave' ? `精雕${patObj.name}` : `${patObj.name}定制`;
  }
  custReact = { seq: custReact.seq + 1, type: 'happy' };
  sfx.click(); save(); render();
  toast(patObj ? `已选定雕花纹样：${patObj.name}` : '已切换为无雕花光面款');
}

function dismissCustomer(cid) {
  const c = S.customers.find((x) => x.cid === cid);
  if (!c) return;
  S.customers = S.customers.filter((x) => x.cid !== cid);
  selectedCid = null;
  S.rep = Math.max(0, round1(S.rep - 1));
  sfx.click(); save(); render();
  toast(`已婉拒「${c.name}」（今日客流珍贵，声望 −1）`);
}

function startActiveJob(o) {
  const e = CFG.economy;
  const jobType = o.jobType || 'bespoke';
  const feed = feedOf(o.weight, jobType);
  const useStock = Math.min(S.stock, feed);
  const buyQty = round2(feed - useStock);
  const buyPrice = Math.round(S.goldPrice * (1 + e.buyPremium));
  const buyCost = Math.round(buyQty * buyPrice);
  const consumables = jobType === 'refurb' ? 20 : (jobType === 'engrave' ? 28 : e.consumables);
  let deposit = 0;
  if (jobType === 'bespoke') deposit = Math.round(o.weight * o.S * e.depositRate);
  else if (jobType === 'repair' || jobType === 'engrave') deposit = Math.round(o.fee * 0.25);

  if (S.cash + deposit < buyCost + consumables) {
    toast(`资金不足：本单补料与耗材需 ${fmt(buyCost + consumables)} 币，可先在「今日行情」卖金或「磨损回收」变现`);
    return;
  }
  S.cash += deposit - buyCost - consumables;
  S.stock = round2(S.stock - useStock);
  S.dailyLedger.depositIn += deposit;
  S.dailyLedger.matCost += buyCost + consumables;

  const category = o.category || (o.spec && o.spec.category) || 'bangle';
  S.active = {
    cid: o.cid,
    archetype: o.archetype,
    isEgg: !!o.isEgg,
    eggId: o.eggId || null,
    jobType,
    category,
    name: o.name,
    line: o.line || '',
    color: o.color,
    accent: o.accent,
    weight: o.weight,
    feed,
    fee: o.fee,
    S: o.S,
    minScore: o.minScore || 72,
    repMult: o.repMult || 1.0,
    spec: { ...o.spec, category },
    deposit,
    buyQty,
    buyCost,
    useStock: round2(useStock),
    consumables,
    day: S.day
  };
  const jobMeta = CFG.jobTypes[jobType] || CFG.jobTypes.bespoke;
  craft = new Craft(CFG, { jobType, category, spec: S.active.spec });
  stage = craft.stage || jobMeta.startStage || 'melt';
  reworks = 0; result = null; live = null; annealHeld = false; shopDrawer = null;
  mode = 'work'; sfx.click(); save(); render();
}

function startCustomerJob(cid) {
  const c = S.customers.find((x) => x.cid === cid);
  if (!c) return;
  startActiveJob(c);
}

// ================= 今日行情：囤货买卖 =================
function tradeGold(grams) {
  const e = CFG.economy;
  const cap = stockCap();
  const buyPrice = Math.round(S.goldPrice * (1 + e.buyPremium));
  const sellPrice = Math.round(S.goldPrice * e.sellBack);

  if (grams > 0) {
    const maxAffordable = Math.floor((S.cash / buyPrice) * 100) / 100;
    const target = grams >= 999 ? Math.min(cap - S.stock, maxAffordable) : grams;
    const canBuy = round2(Math.min(target, cap - S.stock));
    if (canBuy <= 0.05) {
      toast(S.stock >= cap ? `保险柜已满（上限 ${cap}g）` : '现金不足以买入更多黄金');
      return;
    }
    const cost = Math.round(canBuy * buyPrice);
    if (S.cash < cost) { toast(`资金不足，买入 ${fmt(canBuy, 1)}g 需 ${fmt(cost)} 币`); return; }
    const oldVal = S.stock * (S.avgCost || S.goldPrice);
    S.stock = round2(S.stock + canBuy);
    S.avgCost = S.stock > 0 ? Math.round((oldVal + cost) / S.stock) : buyPrice;
    S.cash -= cost;
    S.dailyLedger.matCost += cost;
    save(); sfx.click();
    toast(`囤货买入 ${fmt(canBuy, 1)}g（均价 ${fmt(buyPrice)} 币/g，−${fmt(cost)} 币）`);
    render();
  } else {
    const req = -grams >= 999 ? S.stock : -grams;
    const sellAmt = round2(Math.min(req, S.stock));
    if (sellAmt <= 0.01) { toast('保险柜暂无可卖出的黄金囤货'); return; }
    const gain = Math.round(sellAmt * sellPrice);
    const estProfit = Math.round((sellPrice - (S.avgCost || S.goldPrice)) * sellAmt);
    S.stock = round2(S.stock - sellAmt);
    if (S.stock <= 0.01) { S.stock = 0; S.avgCost = S.goldPrice; }
    S.cash += gain;
    S.dailyLedger.tradeRev += gain;
    save(); sfx.chime(estProfit >= 0);
    toast(`行情卖出 ${fmt(sellAmt, 1)}g：+${fmt(gain)} 币（囤货差价 ${estProfit >= 0 ? '+' : ''}${fmt(estProfit)}）`);
    render();
  }
}

// ================= 3D 磨损金料回收工作台（收取残渣 → 熔炼/淘洗/折现 → 回收成品） =================
function calcScrapEstimates(sc, method) {
  const bins = CFG.scrap.bins;
  const tot = round2((sc.edge || 0) + (sc.dust || 0) + (sc.ash || 0));
  const fee = method === 'refine' && tot > 0.02 ? Math.round(CFG.scrap.refineFeeBase + tot * CFG.scrap.refineFeePerGram) : 0;
  let pureG = 0;
  let quickCash = 0;
  for (const b of bins) {
    const g = sc[b.id] || 0;
    pureG += g * (method === 'refine' ? b.refineRate : b.washRate);
    quickCash += g * b.washRate * CFG.scrap.quickSellFactor * S.goldPrice;
  }
  return { tot, fee, pureG: round2(pureG), quickCash: Math.round(quickCash) };
}

function enterRecovery() {
  const sc = S.scrap || { edge: 0, dust: 0, ash: 0 };
  const estRef = calcScrapEstimates(sc, 'refine');
  const defMethod = (estRef.tot > 0.02 && S.cash >= estRef.fee) ? 'refine' : 'wash';
  rec = {
    stage: estRef.tot > 0.02 ? 'collect' : 'empty',
    method: defMethod,
    collected: {
      edge: (sc.edge || 0) > 0.005 ? 0 : 1,
      dust: (sc.dust || 0) > 0.005 ? 0 : 1,
      ash: (sc.ash || 0) > 0.005 ? 0 : 1
    },
    progress: 0,
    temp: 25,
    swirl: 0,
    animPhase: null,
    animT: 0,
    fee: defMethod === 'refine' ? estRef.fee : 0,
    yieldG: 0,
    toStock: 0,
    excessCash: 0,
    cashGain: 0,
    committed: false
  };
  shopDrawer = null;
  mode = 'recovery';
  sfx.click();
  render();
}

function switchRecMethod(m) {
  if (mode !== 'recovery' || rec.animPhase === 'pour' || rec.stage === 'recover') return;
  const est = calcScrapEstimates(S.scrap || {}, m);
  if (m === 'refine' && est.tot > 0.02 && S.cash < est.fee) {
    toast(`现金不足以支付高频提纯辅料费（需 ${fmt(est.fee)} 币），可使用免费「手工淘洗」`);
    return;
  }
  rec.method = m;
  rec.fee = est.fee;
  if (rec.stage === 'smelt') {
    rec.progress = 0;
    rec.temp = 25;
  }
  sfx.click();
  render();
}

function commitRecovery() {
  if (rec.committed) return;
  const sc = S.scrap || { edge: 0, dust: 0, ash: 0 };
  const est = calcScrapEstimates(sc, rec.method);
  if (rec.method === 'sell') {
    S.scrap = { edge: 0, dust: 0, ash: 0 };
    S.cash += est.quickCash;
    S.dailyLedger.scrapRev += est.quickCash;
    rec.cashGain = est.quickCash;
    rec.yieldG = est.tot;
    rec.toStock = 0;
    rec.excessCash = 0;
    rec.committed = true;
    save();
    return;
  }

  const fee = rec.method === 'refine' ? est.fee : 0;
  if (S.cash < fee) {
    rec.method = 'wash';
  }
  const actualFee = rec.method === 'refine' ? est.fee : 0;
  const pureG = calcScrapEstimates(sc, rec.method).pureG;
  const capLeft = Math.max(0, stockCap() - S.stock);
  const toStock = round2(Math.min(pureG, capLeft));
  const excess = round2(pureG - toStock);
  const excessCash = Math.round(excess * S.goldPrice * CFG.economy.sellBack);

  const oldVal = S.stock * (S.avgCost || S.goldPrice);
  S.stock = round2(S.stock + toStock);
  if (S.stock > 0) S.avgCost = Math.round((oldVal + actualFee) / S.stock);
  S.cash = S.cash - actualFee + excessCash;
  if (actualFee > 0) S.dailyLedger.matCost += actualFee;
  if (excessCash > 0) S.dailyLedger.scrapRev += excessCash;
  S.scrap = { edge: 0, dust: 0, ash: 0 };

  rec.fee = actualFee;
  rec.yieldG = pureG;
  rec.toStock = toStock;
  rec.excessCash = excessCash;
  rec.cashGain = excessCash - actualFee;
  rec.committed = true;
  save();
}

function finishRecoveryToShop() {
  sfx.loop('fire', false);
  sfx.loop('polish', false);
  mode = 'shop';
  shopDrawer = null;
  sfx.click();
  render();
}

// ================= 触发场景彩蛋 =================
function triggerShopPropEgg(eggId) {
  if (S.dailyPropEggs.day !== S.day) {
    S.dailyPropEggs = { day: S.day, sign_polish: false, tray_sweep: false, lamp_wish: false };
  }
  if (S.dailyPropEggs[eggId]) {
    const msgs = {
      sign_polish: '招牌已经被擦得锃亮了，明天再来沾沾好运吧',
      tray_sweep: '零件托盘缝隙已经扫干净啦，明天再翻翻看',
      lamp_wish: '放大镜灯暗格今天已经搜过啦'
    };
    toast(msgs[eggId] || '今日已探索过此处');
    return;
  }
  S.dailyPropEggs[eggId] = true;
  if (eggId === 'sign_polish') {
    S.rep = round1(S.rep + 2);
    unlockEgg('sign_polish', '擦亮「金匠小铺」招牌，门店生辉 声望 +2！');
  } else if (eggId === 'tray_sweep') {
    addScrap({ dust: 0.35 });
    unlockEgg('tray_sweep', '清扫零件托盘缝隙，拾获 0.35g 遗落金粉已存入磨损回收仓！');
  } else if (eggId === 'lamp_wish') {
    S.cash += 80;
    unlockEgg('lamp_wish', '调整台式放大镜灯底座时摸出暗格幸运币 +80 币！');
  }
  sfx.chime(true);
  save();
  render();
}

// ================= 加工工序流转 =================
function nextStage(fromManual = false) {
  if (mode !== 'work') return;
  if (stage === 'melt') {
    if (craft.meltPhase !== 'heat') return;
    if (!craft.meltMetrics().ready) return;
    const r = craft.cast();
    if (!r.ok) return;
    sfx.click();
    const myCraft = craft;
    setTimeout(() => {
      if (craft === myCraft && stage === 'melt') {
        craft.coolMelt();
        updateHud(performance.now() + 1000);
      }
    }, 1450);
    setTimeout(() => {
      if (craft === myCraft && stage === 'melt') {
        stage = 'hammer';
        live = null;
        render();
      }
    }, 3000);
    updateHud(performance.now() + 1000);
    return;
  } else if (stage === 'hammer') {
    if (fromManual && !craft.hammerMetrics().ready) return;
    stage = 'bend';
  } else if (stage === 'bend') {
    if (!craft.bendDone) return;
    stage = craft.hasEngrave() ? 'engrave' : 'polish';
  } else if (stage === 'engrave') {
    if (!craft.engraveMetrics().ready) return;
    if (craft.jobType === 'engrave') {
      stage = 'weigh'; weighT = 0; craft.weighValue = 0;
    } else {
      stage = 'polish';
    }
  } else if (stage === 'polish') {
    if (!craft.polishMetrics().ready) return;
    stage = 'weigh'; weighT = 0; craft.weighValue = 0;
  } else if (stage === 'weigh') {
    if (weighT < WEIGH_DUR) return;
    toResult();
    return;
  }
  annealHeld = false;
  live = null; sfx.click(); render();
}

function toResult() {
  const sum = craft.summary();
  const tier = tierOf(sum.total);
  result = { sum, tier };
  mode = 'result';
  const minReq = (S.active && S.active.minScore) ? S.active.minScore : 72;
  sfx.chime(sum.total >= minReq);
  render();
}

function doRework() {
  const minReq = (S.active && S.active.minScore) ? S.active.minScore : 72;
  if (!result || result.sum.total >= minReq) return;
  if (reworks >= CFG.economy.maxRework) return;
  const worst = craft.worstStage();
  craft.resetAfter(worst);
  stage = worst; reworks++; result = null; live = null;
  const lossQty = S.active.jobType === 'bespoke' ? round2(S.active.weight * CFG.economy.reworkLoss) : 0.08;
  S.active.reworkLossQty = round2((S.active.reworkLossQty || 0) + lossQty);
  save();
  mode = 'work'; sfx.click(); render();
  const stageLabel = worst === 'bend' ? (craft.catMeta().bendLabel || '塑形') : STAGE_NAME[worst];
  toast('返工抢救：回到「' + stageLabel + '」精修（' + reworks + '/' + CFG.economy.maxRework + '）');
}

function failOrder() {
  if (!result || !S.active) return;
  const a = S.active;
  const cat = catOf(a.category);
  const penalty = calcPenalty(a);
  const depositRefund = a.deposit || 0;
  S.cash -= depositRefund + penalty;
  S.dailyLedger.penaltyOut += penalty;
  S.dailyLedger.ordersFailed += 1;
  S.failedOrders = (S.failedOrders || 0) + 1;
  S.streak90 = 0;
  S.rep = Math.max(0, round1(S.rep - CFG.economy.failRepLoss));

  const scrapPart = craft.scrapBreakdown(a.weight, a.feed, reworks, true);
  addScrap(scrapPart);

  const totalLoss = a.buyCost + a.consumables + penalty;
  result.delivered = {
    failed: true,
    jobType: a.jobType,
    depositRefund,
    penalty,
    scrapPart,
    repLoss: CFG.economy.failRepLoss,
    cashNet: -totalLoss
  };

  S.gallery.unshift({
    day: S.day, name: `${a.name}（退单赔付）`, tag: '未达标',
    category: cat.id,
    weight: a.weight, score: result.sum.total, tier: '不合格',
    finish: a.spec.label, cashNet: -totalLoss
  });
  if (S.gallery.length > 20) S.gallery.length = 20;

  S.customers = S.customers.filter((c) => c.cid !== a.cid);
  selectedCid = null;
  deliveredCust = { cid: a.cid, color: a.color || 0x993d3d, accent: a.accent || 0xe2e8f0, patience: 1 };
  S.active = null;
  save(); mode = 'done'; sfx.click(); render();
}

function deliver() {
  if (!result || !S.active) return;
  const e = CFG.economy, a = S.active;
  const jobType = a.jobType || 'bespoke';
  const cat = catOf(a.category);
  const minReq = a.minScore || 72;
  if (result.sum.total < minReq) { failOrder(); return; }

  const coef = result.tier.coef || 1.0;
  let bonusFee = 0;
  const eggNotes = [];

  if (result.sum.total >= 95) {
    S.streak90 = (S.streak90 || 0) + 1;
    bonusFee = Math.round(a.fee * 0.25);
    unlockEgg('grandmaster', `宗师级 ${result.sum.total} 分，客人额外打赏 +${fmt(bonusFee)} 币！`);
    eggNotes.push(`宗师手笔打赏 +${fmt(bonusFee)} 币`);
  } else if (result.sum.total >= 90) {
    S.streak90 = (S.streak90 || 0) + 1;
  } else {
    S.streak90 = 0;
  }

  const mat = jobType === 'bespoke' ? Math.round(a.weight * a.S) : 0;
  const labor = Math.round(a.fee * coef) + bonusFee;
  const total = mat + labor;
  const reworkLossQty = round2(a.reworkLossQty || 0);
  const reworkLoss = Math.round(reworkLossQty * a.S);
  const balance = total - a.deposit - reworkLoss;
  S.cash += balance;
  S.dailyLedger.orderRev += balance;
  S.dailyLedger.ordersDone += 1;
  S.orders += 1;

  const repGain = round1(e.baseRep * (a.repMult || 1) * coef);
  S.rep = round1(S.rep + repGain);

  // 磨损废料进入「磨损金料回收」三类仓，需主动去回收页提纯或折现
  const scrapPart = craft.scrapBreakdown(a.weight, a.feed, reworks, false);
  if (jobType === 'bespoke' && result.sum.melt.score >= 98) {
    scrapPart.edge = round2(scrapPart.edge + 0.45);
    unlockEgg('pure_flame', '熔金温控达 98+ 分，极少氧化损耗额外留存 0.45g 高纯边角料！');
    eggNotes.push('炉火纯青 +0.45g 边角金料');
  }
  if (a.archetype === 'egg_antique' && result.sum.total >= 90) {
    scrapPart.dust = round2(scrapPart.dust + 1.20);
    unlockEgg('antique_master', '老器藏金重现！掌柜附赠 1.20g 古法老金粉入回收仓！');
    eggNotes.push('古玩淘金 +1.20g 老金粉');
  }
  if (a.archetype === 'egg_inspector' && result.sum.total >= 92) {
    const giftG = round2(Math.min(3.0, Math.max(0, stockCap() - S.stock)));
    S.stock = round2(S.stock + giftG);
    unlockEgg('guild_inspector', `通过严苛行会考校，获赠 ${fmt(giftG, 1)}g 999足金料礼！`);
    eggNotes.push(`行会赠礼 +${fmt(giftG, 1)}g 足金`);
  }
  if (a.archetype === 'egg_director') {
    S.cash += 350;
    S.dailyLedger.orderRev += 350;
    unlockEgg('film_director', '剧组头面大受好评！导演追加 +350 币加急彩头！');
    eggNotes.push('剧组彩头 +350 币');
  }
  addScrap(scrapPart);

  const cashNet = a.deposit + balance - a.buyCost - a.consumables + (a.archetype === 'egg_director' ? 350 : 0);
  result.delivered = {
    failed: false, jobType, mat, labor, total, deposit: a.deposit, balance, reworkLossQty, reworkLoss,
    scrapPart, repGain, coef, cashNet, eggNotes
  };

  S.gallery.unshift({
    day: S.day, name: a.name, tag: result.tier.name,
    category: cat.id,
    weight: a.weight, score: result.sum.total, tier: result.tier.name,
    finish: a.spec.label, cashNet
  });
  if (S.gallery.length > 20) S.gallery.length = 20;
  const origCust = S.customers.find((c) => c.cid === a.cid);
  deliveredCust = {
    cid: a.cid,
    color: a.color || (origCust && origCust.color) || 0x3b5998,
    accent: a.accent || (origCust && origCust.accent) || 0xe2e8f0,
    patience: 3
  };
  S.customers = S.customers.filter((c) => c.cid !== a.cid);
  selectedCid = null;
  S.active = null;
  save(); mode = 'done'; sfx.chime(true); render();
}

// ================= 打烊日结、固定房租扣费与破产判定 =================
function nextDay() {
  const rent = dailyRent();
  S.cash -= rent;

  const led = S.dailyLedger;
  const grossRev = led.orderRev + led.depositIn + led.tradeRev + led.scrapRev;
  const netProfit = grossRev - led.matCost - led.penaltyOut - rent;

  // 若扣租后资金为负且可变现总资产仍无法回正（或连续严重负债），触发破产结算
  const stockLiquid = S.stock * S.goldPrice * CFG.economy.sellBack;
  const scrapLiquid = totalScrap() * S.goldPrice * 0.6;
  const totalNetWorth = S.cash + stockLiquid + scrapLiquid;
  if (S.cash < 0 && totalNetWorth < 0) {
    S.bankrupt = true;
    save(); render();
    return;
  }

  const ev = CFG.events[Math.floor(Math.random() * CFG.events.length)];
  const e = CFG.economy;
  const noise = (Math.random() * 2 - 1) * e.priceNoise;
  let nextP = S.goldPrice + e.priceRev * (e.price0 - S.goldPrice) + noise + ev.priceDelta;
  nextP = clamp(Math.round(nextP / 5) * 5, e.priceMin, e.priceMax);

  S.lastReport = {
    day: S.day,
    ordersDone: led.ordersDone,
    ordersFailed: led.ordersFailed,
    grossRev,
    matCost: led.matCost,
    penaltyOut: led.penaltyOut,
    rent,
    netProfit,
    lowCashWarn: S.cash < 0,
    nextEvent: ev,
    nextPrice: nextP
  };

  S.day += 1;
  S.goldPrice = nextP;
  S.priceHist.push(S.goldPrice);
  if (S.priceHist.length > 14) S.priceHist.shift();
  S.eventId = ev.id;
  S.dailyLedger = freshLedger();
  S.dailyPropEggs = { day: S.day, sign_polish: false, tray_sweep: false, lamp_wish: false };
  S.customers = [];
  selectedCid = null;
  shopDrawer = null;
  ensureCustomers();
  save(); sfx.click(); render();
}

function restartGame() {
  try {
    localStorage.removeItem(SAVE_KEY);
    for (const k of LEGACY_KEYS) localStorage.removeItem(k);
  } catch (e) {}
  S = freshState();
  shopDrawer = null;
  selectedCid = null;
  result = null;
  mode = 'shop';
  ensureCustomers();
  save();
  render();
  toast('已重整旗鼓，开启新一轮金匠创业！');
}

// ================= 渲染：顶栏 =================
function updateTopbar() {
  $('tDay').textContent = S.day;
  $('tCash').textContent = fmt(S.cash);
  $('tCash').style.color = S.cash < 0 ? '#dc2626' : '';
  $('tStock').textContent = fmt(S.stock, 1) + '/' + stockCap() + 'g';
  $('tScrap').textContent = fmt(totalScrap(), 2) + 'g';
  $('tPrice').textContent = S.goldPrice;
  $('tRep').textContent = S.rep + ' · ' + repLevel().name;
}

// ================= 渲染：精品门店 UI =================
function render() {
  updateTopbar();
  const p = $('panel');
  const hud = $('hud');
  if (mode === 'shop') {
    p.className = 'panel shopOverlay';
    p.innerHTML = shopHTML()
      + (shopDrawer ? drawerHTML() : '')
      + (S.bankrupt ? bankruptModalHTML() : (S.lastReport ? reportModalHTML() : ''))
      + (saveModal ? modalHTML() : '');
    hud.classList.add('hidden');
  } else if (mode === 'recovery') {
    p.className = 'panel work recoveryOverlay';
    p.innerHTML = recoveryHTML();
    hud.classList.remove('hidden');
    hudCache.dock = ''; hudCache.extra = ''; lastHudT = 0;
    updateRecoveryHud(performance.now() + 200);
  } else if (mode === 'work') {
    p.className = 'panel work';
    p.innerHTML = workHTML();
    hud.classList.remove('hidden');
    live = null; lastHudT = 0; hudCache.dock = ''; hudCache.extra = '';
    updateHud(performance.now() + 200);
  } else if (mode === 'result') {
    p.className = 'panel inspect';
    p.innerHTML = resultHTML();
    hud.classList.add('hidden');
  } else if (mode === 'done') {
    p.className = 'panel inspect';
    p.innerHTML = doneHTML();
    hud.classList.add('hidden');
  }
}

function priceSparklineSVG() {
  const hist = S.priceHist || [S.goldPrice];
  const pts = hist.length === 1 ? [hist[0], hist[0]] : hist;
  const minP = Math.min(...pts, 560), maxP = Math.max(...pts, 1020);
  const span = Math.max(40, maxP - minP);
  const w = 320, h = 72, pad = 6;
  const coords = pts.map((v, i) => {
    const x = pad + (i / (pts.length - 1)) * (w - pad * 2);
    const y = h - pad - ((v - minP) / span) * (h - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
  const baseY = h - pad - ((CFG.economy.price0 - minP) / span) * (h - pad * 2);
  return `
  <svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
    <line x1="${pad}" y1="${baseY.toFixed(1)}" x2="${w - pad}" y2="${baseY.toFixed(1)}" stroke="#cbd5e1" stroke-dasharray="4 3" stroke-width="1" />
    <polyline fill="none" stroke="#c78d24" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" points="${coords}" />
  </svg>`;
}

function shopHTML() {
  const ev = currentEvent();
  const customers = S.customers.length ? S.customers.map(hydrateCustomer) : [];
  const c = activeCustomer();
  const eggDoneCount = Object.keys(S.eggs || {}).length;
  const scrapSum = totalScrap();

  let bubbleHtml = '';
  if (c) {
    const jobMeta = CFG.jobTypes[c.jobType] || CFG.jobTypes.bespoke;
    const cat = catOf(c.category);
    const feed = feedOf(c.weight, c.jobType);
    const pen = calcPenalty(c);
    const costNote = c.jobType === 'bespoke'
      ? `需投料 ${fmt(feed, 1)}g（定金 +${fmt(Math.round(c.weight * c.S * CFG.economy.depositRate))}）· 失败赔付 ${fmt(pen)} 币`
      : (c.jobType === 'engrave'
        ? `自带${cat.name} · 补金耗 0.2g · 失败赔付 ${fmt(pen)} 币`
        : (c.jobType === 'repair'
          ? `自带受损${cat.name} · 补焊 0.5g · 失败赔付 ${fmt(pen)} 币`
          : `自带旧${cat.name} · 免主料 · 失败赔付 ${fmt(pen)} 币`));
    const curPat = CFG.engravePatterns.find((p) => p.id === (c.spec && c.spec.pattern));
    const canCyclePat = c.jobType === 'engrave' || c.jobType === 'bespoke';

    bubbleHtml = `
    <div class="custBubble ${c.isEgg ? 'eggBubble' : ''}">
      <div class="bubbleHead">
        <div class="bubbleTitle">
          <b>${c.name}</b>
          ${c.isEgg ? `<span class="eggTag">隐藏奇遇</span>` : ''}
          <span class="catPill">${cat.name}</span>
          <span class="jobPill job-${c.jobType}">${jobMeta.label} · 约${jobMeta.estSec}</span>
        </div>
        <span class="cmood">耐心 ${c.patience}/${c.maxPatience}</span>
      </div>
      <div class="bubbleLine">${c.line}</div>
      <div class="bubbleMeta">
        <span>规格 <b>${cat.name} ${fmt(c.weight, 0)}g</b> · ${c.spec.label}</span>
        <span>及格 <b class="dangerText">≥${c.minScore}分</b></span>
        <span>工费 <b class="okText">${fmt(c.fee)} 币</b></span>
        ${canCyclePat ? `<button class="patternChip" data-act="cyclePattern" data-cid="${c.cid}">雕花：${curPat ? curPat.name : '光面款'} ↻</button>` : ''}
      </div>
      <div class="bubbleCost">${costNote}</div>
      <div class="bubbleActs">
        <button class="primary" data-act="startJob" data-cid="${c.cid}">立即接待（${jobMeta.estSec}）</button>
        ${!c.haggled ? `<button data-act="haggle" data-cid="${c.cid}">议价</button>` : ''}
        <button class="ghostBtn" data-act="dismiss" data-cid="${c.cid}">婉拒 (-1声望)</button>
      </div>
    </div>`;
  } else {
    bubbleHtml = `
    <div class="custBubble emptyBubble">
      <div class="bubbleTitle"><b>今日接待完毕</b></div>
      <div class="bubbleLine">今日客流已清。可在「今日行情」低吸高抛囤金，或去「磨损回收」提纯金屑筹措房租（日租 −${fmt(dailyRent())} 币），再点击「打烊日结」！</div>
      <div class="bubbleActs">
        <button class="accent" data-act="drawer" data-tab="market">今日行情 (${S.goldPrice}/g)</button>
        <button class="okBtn" data-act="enterRecovery">前往 3D 回收工作台 (${fmt(scrapSum, 2)}g)</button>
        <button class="primary" data-act="nextday">打烊日结（扣租 −${fmt(dailyRent())}）</button>
      </div>
    </div>`;
  }

  return `
  <div class="shopTopCluster">
    <div class="evBanner">
      <span class="evTag">${ev.title}</span>
      <span class="evDesc">${ev.tag} · 日租 −${fmt(dailyRent())}</span>
      <button class="eggCountTag" data-act="drawer" data-tab="eggs">彩蛋 ${eggDoneCount}/${CFG.easterEggs.length}</button>
    </div>
    ${customers.length ? `<div class="queueBar">
      ${customers.map((item, idx) => {
        const jm = CFG.jobTypes[item.jobType] || CFG.jobTypes.bespoke;
        const icat = catOf(item.category);
        const isSel = c && item.cid === c.cid;
        return `<button class="qChip ${isSel ? 'active' : ''} ${item.isEgg ? 'eggChip' : ''}" data-act="selectCust" data-cid="${item.cid}">
          <b>${idx + 1}. ${item.name}</b>
          <span>${icat.name} · ${jm.label}</span>
        </button>`;
      }).join('')}
    </div>` : ''}
  </div>

  <div class="bubbleZone">${bubbleHtml}</div>

  <div class="shopBottomBar">
    <div class="barNav">
      <button class="${shopDrawer === 'market' ? 'active' : ''}" data-act="drawer" data-tab="market">今日行情 (${S.goldPrice}/g)</button>
      <button data-act="enterRecovery">3D 磨损回收 (${fmt(scrapSum, 2)}g)</button>
      ${S.active ? `<button class="primary" data-act="resume">继续制作</button>` : ''}
      <button class="closeDayBtn" data-act="nextday">打烊日结 (−${fmt(dailyRent())})</button>
    </div>
    <div class="barTools">
      <button class="ghostBtn" data-act="sound">音效:${sfx.enabled ? '开' : '关'}</button>
      <button class="ghostBtn" data-act="openExport">存档</button>
      <button class="ghostBtn" data-act="openImport">导入</button>
      <button class="ghostBtn" data-act="clearCache">清缓存</button>
    </div>
  </div>`;
}

function drawerHTML() {
  const e = CFG.economy;
  const cap = stockCap();
  let title = '';
  let content = '';

  if (shopDrawer === 'market') {
    const buyPrice = Math.round(S.goldPrice * (1 + e.buyPremium));
    const sellPrice = Math.round(S.goldPrice * e.sellBack);
    const prevP = S.priceHist.length >= 2 ? S.priceHist[S.priceHist.length - 2] : S.goldPrice;
    const diffP = S.goldPrice - prevP;
    const zoneTag = S.goldPrice <= 700 ? '📉 低位抄底区间（推荐囤货）'
      : (S.goldPrice >= 920 ? '📈 高位套利窗口（适合出货）'
      : (diffP > 0 ? `▲ 较昨日上涨 +${diffP}` : diffP < 0 ? `▼ 较昨日下跌 ${diffP}` : '— 震荡横盘'));
    const floatPnl = Math.round((sellPrice - (S.avgCost || S.goldPrice)) * S.stock);

    title = `今日金市行情 · 黄金现货囤货仓（当前库存 ${fmt(S.stock, 1)}/${cap}g）`;
    content = `
    <div class="subCol" style="max-width:540px;margin:0 auto">
      <div class="marketHeadRow">
        <div class="colTitle">现货基准价 ${S.goldPrice} 币/克</div>
        <span class="trendPill ${S.goldPrice <= 700 ? 'dip' : (S.goldPrice >= 920 ? 'high' : '')}">${zoneTag}</span>
      </div>
      ${priceSparklineSVG()}
      <div class="grid2" style="margin-top:8px">
        <div class="kv"><span>行情买入价 (+5%)</span><b>${fmt(buyPrice)} 币/g</b></div>
        <div class="kv"><span>行情卖出价 (96%)</span><b>${fmt(sellPrice)} 币/g</b></div>
        <div class="kv"><span>持仓均价</span><b>${S.stock > 0 ? fmt(S.avgCost) + ' 币/g' : '空仓'}</b></div>
        <div class="kv"><span>囤货浮动盈亏</span><b class="${floatPnl >= 0 ? 'okText' : 'dangerText'}">${S.stock > 0 ? (floatPnl >= 0 ? '+' : '') + fmt(floatPnl) + ' 币' : '0 币'}</b></div>
      </div>
      <div class="tradeRows">
        <div class="cacts">
          <button class="primary" data-act="buyGold" data-amt="2">买 2g (−${fmt(buyPrice * 2)})</button>
          <button class="primary" data-act="buyGold" data-amt="5">买 5g (−${fmt(buyPrice * 5)})</button>
          <button data-act="buyGold" data-amt="10">买 10g (−${fmt(buyPrice * 10)})</button>
          <button data-act="buyGold" data-amt="999">满仓囤货</button>
        </div>
        <div class="cacts">
          <button class="okBtn" data-act="sellGold" data-amt="2" ${S.stock < 0.1 ? 'disabled' : ''}>卖 2g (+${fmt(sellPrice * 2)})</button>
          <button class="okBtn" data-act="sellGold" data-amt="5" ${S.stock < 0.1 ? 'disabled' : ''}>卖 5g (+${fmt(sellPrice * 5)})</button>
          <button data-act="sellGold" data-amt="10" ${S.stock < 0.1 ? 'disabled' : ''}>卖 10g</button>
          <button class="ghostBtn" data-act="sellGold" data-amt="999" ${S.stock < 0.1 ? 'disabled' : ''}>全部清仓</button>
        </div>
      </div>
      <div class="note">低买高卖赚取波段差价，囤金还可直接压低高定订单原料成本。</div>
    </div>`;
  } else {
    const eggDone = Object.keys(S.eggs || {}).length;
    title = `工作室隐藏彩蛋图鉴（已解锁 ${eggDone}/${CFG.easterEggs.length}）`;
    content = `
    <div class="note" style="margin-top:0;margin-bottom:10px">在门店界面探索场景道具、制作达到宗师评分或接待奇遇贵客即可点亮隐藏徽章！</div>
    <div class="eggGrid">
      ${CFG.easterEggs.map((eg) => {
        const got = !!(S.eggs && S.eggs[eg.id]);
        return `<div class="eggBadge ${got ? 'unlocked' : ''}">
          <b>${got ? '★ ' + eg.name : '？ 未解锁彩蛋'}</b>
          <span>${got ? eg.hint : '提示：' + eg.hint}</span>
        </div>`;
      }).join('')}
    </div>`;
  }

  return `
  <div class="drawerMask" data-act="closeDrawer">
    <div class="drawerBox">
      <div class="drawerHead">
        <h3>${title}</h3>
        <button class="ghostBtn" data-act="closeDrawer">收起 ×</button>
      </div>
      <div class="drawerBody">${content}</div>
    </div>
  </div>`;
}

function recoveryHTML() {
  const sc = S.scrap || { edge: 0, dust: 0, ash: 0 };
  const estRef = calcScrapEstimates(sc, 'refine');
  const estWash = calcScrapEstimates(sc, 'wash');
  const lockMethod = rec.animPhase === 'pour' || rec.stage === 'recover' || rec.stage === 'empty';
  const mLabel = rec.method === 'refine' ? '高频熔炼' : (rec.method === 'wash' ? '手工淘洗' : '称重折现');

  const step1Done = rec.stage === 'smelt' || rec.stage === 'recover';
  const step2Done = rec.stage === 'recover';

  let doneCard = '';
  if (rec.stage === 'recover') {
    const title = rec.method === 'sell' ? '称重折现已到账' : `${rec.method === 'refine' ? '高频熔炼铸锭' : '手工淘洗聚金'}完成`;
    doneCard = `
    <div class="recDoneWrap">
      <div class="card sideCard recDoneCard">
        <h2>${title}</h2>
        <div class="sub">${rec.method === 'sell' ? '3D 电子秤已结算回收价款并入账' : '提纯 999 足金已入保险柜，可继续接单或囤金！'}</div>
        <table class="tbl">
          ${rec.method === 'sell'
            ? `<tr><td>回收废料重量</td><td>${fmt(rec.yieldG, 2)} g</td></tr>
               <tr class="total"><td>折现现金入账</td><td class="okText">+${fmt(rec.cashGain)} 币</td></tr>`
            : `<tr><td>提纯 999 足金入库</td><td class="okText">+${fmt(rec.toStock, 2)} g</td></tr>
               ${rec.fee > 0 ? `<tr><td>高频熔炼耗材费</td><td>−${fmt(rec.fee)} 币</td></tr>` : ''}
               ${rec.excessCash > 0 ? `<tr><td>满仓超额自动折现</td><td class="okText">+${fmt(rec.excessCash)} 币</td></tr>` : ''}
               <tr class="total"><td>当前足金库存</td><td>${fmt(S.stock, 1)} / ${stockCap()} g</td></tr>`}
        </table>
        <div class="actions">
          <button class="primary" data-act="finishRecovery">确认回收并回门店前台</button>
        </div>
      </div>
    </div>`;
  }

  return `
  <div class="recTopOverlay">
    <div class="recStepBar">
      <span class="recStep ${rec.stage === 'collect' ? 'active' : (step1Done ? 'done' : '')}">① 收取残渣边角料</span>
      <span class="recStep ${rec.stage === 'smelt' ? 'active' : (step2Done ? 'done' : '')}">② ${mLabel}</span>
      <span class="recStep ${rec.stage === 'recover' ? 'active' : ''}">③ 回收入库</span>
      <button class="ghostBtn recExitBtn" data-act="finishRecovery">返回门店 ×</button>
    </div>
    ${rec.stage !== 'empty' && rec.stage !== 'recover' ? `<div class="recMethodBar">
      <span class="recBinTag">边角 ${fmt(sc.edge, 2)}g · 金粉 ${fmt(sc.dust, 2)}g · 灰渣 ${fmt(sc.ash, 2)}g</span>
      <div class="recMethodBtns">
        <button class="${rec.method === 'refine' ? 'active' : ''}" ${lockMethod ? 'disabled' : ''} data-act="recMethod" data-mode="refine">高频熔炼 (+${fmt(estRef.pureG, 2)}g · −${fmt(estRef.fee)}币)</button>
        <button class="${rec.method === 'wash' ? 'active' : ''}" ${lockMethod ? 'disabled' : ''} data-act="recMethod" data-mode="wash">手工淘洗 (+${fmt(estWash.pureG, 2)}g · 免费)</button>
        <button class="${rec.method === 'sell' ? 'active' : ''}" ${lockMethod ? 'disabled' : ''} data-act="recMethod" data-mode="sell">称重折现 (+${fmt(estWash.quickCash)}币)</button>
      </div>
    </div>` : ''}
  </div>
  ${doneCard}
  <div class="dock" id="workDock"></div>`;
}

function reportModalHTML() {
  const r = S.lastReport;
  return `
  <div class="modalMask" data-act="closeReport">
    <div class="modalBox">
      <h2>第 ${r.day} 日营业日结单</h2>
      <div class="sub">成交 ${r.ordersDone} 单 · 退单违约 ${r.ordersFailed} 单</div>
      <table class="tbl">
        <tr><td>营业及交易总入账</td><td>+${fmt(r.grossRev)} 币</td></tr>
        <tr><td>购金与辅材支出</td><td>−${fmt(r.matCost)} 币</td></tr>
        ${r.penaltyOut > 0 ? `<tr><td>失败违约赔付</td><td class="dangerText">−${fmt(r.penaltyOut)} 币</td></tr>` : ''}
        <tr><td>固定门店日租</td><td>−${fmt(r.rent)} 币</td></tr>
        <tr class="total"><td>本日净现金流</td><td>${r.netProfit >= 0 ? '+' : ''}${fmt(r.netProfit)} 币</td></tr>
      </table>
      ${r.lowCashWarn ? `<div class="warnBox">⚠️ 当前现金为负（${fmt(S.cash)} 币），请今日内卖出囤金或提纯变现磨损废料，否则资金链断裂将导致门店歇业！</div>` : ''}
      <div class="actions"><button class="primary" data-act="closeReport">开启新的一天</button></div>
    </div>
  </div>`;
}

function bankruptModalHTML() {
  return `
  <div class="modalMask">
    <div class="modalBox">
      <h2>资金链断裂 · 门店歇业</h2>
      <div class="sub">扣除每日固定房租后现金与可变现资产已全部耗尽</div>
      <table class="tbl">
        <tr><td>坚持营业天数</td><td>${S.day} 天</td></tr>
        <tr><td>累计完美交付</td><td>${S.orders} 单</td></tr>
        <tr><td>累计违约退单</td><td>${S.failedOrders || 0} 单</td></tr>
        <tr><td>最终店铺声望</td><td>${S.rep} · ${repLevel().name}</td></tr>
        <tr><td>解锁隐藏彩蛋</td><td>${Object.keys(S.eggs || {}).length} / ${CFG.easterEggs.length}</td></tr>
      </table>
      <div class="actions">
        <button class="primary" data-act="restartGame">重新开店挑战</button>
      </div>
    </div>
  </div>`;
}

function modalHTML() {
  const isExp = saveModal.type === 'export';
  return `
  <div class="modalMask" data-act="closeModal">
    <div class="modalBox">
      <h3>${isExp ? '导出存档码' : '导入存档码'}</h3>
      <textarea id="saveCodeBox" rows="4" ${isExp ? 'readonly' : ''} placeholder="${isExp ? '' : '粘贴 JJXP4: 存档码…'}">${saveModal.code || ''}</textarea>
      <div class="actions">
        ${isExp ? `<button class="primary" data-act="copySave">复制存档码</button>` : `<button class="primary" data-act="doImport">确认导入</button>`}
        <button data-act="closeModal">关闭</button>
      </div>
    </div>
  </div>`;
}

function workHTML() {
  return `<div class="dock" id="workDock"></div>`;
}

function bar(label, val, weight) {
  const w = clamp(val, 0, 100);
  return `<div class="brow"><span class="bl">${label}<i>${weight}%</i></span><span class="bb"><i style="width:${w.toFixed(1)}%"></i></span><span class="bv">${val.toFixed(1)}</span></div>`;
}

function resultHTML() {
  const r = result, sum = r.sum, w = CFG.score.weights;
  const a = S.active || {};
  const jobType = a.jobType || 'bespoke';
  const minReq = a.minScore || 72;
  const low = sum.total < minReq;
  const canRework = low && reworks < CFG.economy.maxRework;
  const pen = calcPenalty(a);
  const cat = catOf(a.category);

  let btns = '';
  if (canRework) {
    btns = `<button class="primary" data-act="rework">返工抢救「${STAGE_NAME[craft.worstStage()]}」（最后 ${CFG.economy.maxRework - reworks} 次）</button>
            <button class="dangerBtn" data-act="failOrder">放弃赔付退单（−${fmt(pen)} 币）</button>`;
  } else if (low) {
    btns = `<button class="dangerBtn" data-act="failOrder">未达 ${minReq} 分 · 赔付退单（−${fmt(pen)} 币）</button>`;
  } else {
    btns = `<button class="primary" data-act="deliver">装盒交付并收款</button>`;
  }

  let barsHtml = '';
  if (jobType === 'refurb') {
    barsHtml = bar('翻新镜面光泽', sum.polish.score, 100);
  } else if (jobType === 'engrave') {
    const patObj = CFG.engravePatterns.find((p) => p.id === (sum.engrave && sum.engrave.pattern));
    barsHtml = bar('精雕 · ' + (patObj ? patObj.name : '纹饰'), sum.engrave.score, 100);
  } else if (jobType === 'repair') {
    barsHtml = bar('整形均匀度', sum.hammer.scoreH, 35)
             + bar('表面平整度', sum.hammer.scoreFlat, 25)
             + bar('精修光泽度', sum.polish.score, 40);
  } else if (craft.hasEngrave()) {
    barsHtml = bar('熔金温控', sum.melt.score, 15)
             + bar('锻打均匀度', sum.hammer.scoreH, 25)
             + bar('表面平整度', sum.hammer.scoreFlat, 15)
             + bar('精雕花纹', sum.engrave.score, 20)
             + bar('精修光泽', sum.polish.score, 25);
  } else {
    barsHtml = bar('熔金温控', sum.melt.score, w.melt)
             + bar('锻打均匀度', sum.hammer.scoreH, w.hammer)
             + bar('表面平整度', sum.hammer.scoreFlat, w.flat)
             + bar('精修光泽', sum.polish.score, w.polish);
  }

  const estMat = jobType === 'bespoke' ? Math.round((a.weight || 0) * (a.S || 0)) : 0;
  const estLabor = Math.round((a.fee || 0) * (r.tier.coef || 0));
  const sc = craft.scrapBreakdown(a.weight || 0, a.feed || 0, reworks, low);
  const scSum = round2(sc.edge + sc.dust + sc.ash);

  return `
  <div class="card sideCard">
    <h2>首饰盒质检报告</h2>
    <div class="sub">${a.name || '高定作品'}（${cat.name}）· 要求 ≥${minReq}分 · 左侧可 360° 鉴赏</div>
    <div class="scoreBig ${low ? 'dangerText' : ''}">${fmt(sum.total, 1)}<small>分</small><span class="tier">${low ? '未达标' : r.tier.name}${!low && r.tier.coef ? ' · 工费 ×' + r.tier.coef.toFixed(2) : ''}</span></div>
    ${barsHtml}
    <table class="tbl">
      <tr><td>成色规格</td><td>${cat.name} · ${fmt(a.weight || 0, 1)} g · ${a.spec ? a.spec.label : ''}</td></tr>
      <tr><td>产生磨损金料</td><td>${fmt(scSum, 2)} g（将入「磨损回收」仓）</td></tr>
      ${low
        ? `<tr><td>违约赔偿预估</td><td class="dangerText">退还定金 + 赔付 ${fmt(pen)} 币（声望 −${CFG.economy.failRepLoss}）</td></tr>`
        : `<tr><td>预计结算（工费 ${fmt(estLabor)}）</td><td>${fmt(estMat + estLabor)} 币</td></tr>`}
    </table>
    <div class="actions">${btns}</div>
  </div>`;
}

function doneHTML() {
  const d = result.delivered;
  if (d.failed) {
    return `
    <div class="card sideCard">
      <h2>订单违约退单</h2>
      <div class="sub">作品未能满足顾客品相要求，已退还定金并支付违约赔偿</div>
      <div class="scoreBig dangerText">${fmt(result.sum.total, 1)}<small>分</small><span class="tier">违约退单</span></div>
      <table class="tbl">
        <tr><td>退还定金</td><td>−${fmt(d.depositRefund)} 币</td></tr>
        <tr><td>违约赔付金</td><td class="dangerText">−${fmt(d.penalty)} 币</td></tr>
        <tr><td>磨损废料挽回</td><td>边角 ${fmt(d.scrapPart.edge, 2)}g / 粉 ${fmt(d.scrapPart.dust, 2)}g / 灰 ${fmt(d.scrapPart.ash, 2)}g</td></tr>
        <tr><td>声望损失</td><td class="dangerText">−${d.repLoss}</td></tr>
        <tr class="total"><td>本单净亏损</td><td class="dangerText">${fmt(d.cashNet)} 币</td></tr>
      </table>
      <div class="note">别灰心，快去「磨损回收」将废坯与金屑提纯回笼资金！</div>
      <div class="actions"><button class="primary" data-act="shop">回到门店前台</button></div>
    </div>`;
  }
  return `
  <div class="card sideCard">
    <h2>交付收款完成</h2>
    <div class="sub">顾客满意带走首饰盒，磨损金粉已扫入回收仓</div>
    <div class="scoreBig">${fmt(result.sum.total, 1)}<small>分</small><span class="tier">${result.tier.name}</span></div>
    <table class="tbl">
      <tr><td>订单结算总额</td><td>${fmt(d.total)} 币</td></tr>
      ${d.mat > 0 ? `<tr><td>其中：材料结算</td><td>+${fmt(d.mat)} 币</td></tr>` : ''}
      <tr><td>其中：工费（×${d.coef.toFixed(2)}）</td><td>+${fmt(d.labor)} 币</td></tr>
      <tr><td>已收定金 / 本次尾款</td><td>${fmt(d.deposit)} / +${fmt(d.balance)} 币</td></tr>
      <tr><td>磨损金料入回收仓</td><td>边角 ${fmt(d.scrapPart.edge, 2)}g · 粉 ${fmt(d.scrapPart.dust, 2)}g · 灰 ${fmt(d.scrapPart.ash, 2)}g</td></tr>
      <tr><td>声望增长</td><td>+${d.repGain}</td></tr>
      <tr class="total"><td>本单现金净赚</td><td>${d.cashNet >= 0 ? '+' : ''}${fmt(d.cashNet)} 币</td></tr>
    </table>
    ${d.eggNotes && d.eggNotes.length ? `<div class="nextEventBox"><b>✨ 触发彩蛋加成</b><span>${d.eggNotes.join(' · ')}</span></div>` : ''}
    <div class="actions"><button class="primary" data-act="shop">接待下一位顾客</button></div>
  </div>`;
}

// ================= HUD =================
const hudCache = {};
function setText(id, txt) {
  if (hudCache[id] !== txt) { hudCache[id] = txt; const el = $(id); if (el) el.textContent = txt; }
}

function updateHud(now) {
  if (now - lastHudT < 90) return;
  lastHudT = now;
  live = craft.summary();
  const mm = live.melt, hm = live.hammer, em = live.engrave || craft.engraveMetrics(), pm = live.polish;
  const dock = $('workDock');
  const jt = craft.jobType || 'bespoke';
  const cat = craft.catMeta ? craft.catMeta() : catOf(S.active && S.active.category);
  const isFlatShape = cat.shape === 'stud' || cat.shape === 'plaque';
  const bendName = cat.bendLabel || '卷圆';
  const bespokeTotal = craft.hasEngrave() ? 5 : 4;
  const patObj = CFG.engravePatterns.find((p) => p.id === (em && em.pattern));
  const patName = patObj ? patObj.name : '雕花纹样';
  let title = '', tip = '', prog = 0, vals = '', ready = false, warnTxt = '';
  let gaugeHtml = '';
  let dockHtml = '';

  if (stage === 'melt') {
    if (craft.meltPhase === 'heat') {
      title = `工序 1/${bespokeTotal} · 熔金（${cat.name}）`;
      tip = '火枪快速扫过坩埚，保持 860–1015°C 黄金温控带；达 90% 即可浇铸入模';
      prog = mm.coverage; ready = mm.ready;
      vals = '均温 ' + Math.round(mm.tAvg) + '°C · 覆盖 ' + Math.round(mm.coverage * 100) + '% · 均匀 ' + Math.round(mm.even * 100);
      const tPos = clamp((mm.tMax - 25) / 1155, 0, 1) * 100;
      gaugeHtml = `<div class="tempBar"><div class="tempBand"></div><div class="tempDanger"></div><i class="tempNeedle" style="left:${tPos.toFixed(1)}%"></i></div>`;
      if (mm.warn > 0.35) warnTxt = '局部即将过热，请快速移动火枪！';
      dockHtml = ready
        ? `<button class="primary" data-act="next">浇铸入模（熔金 ${Math.round(mm.score)} 分）</button>`
        : `<span class="autoNote">目标：温控覆盖 ≥ 90%</span>`;
    } else if (craft.meltPhase === 'cast') {
      title = `工序 1/${bespokeTotal} · 浇铸入模`;
      tip = '高温金水正倾倒入右前条模凹槽中，随后钳起进入左侧冷水盆淬火…';
      prog = 1; vals = '金水温度 ' + Math.round(mm.tMax) + '°C · 正在充模';
      dockHtml = `<span class="autoNote">正在浇铸成条…</span>`;
    } else {
      title = `工序 1/${bespokeTotal} · 过水淬火冷却`;
      tip = '铁钳夹起铸条浸入左侧冷水盆降温定型，即将进入锻打修复垫…';
      prog = 1; vals = '熔金得分 ' + Math.round(mm.score) + ' · 水冷定型中';
      dockHtml = `<span class="autoNote">滋滋过水降温中…</span>`;
    }
  } else if (stage === 'hammer') {
    title = jt === 'repair' ? `工序 1/3 · 锻打整形（${cat.name}）` : `工序 2/${bespokeTotal} · 锻打（${cat.name}）`;
    tip = '按住拖过金坯连续快敲（暖铜偏厚、亮金达标）；停手半秒自动退火';
    prog = hm.progress; ready = hm.ready;
    vals = '进度 ' + Math.round(hm.progress * 100) + '% · 均匀 ' + Math.round(hm.unif * 100) + ' · 平整 ' + Math.round(hm.flat * 100);
    if (hm.hardness > 0.65) warnTxt = '加工硬化偏高，松手半秒或按住退火';
    const hmLabel = craft.showHeatmap !== false ? '厚度指引：开' : '厚度指引：关';
    dockHtml = `
      <button data-act="toggleHeat">${hmLabel}</button>
      <button data-act="annealBtn">按住退火</button>
      ${ready ? `<button class="primary" data-act="next">完成锻打 → ${bendName}</button>` : ''}`;
  } else if (stage === 'bend') {
    const hasEg = craft.hasEngrave();
    title = jt === 'repair' ? `工序 2/3 · ${bendName}（${cat.name}）` : `工序 3/${bespokeTotal} · ${bendName}（${cat.name}）`;
    tip = craft.bendDone
      ? (hasEg ? '塑形装扣完成，即将进入微雕台…' : '塑形装扣完成，即将进入抛光台…')
      : (isFlatShape ? `在金坯表面划圈或左右滑动，完成${cat.name}${bendName}` : `沿发光圆环拖动，迅速完成${cat.name}${bendName}`);
    prog = craft.bendProgress; ready = craft.bendDone;
    vals = `${bendName} ` + Math.round(craft.bendProgress * 100) + '%';
    dockHtml = `<span class="autoNote">${craft.bendDone ? '塑形完成' : (isFlatShape ? '划圈或滑动塑形' : '沿圆弧快速滑动')}</span>`;
  } else if (stage === 'engrave') {
    title = jt === 'engrave' ? `精雕铭刻 · ${patName}` : `工序 4/${bespokeTotal} · 精雕「${patName}」`;
    tip = '按住高频微雕笔沿青蓝纹样轮廓缓慢走笔描刻；完成后亮金古法立体浮雕即现';
    prog = em.coverage; ready = em.ready;
    vals = '纹样覆盖 ' + Math.round(em.coverage * 100) + '% · 精雕分 ' + Math.round(em.score);
    dockHtml = ready
      ? `<button class="primary" data-act="next">${jt === 'engrave' ? '成品复称装盒' : '进入抛光焕亮'}（精雕 ${Math.round(em.score)}）</button>`
      : `<span class="autoNote">目标：沿青蓝线迹描刻 ≥ 84%</span>`;
  } else if (stage === 'polish') {
    title = jt === 'refurb' ? `翻新快修 · ${pm.phase}` : (jt === 'repair' ? `工序 3/3 · ${pm.phase}` : `工序 ${bespokeTotal}/${bespokeTotal} · ${pm.phase}`);
    tip = '按住电动抛光笔沿暗哑氧化环面快速扫磨；达 88% 即可进入复称装盒';
    prog = pm.uiCov; ready = pm.ready;
    vals = '覆盖 ' + Math.round(pm.uiCov * 100) + '% · 光泽 ' + Math.round(pm.score) + ' · 烧糊 ' + pm.burnCount;
    if (pm.warn > 0.35) warnTxt = '局部发烫，请快速滑动抛光笔！';
    dockHtml = ready
      ? `<button class="primary" data-act="next">成品复称装盒（光泽 ${Math.round(pm.score)}）</button>`
      : `<span class="autoNote">目标：抛光覆盖 ≥ 88%</span>`;
  } else {
    const a = S.active || {};
    const doneW = Math.min(1, weighT / WEIGH_DUR) * (a.weight || 0);
    title = '自动 · 电子秤复称';
    tip = '电子秤校验成品克重后立即装入天鹅绒首饰盒…';
    prog = Math.min(1, weighT / WEIGH_DUR); ready = weighT >= WEIGH_DUR;
    vals = '复称 ' + fmt(doneW, 2) + ' g / 额定 ' + fmt(a.weight || 0, 2) + ' g';
    dockHtml = `<span class="autoNote">自动复称校验中…</span>`;
  }

  if (dock && hudCache.dock !== dockHtml) {
    hudCache.dock = dockHtml;
    dock.innerHTML = dockHtml;
  }
  setText('hudStage', title);
  setText('hudTip', tip);
  setText('hudVals', vals);
  const w = clamp(prog, 0, 1) * 100;
  if (hudCache.bar !== w.toFixed(1)) {
    hudCache.bar = w.toFixed(1);
    $('gBar').style.width = hudCache.bar + '%';
    $('gBar').style.background = warnTxt ? 'var(--danger)' : (ready ? 'var(--ok)' : 'var(--gold)');
  }
  const extra = $('hudExtra');
  if (extra && hudCache.extra !== gaugeHtml) { hudCache.extra = gaugeHtml; extra.innerHTML = gaugeHtml; }
  if (warnTxt && $('hudTip')) {
    $('hudTip').textContent = warnTxt;
    hudCache.hudTip = warnTxt;
  }
}

function updateRecoveryHud(now) {
  if (now - lastHudT < 80) return;
  lastHudT = now;
  const dock = $('workDock');
  const sc = S.scrap || { edge: 0, dust: 0, ash: 0 };
  const est = calcScrapEstimates(sc, rec.method);
  let title = '', tip = '', prog = 0, vals = '', gaugeHtml = '', dockHtml = '';

  if (rec.stage === 'empty') {
    title = '3D 回收工作台 · 暂无待回收废料';
    tip = '当前三个收料盘均为空置，完成或返工订单后会自动将边角料与金粉收集于此。';
    prog = 0; vals = '待回收 0.00 g';
    dockHtml = `<button class="primary" data-act="finishRecovery">返回门店前台</button>`;
  } else if (rec.stage === 'collect') {
    const cCount = ['edge', 'dust', 'ash'].filter((k) => rec.collected[k] >= 0.99).length;
    prog = ((rec.collected.edge + rec.collected.dust + rec.collected.ash) / 3);
    title = `步骤 1/3 · 收取残渣边角料（${cCount}/3 托盘）`;
    tip = '在工作台上按住并拖动 3D 扫金刷扫过左侧发光金属托盘，把边角剪料、金粉与灰渣扫入中央铜斗！';
    vals = `已收集 ${Math.round(prog * 100)}% · 总重 ${fmt(est.tot, 2)} g`;
    dockHtml = `<button class="accent" data-act="recAutoCollect">一键扫齐入斗</button><button class="ghostBtn" data-act="finishRecovery">返回门店</button>`;
  } else if (rec.stage === 'smelt') {
    if (rec.animPhase === 'pour') {
      title = '步骤 2/3 · 倾倒金水浇铸 999 金锭';
      tip = '高温提纯金水正倾倒入右前铸锭模槽并冷却成型…';
      prog = Math.min(1, rec.animT / 2.25);
      vals = `预计产出 +${fmt(est.pureG, 2)} g 999 足金`;
      dockHtml = `<span class="autoNote">正在浇注冷却成锭…</span>`;
    } else if (rec.method === 'refine') {
      title = '步骤 2/3 · 高频感应熔炼除渣';
      tip = '按住并拖动 3D 高温火枪扫过感应坩埚，升温熔化并撇除漂浮黑渣，达 100% 自动倾倒铸锭！';
      prog = rec.progress;
      vals = `炉温 ${Math.round(rec.temp)}°C · 熔炼除渣 ${Math.round(prog * 100)}% · 预计 +${fmt(est.pureG, 2)}g`;
      const tPos = clamp((rec.temp - 25) / 1060, 0, 1) * 100;
      gaugeHtml = `<div class="tempBar"><div class="tempBand"></div><div class="tempDanger"></div><i class="tempNeedle" style="left:${tPos.toFixed(1)}%"></i></div>`;
      dockHtml = `<span class="autoNote">按住火枪扫过 3D 坩埚</span><button class="ghostBtn" data-act="finishRecovery">取消返回</button>`;
    } else if (rec.method === 'wash') {
      title = '步骤 2/3 · 水洗淘金旋流去杂';
      tip = '按住搅棒在 3D 铜水盘内持续画圈搅动，水流将灰渣冲向盘边，纯金粒向盘心凝聚！';
      prog = rec.progress;
      vals = `旋洗分离 ${Math.round(prog * 100)}% · 预计淘出 +${fmt(est.pureG, 2)}g`;
      dockHtml = `<span class="autoNote">在 3D 水盘中按住画圈</span><button class="ghostBtn" data-act="finishRecovery">取消返回</button>`;
    } else {
      title = '步骤 2/3 · 电子秤称重折现';
      tip = '按住 3D 电子秤托盘稳定读数，完成后按今日金价折算现金！';
      prog = rec.progress;
      vals = `称重稳定 ${Math.round(prog * 100)}% · 折现 +${fmt(est.quickCash)} 币`;
      dockHtml = `<span class="autoNote">按住 3D 电子秤托盘称重</span><button class="ghostBtn" data-act="finishRecovery">取消返回</button>`;
    }
  } else {
    title = '步骤 3/3 · 回收成品已就位';
    tip = rec.method === 'sell' ? '3D 回收金币已结算到账，可返回门店接待下一单！' : '亮金 999 金锭/金粒已提纯成型，点击确认收入保险柜！';
    prog = 1;
    vals = rec.method === 'sell' ? `现金 +${fmt(rec.cashGain)} 币` : `999 足金入库 +${fmt(rec.toStock, 2)} g`;
    dockHtml = `<button class="primary" data-act="finishRecovery">确认回收并回门店前台</button>`;
  }

  if (dock && hudCache.dock !== dockHtml) { hudCache.dock = dockHtml; dock.innerHTML = dockHtml; }
  setText('hudStage', title);
  setText('hudTip', tip);
  setText('hudVals', vals);
  const w = clamp(prog, 0, 1) * 100;
  if (hudCache.bar !== w.toFixed(1)) {
    hudCache.bar = w.toFixed(1);
    $('gBar').style.width = hudCache.bar + '%';
    $('gBar').style.background = prog >= 0.99 ? 'var(--ok)' : 'var(--gold)';
  }
  const extra = $('hudExtra');
  if (extra && hudCache.extra !== gaugeHtml) { hudCache.extra = gaugeHtml; extra.innerHTML = gaugeHtml; }
}

// ================= 输入与主循环 =================
function setPointer(e) {
  pointer.cx = e.clientX; pointer.cy = e.clientY;
  const p = scene ? scene.pick(e.clientX, e.clientY, stage, mode, rec.method, rec.stage) : null;
  if (p) {
    pointer.u = p.u; pointer.v = p.v; pointer.px = p.px; pointer.py = p.py; pointer.pz = p.pz;
    pointer.trayIdx = p.trayIdx != null ? p.trayIdx : -1;
  } else {
    pointer.u = null; pointer.v = null; pointer.trayIdx = -1;
  }
}
function doStrike(now) {
  if (pointer.u == null) return;
  if (now - lastStrike < CFG.hammer.COOLDOWN * 1000) return;
  craft.hammerStrike(pointer.u, pointer.v);
  scene.strike(pointer.u, pointer.v, { px: pointer.px, py: pointer.py, pz: pointer.pz });
  sfx.hammer();
  lastStrike = now;
}

let lastT = 0;
let bendPrevAngle = null;

function frame(now) {
  const rawDt = Math.min(0.25, Math.max(0.001, (now - lastT) / 1000 || 0.016));
  const dt = Math.min(0.05, rawDt);
  lastT = now;

  if (scene) {
    if (mode === 'work' && craft) {
      if (stage === 'melt' || stage === 'polish' || stage === 'engrave') {
        let rem = rawDt;
        while (rem > 1e-4) {
          const st = Math.min(0.05, rem);
          if (stage === 'melt') craft.melt(st, pointer.u, pointer.v, pointer.down && pointer.u != null);
          else if (stage === 'engrave') craft.engrave(st, pointer.u, pointer.v, pointer.down && pointer.u != null);
          else craft.polish(st, pointer.u, pointer.v, pointer.down && pointer.u != null);
          rem -= st;
        }
      } else if (stage === 'hammer') {
        if (pointer.down && pointer.u != null && !annealHeld) doStrike(now);
        if (annealHeld || (now - lastStrike > 550 && craft.hardness > 0)) craft.anneal(rawDt);
        else if (craft.annealGlow > 0) craft.annealGlow = Math.max(0, craft.annealGlow - rawDt * 3.0);
      } else if (stage === 'bend') {
        if (craft.bendDone) {
          craft._bendHold = (craft._bendHold || 0) + rawDt;
          if (craft._bendHold > 0.42) { stage = craft.hasEngrave() ? 'engrave' : 'polish'; live = null; render(); }
        }
      } else if (stage === 'weigh') {
        weighT += rawDt;
        const a = S.active || {};
        craft.weighValue = Math.min(1, weighT / WEIGH_DUR) * (a.weight || 0);
        if (weighT >= WEIGH_DUR + 0.2) { toResult(); }
      }

      if (stage === 'melt' && craft.meltPhase === 'heat' && craft.meltMetrics().complete) nextStage();
      else if (stage === 'hammer' && craft.hammerMetrics().complete) nextStage();
      else if (stage === 'engrave' && craft.engraveMetrics().complete) nextStage();
      else if (stage === 'polish' && craft.polishMetrics().complete) nextStage();

      sfx.loop('fire', (stage === 'melt' && pointer.down && pointer.u != null) || (stage === 'hammer' && annealHeld), 900, 0.05, 0.6);
      sfx.loop('engrave', stage === 'engrave' && pointer.down && pointer.u != null, 3800, 0.04, 2.2);
      sfx.loop('polish', stage === 'polish' && pointer.down && pointer.u != null, 2400, 0.045, 0.9);
      updateHud(now);
    } else if (mode === 'recovery') {
      const ptrDown = pointer.down && pointer.u != null;
      let fireOn = false, polishOn = false, polishFreq = 1600;
      if (rec.stage === 'collect') {
        if (ptrDown && pointer.trayIdx >= 0) {
          const keys = ['edge', 'dust', 'ash'];
          const key = keys[pointer.trayIdx];
          if (rec.collected[key] < 1) {
            rec.collected[key] = Math.min(1, rec.collected[key] + rawDt * 1.65);
            polishOn = true; polishFreq = 1800;
          }
        }
        if (rec.collected.edge >= 0.99 && rec.collected.dust >= 0.99 && rec.collected.ash >= 0.99) {
          rec.collected = { edge: 1, dust: 1, ash: 1 };
          rec.stage = 'smelt';
          rec.progress = 0;
          rec.temp = 25;
          sfx.chime(true);
          toast('残渣边角料已全部扫入聚料斗，开始提纯作业！');
          render();
        }
      } else if (rec.stage === 'smelt') {
        if (rec.animPhase === 'pour') {
          rec.animT += rawDt;
          if (rec.animT >= 2.25) {
            commitRecovery();
            rec.stage = 'recover';
            rec.animPhase = null;
            sfx.chime(true);
            render();
          }
        } else if (rec.method === 'refine') {
          const onCruc = ptrDown && Math.hypot(pointer.px || 0, pointer.pz || 0) <= 2.25;
          if (onCruc) {
            rec.temp = Math.min(1075, rec.temp + rawDt * 370);
            rec.progress = Math.min(1, rec.progress + rawDt * 0.44);
            fireOn = true;
          } else {
            rec.temp = Math.max(25, rec.temp - rawDt * 60);
          }
          if (rec.progress >= 1) {
            rec.animPhase = 'pour';
            rec.animT = 0;
            sfx.click();
            render();
          }
        } else if (rec.method === 'wash') {
          const onBasin = ptrDown && Math.hypot((pointer.px || 0) - 0.35, (pointer.pz || 0) - 0.45) <= 2.65;
          if (onBasin) {
            rec.swirl += rawDt * 6.5;
            rec.progress = Math.min(1, rec.progress + rawDt * 0.42);
            polishOn = true; polishFreq = 640;
          } else {
            rec.swirl += rawDt * 0.45;
          }
          if (rec.progress >= 1) {
            commitRecovery();
            rec.stage = 'recover';
            sfx.chime(true);
            render();
          }
        } else if (rec.method === 'sell') {
          const onScale = ptrDown && Math.hypot(pointer.px || 0, pointer.pz || 0) <= 2.4;
          if (onScale) {
            rec.progress = Math.min(1, rec.progress + rawDt * 0.95);
          }
          if (rec.progress >= 1) {
            commitRecovery();
            rec.stage = 'recover';
            sfx.chime(true);
            render();
          }
        }
      }
      sfx.loop('fire', fireOn, 920 + rec.temp * 0.35, 0.045, 0.65);
      sfx.loop('polish', polishOn, polishFreq, 0.036, 1.4);
      sfx.loop('engrave', false);
      updateRecoveryHud(now);
    } else {
      sfx.loop('fire', false); sfx.loop('engrave', false); sfx.loop('polish', false);
    }
    const curCust = activeCustomer();
    const showDelivered = mode === 'done';
    const tickCust = showDelivered ? deliveredCust : curCust;
    const queueCusts = S.customers.filter((x) => !curCust || x.cid !== curCust.cid).slice(0, 3);
    scene.tick(dt, stage, (mode === 'work' || mode === 'recovery') ? pointer : { u: null, v: null, down: false }, craft, mode, null, {
      activeCustomer: tickCust,
      queueCustomers: queueCusts,
      custReact,
      hideCustomer: false,
      rec: mode === 'recovery' ? { ...rec, scrap: S.scrap } : null
    });
  }
  requestAnimationFrame(frame);
}

// ================= 事件绑定 =================
function bind() {
  const stageEl = $('stage');
  stageEl.addEventListener('pointerdown', (e) => {
    sfx.unlock();
    pointer.down = true;
    pointer.lastX = e.clientX; pointer.lastY = e.clientY;
    pointer.downX = e.clientX; pointer.downY = e.clientY;
    if (mode === 'shop' && !shopDrawer && !S.lastReport && !S.bankrupt && !saveModal && scene && scene.pickShopProp) {
      const propEgg = scene.pickShopProp(e.clientX, e.clientY);
      if (propEgg) triggerShopPropEgg(propEgg);
      return;
    }
    setPointer(e);
    if (mode === 'recovery' && rec.stage === 'collect' && pointer.trayIdx >= 0) {
      const keys = ['edge', 'dust', 'ash'];
      const key = keys[pointer.trayIdx];
      if (rec.collected[key] < 1) {
        rec.collected[key] = Math.min(1, rec.collected[key] + 0.25);
        sfx.click();
      }
    }
    if (mode === 'work' && stage === 'hammer') doStrike(performance.now());
    if (mode === 'work' && stage === 'bend') bendPrevAngle = null;
    if (e.cancelable) e.preventDefault();
  });
  stageEl.addEventListener('pointermove', (e) => {
    if ((mode === 'result' || mode === 'done') && pointer.down && scene && scene.orbitInspect) {
      scene.orbitInspect(e.clientX - pointer.lastX, e.clientY - pointer.lastY);
      pointer.lastX = e.clientX; pointer.lastY = e.clientY;
      return;
    }
    setPointer(e);
    if (mode === 'work' && stage === 'bend' && pointer.down && !craft.bendDone) {
      const cat = craft.catMeta ? craft.catMeta() : catOf(craft.category);
      if (cat.shape === 'stud' || cat.shape === 'plaque') {
        const dist = Math.hypot(e.clientX - pointer.lastX, e.clientY - pointer.lastY);
        if (dist > 0.5) craft.bend(Math.min(1.1, dist * 0.018));
        pointer.lastX = e.clientX; pointer.lastY = e.clientY;
      } else if (pointer.px != null) {
        const ang = Math.atan2(pointer.px, pointer.pz);
        if (bendPrevAngle != null) {
          let d = ang - bendPrevAngle;
          if (d > Math.PI) d -= Math.PI * 2; else if (d < -Math.PI) d += Math.PI * 2;
          if (Math.abs(d) < 1.2) craft.bend(d);
        }
        bendPrevAngle = ang;
      }
    }
  });
  window.addEventListener('pointerup', () => { pointer.down = false; bendPrevAngle = null; annealHeld = false; });
  window.addEventListener('pointercancel', () => { pointer.down = false; bendPrevAngle = null; annealHeld = false; });
  stageEl.addEventListener('pointerleave', () => { if (!pointer.down) { pointer.u = null; pointer.v = null; pointer.trayIdx = -1; } });
  window.addEventListener('resize', () => { if (scene) scene.resize(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) lastT = performance.now(); });

  $('panel').addEventListener('pointerdown', (e) => {
    const btn = e.target.closest('[data-act="annealBtn"]');
    if (btn) { sfx.unlock(); annealHeld = true; }
  });

  $('panel').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const act = btn.dataset.act;
    if (act === 'drawer') {
      const tab = btn.dataset.tab;
      shopDrawer = (shopDrawer === tab) ? null : tab;
      sfx.click(); render();
    } else if (act === 'closeDrawer') {
      if (btn.classList.contains('drawerMask') && e.target !== btn) return;
      shopDrawer = null; sfx.click(); render();
    } else if (act === 'enterRecovery') {
      enterRecovery();
    } else if (act === 'recMethod') {
      switchRecMethod(btn.dataset.mode);
    } else if (act === 'recAutoCollect') {
      if (mode === 'recovery' && rec.stage === 'collect') {
        rec.collected = { edge: 1, dust: 1, ash: 1 };
        rec.stage = 'smelt'; rec.progress = 0; rec.temp = 25;
        sfx.chime(true); render();
      }
    } else if (act === 'finishRecovery') {
      finishRecoveryToShop();
    } else if (act === 'selectCust') {
      selectedCid = btn.dataset.cid; sfx.click(); render();
    } else if (act === 'startJob') startCustomerJob(btn.dataset.cid);
    else if (act === 'haggle') negotiateCustomer(btn.dataset.cid);
    else if (act === 'cyclePattern') cyclePattern(btn.dataset.cid);
    else if (act === 'dismiss') dismissCustomer(btn.dataset.cid);
    else if (act === 'resume') { mode = 'work'; shopDrawer = null; sfx.click(); render(); }
    else if (act === 'shop') { mode = 'shop'; shopDrawer = null; sfx.click(); render(); }
    else if (act === 'buyGold') tradeGold(Number(btn.dataset.amt || 0));
    else if (act === 'sellGold') tradeGold(-Number(btn.dataset.amt || 0));
    else if (act === 'next') nextStage(true);
    else if (act === 'toggleHeat') { craft.showHeatmap = !(craft.showHeatmap !== false); craft.version++; sfx.click(); updateHud(performance.now() + 200); }
    else if (act === 'rework') doRework();
    else if (act === 'deliver') deliver();
    else if (act === 'failOrder') failOrder();
    else if (act === 'nextday') nextDay();
    else if (act === 'restartGame') restartGame();
    else if (act === 'closeReport') {
      if (btn.classList.contains('modalMask') && e.target !== btn) return;
      S.lastReport = null;
      save();
      sfx.chime(true);
      toast(`第 ${S.day} 日开门迎客！`);
      render();
    }
    else if (act === 'sound') { sfx.toggle(); S.audio = sfx.enabled; save(); render(); }
    else if (act === 'openExport') { save(); saveModal = { type: 'export', code: 'JJXP4:' + b64enc(JSON.stringify(S)) }; render(); }
    else if (act === 'openImport') { saveModal = { type: 'import', code: '' }; render(); }
    else if (act === 'clearCache') {
      try {
        localStorage.removeItem(SAVE_KEY);
        for (const k of LEGACY_KEYS) localStorage.removeItem(k);
        if (window.caches && caches.keys) {
          caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))).finally(() => {
            location.replace(location.pathname + '?t=' + Date.now());
          });
          return;
        }
      } catch (err) {}
      location.replace(location.pathname + '?t=' + Date.now());
    }
    else if (act === 'closeModal') {
      if (btn.classList.contains('modalMask') && e.target !== btn) return;
      saveModal = null; sfx.click(); render();
    }
    else if (act === 'copySave') {
      const box = $('saveCodeBox');
      if (box && navigator.clipboard) {
        navigator.clipboard.writeText(box.value).then(() => toast('已复制存档码')).catch(() => { box.select(); toast('请手动全选复制'); });
      }
    } else if (act === 'doImport') {
      const box = $('saveCodeBox');
      const code = box ? box.value.trim() : '';
      if (code && /^JJXP[1-4]:/.test(code)) {
        try {
          const o = JSON.parse(b64dec(code.slice(6)));
          if (o && [1, 2, 3, 4].includes(o.v)) {
            S = Object.assign(freshState(), o);
            S.v = 4;
            S.dailyLedger = Object.assign(freshLedger(), o.dailyLedger || {});
            S.scrap = Object.assign({ edge: 0, dust: 0, ash: 0 }, o.scrap || {});
            S.eggs = o.eggs || {};
            saveModal = null; selectedCid = null; ensureCustomers(); save(); mode = 'shop'; render(); toast('存档已导入');
          } else toast('存档码格式不对');
        } catch (err) { toast('存档码解析失败'); }
      } else { toast('请输入有效的存档码'); }
    }
  });
}

// ================= 启动 =================
async function boot() {
  bind();
  let hasGL = false;
  try {
    const c = document.createElement('canvas');
    hasGL = !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch (e) { hasGL = false; }
  let THREE = null;
  if (hasGL) {
    try {
      THREE = await Promise.race([
        import('./three.module.min.js'),
        new Promise((_, rej) => setTimeout(() => rej(new Error('three timeout')), 3000))
      ]);
    } catch (e) { THREE = null; }
  }
  if (THREE && typeof THREE.WebGLRenderer === 'function') {
    try {
      const mod = await import('./scene3d.js?v=20261216i');
      scene = mod.createScene3D(THREE, $('stage'), craft, CFG);
      sceneMode = '3d';
    } catch (e) {
      console.warn('3D 初始化失败，切换 2D 备用模式', e);
      THREE = null;
    }
  }
  if (!THREE) {
    scene = createScene2D($('stage'), craft, CFG);
    sceneMode = '2d';
    $('badge2d').classList.remove('hidden');
  }
  if (S.customers.length === 0 && S.dailyLedger.ordersDone + S.dailyLedger.ordersFailed === 0) {
    ensureCustomers();
  }
  mode = 'shop';
  render();
  requestAnimationFrame((t) => { lastT = t; frame(t); });
}

window.__jjxp = {
  get S() { return S; }, get mode() { return mode; }, get stage() { return stage; },
  get sceneMode() { return sceneMode; }, get craft() { return craft; }, get result() { return result; },
  get scene() { return scene; }, CFG, get pointer() { return pointer; },
  rework: doRework, deliver, failOrder
};

boot();
