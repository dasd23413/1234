import { CFG } from './config.js?v=20261216c';
import { Craft } from './craft.js?v=20261216c';
import { Sfx } from './audio.js?v=20261216c';
import { createScene2D } from './fallback2d.js?v=20261216c';

const $ = (id) => document.getElementById(id);
const fmt = (n, d = 0) => Number(n).toLocaleString('zh-CN', { minimumFractionDigits: d, maximumFractionDigits: d });
const round2 = (x) => Math.round(x * 100) / 100;
const round1 = (x) => Math.round(x * 10) / 10;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const STAGE_NAME = { melt: '熔金', hammer: '锻打', bend: '卷圆', engrave: '精雕', polish: '抛光', weigh: '成品复称' };

// ================= 存档与状态 (v3 精品修复门店) =================
const SAVE_KEY = 'jjxp_save_v3';
const LEGACY_KEYS = ['jjxp_save_v2', 'jjxp_save_v1'];

function freshUpgrades() {
  return { studio: 0, furnace: 0, hammer: 0, engraver: 0, polisher: 0, recovery: 0, vault: 0 };
}
function freshStaff() {
  return { apprentice: false, polisher: false, manager: false };
}
function freshLedger() {
  return { orderRev: 0, retailRev: 0, matCost: 0, depositIn: 0, ordersDone: 0, retailSold: 0 };
}

