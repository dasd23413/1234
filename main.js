import { CFG } from './config.js?v=20261218n';
import { Craft } from './craft.js?v=20261218n';
import { Sfx } from './audio.js?v=20261218n';
import { createScene2D } from './fallback2d.js?v=20261218n';

const $ = (id) => document.getElementById(id);
const fmt = (n, d = 0) => Number(n || 0).toLocaleString('zh-CN', { minimumFractionDigits: d, maximumFractionDigits: d });
const round2 = (x) => Math.round(x * 100) / 100;
const round3 = (x) => Math.round(x * 1000) / 1000;
const round1 = (x) => Math.round(x * 10) / 10;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const rnd = (arr) => arr[Math.floor(Math.random() * arr.length)];
const makeUid = (p) => `${p}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
const STAGE_NAME = { melt: '熔金', hammer: '锻打', bend: '塑形', engrave: '精雕', polish: '抛光', weigh: '成品复称' };
const HANDS_STAGES = ['melt', 'hammer', 'bend', 'engrave', 'polish'];

// ================= 存档与状态 =================
const SAVE_KEY = 'aurum_save_v2';
const LEGACY_KEYS = ['jjxp_save_v4', 'jjxp_save_v3', 'jjxp_save_v2', 'jjxp_save_v1'];
const ERR_KEY = 'aurum_err_log';
// 轻量平台适配：抖音/微信小游戏容器若暴露 tt/wx 存储与震动优先走宿主，否则回落 localStorage
const hostSDK = (typeof window !== 'undefined' && (window.tt || window.wx)) || null;
const jjStorage = {
  get(k) { try { if (hostSDK && hostSDK.getStorageSync) { const v = hostSDK.getStorageSync(k); return (typeof v === 'string' && v) ? v : null; } } catch (e) {} try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) {
    let ok = false;
    try { if (hostSDK && hostSDK.setStorageSync) { hostSDK.setStorageSync(k, v); ok = true; } } catch (e) {}
    if (!ok) { try { localStorage.setItem(k, v); ok = true; } catch (e) {} }
    if (!ok) window.__jjStorageFailed = true;
  },
  remove(k) { try { if (hostSDK && hostSDK.removeStorageSync) { hostSDK.removeStorageSync(k); return; } } catch (e) {} try { localStorage.removeItem(k); } catch (e) {} }
};
const analyticsEvents = (window.__jjxpEvents = window.__jjxpEvents || []);
function track(ev, props) {
  try { analyticsEvents.push(Object.assign({ ev, at: Date.now(), day: S ? S.day : 0 }, props || {})); if (analyticsEvents.length > 150) analyticsEvents.shift(); } catch (e) {}
}
const tapSDK = (typeof window !== 'undefined' && window.tap && typeof window.tap.createRewardedVideoAd === 'function') ? window.tap : null;
let _tapRewardedAd = null;
let _tapAdPending = null;
let _tapAdShowing = false;
let _tapAdTimer = 0;
function _settleTapAd(ok) {
  if (!_tapAdPending) return;
  const done = _tapAdPending; _tapAdPending = null; _tapAdShowing = false;
  if (_tapAdTimer) { clearTimeout(_tapAdTimer); _tapAdTimer = 0; }
  done(ok);
}
function _ensureTapRewardedAd() {
  if (_tapRewardedAd || !tapSDK) return _tapRewardedAd;
  try {
    _tapRewardedAd = tapSDK.createRewardedVideoAd({ orientation: 'portrait' });
    _tapRewardedAd.onClose((res) => {
      if (res && res.isEnded) { _settleTapAd(true); }
      else { toast('观看完整视频才能获得奖励哦', 'medium'); _settleTapAd(false); }
    });
    _tapRewardedAd.onError((err) => {
      const code = Number(err && (err.errCode !== undefined ? err.errCode : err.errno));
      console.warn('TapTap 激励视频失败:', code, err && err.errMsg);
      _settleTapAd(false);
    });
  } catch (e) { console.warn('TapTap 激励视频初始化失败', e); _tapRewardedAd = null; }
  return _tapRewardedAd;
}
const platformApi = {
  name: tapSDK ? 'taptap' : ((typeof window !== 'undefined' && window.tt) ? 'douyin' : ((typeof window !== 'undefined' && window.wx) ? 'wechat' : 'web')),
  storage: jjStorage,
  adsEnabled: !!tapSDK, iapEnabled: false,
  // TapTap H5 小游戏激励视频（H5 无需 adUnitId）；普通浏览器无 tap 对象时返回 false，入口自动隐藏
  showRewardedAd: () => {
    if (!tapSDK) return Promise.resolve(false);
    const ad = _ensureTapRewardedAd();
    if (!ad) return Promise.resolve(false);
    if (_tapAdShowing && _tapAdPending) return Promise.resolve(false);
    _tapAdShowing = true;
    return new Promise((resolve) => {
      _tapAdPending = resolve;
      const fail = (err) => {
        const code = Number(err && (err.errCode !== undefined ? err.errCode : err.errno));
        console.warn('TapTap 激励视频展示失败:', code, err && err.errMsg);
        toast('暂无广告，请稍后再试', 'medium');
        _settleTapAd(false);
      };
      _tapAdTimer = setTimeout(() => { if (_tapAdPending) { toast('广告响应超时，请稍后再试', 'medium'); _settleTapAd(false); } }, 120000);
      try {
        const p = ad.show();
        if (p && typeof p.then === 'function') {
          p.catch(() => {
            if (!_tapAdPending) return;
            try {
              const lp = ad.load();
              if (lp && typeof lp.then === 'function') lp.then(() => ad.show()).catch(fail);
              else ad.show();
            } catch (e) { fail(e); }
          });
        }
      } catch (e) { fail(e); }
    });
  },
  showInterstitialAd: async () => false,
  requestPayment: async () => ({ ok: false, reason: 'not_configured' })
};
if (typeof window !== 'undefined') window.__jjxpPlatform = platformApi;
function logClientError(kind, detail) {
  try {
    const list = JSON.parse(jjStorage.get(ERR_KEY) || '[]');
    list.push({ kind, detail: String(detail || '').slice(0, 300), at: Date.now() });
    jjStorage.set(ERR_KEY, JSON.stringify(list.slice(-20)));
  } catch (e) {}
}

function freshLedger() {
  return { orderRev: 0, tradeRev: 0, scrapRev: 0, goalRev: 0, matCost: 0, penaltyOut: 0, depositIn: 0, depositOut: 0, loanOut: 0, loanIn: 0, ordersDone: 0, ordersFailed: 0, tipRev: 0 };
}
function freshScrap() { return { edge: 0.45, dust: 0.25, ash: 0.10 }; }
function randCat() { return rnd(Object.keys(CFG.categories)); }

function freshState() {
  const e = CFG.economy;
  return {
    v: 4, day: 1, goldPrice: e.price0, priceHist: [e.price0], eventId: 'steady', eventChoice: -1,
    cash: e.startCash, stock: e.startStock, avgCost: e.price0,
    scrap: freshScrap(),
    orders: 0, failedOrders: 0, ordersDoneTotal: 0,
    streak90: 0, fabBonus: false,
    audio: true,
    bankrupt: null, pendingLoanPrompt: false,
    pendingAssetPrompt: false, pendingAssetFinalize: false, pendingRent: 0, pendingAssetShort: 0,
    loan: null,
    bars: [], showcase: [], collectedCats: [], boutiqueUnlocked: false,
    hotCat: randCat(),
    dayMod: {}, dayMods: null,
    goalDone: { order: false, bar: false, haggle: false },
    combo: 0,
    night: 0,
    tutorialStep: 0,
    worksLog: [], gallery: [],
    customersDay: 0, customers: [],
    dailyLedger: freshLedger(),
    weekNet: 0, weekOrders: 0, weekBest: 0, weekBestName: '', weekPriceMin: e.price0, weekPriceMax: e.price0, weekEvents: [],
    lastEventId: '', lastReport: null, active: null, activeCraft: null
  };
}

function loadState() {
  try {
    let raw = jjStorage.get(SAVE_KEY);
    if (!raw) {
      // 旧版本存档迁移：读取可识别的资金/库存/进度字段，迁移后删除旧键
      for (const k of LEGACY_KEYS) {
        const lr = jjStorage.get(k);
        if (!lr) continue;
        try {
          const old = JSON.parse(lr);
          if (old && typeof old === 'object') {
            const st = freshState();
            ['day', 'cash', 'stock', 'avgCost', 'goldPrice', 'audio', 'bars', 'showcase', 'collectedCats', 'worksLog', 'gallery', 'ordersDoneTotal', 'orders', 'failedOrders', 'tutorialStep'].forEach((f) => { if (old[f] !== undefined) st[f] = old[f]; });
            if (old.scrap && typeof old.scrap === 'object') st.scrap = Object.assign(st.scrap, old.scrap);
            if (old.goldPrice > 0) st.priceHist = [old.goldPrice];
            for (const kk of LEGACY_KEYS) jjStorage.remove(kk);
            return st;
          }
        } catch (e) {}
      }
      for (const kk of LEGACY_KEYS) jjStorage.remove(kk);
      return freshState();
    }
    for (const k of LEGACY_KEYS) jjStorage.remove(k);
    const o = JSON.parse(raw);
    if (!o || o.v !== 4) return freshState();
    const st = Object.assign(freshState(), o);
    st.v = 4;
    st.dailyLedger = Object.assign(freshLedger(), o.dailyLedger || {});
    st.scrap = Object.assign({ edge: 0, dust: 0, ash: 0 }, o.scrap || {});
    st.goalDone = Object.assign({ order: false, bar: false, haggle: false }, o.goalDone || {});
    st.bars = Array.isArray(o.bars) ? o.bars : [];
    st.showcase = Array.isArray(o.showcase) ? o.showcase : [];
    st.collectedCats = Array.isArray(o.collectedCats) ? o.collectedCats : [];
    st.worksLog = Array.isArray(o.worksLog) ? o.worksLog : [];
    st.gallery = Array.isArray(o.gallery) ? o.gallery : [];
    st.customers = Array.isArray(o.customers) ? o.customers : [];
    // 旧存档没有保存当日顾客：重置当日标记，避免刷新后把已接待/已婉拒的顾客又刷出来
    if (!Array.isArray(o.customers) || o.customersDay !== st.day) { st.customers = []; st.customersDay = 0; }
    st.priceHist = Array.isArray(o.priceHist) && o.priceHist.length ? o.priceHist : [st.goldPrice];
    if (!CFG.categories[st.hotCat]) st.hotCat = randCat();
    if (!Number.isFinite(st.avgCost) || st.avgCost <= 0) st.avgCost = st.goldPrice;
    // 读档时若存在进行中的订单：保留工序进度，仅重新取工具，不重复收定金
    if (st.active) { st.active.toolFor = null; }
    return st;
  } catch (e) { return freshState(); }
}

let S = loadState();
let saveTimer = null;
function syncCraftSave() {
  if (S.active && craft) S.activeCraft = craft.serialize();
  else S.activeCraft = null;
}
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      syncCraftSave();
      jjStorage.set(SAVE_KEY, JSON.stringify(S));
    } catch (e) {}
  }, 400);
}
function saveNow() {
  clearTimeout(saveTimer);
  try {
    syncCraftSave();
    jjStorage.set(SAVE_KEY, JSON.stringify(S));
  } catch (e) {}
}

// ================= 工具函数 =================
function dailyRent() { return CFG.economy.dailyRentBase + Math.max(0, S.day - 1) * (CFG.economy.dailyRentStep || 0); }
function stockCap() { return CFG.economy.stockCap; }
function barSlotCap() { return CFG.economy.barSlots; }
function showcaseSlotCap() { return CFG.economy.showcaseSlots; }
function haptic(ms = 12) {
  try {
    if (hostSDK && typeof hostSDK.vibrateShort === 'function') { hostSDK.vibrateShort({ type: ms >= 25 ? 'medium' : 'light' }); return; }
    if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(ms);
  } catch (e) {}
}
function totalScrap() { const sc = S.scrap || {}; return round2((sc.edge || 0) + (sc.dust || 0) + (sc.ash || 0)); }
function goldBarCount() { return (S.bars || []).filter((b) => b.grams >= 5).length; }
function currentEvent() { return CFG.events.find((ev) => ev.id === S.eventId) || CFG.events[0]; }
function dayMod() {
  const ev = currentEvent();
  return Object.assign({ feeMul: ev.feeMod || 1, tipMod: ev.tipMod || 0, extraCust: ev.extraCust || 0, blockJob: false, recPenalty: 0, jobCap: ev.jobCap || 99, consumableMul: ev.consumableMul || 1, priceMul: 1, neutralOnly: false }, S.dayMods || {});
}
function isDayModalOpen() { return !!(S.bankrupt || S.lastReport || S.pendingLoanPrompt || S.pendingAssetPrompt || S.eventChoice === null); }
function feedOf(w, jobType = 'bespoke') {
  if (jobType === 'refurb') return 0;
  if (jobType === 'engrave') return 0.2;
  if (jobType === 'repair') return 0.5;
  return round2(w * CFG.economy.feedFactor);
}
function tierOf(total) { return CFG.tiers.find((t) => total >= t.min) || CFG.tiers[CFG.tiers.length - 1]; }
function catOf(id) { return (CFG.categories && CFG.categories[id]) || CFG.categories.bangle; }
function consumablesFor(jobType) {
  const e = CFG.economy;
  let base = jobType === 'refurb' ? 30 : (jobType === 'engrave' ? 40 : e.consumables);
  return Math.round(base * dayMod().consumableMul);
}
function calcPenalty(o) {
  const jt = o.jobType || 'bespoke';
  if (jt === 'bespoke') return Math.round(((o.weight || 0) * (o.S || S.goldPrice) + (o.fee || 0)) * CFG.economy.penaltyBespoke);
  return Math.round((o.fee || 0) * CFG.economy.penaltyService);
}
function addScrap(part) {
  if (!S.scrap) S.scrap = { edge: 0, dust: 0, ash: 0 };
  S.scrap.edge = round3((S.scrap.edge || 0) + (part.edge || 0));
  S.scrap.dust = round3((S.scrap.dust || 0) + (part.dust || 0));
  S.scrap.ash = round3((S.scrap.ash || 0) + (part.ash || 0));
}
function bookBuyQty(g, cost) {
  if (g <= 0) return;
  const oldVal = S.stock * (S.avgCost || S.goldPrice);
  S.stock = round2(S.stock + g);
  S.avgCost = S.stock > 0 ? Math.round((oldVal + cost) / S.stock) : S.goldPrice;
}
function bookUseQty(g) {
  S.stock = round2(Math.max(0, S.stock - g));
  if (S.stock <= 0.001) { S.stock = 0; S.avgCost = S.goldPrice; }
}
// 失败自制成品回炉：返还金料，保险柜满则自动铸成 5g 金条 / 1g 金豆
function returnRemeltGold(grams) {
  let left = round2(Math.max(0, grams || 0));
  const room = Math.max(0, stockCap() - S.stock);
  const toStock = round2(Math.min(left, room));
  S.stock = round2(S.stock + toStock);
  left = round2(left - toStock);
  let bars = 0, beans = 0, cashGain = 0;
  while (left >= 4.999 && S.bars.length < barSlotCap()) {
    S.bars.push({ uid: makeUid('bar'), grams: 5, kind: 'bar', cost: Math.round(5 * S.goldPrice * CFG.economy.usedBuyMult), day: S.day });
    left = round2(left - 5); bars++;
  }
  while (left >= 0.999 && S.bars.length < barSlotCap()) {
    S.bars.push({ uid: makeUid('bar'), grams: 1, kind: 'bean', cost: Math.round(S.goldPrice * CFG.economy.usedBuyMult), day: S.day });
    left = round2(left - 1); beans++;
  }
  // 金条/金豆展柜也满时，剩余黄金按今日回收价折现入账，避免超出展柜容量丢失
  if (left >= 0.999 && S.bars.length >= barSlotCap()) {
    cashGain = Math.round(left * S.goldPrice * CFG.economy.sellBack);
    S.cash += cashGain;
    if (S.dailyLedger) S.dailyLedger.tradeRev += cashGain;
    left = 0;
  }
  if (left > 0.001) {
    if (!S.scrap) S.scrap = { edge: 0, dust: 0, ash: 0 };
    S.scrap.edge = round3((S.scrap.edge || 0) + left);
  }
  return { toStock, bars, beans, cashGain, remainder: round3(left) };
}
function liquidAssets() {
  // 可变卖资产统一按今日金价计算：金料 + 金条/金豆 + 废料 + 展柜首饰（按金重）
  const scTot = totalScrap();
  const barG = (S.bars || []).reduce((a, b) => a + (b.grams || 0), 0);
  const showG = (S.showcase || []).reduce((a, j) => a + (j.grams || 0), 0);
  return Math.round(((S.stock || 0) + barG + scTot + showG) * S.goldPrice);
}
function totalAssets() { return Math.round((S.cash || 0) + liquidAssets()); }
function openAssetPromptIfNegative(finalize = false) {
  if (S.bankrupt) return true;
  if (S.cash >= 0) return false;
  if (totalAssets() < 0) {
    S.bankrupt = 'cash'; S.pendingAssetPrompt = false; S.pendingAssetFinalize = false;
    saveNow(); render(); return true;
  }
  S.pendingAssetPrompt = true; S.pendingAssetFinalize = !!finalize; S.pendingAssetShort = Math.abs(Math.round(S.cash));
  return true;
}
// 自动变卖资产筹措现金（用于现金为负、到期还贷/手动结清）：废料→金料→金条/金豆→首饰依次变现，按今日金价
function raiseCashFromAssets(need) {
  if (need <= 0) return { raised: 0, log: [] };
  const log = [];
  let raised = 0;
  const scTot = totalScrap();
  if (scTot > 0.0001 && raised < need) {
    const gain = Math.round(scTot * S.goldPrice);
    if (gain > 0) {
      S.scrap = { edge: 0, dust: 0, ash: 0 };
      S.cash += gain; S.dailyLedger.scrapRev += gain; raised += gain; log.push(`废料${fmt(scTot, 2)}g`);
    }
  }
  if (S.stock > 0 && raised < need) {
    const price = S.goldPrice;
    const needG = Math.min(S.stock, Math.ceil(((need - raised) / price) * 100) / 100);
    const gain = Math.round(needG * price);
    bookUseQty(needG);
    S.cash += gain; S.dailyLedger.tradeRev += gain; raised += gain; log.push(`金料${fmt(needG, 2)}g`);
  }
  while (S.bars.length && raised < need) {
    const b = S.bars.shift();
    const gain = Math.round((b.grams || 0) * S.goldPrice);
    S.cash += gain; S.dailyLedger.tradeRev += gain; raised += gain;
    log.push(`${fmt(b.grams, 0)}g${(b.kind === 'bean' || b.grams <= 1) ? '金豆' : '金条'}`);
  }
  while (S.showcase.length && raised < need) {
    const j = S.showcase.shift();
    const gain = Math.round((j.grams || 0) * S.goldPrice);
    S.cash += gain; S.dailyLedger.tradeRev += gain; raised += gain;
    log.push(j.name || '首饰');
  }
  return { raised, log };
}
function genWorkName(catId, patternId) {
  const w = CFG.workNames;
  const cat = catOf(catId);
  const suffix = rnd((w.suffix[catId] || [cat.name]));
  const pat = CFG.engravePatterns.find((p) => p.id === patternId);
  const prefix = pat ? pat.name.slice(0, 2) : rnd(w.prefix);
  return `${prefix}${suffix}`;
}
function tutorialTip() {
  if (S.day !== 1) return '';
  return CFG.tutorialLines[S.tutorialStep] || '';
}
function queueCustomers() { return (S.customers || []).map(hydrateCustomer); }

// ================= 运行时 =================
let scene = null, sceneMode = '3d';
let craft = new Craft(CFG);
let sfx = new Sfx();
sfx.enabled = S.audio !== false;
let mode = 'boot';          // shop | work | tools | result | done | recovery
let shopDrawer = null;      // null | market | showcase | loan | book
let selectedCid = null;
let stage = 'melt';
let reworks = 0;
let result = null;
let live = null;
let craftCid = null;
let lastHudT = 0, lastStrike = 0, weighT = 0, comboT = 0, lastBurnN = 0, lastComboShown = -1, meltAnimT = 0;
const WEIGH_DUR = 0.85;
let annealHeld = false;
let pointer = { id: null, u: null, v: null, down: false, lastX: 0, lastY: 0, downX: 0, downY: 0, trayIdx: -1, nx: 0.5, ny: 0.5, downAt: 0 };
let custReact = { seq: 0, type: null };
let toolFly = null; // 取工具飞入动画 { id, t }
let deliveredCust = null;
let rec = { stage: 'collect', method: 'refine', collected: { edge: 0, dust: 0, ash: 0 }, progress: 0, temp: 25, swirl: 0, animPhase: null, animT: 0, fee: 0, yieldG: 0, toStock: 0, barsCount: 0, leftoverG: 0, excessCash: 0, cashGain: 0, committed: false };

const FLOAT_DEDUP = new Map();
let pendingMediumMsgs = [];
let mediumFlushScheduled = false;
let lastCashShown = null;
let assetSkipDay = -1;
let cashDeltaTimer = null;

function pushFloatNotice(msg, priority = 'medium', duration = 3100) {
  const stack = $('floatStack');
  if (!stack || !msg) return;
  const now = Date.now();
  const dedupKey = `${priority}:${msg}`;
  if (now - (FLOAT_DEDUP.get(dedupKey) || 0) < 2500) return;
  FLOAT_DEDUP.set(dedupKey, now);
  for (const [k, ts] of FLOAT_DEDUP) {
    if (now - ts > 6000) FLOAT_DEDUP.delete(k);
  }
  while (stack.children.length >= 2) {
    stack.firstElementChild.remove();
  }
  const el = document.createElement('div');
  el.className = `floatNotice kind-${priority}`;
  el.textContent = msg;
  stack.appendChild(el);
  setTimeout(() => {
    el.classList.add('leaving');
    setTimeout(() => { if (el.parentNode) el.remove(); }, 240);
  }, duration);
}

function toast(msg, opts = 'low') {
  if (!msg) return;
  const priority = typeof opts === 'string' ? opts : (opts && opts.priority) || 'low';
  if (priority === 'low') return; // 普通奖励与常规操作反馈仅通过数值与画面变化体现，不弹窗打扰
  if (priority === 'high') {
    pushFloatNotice(msg, 'high', (opts && opts.duration) || 3400);
    return;
  }
  // medium 级别通知在同帧内合并，避免连续多个成就/事件同时弹出
  if (!pendingMediumMsgs.includes(msg)) pendingMediumMsgs.push(msg);
  if (!mediumFlushScheduled) {
    mediumFlushScheduled = true;
    queueMicrotask(() => {
      mediumFlushScheduled = false;
      const list = pendingMediumMsgs.splice(0);
      if (!list.length) return;
      const merged = list.length === 1 ? list[0] : list.join(' · ');
      pushFloatNotice(merged, 'medium', 3200);
    });
  }
}
function react(type) { custReact = { seq: custReact.seq + 1, type }; }

// ================= 顾客生成 =================
const TRADE_LINES = {
  used: '“家里放着的旧金饰想变现，师傅给个实在价吧。”',
  buyBar: '“听说你这儿有投资金条？给我来一根。”',
  sellBar: '“手头周转不开，这根金条你看看收不收？”',
  buyJewel: '“想挑件现成的首饰送人，展柜里哪件合适？”',
  sellJewel: '“这只旧首饰想出了，师傅帮忙估个价。”'
};
const TRADE_NAMES = { used: ['街坊阿姨', '急用钱小伙', '退休教师', '小店老板'], buyBar: ['理财青年', '稳健大叔'], sellBar: ['周转老板', '典当常客'], buyJewel: ['挑礼物的男生', '精致姐姐'], sellJewel: ['断舍离女士', '搬家小哥'] };

function normalizeSpec(spec, category) {
  const out = { ...(spec || {}), category };
  const cat = catOf(category);
  if (category === 'necklace' || (cat && cat.noEngrave)) {
    out.pattern = 'none';
    out.label = '古法素链';
  }
  return out;
}

function hydrateCustomer(c) {
  if (!c || c.kind === 'trade') return c;
  const tpl = CFG.customers.find((t) => t.id === c.archetype) || CFG.customers[0];
  const category = c.category || (c.spec && c.spec.category) || (tpl.cats && tpl.cats[0]) || 'bangle';
  const rawSpec = c.spec ? { ...tpl.spec, ...c.spec, category } : { ...tpl.spec, category };
  const spec = normalizeSpec(rawSpec, category);
  if (category === 'necklace' && rawSpec.pattern && rawSpec.pattern !== 'none') {
    c = { ...c, line: '“想要一条精致耐看的足金素链，编链要匀整顺滑，扣头牢靠。”' };
  }
  return { ...c, category, jobType: c.jobType || tpl.jobType || 'bespoke', line: c.line || tpl.line, color: c.color || tpl.color, accent: c.accent || tpl.accent, spec, hagglesLeft: c.hagglesLeft != null ? c.hagglesLeft : 3, haggleBonus: c.haggleBonus || 0 };
}

function makeJobCustomer(idx, tpl, forceCat = null) {
  const evMod = dayMod();
  const catPool = (tpl.cats && tpl.cats.length) ? tpl.cats : ['bangle'];
  const category = forceCat || rnd(catPool);
  const cat = catOf(category);
  const weights = cat.weights || [14, 16, 18, 20];
  let weight = rnd(weights);
  if (tpl.id === 'collector') weight = Math.round(weight * 1.25);
  const boutiqueMul = S.boutiqueUnlocked ? 1.03 : 1;
  const baseFee = (400 + weight * 14) * cat.feeMult * tpl.feeMult * evMod.feeMul * boutiqueMul;
  const fee = Math.round(baseFee / 10) * 10;
  return {
    cid: `c_${S.day}_${Date.now().toString(36)}_${idx}_${Math.floor(Math.random() * 99)}`,
    kind: 'job', archetype: tpl.id, category, name: tpl.name, jobType: tpl.jobType || 'bespoke',
    line: tpl.line, story: rnd(tpl.stories || ['——']), say: '',
    color: tpl.color, accent: tpl.accent,
    weight, fee, baseFee: fee, S: Math.round(S.goldPrice * CFG.economy.settleFactor),
    minScore: tpl.minScore, hagglesLeft: 3, haggleBonus: 0,
    spec: normalizeSpec({ ...tpl.spec, category }, category), day: S.day
  };
}

function makeTradeCustomer(idx, ttype) {
  const e = CFG.economy;
  const recMul = 1 - (dayMod().recPenalty || 0);
  const c = {
    cid: `t_${S.day}_${Date.now().toString(36)}_${idx}_${Math.floor(Math.random() * 99)}`,
    kind: 'trade', tradeType: ttype, name: rnd(TRADE_NAMES[ttype] || ['顾客']), line: TRADE_LINES[ttype],
    color: rnd([0x475569, 0x7c3f58, 0x2f5d62, 0x4b3f72]), accent: 0xfde68a, day: S.day,
    story: rnd(['街坊邻里，抬头不见低头见。', '听说这家店师傅手艺实在，特意过来的。', '门头不大，客人倒是不少。'])
  };
  if (ttype === 'used') {
    const grams = round2(3 + Math.random() * 27);
    c.grams = grams;
    c.unitPrice = Math.round(S.goldPrice * e.usedBuyMult * recMul);
    c.lowPrice = Math.round(S.goldPrice * e.usedLowballMult * recMul);
    c.price = Math.round(grams * c.unitPrice);
    c.lowPriceTotal = Math.round(grams * c.lowPrice);
    c.fake = Math.random() < e.usedFakeChance;
    c.checked = false;
  } else if (ttype === 'buyBar') {
    const bar = S.bars[0];
    if (!bar) return null;
    if (!bar.uid) bar.uid = makeUid('bar');
    c.barUid = bar.uid;
    c.barGrams = bar.grams;
    c.barKind = bar.kind || (bar.grams <= 1 ? 'bean' : 'bar');
    c.price = Math.round(bar.grams * S.goldPrice * e.barSellMult);
  } else if (ttype === 'sellBar') {
    c.grams = rnd([5, 10, 15]);
    c.price = Math.round(c.grams * S.goldPrice * e.barBuyMult * recMul);
  } else if (ttype === 'buyJewel') {
    const idxJ = S.showcase.findIndex((j) => j.price <= 12000);
    if (idxJ < 0) return null;
    const j = S.showcase[idxJ];
    if (!j.uid) j.uid = makeUid('jwl');
    c.jewelUid = j.uid;
    c.jewel = { ...j };
    c.price = j.price;
  } else if (ttype === 'sellJewel') {
    const cat = catOf(randCat());
    const grams = rnd(cat.weights || [6, 8, 10]);
    c.category = cat.id; c.grams = grams;
    c.val = Math.round(grams * S.goldPrice * e.usedBuyMult + 400 * (cat.feeMult || 1) * 0.5);
    c.buyPrice = Math.round(c.val * e.showBuyMult);
    c.sellPrice = Math.round(c.val * e.showSellMult);
  }
  return c;
}

function pickWeightedType(allowed) {
  const w = CFG.economy.hotCustomerWeights;
  const entries = Object.entries(w).filter(([k]) => allowed.includes(k));
  const total = entries.reduce((a, [, v]) => a + v, 0);
  let r = Math.random() * total;
  for (const [k, v] of entries) { r -= v; if (r <= 0) return k; }
  return entries[0][0];
}

function pickJobTemplate(forceId = null) {
  const pool = CFG.customers.filter((t) => {
    if (forceId) return t.id === forceId;
    if (t.id === 'collector') return S.ordersDoneTotal >= 6;
    if (t.id === 'rush_vip' || t.id === 'devout') return S.day >= 2;
    if (t.id === 'bridal') return S.day >= 3;
    return true;
  });
  return rnd(pool) || CFG.customers[0];
}

function ensureCustomers() {
  // 今天已经生成过客流（包括全部被婉拒/接待完后为空数组）就不再重新生成
  if (S.customersDay === S.day) return S.customers.map(hydrateCustomer);
  const mod = dayMod();
  const ev = currentEvent();
  // 每日客流：基础 2 位（事件可 ±1，最多 3 位），避免一天堆太多顾客
  const extra = (ev.extraCust || 0) + (mod.extraCust || 0);
  const totalCount = Math.max(1, Math.min(3, CFG.economy.dailyCustomerBase + extra));
  const usedTypes = {};
  const arr = [];
  const allowJob = !mod.blockJob;
  const tryTrade = (idx, forcedType = null) => {
    const candidates = ['used', 'buyBar', 'sellBar', 'buyJewel', 'sellJewel'].filter((t) => !usedTypes[t] && (t !== 'buyBar' || S.bars.length > 0) && (t !== 'buyJewel' || S.showcase.length > 0));
    if (!candidates.length) return null;
    const t = forcedType && candidates.includes(forcedType) ? forcedType : rnd(candidates);
    const c = makeTradeCustomer(idx, t);
    if (c) usedTypes[t] = true;
    return c;
  };

  const jobCap = Math.max(0, mod.jobCap != null ? mod.jobCap : 99);
  let jobCount = 0;
  const pushJob = (idx, forceCat = null) => {
    if (!allowJob || jobCount >= jobCap) { const tc = tryTrade(idx); if (tc) arr.push(tc); return; }
    jobCount++;
    arr.push(makeJobCustomer(idx, pickJobTemplate(), forceCat));
  };
  const allowJobFor = () => allowJob && jobCount < jobCap;

  if (S.day === 1) {
    // 首日：1 单加工 + 1 位收旧金，节奏轻松一点
    pushJob(0, 'ring');
    const tc = tryTrade(1, 'used'); if (tc) arr.push(tc);
    S.customersDay = S.day; S.customers = arr; save(); return arr.map(hydrateCustomer);
  }
  for (let i = 0; i < totalCount; i++) {
    // 精品店特权：每天首位必为加工单；其余日期/位置按权重随机（不再固定首位加工）
    if (i === 0 && S.boutiqueUnlocked && allowJobFor()) {
      pushJob(0, ev.id === 'wedding' ? 'ring' : null);
      continue;
    }
    const canJob = allowJobFor() && (S.day > 3 || jobCount < 1); // 前 3 天最多 1 单加工/天，之后放开
    const type = pickWeightedType(canJob ? ['job', 'used', 'buyBar', 'sellBar', 'buyJewel', 'sellJewel'] : ['used', 'buyBar', 'sellBar', 'buyJewel', 'sellJewel']);
    if (type === 'job' && canJob) { pushJob(i); continue; }
    let tc = null;
    if (!usedTypes[type]) tc = tryTrade(i, type);
    if (!tc) tc = tryTrade(i);
    if (tc) arr.push(tc);
    else if (allowJobFor()) pushJob(i);
  }
  if (!arr.length) pushJob(0, null);
  S.customersDay = S.day; S.customers = arr; save();
  return arr.map(hydrateCustomer);
}

function activeCustomer() {
  if (mode !== 'shop' || isDayModalOpen()) return null;
  const list = S.customersDay === S.day ? S.customers.map(hydrateCustomer) : ensureCustomers();
  if (!list.length) { selectedCid = null; return null; }
  const found = selectedCid ? list.find((c) => c.cid === selectedCid) : null;
  if (found) return found;
  selectedCid = list[0].cid;
  return list[0];
}

// ================= 议价 / 婉拒 / 雕花 =================
function haggledChance(left) { return [0.85, 0.65, 0.45][clamp(3 - left, 0, 2)]; }

function negotiateCustomer(cid) {
  const c = S.customers.find((x) => x.cid === cid);
  if (!c || c.kind === 'trade' || c.hagglesLeft <= 0) return;
  const tpl = CFG.customers.find((t) => t.id === c.archetype) || CFG.customers[0];
  const em = tpl.emotions || {};
  const chance = haggledChance(c.hagglesLeft);
  c.hagglesLeft -= 1;
  if (Math.random() < chance) {
    // 一次议价成功即封顶 +15%，不能连续成功刷三次
    c.haggleBonus = 0.15;
    c.hagglesLeft = 0;
    c.fee = Math.round(c.baseFee * (1 + c.haggleBonus) / 10) * 10;
    c.say = rnd(em.haggleOk || ['行吧。']);
    react('happy'); sfx.chime(true);
    toast(`议价成功！工费 +15%`, 'low');
    if (S.day === 3 && !S.goalDone.haggle) awardGoal('haggle');
  } else if (Math.random() < 0.20) {
    S.customers = S.customers.filter((x) => x.cid !== cid);
    selectedCid = null;
    react('annoyed'); sfx.click();
    toast(`「${c.name}」翻脸走人：${rnd(em.leave || ['不做了！'])}`, 'high');
  } else {
    c.say = rnd(em.haggleFail || ['这价格不行。']);
    react('annoyed'); sfx.click();
    toast(c.hagglesLeft > 0 ? `议价失败（还可议价 ${c.hagglesLeft} 次）` : `议价失败`, 'low');
  }
  save(); render();
}

function dismissCustomer(cid) {
  const c = S.customers.find((x) => x.cid === cid);
  if (!c) return;
  S.customers = S.customers.filter((x) => x.cid !== cid);
  selectedCid = null;
  sfx.click(); save(); render();
  toast(`已婉拒「${c.name}」`, 'low');
}

function cyclePattern(cid) {
  const c = S.customers.find((x) => x.cid === cid);
  if (!c || c.kind === 'trade' || (c.jobType !== 'engrave' && c.jobType !== 'bespoke')) return;
  if (c.category === 'necklace' || catOf(c.category).noEngrave) return;
  const ids = CFG.engravePatterns.map((p) => p.id);
  const pool = c.jobType === 'engrave' ? ids : ['none', ...ids];
  const cur = (c.spec && c.spec.pattern) || 'none';
  const nextId = pool[(pool.indexOf(cur) + 1) % pool.length];
  if (!c.spec) c.spec = {};
  c.spec.pattern = nextId;
  const patObj = CFG.engravePatterns.find((p) => p.id === nextId);
  if (nextId === 'none') c.spec.label = c.spec.finish === 'satin' ? '古法拉丝柔光' : '极简光面高定';
  else c.spec.label = c.jobType === 'engrave' ? `精雕${patObj.name}` : `${patObj.name}定制`;
  react('happy'); sfx.click(); save(); render();
  toast(patObj ? `雕花：${patObj.name}` : '已切换光面款', 'low');
}

// ================= 交易类顾客 =================
function finishTrade(cid, msg, good = true, priority = 'low') {
  const c = S.customers.find((x) => x.cid === cid);
  S.customers = S.customers.filter((x) => x.cid !== cid);
  selectedCid = null;
  if (c) deliveredCust = { cid: c.cid, color: c.color, accent: c.accent, kind: 'trade' };
  sfx.chime(good); save(); render();
  if (msg) toast(msg, priority);
}

function tradeUsed(cid, lowball) {
  const c = S.customers.find((x) => x.cid === cid);
  if (!c) return;
  const unit = (lowball ? c.lowPrice : c.unitPrice) * (c.fake && c.checked ? 0.5 : 1);
  // 未验金的掺假金：按标称克重全价付款，但只得到一半真金克重；验金确认后才按 5 折价收购
  const total = Math.round(c.grams * unit);
  if (S.cash < total) { toast(`现金不足，收购需 ${fmt(total)} 币`, 'high'); return; }
  if (lowball && Math.random() < CFG.economy.usedLowballLeave) {
    S.customers = S.customers.filter((x) => x.cid !== cid); selectedCid = null;
    react('annoyed'); sfx.click(); save(); render();
    toast(`压价太狠，${c.name} 扭头就走`, 'high');
    return;
  }
  const realG = c.fake ? round2(c.grams * 0.5) : c.grams;
  const meltLoss = CFG.economy.meltLoss || 0;
  const netG = round2(realG * (1 - meltLoss));
  S.cash -= total;
  bookBuyQty(netG, total);
  S.dailyLedger.matCost += total;
  const fakeMsg = c.fake && !c.checked ? `未验金遇掺铜，真金仅 ${fmt(realG, 2)}g，熔后净得 ${fmt(netG, 2)}g` : '';
  const normalMsg = meltLoss > 0 ? `收入旧金 ${fmt(realG, 2)}g，熔后净得 ${fmt(netG, 2)}g` : `收入旧金 ${fmt(realG, 2)}g`;
  finishTrade(cid, fakeMsg || normalMsg, !c.fake, c.fake && !c.checked ? 'high' : 'low');
}

function assayCustomer(cid) {
  const c = S.customers.find((x) => x.cid === cid);
  if (!c || c.checked || c.kind !== 'trade' || c.tradeType !== 'used') return;
  if (S.cash < CFG.economy.assayFee) { toast('现金不足，付不起验金费', 'high'); return; }
  S.cash -= CFG.economy.assayFee;
  S.dailyLedger.matCost += CFG.economy.assayFee;
  c.checked = true;
  sfx.click(); save(); render();
  toast(c.fake ? '验金发现掺假！可按 5 折收购或婉拒' : '验金结果：足金正常', c.fake ? 'high' : 'low');
}

function rejectTrade(cid) {
  const c = S.customers.find((x) => x.cid === cid);
  if (!c) return;
  S.customers = S.customers.filter((x) => x.cid !== cid); selectedCid = null;
  sfx.click(); save(); render();
  toast(`已请「${c.name}」收回东西`, 'low');
}

function tradeBuyBar(cid) {
  const c = S.customers.find((x) => x.cid === cid);
  if (!c) return;
  const bi = c.barUid ? S.bars.findIndex((b) => b.uid === c.barUid) : (S.bars.length ? 0 : -1);
  if (bi < 0) { toast(`${c.barKind === 'bean' ? '金豆' : '金条'}已不在展柜中`, 'high'); return; }
  const sold = S.bars[bi];
  S.bars.splice(bi, 1);
  S.cash += c.price;
  S.dailyLedger.tradeRev += c.price;
  finishTrade(cid, `卖出 ${fmt(sold.grams, 0)}g`, true, 'low');
}

function tradeSellBar(cid) {
  const c = S.customers.find((x) => x.cid === cid);
  if (!c) return;
  if (S.bars.length >= barSlotCap()) { toast('金条展柜已满', 'high'); return; }
  if (S.cash < c.price) { toast(`现金不足，收购需 ${fmt(c.price)} 币`, 'high'); return; }
  S.cash -= c.price;
  S.bars.push({ uid: makeUid('bar'), grams: c.grams, cost: c.price, day: S.day });
  S.dailyLedger.matCost += c.price;
  checkBoutique();
  finishTrade(cid, `收购金条 ${fmt(c.grams)}g`, true, 'low');
}

function tradeBuyJewel(cid) {
  const c = S.customers.find((x) => x.cid === cid);
  if (!c) return;
  // 兼容旧存档/旧顾客（无 uid 时按原名称和上柜日期匹配）
  const ji = c.jewelUid ? S.showcase.findIndex((j) => j.uid === c.jewelUid)
    : S.showcase.findIndex((j) => c.jewel && j.name === c.jewel.name && j.day === c.jewel.day);
  if (ji < 0) { toast('该首饰已不在展柜中', 'high'); return; }
  const j = S.showcase[ji];
  S.showcase.splice(ji, 1);
  S.cash += j.price;
  S.dailyLedger.tradeRev += j.price;
  finishTrade(cid, `卖出【${j.name}】`, true, 'low');
}

function tradeSellJewel(cid) {
  const c = S.customers.find((x) => x.cid === cid);
  if (!c) return;
  if (S.showcase.length >= showcaseSlotCap()) { toast('首饰展柜已满', 'high'); return; }
  if (S.cash < c.buyPrice) { toast(`现金不足，收购需 ${fmt(c.buyPrice)} 币`, 'high'); return; }
  const cat = catOf(c.category);
  const workName = genWorkName(cat.id);
  S.cash -= c.buyPrice;
  S.showcase.push({ uid: makeUid('jwl'), name: workName, cat: cat.id, catName: cat.name, grams: c.grams, val: c.val, price: c.sellPrice, day: S.day });
  if (!S.collectedCats.includes(cat.id)) S.collectedCats.push(cat.id);
  S.dailyLedger.matCost += c.buyPrice;
  checkBoutique();
  finishTrade(cid, `收购【${workName}】`, true, 'low');
}

function checkBoutique() {
  if (S.boutiqueUnlocked) return;
  const reqCats = CFG.economy.boutiqueCatsReq || 5;
  if (S.collectedCats.length >= reqCats && goldBarCount() >= 3) {
    S.boutiqueUnlocked = true;
    sfx.chime(true); haptic([20, 40, 30]);
    toast(`解锁「精品店」招牌！工费永久 +3%`, 'medium');
  }
}

// ================= 展柜自制备货 =================
function startShowcaseCraft(catId) {
  if (S.active) { toast('还有进行中的订单未完成，请先「继续」', 'high'); return; }
  if (S.showcase.length >= showcaseSlotCap()) { toast('首饰展柜已满，请先出清空位', 'high'); return; }
  const e = CFG.economy;
  const cat = catOf(catId);
  const weight = (cat.weights && cat.weights[1]) || 6;
  const feed = feedOf(weight, 'bespoke');
  const useStock = Math.min(S.stock, feed);
  const buyQty = round2(feed - useStock);
  const buyPrice = Math.round(S.goldPrice * (1 + e.buyPremium));
  const buyCost = Math.round(buyQty * buyPrice);
  const consumables = consumablesFor('bespoke');
  if (S.cash < buyCost + consumables) {
    toast(`资金不足：自制${cat.name}需 ${fmt(buyCost + consumables)} 币`, 'high');
    return;
  }
  S.cash -= buyCost + consumables;
  bookUseQty(useStock);
  S.dailyLedger.matCost += buyCost + consumables;

  const estFee = Math.round((400 + weight * 14) * cat.feeMult);
  S.active = {
    cid: makeUid('self'), archetype: 'collector', jobType: 'bespoke', isShowcaseCraft: true,
    category: cat.id, name: `自制备货·${cat.name}`, line: '精工自主备货，完成后上架展柜售卖。', story: '',
    color: 0xd99b26, accent: 0xfef3c7, weight, feed, fee: estFee, baseFee: estFee,
    haggleBonus: 0, S: Math.round(S.goldPrice * e.settleFactor), minScore: 64,
    spec: normalizeSpec({ finish: 'mirror', pattern: cat.defaultPattern || 'none', category: cat.id, targetReduce: CFG.hammer.TARGET_REDUCE, widthScale: 1.0, label: cat.outline === 'buddha' ? '佛像浮雕招牌现货' : (cat.outline === 'lock' ? '长命锁招牌现货' : '展柜招牌现货') }, cat.id),
    deposit: 0, buyQty, buyCost, useStock: round2(useStock), consumables, reworks: 0, reworkLossQty: 0, day: S.day, toolFor: null
  };
  craft = new Craft(CFG, { jobType: 'bespoke', category: cat.id, spec: S.active.spec });
  craft.combo = 0; craft.comboBonus = 0; craft.comboBonusGiven = false;
  craftCid = S.active.cid;
  stage = craft.stage || 'melt';
  reworks = 0; result = null; live = null; annealHeld = false; shopDrawer = null; lastBurnN = 0; lastComboShown = -1; meltAnimT = 0; weighT = 0;
  mode = HANDS_STAGES.includes(stage) ? 'tools' : 'work';
  sfx.click(); save(); render();
}

// ================= 工具间 / 开工 =================
function toolForStage(st) { return (CFG.tools[st] || {}).id || null; }
function toolName(id) { const t = Object.values(CFG.tools).find((x) => x.id === id); return t ? t.name : id; }

function pickTool(id) {
  if (mode !== 'tools' || !S.active || toolFly) return;
  const need = toolForStage(stage);
  if (id === need) {
    // 先播放 3D 工具飞入手里的动画，结束后再切到工作台
    toolFly = { id: need, t: 0 };
    react('happy'); sfx.chime(true); haptic(18);
    if (S.tutorialStep < 2 && S.day === 1) S.tutorialStep = 2;
    render();
  } else {
    sfx.click(); haptic([16, 28, 16]);
    toast(`拿错了，本工序需要【${toolName(need)}】`, 'high');
    const g = document.querySelector('.toolsGrid');
    if (g) { g.classList.remove('shake'); void g.offsetWidth; g.classList.add('shake'); }
  }
}

function startActiveJob(o) {
  if (S.active) { toast('还有进行中的订单未完成，请先「继续」', 'high'); return; }
  const e = CFG.economy;
  const jobType = o.jobType || 'bespoke';
  const feed = feedOf(o.weight, jobType);
  const useStock = Math.min(S.stock, feed);
  const buyQty = round2(feed - useStock);
  const buyPrice = Math.round(S.goldPrice * (1 + e.buyPremium));
  const buyCost = Math.round(buyQty * buyPrice);
  const consumables = consumablesFor(jobType);
  let deposit = 0;
  if (jobType === 'bespoke') deposit = Math.round(o.weight * o.S * e.depositRate);
  else if (jobType === 'repair' || jobType === 'engrave') deposit = Math.round(o.fee * 0.25);

  if (S.cash + deposit < buyCost + consumables) {
    toast(`资金不足：补料与耗材需 ${fmt(buyCost + consumables)} 币（可卖金、提纯废料或借款）`, 'high');
    return;
  }
  S.cash += deposit - buyCost - consumables;
  bookUseQty(useStock);
  S.dailyLedger.depositIn += deposit;
  S.dailyLedger.matCost += buyCost + consumables;

  const category = o.category || (o.spec && o.spec.category) || 'bangle';
  S.active = {
    cid: o.cid, archetype: o.archetype, jobType, category, name: o.name, line: o.line || '', story: o.story || '',
    color: o.color, accent: o.accent, weight: o.weight, feed, fee: o.fee, baseFee: o.baseFee || o.fee,
    haggleBonus: o.haggleBonus || 0, S: o.S, minScore: o.minScore || 72, spec: normalizeSpec(o.spec, category),
    deposit, buyQty, buyCost, useStock: round2(useStock), consumables, reworks: 0, reworkLossQty: 0, day: S.day,
    toolFor: null
  };
  const jobMeta = CFG.jobTypes[jobType] || CFG.jobTypes.bespoke;
  craft = new Craft(CFG, { jobType, category, spec: S.active.spec });
  craft.combo = 0; craft.comboBonus = 0; craft.comboBonusGiven = false;
  craftCid = S.active.cid;
  stage = craft.stage || jobMeta.startStage || 'melt';
  reworks = 0; result = null; live = null; annealHeld = false; shopDrawer = null; lastBurnN = 0; lastComboShown = -1; meltAnimT = 0; weighT = 0; lastStrike = 0; pointer.downAt = 0;
  if (S.tutorialStep < 1 && S.day === 1) S.tutorialStep = 1;
  mode = HANDS_STAGES.includes(stage) ? 'tools' : 'work';
  sfx.click(); save(); render();
}

function rebuildCraftFromActive() {
  const a = S.active;
  if (!a) return;
  const jt = a.jobType || 'bespoke';
  if (S.activeCraft) {
    craft = Craft.restore(CFG, S.activeCraft, { jobType: jt, category: a.category, spec: a.spec });
  } else {
    craft = new Craft(CFG, { jobType: jt, category: a.category, spec: a.spec });
    craft.combo = 0; craft.comboBonus = 0; craft.comboBonusGiven = false;
  }
  craftCid = a.cid;
  stage = craft.stage || (CFG.jobTypes[jt] || CFG.jobTypes.bespoke).startStage || 'melt';
  if (stage === 'engrave' && !craft.hasEngrave()) { stage = 'polish'; craft.stage = 'polish'; }
  if (stage === 'melt' && craft.meltPhase === 'done') stage = 'hammer';
  reworks = a.reworks || 0; result = null; live = null; annealHeld = false; meltAnimT = 0; weighT = 0; lastStrike = 0; pointer.downAt = 0;
  lastBurnN = craft.burnCount || 0;
  a.toolFor = null;
}

function startCustomerJob(cid) {
  const c = S.customers.find((x) => x.cid === cid);
  if (c) startActiveJob(c);
}

function setStage(next) {
  stage = next; live = null; annealHeld = false; comboT = 0; lastStrike = 0; pointer.downAt = 0; meltAnimT = 0;
  if (HANDS_STAGES.includes(next) && S.active) {
    if (S.active.toolFor === next) { mode = 'work'; render(); }
    else { S.active.toolFor = null; mode = 'tools'; render(); }
  } else { mode = 'work'; render(); }
}

// ================= 行情 =================
function tradeGold(grams) {
  const e = CFG.economy;
  const cap = stockCap();
  const buyPrice = Math.round(S.goldPrice * (1 + e.buyPremium));
  const sellPrice = Math.round(S.goldPrice * e.sellBack);
  if (grams > 0) {
    const maxAffordable = Math.floor((S.cash / buyPrice) * 100) / 100;
    const target = grams >= 999 ? Math.min(cap - S.stock, maxAffordable) : grams;
    const canBuy = round2(Math.min(target, cap - S.stock));
    if (canBuy <= 0.05) { toast(S.stock >= cap ? `保险柜已满（上限 ${cap}g）` : '现金不足以买入更多黄金', 'high'); return; }
    const cost = Math.round(canBuy * buyPrice);
    if (S.cash < cost) { toast(`资金不足，买入 ${fmt(canBuy, 1)}g 需 ${fmt(cost)} 币`, 'high'); return; }
    bookBuyQty(canBuy, cost);
    S.cash -= cost;
    S.dailyLedger.matCost += cost;
    save(); sfx.click();
    render();
  } else {
    const req = -grams >= 999 ? S.stock : -grams;
    const sellAmt = round2(Math.min(req, S.stock));
    if (sellAmt <= 0.01) { toast('保险柜暂无可卖出的金料', 'high'); return; }
    const gain = Math.round(sellAmt * sellPrice);
    const estProfit = Math.round((sellPrice - (S.avgCost || S.goldPrice)) * sellAmt);
    bookUseQty(sellAmt);
    S.cash += gain;
    S.dailyLedger.tradeRev += gain;
    save(); sfx.chime(estProfit >= 0);
    render();
  }
}

// 展柜操作
function sellBar(idx) {
  const b = S.bars[idx]; if (!b) return;
  // 直接变现走回收价(96%)，零售利润必须等买金条的顾客上门才赚得到
  const gain = Math.round(b.grams * S.goldPrice * CFG.economy.sellBack);
  S.bars.splice(idx, 1);
  S.cash += gain; S.dailyLedger.tradeRev += gain;
  sfx.chime(true);
  if (S.day === 2 && !S.goalDone.bar) awardGoal('bar');
  save(); render();
}
function meltBarToStock(idx) {
  const b = S.bars[idx]; if (!b) return;
  const meltLoss = CFG.economy.meltLoss || 0;
  const got = round2(b.grams * (1 - meltLoss));
  if (S.stock + got > stockCap() + 0.001) { toast('保险柜容量不足，熔不回这么多金料', 'high'); return; }
  S.bars.splice(idx, 1);
  bookBuyQty(got, Math.round(b.cost || b.grams * S.goldPrice));
  sfx.click(); save(); render();
  toast(meltLoss > 0 ? `已熔回 ${fmt(got, 2)}g 金料（熔炼损耗 ${Math.round(meltLoss * 100)}%）` : `已熔回 ${fmt(got, 2)}g 金料`, 'low');
}
// 回收来的旧首饰/展柜成品可熔回金料，再选品类做二次加工，形成“回收→熔炼→改款→上架”闭环
function meltShowcaseToStock(idx) {
  const j = S.showcase[idx]; if (!j) return;
  const meltLoss = CFG.economy.meltLoss || 0;
  const got = round2(j.grams * (1 - meltLoss));
  if (S.stock + got > stockCap() + 0.001) { toast('保险柜容量不足，熔不回这么多金料', 'high'); return; }
  S.showcase.splice(idx, 1);
  bookBuyQty(got, Math.round(j.val || j.grams * S.goldPrice * CFG.economy.usedBuyMult));
  sfx.click(); save(); render();
  toast(meltLoss > 0 ? `已熔回 ${fmt(got, 2)}g 金料（熔炼损耗 ${Math.round(meltLoss * 100)}%），可重新选品类改款` : `已熔回 ${fmt(got, 2)}g 金料，可重新选品类改款`, 'low');
}
function sellShowcase(idx) {
  const j = S.showcase[idx]; if (!j) return;
  const gain = Math.round(j.val * CFG.economy.showBuyMult);
  S.showcase.splice(idx, 1);
  S.cash += gain; S.dailyLedger.tradeRev += gain;
  sfx.chime(true); save(); render();
}

// ================= 磨损废料回收（1g 金豆 · 5g/10g 金条提纯） =================
function calcScrapEstimates(sc) {
  const tot = round3((sc.edge || 0) + (sc.dust || 0) + (sc.ash || 0));
  // 废料克重决定熔炼产出：满 10g 铸 10g 金条，满 5g 铸 5g 金条，余下满 1g 熔 1g 金豆
  const plan = [];
  let rem = tot;
  while (rem >= 10 - 1e-6) { plan.push(10); rem = round3(rem - 10); }
  if (rem >= 5 - 1e-6) { plan.push(5); rem = round3(rem - 5); }
  const beanN = Math.floor(rem + 1e-6);
  for (let i = 0; i < beanN; i++) plan.push(1);
  const canRefine = plan.length > 0;
  const fee = canRefine ? Math.round(CFG.scrap.refineFeeBase + tot * CFG.scrap.refineFeePerGram) : 0;
  return { tot, fee, canRefine, plan };
}

function recPlanText(plan) {
  if (!plan || !plan.length) return '无';
  const n10 = plan.filter((g) => g >= 10).length, n5 = plan.filter((g) => g === 5).length, n1 = plan.filter((g) => g <= 1).length;
  const parts = [];
  if (n10) parts.push(`${n10} 根 10g 金条`);
  if (n5) parts.push(`${n5} 根 5g 金条`);
  if (n1) parts.push(`${n1} 颗 1g 金豆`);
  return parts.join(' + ');
}

function enterRecovery() {
  const sc = S.scrap || { edge: 0, dust: 0, ash: 0 };
  const estRef = calcScrapEstimates(sc);
  // 废料先攒够 1g 才能进入提纯熔金豆；不足 1g 只能留在回收仓继续累计，不能称重换钱
  const enough = estRef.tot >= CFG.scrap.refineMinGram;
  rec = {
    stage: enough ? 'collect' : 'insufficient', method: 'refine',
    collected: { edge: (sc.edge || 0) > 0.005 ? 0 : 1, dust: (sc.dust || 0) > 0.005 ? 0 : 1, ash: (sc.ash || 0) > 0.005 ? 0 : 1 },
    progress: 0, temp: 25, swirl: 0, animPhase: null, animT: 0,
    fee: estRef.fee, plan: estRef.plan, yieldG: 0, toStock: 0, barsCount: 0, leftoverG: 0, excessCash: 0, cashGain: 0, committed: false
  };
  shopDrawer = null; mode = 'recovery'; sfx.click(); render();
}

function commitRecovery() {
  if (rec.committed) return;
  rec.method = 'refine';
  const sc = S.scrap || { edge: 0, dust: 0, ash: 0 };
  const est = calcScrapEstimates(sc);
  // 废料克重决定产出：满 10g 铸 10g 金条、满 5g 铸 5g 金条、余下满 1g 熔 1g 金豆；展柜满额自动折现，余料留仓
  const fee = est.fee;
  if (!est.canRefine) { toast(`废料满 ${CFG.scrap.refineMinGram}g 才能熔炼提纯`, 'high'); return; }
  if (S.cash < fee) { toast('现金不足，无法支付熔炼辅料费', 'high'); return; }
  const freeSlots = Math.max(0, barSlotCap() - S.bars.length);
  const allPlan = est.plan || [];
  const slotPlan = allPlan.slice(0, freeSlots);
  const overPlan = allPlan.slice(freeSlots);
  S.cash -= fee;
  S.dailyLedger.matCost += fee;
  const consumedG = round3(allPlan.reduce((a, g) => a + g, 0));
  let extraCash = 0;
  if (consumedG > 0) {
    const frac = est.tot > 0 ? Math.min(1, consumedG / est.tot) : 0;
    for (const b of CFG.scrap.bins) {
      const g = S.scrap[b.id] || 0;
      S.scrap[b.id] = round3(g * (1 - frac));
    }
    for (const g of slotPlan) S.bars.push({ uid: makeUid('bar'), grams: g, kind: g === 1 ? 'bean' : 'bar', cost: Math.round(g * S.goldPrice * CFG.economy.scrapDeductMult), day: S.day });
    for (const g of overPlan) extraCash += Math.round(g * S.goldPrice * CFG.economy.sellBack);
    if (extraCash > 0) { S.cash += extraCash; S.dailyLedger.scrapRev += extraCash; }
  }
  if (slotPlan.length > 0) checkBoutique();
  rec.fee = fee; rec.yieldG = consumedG; rec.toStock = round3(slotPlan.reduce((a, g) => a + g, 0));
  rec.barsCount = slotPlan.length; rec.plan = allPlan; rec.slotPlan = slotPlan;
  rec.leftoverG = round3(Math.max(0, est.tot - consumedG));
  rec.excessCash = extraCash; rec.cashGain = extraCash - fee; rec.committed = true;
  save();
}

function finishRecoveryToShop() {
  sfx.loop('fire', false); sfx.loop('polish', false);
  mode = 'shop'; shopDrawer = null; sfx.click(); render();
}

// ================= 加工流转 =================
function bumpCombo() {
  if (!craft || mode !== 'work') return;
  craft.combo = Math.min(3, (craft.combo || 0) + 1);
  if (craft.combo >= 3 && !craft.comboBonusGiven) {
    craft.comboBonusGiven = true; craft.comboBonus = 2;
    if (scene && scene.celebrate) scene.celebrate();
    sfx.chime(true); haptic(26);
  }
}
function resetCombo() { if (craft) { craft.combo = 0; craft.comboBonusGiven = false; craft.comboBonus = 0; } }

function nextStage(fromManual = false) {
  if (mode !== 'work' && mode !== 'tools') return;
  if (stage === 'melt') {
    if (craft.meltPhase !== 'heat') return;
    if (!craft.meltMetrics().ready) return;
    const r = craft.cast();
    if (!r.ok) return;
    sfx.click(); haptic(16);
    meltAnimT = 0.001;
    updateHud(performance.now() + 1000);
    return;
  } else if (stage === 'hammer') {
    if (fromManual && !craft.hammerMetrics().ready) return;
    setStage('bend'); return;
  } else if (stage === 'bend') {
    if (!craft.bendDone) return;
    setStage(craft.hasEngrave() ? 'engrave' : 'polish'); return;
  } else if (stage === 'engrave') {
    if (!craft.engraveMetrics().ready) return;
    setStage(craft.jobType === 'engrave' ? 'weigh' : 'polish'); return;
  } else if (stage === 'polish') {
    if (!craft.polishMetrics().ready) return;
    setStage('weigh'); return;
  } else if (stage === 'weigh') {
    if (weighT < WEIGH_DUR) return;
    toResult(); return;
  }
  sfx.click(); render();
}

function toResult() {
  const sum = craft.summary();
  const finalTotal = clamp(round1(sum.total + (craft.comboBonus || 0)), 0, 100);
  const tier = tierOf(finalTotal);
  result = { sum, finalTotal, tier, low: false };
  const minReq = (S.active && S.active.minScore) ? S.active.minScore : 72;
  result.low = finalTotal < minReq;
  mode = 'result';
  sfx.chime(!result.low);
  render();
}

function doRework() {
  const minReq = (S.active && S.active.minScore) ? S.active.minScore : 72;
  if (!result || result.finalTotal >= minReq) return;
  if (reworks >= CFG.economy.maxRework) return;
  const worst = craft.worstStage();
  craft.resetAfter(worst);
  stage = worst; reworks++; result = null; live = null; resetCombo(); lastBurnN = 0; meltAnimT = 0; weighT = 0; lastStrike = 0; pointer.downAt = 0;
  const lossQty = S.active.jobType === 'bespoke' ? round2(S.active.weight * CFG.economy.reworkLoss) : 0.08;
  if (S.active.isShowcaseCraft) {
    // 自制成品返工直接磨掉克重，避免退火/重抛损耗只扣现金不入账
    S.active.weight = round2(Math.max(0.5, S.active.weight - lossQty));
  } else {
    S.active.reworkLossQty = round2((S.active.reworkLossQty || 0) + lossQty);
  }
  S.active.reworks = reworks; S.active.toolFor = null;
  save();
  mode = HANDS_STAGES.includes(worst) ? 'tools' : 'work';
  sfx.click(); render();
  const stageLabel = worst === 'bend' ? (craft.catMeta().bendLabel || '塑形') : STAGE_NAME[worst];
  toast('返工抢救：回到「' + stageLabel + '」精修（' + reworks + '/' + CFG.economy.maxRework + '）', 'high');
  track('rework', { stage: worst, round: reworks, showcase: !!S.active.isShowcaseCraft });
}

function failOrder() {
  if (!result || !S.active) return;
  const a = S.active; const cat = catOf(a.category);
  if (a.isShowcaseCraft) {
    // 自制成品失败：整件回炉，按 remeltLoss 扣火耗后把剩余黄金返还金料库存/金条金豆
    const lossRate = CFG.economy.remeltLoss || 0.08;
    const inputG = round2(a.weight || 0);
    const returnG = round2(inputG * (1 - lossRate));
    const lossG = round2(inputG - returnG);
    const ret = returnRemeltGold(returnG);
    const totalLoss = a.buyCost + a.consumables;
    result.delivered = {
      failed: true, isShowcaseCraft: true, depositRefund: 0, penalty: 0,
      scrapPart: { edge: 0, dust: 0, ash: 0 }, cashNet: -totalLoss,
      remelt: { inputG, returnG, lossG, lossRate, ...ret }
    };
    S.active = null; S.activeCraft = null; craftCid = null;
    track('remelt', { cat: a.category, inputG, returnG, lossG, score: result.finalTotal });
    save(); mode = 'done'; sfx.click(); render();
    return;
  }
  const penalty = calcPenalty(a);
  const depositRefund = a.deposit || 0;
  S.cash -= depositRefund + penalty;
  S.dailyLedger.depositOut = (S.dailyLedger.depositOut || 0) + depositRefund;
  S.dailyLedger.penaltyOut += penalty;
  S.dailyLedger.ordersFailed += 1;
  S.failedOrders += 1; S.streak90 = 0;
  const scrapPart = craft.scrapBreakdown(a.weight, a.feed, reworks, true);
  addScrap(scrapPart);
  const totalLoss = a.buyCost + a.consumables + penalty;
  result.delivered = { failed: true, jobType: a.jobType, depositRefund, penalty, scrapPart, cashNet: -totalLoss };
  S.gallery.unshift({ day: S.day, name: `${a.name}（退单赔付）`, category: cat.id, weight: a.weight, score: result.finalTotal, tier: '不合格', finish: a.spec.label, cashNet: -totalLoss });
  if (S.gallery.length > 20) S.gallery.length = 20;
  S.customers = S.customers.filter((c) => c.cid !== a.cid);
  selectedCid = null;
  deliveredCust = { cid: a.cid, color: a.color || 0x993d3d, accent: a.accent || 0xe2e8f0, kind: 'job' };
  S.active = null; S.activeCraft = null; craftCid = null;
  if (S.cash < 0) openAssetPromptIfNegative(false);
  track('order_fail', { jobType: a.jobType, cat: a.category, score: result.finalTotal, penalty });
  save(); mode = 'done'; sfx.click(); render();
}

function awardGoal(kind) {
  const rewards = { order: 50, bar: 80, haggle: 50 };
  if (S.goalDone[kind]) return;
  S.goalDone[kind] = true;
  const r = rewards[kind] || 50;
  S.cash += r; S.dailyLedger.goalRev += r;
  sfx.chime(true);
}

function deliver() {
  if (!result || !S.active) return;
  const e = CFG.economy, a = S.active;
  const jobType = a.jobType || 'bespoke';
  const cat = catOf(a.category);
  const minReq = a.minScore || 72;
  const totalScore = result.finalTotal;
  if (totalScore < minReq) { failOrder(); return; }
  const coef = result.tier.coef || 1.0;

  if (a.isShowcaseCraft) {
    const scrapPart = craft.scrapBreakdown(a.weight, a.feed, reworks, false);
    addScrap(scrapPart);
    const workName = genWorkName(cat.id, a.spec && a.spec.pattern);
    const rawVal = Math.round(a.weight * S.goldPrice * e.usedBuyMult + (a.fee || 400) * 0.65);
    const showPrice = Math.round(rawVal * (e.showCraftMult || 1.25) * coef);
    S.showcase.push({ uid: makeUid('jwl'), name: workName, cat: cat.id, catName: cat.name, grams: a.weight, val: rawVal, price: showPrice, day: S.day, selfCrafted: true });
    if (!S.collectedCats.includes(cat.id)) S.collectedCats.push(cat.id);
    S.worksLog.unshift({ day: S.day, name: workName, cat: cat.name, catId: cat.id, score: totalScore, tier: result.tier.name });
    if (S.worksLog.length > 30) S.worksLog.length = 30;
    result.delivered = {
      failed: false, isShowcaseCraft: true, workName, showPrice, rawVal, coef, scrapPart,
      cashNet: -(a.buyCost + a.consumables), shownText: '成品已上架「我的首饰展柜」，等待顾客高价选购！'
    };
    S.active = null; S.activeCraft = null; craftCid = null;
    checkBoutique();
    track('showcase_done', { cat: cat.id, score: totalScore, price: showPrice });
    save(); mode = 'done'; sfx.chime(true); haptic(24); render();
    return;
  }

  const mod = dayMod();

  // 废料：按成品克重 1.2% 计提，按行情卖出价(96%)折价抵扣本单手工费（上限=评级后工费；超出部分补差价给顾客）
  const scrapPart = craft.scrapBreakdown(a.weight, a.feed, reworks, false);
  const scrapGrams = round3(scrapPart.edge + scrapPart.dust + scrapPart.ash);
  const scrapValue = Math.round(scrapGrams * S.goldPrice * e.scrapDeductMult);
  const ratedFee = Math.round((a.fee || 0) * coef);
  const scrapDeduct = Math.min(scrapValue, ratedFee);
  const scrapChange = Math.max(0, scrapValue - ratedFee);

  const hotTip = (a.category === S.hotCat) ? Math.round((a.baseFee || a.fee) * e.hotCatTipRate) : 0;
  let fabTip = 0;
  if (S.fabBonus) { fabTip = e.fabTip; S.fabBonus = false; }
  const modTip = Math.round((a.baseFee || a.fee) * (mod.tipMod || 0));
  const tipTotal = hotTip + fabTip + modTip;

  const mat = jobType === 'bespoke' ? Math.round(a.weight * a.S) : 0;
  const netLabor = ratedFee + tipTotal - scrapDeduct - scrapChange;
  const labor = netLabor;
  const total = mat + labor;
  const reworkLossQty = round2(a.reworkLossQty || 0);
  const reworkLoss = Math.round(reworkLossQty * a.S);
  const balance = total - a.deposit - reworkLoss;

  S.cash += balance;
  S.dailyLedger.orderRev += balance;
  S.dailyLedger.tipRev = (S.dailyLedger.tipRev || 0) + tipTotal;
  S.dailyLedger.ordersDone += 1;
  S.orders += 1; S.ordersDoneTotal += 1;
  S.weekOrders += 1;
  addScrap(scrapPart);

  // 口碑发酵
  let streakMsg = '';
  if (totalScore >= 90) {
    S.streak90 = (S.streak90 || 0) + 1;
    if (S.streak90 >= 3) {
      S.streak90 = 0; S.fabBonus = true;
      streakMsg = '连续 3 单 90+，口碑发酵！下一单小费 +80';
      toast('口碑发酵！连续 3 单 90+，下笔订单小费 +80', 'medium');
    }
  } else S.streak90 = 0;

  // 记录作品
  const workName = genWorkName(cat.id, a.spec && a.spec.pattern);
  S.worksLog.unshift({ day: S.day, name: workName, cat: cat.name, catId: cat.id, score: totalScore, tier: result.tier.name });
  if (S.worksLog.length > 30) S.worksLog.length = 30;
  const orderProfit = balance + (a.deposit || 0) - a.buyCost - a.consumables;
  if (orderProfit > S.weekBest) { S.weekBest = orderProfit; S.weekBestName = workName; }

  const shownText = (() => {
    const tpl = CFG.customers.find((t) => t.id === a.archetype) || CFG.customers[0];
    const em = tpl.emotions || {};
    return rnd(totalScore >= 90 ? (em.high || ['非常满意！']) : (em.low || ['还不错。']));
  })();

  result.delivered = {
    failed: false, jobType, mat, ratedFee, tipTotal, hotTip, fabTip, modTip, scrapGrams, scrapValue, scrapDeduct, scrapChange,
    labor, total, deposit: a.deposit, balance, reworkLossQty, reworkLoss, coef, scrapPart,
    cashNet: balance - a.buyCost - a.consumables, workName, streakMsg, shownText
  };
  track('deliver', { jobType, cat: a.category, score: totalScore, cashNet: result.delivered.cashNet });
  S.gallery.unshift({ day: S.day, name: `${a.name}·${workName}`, category: cat.id, weight: a.weight, score: totalScore, tier: result.tier.name, finish: a.spec.label, cashNet: result.delivered.cashNet });
  if (S.gallery.length > 20) S.gallery.length = 20;
  deliveredCust = { cid: a.cid, color: a.color || 0x3b5998, accent: a.accent || 0xe2e8f0, kind: 'job' };
  S.customers = S.customers.filter((c) => c.cid !== a.cid);
  selectedCid = null; S.active = null; S.activeCraft = null; craftCid = null;
  if (S.day === 1 && !S.goalDone.order) awardGoal('order');
  save(); mode = 'done'; sfx.chime(true); haptic(24); render();
}

// ================= 高利贷 =================
function loanDue(loan = S.loan) {
  if (!loan) return 0;
  const days = Math.max(1, S.day - loan.borrowDay);
  return Math.round(loan.principal * (1 + CFG.loan.dailyRate * days));
}
function loanDaysLeft(loan = S.loan) {
  if (!loan) return 0;
  return Math.max(0, loan.borrowDay + CFG.loan.days - S.day);
}
function takeLoan(amount, fromPrompt = false) {
  if (S.loan) { toast('已有一笔未结清贷款，先还清再借', 'high'); return false; }
  if (S.bankrupt) return false;
  S.cash += amount;
  S.loan = { principal: amount, borrowDay: S.day };
  S.dailyLedger.loanIn = (S.dailyLedger.loanIn || 0) + amount;
  sfx.chime(true); save();
  toast(`已借款 ${fmt(amount)} 币（${CFG.loan.days} 天内还清）`, 'medium');
  if (fromPrompt) { S.pendingLoanPrompt = false; finalizeDay(S.pendingRent || 0); }
  else render();
  return true;
}
function repayLoan() {
  if (!S.loan) return;
  const due = loanDue();
  const totalAvail = totalAssets();
  if (S.cash < due && totalAvail < due) {
    toast(`现金与资产合计 ${fmt(totalAvail)} 币，不足以结清 ${fmt(due)} 币`, 'high');
    return;
  }
  let liqLog = '';
  if (S.cash < due) {
    const res = raiseCashFromAssets(due - S.cash);
    liqLog = res.log && res.log.length ? `（已自动变卖 ${res.log.join('、')}）` : '';
  }
  if (S.cash < due) { toast(`现金与资产仍不足 ${fmt(due)} 币，无法结清`, 'high'); return; }
  S.cash -= due;
  S.dailyLedger.loanOut += due;
  S.weekNet -= (due - S.loan.principal);
  S.loan = null;
  sfx.chime(true); save(); render();
  toast(`已结清贷款${liqLog}`, 'medium');
}

// ================= 打烊日结 =================
function pickNextEvent() {
  const evs = CFG.events.filter((ev) => ev.id !== S.lastEventId && ev.id !== S.eventId);
  const pool = evs.filter((ev) => {
    const isBad = ev.kind === 'bad';
    if (S.day + 1 <= 3 && isBad) return false;
    if (dayMod().neutralOnly && isBad) return false; // 花 300 币走关系：下一日不抽负面事件
    if (S.fabBonus) return ev.kind === 'good';
    return true;
  });
  const list = pool.length ? pool : evs;
  const total = list.reduce((a, ev) => a + (ev.weight || 1), 0);
  let r = Math.random() * total;
  for (const ev of list) { r -= (ev.weight || 1); if (r <= 0) return ev; }
  return list[0];
}

function nextDay() {
  if (S.bankrupt || S.pendingLoanPrompt || S.pendingAssetPrompt || S.lastReport) return;
  if (S.active) { toast('还有进行中的订单未完成，请先「继续」交付', 'high'); return; }
  const rent = dailyRent();
  S.cash -= rent;
  S.pendingRent = rent;
  // 贷款到期：先尝试自动变卖资产结清；只有资产也不够还时才破产收店
  if (S.loan && S.day >= S.loan.borrowDay + CFG.loan.days) {
    const due = loanDue();
    let liqLog = '';
    if (S.cash < due) {
      const res = raiseCashFromAssets(due - S.cash);
      liqLog = res.log && res.log.length ? `变卖 ${res.log.join('、')}` : '';
    }
    if (S.cash >= due) {
      S.cash -= due;
      S.dailyLedger.loanOut += due;
      S.weekNet -= (due - S.loan.principal);
      S.loan = null;
      toast(liqLog ? `贷款到期：${liqLog}，自动结清 ${fmt(due)} 币` : `贷款到期：自动结清 ${fmt(due)} 币`, 'high');
    } else {
      S.loan = null; S.bankrupt = 'loan'; saveNow(); render(); return;
    }
  }
  // 现金为负：总资产 = 现金 + 金料/金条金豆/废料/展柜首饰 × 今日金价
  // 总资产 < 0 强制破产；否则提示是否变卖资产补足现金
  if (S.cash < 0) {
    if (totalAssets() < 0) { S.bankrupt = 'cash'; saveNow(); render(); return; }
    openAssetPromptIfNegative(true); saveNow(); render(); return;
  }
  // 现金为 0 且没有任何可变卖资产 → 高利贷周转提示
  if (S.cash <= 0 && liquidAssets() <= 0 && !S.loan) {
    S.pendingLoanPrompt = true; saveNow(); render(); return;
  }
  finalizeDay(rent);
}

function finalizeDay(rent) {
  const led = S.dailyLedger;
  const depositOut = led.depositOut || 0;
  const grossRev = led.orderRev + led.depositIn + led.tradeRev + led.scrapRev + (led.goalRev || 0) - depositOut;
  const netProfit = grossRev - led.matCost - led.penaltyOut - rent;
  S.weekNet += netProfit;
  const ev = pickNextEvent();
  const ne = CFG.economy;
  const noise = (Math.random() * 2 - 1) * ne.priceNoise;
  let nextP = S.goldPrice + ne.priceRev * (ne.price0 - S.goldPrice) + noise + (ev.priceDelta || 0);
  nextP = clamp(Math.round(nextP / 5) * 5, ne.priceMin, ne.priceMax);

  let weekly = null;
  if (S.day % 7 === 0) {
    const gradeDef = CFG.weeklyGrades.find((g) => S.weekNet >= g.min) || CFG.weeklyGrades[CFG.weeklyGrades.length - 1];
    weekly = { grade: gradeDef.grade, text: gradeDef.text, orders: S.weekOrders, net: Math.round(S.weekNet), best: S.weekBest, bestName: S.weekBestName, priceMin: S.weekPriceMin, priceMax: S.weekPriceMax, events: [...new Set(S.weekEvents)] };
    S.weekNet = 0; S.weekOrders = 0; S.weekBest = 0; S.weekBestName = ''; S.weekEvents = [];
    S.weekPriceMin = nextP; S.weekPriceMax = nextP;
  }

  S.lastReport = {
    day: S.day, ordersDone: led.ordersDone, ordersFailed: led.ordersFailed,
    grossRev, matCost: led.matCost, penaltyOut: led.penaltyOut, depositOut, rent, netProfit,
    loanOut: led.loanOut || 0, loanIn: led.loanIn || 0,
    tipsTotal: led.tipRev || 0, adBonus: 0, adClaimed: false,
    lowCashWarn: S.cash < 0,
    nextEventId: ev.id, weekly
  };

  S.day += 1;
  S.goldPrice = nextP;
  S.priceHist.push(S.goldPrice);
  if (S.priceHist.length > 14) S.priceHist.shift();
  S.weekPriceMin = Math.min(S.weekPriceMin, nextP);
  S.weekPriceMax = Math.max(S.weekPriceMax, nextP);
  S.weekEvents.push(ev.id);
  if (S.weekEvents.length > 8) S.weekEvents.shift();
  S.eventId = ev.id;
  S.dayMods = null;
  S.eventChoice = ev.choices ? null : -1;
  S.hotCat = randCat();
  S.night = 0;
  S.dailyLedger = freshLedger();
  S.lastEventId = ev.id;
  S.customers = []; S.customersDay = 0; selectedCid = null; shopDrawer = null;
  S.tutorialStep = 0;
  saveNow(); sfx.click(); render();
}

function chooseEvent(idx) {
  const ev = currentEvent();
  if (!ev.choices || !ev.choices[idx]) return;
  const apply = ev.choices[idx].apply || {};
  S.eventChoice = idx;
  const mod = Object.assign(dayMod(), {});
  if (apply.cash) { S.cash += apply.cash; S.dailyLedger.matCost += Math.max(0, -apply.cash); }
  if (apply.tipMod) mod.tipMod = (mod.tipMod || 0) + apply.tipMod;
  if (apply.priceMul) { S.goldPrice = Math.round(S.goldPrice * apply.priceMul / 5) * 5; if (S.priceHist.length) S.priceHist[S.priceHist.length - 1] = S.goldPrice; }
  if (apply.blockJob) mod.blockJob = true;
  if (apply.feeMul) mod.feeMul = (mod.feeMul || 1) * apply.feeMul;
  if (apply.extraCust) mod.extraCust = apply.extraCust;
  if (apply.recPenalty) mod.recPenalty = apply.recPenalty;
  if (apply.neutralOnly) mod.neutralOnly = true;
  S.dayMods = mod;
  sfx.click(); save();
  if (S.cash < 0) {
    openAssetPromptIfNegative(false);
    saveNow(); render(); return;
  }
  render();
}

function restartGame() {
  try { for (const k of [SAVE_KEY, ...LEGACY_KEYS]) jjStorage.remove(k); } catch (e) {}
  track('restart');
  S = freshState(); assetSkipDay = -1; lastCashShown = S.cash;
  craft = new Craft(CFG); craftCid = null; reworks = 0; stage = 'melt'; meltAnimT = 0;
  shopDrawer = null; selectedCid = null; result = null; mode = 'shop';
  saveNow(); render();
}

// ================= 顶栏与渲染 =================
function updateTopbar() {
  $('tDay').textContent = S.day;
  const cashEl = $('tCash');
  cashEl.textContent = fmt(S.cash);
  cashEl.style.color = S.cash < 0 ? '#dc2626' : '';
  const deltaEl = $('tCashDelta');
  if (lastCashShown === null) {
    lastCashShown = S.cash;
  } else if (S.cash !== lastCashShown) {
    const diff = Math.round(S.cash - lastCashShown);
    lastCashShown = S.cash;
    if (deltaEl && diff !== 0) {
      deltaEl.textContent = `${diff > 0 ? '+' : '−'}${fmt(Math.abs(diff))}`;
      deltaEl.className = `cashDelta ${diff > 0 ? 'pos' : 'neg'}`;
      void deltaEl.offsetWidth;
      clearTimeout(cashDeltaTimer);
      cashDeltaTimer = setTimeout(() => deltaEl.classList.add('hidden'), 1500);
    }
  }
  $('tStock').textContent = fmt(S.stock, 1) + '/' + stockCap() + 'g';
  $('tScrap').textContent = fmt(totalScrap(), 2) + 'g';
  $('tPrice').textContent = S.goldPrice;
  const sb = $('topSoundBtn');
  if (sb) { sb.textContent = sfx.enabled ? '🔊' : '🔇'; sb.title = sfx.enabled ? '关闭音效' : '开启音效'; }
}

function render() {
  updateTopbar();
  const p = $('panel');
  const hud = $('hud');
  p.style.paddingTop = '';
  hudCache.dock = ''; hudCache.extra = '';
  { const wd = $('workDock'); if (wd) wd.innerHTML = ''; const he = $('hudExtra'); if (he) { he.innerHTML = ''; he.style.display = 'none'; } }
  if (S.bankrupt) {
    p.className = 'panel shopOverlay';
    p.innerHTML = bankruptModalHTML();
    hud.classList.add('hidden'); return;
  }
  // 经营中现金一旦透支：立即弹出资产变卖/破产提示，不再拖到打烊结算才暴露
  if (mode === 'shop' && S.cash < 0 && assetSkipDay !== S.day && !S.pendingAssetPrompt && !S.lastReport && !S.pendingLoanPrompt && S.eventChoice !== null) {
    if (totalAssets() < 0) { S.bankrupt = 'cash'; saveNow(); }
    else { S.pendingAssetPrompt = true; S.pendingAssetFinalize = false; S.pendingAssetShort = Math.abs(Math.round(S.cash)); }
  }
  if (S.pendingAssetPrompt) {
    p.className = 'panel shopOverlay';
    p.innerHTML = assetPromptHTML();
    hud.classList.add('hidden'); return;
  }
  if (mode === 'shop') {
    p.className = 'panel shopOverlay';
    if (S.pendingLoanPrompt) {
      p.innerHTML = loanPromptHTML();
      hud.classList.add('hidden'); return;
    }
    if (S.lastReport) {
      p.innerHTML = reportModalHTML();
      hud.classList.add('hidden'); return;
    }
    const ev = currentEvent();
    if (ev.choices && S.eventChoice === null) {
      p.innerHTML = eventChoiceHTML(ev);
      hud.classList.add('hidden'); return;
    }
    ensureCustomers();
    p.innerHTML = shopHTML() + (shopDrawer ? drawerHTML() : '');
    hud.classList.add('hidden');
  } else if (mode === 'tools') {
    p.className = 'panel work';
    p.innerHTML = toolsHTML();
    hud.classList.add('hidden');
  } else if (mode === 'recovery') {
    p.className = 'panel work recoveryOverlay';
    p.innerHTML = recoveryHTML();
    hud.classList.remove('hidden');
    lastHudT = 0; updateRecoveryHud(performance.now() + 200); syncRecoveryTop();
  } else if (mode === 'work') {
    p.className = 'panel work';
    p.innerHTML = '';
    hud.classList.remove('hidden');
    live = null; lastHudT = 0;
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
  const coords = pts.map((v, i) => `${(pad + (i / (pts.length - 1)) * (w - pad * 2)).toFixed(1)},${(h - pad - ((v - minP) / span) * (h - pad * 2)).toFixed(1)}`).join(' ');
  const baseY = h - pad - ((CFG.economy.price0 - minP) / span) * (h - pad * 2);
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><line x1="${pad}" y1="${baseY.toFixed(1)}" x2="${w - pad}" y2="${baseY.toFixed(1)}" stroke="#cbd5e1" stroke-dasharray="4 3" stroke-width="1"/><polyline fill="none" stroke="#c78d24" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" points="${coords}"/></svg>`;
}

