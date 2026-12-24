// 纯逻辑冒烟测试：node remake/tests/smoke.mjs
// 不只测函数存在，更测因果链：设计->难度/成本/上限，缺陷->检验->支付->口碑，
// 口碑/品牌/店铺->顾客池，技能->容错/损耗。玩家应能说出"赚/亏是因为那个选择"。
import assert from 'node:assert/strict';
import {
  defaultSave, migrateSave, createOrder, qualityTier, paymentFor,
  applyResult, upgradeTool, toolUpgradeCost, endDay, unlockedCategories, CATEGORIES,
  SAVE_KEY, V2_SAVE_KEY, OLD_SAVE_KEY, STAGE_NAMES, STAGE_HINTS, effectiveToolLevel,
} from '../src/logic.js';
import {
  DESIGN_OPTIONS, defaultDesign, evaluateDesign, acceptChance, patternUnlocked,
  createWorkpiece, applyStageResult, inspectWorkpiece,
} from '../src/design.js';
import { ORDER_TYPES, availableOrderTypes, createOrderV3, applyTalk, settleOrder } from '../src/orders.js';
import {
  nextGoldPrice, buyMetal, sellScrap, buyGem, checkInventory, consumeInventory,
  CHAPTERS, chapterFor, checkChapter, ROUTES, routeById, routeUnlocked, applyRoute,
  SHOP_UPGRADES, buyShopUpgrade, shopEffects, BRAND_STYLES, setBrandStyle,
} from '../src/economy.js';
import {
  SKILLS, defaultSkills, skillLevel, gainSkill, toleranceBonus, lossReduction,
  designUnlocks, stageSkill,
} from '../src/skills.js';
import { rollEvent, applyEventChoice, EVENTS } from '../src/events.js';

let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n += 1; };
const makeRng = (seed0) => {
  let seed = seed0;
  return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
};

// ---------------------------------------------------------- 基础表与存档键
ok(SAVE_KEY === 'aurum_remake_v3' && V2_SAVE_KEY === 'aurum_remake_v1' && OLD_SAVE_KEY === 'aurum_save_v2', '三级存档键');
const stageIds = ['melt', 'cast', 'quench', 'forge', 'shape', 'engrave', 'set', 'polish'];
ok(stageIds.every((s) => STAGE_NAMES[s] && STAGE_HINTS[s].length > 10), '八道工序名称与技巧提示齐全');
ok(STAGE_NAMES.cast === '浇铸成型' && STAGE_NAMES.quench === '淬火定性' && STAGE_NAMES.shape === '塑形弯曲', '新工序命名');
const fresh = defaultSave();
ok(fresh.version === 3 && fresh.goldPrice === 520 && fresh.chapter === 1 && fresh.brandStyle === null, 'V3 默认存档');
ok(fresh.inventory.gold18 === 30 && fresh.inventory.gold24 === 10 && fresh.inventory.silver === 40, '开局库存够开工');
ok(Object.values(fresh.inventory.gems).every((v) => v === 2), '六种宝石各 2 颗');
ok(Object.keys(fresh.skills).length === 8 && fresh.shop.furnace === 0 && fresh.dayLedger.orders === 0, '技能/店铺/账本字段');

// ---------------------------------------------------------- 三级迁移（只读不删）
const migrated = migrateSave(JSON.stringify({ cash: 12345, day: 6, reputation: 40 }), null);
ok(migrated.cash === 12345 && migrated.day === 6 && migrated.reputation === 40, '旧存档字段迁移');
ok(migrated.migratedFromOld === true && migrated.version === 3 && migrated.inventory.gold18 === 30, '旧档迁移补 V3 字段');
ok(migrateSave(null, null).cash === defaultSave().cash, '无存档用默认');
ok(migrateSave('{坏 json', null).day === 1, '坏旧存档不崩');
const existing = migrateSave(JSON.stringify({ cash: 1 }), JSON.stringify({ ...defaultSave(), cash: 777 }));
ok(existing.cash === 777, '旧两参调用：已有 V3 优先，不被旧档覆盖');
const v2raw = JSON.stringify({ version: 1, cash: 8888, day: 9, reputation: 55, toolLevel: 3, ordersDone: 21, xp: 300, muted: true, qualityMode: 'low' });
const fromV2 = migrateSave(JSON.stringify({ cash: 1 }), v2raw, null);
ok(fromV2.cash === 8888 && fromV2.day === 9 && fromV2.toolLevel === 3 && fromV2.muted === true, 'V2 存档迁入');
ok(fromV2.version === 3 && fromV2.inventory.gold18 === 30 && fromV2.skills.melt.level === 1, 'V2 迁移补齐 V3 结构');
const fromV3 = migrateSave(JSON.stringify({ cash: 1 }), v2raw, JSON.stringify({ ...defaultSave(), cash: 4242, reputation: 99 }));
ok(fromV3.cash === 4242 && fromV3.reputation === 99, 'V3 优先于 V2 与旧档');
const partialV3 = migrateSave(null, null, JSON.stringify({ version: 3, cash: 500, inventory: { gold18: 7 } }));
ok(partialV3.cash === 500 && partialV3.inventory.gold18 === 7 && partialV3.inventory.silver === 40, 'V3 残缺存档深合并默认值');

