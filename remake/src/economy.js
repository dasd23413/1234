// 《金匠小铺》V3 · 经济与店铺经营（纯逻辑，可单测）
// 因果定位：金价每天变，囤货/采购时机真实影响成本；库存不足就开不了工；
// 损耗回收成废料可再卖；店铺升级与品牌风格真实改变容错、口碑收益与顾客池。

import { cloneSave, GOLD_PRICE_ANCHOR } from './logic.js';
import { getDesignOption } from './design.js';
import { skillLevelOf } from './skills.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const round1 = (v) => Math.round(v * 10) / 10;

/** 明日金价：日波动 ±6% 内，均值回归到锚点 520——涨多了会回落，跌多了会反弹。 */
export function nextGoldPrice(rng, prev) {
  const base = Number.isFinite(prev) && prev > 0 ? prev : GOLD_PRICE_ANCHOR;
  const drift = ((GOLD_PRICE_ANCHOR - base) / GOLD_PRICE_ANCHOR) * 0.25;
  const changePct = clamp(drift + (rng() * 2 - 1) * 0.05, -0.06, 0.06);
  const price = Math.max(100, Math.round(base * (1 + changePct)));
  return {
    price,
    changePct: Math.round(changePct * 10000) / 10000,
    trend: changePct > 0.003 ? 'up' : changePct < -0.003 ? 'down' : 'flat',
  };
}

/** 某纯度当日克价（元/克）。 */
export function metalPricePerGram(save, purityKey) {
  const purity = getDesignOption('purities', purityKey === 'gold24' ? '24k' : purityKey === 'gold18' ? '18k' : 'silver');
  return (save.goldPrice || GOLD_PRICE_ANCHOR) * purity.coeff;
}

function fail(save, message) {
  return { ok: false, save, cost: 0, message };
}

/** 采购金属：现金与库存真实增减，钱不够不改存档。 */
export function buyMetal(save, purityKey, grams) {
  if (!['gold24', 'gold18', 'silver'].includes(purityKey) || !(grams > 0)) {
    return fail(save, '采购参数不对，检查纯度与克数。');
  }
  const cost = Math.ceil(metalPricePerGram(save, purityKey) * grams);
  if (save.cash < cost) return fail(save, `现金不足：买 ${grams}g 需要 ¥${cost.toLocaleString()}，手头只有 ¥${save.cash.toLocaleString()}。`);
  const next = cloneSave(save);
  next.cash -= cost;
  next.inventory[purityKey] = round1(next.inventory[purityKey] + grams);
  next.stats.spent += cost;
  const label = { gold24: '足金', gold18: '18K 金', silver: '银料' }[purityKey];
  return { ok: true, save: next, cost, message: `购入${label} ${grams}g，花费 ¥${cost.toLocaleString()}（克价 ¥${Math.round(metalPricePerGram(save, purityKey))}）。` };
}

/** 出售废料：按当日金价 6 折回收（混合废料要提纯，折价是真实成本）。 */
export function sellScrap(save) {
  const grams = save.inventory.scrapGrams || 0;
  if (grams <= 0) return fail(save, '没有可回收的废料。');
  const gain = Math.round(grams * (save.goldPrice || GOLD_PRICE_ANCHOR) * 0.6);
  const next = cloneSave(save);
  next.cash += gain;
  next.inventory.scrapGrams = 0;
  return { ok: true, save: next, cost: -gain, gain, message: `出售废料 ${grams}g，回收 ¥${gain.toLocaleString()}。` };
}

export function buyGem(save, gemType, count) {
  const gem = getDesignOption('gemTypes', gemType);
  if (gem.id !== gemType || !(count > 0)) return fail(save, '宝石种类或数量不对。');
  const cost = gem.price * Math.round(count);
  if (save.cash < cost) return fail(save, `现金不足：${count} 颗${gem.name}需要 ¥${cost.toLocaleString()}。`);
  const next = cloneSave(save);
  next.cash -= cost;
  next.inventory.gems[gemType] += Math.round(count);
  next.stats.spent += cost;
  return { ok: true, save: next, cost, message: `购入${gem.name} ×${Math.round(count)}，花费 ¥${cost.toLocaleString()}。` };
}

/** 开工前查库存：缺什么、缺多少，一目了然。 */
export function checkInventory(save, design, evaluation) {
  const missing = [];
  const purity = getDesignOption('purities', design.purity);
  const haveMetal = save.inventory[purity.inventoryKey] || 0;
  if (haveMetal < evaluation.grams) {
    missing.push({
      kind: 'metal', key: purity.inventoryKey, label: purity.name,
      need: evaluation.grams, have: haveMetal,
    });
  }
  if (evaluation.gemCount > 0) {
    const haveGem = save.inventory.gems[design.gemType] || 0;
    if (haveGem < evaluation.gemCount) {
      missing.push({
        kind: 'gem', key: design.gemType, label: getDesignOption('gemTypes', design.gemType).name,
        need: evaluation.gemCount, have: haveGem,
      });
    }
  }
  return { ok: missing.length === 0, missing };
}