function jobCardHTML(c) {
  const jobMeta = CFG.jobTypes[c.jobType] || CFG.jobTypes.bespoke;
  const cat = catOf(c.category);
  const feed = feedOf(c.weight, c.jobType);
  const pen = calcPenalty(c);
  const curPat = CFG.engravePatterns.find((p) => p.id === (c.spec && c.spec.pattern));
  const canCycle = (c.jobType === 'engrave' || c.jobType === 'bespoke') && !(cat && cat.noEngrave);
  const say = c.say || c.line;
  const feedLabel = c.jobType === 'bespoke' ? `投料 ${fmt(feed, 1)}g` : (feed > 0 ? `补料 ${fmt(feed, 1)}g` : '自带金料');
  return `
  <div class="custBubble ${c.haggleBonus ? 'goldGlow' : ''}">
    <div class="bubbleHead">
      <div class="bubbleTitle"><b>${c.name}</b><span class="catPill">${cat.name}</span><span class="jobPill job-${c.jobType}">${jobMeta.label}</span></div>
      <span class="cmood ${c.haggleBonus ? 'isOk' : ''}">${c.haggleBonus ? '已议价' : (c.hagglesLeft > 0 ? `可议价 ${c.hagglesLeft}次` : '不可议价')}</span>
    </div>
    <div class="custLineBox">${say}</div>
    <div class="orderDetailBox">
      <div class="orderSpecRow">
        <span>规格 <b>${cat.name} ${fmt(c.weight, 0)}g</b> · ${c.spec.label}</span>
        ${canCycle ? `<button class="patternChip" data-act="cyclePattern" data-cid="${c.cid}">${curPat ? curPat.name : '光面'} ↻</button>` : ''}
      </div>
      <div class="orderFinanceRow">
        <div class="finCell isFee"><span>预计工费</span><b>${fmt(c.fee)} 币${c.haggleBonus ? ' +15%' : ''}</b></div>
        <div class="finCell"><span>及格要求</span><b class="dangerText">≥${c.minScore} 分</b></div>
        <div class="finCell"><span>${feedLabel}</span><b>赔付 ${fmt(pen)}</b></div>
      </div>
    </div>
    <div class="bubbleActs">
      <button class="primary" data-act="startJob" data-cid="${c.cid}">立即接待</button>
      ${c.haggleBonus ? `<button class="haggleDoneBtn" disabled>✓ 已议价 +15%</button>` : (c.hagglesLeft > 0 ? `<button class="haggleBtn" data-act="haggle" data-cid="${c.cid}">议价 +15%<span class="haggleLeftTag">${c.hagglesLeft}</span></button>` : `<button disabled>已无议价</button>`)}
      <button class="ghostBtn dismissBtn" data-act="dismiss" data-cid="${c.cid}">婉拒</button>
    </div>
  </div>`;
}

