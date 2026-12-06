/**
 * 对话运行时测试:生成任务与界面解耦(切页不中断)、节流落盘、停止、
 * 中断后保留内容、后台中断回到前台自动续写。全部用注入的假时钟/可见性,不依赖 DOM。
 */
import { describe, expect, test } from 'vitest';
import { ChatRuntime, MAX_AUTO_RESUME, NO_ANSWER, type RunTarget, type RuntimeEnv } from '../src/lib/chat-runtime.js';
import { ChatStore, createMemoryStorage, newConversation, settleStale, type Conversation } from '../src/lib/chat-store.js';
import type { StreamDelta } from '../src/lib/reasoning.js';

function fakeEnv() {
  let now = Date.UTC(2026, 0, 1);
  let hidden = false;
  let seq = 0;
  const subs = new Set<(h: boolean) => void>();
  const timers = new Map<number, { fn: () => void; at: number }>();
  const env: RuntimeEnv = {
    now: () => now,
    isHidden: () => hidden,
    onVisibility(cb) {
      subs.add(cb);
      return () => void subs.delete(cb);
    },
    setTimer(fn, ms) {
      timers.set(++seq, { fn, at: now + ms });
      return seq;
    },
    clearTimer: (h) => void timers.delete(h as number),
  };
  return {
    env,
    setHidden(h: boolean) {
      hidden = h;
      for (const cb of [...subs]) cb(h);
    },
    /** 推进假时钟并按到期顺序触发定时器 */
    advance(ms: number) {
      const end = now + ms;
      for (;;) {
        const due = [...timers.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        timers.delete(due[0]);
        now = due[1].at;
        due[1].fn();
      }
      now = end;
    },
    pendingTimers: () => timers.size,
  };
}

/** 可由测试逐块喂数据的流;支持 abort */
function channel() {
  const queue: (StreamDelta | { end: true } | { fail: unknown })[] = [];
  let wake: (() => void) | null = null;
  const calls: { partial: string; signal: AbortSignal }[] = [];
  const push = (item: (typeof queue)[number]) => {
    queue.push(item);
    wake?.();
  };
  async function* run(signal: AbortSignal, partial: string): AsyncGenerator<StreamDelta> {
    calls.push({ partial, signal });
    for (;;) {
      while (queue.length === 0) {
        await new Promise<void>((resolve, reject) => {
          wake = resolve;
          signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })), { once: true });
        });
        wake = null;
      }
      const item = queue.shift()!;
      if ('end' in item) return;
      if ('fail' in item) throw item.fail;
      yield item;
    }
  }
  return {
    run,
    calls,
    text: (t: string) => push({ text: t }),
    reasoning: (t: string) => push({ reasoning: t }),
    notice: (t: string) => push({ notice: t }),
    end: () => push({ end: true }),
    fail: (e: unknown) => push({ fail: e }),
  };
}

const tick = async (n = 6) => {
  for (let i = 0; i < n; i++) await new Promise<void>((r) => setTimeout(r, 0));
};

function conversationWith(answers: number): Conversation {
  const base = newConversation('hash-1', '男命 1990-1-15', new Date(Date.UTC(2026, 0, 1)));
  return {
    ...base,
    id: 'c1',
    title: '事业运',
    turns: [
      { role: 'user', content: '事业运如何?', at: base.createdAt },
      ...Array.from({ length: answers }, (_, i) => ({ role: 'assistant' as const, content: '', at: base.createdAt, label: `M${i}` })),
    ],
  };
}

function setup(options = {}) {
  const clock = fakeEnv();
  const store = new ChatStore(createMemoryStorage());
  const runtime = new ChatRuntime(store, clock.env, { emitIntervalMs: 40, persistIntervalMs: 1500, resumeDelayMs: 600, ...options });
  let emits = 0;
  runtime.subscribe(() => emits++);
  return { clock, store, runtime, emits: () => emits };
}

const target = (ch: ReturnType<typeof channel>, turnIndex = 1): RunTarget => ({ turnIndex, run: ch.run });

