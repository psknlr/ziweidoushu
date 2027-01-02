/**
 * 对话运行时:把「流式生成」从界面组件里拿出来。
 *
 * 生成任务挂在这个对象上,而不是挂在某个 React 组件的状态里,因此:
 * - 切换页面(档案 / 星盘 / 智能体 / 设置)、换盘、换组合、打开别的对话,任务都继续跑;
 * - 界面只是订阅快照,回到智能体页就能看到最新进度;
 * - 输出过程中定期落盘,即使应用被系统终止,已生成的部分也不会丢;
 * - 页面进入后台导致连接被掐断时,回到前台自动从断点续写(有次数上限)。
 *
 * 不依赖 DOM:时间、可见性、定时器都从 env 注入,便于测试。
 */
import { BodyGuard, cutNote } from '@ziwei/core';
import { laterIso, type ChatStore, type ChatTurn, type Conversation } from './chat-store.js';
import type { StreamDelta } from './reasoning.js';

/** 续写时追加给模型的指令 */
export const CONTINUE_PROMPT = '请紧接上文中断处继续输出,不要重复已经写出的内容,也不要重新开头或重新问候。';

/** 流正常结束但没有任何正文时显示的说明(各通道通常会先给出更具体的原因) */
/** 自动续写时的两句状态说明(界面按语言显示) */
export const RESUME_WAIT_NOTICE = '连接在后台被中断,回到前台后自动续写…';
export const RESUMING_NOTICE = '正在续写…';
export const NO_ANSWER = '模型结束了回复,但没有写出正文(可能只输出了思考过程)。请点「重试」再问一次。';

/** 同一条回答因后台中断而自动续写的次数上限 */
export const MAX_AUTO_RESUME = 2;

export interface RunTarget {
  /** 该回答在 conv.turns 中的下标 */
  turnIndex: number;
  /** 发起流式请求;partial 非空表示要从这段已输出内容之后续写 */
  run: (signal: AbortSignal, partial: string) => AsyncIterable<StreamDelta>;
  /** 命理类回答:边写边略去把符号与身体部位相连的句子(@ziwei/core: BodyGuard)。饮食与健康类对话不用。 */
  guard?: boolean;
}

export interface RuntimeEnv {
  now(): number;
  isHidden(): boolean;
  /** 订阅页面可见性变化,返回取消订阅函数 */
  onVisibility(cb: (hidden: boolean) => void): () => void;
  setTimer(fn: () => void, ms: number): unknown;
  clearTimer(handle: unknown): void;
}

export interface FinishedInfo {
  convId: string;
  title: string;
  chartLabel: string;
  at: number;
  /** 是否至少有一条回答正常完成 */
  ok: boolean;
}

export interface RuntimeSnapshot {
  /** 生成中的对话 id */
  running: readonly string[];
  /** 已在后台完成、尚未查看的对话 id */
  unseen: readonly string[];
  /** 实时对话内容(生成中,以及本次会话内生成完毕的) */
  live: Readonly<Record<string, Conversation>>;
  /** 最近一次完成事件(供界面提示) */
  lastFinished: FinishedInfo | null;
}

export interface RuntimeOptions {
  /** 界面刷新节流(毫秒) */
  emitIntervalMs?: number;
  /** 生成过程中的落盘间隔(毫秒) */
  persistIntervalMs?: number;
  /** 后台中断后、回到前台再续写前的等待(毫秒) */
  resumeDelayMs?: number;
}

interface Job {
  convId: string;
  conv: Conversation;
  controllers: Set<AbortController>;
  /** 用户已要求停止 */
  stopped: boolean;
  remaining: number;
  finishedOk: number;
  /** 等待回到前台的续写任务 */
  waiters: Set<() => void>;
  persistTimer: unknown;
}

const MAX_FINISHED_LIVE = 24;

export function browserEnv(): RuntimeEnv {
  const hasDoc = typeof document !== 'undefined';
  return {
    now: () => Date.now(),
    isHidden: () => hasDoc && document.visibilityState === 'hidden',
    onVisibility(cb) {
      if (!hasDoc) return () => undefined;
      const onChange = () => cb(document.visibilityState === 'hidden');
      // pagehide:移动端切走/杀进程前最后的机会
      const onHide = () => cb(true);
      document.addEventListener('visibilitychange', onChange);
      window.addEventListener('pagehide', onHide);
      return () => {
        document.removeEventListener('visibilitychange', onChange);
        window.removeEventListener('pagehide', onHide);
      };
    },
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
  };
}