/**
 * 开工扣料：金属与宝石真实减少；制作损耗的 70% 回收为废料（可再卖），
 * 其余 30% 是烧损/粉尘的真实损耗——技能越高损耗越小，回收的钱就越多。
 */
export function consumeInventory(save, design, evaluation, workpiece) {
  const next = cloneSave(save);
  const purity = getDesignOption('purities', design.purity);
  const consumedGrams = Math.min(next.inventory[purity.inventoryKey] || 0, evaluation.grams);
  next.inventory[purity.inventoryKey] = round1((next.inventory[purity.inventoryKey] || 0) - consumedGrams);
  if (evaluation.gemCount > 0) {
    next.inventory.gems[design.gemType] = Math.max(0, (next.inventory.gems[design.gemType] || 0) - evaluation.gemCount);
  }
  const loss = workpiece?.lossGrams || 0;
  const recycledScrap = round1(loss * 0.7);
  next.inventory.scrapGrams = round1(next.inventory.scrapGrams + recycledScrap);
  return { save: next, consumedGrams, recycledScrap };
}

// ---------------------------------------------------------------- 章节

export const CHAPTERS = [
  { id: 1, name: '小工作室', repGoal: 0, ordersGoal: 0, unlock: '开张营业，靠手艺攒下第一批口碑。' },
  { id: 2, name: '街区名店', repGoal: 60, ordersGoal: 15, unlock: '解锁剧情订单与传承修复，街坊开始慕名而来。' },
  { id: 3, name: '设计师品牌', repGoal: 180, ordersGoal: 40, unlock: '可以确立品牌风格，高级收藏顾客主动上门。' },
  { id: 4, name: '传世工坊', repGoal: 400, ordersGoal: 90, unlock: '成为城市手艺名片，传世之作从这里诞生。' },
];

export function chapterFor(save) {
  let current = CHAPTERS[0];
  for (const ch of CHAPTERS) {
    if (save.reputation >= ch.repGoal && save.ordersDone >= ch.ordersGoal) current = ch;
  }
  return current.id;
}

export function checkChapter(save) {
  const chapter = chapterFor(save);
  if (chapter > (save.chapter || 1)) {
    const next = cloneSave(save);
    next.chapter = chapter;
    const info = CHAPTERS[chapter - 1];
    return {
      chapter, advanced: true, save: next,
      message: `店铺晋升为「${info.name}」！${info.unlock}`,
    };
  }
  return { chapter: save.chapter || chapter, advanced: false, save, message: '' };
}

// ---------------------------------------------------------------- 工艺路线

export const ROUTES = {
  standard: { id: 'standard', name: '标准工艺', desc: '按部就班，品质与工时平衡。', hoursMult: 1, qualityCapDelta: 0, difficultyDelta: 0, lossMult: 1, laborMult: 1, toleranceDelta: 0 },
  fine: { id: 'fine', name: '精工细作', desc: '放慢节奏逐道打磨：品质上限更高、损耗更低，但工时翻倍且容错更严。', hoursMult: 1.6, qualityCapDelta: 0.04, difficultyDelta: 0.8, lossMult: 0.7, laborMult: 1.2, toleranceDelta: -0.05 },
  express: { id: 'express', name: '赶工交付', desc: '抢时间：工时大减，但品质上限低、损耗高，适合紧急单。', hoursMult: 0.55, qualityCapDelta: -0.08, difficultyDelta: 0.3, lossMult: 1.6, laborMult: 0.9, toleranceDelta: 0.03 },
  heritage: { id: 'heritage', name: '古法工艺', desc: '老手艺慢工：品质上限最高，唯锻造功底深厚者可驾驭（锻造技能 ≥3）。', hoursMult: 1.4, qualityCapDelta: 0.06, difficultyDelta: 1.2, lossMult: 0.6, laborMult: 1.35, toleranceDelta: -0.03, requiresForgeLevel: 3 },
};

export function routeById(id) {
  return ROUTES[id] || ROUTES.standard;
}

export function routeUnlocked(routeId, skills) {
  const route = routeById(routeId);
  if (route.id !== routeId) return false;
  return skillLevelOf(skills, 'forge') >= (route.requiresForgeLevel || 1);
}

