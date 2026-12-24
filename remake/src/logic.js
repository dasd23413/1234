// 《金匠小铺》V3 · 纯经营逻辑（无 DOM / 无 Three.js 依赖，可单测）
// 因果链总纲：设计决定难度/成本/品质上限 -> 工序表现与缺陷决定检验品质 ->
// 品质相对顾客要求决定实际支付与口碑 -> 口碑决定后续顾客池与订单质量。
// 本文件管存档与品类/金属/工序等基础表；设计/订单/经济/技能/事件各有模块。

import { defaultSkills, skillEntry } from './skills.js';

export const SAVE_KEY = 'aurum_remake_v3';
export const V2_SAVE_KEY = 'aurum_remake_v1';
export const OLD_SAVE_KEY = 'aurum_save_v2';

/** 当日金价的均值回归锚点（元/克，24K 口径）。 */
export const GOLD_PRICE_ANCHOR = 520;

export const CATEGORIES = {
  ring:     { name: '戒指',     baseFee: 420,  material: 6,  baseDifficulty: 3.0, stages: ['melt', 'cast', 'quench', 'forge', 'shape', 'engrave', 'polish'], unlockRep: 0 },
  bangle:   { name: '手镯',     baseFee: 680,  material: 14, baseDifficulty: 3.5, stages: ['melt', 'cast', 'quench', 'forge', 'shape', 'engrave', 'polish'], unlockRep: 0 },
  pendant:  { name: '吊坠',     baseFee: 560,  material: 5,  baseDifficulty: 3.0, stages: ['melt', 'cast', 'quench', 'forge', 'shape', 'set', 'polish'], unlockRep: 0 },
  earrings: { name: '耳环',     baseFee: 520,  material: 4,  baseDifficulty: 3.5, stages: ['melt', 'cast', 'quench', 'forge', 'shape', 'set', 'polish'], unlockRep: 30 },
  necklace: { name: '项链',     baseFee: 980,  material: 11, baseDifficulty: 4.5, stages: ['melt', 'cast', 'quench', 'forge', 'shape', 'engrave', 'set', 'polish'], unlockRep: 70 },
  gemRing:  { name: '宝石戒指', baseFee: 1250, material: 7,  baseDifficulty: 4.0, stages: ['melt', 'cast', 'quench', 'forge', 'shape', 'engrave', 'set', 'polish'], unlockRep: 120 },
};

export const METALS = {
  gold:      { name: '黄金',   pricePerGram: 520, feeMult: 1.0,  purityKey: 'gold24' },
  roseGold:  { name: '玫瑰金', pricePerGram: 500, feeMult: 1.05, purityKey: 'gold18' },
  whiteGold: { name: '白金',   pricePerGram: 560, feeMult: 1.12, purityKey: 'gold18' },
  silver:    { name: '银',     pricePerGram: 42,  feeMult: 0.55, purityKey: 'silver' },
  copper:    { name: '铜',     pricePerGram: 18,  feeMult: 0.4,  purityKey: 'silver' },
};

export const GEM_IDS = ['sapphire', 'ruby', 'emerald', 'amethyst', 'topaz', 'aquamarine'];
export const GEM_COLORS = [0x2e7fd9, 0xd92e4a, 0x2ed98a, 0x9a4ae0, 0xf2b134, 0x37c8d9];
export const GEM_NAMES = ['蓝宝石', '红宝石', '祖母绿', '紫水晶', '黄水晶', '海蓝宝'];

export const STAGE_NAMES = {
  melt: '熔金控温', cast: '浇铸成型', quench: '淬火定性', forge: '锻打成形',
  shape: '塑形弯曲', engrave: '精雕纹样', set: '宝石镶嵌', polish: '抛光去痕',
};