// ---------------------------------------------------------- 旧版兼容路径
const rng = makeRng(42);
const save0 = defaultSave();
for (let i = 0; i < 100; i++) {
  const o = createOrder(rng, save0);
  ok(CATEGORIES[o.category] && o.stages[0] === 'melt' && o.stages[o.stages.length - 1] === 'polish', '旧订单工序序列合法');
  ok(o.reward > 0 && unlockedCategories(save0).includes(o.category), '旧订单只生成已解锁品类');
}
const richSave = { ...defaultSave(), reputation: 500 };
ok(unlockedCategories(richSave).length === Object.keys(CATEGORIES).length, '高声望全品类解锁');
ok(qualityTier(0.95).id === 'master' && qualityTier(0.3).rep < 0, '品质档位');
const legacyOrder = createOrder(rng, richSave);
ok(paymentFor(legacyOrder, 1).gross > legacyOrder.reward, '满分工费有加成');
const r = applyResult(richSave, legacyOrder, [0.9, 0.95, 0.92, 0.9]);
ok(r.save.cash === richSave.cash + r.net && r.save.ordersDone === richSave.ordersDone + 1, '旧结算入账');
const r2 = applyResult({ ...defaultSave(), reputation: 28 }, legacyOrder, [1, 1, 1, 1]);
ok(r2.newlyUnlocked.includes('earrings'), '跨声望门槛解锁耳环');

// ---------------------------------------------------------- 设计计价因果
ok(DESIGN_OPTIONS.profiles.length === 4 && DESIGN_OPTIONS.gemTypes.length === 6 && DESIGN_OPTIONS.patterns.length === 5, '设计选项齐全');
const collectorOrder = {
  id: 'ord_test', type: 'collector', category: 'gemRing', metal: 'gold', gemType: 'ruby',
  budget: 20000, qualityReq: 0.85, expectation: 0.8,
  prefs: { profile: 'vintage', pattern: 'star', finish: 'mirror', gemType: 'ruby', purity: '18k' },
};
const simpleDesign = { category: 'gemRing', profile: 'classic', metal: 'gold', purity: '18k', gemType: 'ruby', gemCount: 0, setting: 'none', pattern: 'none', finish: 'matte', size: 14 };
const complexDesign = { category: 'gemRing', profile: 'vintage', metal: 'gold', purity: '18k', gemType: 'ruby', gemCount: 3, setting: 'pave', pattern: 'star', finish: 'mirror', size: 14 };
const evSimple = evaluateDesign(simpleDesign, collectorOrder, { goldPrice: 520 });
const evComplex = evaluateDesign(complexDesign, collectorOrder, { goldPrice: 520 });
ok(evComplex.difficulty > evSimple.difficulty, '复杂设计更难');
ok(evComplex.grams > evSimple.grams && evComplex.materialCost > evSimple.materialCost, '复杂设计更重更贵');
ok(evComplex.laborFee > evSimple.laborFee && evComplex.suggestedPrice > evSimple.suggestedPrice, '复杂设计工费与建议价更高');
ok(evComplex.qualityCap > evSimple.qualityCap && evComplex.hours > evSimple.hours, '复杂设计品质上限与工时更高');
ok(evComplex.stages.includes('engrave') && evComplex.stages.includes('set'), '有纹样有宝石才有精雕/镶嵌工序');
ok(!evSimple.stages.includes('engrave') && !evSimple.stages.includes('set'), '素面无宝石省两道工序');
ok(evSimple.stages[0] === 'melt' && evSimple.stages.at(-1) === 'polish', '工序首尾正确');
const evGoldUp = evaluateDesign(complexDesign, collectorOrder, { goldPrice: 620 });
ok(evGoldUp.materialCost > evComplex.materialCost, '金价上涨真实推高材料成本');
const defDesign = defaultDesign(collectorOrder);
ok(defDesign.profile === 'vintage' && defDesign.pattern === 'star' && defDesign.gemCount === 1, '默认设计跟随订单偏好');
ok(patternUnlocked('custom', defaultSkills()) === false, '定制字需设计技能>=2');
const designLv2 = gainSkill(gainSkill(defaultSkills(), 'design', 1, 10).skills, 'design', 1, 10).skills;
ok(patternUnlocked('custom', designLv2) === true, '设计升级解锁定制字');