/** 把工艺路线套到设计评估上：品质上限/工时/难度/损耗/工费一起变，逼玩家做取舍。 */
export function applyRoute(evaluation, routeId) {
  const route = routeById(routeId);
  const laborFee = Math.round(evaluation.laborFee * route.laborMult);
  return {
    ...evaluation,
    route: route.id,
    qualityCap: Math.round(clamp(evaluation.qualityCap + route.qualityCapDelta, 0.5, 0.995) * 1000) / 1000,
    hours: round1(evaluation.hours * route.hoursMult),
    difficulty: round1(clamp(evaluation.difficulty + route.difficultyDelta, 1, 10)),
    effectiveDifficulty: round1(clamp(evaluation.effectiveDifficulty + route.difficultyDelta, 1, 10)),
    lossMult: Math.round((evaluation.lossMult || 1) * route.lossMult * 100) / 100,
    laborFee,
    suggestedPrice: Math.round((evaluation.materialCost + laborFee) * 1.15),
    toleranceDelta: route.toleranceDelta,
  };
}

// ---------------------------------------------------------------- 店铺升级

export const SHOP_UPGRADES = {
  furnace: { id: 'furnace', name: '熔炼设备', desc: '更稳的炉温控制，熔金工序容错扩大。', maxLevel: 3, baseCost: 2500 },
  bench: { id: 'bench', name: '专业工作台', desc: '稳固台面与趁手工具，锻打/塑形容错扩大。', maxLevel: 3, baseCost: 2200 },
  showcase: { id: 'showcase', name: '展示柜', desc: '好作品被看见：口碑获取提升，高级顾客更愿意进门。', maxLevel: 3, baseCost: 3000 },
  expand: { id: 'expand', name: '店铺扩建', desc: '多一个接待位，每日顾客 +1（基础 3 位，上限 6 位）。', maxLevel: 3, baseCost: 5000 },
};

export function shopUpgradeCost(save, id) {
  const up = SHOP_UPGRADES[id];
  if (!up) return Infinity;
  const level = save.shop?.[id] || 0;
  return Math.round(up.baseCost * Math.pow(1.8, level));
}

export function buyShopUpgrade(save, id) {
  const up = SHOP_UPGRADES[id];
  if (!up) return { ok: false, save, cost: 0, message: '没有这项升级。' };
  const level = save.shop?.[id] || 0;
  if (level >= up.maxLevel) return { ok: false, save, cost: 0, message: `「${up.name}」已升到最高等级。` };
  const cost = shopUpgradeCost(save, id);
  if (save.cash < cost) return { ok: false, save, cost, message: `现金不足：升级「${up.name}」需要 ¥${cost.toLocaleString()}。` };
  const next = cloneSave(save);
  next.cash -= cost;
  next.shop[id] = level + 1;
  next.stats.spent += cost;
  return { ok: true, save: next, cost, message: `「${up.name}」升到 Lv${level + 1}，${up.desc}` };
}

/** 店铺升级的实际玩法效果（processes/game 必须读这里，升级才不是假按钮）。 */
export function shopEffects(save) {
  const shop = save.shop || {};
  return {
    meltTolerance: Math.min(0.18, (shop.furnace || 0) * 0.06),
    forgeTolerance: Math.min(0.18, (shop.bench || 0) * 0.06),
    repMult: 1 + (shop.showcase || 0) * 0.15,
    ordersPerDay: Math.min(6, 3 + (shop.expand || 0)),
    collectorBonus: (shop.showcase || 0) * 0.5,
  };
}

// ---------------------------------------------------------------- 品牌风格

export const BRAND_STYLES = {
  classic: { id: 'classic', name: '经典传承', desc: '老字号气质：传承修复与纪念礼物顾客更信任你，预算更宽裕。', favoredTypes: ['heirloom', 'gift'], weightMult: 1.8, budgetMult: 1.1 },
  wedding: { id: 'wedding', name: '婚嫁专长', desc: '婚戒口碑在外：婚嫁与纪念订单增多，顾客愿为仪式感付费。', favoredTypes: ['wedding', 'gift'], weightMult: 1.9, budgetMult: 1.12 },
  modern: { id: 'modern', name: '现代设计', desc: '设计感招牌：收藏与剧情顾客慕名而来，预算上限更高。', favoredTypes: ['collector', 'story'], weightMult: 1.8, budgetMult: 1.15 },
};

export function setBrandStyle(save, id) {
  if (id !== null && !BRAND_STYLES[id]) return { ok: false, save, message: '没有这种品牌风格。' };
  const next = cloneSave(save);
  next.brandStyle = id;
  return {
    ok: true, save: next,
    message: id ? `品牌定位确立为「${BRAND_STYLES[id].name}」：${BRAND_STYLES[id].desc}` : '已取消品牌定位。',
  };
}

/** 品牌风格对某类订单的权重/预算修正（orders.createOrderV3 读取）。 */
export function brandEffect(save, orderType) {
  const style = BRAND_STYLES[save.brandStyle];
  if (!style || !style.favoredTypes.includes(orderType)) return { weightMult: 1, budgetMult: 1 };
  return { weightMult: style.weightMult, budgetMult: style.budgetMult };
}
