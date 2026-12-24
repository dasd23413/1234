// 《金匠小铺》重制版 · 纯经营逻辑（无 DOM / 无 Three.js 依赖，可单测）

export const SAVE_KEY = 'aurum_remake_v1';
export const OLD_SAVE_KEY = 'aurum_save_v2';

export const CATEGORIES = {
  ring:     { name: '戒指',   baseFee: 420,  material: 6,  stages: ['melt', 'forge', 'engrave', 'polish'], unlockRep: 0 },
  bangle:   { name: '手镯',   baseFee: 680,  material: 14, stages: ['melt', 'forge', 'engrave', 'polish'], unlockRep: 0 },
  pendant:  { name: '吊坠',   baseFee: 560,  material: 5,  stages: ['melt', 'forge', 'set', 'polish'], unlockRep: 0 },
  earrings: { name: '耳环',   baseFee: 520,  material: 4,  stages: ['melt', 'forge', 'set', 'polish'], unlockRep: 30 },
  necklace: { name: '项链',   baseFee: 980,  material: 11, stages: ['melt', 'forge', 'engrave', 'set', 'polish'], unlockRep: 70 },
  gemRing:  { name: '宝石戒指', baseFee: 1250, material: 7, stages: ['melt', 'forge', 'engrave', 'set', 'polish'], unlockRep: 120 },
};

export const METALS = {
  gold:      { name: '黄金', pricePerGram: 520, feeMult: 1.0 },
  roseGold:  { name: '玫瑰金', pricePerGram: 500, feeMult: 1.05 },
  whiteGold: { name: '白金', pricePerGram: 560, feeMult: 1.12 },
  silver:    { name: '银', pricePerGram: 42, feeMult: 0.55 },
  copper:    { name: '铜', pricePerGram: 18, feeMult: 0.4 },
};

export const GEM_COLORS = [0x2e7fd9, 0xd92e4a, 0x2ed98a, 0x9a4ae0, 0xf2b134, 0x37c8d9];
export const GEM_NAMES = ['蓝宝石', '红宝石', '祖母绿', '紫水晶', '黄水晶', '海蓝宝'];

export const STAGE_NAMES = {
  melt: '熔炼浇铸', forge: '锻造成形', engrave: '手工雕刻', set: '宝石镶嵌', polish: '镜面抛光',
};

export const STAGE_HINTS = {
  melt: '按住升温，在金水亮黄时松开浇铸',
  forge: '跟着节奏点按，锤子落点越准越好',
  engrave: '按住拖动刻刀，沿金色轨迹走完纹样',
  set: '宝石摆到戒座正上方时点按落座',
  polish: '按住并左右拖动，让首饰贴着抛光轮',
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

export function defaultSave() {
  return {
    version: 1, day: 1, cash: 6000, reputation: 0, xp: 0, level: 1,
    toolLevel: 1, ordersDone: 0, bestQuality: 0, muted: false, qualityMode: 'auto',
    migratedFromOld: false,
  };
}

/** 从旧版存档迁移：只读旧键，绝不删除或改写旧存档。 */
export function migrateSave(oldRaw, existingRaw) {
  if (existingRaw) {
    try {
      const s = JSON.parse(existingRaw);
      if (s && s.version === 1) return { ...defaultSave(), ...s };
    } catch { /* 损坏则走迁移/新建 */ }
  }
  const save = defaultSave();
  if (!oldRaw) return save;
  try {
    const old = JSON.parse(oldRaw);
    if (!old || typeof old !== 'object') return save;
    if (Number.isFinite(old.cash)) save.cash = Math.max(0, Math.round(old.cash));
    if (Number.isFinite(old.day)) save.day = Math.max(1, Math.round(old.day));
    if (Number.isFinite(old.reputation)) save.reputation = Math.max(0, Math.round(old.reputation));
    if (Number.isFinite(old.ordersDone)) save.ordersDone = Math.max(0, Math.round(old.ordersDone));
    save.migratedFromOld = true;
    return save;
  } catch {
    return save;
  }
}

export function unlockedCategories(save) {
  return Object.keys(CATEGORIES).filter((id) => save.reputation >= CATEGORIES[id].unlockRep);
}

export function createOrder(rng, save) {
  const cats = unlockedCategories(save);
  const category = cats[Math.floor(rng() * cats.length)];
  const metalIds = Object.keys(METALS);
  // 黄金最常见，贵金属随声望提升权重
  const weights = metalIds.map((m) => (m === 'gold' ? 5 : m === 'silver' || m === 'copper' ? 1.2 : 1 + save.reputation / 80));
  let roll = rng() * weights.reduce((a, b) => a + b, 0);
  let metal = 'gold';
  for (let i = 0; i < metalIds.length; i++) { roll -= weights[i]; if (roll <= 0) { metal = metalIds[i]; break; } }
  const gemIndex = Math.floor(rng() * GEM_COLORS.length);
  const difficulty = 1 + Math.floor(rng() * 3); // 1..3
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

/** 结算一单，返回新存档与结算信息（纯函数，不改入参）。 */
export function applyResult(save, order, stageScores) {
  const scores = stageScores.length ? stageScores : [0.5];
  const quality = scores.reduce((a, b) => a + b, 0) / scores.length;
  const { tier, gross, net } = paymentFor(order, quality);
  const next = { ...save };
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
  return { ok: true, cost, save: { ...save, cash: save.cash - cost, toolLevel: save.toolLevel + 1 } };
}

export function endDay(save) {
  const rent = 300 + (save.day - 1) * 40;
  return { rent, save: { ...save, day: save.day + 1, cash: save.cash - rent } };
}