// 报价接单率：超预算陡降
const fairChance = acceptChance(evComplex, collectorOrder.budget * 0.9, collectorOrder);
const overChance = acceptChance(evComplex, collectorOrder.budget * 1.4, collectorOrder);
ok(fairChance - overChance > 0.35, `超预算接单率显著低（${fairChance.toFixed(2)} vs ${overChance.toFixed(2)}）`);
ok(overChance >= 0.05 && fairChance <= 0.98, '接单率钳制在 0.05..0.98');
const capChance = acceptChance(evSimple, evSimple.suggestedPrice, collectorOrder);
ok(capChance < acceptChance(evComplex, evComplex.suggestedPrice, collectorOrder), '品质上限达不到要求的简单设计更难被接受');

// ---------------------------------------------------------- 端到端：同一订单，精细 vs 粗糙
function craft(order, design, evaluation, score, defects, lossGrams) {
  let wp = createWorkpiece(order, design, evaluation);
  for (const stage of evaluation.stages) {
    wp = applyStageResult(wp, stage, {
      score,
      defects: stage === 'forge' ? defects : [],
      lossGrams: stage === 'melt' ? lossGrams : 0,
    });
  }
  return wp;
}
const fineWp = craft(collectorOrder, complexDesign, evComplex, 0.95, [], 0.1);
const roughWp = craft(collectorOrder, complexDesign, evComplex, 0.5,
  [{ id: 'crack', label: '局部开裂', severity: 3 }, { id: 'pit', label: '表面气孔', severity: 2 }], 1.2);
const fineInsp = inspectWorkpiece(fineWp, collectorOrder, complexDesign, evComplex);
const roughInsp = inspectWorkpiece(roughWp, collectorOrder, complexDesign, evComplex);
ok(fineInsp.verdict === 'pass' && fineInsp.quality >= collectorOrder.qualityReq, '精细制作通过收藏级检验');
ok(roughInsp.verdict === 'reject' && roughInsp.quality < fineInsp.quality - 0.3, '粗糙制作检验不通过且品质大跌');
ok(fineInsp.items.length >= 7 && fineInsp.items.every((i) => i.label && i.note), '检验逐项比对有说明');
const price = evComplex.suggestedPrice;
const fineSettle = settleOrder(defaultSave(), collectorOrder, complexDesign, evComplex, fineInsp, price);
const roughSettle = settleOrder(defaultSave(), collectorOrder, complexDesign, evComplex, roughInsp, price);
ok(fineSettle.gross > price, '超预期交付有小费，实际支付高于报价');
ok(roughSettle.gross < price * 0.6, '品质不达标实际支付大打折扣');
ok(fineSettle.gross > roughSettle.gross * 1.6, '同一订单精细与粗糙的支付差距悬殊');
ok(fineSettle.repDelta > 0 && roughSettle.repDelta < 0, '精细涨口碑、粗糙掉口碑');
ok(fineSettle.save.cash === defaultSave().cash + fineSettle.gross, '结算现金入账为实际支付');
ok(fineSettle.net === fineSettle.gross - fineSettle.materialCost, '净利 = 实际支付 - 材料成本');
ok(fineSettle.save.dayLedger.orders === 1 && fineSettle.save.stats.perfectOrders >= 0, '账本与统计更新');
ok(fineSettle.brandGain > 0 && roughSettle.brandGain === 0, '高品质收藏单积累品牌分');

