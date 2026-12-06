/**
 * The ZiXi shell's own logic: language choice, consent-based memory, reminders, the router and the prompts, and
 * which model channel is used.
 */
import { describe, expect, test } from 'vitest';
import { AGENTS, CRISIS_LINES, ZIXI_CONSTITUTION, buildCorePrompt, route } from '../src/lib/agents.js';
import { effectiveChannel, forgetDirectProviders, loadChannel, loadDirectProviders, providerReady, saveChannel, saveDirectProviders } from '../src/lib/ai-channel.js';
import { detectLang, tr } from '../src/lib/i18n.js';
import {
  DOMAINS_FOR,
  DOMAIN_LABELS,
  MEMORY_DOMAINS,
  addMemory,
  canMove,
  confirmMemory,
  emptyMemory,
  memoriesFor,
  memoryPrompt,
  moveMemory,
  parseMemory,
  pruneExpired,
  removeMemory,
  setDomainEnabled,
} from '../src/lib/memory.js';
import { cancelTask, dueTasks, isDue, localDate, markDone, newTask, parseTasks, periodStart, setStatus, updateTask } from '../src/lib/tasks.js';

describe('interface language', () => {
  test('a stored choice wins; otherwise the browser decides; English is the fallback', () => {
    expect(detectLang('zh', ['en-US'])).toBe('zh');
    expect(detectLang('en', ['zh-CN'])).toBe('en');
    expect(detectLang(null, ['zh-Hans-SG', 'en'])).toBe('zh');
    expect(detectLang(null, ['ms-MY', 'en-SG'])).toBe('en');
    expect(detectLang(null, ['ta-IN'])).toBe('en');
    expect(detectLang('fr', [])).toBe('en');
  });

  test('text without a Chinese version falls back to English', () => {
    expect(tr('zh', { en: 'Plan', zh: '计划' })).toBe('计划');
    expect(tr('en', { en: 'Plan', zh: '计划' })).toBe('Plan');
    expect(tr('zh', { en: 'Laksa' })).toBe('Laksa');
  });
});

