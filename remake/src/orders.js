// 《金匠小铺》V3 · 订单系统（纯逻辑，可单测）
// 因果定位：口碑/章节/品牌/展示柜决定顾客池——口碑差只有普通单压价，口碑好
// 高级顾客带着高预算与高品质要求上门；谈话能抬预算但也抬期望，交付达不到期望
// 就打折扣口碑；结算品质真实决定实际支付、口碑涨跌与后续顾客质量。

import { CATEGORIES, METALS, GEM_COLORS, GEM_NAMES, cloneSave, qualityTier, unlockedCategories } from './logic.js';
import { defaultDesign, evaluateDesign, getDesignOption } from './design.js';
import { brandEffect, shopEffects } from './economy.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export const ORDER_TYPES = {
  normal:    { id: 'normal', name: '普通定制', feeMult: 1.0, budgetMult: 1.02, qualityReq: 0.6, expectation: 0.55, weight: 40, desc: '日常定制，预算实在，要求适中。' },
  gift:      { id: 'gift', name: '纪念礼物', feeMult: 1.1, budgetMult: 1.12, qualityReq: 0.65, expectation: 0.62, weight: 20, desc: '送人的心意，讲究寓意与体面。' },
  wedding:   { id: 'wedding', name: '婚戒定制', feeMult: 1.25, budgetMult: 1.18, qualityReq: 0.78, expectation: 0.72, weight: 14, unlockRep: 20, desc: '一辈子的信物，预算宽裕但眼光挑剔。' },
  heirloom:  { id: 'heirloom', name: '传承修复', feeMult: 1.2, budgetMult: 1.2, qualityReq: 0.75, expectation: 0.7, weight: 8, unlockRep: 50, desc: '旧物承载家族记忆，做坏了没法重来。' },
  collector: { id: 'collector', name: '高级收藏', feeMult: 1.6, budgetMult: 1.45, qualityReq: 0.85, expectation: 0.8, weight: 5, unlockRep: 80, desc: '收藏家出价大方，但只认真正的精工。' },
  urgent:    { id: 'urgent', name: '限时紧急', feeMult: 1.35, budgetMult: 1.32, qualityReq: 0.62, expectation: 0.55, weight: 10, unlockRep: 30, desc: '赶时间，愿意加钱，品质要求相对宽容。' },
  story:     { id: 'story', name: '剧情委托', feeMult: 1.3, budgetMult: 1.18, qualityReq: 0.72, expectation: 0.68, weight: 6, unlockChapter: 2, desc: '带着故事上门的客人，做好了口碑传千里。' },
};

/** 声望与章节解锁高级订单类型，返回类型 id 数组。 */
export function availableOrderTypes(save) {
  return Object.values(ORDER_TYPES)
    .filter((t) => save.reputation >= (t.unlockRep || 0) && (save.chapter || 1) >= (t.unlockChapter || 1))
    .map((t) => t.id);
}

const CUSTOMER_NAMES = ['林小姐', '陈先生', '苏婆婆', '阿哲', '小满', '顾太太', '老周', '唐小姐', '阿 May', '沈先生', '陆女士', '江先生'];
const STORIES = {
  normal: ['想给自己添一件像样的首饰，日常戴。', '旧款式看腻了，想重新定制一件。', '第一次定制首饰，有点期待也有点紧张。'],
  gift: ['这是给妈妈的生日礼物，想做得温润一点。', '女儿成人礼，希望她戴很多年。', '结婚十周年，想补一件像样的。'],
  wedding: ['下个月求婚，拜托一定要闪。', '婚期定在秋天，想提前把戒指做好。', '她喜欢简洁但有细节的设计。'],
  heirloom: ['这是外婆留下的，想修复成能戴的样子。', '旧首饰改新款，留个纪念。', '传了三代的东西，千万别做坏。'],
  collector: ['工作室口碑很好，慕名而来，不赶时间。', '想收藏一件能传下去的作品。', '我看过你之前的作品，这次想要更进一步。'],
  urgent: ['明天就要送人，能不能加急？加钱也行。', '活动提前了，拜托赶一赶。'],
  story: ['这件首饰背后有个故事，想请你帮我把它做出来。', '有人托我把这份心意，变成能戴在身上的东西。'],
};

