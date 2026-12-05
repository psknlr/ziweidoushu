/**
 * The 24 solar terms as a CULTURAL calendar. The date arithmetic is astronomical (lunar-typescript); what a term
 * "means" for eating is culinary tradition from temperate northern China, so it is adapted before it is shown:
 * mirrored by half a year in the southern hemisphere, and presented as background only in tropical climates
 * where there is no four-season pattern for it to describe.
 */
import { Solar } from 'lunar-typescript';

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

export interface SolarTerm {
  zh: string;
  en: string;
  season: Season;
  /** a well-known food custom of the day, where there is one */
  custom?: { en: string; zh: string };
}

export const SOLAR_TERMS: readonly SolarTerm[] = [
  { zh: '立春', en: 'Beginning of Spring', season: 'spring', custom: { en: 'Spring pancakes and fresh greens ("biting the spring").', zh: '吃春饼、尝新鲜时蔬,俗称"咬春"。' } },
  { zh: '雨水', en: 'Rain Water', season: 'spring' },
  { zh: '惊蛰', en: 'Awakening of Insects', season: 'spring', custom: { en: 'Pears are eaten in parts of northern China.', zh: '北方部分地区有吃梨的习俗。' } },
  { zh: '春分', en: 'Spring Equinox', season: 'spring', custom: { en: 'Seasonal wild greens ("spring vegetables").', zh: '吃时令野菜,称"吃春菜"。' } },
  { zh: '清明', en: 'Pure Brightness', season: 'spring', custom: { en: 'Qingtuan, green glutinous-rice dumplings, in the Jiangnan region.', zh: '江南一带吃青团。' } },
  { zh: '谷雨', en: 'Grain Rain', season: 'spring', custom: { en: 'New-season tea; toon shoots in the north.', zh: '喝谷雨新茶;北方吃香椿。' } },
  { zh: '立夏', en: 'Beginning of Summer', season: 'summer', custom: { en: 'Boiled eggs; in Jiangnan, rice cooked with broad beans and bamboo shoots.', zh: '吃立夏蛋;江南吃立夏饭。' } },
  { zh: '小满', en: 'Grain Buds', season: 'summer', custom: { en: 'Bitter greens.', zh: '吃苦菜。' } },
  { zh: '芒种', en: 'Grain in Ear', season: 'summer', custom: { en: 'Green plums, often cooked or preserved.', zh: '煮青梅。' } },
  { zh: '夏至', en: 'Summer Solstice', season: 'summer', custom: { en: 'Noodles, especially cold noodles, in the north.', zh: '北方吃面,尤其是凉面。' } },
  { zh: '小暑', en: 'Minor Heat', season: 'summer' },
  { zh: '大暑', en: 'Major Heat', season: 'summer', custom: { en: 'Light soups and herbal teas; mung bean soup is common.', zh: '多喝清淡汤水与凉茶,绿豆汤很常见。' } },
  { zh: '立秋', en: 'Beginning of Autumn', season: 'autumn', custom: { en: 'A hearty meat dish, "putting on autumn weight", in the north.', zh: '北方有"贴秋膘"吃肉的习俗。' } },
  { zh: '处暑', en: 'End of Heat', season: 'autumn', custom: { en: 'Duck dishes in several regions.', zh: '不少地方吃鸭子。' } },
  { zh: '白露', en: 'White Dew', season: 'autumn', custom: { en: 'Longan in Fujian; white-dew tea.', zh: '福建吃龙眼;喝白露茶。' } },
  { zh: '秋分', en: 'Autumn Equinox', season: 'autumn' },
  { zh: '寒露', en: 'Cold Dew', season: 'autumn', custom: { en: 'Sesame foods; crab season in Jiangnan.', zh: '吃芝麻;江南正值蟹季。' } },
  { zh: '霜降', en: "Frost's Descent", season: 'autumn', custom: { en: 'Persimmons.', zh: '吃柿子。' } },
  { zh: '立冬', en: 'Beginning of Winter', season: 'winter', custom: { en: 'Dumplings in the north; nourishing soups in the south.', zh: '北方吃饺子,南方进补喝汤。' } },
  { zh: '小雪', en: 'Minor Snow', season: 'winter', custom: { en: 'Curing meat and pickling vegetables for winter.', zh: '腌腊肉、腌菜备冬。' } },
  { zh: '大雪', en: 'Major Snow', season: 'winter' },
  { zh: '冬至', en: 'Winter Solstice', season: 'winter', custom: { en: 'Dumplings in the north, tangyuan (glutinous rice balls) in the south.', zh: '北方吃饺子,南方吃汤圆。' } },
  { zh: '小寒', en: 'Minor Cold', season: 'winter', custom: { en: 'Glutinous rice dishes in Guangdong; Laba congee falls around this time.', zh: '广东吃糯米饭;腊八粥也在这段时间。' } },
  { zh: '大寒', en: 'Major Cold', season: 'winter' },
];

const BY_NAME = new Map(SOLAR_TERMS.map((t, i) => [t.zh, i]));