describe('memory', () => {
  const NOW = new Date('2026-12-05T08:00:00Z');
  const on = (...domains: (typeof MEMORY_DOMAINS)[number][]) => domains.reduce((s, d) => setDomainEnabled(s, d, true), emptyMemory());

  test('nothing is remembered until the person switches a domain on', () => {
    const empty = emptyMemory();
    expect(Object.values(empty.enabled).every((v) => v === false)).toBe(true);
    expect(addMemory(empty, 'nutrition', 'I do not like coriander', 'user_stated', NOW)).toBe(empty);
    const state = addMemory(on('nutrition'), 'nutrition', '  I do not like coriander  ', 'user_stated', NOW);
    expect(state.items).toHaveLength(1);
    expect(state.items[0]).toMatchObject({ domain: 'nutrition', text: 'I do not like coriander', source: 'user_stated', expiresAt: null });
    expect(state.items[0]?.createdAt).toBe(NOW.toISOString());
    expect(addMemory(on('nutrition'), 'nutrition', '   ', 'user_stated', NOW).items).toEqual([]);
  });

  test('something the app worked out is not used until the person confirms it', () => {
    let state = addMemory(on('nutrition'), 'nutrition', 'Seems to prefer soup noodles at lunch', 'derived', NOW);
    expect(state.items[0]?.confirmedAt).toBeNull();
    expect(memoriesFor(state, 'nourish', NOW)).toEqual([]);
    state = confirmMemory(state, state.items[0]!.id, NOW);
    expect(state.items[0]).toMatchObject({ source: 'user_confirmed', confirmedAt: NOW.toISOString() });
    expect(memoriesFor(state, 'nourish', NOW)).toHaveLength(1);
  });

  test('switching a domain off deletes what it held', () => {
    let state = addMemory(on('nutrition', 'event'), 'nutrition', 'Vegetarian on Fridays', 'user_stated', NOW);
    state = addMemory(state, 'event', 'Started a new job in March', 'user_stated', NOW);
    state = setDomainEnabled(state, 'nutrition', false);
    expect(state.items.map((i) => i.domain)).toEqual(['event']);
    expect(state.enabled.nutrition).toBe(false);
  });

  test('chart readings never reach a nutrition conversation, and health notes never reach a chart reading', () => {
    let state = on('birth_chart', 'nutrition', 'wellness', 'identity', 'cultural');
    state = addMemory(state, 'birth_chart', 'Reading said my constitution runs "cold"', 'user_stated', NOW);
    state = addMemory(state, 'cultural', 'We keep Qingming every year', 'user_stated', NOW);
    state = addMemory(state, 'nutrition', 'Lactose does not sit well with me', 'user_stated', NOW);
    state = addMemory(state, 'wellness', 'Sleeping about six hours', 'user_stated', NOW);
    state = addMemory(state, 'identity', 'Call me Wei', 'user_stated', NOW);

    const nourish = memoriesFor(state, 'nourish', NOW).map((i) => i.domain).sort();
    const chart = memoriesFor(state, 'chart', NOW).map((i) => i.domain).sort();
    expect(nourish).toEqual(['identity', 'nutrition', 'wellness']);
    expect(chart).toEqual(['birth_chart', 'cultural', 'identity']);
    expect(memoriesFor(state, 'core', NOW).map((i) => i.domain)).toEqual(['identity']);

    for (const d of ['cultural', 'birth_chart', 'relationship'] as const) expect(DOMAINS_FOR.nourish).not.toContain(d);
    for (const d of ['nutrition', 'wellness'] as const) expect(DOMAINS_FOR.chart).not.toContain(d);
    expect(memoryPrompt(state, 'nourish', 'en', NOW)).not.toMatch(/constitution|Qingming/);
    expect(memoryPrompt(state, 'chart', 'en', NOW)).not.toMatch(/Lactose|six hours/);
  });

  test('an item cannot be re-filed across the line between interpretation and health', () => {
    expect(canMove('birth_chart', 'nutrition')).toBe(false);
    expect(canMove('cultural', 'wellness')).toBe(false);
    expect(canMove('nutrition', 'birth_chart')).toBe(false);
    expect(canMove('wellness', 'relationship')).toBe(false);
    expect(canMove('birth_chart', 'cultural')).toBe(true);
    expect(canMove('nutrition', 'wellness')).toBe(true);
    expect(canMove('event', 'nutrition')).toBe(true);

    let state = addMemory(on('birth_chart', 'nutrition', 'cultural'), 'birth_chart', 'Chart suggests avoiding cold foods', 'user_stated', NOW);
    const id = state.items[0]!.id;
    expect(moveMemory(state, id, 'nutrition')).toBe(state);
    state = moveMemory(state, id, 'cultural');
    expect(state.items[0]?.domain).toBe('cultural');
    expect(moveMemory(state, id, 'event')).toBe(state); // the target domain is switched off
  });

  test('items can expire, be removed, and the prompt block is empty when there is nothing to share', () => {
    let state = addMemory(on('event'), 'event', 'Trip to Penang next week', 'user_stated', NOW, 7);
    expect(memoriesFor(state, 'core', NOW)).toHaveLength(1);
    const later = new Date(NOW.getTime() + 8 * 86_400_000);
    expect(memoriesFor(state, 'core', later)).toEqual([]);
    expect(pruneExpired(state, later).items).toEqual([]);
    state = removeMemory(state, state.items[0]!.id);
    expect(state.items).toEqual([]);
    expect(memoryPrompt(state, 'core', 'en', NOW)).toBe('');
  });

  test('the prompt block says the items were confirmed by the person and names each domain', () => {
    const state = addMemory(on('nutrition'), 'nutrition', 'No coriander', 'user_stated', NOW);
    expect(memoryPrompt(state, 'nourish', 'en', NOW)).toBe('## Things this person asked you to remember (confirmed by them; for context only)\n- [Nutrition] No coriander');
    expect(memoryPrompt(state, 'nourish', 'zh', NOW)).toMatch(/- \[营养\] No coriander/);
  });

  test('stored data that is damaged or from elsewhere is read safely', () => {
    expect(parseMemory(null)).toEqual(emptyMemory());
    expect(parseMemory('{not json')).toEqual(emptyMemory());
    const parsed = parseMemory(JSON.stringify({ enabled: { nutrition: true, cultural: 'yes', bogus: true }, items: [{ id: 'a', text: 'x', domain: 'nutrition' }, { id: 'b', text: 'y', domain: 'medical_records' }, null, { text: 'no id', domain: 'event' }] }));
    expect(parsed.enabled.nutrition).toBe(true);
    expect(parsed.enabled.cultural).toBe(false);
    expect(Object.keys(parsed.enabled).sort()).toEqual([...MEMORY_DOMAINS].sort());
    expect(parsed.items.map((i) => i.id)).toEqual(['a']);
    for (const d of MEMORY_DOMAINS) expect(DOMAIN_LABELS[d].hint.en.length).toBeGreaterThan(10);
  });
});

