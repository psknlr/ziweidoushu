/**
 * 全量技法表:基础七技法 + 八个进阶技法 + 八字八技法 + 群盘三技法 + 星座六技法(共 32)。
 * 网关与 UI 统一从这里查表;单体系(八字/星座)解读时用 resolveSkill 把紫微专题技法映射为该体系的同题技法,
 * 避免把紫微宫位看法套到八字或星座盘上。
 */
import { READING_SKILLS, type ReadingSkill } from './skills.js';
import { ADVANCED_SKILLS } from './skills-advanced.js';
import { BAZI_SKILLS, type BaZiSkillId } from './skills-bazi.js';
import { GROUP_SKILLS } from './skills-group.js';
import { ASTRO_SKILLS, type AstroSkillId } from './skills-astro.js';

export const ALL_SKILLS: Record<string, ReadingSkill> = {
  ...READING_SKILLS,
  ...(ADVANCED_SKILLS as Record<string, ReadingSkill>),
  ...(BAZI_SKILLS as Record<string, ReadingSkill>),
  ...(GROUP_SKILLS as Record<string, ReadingSkill>),
  ...(ASTRO_SKILLS as Record<string, ReadingSkill>),
};

/** 纯八字解读:专题技法 → 八字同题技法(未列出者用八字总论) */
const BAZI_VARIANT: Record<string, BaZiSkillId> = {
  overall: 'bazi', marriage: 'bazi-marriage', career: 'bazi-career', business: 'bazi-career', wealth: 'bazi-wealth',
  education: 'bazi-education', health: 'bazi-health', children: 'bazi-family', parents: 'bazi-family', siblings: 'bazi-family',
  friends: 'bazi', relocation: 'bazi', spirit: 'bazi', decadal: 'bazi-dayun', annual: 'bazi-dayun',
  astro: 'bazi', 'astro-year': 'bazi-dayun', 'astro-love': 'bazi-marriage', 'astro-career': 'bazi-career',
  'astro-wealth': 'bazi-wealth', 'astro-health': 'bazi-health',
};

/** 纯星座解读:专题技法 → 星座同题技法(未列出者用星座总论) */
const ASTRO_VARIANT: Record<string, AstroSkillId> = {
  overall: 'astro', marriage: 'astro-love', career: 'astro-career', business: 'astro-career', wealth: 'astro-wealth',
  education: 'astro', health: 'astro-health', children: 'astro', parents: 'astro', siblings: 'astro',
  friends: 'astro', relocation: 'astro', spirit: 'astro', decadal: 'astro-year', annual: 'astro-year',
  bazi: 'astro', 'bazi-dayun': 'astro-year', 'bazi-marriage': 'astro-love', 'bazi-career': 'astro-career',
  'bazi-wealth': 'astro-wealth', 'bazi-education': 'astro', 'bazi-health': 'astro-health', 'bazi-family': 'astro',
};

/**
 * 按解读体系解析技法:system 为 'bazi' / 'astro' 时把专题技法映射为该体系的同题技法;
 * 其它体系(紫微及多体系互参)原样查表。群盘技法不做映射。未知 id 返回 undefined。
 */
export function resolveSkill(id: string | undefined, system?: string): ReadingSkill | undefined {
  if (!id) return undefined;
  if (!ALL_SKILLS[id]) return undefined;
  const mapped = system === 'bazi' ? BAZI_VARIANT[id] : system === 'astro' ? ASTRO_VARIANT[id] : undefined;
  return ALL_SKILLS[mapped ?? id];
}
