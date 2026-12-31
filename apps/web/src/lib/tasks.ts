/**
 * Proactive tasks: gentle, in-app reminders a person sets up and stays in control of. Each can be paused,
 * changed or cancelled at any time; nothing is pushed to the device, nothing counts streaks, and a missed task
 * simply shows up again next time it is due.
 */

export type TaskCadence = 'daily' | 'weekly' | 'once';
export type TaskAction = 'plan_week' | 'plan_day' | 'log_weight' | 'reflect' | 'custom';

export interface ProactiveTask {
  id: string;
  title: string;
  action: TaskAction;
  cadence: TaskCadence;
  /** 0 Sunday .. 6 Saturday, for weekly tasks */
  weekday: number;
  status: 'active' | 'paused';
  createdAt: string;
  /** local date (YYYY-MM-DD) the task was last marked done or dismissed */
  lastDoneOn: string | null;
  /** for a task done once (a check-in on a New Year action): the local date it is due from */
  on?: string;
}

export const TASKS_KEY = 'ziwei.tasks.v1';

export const localDate = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function parseTasks(raw: string | null): ProactiveTask[] {
  if (!raw) return [];
  try {
    const data = JSON.parse(raw) as unknown;
    return Array.isArray(data) ? (data as ProactiveTask[]).filter((t) => t && typeof t.id === 'string' && typeof t.title === 'string') : [];
  } catch {
    return [];
  }
}

export function newTask(title: string, action: TaskAction, cadence: TaskCadence, weekday: number, now = new Date()): ProactiveTask {
  return { id: `t${now.getTime().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`, title: title.trim().slice(0, 80), action, cadence, weekday: ((weekday % 7) + 7) % 7, status: 'active', createdAt: now.toISOString(), lastDoneOn: null };
}

/** A task for one day: it is due from `on` until it is marked done, and never again. */
export function newTaskOn(title: string, on: string, now = new Date()): ProactiveTask {
  return { ...newTask(title, 'custom', 'once', 0, now), on };
}

/** Start of the task's current period: today for a daily task, the most recent occurrence of its weekday for a weekly one. */
export function periodStart(task: ProactiveTask, now: Date): Date {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (task.cadence === 'weekly') start.setDate(start.getDate() - ((start.getDay() - task.weekday + 7) % 7));
  return start;
}

/** A task is due when it is active and has not been done since its current period began. */
export function isDue(task: ProactiveTask, now: Date): boolean {
  if (task.status !== 'active') return false;
  if (task.cadence === 'once') return !task.lastDoneOn && localDate(now) >= (task.on ?? '');
  return !task.lastDoneOn || task.lastDoneOn < localDate(periodStart(task, now));
}

export const dueTasks = (tasks: readonly ProactiveTask[], now: Date): ProactiveTask[] => tasks.filter((t) => isDue(t, now));

export const markDone = (tasks: readonly ProactiveTask[], id: string, now: Date): ProactiveTask[] => tasks.map((t) => (t.id === id ? { ...t, lastDoneOn: localDate(now) } : t));
export const setStatus = (tasks: readonly ProactiveTask[], id: string, status: ProactiveTask['status']): ProactiveTask[] => tasks.map((t) => (t.id === id ? { ...t, status } : t));
export const updateTask = (tasks: readonly ProactiveTask[], id: string, patch: Partial<Pick<ProactiveTask, 'title' | 'cadence' | 'weekday'>>): ProactiveTask[] => tasks.map((t) => (t.id === id ? { ...t, ...patch } : t));
export const cancelTask = (tasks: readonly ProactiveTask[], id: string): ProactiveTask[] => tasks.filter((t) => t.id !== id);
