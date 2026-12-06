/**
 * 对话存储测试(内存后端)。
 */
import { describe, expect, test } from 'vitest';
import {
  ChatStore,
  conversationTitle,
  conversationToMarkdown,
  createMemoryStorage,
  formatClock,
  formatFull,
  formatStamp,
  historyFor,
  latestCopy,
  newConversation,
  type KeyValueStorage,
} from '../src/lib/chat-store.js';

const at = (s: string) => new Date(s).toISOString();

describe('ChatStore', () => {
  test('保存、按盘筛选、按更新时间倒序、删除', () => {
    const store = new ChatStore(createMemoryStorage());
    const a = { ...newConversation('h1', '男命 1990'), id: 'a', title: 'A', updatedAt: at('2026-01-01') };
    const b = { ...newConversation('h1', '男命 1990'), id: 'b', title: 'B', updatedAt: at('2026-02-01') };
    const c = { ...newConversation('h2', '女命 2000'), id: 'c', title: 'C', updatedAt: at('2026-03-01') };
    store.save(a);
    store.save(b);
    store.save(c);
    expect(store.list().map((x) => x.id)).toEqual(['c', 'b', 'a']);
    expect(store.list('h1').map((x) => x.id)).toEqual(['b', 'a']);
    store.remove('b');
    expect(store.list('h1').map((x) => x.id)).toEqual(['a']);
    store.clear('h2');
    expect(store.list().map((x) => x.id)).toEqual(['a']);
  });

  test('覆盖同 id 并淘汰最久未更新', () => {
    const store = new ChatStore(createMemoryStorage(), 2);
    for (const [id, day] of [['x', '01'], ['y', '02'], ['z', '03']] as const) {
      store.save({ ...newConversation('h', 'L'), id, updatedAt: at(`2026-01-${day}`) });
    }
    expect(store.list().map((x) => x.id)).toEqual(['z', 'y']);
    store.save({ ...newConversation('h', 'L'), id: 'y', title: '改', updatedAt: at('2026-01-09') });
    expect(store.list()[0]).toMatchObject({ id: 'y', title: '改' });
    expect(store.list()).toHaveLength(2);
  });

  test('损坏数据不致崩溃', () => {
    const storage = createMemoryStorage();
    storage.setItem('ziwei.chats.v1', '{not json');
    expect(new ChatStore(storage).list()).toEqual([]);
  });

  test('存储写满时淘汰最旧对话而不是抛错,最新一段始终落盘', () => {
    const inner = createMemoryStorage();
    const LIMIT = 2600;
    const quota: KeyValueStorage = {
      getItem: (k) => inner.getItem(k),
      removeItem: (k) => inner.removeItem(k),
      setItem(k, v) {
        if (v.length > LIMIT) throw new DOMException('quota', 'QuotaExceededError');
        inner.setItem(k, v);
      },
    };
    const store = new ChatStore(quota);
    const big = (id: string, day: string) => ({
      ...newConversation('h', 'L'), id, updatedAt: at(`2026-01-${day}`),
      turns: [{ role: 'assistant' as const, content: 'x'.repeat(500), at: at(`2026-01-${day}`) }],
    });
    for (let i = 1; i <= 9; i++) expect(() => store.save(big(`c${i}`, String(i).padStart(2, '0')))).not.toThrow();
    const ids = store.list().map((c) => c.id);
    expect(ids[0]).toBe('c9');
    expect(ids.length).toBeGreaterThanOrEqual(1);
    expect(ids.length).toBeLessThan(9);
    // 留下的一定是最近更新的那几段
    expect(ids).toEqual([...ids].sort().reverse());
  });

  describe('a copy from the person’s account (put)', () => {
    const conv = (id: string, day: string) => ({ ...newConversation('h', 'L'), id, title: id, updatedAt: at(`2026-01-${day}`) });
    const ids = (store: ChatStore) => store.list().map((c) => c.id);

    test('takes the place of the copy held, and is saved like any other', () => {
      const store = new ChatStore(createMemoryStorage(), 2);
      store.save(conv('a', '01'));
      store.save(conv('b', '02'));
      const events: unknown[] = [];
      store.subscribe((e) => events.push(e));
      expect(store.put({ ...conv('a', '05'), title: 'newer' }, () => false)).toBe(true);
      expect(store.list().map((c) => c.title)).toEqual(['newer', 'b']);
      expect(events).toEqual([{ saved: 'a' }]);
    });

    test('at the limit, only an older conversation that is safe elsewhere makes way', () => {
      const store = new ChatStore(createMemoryStorage(), 3);
      for (const [id, day] of [['a', '01'], ['b', '02'], ['c', '03']] as const) store.save(conv(id, day));
      // nothing may go: the copy is not kept, and nothing changed
      expect(store.put(conv('n', '09'), () => false)).toBe(false);
      expect(ids(store)).toEqual(['c', 'b', 'a']);
      // b may go (a, older still, may not)
      expect(store.put(conv('n', '09'), (c) => c.id === 'b')).toBe(true);
      expect(ids(store)).toEqual(['n', 'c', 'a']);
    });

    test('a newer conversation is never dropped for an older copy', () => {
      const store = new ChatStore(createMemoryStorage(), 2);
      store.save(conv('b', '05'));
      store.save(conv('c', '06'));
      expect(store.put(conv('old', '01'), () => true)).toBe(false);
      expect(ids(store)).toEqual(['c', 'b']);
    });

    test('a browser with no room: the same rule, and no error', () => {
      const inner = createMemoryStorage();
      const tight: KeyValueStorage = {
        getItem: (k) => inner.getItem(k),
        removeItem: (k) => inner.removeItem(k),
        setItem(k, v) {
          if ((JSON.parse(v) as unknown[]).length > 2) throw new DOMException('quota', 'QuotaExceededError');
          inner.setItem(k, v);
        },
      };
      const store = new ChatStore(tight);
      store.save(conv('a', '01'));
      store.save(conv('b', '02'));
      expect(store.put(conv('n', '09'), () => false)).toBe(false);
      expect(ids(store)).toEqual(['b', 'a']);
      expect(store.put(conv('n', '09'), () => true)).toBe(true);
      expect(ids(store)).toEqual(['n', 'b']);
    });
  });

  test('the copy to build on is the later of the one shown and the one stored', () => {
    const store = new ChatStore(createMemoryStorage());
    const shown = { ...newConversation('h', 'L'), id: 'a', title: 'shown', updatedAt: at('2026-01-02') };
    expect(latestCopy(store, shown)).toBe(shown); // not stored at all
    store.save({ ...shown, title: 'stored, older', updatedAt: at('2026-01-01') });
    expect(latestCopy(store, shown)).toBe(shown);
    store.save({ ...shown, title: 'from another device', updatedAt: at('2026-01-03') });
    expect(latestCopy(store, shown).title).toBe('from another device');
  });

  test('存储完全不可用时保存与删除都不抛错', () => {
    const broken: KeyValueStorage = {
      getItem: () => null,
      removeItem: () => undefined,
      setItem() {
        throw new Error('disabled');
      },
    };
    const store = new ChatStore(broken);
    expect(() => store.save({ ...newConversation('h', 'L'), id: 'a' })).not.toThrow();
    expect(() => store.remove('a')).not.toThrow();
    expect(() => store.clear()).not.toThrow();
    expect(store.list()).toEqual([]);
  });

  test('导出 JSON 含全部对话', () => {
    const store = new ChatStore(createMemoryStorage());
    store.save({ ...newConversation('h', 'L'), id: 'q', title: '问事业' });
    const json = JSON.parse(store.exportJson()) as { conversations: { title: string }[] };
    expect(json.conversations[0]!.title).toBe('问事业');
  });
});

