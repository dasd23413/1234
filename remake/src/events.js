// 《金匠小铺》V3 · 随机事件（纯逻辑，可单测）
// 因果定位：事件不是过场文案。每个选择都真实改现金/库存/口碑/金价/工具状态，
// 且有取舍——花钱消灾还是带伤上阵，囤金赌涨还是观望，接节日单赌口碑还是求稳。

import { cloneSave, GOLD_PRICE_ANCHOR } from './logic.js';
import { gainSkill } from './skills.js';

export const EVENTS = {
  goldSpike: {
    id: 'goldSpike', title: '金价异动',
    desc: '今早金价明显波动，行里都在议论。囤料还是观望，决定后面几单的成本。',
    choices: [
      { id: 'stockUp', label: '趁势囤一批 18K 金', hint: '花 ¥3,000 囤料，金价再涨就赚了' },
      { id: 'sellScrap', label: '把废料卖掉落袋为安', hint: '按异动价回收废料' },
      { id: 'wait', label: '观望不动', hint: '金价自会波动，不赌这一把' },
    ],
  },
  rushChange: {
    id: 'rushChange', title: '顾客紧急修改',
    desc: '一位已下单的顾客打来电话，想临时改设计细节，语气很急。',
    choices: [
      { id: 'accept', label: '答应修改，收改单费', hint: '口碑+，现金+' },
      { id: 'chargeMore', label: '答应但加收加急费', hint: '现金++，口碑略降' },
      { id: 'refuse', label: '婉拒，按原设计交付', hint: '省事，但口碑受损' },
    ],
  },
  toolBreak: {
    id: 'toolBreak', title: '工具损坏',
    desc: '主力工具出了毛病，硬撑着用会影响手感与容错。',
    choices: [
      { id: 'repair', label: '花钱彻底修好', hint: '现金-，工具恢复如初' },
      { id: 'patch', label: '简单修补凑合两天', hint: '少花钱，工具带伤 2 天（有效等级-1）' },
      { id: 'ignore', label: '先不管，带伤上阵', hint: '不花钱，工具带伤且口碑略降' },
    ],
  },
  festival: {
    id: 'festival', title: '节日订单',
    desc: '节日临近，有人想赶在节前拿到一件体面的首饰送人。',
    choices: [
      { id: 'accept', label: '接下节日单', hint: '收入与口碑双收，但赶工有风险' },
      { id: 'premium', label: '接单并收节日溢价', hint: '收入更高，口碑小涨' },
      { id: 'refuse', label: '婉拒，求稳', hint: '无收入，口碑微降' },
    ],
  },
  oldCustomer: {
    id: 'oldCustomer', title: '老顾客回访',
    desc: '一位老顾客专程回来，说上次的首饰越戴越喜欢，想再添一件。',
    choices: [
      { id: 'discount', label: '老顾客优惠价', hint: '收入适中，口碑大涨' },
      { id: 'normal', label: '按正常价格接单', hint: '收入与口碑均衡' },
      { id: 'gift', label: '送一次免费保养', hint: '花小钱，口碑大涨' },
    ],
  },
  supplyShort: {
    id: 'supplyShort', title: '材料短缺',
    desc: '常去的料行说近期金料紧张，价格也跟着抬。',
    choices: [
      { id: 'buyExpensive', label: '高价补一批料', hint: '现金-，库存补上' },
      { id: 'substitute', label: '改用银料替代方案', hint: '补银料，但口碑略降' },
      { id: 'wait', label: '等料行恢复供应', hint: '延期交付，口碑受损' },
    ],
  },
  competition: {
    id: 'competition', title: '高级订单竞争',
    desc: '一位收藏家在几家工作室之间比稿，谁的方案打动他，订单就归谁。',
    choices: [
      { id: 'enter', label: '参赛比稿', hint: '赢了收入口碑双丰收，输了搭报名费' },
      { id: 'learn', label: '去观摩学习', hint: '设计经验+' },
      { id: 'skip', label: '不参与', hint: '无事发生' },
    ],
  },
};

