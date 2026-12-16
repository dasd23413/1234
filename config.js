// 金匠小铺 · 现代精工工作室模拟经营配置
export const CFG = {
  version: 'v2.0.0',
  shopName: 'ATELIER AURUM',
  grid: { NX: 96, NZ: 24 },
  bar: { L: 6.0, W: 1.1, H0: 0.30 },

  // 丝滑快节奏加工参数（10-14 秒完成一件手镯）
  melt: {
    T_AMBIENT: 25, T_BAND_LO: 860, T_BAND_HI: 1015, T_MAX: 1085, T_HARD: 1180,
    HEAT_K: 17.5, T_TORCH: 1035, COOL_RATE: 4.5, DIFFUSE: 2.8,
    RADIUS: 12.5, BAND_HOLD: 0.20, OVERHEAT_HOLD: 1.5, OVERHEAT_SPEED: 0.06,
    MOLD_START: 20, MOLD_READY: 300, MOLD_HEAT: 260, MOLD_AMBIENT: 5, MOLD_SPLASH_PENALTY: 10
  },
  hammer: {
    TARGET_REDUCE: 0.14, RADIUS: 12.5, DEPTH: 0.095, MIN_H: 0.42, COOLDOWN: 0.125,
    UNIF_TOL: 0.40, CURV_MAX: 0.028,
    HARD_STEP: 0.036, HARD_LO: 0.48, HARD_SLOW: 0.36, ANNEAL_RATE: 3.8
  },
  polish: {
    R0: 0.58, R_MIN: 0.05, RATE: 5.2, RADIUS: 7.4,
    HEAT_LIMIT: 3.1, HEAT_COOL: 0.42, BURN_ADD: 0.16, BURN_PENALTY: 1.5, BURN_PENALTY_MAX: 25
  },
  engrave: {
    RADIUS: 7.4, RATE: 5.2, TARGET_COV: 0.84, DEPTH: 0.068
  },
  engravePatterns: [
    { id: 'scroll', name: '缠枝祥云' },
    { id: 'diamond', name: '菱格星纹' },
    { id: 'heart', name: '双心铭刻' }
  ],

  score: { weights: { melt: 15, hammer: 30, flat: 20, polish: 35 } },
  tiers: [
    { min: 90, name: '臻品', coef: 1.35 },
    { min: 80, name: '优品', coef: 1.18 },
    { min: 70, name: '良品', coef: 1.00 },
    { min: 60, name: '标准', coef: 0.90 },
    { min: 0, name: '返工', coef: 0 }
  ],

  economy: {
    price0: 800, priceMin: 360, priceMax: 1180, priceRev: 0.10, priceNoise: 42,
    settleFactor: 1.22, feedFactor: 1.025, consumables: 30, depositRate: 0.5, sellBack: 0.86,
    startCash: 12000, startStock: 18, stockCap: 50,
    dailyRentBase: 180,
    waste: { edge: 0.6, dust: 0.3, ash: 0.1 },
    recover: { edge: 0.95, dust: 0.88, ash: 0.65 },
    suppliers: [
      { rep: 0, premium: 0.18, name: '零散金商' },
      { rep: 60, premium: 0.13, name: '标准精炼' },
      { rep: 220, premium: 0.08, name: '金交所直供' }
    ],
    maxRework: 2, reworkLoss: 0.01, baseRep: 10, forcedAcceptRepFactor: 0.5, forcedAcceptCoef: 0.9
  },

  // 店铺订单类型：翻新快修 / 精雕铭刻 / 整形焊修 / 全套高定
  jobTypes: {
    refurb: { id: 'refurb', label: '翻新精抛', startStage: 'polish', estSec: '4秒' },
    engrave: { id: 'engrave', label: '精雕铭刻', startStage: 'engrave', estSec: '6秒' },
    repair: { id: 'repair', label: '整形焊修', startStage: 'hammer', estSec: '8秒' },
    bespoke: { id: 'bespoke', label: '全新高定', startStage: 'melt', estSec: '14秒' }
  },

  // 顾客原型（含 3D 服装配色、订单类型、雕刻花纹与口头诉求）
  customers: [
    { id: 'office', name: '都市白领', jobType: 'refurb', line: '“戴久了发乌划花，帮我抛光翻新一下！”', color: 0x3b5998, accent: 0xe2e8f0, minScore: 72, feeMult: 1.0, patience: 3, repMult: 0.9, spec: { finish: 'mirror', pattern: 'none', targetReduce: 0.14, widthScale: 1.0, label: '旧镯抛光翻新' } },
    { id: 'engraver', name: '古法雕花客', jobType: 'engrave', line: '“素镯太单调了，帮我精雕一圈缠枝祥云纹！”', color: 0x6d4c7d, accent: 0xfde68a, minScore: 74, feeMult: 1.25, patience: 3, repMult: 1.2, spec: { finish: 'mirror', pattern: 'scroll', targetReduce: 0.14, widthScale: 1.15, label: '精雕缠枝祥云' } },
    { id: 'commuter', name: '急单路人', jobType: 'repair', line: '“磕扁裂口了，能帮忙敲圆焊合翻新吗？”', color: 0x4b6352, accent: 0xfde68a, minScore: 70, feeMult: 1.15, patience: 2, repMult: 1.1, spec: { finish: 'mirror', pattern: 'none', targetReduce: 0.14, widthScale: 1.0, label: '整形焊合修复' } },
    { id: 'couple', name: '新婚情侣', jobType: 'bespoke', line: '“定制宽版双心铭刻对镯，预算充足！”', color: 0xbe6b7e, accent: 0xfde2e4, minScore: 78, feeMult: 1.42, patience: 3, repMult: 1.4, spec: { finish: 'mirror', pattern: 'heart', targetReduce: 0.16, widthScale: 1.25, label: '宽版双心高定' } },
    { id: 'creator', name: '时尚博主', jobType: 'bespoke', line: '“要古法拉丝柔光款，拍照超有质感！”', color: 0x2d7a6e, accent: 0xf6d48a, minScore: 80, feeMult: 1.48, patience: 2, repMult: 1.6, spec: { finish: 'satin', pattern: 'none', targetReduce: 0.14, widthScale: 1.1, label: '古法拉丝柔光' } },
    { id: 'rush_vip', name: '急单贵宾', jobType: 'repair', line: '“今晚送礼急用，先整形再抛亮，工费从优！”', color: 0x993d3d, accent: 0xfcd34d, minScore: 74, feeMult: 1.65, patience: 2, repMult: 1.3, spec: { finish: 'mirror', pattern: 'none', targetReduce: 0.14, widthScale: 1.05, label: '加急整形翻新' } },
    { id: 'collector', name: '高净值藏家', jobType: 'bespoke', line: '“重金传世菱格雕花素镯，品相必须够顶！”', color: 0x1e293b, accent: 0xe8be6b, minScore: 86, feeMult: 2.2, patience: 2, repMult: 2.0, spec: { finish: 'mirror', pattern: 'diamond', targetReduce: 0.18, widthScale: 1.32, label: '重工菱格传世' } }
  ],

  events: [
    { id: 'steady', title: '平稳行情', tag: '正常营业', priceDelta: 0, feeMod: 1.0, repMod: 1.0 },
    { id: 'dip', title: '金价回落', tag: '囤金良机', priceDelta: -65, feeMod: 1.0, repMod: 1.0 },
    { id: 'surge', title: '避险走高', tag: '成品溢价', priceDelta: 70, feeMod: 1.05, repMod: 1.0 },
    { id: 'wedding', title: '婚庆旺季', tag: '工费 +25%', priceDelta: 10, feeMod: 1.25, repMod: 1.1 },
    { id: 'viral', title: '探店爆火', tag: '声望 +50%', priceDelta: 0, feeMod: 1.05, repMod: 1.5 }
  ],

  staff: [
    { id: 'apprentice', name: '熔锻助手', badge: '可派发代工', hireCost: 1600, dailyWage: 120, bonus: '代工 / 熔锻+20%' },
    { id: 'polisher', name: '精抛技师', badge: '代工保优品', hireCost: 2800, dailyWage: 210, bonus: '代工83+分 / 防烧糊' },
    { id: 'manager', name: '首席顾问', badge: '零售 +15%', hireCost: 4200, dailyWage: 320, bonus: '议价90% / 引客' }
  ],

  upgrades: [
    {
      id: 'studio', name: '精品店规模',
      levels: [
        { name: '临街工作室', cost: 0, slots: 1, rent: 180, tag: '1 展柜 · 3客/日' },
        { name: '定制沙龙', cost: 3500, slots: 2, rent: 300, tag: '2 展柜 · 4客/日' },
        { name: '轻奢旗舰店', cost: 8500, slots: 3, rent: 480, tag: '3 展柜 · 工费+15%' }
      ]
    },
    {
      id: 'furnace', name: '感应熔金炉',
      levels: [
        { name: '丙烷火枪', cost: 0, tag: '基础加热' },
        { name: '高频温控炉', cost: 2200, tag: '升温+30% · 难过热' }
      ]
    },
    {
      id: 'hammer', name: '精工锻锤',
      levels: [
        { name: '手工铁锤', cost: 0, tag: '基础手锤' },
        { name: '平衡钢锤', cost: 1800, tag: '均匀容差+15%' },
        { name: '气动微距锤', cost: 4500, tag: '均匀容差+30%' }
      ]
    },
    {
      id: 'engraver', name: '微雕电刻笔',
      levels: [
        { name: '手工推刻刀', cost: 0, tag: '基础雕刻' },
        { name: '高频微雕笔', cost: 2400, tag: '雕刻+40% · 精准走线' }
      ]
    },
    {
      id: 'polisher', name: '磁力抛光',
      levels: [
        { name: '台式布轮', cost: 0, tag: '基础抛光' },
        { name: '磁力抛光机', cost: 2800, tag: '速率+45% · 极难烧糊' }
      ]
    },
    {
      id: 'recovery', name: '废料提纯',
      levels: [
        { name: '手工筛盘', cost: 0, tag: '回收 ~90%' },
        { name: '离心提纯仪', cost: 2000, tag: '全废料回收 +5%' }
      ]
    },
    {
      id: 'vault', name: '恒温金库',
      levels: [
        { name: '50g 保险箱', cost: 0, tag: '上限 50g' },
        { name: '150g 金库', cost: 1400, tag: '上限 150g' }
      ]
    }
  ],

  repLevels: [
    { min: 0, name: '初创店' },
    { min: 60, name: '口碑店' },
    { min: 150, name: '设计名店' },
    { min: 300, name: '高定工坊' },
    { min: 600, name: '殿堂级' }
  ]
};