function tradeCardHTML(c) {
  const e = CFG.economy;
  const usedMult = e.usedBuyMult.toFixed(2), lowMult = e.usedLowballMult.toFixed(2);
  let title = '', finCells = '', statusHint = '', acts = '';
  if (c.tradeType === 'used') {
    title = '回收旧金';
    finCells = `
      <div class="finCell"><span>旧金克重</span><b>${fmt(c.grams, 2)} g</b></div>
      <div class="finCell isFee"><span>正常收购</span><b>${fmt(c.price)} 币</b></div>
      <div class="finCell"><span>压价(${lowMult}×)</span><b>${fmt(c.lowPriceTotal)} 币</b></div>`;
    if (c.checked) {
      statusHint = c.fake ? '<div class="tradeWarnTag">⚠ 验金掺假：仅限 5 折收购或拒绝</div>' : '<div class="tradeOkTag">✓ 验金足金正常</div>';
    }
    if (c.checked && c.fake) {
      const fakeTotal = Math.round(c.grams * 0.5 * c.unitPrice);
      acts = `<button class="primary" data-act="tradeUsed" data-cid="${c.cid}" data-low="0">5折收 ${fmt(fakeTotal)}</button><button class="ghostBtn dismissBtn" data-act="rejectTrade" data-cid="${c.cid}">拒绝</button>`;
    } else {
      acts = `<button class="primary" data-act="tradeUsed" data-cid="${c.cid}" data-low="0">按${usedMult}收 −${fmt(c.price)}</button>
        <button data-act="tradeUsed" data-cid="${c.cid}" data-low="1">压价 −${fmt(c.lowPriceTotal)}</button>
        ${!c.checked ? `<button data-act="assay" data-cid="${c.cid}">验金 −${e.assayFee}</button>` : ''}
        <button class="ghostBtn dismissBtn" data-act="rejectTrade" data-cid="${c.cid}">婉拒</button>`;
    }
  } else if (c.tradeType === 'buyBar') {
    title = '求购金条';
    const bLabel = c.barKind === 'bean' ? '金豆' : '金条';
    finCells = `
      <div class="finCell"><span>求购规格</span><b>${fmt(c.barGrams, 0)}g ${bLabel}</b></div>
      <div class="finCell isFee"><span>成交报价</span><b>+${fmt(c.price)} 币</b></div>
      <div class="finCell"><span>展柜库存</span><b>${S.bars.length} 件</b></div>`;
    acts = `<button class="primary" data-act="tradeBuyBar" data-cid="${c.cid}">卖出 +${fmt(c.price)}</button><button class="ghostBtn dismissBtn" data-act="dismiss" data-cid="${c.cid}">婉拒</button>`;
  } else if (c.tradeType === 'sellBar') {
    title = '出售金条';
    finCells = `
      <div class="finCell"><span>金条克重</span><b>${fmt(c.grams, 0)} g</b></div>
      <div class="finCell isFee"><span>回收报价</span><b>${fmt(c.price)} 币</b></div>
      <div class="finCell"><span>展柜空位</span><b>${S.bars.length}/${barSlotCap()}</b></div>`;
    acts = `<button class="primary" data-act="tradeSellBar" data-cid="${c.cid}" ${S.cash < c.price || S.bars.length >= barSlotCap() ? 'disabled' : ''}>收购 −${fmt(c.price)}</button><button class="ghostBtn dismissBtn" data-act="dismiss" data-cid="${c.cid}">婉拒</button>`;
  } else if (c.tradeType === 'buyJewel') {
    title = '选购首饰';
    finCells = `
      <div class="finCell"><span>意向作品</span><b>${c.jewel ? c.jewel.name : '—'}</b></div>
      <div class="finCell"><span>克重/品类</span><b>${c.jewel ? c.jewel.grams + 'g ' + c.jewel.catName : '—'}</b></div>
      <div class="finCell isFee"><span>展柜标价</span><b>+${fmt(c.price)} 币</b></div>`;
    acts = `<button class="primary" data-act="tradeBuyJewel" data-cid="${c.cid}">卖出 +${fmt(c.price)}</button><button class="ghostBtn dismissBtn" data-act="dismiss" data-cid="${c.cid}">婉拒</button>`;
  } else if (c.tradeType === 'sellJewel') {
    const cat = catOf(c.category);
    title = '出售首饰';
    finCells = `
      <div class="finCell"><span>旧饰规格</span><b>${cat.name} ${fmt(c.grams, 0)}g</b></div>
      <div class="finCell isFee"><span>收购价</span><b>${fmt(c.buyPrice)} 币</b></div>
      <div class="finCell"><span>预计转卖</span><b>${fmt(c.sellPrice)} 币</b></div>`;
    acts = `<button class="primary" data-act="tradeSellJewel" data-cid="${c.cid}" ${S.cash < c.buyPrice || S.showcase.length >= showcaseSlotCap() ? 'disabled' : ''}>收购 −${fmt(c.buyPrice)}</button><button class="ghostBtn dismissBtn" data-act="dismiss" data-cid="${c.cid}">婉拒</button>`;
  }
  const say = c.say || c.line;
  return `
  <div class="custBubble tradeCard">
    <div class="bubbleHead"><div class="bubbleTitle"><b>${c.name}</b><span class="catPill">${title}</span></div></div>
    <div class="custLineBox">${say}</div>
    ${statusHint}
    <div class="orderFinanceRow">${finCells}</div>
    <div class="tradeBalanceNote">当前资金 <b>${fmt(S.cash)} 币</b> · 金料 <b>${fmt(S.stock, 1)}g</b></div>
    <div class="bubbleActs">${acts}</div>
  </div>`;
}