// 简单设计上限卡死：操作满分也过不了收藏级要求——必须先改设计
const simplePerfectWp = craft(collectorOrder, simpleDesign, evSimple, 0.98, [], 0);
const simpleInsp = inspectWorkpiece(simplePerfectWp, collectorOrder, simpleDesign, evSimple);
ok(simpleInsp.quality <= evSimple.qualityCap && simpleInsp.quality < collectorOrder.qualityReq, '简单设计品质被上限卡死');
ok(simpleInsp.verdict !== 'pass', '简单设计满分操作也无法通过收藏级检验');

// 缺陷单独拉低品质（同分数、同损耗）
const cleanWp = craft(collectorOrder, complexDesign, evComplex, 0.9, [], 0.2);
const defectWp = craft(collectorOrder, complexDesign, evComplex, 0.9,
  [{ id: 'scratch', label: '深划痕', severity: 2 }], 0.2);
ok(inspectWorkpiece(defectWp, collectorOrder, complexDesign, evComplex).quality
  < inspectWorkpiece(cleanWp, collectorOrder, complexDesign, evComplex).quality, '缺陷真实拉低检验品质');
ok(cleanWp.grams === evComplex.grams - 0.2 && cleanWp.lossGrams === 0.2, '损耗真实吃掉克重');
const wpBefore = createWorkpiece(collectorOrder, complexDesign, evComplex);
const wpAfter = applyStageResult(wpBefore, 'melt', { score: 0.8, defects: [], lossGrams: 0.3 });
ok(wpBefore.lossGrams === 0 && wpAfter.lossGrams === 0.3, 'applyStageResult 不可变更新');

// ---------------------------------------------------------- 技能成长因果
ok(SKILLS.length === 8 && stageSkill('quench') === 'forge' && stageSkill('shape') === 'forge' && stageSkill('cast') === 'cast', '八技能与工序映射');
ok(skillLevel(0) === 1 && skillLevel(60) === 2 && skillLevel(3300) === 10, '技能等级阈值');
const grown = gainSkill(defaultSkills(), 'forge', 0.95, 8);
ok(grown.gained > gainSkill(defaultSkills(), 'forge', 0.3, 2).gained, '表现好+难度高涨经验更多');
let skilled = defaultSkills();
for (let i = 0; i < 30; i++) skilled = gainSkill(skilled, 'forge', 0.95, 8).skills;
for (const id of ['melt', 'cast']) for (let i = 0; i < 30; i++) skilled = gainSkill(skilled, id, 0.95, 8).skills;
ok(toleranceBonus(skilled, 'forge') > toleranceBonus(defaultSkills(), 'forge'), '技能高容错扩大');
ok(toleranceBonus(skilled, 'forge') <= 0.25, '容错加成有上限');
const baseLoss = 1.0;
ok(baseLoss * (1 - lossReduction(skilled)) < baseLoss * (1 - lossReduction(defaultSkills())), '技能高损耗低');
ok(lossReduction(skilled) <= 0.5, '损耗减免有上限');
const evSkilled = evaluateDesign(complexDesign, collectorOrder, { goldPrice: 520, skills: skilled });
ok(evSkilled.effectiveDifficulty < evComplex.effectiveDifficulty, '技能压低设计有效难度');
ok(designUnlocks(skilled).maxGemCount >= designUnlocks(defaultSkills()).maxGemCount, '设计解锁随技能提升');

