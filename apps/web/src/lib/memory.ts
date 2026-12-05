/**
 * ZiXi memory: what the app may remember about a person, kept in separate domains with the person's consent.
 *
 * Rules enforced here rather than left to convention:
 *  - a domain is used only while the person has it switched on, and only items they confirmed are used;
 *  - every item records where it came from and when;
 *  - the cultural side (birth chart, cultural, relationship readings) and the health side (nutrition,
 *    wellness) never feed each other's conversations, and an item cannot be moved across that line: a
 *    horoscope statement is an interpretation and is never stored or reused as a health fact;
 *  - nothing leaves the device: this is local storage, included in the person's own backup file.
 */

export const MEMORY_DOMAINS = ['identity', 'cultural', 'birth_chart', 'relationship', 'nutrition', 'wellness', 'event', 'task'] as const;
export type MemoryDomain = (typeof MEMORY_DOMAINS)[number];

export type MemorySource = 'user_stated' | 'user_confirmed' | 'derived';

export interface MemoryItem {
  id: string;
  domain: MemoryDomain;
  text: string;
  /** user_stated: typed by the person; user_confirmed: suggested by the app and accepted; derived: computed, awaiting confirmation */
  source: MemorySource;
  createdAt: string;
  /** null until the person confirmed it; unconfirmed items are never used */
  confirmedAt: string | null;
  /** ISO date after which the item is dropped; null: kept until deleted */
  expiresAt: string | null;
}

export interface MemoryState {
  version: 1;
  /** consent per domain; everything is off until the person switches it on */
  enabled: Record<MemoryDomain, boolean>;
  items: MemoryItem[];
}

export const MEMORY_KEY = 'ziwei.memory.v1';

export const DOMAIN_LABELS: Record<MemoryDomain, { en: string; zh: string; hint: { en: string; zh: string } }> = {
  identity: { en: 'Identity', zh: '身份', hint: { en: 'What to call you, language, where you live.', zh: '怎么称呼你、语言、居住地。' } },
  cultural: { en: 'Cultural', zh: '文化', hint: { en: 'Traditions and festivals you care about.', zh: '你在意的传统与节日。' } },
  birth_chart: { en: 'Birth chart', zh: '命盘', hint: { en: 'Readings you chose to keep. Interpretations, never facts about your health.', zh: '你选择保留的解读。它们是解读,不是关于你健康的事实。' } },
  relationship: { en: 'Relationships', zh: '关系', hint: { en: 'People in your life, as you describe them.', zh: '你自己描述的身边的人。' } },
  nutrition: { en: 'Nutrition', zh: '营养', hint: { en: 'Food preferences and what works for you.', zh: '饮食偏好与对你有效的做法。' } },
  wellness: { en: 'Wellness', zh: '身心', hint: { en: 'Sleep, movement and how you feel.', zh: '睡眠、活动与感受。' } },
  event: { en: 'Events & journal', zh: '事件与日记', hint: { en: 'Things that happened and reflections you wrote.', zh: '发生过的事与你写下的回想。' } },
  task: { en: 'Tasks', zh: '任务', hint: { en: 'Things you asked ZiXi to keep in view.', zh: '你让紫析记着的事项。' } },
};

/** The two sides that are kept apart. */
const CULTURAL_SIDE: readonly MemoryDomain[] = ['cultural', 'birth_chart', 'relationship'];
const HEALTH_SIDE: readonly MemoryDomain[] = ['nutrition', 'wellness'];

export type ConversationKind = 'chart' | 'nourish' | 'core';

/** Which domains a kind of conversation may be given. */
export const DOMAINS_FOR: Record<ConversationKind, readonly MemoryDomain[]> = {
  chart: ['identity', 'cultural', 'birth_chart', 'relationship', 'event'],
  nourish: ['identity', 'nutrition', 'wellness', 'task'],
  core: ['identity', 'event', 'task'],
};

export function emptyMemory(): MemoryState {
  return { version: 1, enabled: Object.fromEntries(MEMORY_DOMAINS.map((d) => [d, false])) as Record<MemoryDomain, boolean>, items: [] };
}

