/**
 * 全局轻提示(Toast):任何模块都可调用 toast();由 <Toaster /> 统一渲染在页面底部。
 * 支持带一个操作按钮(如「查看」),用于后台生成完成等需要跳转的提示。
 */
import { useSyncExternalStore } from 'react';

export type ToastTone = 'info' | 'success' | 'error';

export interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
  action?: { label: string; run: () => void };
}

export interface ToastOptions {
  tone?: ToastTone;
  action?: { label: string; run: () => void };
  /** 停留毫秒数;带操作按钮时默认更久 */
  duration?: number;
}

const MAX_VISIBLE = 3;
let items: readonly ToastItem[] = [];
let seq = 0;
const listeners = new Set<() => void>();
const emit = () => {
  for (const l of [...listeners]) l();
};

export function dismissToast(id: number): void {
  const next = items.filter((t) => t.id !== id);
  if (next.length === items.length) return;
  items = next;
  emit();
}

export function toast(message: string, options: ToastOptions = {}): number {
  const id = ++seq;
  const item: ToastItem = { id, message, tone: options.tone ?? 'info', ...(options.action ? { action: options.action } : {}) };
  // 相同文案不重复堆叠
  items = [...items.filter((t) => t.message !== message), item].slice(-MAX_VISIBLE);
  emit();
  setTimeout(() => dismissToast(id), options.duration ?? (options.action ? 9000 : 3200));
  return id;
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const getSnapshot = () => items;

export function useToasts(): readonly ToastItem[] {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