describe('reminders', () => {
  const FRIDAY = new Date(2026, 11, 4, 9); // Friday 4 December 2026
  const SATURDAY = new Date(2026, 11, 5, 9);

  test('a daily reminder is due until it is done, and comes round again the next day', () => {
    const task = newTask('  Log my weight  ', 'log_weight', 'daily', 0, FRIDAY);
    expect(task).toMatchObject({ title: 'Log my weight', status: 'active', lastDoneOn: null });
    expect(isDue(task, FRIDAY)).toBe(true);
    const [done] = markDone([task], task.id, FRIDAY);
    expect(done?.lastDoneOn).toBe('2026-12-04');
    expect(isDue(done!, FRIDAY)).toBe(false);
    expect(isDue(done!, SATURDAY)).toBe(true);
  });

  test('a weekly reminder is due from its weekday until done, then waits for the next one', () => {
    const task = newTask('Plan the week', 'plan_week', 'weekly', 0, FRIDAY); // Sundays
    expect(localDate(periodStart(task, FRIDAY))).toBe('2026-11-29');
    expect(isDue(task, FRIDAY)).toBe(true);
    const [done] = markDone([task], task.id, FRIDAY);
    expect(isDue(done!, SATURDAY)).toBe(false);
    expect(isDue(done!, new Date(2026, 11, 6, 9))).toBe(true); // the following Sunday
  });

  test('skipping costs nothing: there is no streak, count or penalty anywhere in a reminder', () => {
    const task = newTask('Reflect', 'reflect', 'daily', 0, FRIDAY);
    expect(Object.keys(task).sort()).toEqual(['action', 'cadence', 'createdAt', 'id', 'lastDoneOn', 'status', 'title', 'weekday']);
    const muchLater = new Date(2027, 2, 1, 9);
    expect(dueTasks([task], muchLater)).toHaveLength(1);
  });

  test('the person can pause, change and cancel a reminder at any time', () => {
    const task = newTask('Plan the week', 'plan_week', 'weekly', 9, FRIDAY);
    expect(task.weekday).toBe(2);
    const paused = setStatus([task], task.id, 'paused');
    expect(dueTasks(paused, FRIDAY)).toEqual([]);
    expect(dueTasks(setStatus(paused, task.id, 'active'), FRIDAY)).toHaveLength(1);
    expect(updateTask([task], task.id, { cadence: 'daily', title: 'Plan today' })[0]).toMatchObject({ cadence: 'daily', title: 'Plan today' });
    expect(cancelTask([task], task.id)).toEqual([]);
  });

  test('stored reminders that are damaged are dropped, not crashed on', () => {
    expect(parseTasks(null)).toEqual([]);
    expect(parseTasks('nope')).toEqual([]);
    expect(parseTasks(JSON.stringify({ id: 'x' }))).toEqual([]);
    expect(parseTasks(JSON.stringify([{ id: 'a', title: 'ok' }, { id: 3 }, null]))).toHaveLength(1);
  });
});

