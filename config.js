// 金匠小铺 · 现代精工工作室模拟经营配置（v4 改版）
export const CFG = {
  version: 'v4.0.0',
  shopName: 'ATELIER AURUM',
  grid: { NX: 96, NZ: 24 },
  bar: { L: 6.0, W: 1.1, H0: 0.30 },

  melt: {
    T_AMBIENT: 25, T_BAND_LO: 860, T_BAND_HI: 1015, T_MAX: 1085, T_HARD: 1180,
    HEAT_K: 17.5, T_TORCH: 1035, COOL_RATE: 4.5, DIFFUSE: 2.8,
    RADIUS: 12.5, BAND_HOLD: 0.20, OVERHEAT_HOLD: 1.5, OVERHEAT_SPEED: 0.06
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
  // 浇铸：玩家按住向下倾斜坩埚、左右移动对准模槽，分段充模；流速过猛会产生湍流卷气
  cast: {
    SEGS: 18, RATE: 2.35, READY_COVER: 0.95, COMPLETE_COVER: 0.985,
    TURB_LO: 0.78, TURB_RATE: 1.15, SMOOTH_MIN: 0.42
  },
  engrave: {
    RADIUS: 7.4, RATE: 5.4, TARGET_COV: 0.84, DEPTH: 0.104
  },
  engravePatterns: [
    { id: 'scroll', name: '缠枝祥云' },
    { id: 'diamond', name: '菱格星纹' },
    { id: 'heart', name: '双心铭刻' },
    { id: 'meander', name: '古法回纹' },
    { id: 'lotus', name: '福寿莲纹' },
    { id: 'dragon', name: '龙鳞祥纹' },
    { id: 'bamboo', name: '步步高竹' },
    { id: 'constellation', name: '星芒罗马' },
    { id: 'buddha', name: '佛像浮雕' },
    { id: 'cloud', name: '祥云锁边' },
    { id: 'longevity', name: '长命吉纹' }
  ],

  categories: {
    bangle:  { id: 'bangle',  name: '手镯', shape: 'ring',   weights: [14, 18, 22, 26], lengthScale: 0.96, widthScale: 0.42, thickScale: 0.84, feeMult: 1.05, bendLabel: '卷圆焊合' },
    ring:    { id: 'ring',    name: '戒指', shape: 'ring',   weights: [4, 6, 8, 10],    lengthScale: 0.48, widthScale: 0.34, thickScale: 0.82, feeMult: 1.18, bendLabel: '戒圈合圆' },
    stud:    { id: 'stud',    name: '耳钉', shape: 'stud',   weights: [2, 3, 4, 5],     lengthScale: 0.24, widthScale: 1.15, thickScale: 0.88, feeMult: 1.32, bendLabel: '镶爪筑底' },
    earring: { id: 'earring', name: '耳环', shape: 'hoop',   weights: [5, 7, 9, 12],    lengthScale: 0.56, widthScale: 0.32, thickScale: 0.76, feeMult: 1.25, bendLabel: '弯弧装扣' },
    pendant: { id: 'pendant', name: '吊坠', shape: 'plaque', weights: [6, 9, 12, 16],   lengthScale: 0.32, widthScale: 1.75, thickScale: 0.86, feeMult: 1.22, bendLabel: '压边装扣' },
    necklace:{ id: 'necklace',name: '项链', shape: 'chain',  weights: [8, 10, 12, 15],  lengthScale: 0.62, widthScale: 0.20, thickScale: 0.72, feeMult: 1.30, bendLabel: '编链装扣', noEngrave: true },
    lock:    { id: 'lock',    name: '长命锁', shape: 'plaque', weights: [8, 10, 12, 16], lengthScale: 0.42, widthScale: 1.62, thickScale: 0.96, feeMult: 1.26, bendLabel: '压边装扣', outline: 'lock', defaultPattern: 'longevity' },
    buddha:  { id: 'buddha',  name: '佛像牌', shape: 'plaque', weights: [10, 14, 18, 24], lengthScale: 0.30, widthScale: 1.55, thickScale: 1.06, feeMult: 1.45, bendLabel: '压边装扣', outline: 'buddha', defaultPattern: 'buddha' }
  },

  score: { weights: { melt: 15, hammer: 30, flat: 20, polish: 35 } },
  tiers: [
    { min: 92, name: '臻品', coef: 1.32 },
    { min: 82, name: '优品', coef: 1.15 },
    { min: 72, name: '良品', coef: 1.00 },
    { min: 64, name: '标准', coef: 0.88 },
    { min: 0,  name: '不合格', coef: 0 }
  ],

  economy: {
    price0: 800, priceMin: 560, priceMax: 1120, priceRev: 0.08, priceNoise: 75,
    settleFactor: 1.20, feedFactor: 1.04, consumables: 60, depositRate: 0.45,
    sellBack: 0.96,
    buyPremium: 0.05,
    startCash: 1200,
    startStock: 5,
    stockCap: 120,
    dailyRentBase: 1000,
    dailyRentStep: 120,       // 每天房租递增，逼玩家几关内见分晓
    dailyCustomerBase: 2,
    maxRework: 1,
    reworkLoss: 0.02,
    penaltyBespoke: 0.35,
    penaltyService: 0.55,
    // 交易类顾客价格系数
    usedBuyMult: 0.96,        // 回收旧金（与行情卖出价一致）
    usedLowballMult: 0.88,    // 压价回收
    usedLowballLeave: 0.35,   // 压价走人概率
    usedFakeChance: 0.20,     // 旧金掺假概率
    assayFee: 10,             // 验金费
    barSellMult: 1.05,        // 金条卖给顾客
    barBuyMult: 0.96,         // 回收顾客金条（与行情卖出价一致）
    showBuyMult: 0.96,        // 收购二手首饰（与行情卖出价一致）
    showSellMult: 1.15,       // 首饰展柜标价
    barGram: 5,               // 每根金条克重
    barSlots: 6,              // 金条展柜格数
    showcaseSlots: 6,         // 首饰展柜格数
    boutiqueCatsReq: 5,       // 精品店解锁所需首饰品类数（与 CFG.categories 一致共 5 类）
    showCraftMult: 1.25,      // 自制备货上架展柜零售倍数
    meltLoss: 0.04,           // 旧金/金条/首饰熔回金料的损耗（4%），防止回收→熔炼无成本套利
    remeltLoss: 0.08,         // 自制成品失败回炉的火耗（8%）：92% 返金料，8% 损耗
    scrapDeductMult: 0.96,    // 废料按当日行情卖出价(96%)抵扣手工费
    hotCatTipRate: 0.10,      // 每日流行款小费
    fabTip: 80,               // 口碑发酵小费
    rewardedAdTipMul: 2,      // 日结激励视频：今日小费翻倍倍数（每日限一次）
    hotCustomerWeights: { job: 55, used: 15, buyBar: 10, sellBar: 5, buyJewel: 8, sellJewel: 7 },
    tradeCaps: { usedGramsMax: 30, barGramsMax: 20 }
  },

  // 废料：按成品克重 1.2%（边角 0.6% / 金粉 0.48% / 灰渣 0.12%）
  scrap: {
    bins: [
      { id: 'edge', name: '边角剪料', desc: '铸口余料、剪裁金条头，成色极高', washRate: 0.86, refineRate: 0.97 },
      { id: 'dust', name: '打磨金粉', desc: '抛光轮与微雕笔收集的细碎金屑', washRate: 0.72, refineRate: 0.89 },
      { id: 'ash',  name: '氧化灰渣', desc: '高温熔炼与焊烧残留的暗渣，需熔炼提纯', washRate: 0.48, refineRate: 0.72 }
    ],
    ratio: { edge: 0.006, dust: 0.0048, ash: 0.0012 },
    reworkAdd: 0.005,
    failedAdd: 0.010,
    refineFeeBase: 60,
    refineFeePerGram: 10,
    refineMinGram: 1,       // 1g 废料即可熔金豆；满 5g/10g 铸金条
    quickSellFactor: 0.96,
    liquidFactor: 0.96
  },

  jobTypes: {
    refurb:  { id: 'refurb',  label: '翻新精抛', startStage: 'polish',  estSec: '4秒' },
    engrave: { id: 'engrave', label: '精雕铭刻', startStage: 'engrave', estSec: '6秒' },
    repair:  { id: 'repair',  label: '整形焊修', startStage: 'hammer',  estSec: '8秒' },
    bespoke: { id: 'bespoke', label: '全新高定', startStage: 'melt',    estSec: '14秒' }
  },

  // 工具间：每道动手工序对应的 3D 工具
  tools: {
    melt:    { id: 'torch',      name: '微火喷枪',  stage: '熔金' },
    hammer:  { id: 'hammer',     name: '平衡锻锤',  stage: '锻打' },
    bend:    { id: 'mandrel',    name: '卷圆芯棒',  stage: '塑形' },
    engrave: { id: 'engravePen', name: '微雕电刻笔', stage: '精雕' },
    polish:  { id: 'rotaryPen',  name: '旋转抛光笔', stage: '抛光' }
  },

  // 高利贷
  loan: { tiers: [3000, 5000, 10000], dailyRate: 0.05, days: 7 },

  // 顾客原型（9 个常规客，无彩蛋无耐心无声望）
  customers: [
    { id: 'office', name: '都市白领', jobType: 'refurb', cats: ['ring', 'bangle'], line: '“日常戴得有点划花发乌，帮我抛亮翻新！不过我有强迫症，达不到标准可不行。”', color: 0x3b5998, accent: 0xe2e8f0, minScore: 76, feeMult: 1.0, spec: { finish: 'mirror', pattern: 'none', targetReduce: 0.14, widthScale: 1.0, label: '精抛焕新' },
      stories: ['加班到十点，只有这枚戒指陪她熬过每个项目。', '这是她升职后给自己买的第一件金饰。', '她说抛亮了，像把这一年的晦气也磨掉。'],
      emotions: { haggleOk: ['行吧，看在你手艺人实在的份上。', '就加这些，做漂亮点！'], haggleFail: ['别得寸进尺，我预算就这么多。', '谈不拢，我找别家问问。'], leave: ['算了，不做了，浪费我时间。'], rework: ['再给你一次机会，别让我失望。'], high: ['哇，跟新的一样！下次还来你家。'], low: ['这做工……我自己回家再抛抛吧。'] } },
    { id: 'engraver', name: '古法雕花客', jobType: 'engrave', cats: ['pendant', 'bangle', 'ring', 'lock', 'buddha'], line: '“想要东方古法立体浮雕金饰，纹样细节要饱满清晰。”', color: 0x6d4c7d, accent: 0xfde68a, minScore: 78, feeMult: 1.24, spec: { finish: 'mirror', pattern: 'meander', targetReduce: 0.14, widthScale: 1.08, label: '精雕古法回纹' },
      stories: ['祖上开过银楼，他挑纹样比挑对象还认真。', '这枚挂件是替老母亲还愿用的。', '他从旧货市场淘来一块老金，想让它再活一次。'],
      emotions: { haggleOk: ['识货！这手艺值这个价。', '行，好纹样不便宜。'], haggleFail: ['一分钱一分货，你这价不诚心。', '雕花讲究师承，别拿路边摊比。'], leave: ['罢了罢了，我另请高明。'], rework: ['纹路差一口气，重来。'], high: ['这才是古法该有的筋骨，痛快！'], low: ['线条发飘，纹样没立起来。'] } },
    { id: 'fashionista', name: '时髦潮客', jobType: 'bespoke', cats: ['earring', 'stud', 'necklace'], line: '“想要精致灵动的足金耳饰，逛街拍照超显气色！”', color: 0xd97757, accent: 0xfef3c7, minScore: 78, feeMult: 1.32, spec: { finish: 'mirror', pattern: 'constellation', targetReduce: 0.14, widthScale: 1.0, label: '星芒轻奢耳饰' },
      stories: ['她的小红书收藏夹里全是“小众高级感”。', '今晚有场直播，她需要一副上镜的耳饰。', '她说金饰不是土，是看谁戴。'],
      emotions: { haggleOk: ['行行行，好看最重要，加！', '贵点无所谓，别撞款就行。'], haggleFail: ['小气鬼，拍照不好看我可不戴。', '哼，隔壁家说不定更便宜。'], leave: ['算了，我网上下单了。'], rework: ['不行不行，这个角度不上镜。'], high: ['啊啊啊太好看了，链接给我！'], low: ['这光泽……滤镜都救不回来。'] } },
    { id: 'commuter', name: '急单路人', jobType: 'repair', cats: ['earring', 'ring', 'bangle'], line: '“不小心压变形开裂了，敲正焊合再抛光，时间比较紧！”', color: 0x4b6352, accent: 0xfde68a, minScore: 74, feeMult: 1.15, spec: { finish: 'mirror', pattern: 'none', targetReduce: 0.14, widthScale: 1.0, label: '整形焊合修复' },
      stories: ['赶地铁时被人群挤了一下，戒指弯了。', '这是结婚十周年礼物，今晚要戴着吃饭。', '他一边看表一边说：师傅，能快点吗？'],
      emotions: { haggleOk: ['好，能今晚拿到就行！', '加钱没问题，别耽误我赶车。'], haggleFail: ['都这么赶了你还磨价？', '算了，我先去别处看看。'], leave: ['来不及了，我走了！'], rework: ['再修一下，晚上真要用。'], high: ['太好了，完全看不出坏过！'], low: ['这焊疤还在，戴着丢人。'] } },
    { id: 'couple', name: '新婚情侣', jobType: 'bespoke', cats: ['ring', 'bangle', 'lock', 'necklace'], line: '“定制双心铭刻婚庆对饰，质感一定要足，瑕疵绝不妥协！”', color: 0xbe6b7e, accent: 0xfde2e4, minScore: 82, feeMult: 1.44, spec: { finish: 'mirror', pattern: 'heart', targetReduce: 0.15, widthScale: 1.10, label: '双心铭刻定制' },
      stories: ['他们挑了很久，最后决定亲手定一对婚戒。', '男生偷偷说，双心纹样是他们的纪念日暗号。', '婚礼在下个月，这是他们第一件共同财产。'],
      emotions: { haggleOk: ['老公，加吧，一辈子就一次！', '行，只要寓意好，值！'], haggleFail: ['结婚的东西你都舍不得？', '我们再商量商量。'], leave: ['不定了，换一家。'], rework: ['师傅，结婚戒指不能将就，再修修吧。'], high: ['太美了，以后年年都来你家！'], low: ['这做工……婚礼上怎么拿得出手。'] } },
    { id: 'gift_buyer', name: '礼赠贵客', jobType: 'engrave', cats: ['pendant', 'stud', 'lock', 'buddha'], line: '“送长辈挚友的平安金饰，帮忙雕一幅福寿莲纹！”', color: 0x0f766e, accent: 0xfde68a, minScore: 80, feeMult: 1.36, spec: { finish: 'mirror', pattern: 'lotus', targetReduce: 0.14, widthScale: 1.05, label: '福寿莲纹雕花' },
      stories: ['母亲七十大寿，他跑了三家金店才选中这里。', '这块料是外婆传下来的，他想再加点新意。', '他说长辈嘴上说别乱花钱，收到还是笑得合不拢嘴。'],
      emotions: { haggleOk: ['好，只要老人高兴！', '行，做精细点，钱好说。'], haggleFail: ['给长辈的东西你还加价？', '我去别家问问。'], leave: ['算了，心意到了就行。'], rework: ['师傅，福字要圆润，再修修。'], high: ['这份礼算送对了，谢谢师傅！'], low: ['老人看了怕是要念叨，这花纹不吉利。'] } },
    { id: 'creator', name: '时尚博主', jobType: 'bespoke', cats: ['pendant', 'earring', 'bangle', 'necklace'], line: '“要古法拉丝柔光质感，配竹节雕花上镜超高级！”', color: 0x2d7a6e, accent: 0xf6d48a, minScore: 83, feeMult: 1.48, spec: { finish: 'satin', pattern: 'bamboo', targetReduce: 0.14, widthScale: 1.06, label: '古法拉丝竹节' },
      stories: ['这条视频要是爆了，评论区肯定全在问链接。', '她专门带了补光灯，说每一步都要拍下来。', '她跟粉丝约好了，今晚十点见作品。'],
      emotions: { haggleOk: ['行，算我投资手艺人了。', '加！但你要让我拍全程。'], haggleFail: ['我粉丝多的是，别摆架子。', '这价格我一条广告都不止。'], leave: ['不拍了，换一家拍。'], rework: ['镜头里不显质感，再处理下。'], high: ['这条必火，我已经想好标题了！'], low: ['这效果发出去要掉粉的。'] } },
    { id: 'rush_vip', name: '挑剔贵宾', jobType: 'repair', cats: ['pendant', 'bangle', 'ring', 'necklace'], line: '“今晚晚宴急戴，品相必须极佳，若做砸了可要照价赔偿！”', color: 0x993d3d, accent: 0xfcd34d, minScore: 82, feeMult: 1.68, spec: { finish: 'mirror', pattern: 'none', targetReduce: 0.14, widthScale: 1.04, label: '加急精修' },
      stories: ['晚宴七点开始，她的车就在门口等着。', '这条手镯是她今晚礼服的唯一配饰。', '她翻了翻日程，说：我时间不多。'],
      emotions: { haggleOk: ['钱不是问题，效果必须是问题。', '行，别让我在晚宴上丢脸。'], haggleFail: ['你知道我今晚什么场合吗？', '再浪费时间我直接走。'], leave: ['算了，我戴别的。'], rework: ['我最后信你一次。'], high: ['完美，今晚全场最亮的会是我。'], low: ['这种东西也敢拿给我？'] } },
    { id: 'collector', name: '高净值藏家', jobType: 'bespoke', cats: ['bangle', 'pendant', 'ring', 'lock', 'buddha'], line: '“重金收藏龙鳞重工金饰，品相不达 88 分恕不收货！”', color: 0x1e293b, accent: 0xe8be6b, minScore: 88, feeMult: 2.25, spec: { finish: 'mirror', pattern: 'dragon', targetReduce: 0.17, widthScale: 1.15, label: '龙鳞重工传世' },
      stories: ['他收藏了一整柜古法金器，只缺一件龙鳞重工。', '他说好东西不怕贵，怕的是匠气。', '他戴着白手套来的，连坐下都很讲究。'],
      emotions: { haggleOk: ['行家谈价，痛快。', '可以，但品相一分数都不能少。'], haggleFail: ['我买的是传世，不是地摊货。', '这价不谈也罢。'], leave: ['看来这家店名不副实。'], rework: ['宝物不厌精，再给你一次机会。'], high: ['这件可以进我的柜子了，很好。'], low: ['差之毫厘，失之千里，不收。'] } },
    { id: 'devout', name: '祈福香客', jobType: 'engrave', cats: ['buddha', 'lock'], line: '“想为家里老人请一件佛像浮雕金牌，纹样要端庄饱满、线条清晰。”', color: 0x7c5a3a, accent: 0xfde68a, minScore: 80, feeMult: 1.42, spec: { finish: 'mirror', pattern: 'buddha', targetReduce: 0.14, widthScale: 1.05, label: '佛像浮雕祈福' },
      stories: ['他刚从山上的寺里回来，想请一件随身平安牌。', '这块金牌是替母亲求的，不求贵重只求心意。', '他说佛像要慈眉善目，线条不能飘。'],
      emotions: { haggleOk: ['心诚则灵，这价我认。', '行，只要纹样庄重，多添些工钱也值。'], haggleFail: ['请佛牌讲究诚心，你这价太轻慢。', '我再添些香火钱，你再让让。'], leave: ['罢了，缘分未到。'], rework: ['纹样还不够庄重，劳烦再修一修。'], high: ['法相庄严，慈悲具足，家里老人一定欢喜！', '端庄饱满，佛首与莲座神韵绝佳，师傅功德无量！'], low: ['线条散乱，看不出佛像的慈悲相。'] } },
    { id: 'bridal', name: '婚嫁金客', jobType: 'bespoke', cats: ['necklace', 'lock', 'bangle'], line: '“女儿出嫁要配一套古法金饰，项链和长命锁都要喜庆精致！”', color: 0xa83232, accent: 0xfcd34d, minScore: 82, feeMult: 1.55, spec: { finish: 'mirror', pattern: 'cloud', targetReduce: 0.14, widthScale: 1.08, label: '祥云婚嫁定制' },
      stories: ['下个月女儿出嫁，嫁妆里一定要有一件亲手打的足金饰。', '她挑了好几家的款式，最后还是觉得老手艺靠谱。', '她说金饰要亮堂，图个以后日子红火。'],
      emotions: { haggleOk: ['喜事临门，不差这点工钱！', '行，只要嫁妆体面，值！'], haggleFail: ['嫁妆哪能图便宜，你这价没诚意。', '我去问问别家金铺。'], leave: ['算了，别耽误我准备嫁妆。'], rework: ['喜事不能将就，师傅再费心改改。'], high: ['这才像样！婚礼那天一定风光。'], low: ['这做工拿去做嫁妆，可不太体面。'] } }
  ],

  // 18 个随机事件（含 7 个带二选一决策）
  events: [
    { id: 'steady', title: '平稳行情', tag: '金价微幅震荡，按部就班做生意', kind: 'neutral', weight: 14, priceDelta: 0, feeMod: 1.0 },
    { id: 'dip', title: '金价骤跌', tag: '低位抄底囤货良机', kind: 'neutral', weight: 10, priceDelta: -95, feeMod: 0.96 },
    { id: 'crash', title: '抛售寒潮', tag: '大跌抄底 · 客流偏淡', kind: 'bad', weight: 6, priceDelta: -135, feeMod: 0.92, extraCust: -1 },
    { id: 'surge', title: '避险大涨', tag: '高位出货赚差价', kind: 'good', weight: 10, priceDelta: 105, feeMod: 1.08 },
    { id: 'boom', title: '金价狂飙', tag: '囤金变现收益翻倍', kind: 'good', weight: 5, priceDelta: 145, feeMod: 1.12 },
    { id: 'wedding', title: '婚庆旺季', tag: '工费 +20% · 客流 +1', kind: 'good', weight: 11, priceDelta: 20, feeMod: 1.20, extraCust: 1 },
    { id: 'viral', title: '探店出圈', tag: '门头排队，客流 +1 · 小费 +20%', kind: 'good', weight: 9, priceDelta: 0, feeMod: 1.05, extraCust: 1, tipMod: 0.20 },
    { id: 'audit', title: '税务稽查', tag: '税务员上门查账——配合检查还是走动关系？', kind: 'bad', weight: 7, priceDelta: 0, feeMod: 1.0, choices: [
      { label: '配合检查（罚 150 币）', apply: { cash: -150 } },
      { label: '花 300 币走关系（免罚，当天无负面事件）', apply: { cash: -300, neutralOnly: true } }
    ] },
    { id: 'expo', title: '金工展会', tag: '工艺被看见，今日工费 +20%', kind: 'good', weight: 8, priceDelta: 0, feeMod: 1.20 },
    { id: 'influencer', title: '网红探店', tag: '免费送她一件小饰品？还是正常收费？', kind: 'good', weight: 8, priceDelta: 0, feeMod: 1.05, choices: [
      { label: '免费送一件小饰品（−100 币，当日小费 +50%）', apply: { cash: -100, tipMod: 0.50 } },
      { label: '正常收费（无额外效果）', apply: {} }
    ] },
    { id: 'shortage', title: '原料紧缺', tag: '金价看涨——高价进货还是暂停接加工单？', kind: 'bad', weight: 7, priceDelta: 90, feeMod: 1.0, choices: [
      { label: '高价进货（今日金价 +15%，照常接单）', apply: { priceMul: 1.15 } },
      { label: '今日暂停接加工单', apply: { blockJob: true } }
    ] },
    { id: 'pricewar', title: '同行低价倾销', tag: '对面金店打价格战，怎么接？', kind: 'bad', weight: 6, priceDelta: 0, feeMod: 1.0, choices: [
      { label: '跟进降价（今日工费 −10%，客流不变）', apply: { feeMul: 0.90 } },
      { label: '不跟价（客流 −1，回收价 −10%）', apply: { extraCust: -1, recPenalty: 0.10 } }
    ] },
    { id: 'blackout', title: '停电停工', tag: '片区线路检修，今日只能完成 1 单加工，耗材费翻倍', kind: 'bad', weight: 5, priceDelta: 0, feeMod: 1.0, jobCap: 1, consumableMul: 2 },
    { id: 'returnee', title: '老客回访', tag: '熟客带朋友来捧场，客流 +1 · 工费 +5%', kind: 'good', weight: 8, priceDelta: 0, feeMod: 1.05, extraCust: 1 },
    { id: 'oldgold', title: '旧金潮', tag: '街坊翻箱底卖旧金，客流 +1 · 回收生意红火', kind: 'neutral', weight: 8, priceDelta: -20, feeMod: 1.0, extraCust: 1 },
    { id: 'apprentice', title: '学徒帮忙', tag: '学徒来搭把手，今日耗材费 −30%', kind: 'good', weight: 6, priceDelta: 0, feeMod: 1.0, consumableMul: 0.7 },
    { id: 'festival', title: '庙会节庆', tag: '香客游人络绎，工费 +15% · 客流 +1', kind: 'good', weight: 7, priceDelta: 15, feeMod: 1.15, extraCust: 1 },
    { id: 'rumor', title: '金价传闻', tag: '坊间盛传金价要涨——跟不跟？', kind: 'neutral', weight: 6, priceDelta: 0, feeMod: 1.0, choices: [
      { label: '花钱探消息收货（−200 币，今日金价 +8%）', apply: { cash: -200, priceMul: 1.08 } },
      { label: '稳坐钓鱼台（无额外效果）', apply: {} }
    ] },
    { id: 'safety', title: '消防检查', tag: '街道消防上门检查，怎么处理？', kind: 'bad', weight: 5, priceDelta: 0, feeMod: 1.0, choices: [
      { label: '立即整改（−120 币）', apply: { cash: -120 } },
      { label: '停业半日迎检（今日客流 −1）', apply: { extraCust: -1 } }
    ] }
  ],

  // 文案池：作品命名 / 周报评语
  workNames: {
    prefix: ['鎏金', '素圈', '缠枝', '古法', '星芒', '福寿', '云纹', '双心', '竹节', '龙鳞', '清晖', '月华'],
    suffix: { bangle: ['手镯', '镯'], ring: ['戒指', '指环'], stud: ['耳钉', '耳珠'], earring: ['耳环', '耳坠'], pendant: ['吊坠', '佩'], necklace: ['项链', '颈链'], lock: ['长命锁', '平安锁'], buddha: ['佛牌', '佛像牌'] }
  },
  weeklyGrades: [
    { min: 2200, grade: 'S', text: '日进斗金，街坊都说这家小店有大师气象。' },
    { min: 1200, grade: 'A', text: '生意红火，回头客已经在门口排队了。' },
    { min: 400, grade: 'B', text: '稳扎稳打，日子虽然紧巴但有奔头。' },
    { min: 0, grade: 'C', text: '这周有点难熬，下周得把账算细一点。' }
  ],
  // 商业化预留：初版不接广告/内购，仅保留开关与广告位 ID 配置位，后续接宿主 SDK 时启用
  platform: {
    adsEnabled: false, iapEnabled: false,
    rewardedAdUnitId: '', interstitialAdUnitId: '', iapProductId: ''
  },
  loanSharkLines: [
    '“小老板，手头紧不紧？我这儿利息好商量。”',
    '“借不借随你，不过拖久了，可就不是这个价了。”',
    '“还有几天，你心里有数吧？”',
    '“别怪我没提醒你，这条街的铺子我很熟。”',
    '“明天最后期限，钱准备好了吗？”',
    '“最后一天了，别让我亲自来收铺子。”'
  ],
  tutorialLines: [
    '欢迎开张！点击柜台前顾客卡片上的「立即接待」接单。',
    '加工前先去 3D 工具间取对应工具，拿到手才能开工。'
  ]
};