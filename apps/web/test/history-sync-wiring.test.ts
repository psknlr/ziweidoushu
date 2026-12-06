/**
 * The page's wiring of the history exchange (src/lib/history-sync-instance.ts), loaded as it is with a browser's
 * globals stood in for: when an exchange starts, and that it does not start again without end.
 */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const ANN = 'usr_00000000000000000000000ann';
const globals = ['localStorage', 'window', 'document', 'location', 'fetch'] as const;
const g = globalThis as Record<string, unknown>;
let before: Record<string, unknown>;

/** A browser, as far as the wiring looks at one. */
function browser(answer: (path: string, method: string) => Response | Promise<Response>) {
  const mem = new Map<string, string>();
  const calls: string[] = [];
  const handlers: Record<string, (() => void)[]> = {};
  const listen = (name: string, fn: () => void) => void (handlers[name] ??= []).push(fn);
  g.localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
  g.window = { addEventListener: listen, removeEventListener: () => undefined };
  g.document = { visibilityState: 'visible', addEventListener: listen, removeEventListener: () => undefined };
  g.location = { hostname: 'zixi.impf.ai', protocol: 'https:' };
  g.fetch = async (input: unknown, init?: { method?: string }) => {
    const path = String(input);
    calls.push(`${init?.method ?? 'GET'} ${path.split('?')[0]}`);
    await new Promise((resolve) => setTimeout(resolve, 2)); // every request takes a moment
    return answer(path, init?.method ?? 'GET');
  };
  return { mem, calls, fire: (name: string) => void (handlers[name] ?? []).forEach((fn) => fn()) };
}
const me = () => Response.json({ user: ANN, address: 'ann@example.org', password: true, passkeys: 0 });
const listing = () => Response.json({ items: [], cursor: 0, more: false, usage: { bytes: 0, items: 0, most_bytes: 1, most_items: 1 } });

beforeEach(() => {
  before = Object.fromEntries(globals.map((name) => [name, g[name]]));
  vi.resetModules();
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  for (const name of globals) g[name] = before[name];
});

describe('the page’s wiring of the history exchange', () => {
  test('a session the history API refuses while the account service confirms it is asked about a few times, not without end', async () => {
    const page = browser((path) => (path === '/auth/me' ? me() : path.startsWith('/api/me/') ? Response.json({ error: 'sign_in' }, { status: 401 }) : Response.json({ error: 'not_found' }, { status: 404 })));
    // the person chose "keep" on an earlier visit
    page.mem.set('zixi.history-sync.v1', JSON.stringify({ choice: 'on', linked: ANN, deleted: {}, sweeps: [], big: {} }));
    const { historySync } = await import('../src/lib/history-sync-instance.js');
    const { probeTao, getTaoAccount } = await import('../src/lib/taochronos.js');
    const looking = probeTao(); // the page's first look at who is signed in
    await vi.advanceTimersByTimeAsync(100);
    await looking;
    expect(getTaoAccount().state).toBe('in');
    await vi.advanceTimersByTimeAsync(1000);
    // one exchange was tried and refused, and the account service was asked once more who is signed in
    expect(page.calls.filter((c) => c.includes('/api/me/'))).toHaveLength(1);
    expect(page.calls.filter((c) => c.includes('/auth/me')).length).toBeLessThanOrEqual(2);
    expect(historySync.getStatus().problem).toBe('sign_in');
    // it is tried again, a little later each time, and then left to the regular look
    await vi.advanceTimersByTimeAsync(4 * 60_000 + 30_000);
    expect(page.calls.filter((c) => c.includes('/api/me/'))).toHaveLength(4);
  });

  test('opened without a network: who is signed in is asked again when the network is back, and the exchange starts', async () => {
    let online = false;
    const page = browser((path) => {
      if (!online) throw new TypeError('Failed to fetch');
      return path === '/auth/me' ? me() : listing();
    });
    page.mem.set('zixi.history-sync.v1', JSON.stringify({ choice: 'on', linked: ANN, deleted: {}, sweeps: [], big: {} }));
    const { historySync } = await import('../src/lib/history-sync-instance.js');
    const { probeTao, getTaoAccount } = await import('../src/lib/taochronos.js');
    const looking = probeTao(1);
    await vi.advanceTimersByTimeAsync(100);
    await looking;
    expect(getTaoAccount()).toMatchObject({ state: 'out', trouble: true });
    expect(historySync.ready()).toBe(false);

    online = true;
    page.calls.length = 0;
    page.fire('online');
    await vi.advanceTimersByTimeAsync(500);
    expect(getTaoAccount()).toMatchObject({ state: 'in', trouble: false });
    expect(historySync.ready()).toBe(true);
    expect(page.calls).toEqual(['GET /auth/me', 'GET /api/me/sync']);
    expect(historySync.getStatus().problem).toBeNull();
  });
});
