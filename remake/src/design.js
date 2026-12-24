// 《金匠小铺》V3 · 设计系统（纯逻辑，可单测）
// 因果定位：设计不是换皮菜单。轮廓/纯度/宝石/镶嵌/纹样/表面处理每一项都真实改变
// 克重、材料成本、工时、制作难度与品质上限；简单设计便宜但上限低、做不出收藏级，
// 复杂设计贵且难，但只有它能冲到顾客的高品质要求。技能压低有效难度。

import { CATEGORIES, METALS, GEM_IDS, GEM_COLORS, GEM_NAMES, GOLD_PRICE_ANCHOR } from './logic.js';
import { skillLevelOf, stageSkill } from './skills.js';

export const DESIGN_OPTIONS = {
  profiles: [
    { id: 'classic', name: '经典', gramsMult: 1.0, difficulty: 0, feeMult: 1.0, qualityCapBonus: 0 },
    { id: 'slim',    name: '纤细', gramsMult: 0.8, difficulty: 0.6, feeMult: 1.05, qualityCapBonus: 0.01 },
    { id: 'bold',    name: '宽版', gramsMult: 1.35, difficulty: 0.4, feeMult: 1.15, qualityCapBonus: 0.02 },
    { id: 'vintage', name: '复古', gramsMult: 1.15, difficulty: 1.0, feeMult: 1.3, qualityCapBonus: 0.04 },
  ],
  // coeff 为相对当日 24K 金价的价格系数；银价随金价同比例浮动（简化模型）。
  purities: [
    { id: '24k', name: '足金 24K', inventoryKey: 'gold24', coeff: 1.0, difficulty: 0.5, qualityCapBonus: 0.01 },
    { id: '18k', name: '18K 金', inventoryKey: 'gold18', coeff: 0.75, difficulty: 0, qualityCapBonus: 0.02 },
    { id: 'silver', name: '925 银', inventoryKey: 'silver', coeff: 0.081, difficulty: -0.3, qualityCapBonus: -0.02 },
  ],
  gemTypes: GEM_IDS.map((id, i) => ({
    id, name: GEM_NAMES[i], color: GEM_COLORS[i],
    price: [680, 820, 900, 260, 320, 420][i],
  })),
  settings: [
    { id: 'none', name: '无镶嵌', difficulty: 0, fee: 0, qualityCapBonus: 0 },
    { id: 'prong', name: '爪镶', difficulty: 0.5, fee: 120, qualityCapBonus: 0.02 },
    { id: 'bezel', name: '包镶', difficulty: 0.8, fee: 180, qualityCapBonus: 0.03 },
    { id: 'pave', name: '密镶', difficulty: 1.6, fee: 350, qualityCapBonus: 0.05 },
  ],
  patterns: [
    { id: 'none', name: '无纹', difficulty: 0, fee: 0, qualityCapBonus: 0 },
    { id: 'vine', name: '藤蔓', difficulty: 0.7, fee: 150, qualityCapBonus: 0.03 },
    { id: 'wave', name: '水波', difficulty: 0.5, fee: 120, qualityCapBonus: 0.02 },
    { id: 'star', name: '星芒', difficulty: 0.9, fee: 180, qualityCapBonus: 0.035 },
    { id: 'custom', name: '定制字', difficulty: 1.4, fee: 300, qualityCapBonus: 0.05, requiresDesignLevel: 2 },
  ],
  finishes: [
    { id: 'mirror', name: '镜面', difficulty: 0.4, fee: 80, qualityCapBonus: 0.03 },
    { id: 'matte', name: '哑光', difficulty: 0.2, fee: 50, qualityCapBonus: 0.01 },
    { id: 'brushed', name: '拉丝', difficulty: 0.3, fee: 70, qualityCapBonus: 0.02 },
  ],
};

export function getDesignOption(kind, id) {
  const list = DESIGN_OPTIONS[kind] || [];
  return list.find((o) => o.id === id) || list[0];
}

export function patternUnlocked(patternId, skills) {
  const pattern = getDesignOption('patterns', patternId);
  if (!pattern || pattern.id !== patternId) return false;
  return skillLevelOf(skills, 'design') >= (pattern.requiresDesignLevel || 1);
}

/** 订单金属色 -> 默认纯度：金色系默认 18K（首饰常用），银/铜走银。 */
export function defaultPurityForMetal(metal) {
  return metal === 'silver' || metal === 'copper' ? 'silver' : '18k';
}