function shopHTML() {
  const ev = currentEvent();
  const customers = S.customers.length ? S.customers.map(hydrateCustomer) : [];
  const c = activeCustomer();
  const scrapSum = totalScrap();
  const bubbleHtml = c ? (c.kind === 'trade' ? tradeCardHTML(c) : jobCardHTML(c)) : `
    <div class="custBubble emptyBubble">
      <div class="bubbleHead"><div class="bubbleTitle"><b>今日接待完毕</b></div></div>
      <div class="custLineBox">今日客流已清，可整理展柜、查看金价行情或提纯废料后打烊。</div>
      <div class="bubbleActs">
        <button class="accent" data-act="drawer" data-tab="market">行情 (${S.goldPrice}/g)</button>
        <button class="okBtn" data-act="enterRecovery">废料回收 (${fmt(scrapSum, 2)}g)</button>
        <button class="primary" data-act="nextday" ${S.active ? 'disabled title="请先完成进行中的订单"' : ''}>打烊 (−${fmt(dailyRent())})</button>
      </div>
    </div>`;
  const queueHtml = customers.length ? `<nav class="queueBar" aria-label="顾客队列">
    ${customers.map((item, idx) => {
      const isSel = c && item.cid === c.cid;
      if (item.kind === 'trade') {
        const tn = { used: '收旧金', buyBar: '买金条', sellBar: '卖金条', buyJewel: '买首饰', sellJewel: '卖首饰' }[item.tradeType] || '交易';
        return `<button class="qChip ${isSel ? 'active' : ''}" data-act="selectCust" data-cid="${item.cid}"><b>${idx + 1}. ${item.name}</b><span>${tn}</span></button>`;
      }
      const icat = catOf(item.category);
      return `<button class="qChip ${isSel ? 'active' : ''}" data-act="selectCust" data-cid="${item.cid}"><b>${idx + 1}. ${item.name}</b><span>${icat.name} · ${fmt(item.fee)}币</span></button>`;
    }).join('')}
  </nav>` : '';
  return `
  <div class="shopTopCluster">
    <div class="evBanner">
      <span class="evTag">${ev.title}</span>
      ${ev.id !== 'steady' ? `<span class="evDesc">${ev.tag}</span>` : ''}
      <span class="hotCatTag">今日流行：${catOf(S.hotCat).name} · 小费+10%</span>
      ${S.boutiqueUnlocked ? `<span class="boutiqueTag">★ 精品店 +3%</span>` : ''}
    </div>
    ${tutorialTip() ? `<div class="tutBanner">💡 ${tutorialTip()}</div>` : ''}
  </div>
  <div class="shopStageDock">
    ${queueHtml}
    <section class="bubbleZone" aria-label="当前顾客">${bubbleHtml}</section>
  </div>
  <div class="shopBottomBar">
    <nav class="barNav" aria-label="经营功能">
      <button class="${shopDrawer === 'market' ? 'active' : ''}" data-act="drawer" data-tab="market">行情 ${S.goldPrice}</button>
      <button class="${shopDrawer === 'showcase' ? 'active' : ''}" data-act="drawer" data-tab="showcase">展柜 ${S.bars.length}/${S.showcase.length}</button>
      <button class="${shopDrawer === 'loan' ? 'active' : ''}${S.loan ? ' hasLoan' : ''}" data-act="drawer" data-tab="loan">${S.loan ? `待还 ${loanDaysLeft()}天` : '借钱'}</button>
      <button class="${shopDrawer === 'book' ? 'active' : ''}" data-act="drawer" data-tab="book">收藏</button>
      <button data-act="enterRecovery">回收 ${fmt(scrapSum, 1)}g</button>
      ${S.active ? `<button class="primary" data-act="resume">继续</button>` : ''}
    </nav>
    <div class="barTools">
      <button class="closeDayBtn" data-act="nextday" ${S.active ? 'disabled title="请先完成进行中的订单"' : ''}>打烊 (−${fmt(dailyRent())})</button>
    </div>
  </div>`;
}