export const STAGE_HINTS = {
  melt: '盯住金水颜色：暗红未透、亮黄正好、发白过热。过热会烧损克重，宁可分段加热也别一口气冲过头。',
  cast: '选对模具，控制浇注角度与流速：一气呵成不中断，断流会留冷隔，太快会卷气孔。',
  quench: '看准工件颜色选冷却时机：太早开裂、太晚发软。淬得对，后面锻打才吃得住力。',
  forge: '跟着节奏落锤，先定大形再修局部；同一处连打过度会变薄开裂，落点越准形越正。',
  shape: '选对工具控制弯曲角度，对着目标轮廓一点点靠；一次弯过头再掰回来，金属会疲劳。',
  engrave: '先规划纹样位置再下刀，深度均匀：太浅抛光就磨没，太深伤结构。沿轨迹稳住手腕。',
  set: '宝石摆正再落座，爪位逐个收紧：偏一分就歪，收太狠会崩边。落座后轻晃确认不松动。',
  polish: '先粗后细、控制压力：划痕要逐道去掉，压太重会磨掉纹样与棱角，光泽是磨出来的不是压出来的。',
};

const CUSTOMER_NAMES = ['林小姐', '陈先生', '苏婆婆', '阿哲', '小满', '顾太太', '老周', '唐小姐', '阿 May', '沈先生'];
const STORIES = [
  '这是给妈妈的生日礼物，想做得温润一点。',
  '下个月求婚，拜托一定要闪。',
  '旧首饰改新款，留个纪念。',
  '第一次给自己买首饰，想要有仪式感。',
  '女儿成人礼，希望她戴很多年。',
  '结婚十周年，想补一件像样的。',
  '工作室口碑很好，慕名而来。',
  '不赶时间，慢慢做，做细一点。',
];

export function defaultInventory() {
  return {
    gold24: 10, gold18: 30, silver: 40,
    gems: { sapphire: 2, ruby: 2, emerald: 2, amethyst: 2, topaz: 2, aquamarine: 2 },
    scrapGrams: 0,
  };
}

export function defaultSave() {
  return {
    version: 3, day: 1, cash: 12000, reputation: 0, xp: 0, level: 1,
    toolLevel: 1, ordersDone: 0, bestQuality: 0, muted: false, qualityMode: 'auto',
    migratedFromOld: false,
    inventory: defaultInventory(),
    goldPrice: GOLD_PRICE_ANCHOR,
    skills: defaultSkills(),
    chapter: 1, brandStyle: null, brandPoints: 0,
    shop: { furnace: 0, bench: 0, showcase: 0, expand: 0 },
    toolPenalty: 0, toolPenaltyDays: 0,
    stats: { earned: 0, spent: 0, defects: 0, perfectOrders: 0 },
    dayLedger: { income: 0, cost: 0, orders: 0 },
  };
}

const num = (v, fallback) => (Number.isFinite(v) ? v : fallback);

/** 把任意来源的存档碎片补全为合法 V3 存档（深合并嵌套字段，数值钳制）。 */
export function normalizeSave(partial) {
  const save = defaultSave();
  if (!partial || typeof partial !== 'object') return save;
  for (const key of ['day', 'cash', 'reputation', 'xp', 'level', 'toolLevel', 'ordersDone',
    'bestQuality', 'goldPrice', 'chapter', 'brandPoints', 'toolPenalty', 'toolPenaltyDays']) {
    if (Number.isFinite(partial[key])) save[key] = partial[key];
  }
  save.day = Math.max(1, Math.round(save.day));
  save.cash = Math.round(save.cash);
  save.reputation = Math.max(0, Math.round(save.reputation));
  save.toolLevel = Math.min(5, Math.max(1, Math.round(save.toolLevel)));
  save.ordersDone = Math.max(0, Math.round(save.ordersDone));
  save.bestQuality = Math.min(1, Math.max(0, save.bestQuality));
  save.goldPrice = Math.max(100, save.goldPrice);
  save.chapter = Math.max(1, Math.round(save.chapter));
  if (typeof partial.muted === 'boolean') save.muted = partial.muted;
  if (typeof partial.qualityMode === 'string') save.qualityMode = partial.qualityMode;
  if (typeof partial.migratedFromOld === 'boolean') save.migratedFromOld = partial.migratedFromOld;
  if (typeof partial.brandStyle === 'string' || partial.brandStyle === null) save.brandStyle = partial.brandStyle;
  if (partial.inventory && typeof partial.inventory === 'object') {
    for (const k of ['gold24', 'gold18', 'silver', 'scrapGrams']) {
      save.inventory[k] = Math.max(0, num(partial.inventory[k], save.inventory[k]));
    }
    if (partial.inventory.gems && typeof partial.inventory.gems === 'object') {
      for (const g of GEM_IDS) save.inventory.gems[g] = Math.max(0, Math.round(num(partial.inventory.gems[g], save.inventory.gems[g])));
    }
  }
  if (partial.skills && typeof partial.skills === 'object') {
    for (const id of Object.keys(save.skills)) save.skills[id] = skillEntry(partial.skills, id);
  }
  if (partial.shop && typeof partial.shop === 'object') {
    for (const k of Object.keys(save.shop)) save.shop[k] = Math.min(3, Math.max(0, Math.round(num(partial.shop[k], 0))));
  }
  if (partial.stats && typeof partial.stats === 'object') {
    for (const k of Object.keys(save.stats)) save.stats[k] = Math.max(0, num(partial.stats[k], 0));
  }
  if (partial.dayLedger && typeof partial.dayLedger === 'object') {
    for (const k of Object.keys(save.dayLedger)) save.dayLedger[k] = num(partial.dayLedger[k], 0);
  }
  save.version = 3;
  return save;
}