const TALK_POOL = [
  { id: 'craft', label: '讲清工艺与用料', reply: '听你这么一说，确实值这个价。', priceMult: 1.08, expectationDelta: 0.08 },
  { id: 'story', label: '聊聊这件首饰的故事', reply: '你懂我想要的感觉，就交给你了。', priceMult: 1.04, expectationDelta: 0.03 },
  { id: 'discount', label: '主动让利', reply: '那就这么定了，不用做得太复杂。', priceMult: 0.92, expectationDelta: -0.06 },
  { id: 'rush', label: '承诺优先赶工', reply: '太好了，时间上就拜托了。', priceMult: 1.1, expectationDelta: 0.1 },
  { id: 'showcase', label: '展示过往作品', reply: '这做工我放心，预算可以再宽一点。', priceMult: 1.06, expectationDelta: 0.06 },
];

function pickWeighted(rng, entries) {
  let roll = rng() * entries.reduce((a, e) => a + e.weight, 0);
  for (const e of entries) { roll -= e.weight; if (roll <= 0) return e.id; }
  return entries[entries.length - 1].id;
}

/**
 * 生成 V3 订单。预算锚定默认设计的建议价再乘类型系数——报价空间真实存在，
 * 但超预算报价接单率陡降（见 design.acceptChance）。口碑越高：高级类型概率
 * 上升、预算上浮、品质要求也同步提高，好顾客不是白来的。
 */
export function createOrderV3(rng, save) {
  const rep = save.reputation || 0;
  const effects = shopEffects(save);
  const typeEntries = availableOrderTypes(save).map((id) => {
    const t = ORDER_TYPES[id];
    let weight = t.weight;
    if (id === 'normal') weight *= Math.max(0.45, 1 - rep / 300);
    else weight *= 1 + rep / 120;
    if (id === 'collector') weight *= 1 + effects.collectorBonus;
    weight *= brandEffect(save, id).weightMult;
    return { id, weight };
  });
  const type = pickWeighted(rng, typeEntries);
  const typeInfo = ORDER_TYPES[type];

  const unlocked = unlockedCategories(save);
  let categoryPool = unlocked;
  if (type === 'wedding') categoryPool = unlocked.filter((c) => ['ring', 'gemRing'].includes(c));
  if (type === 'collector') categoryPool = unlocked.filter((c) => ['gemRing', 'necklace', 'bangle'].includes(c));
  if (!categoryPool.length) categoryPool = unlocked;
  const category = categoryPool[Math.floor(rng() * categoryPool.length)];

  const metalIds = (type === 'wedding' || type === 'collector')
    ? ['gold', 'roseGold', 'whiteGold'] : Object.keys(METALS);
  const metal = pickWeighted(rng, metalIds.map((m) => ({
    id: m,
    weight: m === 'gold' ? 5 : m === 'silver' || m === 'copper' ? 1.2 : 1 + rep / 80,
  })));

  const gemIndex = Math.floor(rng() * GEM_NAMES.length);
  const gemType = getDesignOption('gemTypes', ['sapphire', 'ruby', 'emerald', 'amethyst', 'topaz', 'aquamarine'][gemIndex]).id;
  const prefs = {
    profile: ['classic', 'classic', 'slim', 'bold', 'vintage'][Math.floor(rng() * 5)],
    pattern: ['none', 'vine', 'wave', 'star'][Math.floor(rng() * 4)],
    finish: ['mirror', 'mirror', 'matte', 'brushed'][Math.floor(rng() * 4)],
    gemType,
    purity: metal === 'silver' || metal === 'copper' ? 'silver' : (rng() < 0.25 ? '24k' : '18k'),
  };

  const order = {
    id: `ord_${Math.floor(rng() * 1e9).toString(36)}`,
    type, typeName: typeInfo.name,
    customerName: CUSTOMER_NAMES[Math.floor(rng() * CUSTOMER_NAMES.length)],
    story: STORIES[type][Math.floor(rng() * STORIES[type].length)],
    category, categoryName: CATEGORIES[category].name,
    metal, metalName: METALS[metal].name,
    gemType, gemColor: GEM_COLORS[gemIndex], gemName: GEM_NAMES[gemIndex],
    prefs,
    expectation: typeInfo.expectation,
    talked: false,
    seed: 1 + Math.floor(rng() * 9999),
  };

  const evaluation = evaluateDesign(defaultDesign(order), order, { goldPrice: save.goldPrice, skills: save.skills });
  const repBudgetFactor = 1 + Math.min(rep, 240) / 600; // 口碑 240 时预算 +40%
  order.budget = Math.round(
    evaluation.suggestedPrice * typeInfo.budgetMult * (0.95 + rng() * 0.25)
      * repBudgetFactor * brandEffect(save, type).budgetMult,
  );
  order.qualityReq = Math.round(clamp(typeInfo.qualityReq + rng() * 0.08 + Math.min(0.07, rep / 3000), 0.4, 0.95) * 100) / 100;
  order.deadlineDays = type === 'urgent' ? 1 : type === 'collector' || type === 'heirloom' ? 5 + Math.floor(rng() * 3) : 2 + Math.floor(rng() * 4);
  order.difficulty = evaluation.difficulty;
  order.stages = [...evaluation.stages]; // 占位：设计确认后由 evaluateDesign 覆盖
  order.materialCost = evaluation.materialCost;
  order.reward = order.budget;

  const talks = [...TALK_POOL];
  order.talkOptions = [];
  for (let i = 0; i < 3 && talks.length; i++) {
    order.talkOptions.push(talks.splice(Math.floor(rng() * talks.length), 1)[0]);
  }
  return order;
}