function applicable(save, phase) {
  const ids = ['goldSpike', 'supplyShort', 'festival'];
  if (phase === 'evening') ids.push('rushChange');
  else ids.push('toolBreak');
  if ((save.ordersDone || 0) >= 3) ids.push('oldCustomer');
  if ((save.reputation || 0) >= 50) ids.push('competition');
  return ids;
}

/** 掷一次事件：morning 45% / evening 35% 触发，否则返回 null。 */
export function rollEvent(rng, save, phase = 'morning') {
  const chance = phase === 'evening' ? 0.35 : 0.45;
  if (rng() >= chance) return null;
  const pool = applicable(save, phase);
  const id = pool[Math.floor(rng() * pool.length)];
  const base = EVENTS[id];
  return {
    id, title: base.title, phase,
    desc: id === 'goldSpike'
      ? `今早金价报 ¥${save.goldPrice}/克，行里都在议论。囤料还是观望，决定后面几单的成本。`
      : base.desc,
    choices: base.choices.map((c) => ({ ...c })),
  };
}

/** 执行事件选择，返回新存档与实际效果（纯函数，不改入参）。 */
export function applyEventChoice(save, event, choiceId, rng = Math.random) {
  const next = cloneSave(save);
  const effects = {};
  let message = '';
  const goldPrice = next.goldPrice || GOLD_PRICE_ANCHOR;

  switch (`${event.id}:${choiceId}`) {
    case 'goldSpike:stockUp': {
      const spend = Math.min(3000, next.cash);
      if (spend < 500) { message = '现金太少，囤不起料，只能眼看着金价波动。'; break; }
      const grams = Math.round((spend / (goldPrice * 0.75)) * 10) / 10;
      next.cash -= spend;
      next.inventory.gold18 = Math.round((next.inventory.gold18 + grams) * 10) / 10;
      next.stats.spent += spend;
      effects.cash = -spend; effects.gold18 = grams;
      message = `花 ¥${spend.toLocaleString()} 囤入 18K 金 ${grams}g，后面几单的成本锁住了。`;
      break;
    }
    case 'goldSpike:sellScrap': {
      const grams = next.inventory.scrapGrams;
      if (grams <= 0) { message = '手头没有废料可卖，白忙一场。'; break; }
      const gain = Math.round(grams * goldPrice * 0.68); // 异动价比平时回收更划算
      next.cash += gain;
      next.inventory.scrapGrams = 0;
      effects.cash = gain;
      message = `趁金价异动卖出废料 ${grams}g，回收 ¥${gain.toLocaleString()}。`;
      break;
    }
    case 'goldSpike:wait': {
      const delta = Math.round(goldPrice * (rng() * 0.08 - 0.03));
      next.goldPrice = Math.max(100, goldPrice + delta);
      effects.goldPrice = delta;
      message = delta >= 0
        ? `金价又涨了 ¥${delta}/克，观望的代价是后面采购更贵。`
        : `金价回落 ¥${-delta}/克，观望对了，采购成本降了。`;
      break;
    }
    case 'rushChange:accept':
      next.cash += 400; next.reputation += 3;
      effects.cash = 400; effects.reputation = 3;
      message = '答应修改并收了改单费，顾客连声道谢，口碑传开了。';
      break;
    case 'rushChange:chargeMore':
      next.cash += 800; next.reputation = Math.max(0, next.reputation - 1);
      effects.cash = 800; effects.reputation = -1;
      message = '加急费收到了，顾客嘴上没说什么，心里记了一笔。';
      break;
    case 'rushChange:refuse':
      next.reputation = Math.max(0, next.reputation - 2);
      effects.reputation = -2;
      message = '婉拒了修改，顾客不太满意，口碑受了影响。';
      break;
    case 'toolBreak:repair': {
      const cost = 400 * next.toolLevel;
      next.cash -= cost;
      next.toolPenalty = 0; next.toolPenaltyDays = 0;
      next.stats.spent += cost;
      effects.cash = -cost; effects.toolPenalty = 0;
      message = `花 ¥${cost.toLocaleString()} 把工具彻底修好，手感恢复如初。`;
      break;
    }
    case 'toolBreak:patch':
      next.cash -= 200;
      next.toolPenalty = 1; next.toolPenaltyDays = 2;
      next.stats.spent += 200;
      effects.cash = -200; effects.toolPenalty = 1;
      message = '简单修补了一下，接下来 2 天工具带伤（有效等级-1，容错变小）。';
      break;
    case 'toolBreak:ignore':
      next.toolPenalty = 1; next.toolPenaltyDays = 3;
      next.reputation = Math.max(0, next.reputation - 1);
      effects.toolPenalty = 1; effects.reputation = -1;
      message = '带伤上阵，接下来 3 天工具不好使，交付质量也受了牵连。';
      break;
    case 'festival:accept':
      if (rng() < 0.3) {
        next.cash += 1200; next.reputation = Math.max(0, next.reputation - 3);
        effects.cash = 1200; effects.reputation = -3;
        message = '节日单赶出来了，但赶工留了瑕疵，顾客不太满意。';
      } else {
        next.cash += 1500; next.reputation += 4;
        effects.cash = 1500; effects.reputation = 4;
        message = '节日单漂亮交付，送礼的人和收礼的人都夸好。';
      }
      next.dayLedger.income += effects.cash; next.dayLedger.orders += 1; next.ordersDone += 1;
      break;
    case 'festival:premium':
      next.cash += 2000; next.reputation += 2;
      effects.cash = 2000; effects.reputation = 2;
      next.dayLedger.income += 2000; next.dayLedger.orders += 1; next.ordersDone += 1;
      message = '收了节日溢价也把活做漂亮了，顾客觉得值。';
      break;
    case 'festival:refuse':
      next.reputation = Math.max(0, next.reputation - 1);
      effects.reputation = -1;
      message = '婉拒了节日单，对方转头去了别家。';
      break;
    case 'oldCustomer:discount':
      next.cash += 600; next.reputation += 5;
      effects.cash = 600; effects.reputation = 5;
      message = '老顾客优惠价成交，她逢人就夸这家店实在。';
      break;
    case 'oldCustomer:normal':
      next.cash += 900; next.reputation += 3;
      effects.cash = 900; effects.reputation = 3;
      message = '老顾客按正常价格又添了一件，口碑稳步上涨。';
      break;
    case 'oldCustomer:gift':
      next.cash -= 200; next.reputation += 8;
      effects.cash = -200; effects.reputation = 8;
      message = '免费保养做得细致，老顾客成了行走的招牌。';
      break;
    case 'supplyShort:buyExpensive':
      next.cash -= 1000;
      next.inventory.gold18 = Math.round((next.inventory.gold18 + 3) * 10) / 10;
      next.inventory.silver += 10;
      next.stats.spent += 1000;
      effects.cash = -1000; effects.gold18 = 3; effects.silver = 10;
      message = '高价补了料：18K 金 +3g、银料 +10g，至少不断工。';
      break;
    case 'supplyShort:substitute':
      next.inventory.silver += 15;
      next.reputation = Math.max(0, next.reputation - 2);
      effects.silver = 15; effects.reputation = -2;
      message = '改用银料替代方案，顾客对材质降级颇有微词。';
      break;
    case 'supplyShort:wait':
      next.reputation = Math.max(0, next.reputation - 1);
      effects.reputation = -1;
      message = '等料延期，顾客等得不耐烦。';
      break;
    case 'competition:enter':
      if (rng() < 0.55) {
        next.cash += 2500; next.reputation += 6;
        effects.cash = 2500; effects.reputation = 6;
        message = '比稿胜出！收藏家当场拍板，名声在圈子里传开了。';
      } else {
        next.cash -= 300; next.reputation = Math.max(0, next.reputation - 3);
        effects.cash = -300; effects.reputation = -3;
        message = '比稿落败，搭了报名费，还被同行比了下去。';
      }
      break;
    case 'competition:learn': {
      const gained = gainSkill(next.skills, 'design', 0.8, 6);
      next.skills = gained.skills;
      effects.designXp = gained.gained;
      message = `观摩了同行的方案，设计眼界开阔了（设计经验 +${gained.gained}）。`;
      break;
    }
    case 'competition:skip':
      message = '没参与这次竞争，专心做手头的活。';
      break;
    default:
      message = '无事发生。';
  }

  return { save: next, message, effects };
}
