/**
 * 知识库总索引(紫微 + 八字 + 星座)。
 *
 * - CURATED_ENTRIES(7):人工精修,reviewed/verified
 * - 分域批量条目:初稿(draft),升级 reviewed/verified 须经人工审核;
 *   规模、zod 合法性、星×宫/四化×宫全覆盖由 library-scale.test.ts 在 CI 强校验
 */
import type { KnowledgeEntry } from '../schema.js';
import { applyReviewLedger, type ReviewLedger } from '../review.js';
import ledgerJson from '../../review/ledger.json';
import { CURATED_ENTRIES } from './curated.js';
import { SOUL_STAR_ENTRIES } from './star-soul.js';
import { STAR_PALACE_ENTRIES } from './star-palace.js';
import { MUTAGEN_PALACE_ENTRIES } from './mutagen-palace.js';
import { STAR_SIHUA_ENTRIES } from './star-sihua.js';
import { COMBO_SOUL_ENTRIES } from './combo-soul.js';
import { MINOR_SOUL_ENTRIES } from './minor-soul.js';
import { STAR_OVERVIEW_ENTRIES } from './star-overview.js';
import { PATTERN_EXTRA_ENTRIES } from './pattern-entries.js';
import { PATTERN_JIA_ENTRIES } from './pattern-jia.js';
import { CLASSIC_ENTRIES } from './classics.js';
import { BRIGHTNESS_ENTRIES } from './brightness.js';
import { BAZI_ENTRIES } from './bazi-entries.js';
import { BAZI_RULE_ENTRIES } from './bazi-rules.js';
import { BAZI_YUN_ENTRIES } from './bazi-yun.js';
import { ASTRO_ENTRIES } from './astro-entries.js';
import { ASTRO_RULE_ENTRIES } from './astro-rules.js';
import { ASTRO_ASPECT_ENTRIES } from './astro-aspects.js';
import { ASTRO_YEAR_ENTRIES } from './astro-year.js';

export { CURATED_ENTRIES };

/** 未套用审核台账的原始条目(审核 CLI 与测试使用) */
export const RAW_ENTRIES: KnowledgeEntry[] = [
  ...CURATED_ENTRIES,
  ...SOUL_STAR_ENTRIES,
  ...STAR_PALACE_ENTRIES,
  ...MUTAGEN_PALACE_ENTRIES,
  ...STAR_SIHUA_ENTRIES,
  ...COMBO_SOUL_ENTRIES,
  ...MINOR_SOUL_ENTRIES,
  ...STAR_OVERVIEW_ENTRIES,
  ...PATTERN_EXTRA_ENTRIES,
  ...PATTERN_JIA_ENTRIES,
  ...CLASSIC_ENTRIES,
  ...BRIGHTNESS_ENTRIES,
  ...BAZI_ENTRIES,
  ...BAZI_RULE_ENTRIES,
  ...BAZI_YUN_ENTRIES,
  ...ASTRO_ENTRIES,
  ...ASTRO_RULE_ENTRIES,
  ...ASTRO_ASPECT_ENTRIES,
  ...ASTRO_YEAR_ENTRIES,
];

export const REVIEW_LEDGER = ledgerJson as ReviewLedger;

/** 套用审核台账后的生效结果(stale/unknown 由 CI 校验为空) */
export const REVIEW_APPLY_RESULT = applyReviewLedger(RAW_ENTRIES, REVIEW_LEDGER);

/** 全库(已套用审核台账) */
export const ALL_ENTRIES: KnowledgeEntry[] = REVIEW_APPLY_RESULT.entries;

/** 兼容旧名 */
export const STARTER_ENTRIES = CURATED_ENTRIES;