export function parseMemory(raw: string | null): MemoryState {
  if (!raw) return emptyMemory();
  try {
    const data = JSON.parse(raw) as Partial<MemoryState>;
    const base = emptyMemory();
    const enabled = { ...base.enabled };
    for (const d of MEMORY_DOMAINS) enabled[d] = data.enabled?.[d] === true;
    const items = Array.isArray(data.items)
      ? data.items.filter((i): i is MemoryItem => !!i && typeof i.id === 'string' && typeof i.text === 'string' && (MEMORY_DOMAINS as readonly string[]).includes(i.domain))
      : [];
    return { version: 1, enabled, items };
  } catch {
    return emptyMemory();
  }
}

let counter = 0;
const newId = (now: Date) => `m${now.getTime().toString(36)}${(counter++).toString(36)}`;

/** Add an item. Refused (state returned unchanged) when the domain is switched off or the text is empty. */
export function addMemory(state: MemoryState, domain: MemoryDomain, text: string, source: MemorySource, now = new Date(), retentionDays: number | null = null): MemoryState {
  const clean = text.trim().slice(0, 500);
  if (!clean || !state.enabled[domain]) return state;
  const item: MemoryItem = {
    id: newId(now),
    domain,
    text: clean,
    source,
    createdAt: now.toISOString(),
    // what the person typed is confirmed by the act of typing it; anything else waits for them
    confirmedAt: source === 'derived' ? null : now.toISOString(),
    expiresAt: retentionDays ? new Date(now.getTime() + retentionDays * 86_400_000).toISOString() : null,
  };
  return { ...state, items: [item, ...state.items] };
}

export const confirmMemory = (state: MemoryState, id: string, now = new Date()): MemoryState => ({
  ...state,
  items: state.items.map((i) => (i.id === id && !i.confirmedAt ? { ...i, source: 'user_confirmed', confirmedAt: now.toISOString() } : i)),
});

export const removeMemory = (state: MemoryState, id: string): MemoryState => ({ ...state, items: state.items.filter((i) => i.id !== id) });

/** Switch a domain on or off. Switching off also deletes what it held: consent withdrawn means the data goes. */
export const setDomainEnabled = (state: MemoryState, domain: MemoryDomain, on: boolean): MemoryState => ({
  ...state,
  enabled: { ...state.enabled, [domain]: on },
  items: on ? state.items : state.items.filter((i) => i.domain !== domain),
});

const side = (d: MemoryDomain) => (CULTURAL_SIDE.includes(d) ? 'cultural' : HEALTH_SIDE.includes(d) ? 'health' : 'neutral');

/** Whether an item may be re-filed under another domain: never across the cultural/health line. */
export function canMove(from: MemoryDomain, to: MemoryDomain): boolean {
  const a = side(from);
  const b = side(to);
  return !((a === 'cultural' && b === 'health') || (a === 'health' && b === 'cultural'));
}

export function moveMemory(state: MemoryState, id: string, to: MemoryDomain): MemoryState {
  const item = state.items.find((i) => i.id === id);
  if (!item || !state.enabled[to] || !canMove(item.domain, to)) return state;
  return { ...state, items: state.items.map((i) => (i.id === id ? { ...i, domain: to } : i)) };
}

export const pruneExpired = (state: MemoryState, now = new Date()): MemoryState => ({ ...state, items: state.items.filter((i) => !i.expiresAt || i.expiresAt > now.toISOString()) });

/** Items a conversation of this kind may see: allowed domain, domain switched on, confirmed, not expired. */
export function memoriesFor(state: MemoryState, kind: ConversationKind, now = new Date()): MemoryItem[] {
  const allowed = DOMAINS_FOR[kind];
  const iso = now.toISOString();
  return state.items.filter((i) => allowed.includes(i.domain) && state.enabled[i.domain] && i.confirmedAt !== null && (!i.expiresAt || i.expiresAt > iso));
}

/** The memory block of a system prompt; empty string when there is nothing to share. */
export function memoryPrompt(state: MemoryState, kind: ConversationKind, lang: 'en' | 'zh', now = new Date()): string {
  const items = memoriesFor(state, kind, now).slice(0, 30);
  if (!items.length) return '';
  const head = lang === 'zh' ? '## 此人让你记住的事(仅供参考,由本人确认)' : '## Things this person asked you to remember (confirmed by them; for context only)';
  return `${head}\n${items.map((i) => `- [${DOMAIN_LABELS[i.domain][lang]}] ${i.text}`).join('\n')}`;
}