function drawerHTML() {
  const e = CFG.economy;
  const cap = stockCap();
  const bCap = barSlotCap();
  const sCap = showcaseSlotCap();
  const reqCats = e.boutiqueCatsReq || 5;
  const tabs = [['market', '行情'], ['showcase', '展柜'], ['loan', '借钱'], ['book', '收藏']];
  let title = '', content = '';
  if (shopDrawer === 'market') {
    const buyPrice = Math.round(S.goldPrice * (1 + e.buyPremium));
    const sellPrice = Math.round(S.goldPrice * e.sellBack);
    const floatPnl = Math.round((sellPrice - (S.avgCost || S.goldPrice)) * S.stock);
    title = `今日行情（库存 ${fmt(S.stock, 1)}/${cap}g）`;
    content = `
    <div class="subCol" style="max-width:540px;margin:0 auto">
      <div class="marketHeadRow"><div class="colTitle">基准金价 ${S.goldPrice} 币/克</div></div>
      ${priceSparklineSVG()}
      <div class="grid2" style="margin-top:8px">
        <div class="kv"><span>买入价 (+5%)</span><b>${fmt(buyPrice)} 币/g</b></div>
        <div class="kv"><span>卖出价 (96%)</span><b>${fmt(sellPrice)} 币/g</b></div>
        <div class="kv"><span>持仓均价</span><b>${S.stock > 0 ? fmt(S.avgCost) + ' 币/g' : '空仓'}</b></div>
        <div class="kv"><span>浮动盈亏</span><b class="${floatPnl >= 0 ? 'okText' : 'dangerText'}">${S.stock > 0 ? (floatPnl >= 0 ? '+' : '') + fmt(floatPnl) + ' 币' : '0 币'}</b></div>
      </div>
      <div class="tradeRows">
        <div class="cacts">
          <button class="primary" data-act="buyGold" data-amt="2">买 2g (−${fmt(buyPrice * 2)})</button>
          <button class="primary" data-act="buyGold" data-amt="5">买 5g (−${fmt(buyPrice * 5)})</button>
          <button data-act="buyGold" data-amt="10">买 10g (−${fmt(buyPrice * 10)})</button>
          <button data-act="buyGold" data-amt="999">满仓</button>
        </div>
        <div class="cacts">
          <button class="okBtn" data-act="sellGold" data-amt="2" ${S.stock < 0.1 ? 'disabled' : ''}>卖 2g (+${fmt(sellPrice * 2)})</button>
          <button class="okBtn" data-act="sellGold" data-amt="5" ${S.stock < 0.1 ? 'disabled' : ''}>卖 5g (+${fmt(sellPrice * 5)})</button>
          <button data-act="sellGold" data-amt="10" ${S.stock < 0.1 ? 'disabled' : ''}>卖 10g</button>
          <button class="ghostBtn" data-act="sellGold" data-amt="999" ${S.stock < 0.1 ? 'disabled' : ''}>清仓</button>
        </div>
      </div>
    </div>`;
  } else if (shopDrawer === 'showcase') {
    title = `3D 展柜 · 金条 ${S.bars.length}/${bCap} · 首饰 ${S.showcase.length}/${sCap}`;
    const barSlots = [];
    for (let i = 0; i < bCap; i++) {
      const b = S.bars[i];
      if (!b) barSlots.push('<div class="showSlot empty">空位</div>');
      else {
        const gain = Math.round(b.grams * S.goldPrice * e.sellBack);
        const retail = Math.round(b.grams * S.goldPrice * e.barSellMult);
        barSlots.push(`<div class="showSlot"><b><span class="barIcon ${(b.kind === 'bean' || b.grams <= 1) ? 'bean' : ''}"></span>${fmt(b.grams, 0)}g ${(b.kind === 'bean' || b.grams <= 1) ? '金豆' : '金条'}</b><span>回收 ${fmt(gain)} · 零售 ${fmt(retail)}</span><div class="acts"><button data-act="sellBar" data-idx="${i}">变现 +${fmt(gain)}</button><button data-act="meltBar" data-idx="${i}">熔回金料${CFG.economy.meltLoss ? '(-' + Math.round(CFG.economy.meltLoss * 100) + '%)' : ''}</button></div></div>`);
      }
    }
    const showSlots = [];
    for (let i = 0; i < sCap; i++) {
      const j = S.showcase[i];
      if (!j) showSlots.push('<div class="showSlot empty">空位</div>');
      else {
        const gain = Math.round(j.val * e.showBuyMult);
        const retail = Math.round(j.val * e.showSellMult);
        showSlots.push(`<div class="showSlot"><b>【${j.name}】</b><span>${j.catName} ${fmt(j.grams, 0)}g · 标价 ${fmt(j.price || retail)}</span><div class="acts"><button data-act="sellShowcase" data-idx="${i}">变现 +${fmt(gain)}</button><button data-act="meltShowcase" data-idx="${i}">熔回金料${CFG.economy.meltLoss ? '(-' + Math.round(CFG.economy.meltLoss * 100) + '%)' : ''}</button></div></div>`);
      }
    }
    const selfCraftBtns = Object.values(CFG.categories).map((c) => {
      const w = (c.weights && c.weights[1]) || 6;
      const can = !S.active && S.showcase.length < sCap;
      return `<button ${can ? '' : 'disabled'} data-act="craftShowcase" data-cat="${c.id}">${c.name} (${w}g)</button>`;
    }).join('');
    content = `
    <div class="colTitle">自制现货上架</div>
    <div class="craftShowRow">${selfCraftBtns}</div>
    <div class="colTitle" style="margin-top:12px">金条 / 金豆展柜</div>
    <div class="showGrid">${barSlots.join('')}</div>
    <div class="colTitle" style="margin-top:14px">首饰展柜（精品店进度 ${S.collectedCats.length}/${reqCats} 品类 · ${Math.min(goldBarCount(), 3)}/3 金条）</div>
    <div class="showGrid">${showSlots.join('')}</div>`;
  } else if (shopDrawer === 'loan') {
    const days = S.loan ? Math.max(1, S.day - S.loan.borrowDay) : 0;
    const line = CFG.loanSharkLines[clamp((S.loan ? loanDaysLeft() : 0), 0, CFG.loanSharkLines.length - 1)];
    title = '短期周转借款';
    const tierCards = CFG.loan.tiers.map((amt) => {
      const due7 = Math.round(amt * (1 + CFG.loan.dailyRate * CFG.loan.days));
      const daily = Math.round(due7 / CFG.loan.days);
      return `<button class="loanTier ${S.loan ? 'disabled' : ''}" data-act="takeLoan" data-amt="${amt}" ${S.loan ? 'disabled' : ''}>
        <b>借 ${fmt(amt)} 币</b><span>7 天应还 ${fmt(due7)} 币（日利 5%）</span><span>日均 ${fmt(daily)} 币</span></button>`;
    }).join('');
    content = `
    <div class="loanSharkBox">
      <div class="sharkAvatar">🕴️</div>
      <div style="font-weight:700;margin:4px 0">金链陈 · 街口借贷</div>
      <div class="storyLine" style="opacity:.85">${S.loan ? (loanDaysLeft() <= 1 ? '“明天就是最后期限了，钱准备好了吗？”' : line) : '“手头紧可找我周转，日利 5%，7 天结清。”'}</div>
    </div>
    ${S.loan ? `<div class="warnBox" style="margin-top:10px">本金 ${fmt(S.loan.principal)} 币 · 已借 ${days} 天 · 应还本息 <b>${fmt(loanDue())}</b> 币 · 剩 ${loanDaysLeft()} 天</div>
      <div class="actions" style="margin-top:10px"><button class="primary" data-act="repayLoan">一次结清 −${fmt(loanDue())}</button></div>` : `<div class="loanTiers">${tierCards}</div>`}
    <div class="note">仅限同时借一笔；借款后第 7 天打烊结算时自动扣除本息，现金不足会自动变卖资产，仍不足则收店。</div>`;
  } else {
    title = `作品收藏册（${S.worksLog.length} 件 / 累计 ${S.ordersDoneTotal} 单）`;
    const works = S.worksLog.length ? S.worksLog.map((w) => `<div class="showSlot"><b>【${w.name}】</b><span>第 ${w.day} 日 · ${w.cat} · ${w.tier} ${w.score} 分</span></div>`).join('') : '<div class="note">暂无交付作品。</div>';
    content = `
    <div class="grid2">
      <div class="kv"><span>首饰品类收集</span><b>${S.collectedCats.length}/${reqCats} 种</b></div>
      <div class="kv"><span>≥5g 金条持有</span><b>${Math.min(goldBarCount(), 3)}/3 根</b></div>
    </div>
    <div class="note" style="margin-top:6px">${S.boutiqueUnlocked ? '★ 精品店已解锁：工费永久 +3%，每日首位必为加工单。' : `集齐 ${reqCats} 种首饰与 3 根金条可解锁「精品店」（工费 +3%）。`}</div>
    <div class="colTitle" style="margin-top:12px">作品记录</div>
    <div class="showGrid">${works}</div>
    <div class="complianceFoot">适度游戏益脑，沉迷游戏伤身 · 本作为虚拟经营模拟，游戏内黄金/货币均为虚拟道具，不支持现实兑换
      <details class="legalDetails"><summary>用户协议 · 隐私政策 · 适龄提示</summary>
        <div>用户协议：本游戏为单机模拟经营体验，不提供现金交易、账号买卖或现实黄金兑换服务。<br>
        隐私政策：仅在本地设备保存游戏进度与错误日志，不主动上传个人信息或向第三方共享。<br>
        适龄提示：建议 12 周岁以上玩家体验，未成年人请在监护人陪同下合理安排游戏时间。</div>
      </details>
    </div>`;
  }
  return `
  <div class="drawerMask" data-act="closeDrawer">
    <div class="drawerBox">
      <div class="drawerHead"><h3>${title}</h3><button class="ghostBtn" data-act="closeDrawer">收起 ×</button></div>
      <div class="drawerTabs">${tabs.map(([id, label]) => `<button class="${shopDrawer === id ? 'active' : ''}" data-act="drawer" data-tab="${id}">${label}</button>`).join('')}</div>
      <div class="drawerBody">${content}</div>
    </div>
  </div>`;
}

