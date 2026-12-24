// 《金匠小铺》V3 · 技能系统（纯逻辑，无 DOM / 无 Three.js 依赖，可单测）
// 因果定位：技能不是装饰数字——它扩大工序容错、降低金属损耗、解锁复杂设计，
// 并在 design.evaluateDesign 中真实压低有效难度、抬高品质上限。

export const SKILLS = [
  { id: 'melt',    name: '熔炼', desc: '控温熔金，温度越稳，浇铸气孔越少。' },
  { id: 'cast',    name: '铸造', desc: '浇铸成型与脱模，决定毛坯的完整度。' },
  { id: 'forge',   name: '锻造', desc: '淬火、锻打与塑形，决定首饰的骨架与韧性。' },
  { id: 'engrave', name: '精雕', desc: '手工纹样与定制字，决定作品的辨识度。' },
  { id: 'set',     name: '镶嵌', desc: '宝石落座与爪位收紧，决定宝石稳不稳、闪不闪。' },
  { id: 'polish',  name: '抛光', desc: '去痕收光，决定表面质感与第一眼印象。' },
  { id: 'design',  name: '设计', desc: '轮廓、纹样与宝石搭配，解锁更复杂的设计。' },
  { id: 'business', name: '经营', desc: '谈价、选单与口碑运营，让好顾客主动找上门。' },
];

export const SKILL_IDS = SKILLS.map((s) => s.id);

/** 工序 -> 技能。quench/shape 归锻造，cast 独立成铸造。 */
export const STAGE_SKILL = {
  melt: 'melt', cast: 'cast', quench: 'forge', forge: 'forge',
  shape: 'forge', engrave: 'engrave', set: 'set', polish: 'polish',
};

export function stageSkill(stage) {
  return STAGE_SKILL[stage] || 'forge';
}

/** 累计经验阈值：LEVEL_XP[i] 为升到 i+1 级所需累计 xp（共 10 级，阈值递增）。 */
export const LEVEL_XP = [0, 60, 150, 300, 520, 820, 1200, 1700, 2400, 3300];

export function skillLevel(xp) {
  const x = Number.isFinite(xp) ? Math.max(0, xp) : 0;
  let level = 1;
  for (let i = 0; i < LEVEL_XP.length; i++) if (x >= LEVEL_XP[i]) level = i + 1;
  return level;
}

export function defaultSkills() {
  const out = {};
  for (const id of SKILL_IDS) out[id] = { xp: 0, level: 1 };
  return out;
}

/** 容错读取：skills 可能缺项/旧格式，统一返回 {xp, level}。 */
export function skillEntry(skills, skillId) {
  const e = skills && skills[skillId];
  if (!e || typeof e !== 'object') return { xp: 0, level: 1 };
  const xp = Number.isFinite(e.xp) ? Math.max(0, e.xp) : 0;
  return { xp, level: skillLevel(xp) };
}

export function skillLevelOf(skills, skillId) {
  return skillEntry(skills, skillId).level;
}

/**
 * 一次工序/谈判后的经验成长（纯函数，不改入参）。
 * 表现越好、难度越高涨得越多：score 0..1，difficulty 1..10。
 * 例：score .9 / 难度 6 约 +26xp；score .4 / 难度 3 约 +11xp。
 */
export function gainSkill(skills, skillId, score, difficulty = 3) {
  const base = { ...defaultSkills(), ...(skills || {}) };
  const before = skillEntry(base, skillId);
  const s = Math.min(1, Math.max(0, Number.isFinite(score) ? score : 0.5));
  const d = Math.min(10, Math.max(1, Number.isFinite(difficulty) ? difficulty : 3));
  const gained = Math.max(1, Math.round((6 + s * 18) * (0.7 + d / 6)));
  const xp = before.xp + gained;
  const level = skillLevel(xp);
  const next = { ...base, [skillId]: { xp, level } };
  return { skills: next, leveledUp: level > before.level, level, gained };
}

/** 工序判定容错加成 0..0.25：每级 +0.03， processes 用它放宽成功窗口。 */
export function toleranceBonus(skills, skillId) {
  return Math.min(0.25, (skillLevelOf(skills, skillId) - 1) * 0.03);
}

/** 金属损耗减免 0..0.5：由熔炼/铸造/锻造三项平均等级决定。 */
export function lossReduction(skills) {
  const avg = (skillLevelOf(skills, 'melt') + skillLevelOf(skills, 'cast') + skillLevelOf(skills, 'forge')) / 3;
  return Math.min(0.5, Math.max(0, (avg - 1) * 0.06));
}

/** 设计解锁：设计技能决定可用的纹样、宝石数量上限与复杂轮廓。 */
export function designUnlocks(skills) {
  const level = skillLevelOf(skills, 'design');
  const patterns = ['none', 'vine', 'wave', 'star'];
  if (level >= 2) patterns.push('custom');
  return {
    patterns,
    maxGemCount: Math.min(12, 3 + level),
    complexProfiles: level >= 2,
  };
}