/** 沟通选择：抬预算必然抬期望——话说得越满，交付时越要兑现。只能谈一次。 */
export function applyTalk(order, optionId) {
  if (order.talked) return { ...order };
  const option = (order.talkOptions || []).find((t) => t.id === optionId);
  if (!option) return { ...order };
  return {
    ...order,
    budget: Math.round(order.budget * option.priceMult),
    reward: Math.round(order.budget * option.priceMult),
    expectation: Math.round(clamp((order.expectation ?? 0.6) + option.expectationDelta, 0.2, 0.98) * 100) / 100,
    talked: true,
    talkChoice: option.id,
  };
}

const LINES = {
  master: '顾客捧着成品看了又看：“这就是我想要的样子，甚至比想象中更好。”',
  excellent: '顾客满意地点头：“做工很扎实，下次还来找你。”',
  good: '顾客戴上试了试：“不错，就是这个感觉。”',
  fair: '顾客皱了皱眉：“和说好的有点差距……算了，先这样吧。”',
  poor: '顾客脸色不太好：“这做工，实在对不起这个价。”',
};

/**
 * 结算一单：实际支付由品质相对要求/期望决定——达标全额、超预期有小费、
 * 不达标打折、检验不通过大打折扣；口碑随品质真实涨跌，并经展示柜放大。
 * 现金入账为实际支付 gross（材料已在库存中扣减，采购时已付现）；
 * net = gross - 材料成本，为这一单的经济利润。
 */
export function settleOrder(save, order, design, evaluation, inspection, price) {
  const quality = clamp(inspection.quality, 0, 1);
  const req = order.qualityReq ?? 0.6;
  const expectation = order.expectation ?? 0.6;

  let payFactor;
  if (quality >= req) {
    payFactor = 1 + Math.min(0.15, (quality - req) * 0.5 + Math.max(0, quality - expectation) * 0.2);
  } else {
    payFactor = Math.max(0.35, 1 - (req - quality) * 1.4);
  }
  if (inspection.verdict === 'reject') payFactor *= 0.6;

  const gross = Math.round(price * payFactor);
  const materialCost = evaluation.materialCost;
  const net = gross - materialCost;
  const tier = qualityTier(quality);

  let repDelta = Math.round((quality - 0.6) * 24);
  if (inspection.verdict === 'pass' && ['collector', 'wedding', 'story', 'heirloom'].includes(order.type)) repDelta += 2;
  if (inspection.verdict === 'reject') repDelta -= 3;
  if (repDelta > 0) repDelta = Math.round(repDelta * shopEffects(save).repMult);
  repDelta = clamp(repDelta, -12, 18);

  const brandGain = quality >= 0.85 && ['collector', 'story', 'wedding', 'gift'].includes(order.type)
    ? (quality >= 0.92 ? 3 : 1) : 0;

  const next = cloneSave(save);
  next.cash += gross;
  next.reputation = Math.max(0, next.reputation + repDelta);
  next.xp += Math.round(20 + quality * 40);
  next.level = 1 + Math.floor(next.xp / 200);
  next.ordersDone += 1;
  next.bestQuality = Math.max(next.bestQuality, quality);
  next.brandPoints += brandGain;
  next.stats.earned += gross;
  next.stats.defects += inspection.defectCount || 0;
  if (quality >= 0.92) next.stats.perfectOrders += 1;
  next.dayLedger.income += gross;
  next.dayLedger.cost += materialCost;
  next.dayLedger.orders += 1;

  const newlyUnlocked = Object.keys(CATEGORIES).filter(
    (id) => save.reputation < CATEGORIES[id].unlockRep && next.reputation >= CATEGORIES[id].unlockRep,
  );

  return {
    save: next, gross, materialCost, net, repDelta, tier,
    line: LINES[tier.id], brandGain, payFactor: Math.round(payFactor * 1000) / 1000,
    newlyUnlocked,
  };
}
