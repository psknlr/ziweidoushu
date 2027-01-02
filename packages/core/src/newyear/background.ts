/**
 * The birth chart itself, as lines a text may name: every palace with its stars, the four pillars with what they hold, and
 * the planets. The dated evidence (facts.ts) says what this year is about and is what a text cites; these lines say what the
 * person's chart is, so that a true sentence about it can be written, and is not taken for an invention.
 *
 * Only for a birth whose time is known: with a rough or an unknown one, half of this would be a guess. Not for a group
 * either: there, no one's chart is laid open to the others beyond what their year is read from (group.ts).
 */
import { ZiweiEngine, type BirthInput } from '../engine.js';
import { ZH_CN } from '../keys.js';
import type { StrengthLevel } from '../bazi/types.js';
import { ASPECT_ZH } from '../astro/tables.js';
import { ROMANCE, ageAt } from './facts.js';
import { ASPECT_EN, HUA_NAME, STAR_EN, TEN_GOD_NAME, ganzhiName, palaceName, pointName, signName, starName, stemName, type Bi } from './names.js';

/** What a text may be told and held against besides the evidence: the chart's own lines, and what was looked up for it. */
export interface Background {
  chart?: Bi[] | undefined;
  /** what the library and the old books say of what this chart holds (packages/knowledge/src/newyear.ts), ready to be read */
  notes?: string | undefined;
}

const PILLARS = [['year', { zh: '年柱', en: 'Year pillar' }], ['month', { zh: '月柱', en: 'Month pillar' }], ['day', { zh: '日柱', en: 'Day pillar' }], ['hour', { zh: '时柱', en: 'Hour pillar' }]] as const;

const STRENGTH: Record<StrengthLevel, Bi> = {
  veryStrong: { zh: '很强', en: 'very strong' }, strong: { zh: '偏强', en: 'rather strong' }, balanced: { zh: '中和', en: 'balanced' }, weak: { zh: '偏弱', en: 'rather weak' }, veryWeak: { zh: '很弱', en: 'very weak' },
};
export function chartLines(engine: ZiweiEngine, input: BirthInput, year: number): Bi[] {
  const chart = engine.fromBirth(input);
  const bazi = engine.bazi(chart);
  const astro = engine.astro(chart);
  const out: Bi[] = [];
  for (const p of chart.palaces) {
    if (p.name === 'healthPalace') continue; // asked about rest only, and in the evidence already
    const stars = [...p.majorStars, ...p.minorStars];
    const name = palaceName(p.name);
    const hua = stars.flatMap((s) => (s.mutagen ? [{ zh: `${starName(s.key).zh}${HUA_NAME[s.mutagen].zh}`, en: `${starName(s.key).en} takes ${HUA_NAME[s.mutagen].en}` }] : []));
    const en = stars.filter((s) => STAR_EN[s.key]).map((s) => starName(s.key).en);
    const borrowed = p.borrowed && !p.majorStars.some((s) => s.type === 'major') ? p.borrowed.stars : [];
    out.push({
      zh: `本命${name.zh}：${stars.map((s) => starName(s.key).zh).join('、') || '无星'}${borrowed.length ? `；借对宫${borrowed.map((s) => starName(s.key).zh).join('、')}` : ''}${hua.length ? `；生年${hua.map((h) => h.zh).join('、')}` : ''}`,
      en: `Natal ${name.en}: ${en.join(', ') || 'none of the named stars'}${borrowed.length ? `; read from the opposite palace: ${borrowed.map((s) => starName(s.key).en).join(', ')}` : ''}${hua.length ? `; by the year of birth ${hua.map((h) => h.en).join(', ')}` : ''}`,
    });
  }
  for (const [pos, label] of PILLARS) {
    const p = bazi.pillars[pos];
    const god = pos === 'day' ? null : p.stemTenGod;
    out.push({
      zh: `${label.zh}${ganzhiName(p.stem, p.branch).zh}：天干${stemName(p.stem).zh}${god ? `为${TEN_GOD_NAME[god].zh}` : '为日主'}；地支${ZH_CN[p.branch]}藏${p.hidden.map((h) => `${stemName(h.stem).zh}（${TEN_GOD_NAME[h.tenGod].zh}）`).join('、')}`,
      en: `${label.en} ${ganzhiName(p.stem, p.branch).en}: the stem is ${god ? `your ${TEN_GOD_NAME[god].en}` : 'your Day Master'}; the branch holds ${p.hidden.map((h) => `${stemName(h.stem).en} (${TEN_GOD_NAME[h.tenGod].en})`).join(', ')}`,
    });
  }
  const level = STRENGTH[bazi.strength.level];
  out.push({ zh: `日主${stemName(bazi.dayMaster.stem).zh}在这张盘里${level.zh}（扶抑法推算，各家算法不一）`, en: `The Day Master ${stemName(bazi.dayMaster.stem).en} is ${level.en} in this chart (by one common way of weighing; schools differ)` });
  const housed = !!astro.ascendant;
  if (astro.ascendant) out.push({ zh: `上升在${signName(astro.ascendant.sign).zh}（第 1 宫）`, en: `Ascendant in ${signName(astro.ascendant.sign).en} (house 1)` });
  for (const p of astro.planets) out.push({ zh: `本命${pointName(p.key).zh}在${signName(p.sign).zh}${housed ? `，第 ${p.house} 宫` : ''}`, en: `Natal ${pointName(p.key).en} in ${signName(p.sign).en}${housed ? `, house ${p.house}` : ''}` });
  for (const a of astro.aspects.filter((x) => x.orb <= 4).slice(0, 8)) out.push({ zh: `本命${pointName(a.a).zh}与${pointName(a.b).zh}${ASPECT_ZH[a.type]}`, en: `Natal ${pointName(a.a).en} ${ASPECT_EN[a.type]} ${pointName(a.b).en}` });
  return ageAt(input, year) < 18 ? out.filter((l) => !ROMANCE.en.test(l.en) && !ROMANCE.zh.test(l.zh)) : out;
}

/** The same as the model reads it, after the evidence. */
export function describeBackground(b: Background | undefined, lang: 'en' | 'zh'): string[] {
  const zh = lang === 'zh';
  return [
    ...(b?.chart?.length ? [
      zh ? '## 出生盘全貌(引擎排出,可以写到;没有编号,不放进 refs)' : '## The whole birth chart (computed by the engine; you may speak of it. It has no ids, and does not go into "refs")',
      ...b.chart.map((l) => l[lang]),
    ] : []),
    ...(b?.notes ? [b.notes] : []),
  ];
}