describe('historyFor / 标题 / Markdown', () => {
  const conv = {
    ...newConversation('h', '男命 1990-1-15'),
    title: '事业',
    turns: [
      { role: 'user' as const, content: '事业如何?', at: at('2026-01-01'), context: '[运限上下文]流年丙午' },
      { role: 'assistant' as const, content: '答A1', at: at('2026-01-01'), label: 'A' },
      { role: 'assistant' as const, content: '答B1', at: at('2026-01-01'), label: 'B' },
      { role: 'assistant' as const, content: '出错', at: at('2026-01-01'), label: 'C', error: true },
      { role: 'user' as const, content: '再具体些', at: at('2026-01-02') },
    ],
  };

  test('只带本回答方的有效回答,用户轮附运限上下文,末尾未答问题剔除', () => {
    const h = historyFor(conv, 'A');
    expect(h).toEqual([
      { role: 'user', content: '事业如何?\n\n[运限上下文]流年丙午' },
      { role: 'assistant', content: '答A1' },
    ]);
    expect(historyFor(conv, 'C')).toEqual([]);
  });

  test('标题截断与兜底', () => {
    expect(conversationTitle('   ', '整体命格')).toBe('整体命格');
    expect(conversationTitle('一'.repeat(30), 'x')).toBe(`${'一'.repeat(24)}…`);
    expect(conversationTitle('我 的  事业', 'x')).toBe('我 的 事业');
  });

  test('Markdown 含标题、命盘、问答与免责声明', () => {
    const md = conversationToMarkdown(conv);
    expect(md).toContain('# 事业');
    expect(md).toContain('男命 1990-1-15');
    expect(md).toContain('**答(A)**');
    expect(md).toContain('> [运限上下文]流年丙午');
    expect(md.endsWith('不构成医疗/投资/重大决策建议。')).toBe(true);
  });

  test('a general ZiXi conversation exports without a chart line, in the interface language', () => {
    const general = { ...newConversation('zixi:core', 'ZiXi', new Date('2026-12-05T02:00:00Z')), title: 'Lunch ideas', turns: [
      { role: 'user' as const, content: 'What should I have for lunch?', at: at('2026-12-05T02:00:00Z') },
      { role: 'assistant' as const, content: 'Yong tau foo soup, less sauce.', label: 'TaoChronos · Tao-R1', reasoning: 'checking sodium', at: at('2026-12-05T02:00:05Z') },
    ] };
    const en = conversationToMarkdown(general, 'en');
    expect(en).toContain('# Lunch ideas');
    expect(en).not.toMatch(/命盘|hash zixi:core/);
    expect(en).toContain('**You**:');
    expect(en).toContain('**ZiXi (TaoChronos · Tao-R1)**:');
    expect(en).toContain('<details><summary>Reasoning</summary>');
    expect(en.endsWith('Not medical advice, and not a basis for medical, legal, financial or other major decisions.')).toBe(true);
    const zh = conversationToMarkdown(general);
    expect(zh).not.toMatch(/命盘:/);
    expect(zh).toContain('**问**:');
    expect(zh.endsWith('不构成医疗建议,也不作为医疗、法律、财务或其他重大决定的依据。')).toBe(true);
  });
});

describe('时间展示按设备本地时区', () => {
  test('formatClock / formatStamp / formatFull 与本地 Date 一致', () => {
    const iso = '2026-03-05T16:07:09.000Z';
    const d = new Date(iso);
    const p = (n: number) => String(n).padStart(2, '0');
    expect(formatClock(iso)).toBe(`${p(d.getHours())}:${p(d.getMinutes())}`);
    expect(formatStamp(iso)).toBe(`${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`);
    expect(formatFull(iso)).toBe(`${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`);
  });

  test('非法时间返回空串', () => {
    expect(formatClock('nope')).toBe('');
    expect(formatStamp('')).toBe('');
    expect(formatFull('x')).toBe('');
  });
});
