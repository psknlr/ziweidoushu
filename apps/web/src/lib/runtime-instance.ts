/**
 * 全应用共用的对话存储与运行时(模块级单例):
 * 生成任务不属于任何组件,切换页面不会中断。
 */
import { useSyncExternalStore } from 'react';
import { ChatRuntime, type RuntimeSnapshot } from './chat-runtime.js';
import { ChatStore } from './chat-store.js';

export const chatStore = new ChatStore();
export const chatRuntime = new ChatRuntime(chatStore);

/**
 * 「粗粒度」快照:只在任务开始/结束、未读变化时才换新引用。
 * 不展示流式正文的界面(应用外壳、隐藏中的智能体页)订阅它,避免每来一个字就整页重渲染。
 */
let coarse: RuntimeSnapshot = chatRuntime.getSnapshot();
const getCoarseSnapshot = (): RuntimeSnapshot => {
  const s = chatRuntime.getSnapshot();
  if (s.running !== coarse.running || s.unseen !== coarse.unseen || s.lastFinished !== coarse.lastFinished) coarse = s;
  return coarse;
};

/** live = true:随流式输出实时刷新(正在展示对话时用);false:只跟随任务状态变化 */
export function useRuntimeSnapshot(live = true): RuntimeSnapshot {
  const get = live ? chatRuntime.getSnapshot : getCoarseSnapshot;
  return useSyncExternalStore(chatRuntime.subscribe, get, get);
}