// ---------------------------------------------------------- 库存/采购/回收
const shopSave = defaultSave();
const bought = buyMetal(shopSave, 'gold18', 10);
ok(bought.ok && bought.save.inventory.gold18 === 40 && bought.save.cash === shopSave.cash - bought.cost, '采购金属扣现金加库存');
ok(shopSave.inventory.gold18 === 30, 'buyMetal 不改入参');
const tooExpensive = buyMetal({ ...defaultSave(), cash: 100 }, 'gold24', 10);
ok(!tooExpensive.ok && tooExpensive.save.cash === 100, '现金不足采购失败且不改存档');
const gemBought = buyGem(shopSave, 'ruby', 2);
ok(gemBought.ok && gemBought.save.inventory.gems.ruby === 4, '采购宝石入库存');
ok(!buyGem({ ...defaultSave(), cash: 10 }, 'ruby', 1).ok, '没钱买不了宝石');
const lack = checkInventory({ ...defaultSave(), inventory: { ...defaultSave().inventory, gold18: 1, gems: { ...defaultSave().inventory.gems, ruby: 0 } } }, complexDesign, evComplex);
ok(!lack.ok && lack.missing.length === 2 && lack.missing[0].need > lack.missing[0].have, '库存不足明确报缺');
const startCheck = checkInventory(defaultSave(), complexDesign, evComplex);
ok(!startCheck.ok && startCheck.missing.length === 1 && startCheck.missing[0].kind === 'gem', '开局缺 1 颗红宝石，逼玩家先采购');
ok(checkInventory(buyGem(defaultSave(), 'ruby', 1).save, complexDesign, evComplex).ok, '采购补齐后可开工');
const consumed = consumeInventory(defaultSave(), complexDesign, evComplex, roughWp);
ok(consumed.consumedGrams === evComplex.grams, '开工扣足克重');
ok(consumed.save.inventory.gold18 === Math.round((30 - evComplex.grams) * 10) / 10, '金属库存真实减少');
ok(consumed.save.inventory.gems.ruby === 0, '宝石库存真实减少（2 颗扣 3 颗需求钳制到 0，应先采购）');
ok(consumed.recycledScrap > 0 && consumed.save.inventory.scrapGrams === consumed.recycledScrap, '损耗回收为废料');
const scrapSold = sellScrap(consumed.save);
ok(scrapSold.ok && scrapSold.gain > 0 && scrapSold.save.inventory.scrapGrams === 0, '废料可卖钱');
ok(!sellScrap(defaultSave()).ok, '无废料不能卖');

// 金价波动边界与均值回归
const priceRng = makeRng(7);
for (let i = 0; i < 500; i++) {
  const p = nextGoldPrice(priceRng, 520);
  ok(Math.abs(p.changePct) <= 0.06 && p.price > 0, '金价日波动在 ±6% 内');
}
ok(nextGoldPrice(() => 0.5, 700).price < 700, '金价高位均值回归向下');
ok(nextGoldPrice(() => 0.5, 350).price > 350, '金价低位均值回归向上');
ok(nextGoldPrice(() => 0.99, 520).trend === 'up', '金价趋势判断');

// ---------------------------------------------------------- 订单生成/解锁/谈话
ok(Object.keys(ORDER_TYPES).length === 7, '七种订单类型');
const lowTypes = availableOrderTypes(defaultSave());
ok(lowTypes.includes('normal') && !lowTypes.includes('collector') && !lowTypes.includes('story'), '低声望只有基础订单');
const highSave = { ...defaultSave(), reputation: 200, chapter: 3, ordersDone: 50 };
ok(availableOrderTypes(highSave).length === 7, '高声望+章节解锁全部订单类型');
const orderRng = makeRng(123);
for (let i = 0; i < 100; i++) {
  const o = createOrderV3(orderRng, highSave);
  ok(o.budget > 0 && o.qualityReq > 0 && o.qualityReq <= 0.95 && o.talkOptions.length === 3, 'V3 订单字段完整');
  ok(o.stages[0] === 'melt' && o.deadlineDays >= 1 && o.prefs.gemType, 'V3 订单工序/期限/偏好');
}
// 口碑改变顾客池：高口碑平均预算更高、高级类型更多
function sampleOrders(save, count, seed) {
  const r = makeRng(seed);
  const list = Array.from({ length: count }, () => createOrderV3(r, save));
  return {
    avgBudget: list.reduce((a, o) => a + o.budget, 0) / count,
    advancedShare: list.filter((o) => ['collector', 'wedding', 'story', 'heirloom'].includes(o.type)).length / count,
    favoredShare: list.filter((o) => ['wedding', 'gift'].includes(o.type)).length / count,
    favoredAvgBudget: (() => { const f = list.filter((o) => ['wedding', 'gift'].includes(o.type)); return f.reduce((a, o) => a + o.budget, 0) / Math.max(1, f.length); })(),
  };
}
const lowPool = sampleOrders(defaultSave(), 400, 99);
const highPool = sampleOrders(highSave, 400, 99);
ok(highPool.avgBudget > lowPool.avgBudget, '口碑高顾客预算更高');
ok(highPool.advancedShare > lowPool.advancedShare, '口碑高高级订单更多');
// 品牌风格改变订单分布与预算
const brandSave = setBrandStyle(highSave, 'wedding').save;
ok(brandSave.brandStyle === 'wedding' && BRAND_STYLES.wedding.favoredTypes.includes('wedding'), '品牌风格确立');
const noBrand = sampleOrders(highSave, 600, 55);
const withBrand = sampleOrders(brandSave, 600, 55);
ok(withBrand.favoredShare > noBrand.favoredShare, '婚嫁品牌带来更多婚嫁/纪念订单');
ok(withBrand.favoredAvgBudget > noBrand.favoredAvgBudget, '品牌加持下对口订单预算更高');
ok(!setBrandStyle(highSave, '不存在').ok, '非法品牌风格被拒');