describe('ChatRuntime', () => {
  test('流式内容写入实时对话;开始即落盘,过程节流落盘,结束落盘', async () => {
    const { clock, store, runtime } = setup();
    const ch = channel();
    expect(runtime.start(conversationWith(1), [target(ch)])).toBe(true);
    expect(runtime.isRunning('c1')).toBe(true);
    expect(runtime.getSnapshot().running).toEqual(['c1']);
    expect(store.get('c1')?.turns[1]).toMatchObject({ content: '', pending: true });

    ch.reasoning('先看命宫');
    ch.text('命宫');
    ch.text('紫微');
    await tick();
    expect(runtime.get('c1')?.turns[1]).toMatchObject({ content: '命宫紫微', reasoning: '先看命宫', pending: true });
    // 尚未到落盘间隔:存储里还是空回答
    expect(store.get('c1')?.turns[1]?.content).toBe('');
    clock.advance(1500);
    expect(store.get('c1')?.turns[1]?.content).toBe('命宫紫微');

    ch.text('坐守。');
    ch.end();
    await tick();
    expect(runtime.isRunning('c1')).toBe(false);
    const saved = store.get('c1')!;
    expect(saved.turns[1]).toMatchObject({ content: '命宫紫微坐守。' });
    expect(saved.turns[1]?.pending).toBeUndefined();
    expect(runtime.getSnapshot().running).toEqual([]);
    expect(runtime.getSnapshot().live['c1']?.turns[1]?.content).toBe('命宫紫微坐守。');
  });

  test('界面刷新被节流:多块内容合并成一次通知,结束时立即通知', async () => {
    const { clock, runtime, emits } = setup();
    const ch = channel();
    runtime.start(conversationWith(1), [target(ch)]);
    const afterStart = emits();
    for (const c of ['一', '二', '三', '四']) ch.text(c);
    await tick();
    expect(emits()).toBe(afterStart); // 还没到节流间隔
    clock.advance(40);
    expect(emits()).toBe(afterStart + 1);
    expect(runtime.getSnapshot().live['c1']?.turns[1]?.content).toBe('一二三四');
    ch.end();
    await tick();
    expect(emits()).toBe(afterStart + 2);
  });

  test('没有任何界面在看(切到别的页面)时照常跑完,并记为未读', async () => {
    const { runtime, store } = setup();
    const ch = channel();
    runtime.setViewing('c1');
    runtime.start(conversationWith(1), [target(ch)]);
    ch.text('前半');
    await tick();
    runtime.setViewing(null); // 用户切到「星盘」页,智能体页不再展示这段对话
    ch.text('后半');
    ch.end();
    await tick();
    expect(store.get('c1')?.turns[1]?.content).toBe('前半后半');
    const snap = runtime.getSnapshot();
    expect(snap.unseen).toEqual(['c1']);
    expect(snap.lastFinished).toMatchObject({ convId: 'c1', title: '事业运', ok: true });
    runtime.setViewing('c1'); // 回到智能体页
    expect(runtime.getSnapshot().unseen).toEqual([]);
  });

  test('用户正在看这段对话时完成,不记未读', async () => {
    const { runtime } = setup();
    const ch = channel();
    runtime.setViewing('c1');
    runtime.start(conversationWith(1), [target(ch)]);
    ch.text('完');
    ch.end();
    await tick();
    expect(runtime.getSnapshot().unseen).toEqual([]);
  });

  test('页面在后台时完成 → 记未读;回到前台且正看着这段对话 → 自动清除', async () => {
    const { runtime, clock } = setup();
    const ch = channel();
    runtime.setViewing('c1');
    runtime.start(conversationWith(1), [target(ch)]);
    clock.setHidden(true); // 浏览器切到别的标签页 / App 退到后台
    ch.text('完');
    ch.end();
    await tick();
    expect(runtime.getSnapshot().unseen).toEqual(['c1']);
    clock.setHidden(false);
    expect(runtime.getSnapshot().unseen).toEqual([]);
  });

  test('双模型并行:各写各的回答,一个失败不影响另一个', async () => {
    const { runtime, store } = setup();
    const a = channel();
    const b = channel();
    runtime.start(conversationWith(2), [target(a, 1), target(b, 2)]);
    a.text('甲的回答');
    b.fail(new Error('模型B 返回 401'));
    await tick();
    expect(runtime.isRunning('c1')).toBe(true); // 甲还没结束
    expect(runtime.get('c1')?.turns[2]).toMatchObject({ content: '模型B 返回 401', error: true });
    a.end();
    await tick();
    expect(runtime.isRunning('c1')).toBe(false);
    expect(store.get('c1')?.turns[1]).toMatchObject({ content: '甲的回答' });
    expect(runtime.getSnapshot().lastFinished?.ok).toBe(true);
  });

  test('同一对话不能同时开两个任务;不同对话可以并行', async () => {
    const { runtime } = setup();
    const a = channel();
    const b = channel();
    expect(runtime.start(conversationWith(1), [target(a)])).toBe(true);
    expect(runtime.start(conversationWith(1), [target(b)])).toBe(false);
    expect(runtime.start({ ...conversationWith(1), id: 'c2', chartHash: 'hash-2' }, [target(b)])).toBe(true);
    expect([...runtime.getSnapshot().running].sort()).toEqual(['c1', 'c2']);
    expect(runtime.runningFor('hash-2')?.id).toBe('c2');
    expect(runtime.runningFor('nope')).toBeUndefined();
    a.end();
    b.end();
    await tick();
    expect(runtime.isRunning()).toBe(false);
  });

  test('停止:保留已输出内容并标记 stopped;没有内容时给出「已停止」', async () => {
    const { runtime, store } = setup();
    const a = channel();
    runtime.start(conversationWith(1), [target(a)]);
    a.text('写到一半');
    await tick();
    runtime.stop('c1');
    await tick();
    expect(runtime.isRunning('c1')).toBe(false);
    expect(store.get('c1')?.turns[1]).toMatchObject({ content: '写到一半', stopped: true });
    expect(store.get('c1')?.turns[1]?.error).toBeUndefined();
    expect(runtime.getSnapshot().unseen).toEqual([]); // 主动停止不算「后台完成」

    const b = channel();
    runtime.start({ ...conversationWith(1), id: 'c2' }, [target(b)]);
    await tick();
    runtime.stop('c2');
    await tick();
    expect(store.get('c2')?.turns[1]).toMatchObject({ content: '(已停止)', error: true });
  });

  test('前台时连接中断:保留已输出内容,标记可续写,不自动重试', async () => {
    const { runtime, store } = setup();
    const a = channel();
    runtime.start(conversationWith(1), [target(a)]);
    a.text('已经写了这些');
    a.fail(new TypeError('network error'));
    await tick();
    expect(a.calls).toHaveLength(1);
    const turn = store.get('c1')!.turns[1]!;
    expect(turn).toMatchObject({ content: '已经写了这些', interrupted: true });
    expect(turn.notice).toContain('network error');
    expect(turn.error).toBeUndefined();
    expect(turn.pending).toBeUndefined();
  });

  test('进入后台立即落盘;后台期间连接被掐断 → 回到前台自动从断点续写', async () => {
    const { clock, runtime, store } = setup();
    const a = channel();
    runtime.start(conversationWith(1), [target(a)]);
    a.text('上半段');
    await tick();
    expect(store.get('c1')?.turns[1]?.content).toBe('');
    clock.setHidden(true); // 切到别的 App / 浏览器标签页
    expect(store.get('c1')?.turns[1]?.content).toBe('上半段');

    a.fail(new TypeError('Load failed'));
    await tick();
    expect(runtime.isRunning('c1')).toBe(true); // 等待回到前台,不算结束
    expect(runtime.get('c1')?.turns[1]).toMatchObject({ content: '上半段', pending: true });
    expect(runtime.get('c1')?.turns[1]?.notice).toContain('自动续写');
    expect(a.calls).toHaveLength(1);

    clock.setHidden(false);
    await tick();
    clock.advance(600);
    await tick();
    expect(a.calls).toHaveLength(2);
    expect(a.calls[1]?.partial).toBe('上半段'); // 续写请求带上已输出内容
    a.text(',下半段。');
    a.end();
    await tick();
    const turn = store.get('c1')!.turns[1]!;
    expect(turn.content).toBe('上半段,下半段。');
    expect(turn.interrupted).toBeUndefined();
    expect(turn.notice).toBeUndefined();
    expect(runtime.isRunning('c1')).toBe(false);
  });

  test('自动续写有次数上限,超过后保留内容并标记中断', async () => {
    const { clock, runtime, store } = setup();
    const a = channel();
    runtime.start(conversationWith(1), [target(a)]);
    a.text('片段');
    await tick();
    for (let i = 0; i <= MAX_AUTO_RESUME; i++) {
      clock.setHidden(true);
      a.fail(new TypeError('Load failed'));
      await tick();
      clock.setHidden(false);
      await tick();
      clock.advance(600);
      await tick();
    }
    expect(a.calls).toHaveLength(MAX_AUTO_RESUME + 1);
    expect(runtime.isRunning('c1')).toBe(false);
    expect(store.get('c1')?.turns[1]).toMatchObject({ content: '片段', interrupted: true });
  });

  test('等待回到前台期间可以停止', async () => {
    const { clock, runtime, store } = setup();
    const a = channel();
    runtime.start(conversationWith(1), [target(a)]);
    a.text('片段');
    await tick();
    clock.setHidden(true);
    a.fail(new TypeError('Load failed'));
    await tick();
    runtime.stop('c1');
    await tick();
    expect(runtime.isRunning('c1')).toBe(false);
    expect(store.get('c1')?.turns[1]).toMatchObject({ content: '片段', stopped: true });
    expect(a.calls).toHaveLength(1);
  });

  test('手动续写中断的回答:带上已输出内容;重试出错的回答:清空后重来', async () => {
    const { runtime, store } = setup();
    const base = conversationWith(2);
    const conv: Conversation = {
      ...base,
      turns: [
        base.turns[0]!,
        { ...base.turns[1]!, content: '写到这里断了', interrupted: true, notice: '生成中断:x' },
        { ...base.turns[2]!, content: 'Error: 401', error: true },
      ],
    };
    const a = channel();
    const b = channel();
    runtime.start(conv, [target(a, 1), target(b, 2)]);
    await tick();
    expect(a.calls[0]?.partial).toBe('写到这里断了');
    expect(b.calls[0]?.partial).toBe('');
    expect(runtime.get('c1')?.turns[1]).toMatchObject({ content: '写到这里断了', pending: true });
    expect(runtime.get('c1')?.turns[1]?.interrupted).toBeUndefined();
    expect(runtime.get('c1')?.turns[2]).toMatchObject({ content: '', pending: true });
    a.text(',接着写完。');
    a.end();
    b.text('重新回答');
    b.end();
    await tick();
    expect(store.get('c1')?.turns.map((t) => t.content)).toEqual(['事业运如何?', '写到这里断了,接着写完。', '重新回答']);
    expect(store.get('c1')?.turns[2]?.error).toBeUndefined();
  });

  test('release:删除对话时停止任务并丢弃实时副本,不再回写存储', async () => {
    const { runtime, store } = setup();
    const a = channel();
    runtime.start(conversationWith(1), [target(a)]);
    a.text('片段');
    await tick();
    store.remove('c1');
    runtime.release('c1');
    await tick();
    expect(runtime.isRunning('c1')).toBe(false);
    expect(runtime.get('c1')).toBeUndefined();
    expect(store.get('c1')).toBeUndefined();
    expect(runtime.getSnapshot().live['c1']).toBeUndefined();
  });

  test('drop:存储中的副本被别处更新后,放下已完成的实时副本;生成中的不动', async () => {
    const { runtime, store } = setup();
    const a = channel();
    runtime.start(conversationWith(1), [target(a)]);
    a.text('在这台设备上写完的回答');
    await tick();
    // 生成中:账户里的副本不能顶替正在写的这一份
    runtime.drop('c1');
    expect(runtime.isRunning('c1')).toBe(true);
    expect(runtime.get('c1')).toBeDefined();
    a.end();
    await tick();
    expect(runtime.get('c1')?.turns[1]?.content).toBe('在这台设备上写完的回答');
    // 另一台设备接着写了一轮,同步把更新的副本存了进来
    const newer: Conversation = { ...store.get('c1')!, updatedAt: '2026-01-01T01:00:00.000Z', turns: [...store.get('c1')!.turns, { role: 'user', content: '在别的设备上追问', at: '2026-01-01T01:00:00.000Z' }] };
    store.save(newer);
    let told = 0;
    const off = runtime.subscribe(() => void told++);
    runtime.drop('c1');
    expect(runtime.get('c1')).toBeUndefined();
    expect(runtime.getSnapshot().live['c1']).toBeUndefined();
    expect(told).toBe(1);
    // 没有可放下的:不再通知
    runtime.drop('c1');
    expect(told).toBe(1);
    off();
    // 存储中的那一份原样保留
    expect(store.get('c1')).toEqual(newer);
  });

  test('drop(gone):对话在别处被删除,未读标记一并清除', async () => {
    const { runtime, store } = setup();
    const a = channel();
    runtime.start(conversationWith(1), [target(a)]);
    a.text('回答');
    a.end();
    await tick();
    expect(runtime.getSnapshot().unseen).toContain('c1');
    store.remove('c1');
    runtime.drop('c1', true);
    expect(runtime.getSnapshot().unseen).not.toContain('c1');
    expect(runtime.get('c1')).toBeUndefined();
  });

  test('只有思考、没有正文的流不算一条回答:标记为出错(可重试),思考过程保留', async () => {
    const { runtime, store } = setup();
    const a = channel();
    runtime.start(conversationWith(1), [target(a)]);
    a.reasoning('先看命宫,再看三方四正');
    a.end();
    await tick();
    expect(runtime.isRunning('c1')).toBe(false);
    const turn = store.get('c1')!.turns[1]!;
    expect(turn).toMatchObject({ content: NO_ANSWER, error: true, reasoning: '先看命宫,再看三方四正' });
    expect(turn.pending).toBeUndefined();
    // 没有一条回答正常完成
    expect(runtime.getSnapshot().lastFinished).toMatchObject({ convId: 'c1', ok: false });
  });

  test('什么都没有输出就结束的流同样标记为出错;只有空白也不算正文', async () => {
    const { runtime, store } = setup();
    const a = channel();
    runtime.start(conversationWith(1), [target(a)]);
    a.end();
    await tick();
    expect(store.get('c1')!.turns[1]).toMatchObject({ content: NO_ANSWER, error: true });

    const b = channel();
    runtime.start({ ...conversationWith(1), id: 'c2' }, [target(b)]);
    b.text('  \n');
    b.end();
    await tick();
    expect(store.get('c2')!.turns[1]).toMatchObject({ content: NO_ANSWER, error: true });
  });

  test('流给出的状态说明立即显示;下一段内容到达后消失,结束后不留', async () => {
    const { runtime, store } = setup();
    const a = channel();
    runtime.start(conversationWith(1), [target(a)]);
    a.reasoning('想了很久');
    a.notice('模型这次只输出了思考过程,正在重新请求正文…');
    await tick();
    expect(runtime.get('c1')?.turns[1]).toMatchObject({ content: '', reasoning: '想了很久', notice: '模型这次只输出了思考过程,正在重新请求正文…', pending: true });
    a.text('事业宜稳中求进。');
    await tick();
    expect(runtime.get('c1')?.turns[1]?.notice).toBeUndefined();
    a.end();
    await tick();
    const turn = store.get('c1')!.turns[1]!;
    expect(turn).toMatchObject({ content: '事业宜稳中求进。', reasoning: '想了很久' });
    expect(turn.notice).toBeUndefined();
    expect(turn.error).toBeUndefined();
  });

  test('不合法的目标(下标越界 / 指向用户轮)不启动', () => {
    const { runtime } = setup();
    const a = channel();
    expect(runtime.start(conversationWith(1), [target(a, 0)])).toBe(false);
    expect(runtime.start(conversationWith(1), [target(a, 9)])).toBe(false);
    expect(runtime.start(conversationWith(1), [])).toBe(false);
    expect(runtime.isRunning()).toBe(false);
  });
});

describe('settleStale', () => {
  test('残留的 pending:有内容 → 可续写;无内容 → 可重试;其余不动', () => {
    const base = conversationWith(2);
    const conv: Conversation = {
      ...base,
      turns: [base.turns[0]!, { ...base.turns[1]!, content: '半截', pending: true }, { ...base.turns[2]!, pending: true }],
    };
    const settled = settleStale(conv);
    expect(settled.turns[1]).toMatchObject({ content: '半截', interrupted: true });
    expect(settled.turns[1]?.pending).toBeUndefined();
    expect(settled.turns[2]).toMatchObject({ error: true });
    expect(settled.turns[2]?.pending).toBeUndefined();
    const clean = conversationWith(1);
    expect(settleStale(clean)).toBe(clean);
  });
});