function toolsHTML() {
  const need = toolForStage(stage);
  const needName = toolName(need);
  const list = [
    ['torch', '微火喷枪'], ['hammer', '平衡锻锤'], ['mandrel', '卷圆芯棒'], ['engravePen', '微雕电刻笔'], ['rotaryPen', '旋转抛光笔']
  ];
  return `
  <div class="toolRoomPanel">
    <div class="toolHint">3D 工具间 · 请为「${STAGE_NAME[stage] || ''}」工序取出 <b>【${needName}】</b><br><span style="font-size:12px;opacity:.85">可直接点击 3D 工具墙上的高亮工具，或点下方按钮</span></div>
    <div class="toolsGrid">
      ${list.map(([id, name]) => `<button class="toolBtn ${id === need ? 'targetTool' : ''}" data-act="pickTool" data-tool="${id}">🔧 ${name}</button>`).join('')}
    </div>
  </div>`;
}

function recoveryHTML() {
  const sc = S.scrap || { edge: 0, dust: 0, ash: 0 };
  const estRef = calcScrapEstimates(sc);
  const mLabel = '高频熔炼提纯';
  const step1Done = rec.stage === 'smelt' || rec.stage === 'recover';
  const step2Done = rec.stage === 'recover';
  let doneCard = '';
  if (rec.stage === 'recover') {
    doneCard = `
    <div class="recDoneWrap"><div class="card sideCard recDoneCard">
      <h2>熔炼提纯完成</h2>
      <div class="sub">999 金豆/金条已熔好并摆入「我的展柜」，可出售或熔回金料</div>
      <table class="tbl">
        ${rec.fee > 0 ? `<tr><td>熔炼辅料费</td><td>−${fmt(rec.fee)} 币</td></tr>` : ''}
        <tr><td>消耗废料</td><td>${fmt(rec.yieldG, 2)} g</td></tr>
        <tr><td>熔炼产出</td><td class="okText">${recPlanText(rec.slotPlan || rec.plan || [])}</td></tr>
        <tr><td>余料留仓累计</td><td>${fmt(rec.leftoverG, 2)} g</td></tr>
        ${rec.excessCash > 0 ? `<tr><td>展柜满额自动折现</td><td class="okText">+${fmt(rec.excessCash)} 币</td></tr>` : ''}
        <tr class="total"><td>金条展柜</td><td>${S.bars.length}/${barSlotCap()} 格</td></tr>
      </table>
      <div class="actions"><button class="primary" data-act="finishRecovery">确认回收并回门店前台</button></div>
    </div></div>`;
  }
  const showBar = rec.stage === 'collect' || rec.stage === 'smelt';
  return `
  <div class="recTopOverlay">
    <div class="recStepBar">
      <span class="recStep ${rec.stage === 'collect' ? 'active' : (step1Done ? 'done' : '')}">① 收取残渣边角料</span>
      <span class="recStep ${rec.stage === 'smelt' ? 'active' : (step2Done ? 'done' : '')}">② ${mLabel}</span>
      <span class="recStep ${rec.stage === 'recover' ? 'active' : ''}">③ 回收入柜</span>
      <button class="ghostBtn recExitBtn" data-act="finishRecovery">返回门店 ×</button>
    </div>
    ${showBar ? `<div class="recMethodBar">
      <span class="recBinTag">边角 ${fmt(sc.edge, 2)}g · 金粉 ${fmt(sc.dust, 2)}g · 灰渣 ${fmt(sc.ash, 2)}g（合计 ${fmt(estRef.tot, 2)}g）</span>
      <div class="recMethodBtns">
        <button class="active" disabled>${estRef.canRefine ? `熔炼提纯（${recPlanText(estRef.plan)} · −${fmt(estRef.fee)}币）` : `满${CFG.scrap.refineMinGram}g可熔（差${fmt(Math.max(0, CFG.scrap.refineMinGram - estRef.tot), 2)}g）`}</button>
      </div>
    </div>` : ''}
  </div>
  ${doneCard}`;
}

function reportModalHTML() {
  const r = S.lastReport;
  const w = r.weekly;
  const tipsTotal = Math.max(0, Math.round(r.tipsTotal || 0));
  const canAdTip = platformApi.adsEnabled && tipsTotal > 0 && !r.adClaimed;
  return `
  <div class="modalMask" data-act="closeReport">
    <div class="modalBox">
      <h2>第 ${r.day} 日营业日结单</h2>
      <div class="sub">成交 ${r.ordersDone} 单 · 退单违约 ${r.ordersFailed} 单</div>
      <table class="tbl">
        <tr><td colspan="2"><b>营收</b></td></tr>
        <tr><td>营业及交易总入账</td><td>+${fmt(r.grossRev)} 币</td></tr>
        ${r.adBonus > 0 ? `<tr><td>广告奖励 · 今日小费翻倍</td><td class="okText">+${fmt(r.adBonus)} 币</td></tr>` : ''}
        <tr><td colspan="2"><b>成本</b></td></tr>
        <tr><td>购金与辅材支出</td><td>−${fmt(r.matCost)} 币</td></tr>
        ${r.depositOut > 0 ? `<tr><td>退还定金</td><td class="dangerText">−${fmt(r.depositOut)} 币</td></tr>` : ''}
        ${r.penaltyOut > 0 ? `<tr><td>失败违约赔付</td><td class="dangerText">−${fmt(r.penaltyOut)} 币</td></tr>` : ''}
        <tr><td>固定门店日租</td><td>−${fmt(r.rent)} 币</td></tr>
        ${r.loanOut > 0 ? `<tr><td>归还高利贷本息</td><td>−${fmt(r.loanOut)} 币</td></tr>` : ''}
        <tr class="total"><td>本日净现金流</td><td>${r.netProfit >= 0 ? '+' : ''}${fmt(r.netProfit)} 币</td></tr>
      </table>
      ${tipsTotal > 0 ? `<div class="adBonusBox">
        <div class="adBonusTitle">今日小费合计 <b>${fmt(tipsTotal)} 币</b></div>
        ${canAdTip
          ? `<div class="adBonusSub">观看一段激励视频，今日小费再领一倍（+${fmt(tipsTotal)} 币，每日限一次）</div>
             <button class="adBonusBtn" data-act="adDoubleTips" type="button">▶ 看视频 · 今日小费翻倍</button>`
          : (r.adClaimed ? `<div class="adBonusSub okText">已领取广告翻倍小费 +${fmt(r.adBonus)} 币</div>` : '')}
      </div>` : ''}
      ${r.lowCashWarn ? `<div class="warnBox">⚠️ 当前现金为负（${fmt(S.cash)} 币），请尽快卖出囤金、金条或提纯变现，或找高利贷商人周转！</div>` : ''}
      ${w ? `<div class="weeklyBox"><div class="weeklyGrade">本周评级 ${w.grade}</div><div>${w.text}</div><div class="note">7 日成交 ${w.orders} 单 · 净现金流 ${fmt(w.net)} 币 · 最赚一单：${w.bestName || '—'}（+${fmt(w.best)}）· 金价区间 ${fmt(w.priceMin)}–${fmt(w.priceMax)}</div></div>` : ''}
      <div class="actions"><button class="primary" data-act="closeReport">开启新的一天</button></div>
    </div>
  </div>`;
}

async function grantAdDoubleTips(btn) {
  const r = S.lastReport;
  if (!r || r.adClaimed || !platformApi.adsEnabled) return;
  const tipsTotal = Math.max(0, Math.round(r.tipsTotal || 0));
  if (tipsTotal <= 0) return;
  const oldText = btn ? btn.textContent : '';
  if (btn) { btn.disabled = true; btn.textContent = '广告加载中…'; }
  let ok = false;
  try { ok = await platformApi.showRewardedAd(); } catch (e) { ok = false; }
  const cur = S.lastReport;
  if (!ok || !cur || cur !== r || cur.adClaimed) {
    if (btn && document.body.contains(btn) && S.lastReport === r) { btn.disabled = false; btn.textContent = oldText || '▶ 看视频 · 今日小费翻倍'; }
    return;
  }
  const bonus = Math.round(tipsTotal * ((CFG.economy.rewardedAdTipMul || 2) - 1));
  cur.adClaimed = true;
  cur.adBonus = bonus;
  cur.grossRev += bonus;
  cur.netProfit += bonus;
  S.weekNet += bonus;
  S.cash += bonus;
  saveNow();
  sfx.chime(true);
  toast(`已领取今日小费翻倍 +${fmt(bonus)} 币`, 'medium');
  track('ad_rewarded', { placement: 'day_report_tip_double', bonus });
  render();
}

function bankruptModalHTML() {
  const isLoan = S.bankrupt === 'loan';
  return `
  <div class="modalMask">
    <div class="modalBox">
      <h2>${isLoan ? '高利贷上门收店' : '资金链断裂 · 门店歇业'}</h2>
      <div class="sub">${isLoan ? '7 日期限已到，本息未能结清，铺子被金链陈收走了' : '现金与可变现资产耗尽，无力偿还高利贷或支付房租'}</div>
      <table class="tbl">
        <tr><td>坚持营业天数</td><td>${S.day} 天</td></tr>
        <tr><td>累计完成订单</td><td>${S.ordersDoneTotal} 单</td></tr>
        <tr><td>累计违约退单</td><td>${S.failedOrders || 0} 单</td></tr>
        <tr><td>作品收藏</td><td>${S.worksLog.length} 件</td></tr>
      </table>
      <div class="actions"><button class="primary" data-act="restartGame">重新开店挑战</button></div>
    </div>
  </div>`;
}

function assetPromptHTML() {
  const scTot = totalScrap();
  const barG = (S.bars || []).reduce((a, b) => a + (b.grams || 0), 0);
  const showG = (S.showcase || []).reduce((a, j) => a + (j.grams || 0), 0);
  const short = Math.max(0, -Math.round(S.cash));
  const sellable = Math.min(liquidAssets(), short);
  return `
  <div class="modalMask"><div class="modalBox">
    <h2>现金为负 · 是否变卖资产？</h2>
    <div class="sub">当前现金 <b class="dangerText">${fmt(S.cash)} 币</b> · 总资产 <b>${fmt(totalAssets())} 币</b></div>
    <table class="tbl">
      <tr><td>金料 ${fmt(S.stock || 0, 2)}g</td><td>${fmt(Math.round((S.stock || 0) * S.goldPrice))} 币</td></tr>
      <tr><td>金条/金豆 ${fmt(barG, 2)}g</td><td>${fmt(Math.round(barG * S.goldPrice))} 币</td></tr>
      <tr><td>废料 ${fmt(scTot, 2)}g</td><td>${fmt(Math.round(scTot * S.goldPrice))} 币</td></tr>
      <tr><td>展柜首饰 ${fmt(showG, 2)}g</td><td>${fmt(Math.round(showG * S.goldPrice))} 币</td></tr>
      <tr class="total"><td>合计（按今日金价 ${S.goldPrice} 币/g）</td><td>${fmt(totalAssets())} 币</td></tr>
    </table>
    <div class="note">不变卖也可继续营业，但现金为负期间无法收货买料；总资产小于 0 将强制破产收店。</div>
    <div class="actions">
      <button class="primary" data-act="assetPromptSell" ${sellable > 0 ? '' : 'disabled'}>变卖资产补足（+${fmt(sellable)} 币）</button>
      <button class="ghostBtn" data-act="assetPromptSkip">暂不变卖</button>
    </div>
  </div></div>`;
}

function loanPromptHTML() {
  const tiers = CFG.loan.tiers.map((amt) => {
    const due7 = Math.round(amt * (1 + CFG.loan.dailyRate * CFG.loan.days));
    return `<button class="loanTier" data-act="promptBorrow" data-amt="${amt}"><b>借 ${fmt(amt)} 币</b><span>7 天后应还 ${fmt(due7)} 币</span><span>日均应还约 ${fmt(Math.round(due7 / 7))} 币</span></button>`;
  }).join('');
  return `
  <div class="modalMask"><div class="modalBox">
    <h2>手头一文不剩了……</h2>
    <div class="loanSharkBox">
      <div class="sharkAvatar">🕴️</div>
      <div style="font-weight:700">金链陈 · 街口高利贷</div>
      <div class="storyLine">“铺子还想开下去吧？借你一笔周转，日利 5%，7 天内还清。不借的话……今天就卷铺盖走人。”</div>
    </div>
    <div class="loanTiers">${tiers}</div>
    <div class="actions" style="margin-top:10px">
      <button class="declineBtn" data-act="promptDecline">不借，破产重开</button>
    </div>
    <div class="note">借了之后可随时一次结清；第 7 天打烊结算时自动扣款，现金不足会变卖资产，仍不足则高利贷收店。</div>
  </div></div>`;
}

function eventChoiceHTML(ev) {
  return `
  <div class="modalMask"><div class="modalBox">
    <h2>${ev.title}</h2>
    <div class="sub">${ev.tag}</div>
    <div class="choiceBtns">
      ${ev.choices.map((ch, i) => `<button data-act="chooseEvent" data-idx="${i}">${ch.label}</button>`).join('')}
    </div>
  </div></div>`;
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
  const score = r.finalTotal;
  const low = score < minReq;
  const canRework = low && reworks < CFG.economy.maxRework;
  const pen = calcPenalty(a);
  const cat = catOf(a.category);
  const tpl = CFG.customers.find((t) => t.id === a.archetype) || CFG.customers[0];
  const em = tpl.emotions || {};
  const reworkMark = reworks > 0 ? '<span class="pillTag">最终判定</span>' : '';
  let btns = '';
  if (canRework) {
    btns = `<button class="primary" data-act="rework">返工抢救「${STAGE_NAME[craft.worstStage()]}」（剩 ${CFG.economy.maxRework - reworks} 次）</button>
            <button class="dangerBtn" data-act="failOrder">${a.isShowcaseCraft ? '报废回炉' : `赔付退单 −${fmt(pen)}`}</button>`;
  } else if (low) {
    btns = `<button class="dangerBtn" data-act="failOrder">${a.isShowcaseCraft ? `未达 ${minReq} 分 · 报废回炉` : `未达 ${minReq} 分 · 赔付退单 −${fmt(pen)}`}</button>`;
  } else {
    btns = `<button class="primary" data-act="deliver">${a.isShowcaseCraft ? '上架至首饰展柜' : '装盒交付并收款'}</button>`;
  }
  let barsHtml = '';
  if (jobType === 'refurb') barsHtml = bar('翻新镜面光泽', sum.polish.score, 100);
  else if (jobType === 'engrave') { const patObj = CFG.engravePatterns.find((p) => p.id === (sum.engrave && sum.engrave.pattern)); barsHtml = bar('精雕 · ' + (patObj ? patObj.name : '纹饰'), sum.engrave.score, 100); }
  else if (jobType === 'repair') barsHtml = bar('整形均匀度', sum.hammer.scoreH, 35) + bar('表面平整度', sum.hammer.scoreFlat, 25) + bar('精修光泽度', sum.polish.score, 40);
  else if (craft.hasEngrave()) barsHtml = bar('熔金温控', sum.melt.score, 15) + bar('锻打均匀度', sum.hammer.scoreH, 25) + bar('表面平整度', sum.hammer.scoreFlat, 15) + bar('精雕花纹', sum.engrave.score, 20) + bar('精修光泽', sum.polish.score, 25);
  else barsHtml = bar('熔金温控', sum.melt.score, w.melt) + bar('锻打均匀度', sum.hammer.scoreH, w.hammer) + bar('表面平整度', sum.hammer.scoreFlat, w.flat) + bar('精修光泽', sum.polish.score, w.polish);

  const estMat = jobType === 'bespoke' ? Math.round((a.weight || 0) * (a.S || 0)) : 0;
  const estRated = Math.round((a.fee || 0) * (r.tier.coef || 0));
  const estShowPrice = a.isShowcaseCraft ? Math.round((a.weight * S.goldPrice * CFG.economy.usedBuyMult + (a.fee || 400) * 0.65) * (CFG.economy.showCraftMult || 1.25) * (r.tier.coef || 1)) : 0;
  const sc = craft.scrapBreakdown(a.weight || 0, a.feed || 0, reworks, low);
  const scSum = round3(sc.edge + sc.dust + sc.ash);
  const scValue = Math.round(scSum * S.goldPrice * CFG.economy.scrapDeductMult);
  const scDeduct = Math.min(scValue, estRated);
  const specText = `${cat.name} · ${fmt(a.weight || 0, 1)}g${a.spec && a.spec.label ? ` · ${a.spec.label}` : ''}`;

  let settleRows = '';
  if (a.isShowcaseCraft) {
    settleRows = low
      ? `<div class="reportRow"><span class="rLabel">失败回炉预估</span><b class="rVal dangerText">扣火耗 ${Math.round((CFG.economy.remeltLoss || 0.08) * 100)}%，返 ${fmt((a.weight || 0) * (1 - (CFG.economy.remeltLoss || 0.08)), 2)}g 金料</b></div>`
      : `<div class="reportRow isHighlight"><span class="rLabel">预计展柜标价</span><b class="rVal okText">${fmt(estShowPrice)} 币</b></div>`;
  } else if (low) {
    settleRows = `<div class="reportRow"><span class="rLabel">违约赔偿预估</span><b class="rVal dangerText">退定金 + 赔付 ${fmt(pen)} 币</b></div>`;
  } else {
    settleRows = `
      <div class="reportRow isHighlight"><span class="rLabel">预计结算</span><b class="rVal">${fmt(estMat + estRated - scDeduct)} 币起</b></div>
      ${estMat > 0 ? `<div class="reportRow isSub"><span class="rLabel">材料结算</span><span class="rVal">+${fmt(estMat)} 币</span></div>` : ''}
      <div class="reportRow isSub"><span class="rLabel">评级后工费</span><span class="rVal">+${fmt(estRated)} 币</span></div>
      <div class="reportRow isSub"><span class="rLabel">废料抵扣</span><span class="rVal">−${fmt(scDeduct)} 币</span></div>`;
  }

  return `
  <div class="card sideCard inspectCard">
    <h2>首饰盒质检报告 ${reworkMark}</h2>
    <div class="sub">${a.name || '高定作品'}（${cat.name}）· 360° 拖动鉴赏</div>
    <div class="inspectScoreRow">
      <div class="scoreBig ${low ? 'dangerText' : ''}">${fmt(score, 1)}<small>分</small></div>
      <span class="tierPill ${low ? 'isLow' : ''}">${low ? '未达标' : r.tier.name}${!low && r.tier.coef ? ` · 系数 ×${r.tier.coef.toFixed(2)}` : ''}</span>
    </div>
    <div class="inspectStatusRow">
      <span>店铺评级 <b>${r.tier.name}</b></span>
      <span>${a.isShowcaseCraft ? '入柜门槛' : '客户要求'} <b class="${low ? 'dangerText' : 'okText'}">≥${minReq} 分</b></span>
      ${craft.comboBonus ? `<span class="comboTagLite">连击 +${craft.comboBonus}</span>` : ''}
    </div>
    <div class="inspectBars">${barsHtml}</div>
    <div class="reportList">
      <div class="reportRow"><span class="rLabel">成色规格</span><b class="rVal">${specText}</b></div>
      ${a.isShowcaseCraft && low ? '' : `<div class="reportRow"><span class="rLabel">产生磨损材料</span><b class="rVal">${fmt(scSum, 2)} g</b></div>`}
      ${settleRows}
      ${canRework ? `<div class="reportRow isSub"><span class="rLabel">返工规则</span><span class="rVal">回最差「${STAGE_NAME[craft.worstStage()]}」，损耗 ${Math.round(CFG.economy.reworkLoss * 100)}%${a.isShowcaseCraft ? '克重' : '现金折抵'}</span></div>` : ''}
    </div>
    ${a.isShowcaseCraft ? '' : `<div class="custQuoteLine">客户心声：“${low ? rnd(em.low || ['这做工……']) : rnd(em.high || ['很满意！'])}”</div>`}
    <div class="actions">${btns}</div>
  </div>`;
}