export const SEASON_THEMES: Record<Season, { en: string; zh: string }> = {
  spring: { en: 'Traditional spring cooking turns lighter: tender greens, sprouts and shoots after the heavier dishes of winter.', zh: '传统的春季饮食趋于清淡:在冬季厚味之后,多用嫩叶、芽菜与笋。' },
  summer: { en: 'Traditional summer cooking favours light meals, soups and plenty of fluids: mung bean, winter melon, cucumber and bitter melon are typical.', zh: '传统的夏季饮食讲究清淡、多汤水:绿豆、冬瓜、黄瓜、苦瓜是常见食材。' },
  autumn: { en: 'Traditional autumn cooking leans on "moistening" foods as the air dries: pear, lily bulb, white fungus, sesame and honey.', zh: '传统的秋季饮食在天气转燥时偏重"润":梨、百合、银耳、芝麻、蜂蜜。' },
  winter: { en: 'Traditional winter cooking is warm and slow-cooked: soups and stews with ginger, root vegetables, and lamb or chicken.', zh: '传统的冬季饮食偏温热慢炖:用姜、根茎类蔬菜与羊肉或鸡肉煲汤炖菜。' },
};

export type Hemisphere = 'north' | 'south';
export type Climate = 'temperate' | 'tropical';

export interface SeasonalFrame {
  term: SolarTerm;
  /** ISO date the term began */
  since: string;
  next: { term: SolarTerm; date: string };
  /** how the term relates to the weather where the person lives */
  relevance: 'seasonal' | 'mirrored' | 'calendar_only';
  /** the season whose culinary tradition applies locally; null when none does */
  localSeason: Season | null;
  theme: { en: string; zh: string };
  note: { en: string; zh: string };
}

const iso = (s: { getYear(): number; getMonth(): number; getDay(): number }) => `${s.getYear()}-${String(s.getMonth()).padStart(2, '0')}-${String(s.getDay()).padStart(2, '0')}`;
const OPPOSITE: Record<Season, Season> = { spring: 'autumn', summer: 'winter', autumn: 'spring', winter: 'summer' };

/** The solar term in effect on a date. */
export function currentSolarTerm(date: Date): { term: SolarTerm; since: string; next: { term: SolarTerm; date: string } } {
  const lunar = Solar.fromYmd(date.getFullYear(), date.getMonth() + 1, date.getDate()).getLunar();
  const prev = lunar.getPrevJieQi(true);
  let next = lunar.getNextJieQi(false);
  if (next.getName() === prev.getName()) {
    // on the day a term begins the library can return that same term as "next": look from the day after
    const tomorrow = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);
    next = Solar.fromYmd(tomorrow.getFullYear(), tomorrow.getMonth() + 1, tomorrow.getDate()).getLunar().getNextJieQi(false);
  }
  const find = (name: string): SolarTerm => {
    const index = BY_NAME.get(name);
    if (index === undefined) throw new Error(`unknown solar term: ${name}`);
    return SOLAR_TERMS[index] as SolarTerm;
  };
  return { term: find(prev.getName()), since: iso(prev.getSolar()), next: { term: find(next.getName()), date: iso(next.getSolar()) } };
}

export function seasonalFrame(date: Date, place: { hemisphere: Hemisphere; climate: Climate }): SeasonalFrame {
  const now = currentSolarTerm(date);
  if (place.climate === 'tropical') {
    return {
      ...now,
      relevance: 'calendar_only',
      localSeason: null,
      theme: { en: `${now.term.en} marks ${now.term.season} in the temperate north.`, zh: `${now.term.zh}在北方温带属于${{ spring: '春', summer: '夏', autumn: '秋', winter: '冬' }[now.term.season]}季。` },
      note: {
        en: 'You live in a tropical climate without these four seasons, so the term is shown as a cultural calendar marker; its seasonal food customs describe a different climate.',
        zh: '你所在的地区属热带气候,没有这样的四季,因此节气只作为文化历法的标记呈现;相应的时令食俗描述的是另一种气候。',
      },
    };
  }
  if (place.hemisphere === 'south') {
    const local = OPPOSITE[now.term.season];
    return {
      ...now,
      relevance: 'mirrored',
      localSeason: local,
      theme: SEASON_THEMES[local],
      note: {
        en: `The calendar term is ${now.term.en}, but seasons are reversed in the southern hemisphere: the tradition that fits your weather now is the ${local} one.`,
        zh: `历法上的节气是${now.term.zh},但南半球季节相反:此刻与你当地天气相合的是${{ spring: '春', summer: '夏', autumn: '秋', winter: '冬' }[local]}季的传统。`,
      },
    };
  }
  return {
    ...now,
    relevance: 'seasonal',
    localSeason: now.term.season,
    theme: SEASON_THEMES[now.term.season],
    note: { en: 'A culinary tradition, shown for cultural interest. It does not change your nutrition targets.', zh: '这是饮食文化传统,仅作文化参考,不会改变你的营养目标。' },
  };
}