const isAbort = (error: unknown): boolean => (error as { name?: string } | null)?.name === 'AbortError';
const errorText = (error: unknown): string => (error instanceof Error ? error.message || String(error) : String(error));

export class ChatRuntime {
  private readonly jobs = new Map<string, Job>();
  private readonly live = new Map<string, Conversation>();
  /** 生成完毕的 live 项,按完成先后(用于淘汰) */
  private finishedOrder: string[] = [];
  private readonly unseen = new Set<string>();
  private readonly listeners = new Set<() => void>();
  private viewing: string | null = null;
  private lastFinished: FinishedInfo | null = null;
  private snapshot: RuntimeSnapshot = { running: [], unseen: [], live: {}, lastFinished: null };
  private emitTimer: unknown = null;
  private readonly emitIntervalMs: number;
  private readonly persistIntervalMs: number;
  private readonly resumeDelayMs: number;
  private readonly unsubscribeVisibility: () => void;

  constructor(
    private readonly store: ChatStore,
    private readonly env: RuntimeEnv = browserEnv(),
    options: RuntimeOptions = {},
  ) {
    this.emitIntervalMs = options.emitIntervalMs ?? 40;
    this.persistIntervalMs = options.persistIntervalMs ?? 1500;
    this.resumeDelayMs = options.resumeDelayMs ?? 600;
    this.unsubscribeVisibility = env.onVisibility((hidden) => {
      if (hidden) {
        // 进后台:立刻落盘(系统可能随时冻结或终止页面)
        this.flush();
      } else {
        for (const job of this.jobs.values()) {
          for (const wake of [...job.waiters]) wake();
        }
        // 回到前台:正在看的那段对话不再算「未读」
        if (this.viewing && this.unseen.delete(this.viewing)) this.emitNow();
      }
    });
  }

  // ------------------------------------------------------------ 订阅

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  getSnapshot = (): RuntimeSnapshot => this.snapshot;

  isRunning(convId?: string): boolean {
    return convId ? this.jobs.has(convId) : this.jobs.size > 0;
  }

  /** 实时对话;没有则返回 undefined(调用方回退到存储中的版本) */
  get(convId: string): Conversation | undefined {
    return this.live.get(convId);
  }

  /** 某张盘 / 某个组合下正在生成的对话(最近更新的优先) */
  runningFor(chartHash: string): Conversation | undefined {
    let best: Conversation | undefined;
    for (const job of this.jobs.values()) {
      if (job.conv.chartHash !== chartHash) continue;
      if (!best || job.conv.updatedAt > best.updatedAt) best = job.conv;
    }
    return best;
  }

  // ------------------------------------------------------------ 查看状态

  /** 界面正在展示的对话(用于判断「完成时用户是否在看」) */
  setViewing(convId: string | null): void {
    this.viewing = convId;
    if (convId && this.unseen.delete(convId)) this.emitNow();
  }

  markSeen(convId: string): void {
    if (this.unseen.delete(convId)) this.emitNow();
  }

  /**
   * The stored copy of a conversation was replaced or removed from outside (the account's history, written on
   * another device): let go of the finished copy kept here, so that what is shown, and what a follow-up builds
   * on, is the stored one. A conversation that is being written is left alone. `gone`: it no longer exists.
   */
  drop(convId: string, gone = false): void {
    if (this.jobs.has(convId)) return;
    const had = this.live.delete(convId);
    this.finishedOrder = this.finishedOrder.filter((id) => id !== convId);
    const unseen = gone && this.unseen.delete(convId);
    if (had || unseen) this.emitNow();
  }

  /** 丢弃某对话的实时副本(对话被删除时);生成中的会先停止 */
  release(convId: string): void {
    const job = this.jobs.get(convId);
    if (job) {
      job.stopped = true;
      for (const c of job.controllers) c.abort();
      for (const wake of [...job.waiters]) wake();
      this.env.clearTimer(job.persistTimer);
      this.jobs.delete(convId);
    }
    this.live.delete(convId);
    this.finishedOrder = this.finishedOrder.filter((id) => id !== convId);
    this.unseen.delete(convId);
    this.emitNow();
  }

  // ------------------------------------------------------------ 生成

