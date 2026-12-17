// 金匠小铺 · 现代精工工作室模拟经营配置
export const CFG = {
  version: 'v3.0.0',
  shopName: 'ATELIER AURUM',
  grid: { NX: 96, NZ: 24 },
  bar: { L: 6.0, W: 1.1, H0: 0.30 },

  // 丝滑快节奏加工参数
  melt: {
    T_AMBIENT: 25, T_BAND_LO: 860, T_BAND_HI: 1015, T_MAX: 1085, T_HARD: 1180,
    HEAT_K: 17.5, T_TORCH: 1035, COOL_RATE: 4.5, DIFFUSE: 2.8,
    RADIUS: 12.5, BAND_HOLD: 0.20, OVERHEAT_HOLD: 1.5, OVERHEAT_SPEED: 0.06,
    MOLD_START: 20, MOLD_READY: 300, MOLD_HEAT: 260, MOLD_AMBIENT: 5, MOLD_SPLASH_PENALTY: 10
  },
  hammer: {
    TARGET_REDUCE: 0.14, RADIUS: 12.5, DEPTH: 0.095, MIN_H: 0.42, COOLDOWN: 0.125,
    UNIF_TOL: 0.38, CURV_MAX: 0.026,
    HARD_STEP: 0.038, HARD_LO: 0.48, HARD_SLOW: 0.36, ANNEAL_RATE: 3.8
  },
  polish: {
    R0: 0.58, R_MIN: 0.05, RATE: 5.2, RADIUS: 7.4,
    HEAT_LIMIT: 3.0, HEAT_COOL: 0.42, BURN_ADD: 0.16, BURN_PENALTY: 1.8, BURN_PENALTY_MAX: 28
  },
  engrave: {
    RADIUS: 7.4, RATE: 5.4, TARGET_COV: 0.84, DEPTH: 0.068
  },
  engravePatterns: [
    { id: 'scroll', name: '缠枝祥云' },
    { id: 'diamond', name: '菱格星纹' },
    { id: 'heart', name: '双心铭刻' },
    { id: 'meander', name: '古法回纹' },
    { id: 'lotus', name: '福寿莲纹' },
    { id: 'dragon', name: '龙鳞祥纹' },
    { id: 'bamboo', name: '步步高竹' },
    { id: 'constellation', name: '星芒罗马' }
  ],

  // 精细饰品尺寸比例（还原真实首饰的纤细度与相对大小）
  categories: {
    bangle:  { id: 'bangle',  name: '手镯', shape: 'ring',   weights: [14, 18, 22, 26], lengthScale: 0.96, widthScale: 0.42, thickScale: 0.84, feeMult: 1.05, bendLabel: '卷圆焊合' },
    ring:    { id: 'ring',    name: '戒指', shape: 'ring',   weights: [4, 6, 8, 10],    lengthScale: 0.48, widthScale: 0.34, thickScale: 0.82, feeMult: 1.18, bendLabel: '戒圈合圆' },
    stud:    { id: 'stud',    name: '耳钉', shape: 'stud',   weights: [2, 3, 4, 5],     lengthScale: 0.24, widthScale: 1.15, thickScale: 0.88, feeMult: 1.32, bendLabel: '镶爪筑底' },
    earring: { id: 'earring', name: '耳环', shape: 'hoop',   weights: [5, 7, 9, 12],    lengthScale: 0.56, widthScale: 0.32, thickScale: 0.76, feeMult: 1.25, bendLabel: '弯弧装扣' },
    pendant: { id: 'pendant', name: '吊坠', shape: 'plaque', weights: [6, 9, 12, 16],   lengthScale: 0.32, widthScale: 1.75, thickScale: 0.86, feeMult: 1.22, bendLabel: '压边装扣' }
  },

  score: { weights: { melt: 15, hammer: 30, flat: 20, polish: 35 } },
  tiers: [
    { min: 92, name: '臻品', coef: 1.32 },
    { min: 82, name: '优品', coef: 1.15 },
    { min: 72, name: '良品', coef: 1.00 },
    { min: 64, name: '标准', coef: 0.88 },
    { min: 0,  name: '不合格', coef: 0 }
  ],

  // 强化经营难度：更少日客流 + 固定高房租 + 失败赔付违约金 + 行情波动囤货 + 三类磨损金料提纯
  economy: {
    price0: 800, priceMin: 560, priceMax: 1120, priceRev: 0.08, priceNoise: 75,
    settleFactor: 1.20, feedFactor: 1.04, consumables: 40, depositRate: 0.45,
    sellBack: 0.96,           // 行情挂牌卖出系数（接近现货价，方便低买高卖赚差价）
    buyPremium: 0.05,         // 黄金批发行情买入加价 5%（囤货价差空间清晰）
    startCash: 8600,
    startStock: 12,
    stockCap: 120,            // 扩大保险柜容量，便于低位囤货等涨价
    dailyRentBase: 360,       // 每日固定房租（硬性经营压力）
    dailyCustomerBase: 2,     // 每日基础仅 2 位顾客（每单都关键）
    maxRework: 1,             // 仅允许 1 次返工抢救
    reworkLoss: 0.02,         // 返工增加 2% 磨损金料损耗
    penaltyBespoke: 0.25,     // 高定失败：赔付订单总额 25% 违约金并退还定金
    penaltyService: 0.45,     // 来料翻新/雕花/修整失败：赔付工费 45% 违约金并退还定金
    failRepLoss: 8,           // 失败扣除声望
    haggleLeaveRepLoss: 3,    // 议价惹怒客人扣声望
    baseRep: 10
  },

  // 三类磨损金料回收参数
  scrap: {
    bins: [
      { id: 'edge', name: '边角剪料', desc: '铸口余料、剪裁金条头，成色极高', washRate: 0.86, refineRate: 0.97 },
      { id: 'dust', name: '打磨金粉', desc: '抛光轮与微雕笔收集的细碎金屑', washRate: 0.72, refineRate: 0.89 },
      { id: 'ash',  name: '氧化灰渣', desc: '高温熔炼与焊烧残留的暗渣，需熔炼提纯', washRate: 0.48, refineRate: 0.72 }
    ],
    refineFeeBase: 45,        // 高频提纯熔炼每次固定耗材费
    refineFeePerGram: 8,      // 每克追加熔炼辅料费
    quickSellFactor: 0.82     // 未提纯废料直接变现折价系数
  },

  // 店铺订单类型
  jobTypes: {
    refurb:  { id: 'refurb',  label: '翻新精抛', startStage: 'polish',  estSec: '4秒' },
    engrave: { id: 'engrave', label: '精雕铭刻', startStage: 'engrave', estSec: '6秒' },
    repair:  { id: 'repair',  label: '整形焊修', startStage: 'hammer',  estSec: '8秒' },
    bespoke: { id: 'bespoke', label: '全新高定', startStage: 'melt',    estSec: '14秒' }
  },

  // 顾客原型（含常规客 + 罕见彩蛋客）
  customers: [
    { id: 'office', name: '都市白领', jobType: 'refurb', cats: ['ring', 'bangle'], line: '“日常戴得有点划花发乌，帮我抛亮翻新！不过我有强迫症，达不到标准可不行。”', color: 0x3b5998, accent: 0xe2e8f0, minScore: 76, feeMult: 1.0, patience: 2, repMult: 0.95, spec: { finish: 'mirror', pattern: 'none', targetReduce: 0.14, widthScale: 1.0, label: '精抛焕新' } },
    { id: 'engraver', name: '古法雕花客', jobType: 'engrave', cats: ['pendant', 'bangle', 'ring'], line: '“想要东方古法立体浮雕金饰，纹样细节要饱满清晰。”', color: 0x6d4c7d, accent: 0xfde68a, minScore: 78, feeMult: 1.24, patience: 2, repMult: 1.25, spec: { finish: 'mirror', pattern: 'meander', targetReduce: 0.14, widthScale: 1.08, label: '精雕古法回纹' } },
    { id: 'fashionista', name: '时髦潮客', jobType: 'bespoke', cats: ['earring', 'stud'], line: '“想要精致灵动的足金耳饰，逛街拍照超显气色！”', color: 0xd97757, accent: 0xfef3c7, minScore: 78, feeMult: 1.32, patience: 2, repMult: 1.3, spec: { finish: 'mirror', pattern: 'constellation', targetReduce: 0.14, widthScale: 1.0, label: '星芒轻奢耳饰' } },
    { id: 'commuter', name: '急单路人', jobType: 'repair', cats: ['earring', 'ring', 'bangle'], line: '“不小心压变形开裂了，敲正焊合再抛光，时间比较紧！”', color: 0x4b6352, accent: 0xfde68a, minScore: 74, feeMult: 1.15, patience: 2, repMult: 1.1, spec: { finish: 'mirror', pattern: 'none', targetReduce: 0.14, widthScale: 1.0, label: '整形焊合修复' } },
    { id: 'couple', name: '新婚情侣', jobType: 'bespoke', cats: ['ring', 'bangle'], line: '“定制双心铭刻婚庆对饰，质感一定要足，瑕疵绝不妥协！”', color: 0xbe6b7e, accent: 0xfde2e4, minScore: 82, feeMult: 1.44, patience: 2, repMult: 1.45, spec: { finish: 'mirror', pattern: 'heart', targetReduce: 0.15, widthScale: 1.10, label: '双心铭刻定制' } },
    { id: 'gift_buyer', name: '礼赠贵客', jobType: 'engrave', cats: ['pendant', 'stud'], line: '“送长辈挚友的平安金饰，帮忙雕一幅福寿莲纹！”', color: 0x0f766e, accent: 0xfde68a, minScore: 80, feeMult: 1.36, patience: 2, repMult: 1.35, spec: { finish: 'mirror', pattern: 'lotus', targetReduce: 0.14, widthScale: 1.05, label: '福寿莲纹雕花' } },
    { id: 'creator', name: '时尚博主', jobType: 'bespoke', cats: ['pendant', 'earring', 'bangle'], line: '“要古法拉丝柔光质感，配竹节雕花上镜超高级！”', color: 0x2d7a6e, accent: 0xf6d48a, minScore: 83, feeMult: 1.48, patience: 2, repMult: 1.6, spec: { finish: 'satin', pattern: 'bamboo', targetReduce: 0.14, widthScale: 1.06, label: '古法拉丝竹节' } },
    { id: 'rush_vip', name: '挑剔贵宾', jobType: 'repair', cats: ['pendant', 'bangle', 'ring'], line: '“今晚晚宴急戴，品相必须极佳，若做砸了可要照价赔偿！”', color: 0x993d3d, accent: 0xfcd34d, minScore: 82, feeMult: 1.68, patience: 1, repMult: 1.4, spec: { finish: 'mirror', pattern: 'none', targetReduce: 0.14, widthScale: 1.04, label: '加急精修' } },
    { id: 'collector', name: '高净值藏家', jobType: 'bespoke', cats: ['bangle', 'pendant', 'ring'], line: '“重金收藏龙鳞重工金饰，品相不达 88 分恕不收货！”', color: 0x1e293b, accent: 0xe8be6b, minScore: 88, feeMult: 2.25, patience: 2, repMult: 2.0, spec: { finish: 'mirror', pattern: 'dragon', targetReduce: 0.17, widthScale: 1.15, label: '龙鳞重工传世' } },

    // 彩蛋隐藏客（低概率偶遇）
    { id: 'egg_antique', isEgg: true, eggId: 'antique_master', name: '神秘古玩掌柜', jobType: 'refurb', cats: ['pendant', 'bangle'], line: '“这件压箱底的旧金器表面藏着不少老金灰，若翻新到 90 分以上，附带的老金粉全归你！”', color: 0x5b3a29, accent: 0xfbbf24, minScore: 85, feeMult: 1.55, patience: 2, repMult: 1.8, spec: { finish: 'satin', pattern: 'none', targetReduce: 0.14, widthScale: 1.05, label: '古法传世翻新' } },
    { id: 'egg_inspector', isEgg: true, eggId: 'guild_inspector', name: '微服行会鉴宝师', jobType: 'engrave', cats: ['ring', 'stud'], line: '“听说你手艺了得，特来暗访考校。若达 92 分臻品，行会特批一份足金料礼！”', color: 0x1e3a5f, accent: 0x93c5fd, minScore: 88, feeMult: 1.70, patience: 1, repMult: 2.2, spec: { finish: 'mirror', pattern: 'dragon', targetReduce: 0.15, widthScale: 1.05, label: '行会考校龙纹' } },
    { id: 'egg_director', isEgg: true, eggId: 'film_director', name: '剧组首席道具师', jobType: 'bespoke', cats: ['pendant', 'earring'], line: '“古装大片明天开机急缺一件压轴金饰！做成了给你双倍彩头，翻车可要赔剧组误工费！”', color: 0x7c2d12, accent: 0xfde047, minScore: 84, feeMult: 1.95, patience: 2, repMult: 1.7, spec: { finish: 'mirror', pattern: 'lotus', targetReduce: 0.15, widthScale: 1.08, label: '古装头面定制' } }
  ],

  events: [
    { id: 'steady', title: '平稳行情', tag: '金价微幅震荡', priceDelta: 0, feeMod: 1.0, repMod: 1.0 },
    { id: 'dip', title: '金价骤跌', tag: '低位抄底囤货良机', priceDelta: -95, feeMod: 0.96, repMod: 1.0 },
    { id: 'crash', title: '抛售寒潮', tag: '大跌抄底 · 客流偏淡', priceDelta: -135, feeMod: 0.92, repMod: 1.0 },
    { id: 'surge', title: '避险大涨', tag: '高位出货赚差价', priceDelta: 105, feeMod: 1.08, repMod: 1.0 },
    { id: 'boom', title: '金价狂飙', tag: '囤金变现收益翻倍', priceDelta: 145, feeMod: 1.12, repMod: 1.05 },
    { id: 'wedding', title: '婚庆旺季', tag: '工费 +25% · 偶有加客', priceDelta: 20, feeMod: 1.25, repMod: 1.15, extraCust: 1 },
    { id: 'viral', title: '探店出圈', tag: '声望 +50% · 偶有加客', priceDelta: 0, feeMod: 1.05, repMod: 1.5, extraCust: 1 }
  ],

  // 彩蛋图鉴定义
  easterEggs: [
    { id: 'sign_polish', name: '拭亮金匾', hint: '在门店界面点击墙上的“金匠小铺”招牌' },
    { id: 'tray_sweep', name: '垫下拾金', hint: '在门店界面点击工作台左边的零件托盘' },
    { id: 'lamp_wish', name: '聚光灵感', hint: '在门店界面点击右侧台式放大镜灯' },
    { id: 'grandmaster', name: '宗师手笔', hint: '单件作品综合评分达到 95 分以上' },
    { id: 'pure_flame', name: '炉火纯青', hint: '熔金阶段获得 98 分以上完美温控' },
    { id: 'antique_master', name: '古玩淘金', hint: '接待神秘古玩掌柜并达到 90 分以上' },
    { id: 'guild_inspector', name: '行会认证', hint: '通过微服行会鉴宝师 92 分严苛考校' },
    { id: 'film_director', name: '银幕传世', hint: '顺利完成剧组首席道具师急单' }
  ],

  repLevels: [
    { min: 0, name: '街边小摊' },
    { min: 50, name: '口碑工坊' },
    { min: 130, name: '精工名店' },
    { min: 260, name: '高定金铺' },
    { min: 500, name: '传世殿堂' }
  ]
};