function freshState() {
  const e = CFG.economy;
  return {
    v: 3,
    day: 1,
    goldPrice: e.price0,
    priceHist: [e.price0],
    eventId: 'steady',
    cash: e.startCash,
    stock: e.startStock,
    rep: 0,
    craftExp: 0,
    orders: 0,
    audio: true,
    upgrades: freshUpgrades(),
    staff: freshStaff(),
    customers: [],
    showcase: [],
    autoJobs: [],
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
    if (!o || ![1, 2, 3].includes(o.v)) return freshState();
    const st = Object.assign(freshState(), o);
    st.v = 3;
    st.upgrades = Object.assign(freshUpgrades(), o.upgrades || {});
    if (o.upgrades && o.upgrades.decor && !st.upgrades.studio) {
      st.upgrades.studio = Math.min(2, o.upgrades.decor);
    }
    st.staff = Object.assign(freshStaff(), o.staff || {});
    st.dailyLedger = Object.assign(freshLedger(), o.dailyLedger || {});
    if (!Array.isArray(st.priceHist) || !st.priceHist.length) st.priceHist = [st.goldPrice];
    if (!Array.isArray(st.customers)) st.customers = [];
    if (!Array.isArray(st.showcase)) st.showcase = [];
    if (!Array.isArray(st.autoJobs)) st.autoJobs = [];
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

// ================= 经济、客群与工作室工具函数 =================
function supplier() {
  let cur = CFG.economy.suppliers[0];
  for (const s of CFG.economy.suppliers) if (S.rep >= s.rep) cur = s;
  return cur;
}
function repLevel() {
  let cur = CFG.repLevels[0];
  for (const r of CFG.repLevels) if (S.rep >= r.min) cur = r;
  return cur;
}
function studioLevelObj() {
  const upg = CFG.upgrades.find((u) => u.id === 'studio');
  return upg.levels[clamp(S.upgrades.studio || 0, 0, upg.levels.length - 1)];
}
function showcaseCap() { return studioLevelObj().slots; }
function dailyRent() { return studioLevelObj().rent; }
function dailyWages() {
  let w = 0;
  for (const st of CFG.staff) if (S.staff[st.id]) w += st.dailyWage;
  return w;
}
function stockCap() { return (S.upgrades.vault || 0) > 0 ? 150 : CFG.economy.stockCap; }
function currentEvent() { return CFG.events.find((ev) => ev.id === S.eventId) || CFG.events[0]; }
function feedOf(w, jobType = 'bespoke') {
  if (jobType === 'refurb') return 0;
  if (jobType === 'engrave') return 0.2;
  if (jobType === 'repair') return 0.5;
  return round2(w * CFG.economy.feedFactor);
}
function recoveryRates() {
  const e = CFG.economy;
  const bonus = (S.upgrades.recovery || 0) > 0 ? 0.05 : 0;
  return {
    edge: Math.min(0.99, e.recover.edge + bonus),
    dust: Math.min(0.99, e.recover.dust + bonus),
    ash: Math.min(0.99, e.recover.ash + bonus)
  };
}
function recoveryOf(scrap) {
  const e = CFG.economy, r = recoveryRates();
  return round2(scrap * (e.waste.edge * r.edge + e.waste.dust * r.dust + e.waste.ash * r.ash));
}
function tierOf(total) { return CFG.tiers.find((t) => total >= t.min) || CFG.tiers[CFG.tiers.length - 1]; }

function hydrateCustomer(c) {
  const tpl = CFG.customers.find((t) => t.id === c.archetype) || CFG.customers[0];
  return {
    ...c,
    jobType: c.jobType || tpl.jobType || 'bespoke',
    line: c.line || tpl.line,
    color: c.color || tpl.color,
    accent: c.accent || tpl.accent,
    spec: c.spec ? { ...tpl.spec, ...c.spec } : { ...tpl.spec }
  };
}

function makeCustomer(idx, forceId = null) {
  const studioLv = S.upgrades.studio || 0;
  const ev = currentEvent();
  const pool = CFG.customers.filter((c) => {
    if (forceId) return c.id === forceId;
    if (c.id === 'collector') return studioLv >= 1 || S.rep >= 60;
    if (c.id === 'rush_vip') return S.day >= 2 || S.rep >= 20;
    return true;
  });
  const tpl = pool[Math.floor(Math.random() * pool.length)] || CFG.customers[0];
  const weights = tpl.id === 'collector' ? [22, 26, 30] : tpl.id === 'couple' ? [18, 22, 25] : [14, 16, 18, 20];
  const weight = weights[Math.floor(Math.random() * weights.length)];
  const studioFeeMult = studioLv >= 2 ? 1.15 : 1.0;
  const baseFee = (420 + weight * 15) * tpl.feeMult * ev.feeMod * studioFeeMult;
  const fee = Math.round(baseFee / 10) * 10;
  return {
    cid: `c_${S.day}_${Date.now().toString(36)}_${idx}_${Math.floor(Math.random() * 99)}`,
    archetype: tpl.id,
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
    spec: { ...tpl.spec },
    day: S.day
  };
}

function ensureCustomers() {
  const studioLv = S.upgrades.studio || 0;
  const targetCount = 3 + studioLv + (S.staff.manager ? 1 : 0);
  if (S.customers.length === 0 || S.customers[0].day !== S.day) {
    const arr = [];
    const ev = currentEvent();
    for (let i = 0; i < targetCount; i++) {
      let force = null;
      if (i === 0) force = ev.id === 'wedding' ? 'couple' : 'office';
      else if (i === 1 && S.day === 1) force = 'engraver';
      else if (i === 2 && S.day === 1) force = 'commuter';
      arr.push(makeCustomer(i, force));
    }
    S.customers = arr;
    save();
  } else {
    S.customers = S.customers.map(hydrateCustomer);
  }
  return S.customers;
}

// ================= 运行时 =================
let scene = null, sceneMode = '3d';
let craft = new Craft(CFG, { upgrades: S.upgrades, staff: S.staff });
let sfx = new Sfx();
sfx.enabled = S.audio !== false;
let mode = 'boot';          // shop | work | result | done
let shopDrawer = null;      // null | 'showcase' | 'studio' | 'market'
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
let pointer = { u: null, v: null, down: false, lastX: 0, lastY: 0 };
let custReact = { seq: 0, type: null };
let deliveredCust = null;

function activeCustomer() {
  const list = ensureCustomers();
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
  toast._t = setTimeout(() => t.classList.add('hidden'), 2600);
}

// ================= 模拟经营交互逻辑 =================
function negotiateCustomer(cid) {
  const c = S.customers.find((x) => x.cid === cid);
  if (!c || c.haggled || c.patience <= 0) return;
  const chance = S.staff.manager ? 0.90 : 0.65;
  c.haggled = true;
  if (Math.random() < chance) {
    const boost = S.staff.manager ? 1.18 : 1.14;
    c.fee = Math.round((c.fee * boost) / 10) * 10;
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
      toast(`「${c.name}」觉得预算超出预期，转身离开了工作室`);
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
    c.spec.label = c.spec.finish === 'satin' ? '古法拉丝柔光' : '极简素圈高定';
  } else {
    c.spec.label = c.jobType === 'engrave' ? `精雕${patObj.name}` : `${patObj.name}定制`;
  }
  custReact = { seq: custReact.seq + 1, type: 'happy' };
  sfx.click(); save(); render();
  toast(patObj ? `已选定雕花纹样：${patObj.name}` : '已切换为无雕花素圈');
}

function dismissCustomer(cid) {
  const c = S.customers.find((x) => x.cid === cid);
  if (!c) return;
  S.customers = S.customers.filter((x) => x.cid !== cid);
  selectedCid = null;
  if (S.staff.manager && S.customers.length < 3 + (S.upgrades.studio || 0)) {
    S.customers.push(makeCustomer(Math.floor(Math.random() * 900)));
    toast(`首席顾问已为你引荐了一位新客户`);
  } else {
    toast(`已请下一位客人上前`);
  }
  sfx.click(); save(); render();
}

function sellShowcaseToCustomer(cid) {
  const c = S.customers.find((x) => x.cid === cid);
  if (!c) return;
  const matchIdx = S.showcase.findIndex((item) => item.score >= c.minScore);
  if (matchIdx === -1) {
    toast(`展柜暂无达到 ${c.minScore} 分要求的现货`);
    return;
  }
  const item = S.showcase[matchIdx];
  S.showcase.splice(matchIdx, 1);
  const tier = tierOf(item.score);
  const managerBonus = S.staff.manager ? 1.15 : 1.0;
  const mat = Math.round(item.weight * c.S);
  const labor = Math.round(c.fee * Math.max(1, tier.coef) * managerBonus);
  const revenue = mat + labor;
  S.cash += revenue;
  S.dailyLedger.retailRev += revenue;
  S.dailyLedger.ordersDone += 1;
  S.orders += 1;
  const repGain = round1(CFG.economy.baseRep * c.repMult * Math.max(1, tier.coef));
  S.rep = round1(S.rep + repGain);

  S.gallery.unshift({
    day: S.day, name: `${c.name} · 展柜直售`, tag: item.tierName,
    weight: item.weight, score: item.score, tier: item.tierName,
    finish: item.label, cashNet: revenue
  });
  if (S.gallery.length > 20) S.gallery.length = 20;

  S.customers = S.customers.filter((x) => x.cid !== cid);
  selectedCid = null;
  sfx.chime(true); save(); render();
  toast(`展柜现货成交！进账 +${fmt(revenue)} 币，声望 +${repGain}`);
}

function startActiveJob(o) {
  const e = CFG.economy;
  const sup = supplier();
  const jobType = o.jobType || 'bespoke';
  const feed = feedOf(o.weight, jobType);
  const useStock = Math.min(S.stock, feed);
  const buyQty = round2(feed - useStock);
  const buyCost = Math.round(buyQty * S.goldPrice * (1 + sup.premium));
  const consumables = jobType === 'refurb' ? 15 : (jobType === 'engrave' ? 20 : e.consumables);
  let deposit = 0;
  if (!o.isShowcaseJob) {
    if (jobType === 'bespoke') deposit = Math.round(o.weight * o.S * e.depositRate);
    else if (jobType === 'repair' || jobType === 'engrave') deposit = Math.round(o.fee * 0.30);
  }
  if (S.cash + deposit < buyCost + consumables) {
    toast('资金不足：本单采购需 ' + fmt(buyCost + consumables) + ' 币，可先在金市卖出库存或展柜直售');
    return;
  }
  S.cash += deposit - buyCost - consumables;
  S.stock = round2(S.stock - useStock);
  S.dailyLedger.depositIn += deposit;
  S.dailyLedger.matCost += buyCost + consumables;

  S.active = {
    cid: o.cid,
    isShowcaseJob: !!o.isShowcaseJob,
    jobType,
    name: o.name,
    line: o.line || '',
    color: o.color,
    accent: o.accent,
    weight: o.weight,
    feed,
    fee: o.fee,
    S: o.S,
    minScore: o.minScore || 60,
    repMult: o.repMult || 1.0,
    spec: { ...o.spec },
    premium: sup.premium,
    supplier: sup.name,
    deposit,
    buyQty,
    buyCost,
    useStock: round2(useStock),
    consumables,
    day: S.day
  };
  const jobMeta = CFG.jobTypes[jobType] || CFG.jobTypes.bespoke;
  craft = new Craft(CFG, { upgrades: S.upgrades, staff: S.staff, jobType, spec: S.active.spec });
  stage = craft.stage || jobMeta.startStage || 'melt';
  reworks = 0; result = null; live = null; annealHeld = false; shopDrawer = null;
  mode = 'work'; sfx.click(); save(); render();
}

function startCustomerJob(cid) {
  const c = S.customers.find((x) => x.cid === cid);
  if (!c) return;
  startActiveJob({ ...c, isShowcaseJob: false });
}

function startShowcaseCraft(styleKey) {
  if (S.showcase.length >= showcaseCap()) {
    toast('展柜已满！请先直售或升级精品店规模');
    return;
  }
  const specs = {
    mirror: { label: '镜面极简素圈', finish: 'mirror', pattern: 'none', targetReduce: 0.14, widthScale: 1.0, weight: 16 },
    wide: { label: '宽版厚胎定制', finish: 'mirror', pattern: 'none', targetReduce: 0.16, widthScale: 1.25, weight: 20 },
    satin: { label: '古法拉丝柔光', finish: 'satin', pattern: 'none', targetReduce: 0.14, widthScale: 1.1, weight: 18 },
    engraved: { label: '古法缠枝雕花', finish: 'mirror', pattern: 'scroll', targetReduce: 0.14, widthScale: 1.15, weight: 18 }
  };
  const sp = specs[styleKey] || specs.mirror;
  startActiveJob({
    cid: 'stock_' + Date.now(),
    isShowcaseJob: true,
    jobType: 'bespoke',
    name: '展柜现货打样',
    line: sp.label,
    weight: sp.weight,
    fee: Math.round((540 + sp.weight * 15) / 10) * 10,
    S: Math.round(S.goldPrice * CFG.economy.settleFactor),
    minScore: 60,
    repMult: 0.8,
    spec: { finish: sp.finish, pattern: sp.pattern, targetReduce: sp.targetReduce, widthScale: sp.widthScale, label: sp.label },
    day: S.day
  });
}

function delegateCustomer(cid) {
  if (!S.staff.apprentice) { toast('请先在「团队与扩建」雇佣熔锻助手'); return; }
  if (S.autoJobs.length >= 2) { toast('助手手头已有 2 笔代工在进行中，请稍候'); return; }
  const c = S.customers.find((x) => x.cid === cid);
  if (!c) return;
  const e = CFG.economy, sup = supplier();
  const jobType = c.jobType || 'bespoke';
  const feed = feedOf(c.weight, jobType);
  const useStock = Math.min(S.stock, feed);
  const buyQty = round2(feed - useStock);
  const buyCost = Math.round(buyQty * S.goldPrice * (1 + sup.premium));
  const consumables = jobType === 'refurb' ? 15 : (jobType === 'engrave' ? 20 : e.consumables);
  const deposit = jobType === 'bespoke' ? Math.round(c.weight * c.S * e.depositRate) : ((jobType === 'repair' || jobType === 'engrave') ? Math.round(c.fee * 0.30) : 0);
  if (S.cash + deposit < buyCost + consumables) {
    toast('现金不足以垫付采购金料，请先变现库存或展柜商品');
    return;
  }
  S.cash += deposit - buyCost - consumables;
  S.stock = round2(S.stock - useStock);
  S.dailyLedger.depositIn += deposit;
  S.dailyLedger.matCost += buyCost + consumables;

  const dur = S.staff.polisher ? 4.0 : 5.4;
  S.autoJobs.push({
    id: 'job_' + Date.now() + '_' + Math.floor(Math.random() * 99),
    cid: c.cid,
    jobType,
    name: c.name,
    weight: c.weight,
    feed,
    fee: c.fee,
    S: c.S,
    minScore: c.minScore,
    repMult: c.repMult,
    spec: { ...c.spec },
    deposit,
    buyCost,
    consumables,
    progress: 0,
    dur
  });
  S.customers = S.customers.filter((x) => x.cid !== cid);
  selectedCid = null;
  sfx.click(); save(); render();
  toast(`已派发「${c.name}」订单给助手后台精工（约 ${dur.toFixed(0)} 秒交付）`);
}

function finishAutoJob(job) {
  const e = CFG.economy;
  const jobType = job.jobType || 'bespoke';
  const baseScore = S.staff.polisher ? (83 + Math.random() * 9) : (73 + Math.random() * 10);
  const score = round1(Math.max(job.minScore, baseScore));
  const tier = tierOf(score);
  const mat = jobType === 'bespoke' ? Math.round(job.weight * job.S) : 0;
  const labor = Math.round(job.fee * tier.coef);
  const balance = mat + labor - job.deposit;
  const scrap = jobType === 'bespoke' ? round2(job.feed - job.weight) : (jobType === 'repair' ? 0.25 : (jobType === 'engrave' ? 0.15 : 0.05));
  const rec = recoveryOf(scrap);
  const capLeft = Math.max(0, stockCap() - S.stock);
  const toStock = round2(Math.min(rec, capLeft));
  const soldCash = Math.round(round2(rec - toStock) * S.goldPrice * e.sellBack);

  S.stock = round2(S.stock + toStock);
  S.cash += balance + soldCash;
  S.dailyLedger.orderRev += balance + soldCash;
  S.dailyLedger.ordersDone += 1;
  S.orders += 1;
  const repGain = round1(e.baseRep * job.repMult * tier.coef * 0.85);
  S.rep = round1(S.rep + repGain);
  const cashNet = job.deposit + balance - job.buyCost - job.consumables + soldCash;

  S.gallery.unshift({
    day: S.day, name: `${job.name}（助手）`, tag: tier.name,
    weight: job.weight, score, tier: tier.name,
    finish: job.spec.label, cashNet
  });
  if (S.gallery.length > 20) S.gallery.length = 20;
  sfx.chime(true);
  toast(`助手完成「${job.name}」：${score} 分（${tier.name}），净赚 ${cashNet >= 0 ? '+' : ''}${fmt(cashNet)} 币`);
}

function sellShowcaseDirect(idx) {
  const item = S.showcase[idx];
  if (!item) return;
  const tier = tierOf(item.score);
  const managerBonus = S.staff.manager ? 1.15 : 1.0;
  const val = Math.round((item.weight * S.goldPrice * 1.18 + 520 * tier.coef) * managerBonus);
  S.showcase.splice(idx, 1);
  S.cash += val;
  S.dailyLedger.retailRev += val;
  S.dailyLedger.retailSold += 1;
  S.rep = round1(S.rep + round1(6 * tier.coef));
  sfx.chime(true); save(); render();
  toast(`展柜现货零售成交：+${fmt(val)} 币`);
}

function meltShowcaseBack(idx) {
  const item = S.showcase[idx];
  if (!item) return;
  const capLeft = Math.max(0, stockCap() - S.stock);
  const toStock = round2(Math.min(item.weight, capLeft));
  const soldCash = Math.round(round2(item.weight - toStock) * S.goldPrice * CFG.economy.sellBack);
  S.showcase.splice(idx, 1);
  S.stock = round2(S.stock + toStock);
  S.cash += soldCash;
  sfx.click(); save(); render();
  toast(`已回炉入库 ${fmt(toStock, 1)} g` + (soldCash > 0 ? `（超容折现 +${fmt(soldCash)} 币）` : ''));
}

function hireStaff(id) {
  const st = CFG.staff.find((x) => x.id === id);
  if (!st || S.staff[id]) return;
  if (S.cash < st.hireCost) { toast(`资金不足：签约「${st.name}」需 ${fmt(st.hireCost)} 币`); return; }
  S.cash -= st.hireCost;
  S.staff[id] = true;
  if (id === 'manager' && S.customers.length < 4 + (S.upgrades.studio || 0)) {
    S.customers.push(makeCustomer(Math.floor(Math.random() * 900)));
  }
  sfx.chime(true); save(); render();
  toast(`欢迎「${st.name}」加入精品店！`);
}

function fireStaff(id) {
  const st = CFG.staff.find((x) => x.id === id);
  if (!st || !S.staff[id]) return;
  S.staff[id] = false;
  sfx.click(); save(); render();
  toast(`已解约「${st.name}」，明日不再计日薪`);
}

function buyUpgrade(uid) {
  const upg = CFG.upgrades.find((u) => u.id === uid);
  if (!upg) return;
  const curLv = S.upgrades[uid] || 0;
  if (curLv >= upg.levels.length - 1) return;
  const next = upg.levels[curLv + 1];
  if (S.cash < next.cost) {
    toast('资金不足：升级「' + next.name + '」需 ' + fmt(next.cost) + ' 币');
    return;
  }
  S.cash -= next.cost;
  S.upgrades[uid] = curLv + 1;
  if (uid === 'studio') S.customers.push(makeCustomer(Math.floor(Math.random() * 900)));
  save(); sfx.chime(true);
  toast('已升级：' + next.name);
  render();
}

function tradeGold(grams) {
  const sup = supplier();
  const cap = stockCap();
  if (grams > 0) {
    const canBuy = round2(Math.min(grams, cap - S.stock));
    if (canBuy <= 0.01) { toast('库存已满（上限 ' + cap + ' g）'); return; }
    const cost = Math.round(canBuy * S.goldPrice * (1 + sup.premium));
    if (S.cash < cost) { toast('资金不足，需 ' + fmt(cost) + ' 币'); return; }
    S.cash -= cost;
    S.stock = round2(S.stock + canBuy);
    S.dailyLedger.matCost += cost;
    save(); sfx.click();
    toast('买入 ' + fmt(canBuy, 1) + ' g 金料（−' + fmt(cost) + ' 币）');
    render();
  } else {
    const sellAmt = round2(Math.min(-grams, S.stock));
    if (sellAmt <= 0.01) { toast('没有可卖出的黄金库存'); return; }
    const gain = Math.round(sellAmt * S.goldPrice * CFG.economy.sellBack);
    S.stock = round2(S.stock - sellAmt);
    S.cash += gain;
    S.dailyLedger.retailRev += gain;
    save(); sfx.click();
    toast('卖出 ' + fmt(sellAmt, 1) + ' g 库存（+' + fmt(gain) + ' 币）');
    render();
  }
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
  const minReq = (S.active && S.active.minScore) ? S.active.minScore : 60;
  sfx.chime(sum.total >= minReq);
  render();
}

function doRework() {
  const minReq = (S.active && S.active.minScore) ? S.active.minScore : 60;
  if (!result || result.sum.total >= minReq) return;
  if (reworks >= CFG.economy.maxRework) return;
  const worst = craft.worstStage();
  craft.resetAfter(worst);
  stage = worst; reworks++; result = null; live = null;
  const lossQty = S.active.jobType === 'bespoke' ? round2(S.active.weight * CFG.economy.reworkLoss) : 0.05;
  S.active.reworkLossQty = round2((S.active.reworkLossQty || 0) + lossQty);
  save();
  mode = 'work'; sfx.click(); render();
  toast('返工：回到「' + STAGE_NAME[worst] + '」精修（' + reworks + '/' + CFG.economy.maxRework + '）');
}

function deliver(forced) {
  if (!result || !S.active) return;
  const e = CFG.economy, a = S.active;
  const jobType = a.jobType || 'bespoke';
  const scrap = jobType === 'bespoke' ? round2(a.feed - a.weight) : (jobType === 'repair' ? 0.25 : (jobType === 'engrave' ? 0.15 : 0.05));
  const rec = recoveryOf(scrap);
  const capLeft = Math.max(0, stockCap() - S.stock);
  const toStock = round2(Math.min(rec, capLeft));
  const sold = round2(rec - toStock);
  const soldCash = Math.round(sold * S.goldPrice * e.sellBack);
  S.stock = round2(S.stock + toStock);
  S.craftExp = (S.craftExp || 0) + (result.sum.total >= 90 ? 2 : 1);

  if (a.isShowcaseJob) {
    S.cash += soldCash;
    S.dailyLedger.orderRev += soldCash;
    S.showcase.push({
      id: 'item_' + Date.now(),
      label: a.spec.label,
      finishKey: a.spec.finish || 'mirror',
      widthScale: a.spec.widthScale || 1.0,
      weight: a.weight,
      score: result.sum.total,
      tierName: result.tier.name,
      coef: result.tier.coef
    });
    const estVal = Math.round((a.weight * S.goldPrice * 1.18 + 520 * Math.max(0.9, result.tier.coef)) * (S.staff.manager ? 1.15 : 1));
    result.delivered = {
      isShowcaseJob: true, mat: 0, labor: 0, total: 0, deposit: 0, balance: 0,
      reworkLossQty: 0, reworkLoss: 0, feed: a.feed, weight: a.weight, rec, toStock, sold, soldCash,
      repGain: 2, forced: false, coef: result.tier.coef, cashNet: soldCash - a.buyCost - a.consumables, profit: soldCash - a.buyCost - a.consumables + Math.round(toStock * S.goldPrice), estVal
    };
    S.rep = round1(S.rep + 2);
  } else {
    const coef = forced ? e.forcedAcceptCoef : result.tier.coef;
    const mat = jobType === 'bespoke' ? Math.round(a.weight * a.S) : 0;
    const labor = Math.round(a.fee * coef);
    const total = mat + labor;
    const reworkLossQty = round2(a.reworkLossQty || 0);
    const reworkLoss = Math.round(reworkLossQty * a.S);
    const balance = total - a.deposit - reworkLoss;
    S.cash += balance + soldCash;
    S.dailyLedger.orderRev += balance + soldCash;
    S.dailyLedger.ordersDone += 1;
    S.orders += 1;

    const studioBonus = 1 + (S.upgrades.studio || 0) * 0.12;
    const repGain = round1(e.baseRep * (a.repMult || 1) * coef * studioBonus * (forced ? e.forcedAcceptRepFactor : 1));
    S.rep = round1(S.rep + repGain);

    const cashNet = a.deposit + balance - a.buyCost - a.consumables + soldCash;
    const stockGainVal = Math.round(toStock * S.goldPrice);
    const profit = cashNet + stockGainVal;
    result.delivered = {
      isShowcaseJob: false, jobType, mat, labor, total, deposit: a.deposit, balance, reworkLossQty, reworkLoss,
      feed: a.feed, weight: a.weight, rec, toStock, sold, soldCash, repGain, forced, coef, cashNet, profit
    };

    S.gallery.unshift({
      day: S.day, name: a.name, tag: result.tier.name,
      weight: a.weight, score: result.sum.total, tier: result.tier.name,
      finish: a.spec.label, cashNet: profit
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
  }

  S.active = null;
  save(); mode = 'done'; sfx.chime(true); render();
}

// ================= 打烊日结与次日事件 =================
function nextDay() {
  while (S.autoJobs.length > 0) {
    const job = S.autoJobs.shift();
    finishAutoJob(job);
  }
  const rent = dailyRent();
  const wages = dailyWages();
  const fixedCost = rent + wages;
  S.cash -= fixedCost;
  let bailout = 0;
  if (S.cash < 0 && S.stock <= 1 && S.showcase.length === 0) {
    bailout = Math.abs(S.cash) + 1800;
    S.cash += bailout;
  }

  const led = S.dailyLedger;
  const grossRev = led.orderRev + led.depositIn + led.retailRev;
  const netProfit = grossRev - led.matCost - fixedCost;

  const ev = CFG.events[Math.floor(Math.random() * CFG.events.length)];
  const e = CFG.economy;
  const noise = (Math.random() * 2 - 1) * e.priceNoise;
  let nextP = S.goldPrice + e.priceRev * (e.price0 - S.goldPrice) + noise + ev.priceDelta;
  nextP = clamp(Math.round(nextP / 5) * 5, e.priceMin, e.priceMax);

  S.lastReport = {
    day: S.day,
    ordersDone: led.ordersDone,
    retailSold: led.retailSold,
    grossRev,
    matCost: led.matCost,
    rent,
    wages,
    netProfit,
    bailout,
    nextEvent: ev,
    nextPrice: nextP
  };

  S.day += 1;
  S.goldPrice = nextP;
  S.priceHist.push(S.goldPrice);
  if (S.priceHist.length > 14) S.priceHist.shift();
  S.eventId = ev.id;
  S.dailyLedger = freshLedger();
  S.customers = [];
  selectedCid = null;
  shopDrawer = null;
  ensureCustomers();
  save(); sfx.click(); render();
}

// ================= 渲染：顶栏 =================
function updateTopbar() {
  $('tDay').textContent = S.day;
  $('tCash').textContent = fmt(S.cash);
  $('tStock').textContent = fmt(S.stock, 1) + '/' + stockCap() + 'g';
  $('tCase').textContent = S.showcase.length + '/' + showcaseCap();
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
    p.innerHTML = shopHTML() + (shopDrawer ? drawerHTML() : '') + (S.lastReport ? reportModalHTML() : '') + (saveModal ? modalHTML() : '');
    hud.classList.add('hidden');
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
  const minP = Math.min(...pts, 680), maxP = Math.max(...pts, 920);
  const span = Math.max(40, maxP - minP);
  const w = 320, h = 64, pad = 6;
  const coords = pts.map((v, i) => {
    const x = pad + (i / (pts.length - 1)) * (w - pad * 2);
    const y = h - pad - ((v - minP) / span) * (h - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
  const baseY = h - pad - ((CFG.economy.price0 - minP) / span) * (h - pad * 2);
  return `
  <svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
    <line x1="${pad}" y1="${baseY.toFixed(1)}" x2="${w - pad}" y2="${baseY.toFixed(1)}" stroke="#cbd5e1" stroke-dasharray="4 3" stroke-width="1" />
    <polyline fill="none" stroke="#c78d24" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" points="${coords}" />
  </svg>`;
}

function autoJobsHTML() {
  if (!S.autoJobs.length) return '';
  return `<div class="autoBanner" id="autoBanner">
    ${S.autoJobs.map((j) => {
      const pct = clamp((j.progress / j.dur) * 100, 0, 100);
      return `<div class="autoJob">
        <span>助手精工中：<b>${j.name}</b>（${fmt(j.weight, 0)}g）</span>
        <div class="miniBar"><i style="width:${pct.toFixed(0)}%"></i></div>
      </div>`;
    }).join('')}
  </div>`;
}

function shopHTML() {
  const ev = currentEvent();
  const customers = ensureCustomers();
  const c = activeCustomer();

  let bubbleHtml = '';
  if (c) {
    const jobMeta = CFG.jobTypes[c.jobType] || CFG.jobTypes.bespoke;
    const matchShowcase = S.showcase.some((it) => it.score >= c.minScore);
    const feed = feedOf(c.weight, c.jobType);
    const costNote = c.jobType === 'bespoke'
      ? `需投料 ${fmt(feed, 1)}g（预付 50% 定金 +${fmt(Math.round(c.weight * c.S * CFG.economy.depositRate))}）`
      : (c.jobType === 'engrave' ? '自带素圈 · 免主料仅补雕花金耗 0.2g' : (c.jobType === 'repair' ? '自带受损金镯 · 补焊金料 0.5g' : '自带旧镯 · 免金料直接翻新'));
    const curPat = CFG.engravePatterns.find((p) => p.id === (c.spec && c.spec.pattern));
    const canCyclePat = c.jobType === 'engrave' || c.jobType === 'bespoke';

    bubbleHtml = `
    <div class="custBubble">
      <div class="bubbleHead">
        <div class="bubbleTitle">
          <b>${c.name}</b>
          <span class="jobPill job-${c.jobType}">${jobMeta.label} · 约${jobMeta.estSec}</span>
        </div>
        <span class="cmood">耐心 ${c.patience}/${c.maxPatience}</span>
      </div>
      <div class="bubbleLine">${c.line}</div>
      <div class="bubbleMeta">
        <span>规格 <b>${fmt(c.weight, 0)}g</b> · ${c.spec.label}</span>
        <span>要求 <b>≥${c.minScore}分</b></span>
        <span>工费 <b class="okText">${fmt(c.fee)} 币</b></span>
        ${canCyclePat ? `<button class="patternChip" data-act="cyclePattern" data-cid="${c.cid}">雕花：${curPat ? curPat.name : '素圈'} ↻</button>` : ''}
      </div>
      <div class="bubbleCost">${costNote}</div>
      <div class="bubbleActs">
        <button class="primary" data-act="startJob" data-cid="${c.cid}">立即接待（${jobMeta.estSec}）</button>
        ${S.staff.apprentice ? `<button class="accent" data-act="delegate" data-cid="${c.cid}">助手代工</button>` : ''}
        ${matchShowcase ? `<button class="okBtn" data-act="sellShow" data-cid="${c.cid}">展柜直售</button>` : ''}
        ${!c.haggled ? `<button data-act="haggle" data-cid="${c.cid}">议价</button>` : ''}
        <button class="ghostBtn" data-act="dismiss" data-cid="${c.cid}">下一位</button>
      </div>
    </div>`;
  } else {
    bubbleHtml = `
    <div class="custBubble emptyBubble">
      <div class="bubbleTitle"><b>今日门庭清闲</b></div>
      <div class="bubbleLine">排队顾客已全部接待完成，可打开「展柜备货」提前打样，或点击右下角「打烊日结」开启明日客流！</div>
      <div class="bubbleActs">
        <button class="primary" data-act="drawer" data-tab="showcase">展柜备货 (${S.showcase.length}/${showcaseCap()})</button>
        <button data-act="nextday">打烊日结 · 进入次日</button>
      </div>
    </div>`;
  }

  return `
  <div class="shopTopCluster">
    <div class="evBanner">
      <span class="evTag">${ev.title}</span>
      <span class="evDesc">${ev.tag}</span>
    </div>
    ${customers.length ? `<div class="queueBar">
      ${customers.map((item, idx) => {
        const jm = CFG.jobTypes[item.jobType] || CFG.jobTypes.bespoke;
        const isSel = c && item.cid === c.cid;
        return `<button class="qChip ${isSel ? 'active' : ''}" data-act="selectCust" data-cid="${item.cid}">
          <b>${idx + 1}. ${item.name}</b>
          <span>${jm.label}</span>
        </button>`;
      }).join('')}
    </div>` : ''}
    ${autoJobsHTML()}
  </div>

  <div class="bubbleZone">${bubbleHtml}</div>

  <div class="shopBottomBar">
    <div class="barNav">
      <button class="${shopDrawer === 'showcase' ? 'active' : ''}" data-act="drawer" data-tab="showcase">展柜备货 (${S.showcase.length}/${showcaseCap()})</button>
      <button class="${shopDrawer === 'studio' ? 'active' : ''}" data-act="drawer" data-tab="studio">团队与扩建</button>
      <button class="${shopDrawer === 'market' ? 'active' : ''}" data-act="drawer" data-tab="market">金市账本</button>
      ${S.active ? `<button class="primary" data-act="resume">继续制作</button>` : ''}
      <button class="closeDayBtn" data-act="nextday">打烊日结</button>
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
  const sup = supplier(), cap = stockCap();
  let title = '';
  let content = '';

  if (shopDrawer === 'showcase') {
    title = `玻璃展柜与现货打样 (${S.showcase.length}/${showcaseCap()})`;
    const canStock = S.showcase.length < showcaseCap();
    const capSlots = showcaseCap();
    content = `
    <div class="showcaseGrid">
      ${Array.from({ length: 3 }, (_, i) => {
        if (i >= capSlots) {
          return `<div class="scSlot locked"><b>展位 #${i + 1} · 未解锁</b><span>在「团队与扩建」升级店铺后开放</span></div>`;
        }
        const item = S.showcase[i];
        if (!item) {
          return `<div class="scSlot empty"><b>展位 #${i + 1} · 空置</b><span>可于下方选择款式直接打样入柜</span></div>`;
        }
        const estVal = Math.round((item.weight * S.goldPrice * 1.18 + 520 * Math.max(0.9, item.coef)) * (S.staff.manager ? 1.15 : 1));
        return `<div class="scSlot filled">
          <div class="scHead"><b>${item.label}</b><span class="tierTag">${item.tierName} ${fmt(item.score, 1)}分</span></div>
          <div class="scMeta">克重 ${fmt(item.weight, 1)} g · 零售约 ${fmt(estVal)} 币</div>
          <div class="cacts">
            <button class="primary" data-act="sellDirect" data-idx="${i}">现货直售 +${fmt(estVal)}</button>
            <button class="ghostBtn" data-act="meltBack" data-idx="${i}">回炉入库</button>
          </div>
        </div>`;
      }).join('')}
    </div>
    <div class="counterFooter">
      <div class="stockPrompt">
        <span>趁金价低位提前打样摆入 3D 玻璃展柜（立即进入锻造台）：</span>
        <div class="quickCraft">
          <button ${!canStock ? 'disabled' : ''} data-act="craftStock" data-style="mirror">打样·镜面款 (16g)</button>
          <button ${!canStock ? 'disabled' : ''} data-act="craftStock" data-style="satin">打样·古法拉丝 (18g)</button>
          <button ${!canStock ? 'disabled' : ''} data-act="craftStock" data-style="engraved">打样·古法雕花 (18g)</button>
          <button ${!canStock ? 'disabled' : ''} data-act="craftStock" data-style="wide">打样·宽版厚胎 (20g)</button>
        </div>
      </div>
    </div>`;
  } else if (shopDrawer === 'studio') {
    title = `团队招募与工具升级（日租 ${fmt(dailyRent())} · 日薪 ${fmt(dailyWages())}）`;
    content = `
    <div class="splitGrid">
      <div class="subCol">
        <div class="colTitle">门店团队</div>
        <div class="ulist">
          ${CFG.staff.map((st) => {
            const hired = !!S.staff[st.id];
            return `<div class="urow">
              <div class="uinfo">
                <div class="utitle"><b>${st.name}</b><span>${st.badge} · 日薪 ${st.dailyWage}</span></div>
                <div class="udesc">${st.bonus}</div>
              </div>
              ${hired
                ? `<button class="ghostBtn" data-act="fire" data-sid="${st.id}">已聘用·解约</button>`
                : `<button class="${S.cash >= st.hireCost ? 'primary' : ''}" data-act="hire" data-sid="${st.id}">签约 ${fmt(st.hireCost)}</button>`}
            </div>`;
          }).join('')}
        </div>
      </div>
      <div class="subCol">
        <div class="colTitle">空间与精工设备</div>
        <div class="ulist">
          ${CFG.upgrades.map((u) => {
            const lv = S.upgrades[u.id] || 0;
            const cur = u.levels[lv];
            const next = u.levels[lv + 1];
            return `<div class="urow">
              <div class="uinfo">
                <div class="utitle"><b>${u.name}</b><span>Lv.${lv}/${u.levels.length - 1} · ${cur.name}</span></div>
                <div class="udesc">${next ? '下级：' + next.name + '（' + next.tag + '）' : '已满级（' + cur.tag + '）'}</div>
              </div>
              ${next ? `<button class="${S.cash >= next.cost ? 'primary' : ''}" data-act="upgrade" data-uid="${u.id}">升级 ${fmt(next.cost)}</button>` : `<span class="umax">满级</span>`}
            </div>`;
          }).join('')}
        </div>
      </div>
    </div>`;
  } else {
    const buyPrice = Math.round(S.goldPrice * (1 + sup.premium));
    const sellPrice = Math.round(S.goldPrice * CFG.economy.sellBack);
    const led = S.dailyLedger;
    const estCost = led.matCost + dailyRent() + dailyWages();
    const estRev = led.orderRev + led.depositIn + led.retailRev;
    title = `金市行情与第 ${S.day} 日账本（库存 ${fmt(S.stock, 1)}/${cap}g）`;
    content = `
    <div class="splitGrid">
      <div class="subCol">
        <div class="colTitle">今日金价 ${S.goldPrice} 币/克（${sup.name}）</div>
        ${priceSparklineSVG()}
        <div class="grid2" style="margin-top:8px">
          <div class="kv"><span>采购价 (+${Math.round(sup.premium * 100)}%)</span><b>${fmt(buyPrice)} 币/g</b></div>
          <div class="kv"><span>回售回收价</span><b>${fmt(sellPrice)} 币/g</b></div>
        </div>
        <div class="cacts">
          <button class="primary" data-act="buyGold" data-amt="5">买入 5g (−${fmt(buyPrice * 5)})</button>
          <button data-act="buyGold" data-amt="10">买入 10g (−${fmt(buyPrice * 10)})</button>
          <button data-act="sellGold" data-amt="5" ${S.stock < 0.1 ? 'disabled' : ''}>卖出 5g</button>
        </div>
        <div class="note">提示：游戏内金价仅为虚拟经济参数，不代表现实金价，不构成任何投资建议。</div>
      </div>
      <div class="subCol">
        <div class="colTitle">第 ${S.day} 日实时收支 & 交付记录</div>
        <table class="tbl">
          <tr><td>今日营收（订单+零售）</td><td>+${fmt(estRev)} 币</td></tr>
          <tr><td>原料采购与耗材</td><td>−${fmt(led.matCost)} 币</td></tr>
          <tr><td>固定日结（房租 ${dailyRent()} + 薪资 ${dailyWages()}）</td><td>−${fmt(dailyRent() + dailyWages())} 币</td></tr>
          <tr class="total"><td>预计当日净利</td><td>${estRev - estCost >= 0 ? '+' : ''}${fmt(estRev - estCost)} 币</td></tr>
        </table>
        ${S.gallery.length ? `<div class="glist" style="margin-top:8px;max-height:110px">
          ${S.gallery.slice(0, 6).map((g) => `<div class="grow">
            <div><b>${g.name}</b><span>D${g.day} · ${fmt(g.weight, 0)}g</span></div>
            <div class="gright"><b>${fmt(g.score, 1)}分 ${g.tier}</b><span>${g.cashNet >= 0 ? '+' : ''}${fmt(g.cashNet)}</span></div>
          </div>`).join('')}
        </div>` : ''}
      </div>
    </div>`;
  }

  return `
  <div class="drawerMask" data-act="closeDrawer">
    <div class="drawerBox" onclick="event.stopPropagation()">
      <div class="drawerHead">
        <h3>${title}</h3>
        <button class="ghostBtn" data-act="closeDrawer">收起 ×</button>
      </div>
      <div class="drawerBody">${content}</div>
    </div>
  </div>`;
}

function reportModalHTML() {
  const r = S.lastReport;
  return `
  <div class="modalMask" data-act="closeReport">
    <div class="modalBox" onclick="event.stopPropagation()">
      <h2>第 ${r.day} 日营业日结单</h2>
      <div class="sub">已完成 ${r.ordersDone} 笔工坊订单 · ${r.retailSold} 笔展柜零售</div>
      <table class="tbl">
        <tr><td>营业总收入</td><td>+${fmt(r.grossRev)} 币</td></tr>
        <tr><td>原料与耗材支出</td><td>−${fmt(r.matCost)} 币</td></tr>
        <tr><td>门店日租</td><td>−${fmt(r.rent)} 币</td></tr>
        <tr><td>团队日薪</td><td>−${fmt(r.wages)} 币</td></tr>
        <tr class="total"><td>本日净利润</td><td>${r.netProfit >= 0 ? '+' : ''}${fmt(r.netProfit)} 币</td></tr>
        ${r.bailout > 0 ? `<tr><td>周转贴息</td><td>+${fmt(r.bailout)} 币</td></tr>` : ''}
      </table>
      <div class="nextEventBox">
        <b>第 ${r.day + 1} 日开市预告：${r.nextEvent.title}（${r.nextEvent.tag}）</b>
        <span>明日开盘金价 ${r.nextPrice} 币/克 · 虚拟金价仅供店内模拟经营</span>
      </div>
      <div class="actions"><button class="primary" data-act="closeReport">开启新的一天</button></div>
    </div>
  </div>`;
}

function modalHTML() {
  const isExp = saveModal.type === 'export';
  return `
  <div class="modalMask" data-act="closeModal">
    <div class="modalBox" onclick="event.stopPropagation()">
      <h3>${isExp ? '导出存档码' : '导入存档码'}</h3>
      <textarea id="saveCodeBox" rows="4" ${isExp ? 'readonly' : ''} placeholder="${isExp ? '' : '粘贴 JJXP3: 存档码…'}">${saveModal.code || ''}</textarea>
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
  const minReq = a.minScore || 60;
  const scrap = jobType === 'bespoke' ? round2((a.feed || 0) - (a.weight || 0)) : (jobType === 'repair' ? 0.25 : (jobType === 'engrave' ? 0.15 : 0.05));
  const recShow = recoveryOf(scrap);
  const low = !a.isShowcaseJob && sum.total < minReq;
  const canRework = low && reworks < CFG.economy.maxRework;
  const forced = low && reworks >= CFG.economy.maxRework;
  let btns = '';
  if (a.isShowcaseJob) {
    btns = `<button class="primary" data-act="deliver">摆入 3D 玻璃展柜</button>`;
  } else if (canRework) {
    btns = `<button class="primary" data-act="rework">返工「${STAGE_NAME[craft.worstStage()]}」（余 ${CFG.economy.maxRework - reworks} 次）</button>
            <button data-act="deliverForced">普通档交付（工费 ×0.90）</button>`;
  } else if (forced) {
    btns = `<button class="primary" data-act="deliverForced">按普通档交付（工费 ×0.90）</button>`;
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
  const estLabor = Math.round((a.fee || 0) * (r.tier.coef || CFG.economy.forcedAcceptCoef));

  return `
  <div class="card sideCard">
    <h2>首饰盒质检报告</h2>
    <div class="sub">${a.name || '素圈手镯'} · 左侧舞台可拖拽 360° 鉴赏成品</div>
    <div class="scoreBig">${fmt(sum.total, 1)}<small>分</small><span class="tier">${r.tier.name}${!a.isShowcaseJob && r.tier.coef ? ' · 工费 ×' + r.tier.coef.toFixed(2) : ''}</span></div>
    ${barsHtml}
    <table class="tbl">
      <tr><td>成色规格</td><td>${fmt(a.weight || 0, 1)} g · ${a.spec ? a.spec.label : ''}</td></tr>
      <tr><td>废料回库</td><td>${fmt(recShow, 2)} g（纯度 999‰）</td></tr>
      ${!a.isShowcaseJob ? `<tr><td>预计结算（工费 ${fmt(estLabor)}）</td><td>${fmt(estMat + estLabor)} 币</td></tr>` : ''}
    </table>
    <div class="actions">${btns}</div>
  </div>`;
}

function doneHTML() {
  const d = result.delivered;
  if (d.isShowcaseJob) {
    return `
    <div class="card sideCard">
      <h2>已陈列至 3D 展柜</h2>
      <div class="sub">可在店铺左侧玻璃展柜中实时查看，遇高价顾客可直接现货成交</div>
      <div class="scoreBig">${fmt(result.sum.total, 1)}<small>分</small><span class="tier">${result.tier.name}</span></div>
      <table class="tbl">
        <tr><td>废料回库</td><td>${fmt(d.toStock, 2)} g</td></tr>
        <tr><td>预估零售价值</td><td>约 ${fmt(d.estVal)} 币</td></tr>
        <tr><td>声望增长</td><td>+${d.repGain}</td></tr>
      </table>
      <div class="actions"><button class="primary" data-act="shop">回到门店前台</button></div>
    </div>`;
  }
  return `
  <div class="card sideCard">
    <h2>交付收款完成</h2>
    <div class="sub">顾客满意带走首饰盒，资金与废料已入账</div>
    <div class="scoreBig">${fmt(result.sum.total, 1)}<small>分</small><span class="tier">${result.tier.name}</span></div>
    <table class="tbl">
      <tr><td>订单结算总额</td><td>${fmt(d.total)} 币</td></tr>
      ${d.mat > 0 ? `<tr><td>其中：材料结算</td><td>+${fmt(d.mat)} 币</td></tr>` : ''}
      <tr><td>其中：工费（×${d.coef.toFixed(2)}${d.forced ? '，普通档' : ''}）</td><td>+${fmt(d.labor)} 币</td></tr>
      <tr><td>已收定金 / 本次尾款</td><td>${fmt(d.deposit)} / +${fmt(d.balance)} 币</td></tr>
      <tr><td>废料回库</td><td>${fmt(d.toStock, 2)} g${d.sold > 0 ? '（超容卖出 +' + fmt(d.soldCash) + ' 币）' : ''}</td></tr>
      <tr><td>声望增长</td><td>+${d.repGain}</td></tr>
      <tr class="total"><td>本单综合利润（含回库金）</td><td>${d.profit >= 0 ? '+' : ''}${fmt(d.profit)} 币</td></tr>
    </table>
    <div class="note">游戏内金价与盈亏均为虚拟经营模拟参数，不代表现实金价。</div>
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
  const hasEg = craft.hasEngrave();
  const bespokeTotal = hasEg ? 5 : 4;
  const patObj = CFG.engravePatterns.find((p) => p.id === (em && em.pattern));
  const patName = patObj ? patObj.name : '雕花纹样';
  let title = '', tip = '', prog = 0, vals = '', ready = false, warnTxt = '';
  let gaugeHtml = '';
  let dockHtml = '';

  if (stage === 'melt') {
    if (craft.meltPhase === 'heat') {
      title = `工序 1/${bespokeTotal} · 熔金`;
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
    title = jt === 'repair' ? '工序 1/3 · 锻打整形' : `工序 2/${bespokeTotal} · 锻打`;
    tip = '按住拖过金条连续快敲（暖铜偏厚、亮金达标）；停手半秒自动退火';
    prog = hm.progress; ready = hm.ready;
    vals = '进度 ' + Math.round(hm.progress * 100) + '% · 均匀 ' + Math.round(hm.unif * 100) + ' · 平整 ' + Math.round(hm.flat * 100);
    if (hm.hardness > 0.65) warnTxt = '加工硬化偏高，松手半秒或按住退火';
    const hmLabel = craft.showHeatmap !== false ? '厚度指引：开' : '厚度指引：关';
    dockHtml = `
      <button data-act="toggleHeat">${hmLabel}</button>
      <button data-act="annealBtn">按住退火</button>
      ${ready ? `<button class="primary" data-act="next">完成锻打 → 卷圆</button>` : ''}`;
  } else if (stage === 'bend') {
    title = jt === 'repair' ? '工序 2/3 · 卷圆焊合' : `工序 3/${bespokeTotal} · 卷圆`;
    tip = craft.bendDone ? (hasEg ? '焊口合拢闪耀，即将进入微雕台…' : '焊口合拢闪耀，即将进入抛光台…') : '沿发光圆环拖动，迅速将金条卷圆焊合';
    prog = craft.bendProgress; ready = craft.bendDone;
    vals = '卷圆 ' + Math.round(craft.bendProgress * 100) + '%';
    dockHtml = `<span class="autoNote">${craft.bendDone ? '焊合完成' : '沿圆弧快速滑动'}</span>`;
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

  setText('hudStage', title + (warnTxt ? ' · ⚠️ ' + warnTxt : ''));
  setText('hudTip', tip);
  setText('hudVals', vals + ' · 预估总分 ' + Math.round(live.total));
  const w = clamp(prog, 0, 1) * 100;
  if (hudCache.bar !== w.toFixed(1)) {
    hudCache.bar = w.toFixed(1);
    $('gBar').style.width = hudCache.bar + '%';
    $('gBar').style.background = ready ? 'var(--ok)' : 'var(--gold)';
  }
  const extra = $('hudExtra');
  if (extra && hudCache.extra !== gaugeHtml) {
    hudCache.extra = gaugeHtml;
    extra.innerHTML = gaugeHtml;
  }
}

// ================= 输入与主循环 =================
function setPointer(e) {
  pointer.cx = e.clientX; pointer.cy = e.clientY;
  const p = scene ? scene.pick(e.clientX, e.clientY, stage) : null;
  if (p) { pointer.u = p.u; pointer.v = p.v; pointer.px = p.px; pointer.py = p.py; pointer.pz = p.pz; }
  else { pointer.u = null; pointer.v = null; }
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
let lastAutoSyncT = 0;

function frame(now) {
  const rawDt = Math.min(0.25, Math.max(0.001, (now - lastT) / 1000 || 0.016));
  const dt = Math.min(0.05, rawDt);
  lastT = now;

  if (S.autoJobs.length > 0) {
    let anyFinished = false;
    for (let i = S.autoJobs.length - 1; i >= 0; i--) {
      const job = S.autoJobs[i];
      job.progress += rawDt;
      if (job.progress >= job.dur) {
        S.autoJobs.splice(i, 1);
        finishAutoJob(job);
        anyFinished = true;
      }
    }
    if (anyFinished) {
      save();
      if (mode === 'shop') render(); else updateTopbar();
    } else if (mode === 'shop' && now - lastAutoSyncT > 120) {
      lastAutoSyncT = now;
      const ab = $('autoBanner');
      if (ab) ab.outerHTML = autoJobsHTML();
    }
  }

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
    } else {
      sfx.loop('fire', false); sfx.loop('engrave', false); sfx.loop('polish', false);
    }
    const curCust = activeCustomer();
    const showDelivered = mode === 'done' && !(result && result.delivered && result.delivered.isShowcaseJob);
    const tickCust = showDelivered ? deliveredCust : curCust;
    const queueCusts = S.customers.filter((x) => !curCust || x.cid !== curCust.cid).slice(0, 3);
    scene.tick(dt, stage, mode === 'work' ? pointer : { u: null, v: null, down: false }, craft, mode, S.upgrades, {
      activeCustomer: tickCust,
      queueCustomers: queueCusts,
      custReact,
      hideCustomer: mode === 'done' && !!(result && result.delivered && result.delivered.isShowcaseJob),
      showcase: S.showcase,
      staff: S.staff,
      autoJobs: S.autoJobs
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
    setPointer(e);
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
    if (mode === 'work' && stage === 'bend' && pointer.down && pointer.px != null && !craft.bendDone) {
      const ang = Math.atan2(pointer.px, pointer.pz);
      if (bendPrevAngle != null) {
        let d = ang - bendPrevAngle;
        if (d > Math.PI) d -= Math.PI * 2; else if (d < -Math.PI) d += Math.PI * 2;
        if (Math.abs(d) < 1.2) craft.bend(d);
      }
      bendPrevAngle = ang;
    }
  });
  window.addEventListener('pointerup', () => { pointer.down = false; bendPrevAngle = null; annealHeld = false; });
  window.addEventListener('pointercancel', () => { pointer.down = false; bendPrevAngle = null; annealHeld = false; });
  stageEl.addEventListener('pointerleave', () => { if (!pointer.down) { pointer.u = null; pointer.v = null; } });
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
      shopDrawer = null; sfx.click(); render();
    } else if (act === 'selectCust') {
      selectedCid = btn.dataset.cid; sfx.click(); render();
    } else if (act === 'startJob') startCustomerJob(btn.dataset.cid);
    else if (act === 'delegate') delegateCustomer(btn.dataset.cid);
    else if (act === 'sellShow') sellShowcaseToCustomer(btn.dataset.cid);
    else if (act === 'haggle') negotiateCustomer(btn.dataset.cid);
    else if (act === 'cyclePattern') cyclePattern(btn.dataset.cid);
    else if (act === 'dismiss') dismissCustomer(btn.dataset.cid);
    else if (act === 'craftStock') startShowcaseCraft(btn.dataset.style);
    else if (act === 'sellDirect') sellShowcaseDirect(Number(btn.dataset.idx));
    else if (act === 'meltBack') meltShowcaseBack(Number(btn.dataset.idx));
    else if (act === 'hire') hireStaff(btn.dataset.sid);
    else if (act === 'fire') fireStaff(btn.dataset.sid);
    else if (act === 'resume') { mode = 'work'; shopDrawer = null; sfx.click(); render(); }
    else if (act === 'shop') { mode = 'shop'; shopDrawer = null; sfx.click(); render(); }
    else if (act === 'upgrade') buyUpgrade(btn.dataset.uid);
    else if (act === 'buyGold') tradeGold(Number(btn.dataset.amt || 0));
    else if (act === 'sellGold') tradeGold(-Number(btn.dataset.amt || 0));
    else if (act === 'next') nextStage(true);
    else if (act === 'toggleHeat') { craft.showHeatmap = !(craft.showHeatmap !== false); craft.version++; sfx.click(); updateHud(performance.now() + 200); }
    else if (act === 'rework') doRework();
    else if (act === 'deliver') deliver(false);
    else if (act === 'deliverForced') deliver(true);
    else if (act === 'nextday') nextDay();
    else if (act === 'closeReport') { S.lastReport = null; save(); sfx.click(); render(); }
    else if (act === 'sound') { sfx.toggle(); S.audio = sfx.enabled; save(); render(); }
    else if (act === 'openExport') { save(); saveModal = { type: 'export', code: 'JJXP3:' + b64enc(JSON.stringify(S)) }; render(); }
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
    else if (act === 'closeModal') { saveModal = null; render(); }
    else if (act === 'copySave') {
      const box = $('saveCodeBox');
      if (box && navigator.clipboard) {
        navigator.clipboard.writeText(box.value).then(() => toast('已复制存档码')).catch(() => { box.select(); toast('请手动全选复制'); });
      }
    } else if (act === 'doImport') {
      const box = $('saveCodeBox');
      const code = box ? box.value.trim() : '';
      if (code && (code.startsWith('JJXP1:') || code.startsWith('JJXP2:') || code.startsWith('JJXP3:'))) {
        try {
          const o = JSON.parse(b64dec(code.slice(6)));
          if (o && [1, 2, 3].includes(o.v)) {
            S = Object.assign(freshState(), o);
            S.v = 3;
            S.upgrades = Object.assign(freshUpgrades(), o.upgrades || {});
            S.staff = Object.assign(freshStaff(), o.staff || {});
            S.dailyLedger = Object.assign(freshLedger(), o.dailyLedger || {});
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
      const mod = await import('./scene3d.js?v=20261216c');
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
  ensureCustomers();
  mode = 'shop';
  render();
  requestAnimationFrame((t) => { lastT = t; frame(t); });
}

window.__jjxp = {
  get S() { return S; }, get mode() { return mode; }, get stage() { return stage; },
  get sceneMode() { return sceneMode; }, get craft() { return craft; }, get result() { return result; },
  get scene() { return scene; }, CFG, get pointer() { return pointer; },
  rework: doRework, deliver: deliver
};

boot();
