/**
 * @ziwei/knowledge —— 可溯源知识库(L3)+ RAG 检索与 Prompt 装配(L4 的确定性部分)。
 * LLM 网关(多模型流式适配)属应用服务端,见设计文档 §7.1。
 */
export {
  KnowledgeEntrySchema,
  validateEntries,
  TOPICS,
  SOURCE_LEVELS,
  REVIEW_STATUSES,
  type KnowledgeEntry,
  type Topic,
  type SourceLevel,
  type ReviewStatus,
} from './schema.js';
export {
  STARTER_ENTRIES,
  CURATED_ENTRIES,
  ALL_ENTRIES,
  RAW_ENTRIES,
  REVIEW_LEDGER,
  REVIEW_APPLY_RESULT,
} from './entries/index.js';
export { entry, srcs, type EntryInit } from './entries/builder.js';
export {
  applyReviewLedger,
  entryContentHash,
  type ReviewRecord,
  type ReviewLedger,
  type ApplyResult,
} from './review.js';
export { READING_SKILLS, buildSkillBlock, type ReadingSkill, type SkillId } from './skills.js';
export { ADVANCED_SKILLS, type AdvancedSkillId } from './skills-advanced.js';
export { ALL_SKILLS, resolveSkill } from './skills-all.js';
export { BAZI_SKILLS, type BaZiSkillId } from './skills-bazi.js';
export { GROUP_SKILLS, type GroupSkillId } from './skills-group.js';
export { ASTRO_SKILLS, type AstroSkillId } from './skills-astro.js';
export {
  compareCharts,
  branchRelation,
  buildSynastryPrompt,
  type SynastryFeatures,
  type SihuaFlight,
  type BranchRelation,
} from './synastry.js';
export { retrieve, retrieveSignals, dimensionOf, type RetrievalOptions, type RetrievedEntry } from './retrieval.js';
export {
  retrieveForReading,
  natalReadingSignals,
  yearReadingSignals,
  isYearFocusSkill,
  READING_LIMITS,
  READING_MAX_PER_DIMENSION,
  READING_YEAR_LIMITS,
  type ReadingInput,
  type ReadingSystem,
} from './reading.js';
export {
  analyzeGroup,
  buildGroupPrompt,
  relationMatrix,
  MAX_GROUP_MEMBERS,
  type GroupMember,
  type GroupFacts,
  type GroupPair,
  type GroupPromptOptions,
} from './group.js';
export {
  buildSystemPrompt,
  buildBaZiPrompt,
  buildAstroPrompt,
  buildGuidanceBlock,
  describeChart,
  DISCLAIMER,
  PROMPT_VERSION,
  type PromptOptions,
} from './prompt.js';
export { areasIn, cleanNote, describeNotes, newYearLookup, newYearNotes, type NewYearLookup, type NewYearNote } from './newyear.js';