/** 按订单偏好生成默认设计（玩家随后可在设计台逐项改，每改一项价格/难度实时变）。 */
export function defaultDesign(order) {
  const prefs = order.prefs || {};
  const category = order.category || 'ring';
  const needsGem = category === 'pendant' || category === 'earrings' || category === 'necklace' || category === 'gemRing';
  const gemType = prefs.gemType || order.gemType || 'sapphire';
  return {
    category,
    profile: prefs.profile || 'classic',
    metal: order.metal || 'gold',
    purity: prefs.purity || defaultPurityForMetal(order.metal),
    gemType,
    gemCount: needsGem ? 1 : 0,
    setting: needsGem ? 'prong' : 'none',
    pattern: prefs.pattern || (category === 'pendant' || category === 'earrings' ? 'none' : 'vine'),
    finish: prefs.finish || 'mirror',
    size: 14,
  };
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const round1 = (v) => Math.round(v * 10) / 10;

/**
 * 设计评估：克重/成本/工费/建议价/工序/难度/品质上限一次算清。
 * ctx: { goldPrice, skills }
 */
export function evaluateDesign(design, order, ctx = {}) {
  const goldPrice = Number.isFinite(ctx.goldPrice) ? ctx.goldPrice : GOLD_PRICE_ANCHOR;
  const skills = ctx.skills || null;
  const category = design.category || order?.category || 'ring';
  const cat = CATEGORIES[category] || CATEGORIES.ring;
  const profile = getDesignOption('profiles', design.profile);
  const purity = getDesignOption('purities', design.purity);
  const setting = getDesignOption('settings', design.setting);
  const pattern = getDesignOption('patterns', design.pattern);
  const finish = getDesignOption('finishes', design.finish);
  const gem = getDesignOption('gemTypes', design.gemType);
  const metal = METALS[design.metal || order?.metal] || METALS.gold;

  const gemCount = setting.id === 'none' ? 0 : clamp(Math.round(design.gemCount || 0), 0, 12);
  const sizeFactor = 1 + clamp((design.size ?? 14) - 14, -6, 10) * 0.02;
  const grams = round1(cat.material * profile.gramsMult * sizeFactor);

  const difficulty = clamp(
    cat.baseDifficulty + profile.difficulty + purity.difficulty + setting.difficulty
      + pattern.difficulty + finish.difficulty + gemCount * 0.12 + Math.max(0, gemCount - 1) * 0.08,
    1, 10,
  );

  // 品质上限：基础 0.78，复杂/讲究的设计逐项抬高；简单设计再熟练也冲不到收藏级。
  let qualityCap = 0.78 + profile.qualityCapBonus + purity.qualityCapBonus
    + setting.qualityCapBonus + pattern.qualityCapBonus + finish.qualityCapBonus
    + Math.min(0.03, gemCount * 0.008);
  if (skills) qualityCap += Math.min(0.03, (skillLevelOf(skills, 'design') - 1) * 0.008);
  qualityCap = clamp(qualityCap, 0.6, 0.99);

  const metalCost = Math.round(grams * goldPrice * purity.coeff);
  const gemCost = gemCount * gem.price;
  const materialCost = metalCost + gemCost;
  const laborFee = Math.round(
    cat.baseFee * profile.feeMult * metal.feeMult * (1 + Math.max(0, difficulty - 3) * 0.12)
      + setting.fee + pattern.fee + finish.fee + gemCount * 60,
  );
  const suggestedPrice = Math.round((materialCost + laborFee) * 1.15);
  const hours = round1(1.5 + difficulty * 0.7 + gemCount * 0.3 + grams * 0.05);

  const stages = ['melt', 'cast', 'quench', 'forge', 'shape'];
  if (pattern.id !== 'none') stages.push('engrave');
  if (gemCount > 0) stages.push('set');
  stages.push('polish');

  // 有效难度：相关技能平均每高 1 级压 0.22，上限压 2.5——老手做复杂设计不费劲。
  let effectiveDifficulty = difficulty;
  if (skills) {
    const relevant = [...new Set(stages.map(stageSkill))];
    const avgLevel = relevant.reduce((a, id) => a + skillLevelOf(skills, id), 0) / relevant.length;
    effectiveDifficulty = clamp(difficulty - Math.min(2.5, Math.max(0, avgLevel - 1) * 0.22), 1, 10);
  }

  return {
    category, grams, gemCount, difficulty: round1(difficulty),
    effectiveDifficulty: round1(effectiveDifficulty),
    materialCost, laborFee, suggestedPrice, stages, qualityCap: Math.round(qualityCap * 1000) / 1000,
    hours, lossMult: 1,
    breakdown: { metalCost, gemCost, pricePerGram: Math.round(goldPrice * purity.coeff * 10) / 10, purityKey: purity.inventoryKey },
  };
}

/**
 * 顾客接受报价的概率 0.05..0.98。
 * 报价相对预算是主因（超预算陡降），相对建议价、顾客期望、以及设计品质上限
 * 能否达到其品质要求都会真实影响——拿简单设计报高价，顾客看得出来。
 */
export function acceptChance(evaluation, price, order) {
  const typeBase = { normal: 0.82, gift: 0.85, wedding: 0.8, heirloom: 0.78, collector: 0.72, urgent: 0.88, story: 0.8 };
  let chance = typeBase[order.type] ?? 0.82;
  const budget = Math.max(1, order.budget || evaluation.suggestedPrice);
  const ratio = price / budget;
  if (ratio <= 0.85) chance += 0.1;
  else if (ratio <= 1) chance += (1 - ratio) * 0.4;
  else chance -= (ratio - 1) * 1.6; // 超预算 20% 约 -0.32，超 50% 基本没戏
  const suggestedRatio = price / Math.max(1, evaluation.suggestedPrice);
  if (suggestedRatio < 0.9) chance += 0.04;
  else if (suggestedRatio > 1) chance -= (suggestedRatio - 1) * 0.35;
  chance -= ((order.expectation ?? 0.6) - 0.6) * 0.15;
  if (evaluation.qualityCap < (order.qualityReq ?? 0)) {
    chance -= ((order.qualityReq ?? 0) - evaluation.qualityCap) * 0.9;
  }
  return clamp(chance, 0.05, 0.98);
}

/** 开工时的工件状态：统一工件数据模型，工序结果逐项往里写，检验时逐项比对。 */
export function createWorkpiece(order, design, evaluation) {
  return {
    category: design.category || order.category,
    metal: design.metal || order.metal,
    purity: design.purity,
    grams: evaluation.grams,
    targetGrams: evaluation.grams,
    quality: {},
    defects: [],
    lossGrams: 0,
    surface: 0.3,
    form: 0,
    patternDepth: 0,
    gemSeated: false,
    stageResults: {},
  };
}

const severityNorm = (s) => clamp((Number.isFinite(s) ? s : 1) > 1 ? s / 3 : (s ?? 0.34), 0, 1);

/**
 * 记录一道工序结果，返回新工件（不可变）。
 * result: { score, defects:[{id,label,severity}], lossGrams, surface?, form?, patternDepth? }
 * 缺陷与损耗真实累积：损耗直接吃掉克重，检验时克重偏差与缺陷都会扣品质。
 */
export function applyStageResult(workpiece, stage, result) {
  const score = clamp(Number.isFinite(result.score) ? result.score : 0.5, 0, 1);
  const loss = Math.max(0, result.lossGrams || 0);
  const next = {
    ...workpiece,
    quality: { ...workpiece.quality, [stage]: score },
    defects: [...workpiece.defects, ...(result.defects || []).map((d) => ({ ...d, stage }))],
    lossGrams: round1((workpiece.lossGrams + loss) * 10) / 10,
    grams: Math.max(0, Math.round((workpiece.grams - loss) * 10) / 10),
    stageResults: { ...workpiece.stageResults, [stage]: { ...result, score } },
  };
  next.surface = clamp(result.surface ?? (stage === 'polish' ? score : workpiece.surface), 0, 1);
  next.form = clamp(result.form ?? (stage === 'forge' || stage === 'shape' ? score : workpiece.form), 0, 1);
  next.patternDepth = clamp(result.patternDepth ?? (stage === 'engrave' ? score : workpiece.patternDepth), 0, 1);
  next.gemSeated = workpiece.gemSeated || (stage === 'set' && score >= 0.4);
  return next;
}

/**
 * 交付前检验：逐项比对订单/设计，缺陷与损耗真实拉低品质。
 * quality = min(设计品质上限, 工序均分 - 缺陷/损耗/不符惩罚)。
 */
export function inspectWorkpiece(workpiece, order, design, evaluation) {
  const items = [];
  const scores = Object.values(workpiece.quality);
  const stageAvg = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0.3;
  let penalty = 0;

  const categoryOk = (design.category || workpiece.category) === order.category;
  if (!categoryOk) penalty += 0.25;
  items.push({
    id: 'category', label: '品类', ok: categoryOk, score: categoryOk ? 1 : 0,
    note: categoryOk ? `与订单一致（${CATEGORIES[order.category]?.name || order.category}）` : '品类与订单不符，顾客不会接受',
  });

  const expectedPurity = order.prefs?.purity || defaultPurityForMetal(order.metal);
  const purityOk = design.purity === expectedPurity;
  if (!purityOk) penalty += 0.12;
  items.push({
    id: 'purity', label: '金属纯度', ok: purityOk, score: purityOk ? 1 : 0.3,
    note: purityOk
      ? `${getDesignOption('purities', design.purity).name}，与顾客要求一致`
      : `顾客要 ${getDesignOption('purities', expectedPurity).name}，实际是 ${getDesignOption('purities', design.purity).name}`,
  });

  const gramDev = evaluation.grams > 0 ? Math.abs(workpiece.grams - evaluation.grams) / evaluation.grams : 0;
  const gramScore = clamp(1 - gramDev * 3, 0, 1);
  penalty += Math.min(0.15, gramDev * 0.8);
  items.push({
    id: 'grams', label: '克重', ok: gramDev <= 0.08, score: Math.round(gramScore * 100) / 100,
    note: `成品 ${workpiece.grams}g / 设计 ${evaluation.grams}g${workpiece.lossGrams > 0 ? `，制作损耗 ${workpiece.lossGrams}g` : ''}`,
  });

  if (evaluation.gemCount > 0) {
    const gemScore = workpiece.gemSeated ? clamp(workpiece.quality.set ?? 0.7, 0, 1) : 0.1;
    if (!workpiece.gemSeated) penalty += 0.15;
    items.push({
      id: 'gem', label: '宝石', ok: workpiece.gemSeated && gemScore >= 0.6, score: Math.round(gemScore * 100) / 100,
      note: workpiece.gemSeated
        ? `${getDesignOption('gemTypes', design.gemType).name} ×${evaluation.gemCount} 已落座`
        : '宝石未稳固落座，交付有脱落风险',
    });
  } else {
    items.push({ id: 'gem', label: '宝石', ok: true, score: 1, note: '本设计无宝石' });
  }

  const patternWanted = order.prefs?.pattern;
  const patternMatch = !patternWanted || design.pattern === patternWanted;
  if (!patternMatch) penalty += 0.06;
  const patternScore = design.pattern === 'none'
    ? (patternMatch ? 1 : 0.4)
    : clamp(workpiece.patternDepth, 0, 1) * (patternMatch ? 1 : 0.6);
  items.push({
    id: 'pattern', label: '纹样', ok: patternMatch && patternScore >= 0.55, score: Math.round(patternScore * 100) / 100,
    note: design.pattern === 'none'
      ? (patternMatch ? '素面，符合顾客偏好' : `顾客偏好${getDesignOption('patterns', patternWanted).name}，成品是素面`)
      : `${getDesignOption('patterns', design.pattern).name}纹深 ${Math.round(workpiece.patternDepth * 100)}%${patternMatch ? '' : '，且非顾客偏好纹样'}`,
  });

  items.push({
    id: 'surface', label: '表面', ok: workpiece.surface >= 0.65, score: Math.round(workpiece.surface * 100) / 100,
    note: workpiece.surface >= 0.85 ? '镜面无痕，拿在手里发亮'
      : workpiece.surface >= 0.65 ? '表面基本干净，细看有轻微痕迹' : '表面痕迹明显，需要返工抛光',
  });

  const defectPenalty = Math.min(0.35, workpiece.defects.reduce((a, d) => a + severityNorm(d.severity) * 0.07, 0));
  penalty += defectPenalty;
  items.push({
    id: 'defects', label: '缺陷', ok: workpiece.defects.length === 0,
    score: Math.round(clamp(1 - defectPenalty * 2.5, 0, 1) * 100) / 100,
    note: workpiece.defects.length === 0 ? '无可见缺陷'
      : workpiece.defects.map((d) => d.label || d.id).join('、'),
  });

  const lossPenalty = evaluation.grams > 0
    ? Math.min(0.2, (workpiece.lossGrams / evaluation.grams) * 0.8) : 0;
  penalty += lossPenalty;

  const quality = clamp(Math.min(evaluation.qualityCap, stageAvg - penalty), 0, 1);
  const qualityReq = order.qualityReq ?? 0.6;
  const hasSevere = workpiece.defects.some((d) => severityNorm(d.severity) >= 0.9);
  items.push({
    id: 'qualityReq', label: '品质要求', ok: quality >= qualityReq,
    score: Math.round(quality * 100) / 100,
    note: `综合品质 ${Math.round(quality * 100)} / 顾客要求 ${Math.round(qualityReq * 100)}（设计上限 ${Math.round(evaluation.qualityCap * 100)}）`,
  });

  let verdict = 'pass';
  if (!categoryOk || quality < Math.max(0.45, qualityReq - 0.18)) verdict = 'reject';
  else if (quality < qualityReq || hasSevere) verdict = 'flawed';

  const summary = verdict === 'pass'
    ? `检验通过：品质 ${Math.round(quality * 100)}，达到顾客要求，可以自信交付。`
    : verdict === 'flawed'
      ? `带瑕交付：品质 ${Math.round(quality * 100)}，低于要求 ${Math.round(qualityReq * 100)}，顾客大概率压价。`
      : `检验不通过：品质 ${Math.round(quality * 100)}，与要求差距过大，建议返工或重做。`;

  return {
    items, quality: Math.round(quality * 1000) / 1000, verdict, summary,
    stageAvg: Math.round(stageAvg * 1000) / 1000,
    defectCount: workpiece.defects.length,
    defectPenalty: Math.round(defectPenalty * 1000) / 1000,
  };
}