// 谈话：抬预算必抬期望，让利降期望
const talkOrder = createOrderV3(makeRng(5), highSave);
const craftTalk = talkOrder.talkOptions.find((t) => t.priceMult > 1) || talkOrder.talkOptions[0];
const talked = applyTalk(talkOrder, craftTalk.id);
ok(talked.talked && talked.budget === Math.round(talkOrder.budget * craftTalk.priceMult), '谈话真实改变预算');
ok(Math.abs(talked.expectation - (talkOrder.expectation + craftTalk.expectationDelta)) < 0.011, '谈话真实改变期望');
ok(applyTalk(talked, craftTalk.id).budget === talked.budget, '只能谈一次');

// ---------------------------------------------------------- 章节/工艺路线
ok(CHAPTERS.length >= 4 && CHAPTERS[0].name === '小工作室' && CHAPTERS[3].name === '传世工坊', '四章成长线');
ok(chapterFor(defaultSave()) === 1 && chapterFor(highSave) === 3, '章节由声望+订单数决定');
const advanced = checkChapter({ ...defaultSave(), reputation: 70, ordersDone: 20, chapter: 1 });
ok(advanced.advanced && advanced.chapter === 2 && advanced.save.chapter === 2 && advanced.message.includes('街区名店'), '章节推进有解锁文案');
ok(!checkChapter(defaultSave()).advanced, '未达标不推进章节');
ok(Object.keys(ROUTES).length === 4 && routeById('fine').name === '精工细作', '四条工艺路线');
const evFine = applyRoute(evComplex, 'fine');
const evExpress = applyRoute(evComplex, 'express');
ok(evFine.qualityCap > evComplex.qualityCap && evFine.hours > evComplex.hours && evFine.lossMult < 1, '精工：上限高/工时长/损耗低');
ok(evExpress.qualityCap < evComplex.qualityCap && evExpress.hours < evComplex.hours && evExpress.lossMult > 1, '赶工：上限低/工时短/损耗高');
ok(evFine.suggestedPrice > evExpress.suggestedPrice, '工艺路线真实影响建议价');
ok(!routeUnlocked('heritage', defaultSkills()) && routeUnlocked('heritage', skilled), '古法需锻造技能>=3');