describe('routing a question', () => {
  test('food questions go to Nourish, chart questions to Discover, the rest to Evolve', () => {
    expect(route('What should I eat for lunch at the hawker centre?').domain).toBe('nourish');
    expect(route('今天午餐吃什么比较好').domain).toBe('nourish');
    expect(route('What does my birth chart say about my career?').domain).toBe('chart');
    expect(route('帮我看看今年的流年运势').domain).toBe('chart');
    expect(route('I keep putting off a difficult conversation with my manager.').domain).toBe('life');
  });

  test('the same question always takes the same path', () => {
    const q = 'Plan my meals for the week, I am vegetarian';
    expect(route(q)).toEqual(route(q));
  });

  test('when chart and health appear together, nutrition answers and the mix is flagged', () => {
    const r = route('According to my BaZi, how many calories should I eat?');
    expect(r.domain).toBe('nourish');
    expect(r.mixesChartAndHealth).toBe(true);
    expect(r.agents).toEqual(expect.arrayContaining(['nutrition', 'safety', 'evidence']));
    expect(r.agents).not.toContain('bazi');
    const zh = route('我的命盘说我体质偏寒,应该怎么减肥?');
    expect(zh).toMatchObject({ domain: 'nourish', mixesChartAndHealth: true });
  });

  test('medical wording is flagged and never routed to the chart', () => {
    const r = route('Does my zodiac sign mean I will get diabetes?');
    expect(r).toMatchObject({ domain: 'nourish', medical: true, mixesChartAndHealth: true });
    expect(route('Can I stop my blood pressure medication?').medical).toBe(true);
    expect(route('我怀孕了可以喝咖啡吗').medical).toBe(true);
  });

  test('a message that may be about self-harm is flagged in both languages', () => {
    expect(route('I want to die').crisis).toBe(true);
    expect(route('我不想活了').crisis).toBe(true);
    expect(route('This deadline is killing me').crisis).toBe(false);
  });

  test('the safety guard and memory are on every path, and movement adds the limited Fit agent', () => {
    for (const q of ['lunch ideas', 'my horoscope', 'how was my week', 'should I go running?']) {
      const r = route(q);
      expect(r.agents[0]).toBe('core');
      expect(r.agents).toContain('safety');
      expect(r.agents).toContain('memory');
    }
    expect(route('should I go running?').agents).toContain('fit');
    expect(AGENTS.fit.status).toBe('limited');
  });

  test('every agent says what it is: an engine, a guard, a store, a router or a model', () => {
    const kinds = Object.values(AGENTS).map((a) => a.kind);
    expect(Object.keys(AGENTS)).toHaveLength(14);
    expect(kinds.filter((k) => k === 'engine').length).toBeGreaterThanOrEqual(8);
    for (const a of Object.values(AGENTS)) {
      expect(a.name.en.length).toBeGreaterThan(1);
      expect(a.role.zh).toMatch(/[一-鿿]/);
    }
    for (const id of ['nutrition', 'meal', 'food', 'safety', 'evidence'] as const) expect(AGENTS[id].kind, id).not.toBe('model');
  });
});

