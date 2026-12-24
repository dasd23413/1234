// 纯逻辑冒烟测试：node remake/tests/smoke.mjs
import assert from 'node:assert/strict';
import {
  defaultSave, migrateSave, createOrder, qualityTier, paymentFor,
  applyResult, upgradeTool, toolUpgradeCost, endDay, unlockedCategories, CATEGORIES,
} from '../src/logic.js';

let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n += 1; };

// 存档迁移：旧存档只读迁移字段
const migrated = migrateSave(JSON.stringify({ cash: 12345, day: 6, reputation: 40 }), null);
ok(migrated.cash === 12345 && migrated.day === 6 && migrated.reputation === 40, '旧存档字段迁移');
ok(migrated.migratedFromOld === true, '标记迁移来源');
ok(migrateSave(null, null).cash === defaultSave().cash, '无存档用默认');
ok(migrateSave('{坏 json', null).day === 1, '坏旧存档不崩');
const existing = migrateSave(JSON.stringify({ cash: 1 }), JSON.stringify({ ...defaultSave(), cash: 777 }));
ok(existing.cash === 777, '已有新存档优先，不被旧档覆盖');

// 订单生成：确定性 rng
let seed = 42;
const rng = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const save0 = defaultSave();
for (let i = 0; i < 200; i++) {
  const o = createOrder(rng, save0);
  ok(CATEGORIES[o.category], '品类合法');
  ok(o.stages.length >= 4 && o.stages[0] === 'melt' && o.stages[o.stages.length - 1] === 'polish', '工序序列合法');
  ok(o.reward > 0 && o.materialCost >= 0, '金额为正');
  ok(unlockedCategories(save0).includes(o.category), '只生成已解锁品类');
}
const richSave = { ...defaultSave(), reputation: 500 };
ok(unlockedCategories(richSave).length === Object.keys(CATEGORIES).length, '高声望全品类解锁');

// 评分与结算
ok(qualityTier(0.95).id === 'master', '大师档');
ok(qualityTier(0.3).rep < 0, '差评扣声望');
const order = createOrder(rng, richSave);
const pay = paymentFor(order, 1);
ok(pay.gross > order.reward, '满分工费有加成');
const before = { ...richSave };
const r = applyResult(richSave, order, [0.9, 0.95, 0.92, 0.9]);
ok(r.quality > 0.9, '综合评分均值');
ok(r.save.cash === before.cash + r.net, '现金结算入账');
ok(r.save.ordersDone === before.ordersDone + 1, '订单计数');
ok(richSave.cash === before.cash, 'applyResult 不改入参');

// 解锁提示
const nearUnlock = { ...defaultSave(), reputation: 28 };
const r2 = applyResult(nearUnlock, order, [1, 1, 1, 1]);
ok(r2.newlyUnlocked.includes('earrings'), '跨过声望门槛提示解锁耳环');

// 工具升级与日结
const poor = { ...defaultSave(), cash: 10 };
ok(upgradeTool(poor).ok === false, '没钱不能升级');
const rich = { ...defaultSave(), cash: 99999 };
const up = upgradeTool(rich);
ok(up.ok && up.save.toolLevel === 2 && up.save.cash === 99999 - toolUpgradeCost(rich), '升级扣款正确');
const day = endDay(defaultSave());
ok(day.save.day === 2 && day.rent > 0 && day.save.cash === defaultSave().cash - day.rent, '日结扣租金进下一天');

console.log(`SMOKE_OK ${n} assertions`);