/** 深拷贝存档（各模块做不可变更新时共用）。 */
export function cloneSave(save) {
  return normalizeSave(JSON.parse(JSON.stringify(save || {})));
}

function parseRaw(raw) {
  if (!raw) return null;
  if (typeof raw === 'object') return raw;
  try { const s = JSON.parse(raw); return s && typeof s === 'object' ? s : null; } catch { return null; }
}

/**
 * 三级迁移：优先 V3（aurum_remake_v3），其次 V2 重制版（aurum_remake_v1），
 * 最后旧版（aurum_save_v2）。只读不删，绝不改写任何旧键。
 * 兼容旧两参调用 migrateSave(oldRaw, existingRaw)：第二参若是 version 3 按 V3 处理，
 * 若是 version 1 按 V2 处理。
 */
export function migrateSave(oldRaw, v2Raw, v3Raw) {
  const v3 = parseRaw(v3Raw);
  if (v3 && v3.version === 3) return normalizeSave(v3);
  const v2 = parseRaw(v2Raw);
  if (v2 && v2.version === 3) return normalizeSave(v2); // 旧两参调用传进来的 V3
  if (v3) return normalizeSave(v3); // 位置上是 V3 键但版本异常，仍优先保数据
  if (v2) {
    const save = normalizeSave({
      cash: v2.cash, day: v2.day, reputation: v2.reputation, toolLevel: v2.toolLevel,
      ordersDone: v2.ordersDone, xp: v2.xp, level: v2.level, bestQuality: v2.bestQuality,
      muted: v2.muted, qualityMode: v2.qualityMode,
    });
    save.migratedFromOld = false;
    return save;
  }
  const old = parseRaw(oldRaw);
  if (!old) return defaultSave();
  const save = normalizeSave({
    cash: old.cash, day: old.day, reputation: old.reputation, ordersDone: old.ordersDone,
  });
  save.migratedFromOld = true;
  return save;
}

export function unlockedCategories(save) {
  return Object.keys(CATEGORIES).filter((id) => save.reputation >= CATEGORIES[id].unlockRep);
}