function doneHTML() {
  const d = result.delivered;
  if (d.failed) {
    return `
    <div class="card sideCard inspectCard">
      <h2>${d.isShowcaseCraft ? '自制作品报废回炉' : '订单违约退单'}</h2>
      <div class="sub">${d.isShowcaseCraft ? '品相未达入柜要求，整件已回炉熔回金料' : '未满足品相要求，已退定金并赔付'}</div>
      <div class="inspectScoreRow">
        <div class="scoreBig dangerText">${fmt(result.finalTotal, 1)}<small>分</small></div>
        <span class="tierPill isLow">${d.isShowcaseCraft ? '报废回炉' : '违约退单'}</span>
      </div>
      <div class="reportList">
        ${d.isShowcaseCraft && d.remelt ? `
        <div class="reportRow"><span class="rLabel">回炉投入</span><b class="rVal">${fmt(d.remelt.inputG, 2)} g</b></div>
        <div class="reportRow"><span class="rLabel">熔炼火耗（${Math.round(d.remelt.lossRate * 100)}%）</span><b class="rVal dangerText">−${fmt(d.remelt.lossG, 2)} g</b></div>
        <div class="reportRow isSub"><span class="rLabel">返还金料</span><span class="rVal">${fmt(d.remelt.returnG, 2)} g → 金料 ${fmt(d.remelt.toStock, 2)}g${d.remelt.bars ? ` · 金条 ${d.remelt.bars} 根` : ''}${d.remelt.beans ? ` · 金豆 ${d.remelt.beans} 颗` : ''}${d.remelt.cashGain ? ` · 展柜满折现 +${fmt(d.remelt.cashGain)} 币` : ''}${d.remelt.remainder > 0.001 ? ` · 余料 ${fmt(d.remelt.remainder, 2)}g 入边角仓` : ''}</span></div>
        <div class="reportRow isHighlight"><span class="rLabel">本次现金投入</span><b class="rVal dangerText">${d.remelt.cashGain ? `−${fmt(d.cashNet - d.remelt.cashGain)} 币` : `${fmt(d.cashNet)} 币`}</b></div>` : `
        ${d.isShowcaseCraft ? '' : `<div class="reportRow"><span class="rLabel">退还定金</span><b class="rVal">−${fmt(d.depositRefund)} 币</b></div>
        <div class="reportRow"><span class="rLabel">违约赔付金</span><b class="rVal dangerText">−${fmt(d.penalty)} 币</b></div>`}
        <div class="reportRow isSub"><span class="rLabel">磨损废料挽回</span><span class="rVal">边角 ${fmt(d.scrapPart.edge, 2)}g / 粉 ${fmt(d.scrapPart.dust, 2)}g / 灰 ${fmt(d.scrapPart.ash, 2)}g</span></div>
        <div class="reportRow isHighlight"><span class="rLabel">本单料耗净亏</span><b class="rVal dangerText">${fmt(d.cashNet)} 币</b></div>`}
      </div>
      <div class="actions"><button class="primary" data-act="shop">回到门店前台</button></div>
    </div>`;
  }
  if (d.isShowcaseCraft) {
    return `
    <div class="card sideCard inspectCard">
      <h2>自主备货完成 · 已上展柜</h2>
      <div class="sub">${d.shownText}</div>
      <div class="inspectScoreRow">
        <div class="scoreBig">${fmt(result.finalTotal, 1)}<small>分</small></div>
        <span class="tierPill">${result.tier.name}</span>
      </div>
      <div class="reportList">
        <div class="reportRow"><span class="rLabel">作品名称</span><b class="rVal">【${d.workName}】</b></div>
        <div class="reportRow isHighlight"><span class="rLabel">展柜标价</span><b class="rVal okText">${fmt(d.showPrice)} 币</b></div>
        <div class="reportRow isSub"><span class="rLabel">保底估值</span><span class="rVal">${fmt(d.rawVal)} 币</span></div>
        <div class="reportRow isSub"><span class="rLabel">磨损入仓</span><span class="rVal">边角 ${fmt(d.scrapPart.edge, 2)}g · 粉 ${fmt(d.scrapPart.dust, 2)}g · 灰 ${fmt(d.scrapPart.ash, 2)}g</span></div>
        <div class="reportRow"><span class="rLabel">现金投入</span><b class="rVal">${fmt(d.cashNet)} 币</b></div>
      </div>
      <div class="actions"><button class="primary" data-act="shop">回到门店前台</button></div>
    </div>`;
  }
  return `
  <div class="card sideCard inspectCard">
    <h2>交付收款完成</h2>
    <div class="sub">【${d.workName}】已交付装盒并收录</div>
    <div class="inspectScoreRow">
      <div class="scoreBig">${fmt(result.finalTotal, 1)}<small>分</small></div>
      <span class="tierPill">${result.tier.name} · ×${d.coef.toFixed(2)}</span>
    </div>
    <div class="reportList">
      <div class="reportRow isHighlight"><span class="rLabel">本单现金净赚</span><b class="rVal ${d.cashNet >= 0 ? 'okText' : 'dangerText'}">${d.cashNet >= 0 ? '+' : ''}${fmt(d.cashNet)} 币</b></div>
      ${d.mat > 0 ? `<div class="reportRow isSub"><span class="rLabel">材料结算</span><span class="rVal">+${fmt(d.mat)} 币</span></div>` : ''}
      <div class="reportRow isSub"><span class="rLabel">评级后工费</span><span class="rVal">+${fmt(d.ratedFee)} 币</span></div>
      ${d.hotTip > 0 ? `<div class="reportRow isSub"><span class="rLabel">流行款小费</span><span class="rVal okText">+${fmt(d.hotTip)} 币</span></div>` : ''}
      ${d.fabTip > 0 ? `<div class="reportRow isSub"><span class="rLabel">口碑发酵小费</span><span class="rVal okText">+${fmt(d.fabTip)} 币</span></div>` : ''}
      ${d.modTip > 0 ? `<div class="reportRow isSub"><span class="rLabel">事件小费</span><span class="rVal okText">+${fmt(d.modTip)} 币</span></div>` : ''}
      <div class="reportRow isSub"><span class="rLabel">废料抵扣（${fmt(d.scrapGrams, 2)}g）</span><span class="rVal dangerText">−${fmt(d.scrapDeduct)} 币</span></div>
      ${(d.scrapChange || 0) > 0 ? `<div class="reportRow isSub"><span class="rLabel">废料补差价</span><span class="rVal dangerText">−${fmt(d.scrapChange)} 币</span></div>` : ''}
      <div class="reportRow"><span class="rLabel">已收定金 / 尾款</span><b class="rVal">${fmt(d.deposit)} / ${d.balance >= 0 ? '+' : ''}${fmt(d.balance)} 币</b></div>
      <div class="reportRow isSub"><span class="rLabel">废料入回收仓</span><span class="rVal">边角 ${fmt(d.scrapPart.edge, 2)}g · 粉 ${fmt(d.scrapPart.dust, 2)}g · 灰 ${fmt(d.scrapPart.ash, 2)}g</span></div>
    </div>
    <div class="custQuoteLine">客户反馈：“${d.shownText}”</div>
    ${d.streakMsg ? `<div class="nextEventBox"><b>口碑发酵</b><span>${d.streakMsg}</span></div>` : ''}
    <div class="actions"><button class="primary" data-act="shop">接待下一位顾客</button></div>
  </div>`;
}

// ================= HUD =================
const hudCache = {};
function setText(id, txt) { if (hudCache[id] !== txt) { hudCache[id] = txt; const el = $(id); if (el) el.textContent = txt; } }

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
  let gaugeHtml = '', dockHtml = '';

  if (stage === 'melt') {
    if (craft.meltPhase === 'heat') {
      title = `1/${bespokeTotal} · 熔金·加热`;
      tip = '拖火枪均温 860–1015°C';
      prog = mm.coverage; ready = mm.ready;
      vals = `温${Math.round(mm.tAvg)}° · 覆${Math.round(mm.coverage * 100)}% · 匀${Math.round(mm.even * 100)}`;
      const tPos = clamp((mm.tMax - 25) / 1155, 0, 1) * 100;
      gaugeHtml = `<div class="tempBar"><div class="tempBand"></div><div class="tempDanger"></div><i class="tempNeedle" style="left:${tPos.toFixed(1)}%"></i></div>`;
      if (mm.warn > 0.35) warnTxt = '局部过热！快速移动火枪';
      dockHtml = ready ? `<button class="primary" data-act="next">浇铸入模（火候 ${Math.round(mm.score)}）</button>` : `<span class="comboBadge">连击 ${craft.combo || 0}/3</span>`;
    } else if (craft.meltPhase === 'cast') {
      const cm = craft.castMetrics();
      const flowPct = Math.round((craft.castTilt || 0) * 100);
      title = `1/${bespokeTotal} · 熔金·浇铸`;
      tip = cm.ready ? '模槽已满，收枪冷却…' : '按住下拖倾斜·左右扫满模槽';
      prog = cm.cover; ready = cm.ready;
      vals = `充${Math.round(cm.cover * 100)}% · 稳${Math.round(cm.smooth * 100)} · 流${flowPct}%`;
      if (cm.smooth < 0.55 && flowPct > 0) warnTxt = '流速过猛！稍微抬松手势';
      dockHtml = '';
    } else {
      const castS = mm.castScore != null ? Math.round(mm.castScore) : null;
      title = `1/${bespokeTotal} · 熔金·淬火`;
      tip = '铸条浸水定型，即将进入锻打台…';
      prog = 1; vals = `熔金 ${Math.round(mm.score)}${castS != null ? ' (火' + Math.round(mm.heatScore || 0) + '·铸' + castS + ')' : ''}`;
      dockHtml = `<span class="autoNote">滋滋过水降温中…</span>`;
    }
  } else if (stage === 'hammer') {
    title = jt === 'repair' ? `1/3 · 锻打整形` : `2/${bespokeTotal} · 锻打`;
    tip = '轻点轻击 · 按住重击 · 松手退火';
    prog = hm.progress; ready = hm.ready;
    const heavyFlashed = performance.now() - hammerHeavyFlash < 180;
    vals = `进${Math.round(hm.progress * 100)}% · 匀${Math.round(hm.unif * 100)} · 平${Math.round(hm.flat * 100)} · 节${Math.round((hm.rhythm || 0) * 100)}${heavyFlashed ? ' 重' : ''}`;
    if (hm.hardness > 0.65) warnTxt = '硬化偏高：松手或按住退火';
    dockHtml = `<button data-act="toggleHeat">${craft.showHeatmap !== false ? '厚度:开' : '厚度:关'}</button>
      <button data-act="annealBtn">按住退火</button>
      ${ready ? `<button class="primary" data-act="next">完成→${bendName}</button>` : ''}`;
  } else if (stage === 'bend') {
    const hasEg = craft.hasEngrave();
    title = jt === 'repair' ? `2/3 · ${bendName} ${cat.name}` : `3/${bespokeTotal} · ${bendName} ${cat.name}`;
    let bendTip = '';
    if (craft.bendDone) {
      bendTip = hasEg ? (cat.id === 'buddha' ? '佛牌压边与装扣完成，即将起笔开相精雕…' : '塑形完成，即将进入微雕…') : '塑形完成，即将进入抛光…';
    } else if (cat.id === 'buddha' || cat.id === 'lock') {
      bendTip = '沿佛牌四周边缘滑动压实包边，并装配顶部挂环';
    } else if (isFlatShape) {
      bendTip = `在金坯表面划圈或左右滑动完成${bendName}`;
    } else {
      bendTip = `沿发光圆环拖动完成${bendName}`;
    }
    tip = bendTip;
    prog = craft.bendProgress; ready = craft.bendDone;
    vals = `${bendName} ${Math.round(craft.bendProgress * 100)}%`;
    dockHtml = `<span class="autoNote">${craft.bendDone ? '塑形完成' : (cat.id === 'buddha' ? '四周边框压边装扣' : (isFlatShape ? '划圈或滑动塑形' : '沿圆弧快速滑动'))}</span>`;
  } else if (stage === 'engrave') {
    title = jt === 'engrave' ? `精雕铭刻 · ${patName}` : `4/${bespokeTotal} · 精雕`;
    let egTip = '';
    if (ready) {
      egTip = cat.id === 'buddha' ? '法相开相 · 慈悲佛相庄严呈现！可进入抛光' : '雕刻完成，可进入下一工序';
    } else if (cat.id === 'buddha') {
      egTip = '按住沿青蓝金线精雕法相，沿轮廓起刀雕出庄严佛相';
    } else {
      egTip = '按住沿亮色纹路走笔，偏离留划痕';
    }
    tip = egTip;
    prog = em.coverage; ready = em.ready;
    vals = `纹 ${Math.round(em.coverage * 100)}% · 分${Math.round(em.score)} · 瑕${Math.round((em.defect || 0) * 100)}%`;
    if ((em.defect || 0) > 0.05) warnTxt = '走笔偏离纹样，已留下划痕！';
    dockHtml = ready ? `<button class="primary" data-act="next">${jt === 'engrave' ? '装盒' : '抛光'} ${Math.round(em.score)}</button>`
      : '';
  } else if (stage === 'polish') {
    title = jt === 'refurb' ? `翻新 · ${pm.phase}` : (jt === 'repair' ? `3/3 · ${pm.phase}` : `${bespokeTotal}/${bespokeTotal} · 抛光`);
    tip = '按住沿氧化环面扫磨，打圈防烧糊';
    prog = pm.uiCov; ready = pm.ready;
    vals = `覆${Math.round(pm.uiCov * 100)}% · 泽${Math.round(pm.score)} · 烧${pm.burnCount}`;
    if (pm.warn > 0.35) warnTxt = '局部发烫！快速滑动抛光笔';
    dockHtml = ready ? `<button class="primary" data-act="next">复称装盒 ${Math.round(pm.score)}</button>` : '';
  } else {
    const a = S.active || {};
    const doneW = Math.min(1, weighT / WEIGH_DUR) * (a.weight || 0);
    const shownW = (craft.weighValue != null) ? craft.weighValue : doneW;
    title = '自动 · 电子秤复称';
    tip = '电子秤校验成品克重后立即装入天鹅绒首饰盒…';
    prog = Math.min(1, weighT / WEIGH_DUR); ready = weighT >= WEIGH_DUR;
    vals = '复称 ' + fmt(shownW, 2) + ' g / 额定 ' + fmt(a.weight || 0, 2) + ' g';
    dockHtml = `<span class="autoNote">自动复称校验中…</span>`;
  }
  if (dock && hudCache.dock !== dockHtml) { hudCache.dock = dockHtml; dock.innerHTML = dockHtml; }
  setText('hudStage', title); setText('hudTip', warnTxt || tip); setText('hudVals', vals);
  const w = clamp(prog, 0, 1) * 100;
  if (hudCache.bar !== w.toFixed(1)) { hudCache.bar = w.toFixed(1); $('gBar').style.width = hudCache.bar + '%'; $('gBar').style.background = warnTxt ? 'var(--danger)' : (ready ? 'var(--ok)' : 'var(--gold)'); }
  const extra = $('hudExtra');
  if (extra && hudCache.extra !== gaugeHtml) {
    hudCache.extra = gaugeHtml; extra.innerHTML = gaugeHtml;
    extra.style.display = gaugeHtml ? '' : 'none';
  }
}

function syncRecoveryTop() {
  if (mode !== 'recovery') return;
  const p = $('panel'), hud = $('hud');
  if (!p || !hud || hud.classList.contains('hidden')) return;
  const bottom = Math.round(hud.getBoundingClientRect().bottom + 8);
  const top = Math.max(136, bottom);
  if (p.style.paddingTop !== top + 'px') p.style.paddingTop = top + 'px';
}

function updateRecoveryHud(now) {
  if (now - lastHudT < 80) return;
  lastHudT = now;
  const dock = $('workDock');
  const sc = S.scrap || { edge: 0, dust: 0, ash: 0 };
  const est = calcScrapEstimates(sc);
  let title = '', tip = '', prog = 0, vals = '', gaugeHtml = '', dockHtml = '';
  if (rec.stage === 'insufficient') {
    title = '3D 回收工作台 · 废料不足 1g，暂不能提纯';
    tip = `回收仓会继续累计边角料/金粉/灰渣：满 1g 熔金豆、满 5g 铸 5g 金条、满 10g 铸 10g 金条，不提供称重直接换钱。`;
    prog = Math.min(1, est.tot / CFG.scrap.refineMinGram);
    vals = `当前 ${fmt(est.tot, 2)} g · 还差 ${fmt(Math.max(0, CFG.scrap.refineMinGram - est.tot), 2)} g`;
    dockHtml = `<button class="primary" data-act="finishRecovery">返回门店前台</button>`;
  } else if (rec.stage === 'empty') {
    title = '3D 回收工作台 · 暂无待回收废料'; tip = '完成或返工订单后自动把边角料与金粉收集于此。'; prog = 0; vals = '待回收 0.00 g';
    dockHtml = `<button class="primary" data-act="finishRecovery">返回门店前台</button>`;
  } else if (rec.stage === 'collect') {
    const cCount = ['edge', 'dust', 'ash'].filter((k) => rec.collected[k] >= 0.99).length;
    prog = ((rec.collected.edge + rec.collected.dust + rec.collected.ash) / 3);
    title = `步骤 1/3 · 收取残渣边角料（${cCount}/3 托盘）`;
    tip = '在工作台按住拖动 3D 扫金刷扫过左侧发光托盘，把废料扫入中央铜斗！';
    vals = `已收集 ${Math.round(prog * 100)}% · 总重 ${fmt(est.tot, 2)} g`;
    dockHtml = `<button class="accent" data-act="recAutoCollect">一键扫齐入斗</button><button class="ghostBtn" data-act="finishRecovery">返回门店</button>`;
  } else if (rec.stage === 'smelt') {
    if (rec.animPhase === 'pour') {
      title = '步骤 2/3 · 倾倒金水浇铸 999 金条'; tip = '高温提纯金水正倾倒入铸锭模槽并冷却成型…';
      prog = Math.min(1, rec.animT / 2.25); vals = `预计产出 ${recPlanText(est.plan)}`;
      dockHtml = `<span class="autoNote">正在浇注冷却成条…</span>`;
    } else {
      title = '步骤 2/3 · 高频感应熔炼提纯';
      tip = '按住并拖动 3D 高温火枪扫过感应坩埚，升温熔化并撇除黑渣，达 100% 自动倾倒铸条！';
      prog = rec.progress;
      vals = `炉温 ${Math.round(rec.temp)}°C · 熔炼除渣 ${Math.round(prog * 100)}% · 预计 ${recPlanText(est.plan)}`;
      const tPos = clamp((rec.temp - 25) / 1060, 0, 1) * 100;
      gaugeHtml = `<div class="tempBar"><div class="tempBand"></div><div class="tempDanger"></div><i class="tempNeedle" style="left:${tPos.toFixed(1)}%"></i></div>`;
      dockHtml = `<button class="accent" data-act="recSmeltAuto">一键熔炼</button><button class="ghostBtn" data-act="finishRecovery">取消返回</button>`;
    }
  } else {
    title = '步骤 3/3 · 回收成品已就位';
    tip = '金豆/金条已熔好摆入展柜，点击确认返回门店！';
    prog = 1;
    vals = `产出 ${recPlanText(rec.slotPlan || rec.plan || [])}（余料 ${fmt(rec.leftoverG, 2)}g 留仓）`;
    dockHtml = `<button class="primary" data-act="finishRecovery">确认回收并回门店前台</button>`;
  }
  if (dock && hudCache.dock !== dockHtml) { hudCache.dock = dockHtml; dock.innerHTML = dockHtml; }
  setText('hudStage', title); setText('hudTip', tip); setText('hudVals', vals);
  const w = clamp(prog, 0, 1) * 100;
  if (hudCache.bar !== w.toFixed(1)) { hudCache.bar = w.toFixed(1); $('gBar').style.width = hudCache.bar + '%'; $('gBar').style.background = prog >= 0.99 ? 'var(--ok)' : 'var(--gold)'; }
  const extra = $('hudExtra');
  if (extra && hudCache.extra !== gaugeHtml) {
    hudCache.extra = gaugeHtml; extra.innerHTML = gaugeHtml;
    extra.style.display = gaugeHtml ? '' : 'none';
  }
  syncRecoveryTop();
}

// ================= 输入与主循环 =================
function setPointer(e) {
  pointer.cx = e.clientX; pointer.cy = e.clientY;
  const el = $('stage');
  if (el) {
    const rc = el.getBoundingClientRect();
    if (rc.width > 0 && rc.height > 0) {
      pointer.nx = clamp((e.clientX - rc.left) / rc.width, 0, 1);
      pointer.ny = clamp((e.clientY - rc.top) / rc.height, 0, 1);
    }
  }
  const p = scene ? scene.pick(e.clientX, e.clientY, stage, mode, rec.method, rec.stage) : null;
  if (p) {
    pointer.u = p.u; pointer.v = p.v; pointer.px = p.px; pointer.py = p.py; pointer.pz = p.pz;
    pointer.trayIdx = p.trayIdx != null ? p.trayIdx : -1;
    pointer.pickKind = p.kind || null; pointer.pickId = p.id || null;
  } else { pointer.u = null; pointer.v = null; pointer.trayIdx = -1; pointer.pickKind = null; pointer.pickId = null; }
}
function doStrike(now, power = 0.55) {
  if (pointer.u == null || mode !== 'work') return;
  const pw = clamp(power, 0.35, 1.1);
  const heavy = pw >= 0.8;
  const minGap = heavy ? CFG.hammer.COOLDOWN * 1000 : CFG.hammer.COOLDOWN * 1000 * 0.8;
  if (now - lastStrike < minGap) return;
  const gapSec = lastStrike > 0 ? (now - lastStrike) / 1000 : null;
  const r = craft.hammerStrike(pointer.u, pointer.v, pw, gapSec);
  const impactFeedback = () => { sfx.hammer(); haptic(heavy ? 22 : 10); };
  if (scene && scene.strike) {
    // 3D 场景把音效/震动绑定到锤头接触帧；2D 兼容场景维持即时反馈。
    if (scene.renderer) scene.strike(pointer.u, pointer.v, { px: pointer.px, py: pointer.py, pz: pointer.pz }, pw, impactFeedback);
    else { scene.strike(pointer.u, pointer.v, { px: pointer.px, py: pointer.py, pz: pointer.pz }, pw); impactFeedback(); }
  } else impactFeedback();
  if (craft.hardness > 0.92) resetCombo(); else bumpCombo();
  lastStrike = now;
  if (r && r.heavy) hammerHeavyFlash = performance.now();
}
let hammerHeavyFlash = 0;

