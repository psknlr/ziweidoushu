/**
 * What the site last said of the New Year edition: whether it is on, and this person's free report and reading credits
 * (cloud/zixi/src/newyear-ledger.ts decides). It is kept apart from the questions a day (./zixi-quota.ts), so that the
 * numbers on an ordinary answer never overwrite it.
 */
import { useSyncExternalStore } from 'react';

export interface NewYearJobRef { id: string; kind: 'report' | 'reading' | 'group'; report: string | null; at: number }
/** One of the later editions: whether this person's free one is there, and the earned credits for one after it. */
export interface Standing { free: 'ready' | 'held' | 'used' | 'never'; cost: number | null }
export interface Price { free: boolean; cost: number | null }
export interface NewYearBalance {
  campaignOn: boolean;
  generationOn: boolean;
  perReferral: number;
  gift: 'ready' | 'held' | 'used';
  report: string | null;
  hasReport: boolean;
  unlimited: boolean;
  earned: number;
  held: number;
  spent: number;
  available: number;
  /** the three traditions read together, and a reading for several people; null: not offered here */
  combined: Standing | null;
  group: Standing | null;
  pending: NewYearJobRef[];
}
/** Known without signing in (GET /api/newyear). */
export interface NewYearOffer { campaignOn: boolean; generationOn: boolean; perReferral: number; combined: Price | null; group: Price | null }

interface State { balance: NewYearBalance | null; offer: NewYearOffer | null }
let state: State = { balance: null, offer: null };
const listeners = new Set<() => void>();
const put = (next: Partial<State>): void => {
  state = { ...state, ...next };
  for (const fn of listeners) fn();
};
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
export const getNewYear = (): State => state;
export const useNewYear = (): State => useSyncExternalStore(subscribe, getNewYear, getNewYear);

const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
const id = (v: unknown): string | null => (typeof v === 'string' && /^[0-9a-f-]{36}$/.test(v) ? v : null);

const cost = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : null);
const standing = (v: unknown): Standing | null => {
  const s = v as Partial<Standing> | null | undefined;
  return s && (s.free === 'ready' || s.free === 'held' || s.free === 'used' || s.free === 'never') ? { free: s.free, cost: cost(s.cost) } : null;
};
const price = (v: unknown): Price | null => {
  const p = v as Partial<Price> | null | undefined;
  return p && typeof p === 'object' && typeof p.free === 'boolean' ? { free: p.free, cost: cost(p.cost) } : null;
};
/** Whether someone can have one now, and for how many credits (0: free); null: not now, or not here. */
export const priceNow = (s: Standing | null | undefined, balance: Pick<NewYearBalance, 'available' | 'unlimited'>): number | null =>
  !s ? null : balance.unlimited || s.free === 'ready' ? 0 : s.free !== 'held' && s.cost !== null && balance.available >= s.cost ? s.cost : null;

/** The `newYear` of GET /api/promo, or the `status` of a request for a report. Anything else is ignored. */
export function noteNewYear(data: unknown): void {
  if (!data || typeof data !== 'object') return;
  const d = data as Record<string, unknown>;
  if (d.gift !== 'ready' && d.gift !== 'held' && d.gift !== 'used') return;
  const pending = (Array.isArray(d.pending) ? d.pending : []) as Record<string, unknown>[];
  put({
    balance: {
      campaignOn: d.campaignOn === true,
      generationOn: d.generationOn === true,
      perReferral: count(d.perReferral),
      gift: d.gift,
      report: id(d.report),
      hasReport: d.hasReport === true,
      unlimited: d.unlimited === true,
      earned: count(d.earned),
      held: count(d.held),
      spent: count(d.spent),
      available: count(d.available),
      combined: standing(d.combined),
      group: standing(d.group),
      pending: pending.flatMap((p) => (id(p.id) && (p.kind === 'report' || p.kind === 'reading' || p.kind === 'group') ? [{ id: p.id as string, kind: p.kind, report: id(p.report), at: count(p.at) }] : [])),
    },
    offer: { campaignOn: d.campaignOn === true, generationOn: d.generationOn === true, perReferral: count(d.perReferral), combined: offered(standing(d.combined)), group: offered(standing(d.group)) },
  });
}

/** Whether the edition is on, for someone not signed in. A site that does not know the address has no edition. */
export async function readOffer(ask: typeof fetch = (...a) => fetch(...a)): Promise<void> {
  try {
    const res = await ask('/api/newyear', { headers: { Accept: 'application/json' }, credentials: 'omit' });
    const d = res.ok ? ((await res.json().catch(() => null)) as Record<string, unknown> | null) : null;
    if (d && typeof d.generationOn === 'boolean') put({ offer: { campaignOn: d.campaignOn === true, generationOn: d.generationOn, perReferral: count(d.perReferral), combined: price(d.combined), group: price(d.group) } });
  } catch {
    /* offline, or no Worker here: nothing is shown */
  }
}

const offered = (s: Standing | null): Price | null => (s ? { free: s.free !== 'never', cost: s.cost } : null);

/** Another person, or nobody: their balance goes; whether the edition is on stays. */
export function resetNewYear(): void {
  if (state.balance) put({ balance: null });
}