/** 旧版订单生成（兼容保留；V3 流程请用 orders.createOrderV3）。 */
export function createOrder(rng, save) {
  const cats = unlockedCategories(save);
  const category = cats[Math.floor(rng() * cats.length)];
  const metalIds = Object.keys(METALS);
  const weights = metalIds.map((m) => (m === 'gold' ? 5 : m === 'silver' || m === 'copper' ? 1.2 : 1 + save.reputation / 80));
  let roll = rng() * weights.reduce((a, b) => a + b, 0);
  let metal = 'gold';
  for (let i = 0; i < metalIds.length; i++) { roll -= weights[i]; if (roll <= 0) { metal = metalIds[i]; break; } }
  const gemIndex = Math.floor(rng() * GEM_COLORS.length);
  const difficulty = 1 + Math.floor(rng() * 3);
  const cat = CATEGORIES[category];
  const materialCost = Math.round(cat.material * METALS[metal].pricePerGram * 0.12);
  const reward = Math.round(cat.baseFee * METALS[metal].feeMult * (0.9 + difficulty * 0.18) * (1 + save.toolLevel * 0.04));
  return {
    id: `ord_${Math.floor(rng() * 1e9).toString(36)}`,
    customerName: CUSTOMER_NAMES[Math.floor(rng() * CUSTOMER_NAMES.length)],
    story: STORIES[Math.floor(rng() * STORIES.length)],
    category, categoryName: cat.name, metal, metalName: METALS[metal].name,
    gemColor: GEM_COLORS[gemIndex], gemName: GEM_NAMES[gemIndex],
    stages: [...cat.stages], difficulty, materialCost, reward,
    seed: 1 + Math.floor(rng() * 9999),
  };
}

export function qualityTier(q) {
  if (q >= 0.92) return { id: 'master', name: '大师之作', payMult: 1.5, rep: 14 };
  if (q >= 0.8) return { id: 'excellent', name: '精工细作', payMult: 1.25, rep: 9 };
  if (q >= 0.65) return { id: 'good', name: '做工扎实', payMult: 1.0, rep: 6 };
  if (q >= 0.45) return { id: 'fair', name: '差强人意', payMult: 0.78, rep: 2 };
  return { id: 'poor', name: '顾客皱眉', payMult: 0.55, rep: -3 };
}

export function paymentFor(order, quality) {
  const tier = qualityTier(quality);
  const gross = Math.round(order.reward * tier.payMult);
  return { tier, gross, net: gross - order.materialCost };
}

/** 旧版结算（兼容保留；V3 流程请用 orders.settleOrder）。 */
export function applyResult(save, order, stageScores) {
  const scores = stageScores.length ? stageScores : [0.5];
  const quality = scores.reduce((a, b) => a + b, 0) / scores.length;
  const { tier, gross, net } = paymentFor(order, quality);
  const next = cloneSave(save);
  next.cash += net;
  next.reputation = Math.max(0, next.reputation + tier.rep);
  next.xp += Math.round(20 + quality * 40);
  next.level = 1 + Math.floor(next.xp / 200);
  next.ordersDone += 1;
  next.bestQuality = Math.max(next.bestQuality, quality);
  const newlyUnlocked = Object.keys(CATEGORIES).filter(
    (id) => save.reputation < CATEGORIES[id].unlockRep && next.reputation >= CATEGORIES[id].unlockRep,
  );
  return { save: next, quality, tier, gross, net, newlyUnlocked };
}

export function toolUpgradeCost(save) {
  return 1500 * save.toolLevel;
}

export function upgradeTool(save) {
  const cost = toolUpgradeCost(save);
  if (save.cash < cost || save.toolLevel >= 5) return { ok: false, save, cost };
  const next = cloneSave(save);
  next.cash -= cost;
  next.toolLevel += 1;
  next.stats.spent += cost;
  return { ok: true, cost, save: next };
}

/**
 * 日结：扣租金、进入下一天、重置当日账本、工具带伤天数递减。
 * 租金随天数与章节上涨——扩建/升级的收益必须跑赢租金，这才是经营压力。
 * dayLedger 为当日经济账（收入=实际支付，成本=材料成本+租金），采购是库存转换不入账。
 */
export function endDay(save) {
  const next = cloneSave(save);
  const rent = 300 + (next.day - 1) * 40 + (next.chapter - 1) * 200;
  const ledger = { ...next.dayLedger };
  next.cash -= rent;
  next.day += 1;
  next.dayLedger = { income: 0, cost: 0, orders: 0 };
  if (next.toolPenaltyDays > 0) {
    next.toolPenaltyDays -= 1;
    if (next.toolPenaltyDays === 0) next.toolPenalty = 0;
  }
  return { rent, ledger, save: next };
}

/** 有效工具等级（工具损坏带伤时临时 -1，下限 1），processes 容错计算应读它。 */
export function effectiveToolLevel(save) {
  return Math.max(1, (save.toolLevel || 1) - (save.toolPenalty || 0));
}