  /**
   * 开始生成。conv 需已包含本轮的用户提问与各回答占位(或待续写的回答),
   * targets 指明每条回答的下标与取流函数。同一对话同时只跑一个任务。
   */
  start(conv: Conversation, targets: RunTarget[]): boolean {
    if (this.jobs.has(conv.id) || targets.length === 0) return false;
    const turns = conv.turns.slice();
    for (const t of targets) {
      const turn = turns[t.turnIndex];
      if (!turn || turn.role !== 'assistant') return false;
      // 出错的回答整条重来;中断/停止的回答保留已有内容并续写
      const { error: _e, interrupted: _i, stopped: _s, notice: _n, ...rest } = turn;
      turns[t.turnIndex] = turn.error ? { ...rest, content: '', reasoning: undefined, pending: true } : { ...rest, pending: true };
    }
    const job: Job = {
      convId: conv.id,
      conv: { ...conv, turns, updatedAt: laterIso(conv.updatedAt, this.env.now()) },
      controllers: new Set(),
      stopped: false,
      remaining: targets.length,
      finishedOk: 0,
      waiters: new Set(),
      persistTimer: null,
    };
    this.jobs.set(conv.id, job);
    this.finishedOrder = this.finishedOrder.filter((id) => id !== conv.id);
    this.live.set(conv.id, job.conv);
    this.unseen.delete(conv.id);
    this.store.save(job.conv);
    this.emitNow();
    for (const t of targets) void this.runTarget(job, t);
    return true;
  }

  /** 停止某对话的生成(保留已输出内容) */
  stop(convId: string): void {
    const job = this.jobs.get(convId);
    if (!job) return;
    job.stopped = true;
    for (const c of job.controllers) c.abort();
    for (const wake of [...job.waiters]) wake();
  }

  /** 把所有生成中的对话立即落盘 */
  flush(): void {
    for (const job of this.jobs.values()) {
      this.env.clearTimer(job.persistTimer);
      job.persistTimer = null;
      this.store.save(job.conv);
    }
  }

  dispose(): void {
    this.unsubscribeVisibility();
    for (const id of [...this.jobs.keys()]) this.stop(id);
    this.env.clearTimer(this.emitTimer);
  }

  // ------------------------------------------------------------ 内部

  private patch(job: Job, index: number, fn: (t: ChatTurn) => ChatTurn): void {
    const cur = job.conv.turns[index];
    if (!cur) return;
    const turns = job.conv.turns.slice();
    turns[index] = fn(cur);
    job.conv = { ...job.conv, turns, updatedAt: laterIso(job.conv.updatedAt, this.env.now()) };
    if (this.jobs.get(job.convId) === job) this.live.set(job.convId, job.conv);
  }

  private async runTarget(job: Job, target: RunTarget): Promise<void> {
    const index = target.turnIndex;
    let autoResumes = 0;
    let ok = false;
    let cut = 0;
    for (;;) {
      const controller = new AbortController();
      job.controllers.add(controller);
      // 本次尝试期间页面是否进过后台(决定失败后是否自动续写)
      let sawHidden = this.env.isHidden();
      const unwatch = this.env.onVisibility((hidden) => {
        if (hidden) sawHidden = true;
      });
      try {
        const partial = job.conv.turns[index]?.content ?? '';
        if (job.stopped) throw Object.assign(new Error('stopped'), { name: 'AbortError' });
        const guard = target.guard ? new BodyGuard(partial) : null;
        for await (const d of target.run(controller.signal, partial)) {
          if (d.reasoning) this.patch(job, index, (t) => ({ ...t, reasoning: (t.reasoning ?? '') + d.reasoning, notice: undefined }));
          if (d.text) {
            const shown = guard?.add(d.text);
            this.patch(job, index, (t) => ({ ...t, content: shown ?? t.content + d.text, notice: undefined }));
          }
          if (d.reasoning || d.text) {
            this.scheduleEmit();
            this.schedulePersist(job);
          }
          // 流自己的一句状态说明(例如「正在重新请求正文」):立刻显示,下一段内容到达时消失
          if (d.notice && !d.reasoning && !d.text) {
            this.patch(job, index, (t) => ({ ...t, notice: d.notice }));
            this.emitNow();
          }
        }
        cut += guard?.cut ?? 0;
        if (cut) this.patch(job, index, (t) => ({ ...t, content: [t.content.trimEnd(), cutNote(t.content, cut)].filter(Boolean).join('\n\n') }));
        // 流正常结束却一个字的正文都没有(例如只输出了思考):这不是一条回答
        if (!(job.conv.turns[index]?.content ?? '').trim()) throw new Error(NO_ANSWER);
        this.patch(job, index, ({ pending: _p, notice: _n, ...t }) => t);
        ok = true;
        break;
      } catch (error) {
        if (job.stopped || controller.signal.aborted || isAbort(error)) {
          this.patch(job, index, ({ pending: _p, notice: _n, ...t }) =>
            t.content.trim() ? { ...t, stopped: true } : { ...t, content: '(已停止)', error: true },
          );
          break;
        }
        if (autoResumes < MAX_AUTO_RESUME && sawHidden) {
          autoResumes++;
          this.patch(job, index, (t) => ({ ...t, notice: RESUME_WAIT_NOTICE }));
          this.emitNow();
          this.store.save(job.conv);
          await this.untilVisible(job);
          if (!job.stopped) await this.delay(this.resumeDelayMs);
          if (job.stopped) {
            this.patch(job, index, ({ pending: _p, notice: _n, ...t }) =>
              t.content.trim() ? { ...t, stopped: true } : { ...t, content: '(已停止)', error: true },
            );
            break;
          }
          this.patch(job, index, (t) => ({ ...t, notice: RESUMING_NOTICE }));
          this.emitNow();
          continue;
        }
        const message = errorText(error);
        this.patch(job, index, ({ pending: _p, ...t }) =>
          t.content.trim() ? { ...t, interrupted: true, notice: message } : { ...t, content: message, error: true, notice: undefined },
        );
        break;
      } finally {
        unwatch();
        job.controllers.delete(controller);
      }
    }
    if (ok) job.finishedOk++;
    job.remaining--;
    if (job.remaining <= 0) this.finish(job);
    else this.emitNow();
  }