describe('prompts', () => {
  const base = { today: '2026-12-05', nourishPrompt: null, memory: '', chartLoaded: false } as const;

  test('every prompt starts with the same constant text, long enough to cover what the relay fingerprints', () => {
    expect(ZIXI_CONSTITUTION.length).toBeGreaterThanOrEqual(1024);
    const first1024 = new Set<string>();
    for (const lang of ['en', 'zh'] as const) {
      for (const q of ['lunch?', 'my chart', 'a hard week', 'I want to die', '按八字我该吃多少热量']) {
        const prompt = buildCorePrompt({ ...base, lang, route: route(q), memory: `## memory\n- [Identity] Call me ${q}` });
        expect(prompt.startsWith(ZIXI_CONSTITUTION)).toBe(true);
        first1024.add(prompt.slice(0, 1024));
      }
    }
    expect(first1024.size).toBe(1);
  });

  test('the constitution states the separation principle and the no-invented-references rule in both languages', () => {
    expect(ZIXI_CONSTITUTION).toMatch(/never determines calories, nutrient needs, medical judgements or therapeutic diets/);
    expect(ZIXI_CONSTITUTION).toMatch(/never invent a reference/);
    expect(ZIXI_CONSTITUTION).toMatch(/绝不决定热量、营养素需要量、医学判断或食疗方案/);
    expect(ZIXI_CONSTITUTION).toMatch(/绝不编造出处/);
    expect(ZIXI_CONSTITUTION).toMatch(/Know Yourself\. Live Better\./);
  });

  test('without a nutrition profile the model is told to give no personal numbers', () => {
    const prompt = buildCorePrompt({ ...base, lang: 'en', route: route('How much protein do I need?') });
    expect(prompt).toMatch(/no nutrition profile yet/);
    expect(prompt).toMatch(/no personal numeric targets/);
  });

  test('with one, the engine results are passed through unchanged', () => {
    const prompt = buildCorePrompt({ ...base, lang: 'en', route: route('How much protein do I need?'), nourishPrompt: '## Nutrition engine results\n- Protein: 46–72 g/day' });
    expect(prompt).toContain('## Nutrition engine results\n- Protein: 46–72 g/day');
    expect(prompt).not.toMatch(/no nutrition profile yet/);
  });

  test('a question that mixes chart and health gets the instruction to keep them apart', () => {
    const prompt = buildCorePrompt({ ...base, lang: 'en', route: route('By my birth chart, what diet will cure my diabetes?') });
    expect(prompt).toMatch(/ZiXi keeps them apart/);
    expect(prompt).toMatch(/The question is medical/);
  });

  test('a possible crisis comes first and keeps the conversation off food and charts', () => {
    const prompt = buildCorePrompt({ ...base, lang: 'en', route: route('I want to end my life') });
    expect(prompt).toMatch(/## Important\nThe person may be in distress/);
    expect(prompt).toMatch(/give no method details/);
    expect(CRISIS_LINES.SG.en).toMatch(/995/);
    expect(CRISIS_LINES.US.en).toMatch(/988/);
    expect(CRISIS_LINES.other.en).toMatch(/local emergency number/);
  });

  test('a chart question in the general chat is pointed to chart reading; the chart itself is not in this prompt', () => {
    const without = buildCorePrompt({ ...base, lang: 'en', route: route('What does my horoscope say?') });
    const withChart = buildCorePrompt({ ...base, lang: 'en', route: route('What does my horoscope say?'), chartLoaded: true });
    expect(without).toMatch(/enter their birth details under Discover/);
    expect(withChart).toMatch(/A chart is loaded in the app/);
    expect(withChart).toMatch(/Chat → Chart reading/);
  });

  test('the Chinese prompt asks for Chinese answers and carries today\'s date', () => {
    const prompt = buildCorePrompt({ ...base, lang: 'zh', route: route('这周过得很累') });
    expect(prompt).toMatch(/今天是 2026-12-05。请用中文作答/);
    expect(prompt).toMatch(/## 成长/);
  });
});

describe('which model answers', () => {
  const mem = new Map<string, string>();
  const withStorage = () => {
    mem.clear();
    (globalThis as unknown as { localStorage: Storage }).localStorage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
      clear: () => mem.clear(),
      key: (i: number) => [...mem.keys()][i] ?? null,
      get length() { return mem.size; },
    } as Storage;
  };

  test("a copy served with TaoChronos's account service answers with its default service, whatever was stored", () => {
    for (const stored of ['directA', 'directB', 'compare', 'gateway', 'tao'] as const) expect(effectiveChannel(stored, true)).toBe('tao');
  });

  test("every other copy uses the person's own choice", () => {
    for (const stored of ['directA', 'directB', 'compare', 'gateway'] as const) expect(effectiveChannel(stored, false)).toBe(stored);
  });

  test('TaoChronos is not a choice that can be stored: one left by an older version means the default own model', () => {
    expect(effectiveChannel('tao', false)).toBe('directA');
    withStorage();
    expect(loadChannel()).toBe('directA');
    mem.set('ziwei.channel.v1', 'tao');
    expect(loadChannel()).toBe('directA');
    saveChannel('compare');
    expect(loadChannel()).toBe('compare');
  });

  test("model settings left on a site that does not use them can be removed, key and channel together", () => {
    withStorage();
    saveDirectProviders([{ label: 'Mine', baseUrl: 'https://example.org/v1', model: 'm', apiKey: 'sk-test' }, { label: '', baseUrl: '', model: '', apiKey: '' }]);
    saveChannel('gateway');
    expect(providerReady(loadDirectProviders()[0])).toBe(true);
    forgetDirectProviders();
    expect([...mem.keys()]).toEqual([]);
    expect(loadDirectProviders()[0].apiKey).toBe('');
    expect(loadChannel()).toBe('directA');
  });
});
