/** The device-local stores of the ZiXi shell: memory (with consent per domain) and proactive tasks. */
import { localStore } from './local-store.js';
import { MEMORY_KEY, parseMemory, type MemoryState } from './memory.js';
import { TASKS_KEY, parseTasks, type ProactiveTask } from './tasks.js';

export const memoryStore = localStore<MemoryState>(MEMORY_KEY, parseMemory);
export const tasksStore = localStore<ProactiveTask[]>(TASKS_KEY, parseTasks);