  private finish(job: Job): void {
    this.env.clearTimer(job.persistTimer);
    job.persistTimer = null;
    if (this.jobs.get(job.convId) !== job) return; // 已被 release
    this.jobs.delete(job.convId);
    this.live.set(job.convId, job.conv);
    this.store.save(job.conv);
    this.finishedOrder.push(job.convId);
    while (this.finishedOrder.length > MAX_FINISHED_LIVE) {
      const old = this.finishedOrder.shift()!;
      if (!this.jobs.has(old) && old !== this.viewing) this.live.delete(old);
    }
    // 用户没在看这段对话,或页面在后台 → 记为未读
    if (!job.stopped && (this.viewing !== job.convId || this.env.isHidden())) this.unseen.add(job.convId);
    if (!job.stopped) {
      this.lastFinished = {
        convId: job.convId,
        title: job.conv.title,
        chartLabel: job.conv.chartLabel,
        at: this.env.now(),
        ok: job.finishedOk > 0,
      };
    }
    this.emitNow();
  }

  private untilVisible(job: Job): Promise<void> {
    if (!this.env.isHidden() || job.stopped) return Promise.resolve();
    return new Promise<void>((resolve) => {
      const wake = () => {
        job.waiters.delete(wake);
        resolve();
      };
      job.waiters.add(wake);
    });
  }

  private delay(ms: number): Promise<void> {
    return new Promise<void>((resolve) => void this.env.setTimer(resolve, ms));
  }

  private schedulePersist(job: Job): void {
    if (job.persistTimer !== null) return;
    job.persistTimer = this.env.setTimer(() => {
      job.persistTimer = null;
      if (this.jobs.get(job.convId) === job) this.store.save(job.conv);
    }, this.persistIntervalMs);
  }

  private scheduleEmit(): void {
    if (this.emitTimer !== null) return;
    this.emitTimer = this.env.setTimer(() => {
      this.emitTimer = null;
      this.emit();
    }, this.emitIntervalMs);
  }

  private emitNow(): void {
    this.env.clearTimer(this.emitTimer);
    this.emitTimer = null;
    this.emit();
  }

  private emit(): void {
    const running = [...this.jobs.keys()];
    const unseen = [...this.unseen];
    const prev = this.snapshot;
    const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i]);
    this.snapshot = {
      // 数组内容未变时保持引用,避免无关的重渲染
      running: same(prev.running, running) ? prev.running : running,
      unseen: same(prev.unseen, unseen) ? prev.unseen : unseen,
      live: Object.fromEntries(this.live),
      lastFinished: this.lastFinished,
    };
    for (const l of [...this.listeners]) l();
  }
}