// ---------------------------------------------------------- 店铺升级真实改变玩法
ok(Object.keys(SHOP_UPGRADES).length === 4, '四项店铺升级');
const fx0 = shopEffects(defaultSave());
ok(fx0.ordersPerDay === 3 && fx0.repMult === 1 && fx0.meltTolerance === 0, '未升级时无加成');
let storeSave = { ...defaultSave(), cash: 99999 };
storeSave = buyShopUpgrade(storeSave, 'furnace').save;
storeSave = buyShopUpgrade(storeSave, 'bench').save;
storeSave = buyShopUpgrade(storeSave, 'showcase').save;
storeSave = buyShopUpgrade(storeSave, 'expand').save;
const fx1 = shopEffects(storeSave);
ok(fx1.meltTolerance > 0 && fx1.forgeTolerance > 0, '熔炼设备/工作台扩大容错');
ok(fx1.repMult > 1 && fx1.collectorBonus > 0, '展示柜提升口碑收益与高级顾客概率');
ok(fx1.ordersPerDay === 4, '扩建每日顾客+1');
let maxed = { ...defaultSave(), cash: 999999 };
for (let i = 0; i < 5; i++) maxed = buyShopUpgrade(maxed, 'expand').save;
ok(shopEffects(maxed).ordersPerDay === 6 && maxed.shop.expand === 3, '扩建上限 6 位顾客/日（基础3+3）');
ok(!buyShopUpgrade({ ...defaultSave(), cash: 10 }, 'furnace').ok, '没钱升不了级');
ok(!buyShopUpgrade(maxed, 'expand').ok, '满级不能再升');
// 展示柜放大结算口碑
const showcaseSave = buyShopUpgrade({ ...defaultSave(), cash: 99999 }, 'showcase').save;
const repPlain = settleOrder(defaultSave(), collectorOrder, complexDesign, evComplex, fineInsp, price).repDelta;
const repShow = settleOrder(showcaseSave, collectorOrder, complexDesign, evComplex, fineInsp, price).repDelta;
ok(repShow >= repPlain, '展示柜放大口碑获取');

// ---------------------------------------------------------- 事件后果
ok(Object.keys(EVENTS).length >= 7, '至少七种事件');
ok(Object.values(EVENTS).every((e) => e.choices.length >= 2 && e.choices.length <= 3), '每事件 2-3 个选择');
ok(rollEvent(() => 0.99, defaultSave(), 'morning') === null, '事件不是每天必发');
const someEvent = rollEvent(makeRng(3), highSave, 'morning') || rollEvent(makeRng(4), highSave, 'evening');
ok(someEvent && someEvent.title && someEvent.choices.length >= 2, '事件可掷出且结构完整');
const patched = applyEventChoice(defaultSave(), EVENTS.toolBreak, 'patch', makeRng(1));
ok(patched.save.toolPenalty === 1 && effectiveToolLevel({ ...patched.save, toolLevel: 3 }) === 2, '工具带伤有效等级-1');
ok(patched.save.cash === defaultSave().cash - 200, '修补花钱');
const repaired = applyEventChoice(patched.save, EVENTS.toolBreak, 'repair', makeRng(1));
ok(repaired.save.toolPenalty === 0 && repaired.save.cash < patched.save.cash, '彻底修理花钱消灾');
const stocked = applyEventChoice(defaultSave(), EVENTS.goldSpike, 'stockUp', makeRng(1));
ok(stocked.save.inventory.gold18 > 30 && stocked.save.cash < defaultSave().cash, '金价异动囤金真实改变库存与现金');
const festival = applyEventChoice(defaultSave(), EVENTS.festival, 'premium', makeRng(1));
ok(festival.save.cash > defaultSave().cash && festival.save.reputation > 0, '节日订单有收入有口碑');
const refused = applyEventChoice({ ...defaultSave(), reputation: 10 }, EVENTS.rushChange, 'refuse', makeRng(1));
ok(refused.save.reputation === 8, '拒绝修改掉口碑');
const learned = applyEventChoice(defaultSave(), EVENTS.competition, 'learn', makeRng(1));
ok(learned.save.skills.design.xp > 0, '观摩竞争涨设计经验');

// ---------------------------------------------------------- 工具升级与日结
ok(!upgradeTool({ ...defaultSave(), cash: 10 }).ok, '没钱不能升级工具');
const up = upgradeTool({ ...defaultSave(), cash: 99999 });
ok(up.ok && up.save.toolLevel === 2 && up.save.cash === 99999 - toolUpgradeCost({ ...defaultSave(), cash: 99999 }), '工具升级扣款正确');
const daySave = { ...defaultSave(), dayLedger: { income: 5000, cost: 2000, orders: 2 }, toolPenalty: 1, toolPenaltyDays: 1 };
const day = endDay(daySave);
ok(day.save.day === 2 && day.rent > 0 && day.save.cash === daySave.cash - day.rent, '日结扣租金进下一天');
ok(day.save.dayLedger.income === 0 && day.ledger.income === 5000, '日结重置账本并返回当日账');
ok(day.save.toolPenalty === 0 && day.save.toolPenaltyDays === 0, '工具带伤到期自动恢复');

console.log(`SMOKE_OK ${n} assertions`);