let lastT = 0, bendPrevAngle = null;
function frame(now) {
  const rawDt = Math.min(0.25, Math.max(0.001, (now - lastT) / 1000 || 0.016));
  const dt = Math.min(0.05, rawDt);
  lastT = now;
  if (scene) {
    if (toolFly) {
      if (mode !== 'tools') toolFly = null;
      else {
        toolFly.t += rawDt;
        if (toolFly.t >= 0.32) {
          toolFly = null;
          if (S.active) S.active.toolFor = stage;
          mode = 'work'; render();
        }
      }
    }
    if (mode === 'work' && craft) {
      const ptrDown = pointer.down && pointer.u != null;
      if (stage === 'melt') {
        if (craft.meltPhase === 'heat') {
          let rem = rawDt;
          while (rem > 1e-4) {
            const st = Math.min(0.05, rem);
            craft.melt(st, pointer.u, pointer.v, ptrDown);
            rem -= st;
          }
        } else if (craft.meltPhase === 'cast') {
          // 浇铸：按住后指针纵向位置控制坩埚倾斜/流速，横向位置对准模槽
          const castDown = pointer.down && pointer.nx != null;
          const tilt = castDown ? clamp((pointer.ny - 0.20) / 0.52, 0, 1) : 0;
          let rem = rawDt;
          while (rem > 1e-4) {
            const st = Math.min(0.05, rem);
            craft.castPour(st, pointer.nx, tilt, castDown);
            rem -= st;
          }
          meltAnimT += rawDt;
          const cm = craft.castMetrics();
          if (cm.ready && craft.castSettle > 0.28) {
            craft.coolMelt(); meltAnimT = 0; haptic(14); updateHud(now + 1000);
          }
        } else {
          meltAnimT += rawDt;
          if (meltAnimT >= 3.0) {
            meltAnimT = 0; setStage('hammer');
          }
        }
      } else if (stage === 'polish' || stage === 'engrave') {
        let rem = rawDt;
        while (rem > 1e-4) {
          const st = Math.min(0.05, rem);
          if (stage === 'engrave') craft.engrave(st, pointer.u, pointer.v, ptrDown);
          else craft.polish(st, pointer.u, pointer.v, ptrDown);
          rem -= st;
        }
        if (ptrDown) {
          comboT += rawDt; if (comboT >= 0.55) { comboT = 0; bumpCombo(); }
        } else comboT = 0;
        if (stage === 'polish' && craft.burnCount > lastBurnN) { lastBurnN = craft.burnCount; resetCombo(); haptic([20, 30, 20]); }
      } else if (stage === 'hammer') {
        const held = pointer.down ? (now - (pointer.downAt || now)) : 0;
        const heavy = pointer.down && held >= 240;
        const cadence = heavy ? 340 : 165;
        if (ptrDown && !annealHeld && now - lastStrike >= cadence) doStrike(now, heavy ? 1.0 : 0.55);
        if (annealHeld || (now - lastStrike > 550 && craft.hardness > 0.10)) craft.anneal(rawDt);
        else {
          if (craft.hardness > 0 && now - lastStrike > 550) craft.hardness = Math.max(0, craft.hardness - CFG.hammer.ANNEAL_RATE * 0.4 * rawDt);
          if (craft.annealGlow > 0) craft.annealGlow = Math.max(0, craft.annealGlow - rawDt * 3.0);
        }
      } else if (stage === 'bend') {
        if (craft.bendDone) {
          craft._bendHold = (craft._bendHold || 0) + rawDt;
          if (craft._bendHold > 0.42) { craft._bendHold = 0; haptic(18); setStage(craft.hasEngrave() ? 'engrave' : 'polish'); }
        }
      } else if (stage === 'weigh') {
        weighT += rawDt;
        const a = S.active || {};
        craft.weighValue = Math.min(1, weighT / WEIGH_DUR) * (a.weight || 0);
        if (weighT >= WEIGH_DUR + 0.2) toResult();
      }
      if (mode === 'work') {
        if (stage === 'melt' && craft.meltPhase === 'heat' && craft.meltMetrics().complete) nextStage();
        else if (stage === 'hammer' && craft.hammerMetrics().complete) nextStage();
        else if (stage === 'engrave' && craft.engraveMetrics().complete) nextStage();
        else if (stage === 'polish' && craft.polishMetrics().complete) nextStage();
      }
      sfx.loop('fire', (stage === 'melt' && craft.meltPhase === 'heat' && ptrDown) || (stage === 'hammer' && annealHeld), 900, 0.05, 0.6);
      sfx.loop('engrave', stage === 'engrave' && ptrDown, 3800, 0.04, 2.2);
      sfx.loop('polish', stage === 'polish' && ptrDown, 2400, 0.045, 0.9);
      if (mode === 'work') updateHud(now);
    } else if (mode === 'recovery') {
      const ptrDown = pointer.down;
      let fireOn = false, polishOn = false, polishFreq = 1600;
      if (rec.stage === 'collect') {
        if (ptrDown && pointer.trayIdx >= 0) {
          const keys = ['edge', 'dust', 'ash']; const key = keys[pointer.trayIdx];
          if (rec.collected[key] < 1) { rec.collected[key] = Math.min(1, rec.collected[key] + rawDt * 1.65); polishOn = true; polishFreq = 1800; }
        }
        if (rec.collected.edge >= 0.99 && rec.collected.dust >= 0.99 && rec.collected.ash >= 0.99) {
          rec.collected = { edge: 1, dust: 1, ash: 1 }; rec.stage = 'smelt'; rec.progress = 0; rec.temp = 25;
          sfx.chime(true); haptic(18); render();
        }
      } else if (rec.stage === 'smelt') {
        if (rec.animPhase === 'pour') {
          rec.animT += rawDt;
          if (rec.animT >= 2.25) { commitRecovery(); rec.stage = 'recover'; rec.animPhase = null; sfx.chime(true); haptic(20); render(); }
        } else if (rec.method === 'refine') {
          if (ptrDown) { rec.temp = Math.min(1075, rec.temp + rawDt * 370); rec.progress = Math.min(1, rec.progress + rawDt * 0.44); fireOn = true; }
          else rec.temp = Math.max(25, rec.temp - rawDt * 60);
          if (rec.progress >= 1) { rec.animPhase = 'pour'; rec.animT = 0; sfx.click(); render(); }
        }
      }
      sfx.loop('fire', fireOn, 920 + rec.temp * 0.35, 0.045, 0.65);
      sfx.loop('polish', polishOn, polishFreq, 0.036, 1.4);
      sfx.loop('engrave', false);
      updateRecoveryHud(now);
    } else {
      sfx.loop('fire', false); sfx.loop('engrave', false); sfx.loop('polish', false);
    }
    const curCust = mode === 'shop' ? activeCustomer() : null;
    const showDelivered = mode === 'done';
    const tickCust = showDelivered ? deliveredCust : curCust;
    const queueCusts = S.customers.filter((x) => !curCust || x.cid !== curCust.cid).slice(0, 3);
    scene.tick(dt, stage, (mode === 'work' || mode === 'recovery') ? pointer : { u: null, v: null, down: false }, craft, mode, null, {
      activeCustomer: tickCust, queueCustomers: queueCusts, custReact, hideCustomer: false,
      touching: !!(pointer.down && pointer.u != null && (mode === 'work' || mode === 'recovery')),
      meltAnimT,
      rec: mode === 'recovery' ? { ...rec, scrap: S.scrap } : null,
      shopState: { bars: S.bars.length, barList: S.bars.map((b) => b.grams), showcase: S.showcase.length, showcaseCats: S.showcase.map((j) => j.cat || 'bangle'), night: S.night || 0, selectedTool: mode === 'tools' ? toolForStage(stage) : null, boutique: S.boutiqueUnlocked, loanOpen: shopDrawer === 'loan', toolFly: toolFly ? { id: toolFly.id, f: Math.min(1, toolFly.t / 0.32) } : null },
      toolStage: stage
    });
  }
  requestAnimationFrame(frame);
}

// ================= 事件绑定 =================
function bind() {
  const stageEl = $('stage');
  stageEl.addEventListener('pointerdown', (e) => {
    sfx.unlock();
    if (pointer.down && pointer.id != null && e.pointerId !== pointer.id) return;
    pointer.id = e.pointerId;
    pointer.down = true;
    pointer.downAt = performance.now();
    pointer.lastX = e.clientX; pointer.lastY = e.clientY;
    pointer.downX = e.clientX; pointer.downY = e.clientY;
    try { stageEl.setPointerCapture(e.pointerId); } catch (_) {}
    if (mode === 'tools') {
      setPointer(e);
      if (pointer.pickKind === 'tool' && pointer.pickId) pickTool(pointer.pickId);
      return;
    }
    if (mode === 'shop' && !shopDrawer && !S.lastReport && !S.bankrupt && !S.pendingLoanPrompt && !S.pendingAssetPrompt && S.eventChoice !== null) {
      setPointer(e);
      if (pointer.pickKind === 'bar' || pointer.pickKind === 'showcase') { shopDrawer = 'showcase'; sfx.click(); render(); }
      else if (pointer.pickKind === 'loan') { shopDrawer = 'loan'; sfx.click(); render(); }
      return;
    }
    setPointer(e);
    if (mode === 'recovery' && rec.stage === 'collect' && pointer.trayIdx >= 0) {
      const keys = ['edge', 'dust', 'ash']; const key = keys[pointer.trayIdx];
      if (rec.collected[key] < 1) { rec.collected[key] = Math.min(1, rec.collected[key] + 0.25); sfx.click(); haptic(10); }
    }
    if (mode === 'work' && stage === 'hammer') doStrike(performance.now(), 0.55);
    if (mode === 'work' && stage === 'bend') bendPrevAngle = null;
    if (e.cancelable) e.preventDefault();
  });
  stageEl.addEventListener('pointermove', (e) => {
    if (pointer.down && pointer.id != null && e.pointerId !== pointer.id) return;
    if ((mode === 'result' || mode === 'done') && pointer.down && scene && scene.orbitInspect) {
      scene.orbitInspect(e.clientX - pointer.lastX, e.clientY - pointer.lastY);
      pointer.lastX = e.clientX; pointer.lastY = e.clientY; return;
    }
    if (mode === 'tools' || mode === 'shop') { setPointer(e); return; }
    if (mode !== 'work' && mode !== 'recovery') return;
    setPointer(e);
    if (mode === 'work' && stage === 'bend' && pointer.down && !craft.bendDone) {
      const cat = craft.catMeta ? craft.catMeta() : catOf(craft.category);
      const scrDist = Math.hypot(e.clientX - pointer.lastX, e.clientY - pointer.lastY);
      if (cat.shape === 'stud' || cat.shape === 'plaque') {
        if (scrDist > 0.5) { craft.bend(Math.min(1.1, scrDist * 0.018)); bumpCombo(); }
      } else if (pointer.px != null) {
        const rad = Math.hypot(pointer.px, pointer.pz);
        const ang = Math.atan2(pointer.px, pointer.pz);
        let applied = false;
        if (rad > 0.25 && bendPrevAngle != null) {
          let d = ang - bendPrevAngle;
          if (d > Math.PI) d -= Math.PI * 2; else if (d < -Math.PI) d += Math.PI * 2;
          if (Math.abs(d) > 0.004 && Math.abs(d) < 1.2) {
            const before = craft.bendProgress; craft.bend(d);
            if (craft.bendProgress - before > 0.015) bumpCombo();
            applied = true;
          }
        }
        if (!applied && scrDist > 1.5) {
          const before = craft.bendProgress; craft.bend(Math.min(0.6, scrDist * 0.012));
          if (craft.bendProgress - before > 0.015) bumpCombo();
        }
        bendPrevAngle = ang;
      } else if (scrDist > 1.5) {
        craft.bend(Math.min(0.6, scrDist * 0.012));
      }
      pointer.lastX = e.clientX; pointer.lastY = e.clientY;
    }
  });
  const endPointer = (e) => {
    if (pointer.id != null && e.pointerId != null && e.pointerId !== pointer.id) return;
    try { if (e.pointerId != null) stageEl.releasePointerCapture(e.pointerId); } catch (_) {}
    pointer.down = false; pointer.id = null; pointer.downAt = 0; bendPrevAngle = null; annealHeld = false;
  };
  window.addEventListener('pointerup', endPointer);
  window.addEventListener('pointercancel', endPointer);
  stageEl.addEventListener('pointerleave', () => { if (!pointer.down) { pointer.u = null; pointer.v = null; pointer.trayIdx = -1; pointer.pickKind = null; } });
  window.addEventListener('resize', () => { if (scene) scene.resize(); });
  const clearPointer = () => { pointer.down = false; pointer.id = null; pointer.u = null; pointer.v = null; pointer.downAt = 0; annealHeld = false; bendPrevAngle = null; };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { clearPointer(); saveNow(); }
    else lastT = performance.now();
  });
  window.addEventListener('blur', clearPointer);
  window.addEventListener('pagehide', saveNow);

  document.addEventListener('pointerdown', (e) => {
    const btn = e.target.closest && e.target.closest('[data-act="annealBtn"]');
    if (btn) { sfx.unlock(); annealHeld = true; }
  });

  // 事件委托挂到 document：#hud 里的工序按钮（浇铸/完成锻打/成品复称等）不在 #panel 内
  document.addEventListener('click', (e) => {
    const btn = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!btn) return;
    if (btn.closest('#stage')) return;
    const act = btn.dataset.act;
    if (act === 'drawer') { const tab = btn.dataset.tab; shopDrawer = (shopDrawer === tab && !btn.classList.contains('drawerTabs')) ? null : tab; if (e.target.closest('.drawerTabs')) shopDrawer = tab; sfx.click(); render(); }
    else if (act === 'closeDrawer') { if (btn.classList.contains('drawerMask') && e.target !== btn) return; shopDrawer = null; sfx.click(); render(); }
    else if (act === 'enterRecovery') enterRecovery();
    else if (act === 'recMethod') { /* 旧版回收方式切换已移除，固定为熔炼提纯 */ }
    else if (act === 'recAutoCollect') { if (mode === 'recovery' && rec.stage === 'collect') { rec.collected = { edge: 1, dust: 1, ash: 1 }; rec.stage = 'smelt'; rec.progress = 0; rec.temp = 25; sfx.chime(true); render(); } }
    else if (act === 'recSmeltAuto') { if (mode === 'recovery' && rec.stage === 'smelt' && rec.method === 'refine') { rec.progress = 1; rec.temp = 1075; rec.animPhase = 'pour'; rec.animT = 0; sfx.click(); render(); } }
    else if (act === 'finishRecovery') finishRecoveryToShop();
    else if (act === 'selectCust') { selectedCid = btn.dataset.cid; sfx.click(); render(); }
    else if (act === 'startJob') startCustomerJob(btn.dataset.cid);
    else if (act === 'haggle') negotiateCustomer(btn.dataset.cid);
    else if (act === 'cyclePattern') cyclePattern(btn.dataset.cid);
    else if (act === 'dismiss') dismissCustomer(btn.dataset.cid);
    else if (act === 'pickTool') pickTool(btn.dataset.tool);
    else if (act === 'tradeUsed') tradeUsed(btn.dataset.cid, btn.dataset.low === '1');
    else if (act === 'assay') assayCustomer(btn.dataset.cid);
    else if (act === 'rejectTrade') rejectTrade(btn.dataset.cid);
    else if (act === 'tradeBuyBar') tradeBuyBar(btn.dataset.cid);
    else if (act === 'tradeSellBar') tradeSellBar(btn.dataset.cid);
    else if (act === 'tradeBuyJewel') tradeBuyJewel(btn.dataset.cid);
    else if (act === 'tradeSellJewel') tradeSellJewel(btn.dataset.cid);
    else if (act === 'sellBar') sellBar(Number(btn.dataset.idx));
    else if (act === 'meltBar') meltBarToStock(Number(btn.dataset.idx));
    else if (act === 'sellShowcase') sellShowcase(Number(btn.dataset.idx));
    else if (act === 'meltShowcase') meltShowcaseToStock(Number(btn.dataset.idx));
    else if (act === 'craftShowcase') startShowcaseCraft(btn.dataset.cat);
    else if (act === 'takeLoan') takeLoan(Number(btn.dataset.amt));
    else if (act === 'promptBorrow') takeLoan(Number(btn.dataset.amt), true);
    else if (act === 'promptDecline') { S.pendingLoanPrompt = false; S.bankrupt = 'cash'; saveNow(); render(); }
    else if (act === 'assetPromptSell') {
      const need = Math.max(0, -S.cash);
      const res = raiseCashFromAssets(need);
      S.pendingAssetPrompt = false;
      const shouldFin = !!S.pendingAssetFinalize; S.pendingAssetFinalize = false;
      if (S.cash < 0 || totalAssets() < 0) { S.bankrupt = 'cash'; saveNow(); render(); return; }
      sfx.chime(true);
      if (shouldFin) finalizeDay(S.pendingRent || 0);
      else { saveNow(); render(); }
      if (res.log && res.log.length) toast(`已变卖 ${res.log.join('、')}，现金补至 ${fmt(S.cash)} 币`, 'medium');
    }
    else if (act === 'assetPromptSkip') {
      S.pendingAssetPrompt = false;
      assetSkipDay = S.day;
      const shouldFin = !!S.pendingAssetFinalize; S.pendingAssetFinalize = false;
      sfx.click();
      if (shouldFin) finalizeDay(S.pendingRent || 0);
      else { saveNow(); render(); }
    }
    else if (act === 'repayLoan') repayLoan();
    else if (act === 'chooseEvent') chooseEvent(Number(btn.dataset.idx));
    else if (act === 'resume') { if (S.active) { rebuildCraftFromActive(); mode = HANDS_STAGES.includes(stage) ? 'tools' : 'work'; } shopDrawer = null; sfx.click(); render(); }
    else if (act === 'shop') { mode = 'shop'; shopDrawer = null; sfx.click(); render(); }
    else if (act === 'buyGold') tradeGold(Number(btn.dataset.amt || 0));
    else if (act === 'sellGold') tradeGold(-Number(btn.dataset.amt || 0));
    else if (act === 'next') nextStage(true);
    else if (act === 'toggleHeat') { craft.showHeatmap = !(craft.showHeatmap !== false); craft.version++; sfx.click(); updateHud(performance.now() + 200); }
    else if (act === 'rework') doRework();
    else if (act === 'deliver') deliver();
    else if (act === 'failOrder') failOrder();
    else if (act === 'nextday') nextDay();
    else if (act === 'adDoubleTips') { grantAdDoubleTips(btn); }
    else if (act === 'restartGame') restartGame();
    else if (act === 'closeReport') {
      if (btn.classList.contains('modalMask') && e.target !== btn) return;
      S.lastReport = null; saveNow(); sfx.chime(true); render();
      const ev = currentEvent();
      if (S.loan && loanDaysLeft() <= 1) {
        toast(`贷款明日到期，请备足 ${fmt(loanDue())} 币`, 'high');
      } else if (ev.id !== 'steady' && (Math.abs(ev.priceDelta || 0) >= 80 || ev.kind === 'bad')) {
        toast(`今日行情：${ev.title}（${ev.tag}）`, 'medium');
      }
    }
    else if (act === 'sound') { sfx.toggle(); S.audio = sfx.enabled; saveNow(); render(); }
  });
}

// ================= 启动 =================
window.addEventListener('error', (e) => logClientError('error', (e && (e.message || (e.error && e.error.message))) || 'unknown'));
window.addEventListener('unhandledrejection', (e) => logClientError('rejection', (e && e.reason && (e.reason.message || e.reason)) || 'unknown'));
async function boot() {
  bind();
  let hasGL = false;
  try { const c = document.createElement('canvas'); hasGL = !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl'))); } catch (e) { hasGL = false; }
  let THREE = null;
  if (hasGL) {
    try {
      THREE = await Promise.race([import('./three.module.min.js'), new Promise((_, rej) => setTimeout(() => rej(new Error('three timeout')), 3000))]);
    } catch (e) { THREE = null; }
  }
  if (THREE && typeof THREE.WebGLRenderer === 'function') {
    try {
      const mod = await import('./scene3d.js?v=20261218n');
      scene = mod.createScene3D(THREE, $('stage'), craft, CFG);
      sceneMode = '3d';
    } catch (e) { console.warn('3D 初始化失败，切换 2D 备用模式', e); THREE = null; }
  }
  if (!THREE) {
    scene = createScene2D($('stage'), craft, CFG);
    sceneMode = '2d'; $('badge2d').classList.remove('hidden');
  }
  if (S.active) { rebuildCraftFromActive(); mode = HANDS_STAGES.includes(stage) ? 'tools' : 'work'; }
  else mode = 'shop';
  render();
  if (window.__jjStorageFailed) {
    window.__jjStorageFailed = false;
    try { toast('存档失败：设备存储空间不足或被禁用，请清理后重试', 'high'); } catch (e) {}
  }
  requestAnimationFrame((t) => { lastT = t; frame(t); });
}

const DEBUG_API = location.hostname === '127.0.0.1' || location.hostname === 'localhost' || /[?&]debug=1/.test(location.search);
if (DEBUG_API) window.__jjxp = {
  get S() { return S; }, get mode() { return mode; }, get stage() { return stage; },
  get sceneMode() { return sceneMode; }, get craft() { return craft; }, get result() { return result; },
  get scene() { return scene; }, CFG, get pointer() { return pointer; },
  set result(v) { result = v; },
  rework: doRework, deliver, failOrder, pickTool, nextDay, restartGame,
  track, get events() { return analyticsEvents; },
  platform: platformApi,
  get errors() { try { return JSON.parse(jjStorage.get(ERR_KEY) || '[]'); } catch (e) { return []; } },
  debugRender: render, debugHaggle: negotiateCustomer, debugEnterRecovery: enterRecovery, get debugRec() { return rec; },
  debugStage: (st) => { if (!S.active) return; stage = st; live = null; mode = 'work'; render(); },
  debugToResult: toResult
};

boot();


