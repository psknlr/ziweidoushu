/**
 * Questions a day and invitations, as the page shows them (the rules are the site's: cloud/zixi/src/promo.ts).
 *
 * A signed-in person may ask ZiXi's model a few questions a day (3). Each new person who joins ZiXi through their
 * invitation link adds 2 more a day, for the rest of that calendar month. Days and months are Beijing time. The
 * site counts and decides; the page only shows what the site said last, and says it plainly: how many are left
 * today, and how to have more.
 *
 * This module keeps that last word (`QuotaStatus`), reads it from where the site gives it (GET /api/promo, the
 * headers of each answer, the body of a refusal), and keeps an invitation that arrived in the address
 * (`?invite=<code>`) until the person has signed in and the site has been told (lib/taochronos.ts: claimInvite).
 */
import { useSyncExternalStore } from 'react';

export interface QuotaStatus {
  /** questions counted today */
  used: number;
  /** today's number; null: none (a TaoChronos super VIP) */
  limit: number | null;
  /** how many are left today; null: no number */
  left: number | null;
  /** questions a day without invitations */
  base: number;
  /** more a day this month for each new person invited this month */
  perReferral: number;
  /** people who joined through this person's invitation this month */
  referrals: number;
  /** when today's count starts again, in milliseconds */
  resetsAt: number | null;
  /** this person's invitation code; null until the site has given it */
  invite: string | null;
}

/** What the page shows before the site has said anything: the rules as published. */
export const QUOTA_RULES = { base: 3, perReferral: 2 } as const;

let status: QuotaStatus | null = null;
const listeners = new Set<() => void>();
const emit = () => {
  for (const fn of listeners) fn();
};
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
export const getQuota = (): QuotaStatus | null => status;
export const useQuota = (): QuotaStatus | null => useSyncExternalStore(subscribe, getQuota, getQuota);

/** Forget everything (signed out, another person, tests). */
export function resetQuota(): void {
  if (status === null) return;
  status = null;
  emit();
}

const count = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
};

/** The site's answer to GET /api/promo, or the `quota` of a refusal. Anything else of it is ignored. */
export function noteQuota(data: unknown): void {
  if (!data || typeof data !== 'object') return;
  const d = data as Record<string, unknown>;
  const used = count(d.used);
  if (used === null) return;
  const limit = d.limit === null ? null : count(d.limit);
  const invite = typeof d.invite === 'string' && /^[2-9a-hjkmnp-z]{8}$/.test(d.invite) ? d.invite : (status?.invite ?? null);
  status = {
    used,
    limit,
    left: limit === null ? null : Math.max(0, count(d.left) ?? limit - used),
    base: count(d.base) ?? status?.base ?? QUOTA_RULES.base,
    perReferral: count(d.perReferral) ?? status?.perReferral ?? QUOTA_RULES.perReferral,
    referrals: count(d.referrals) ?? status?.referrals ?? 0,
    resetsAt: count(d.resetsAt) ?? status?.resetsAt ?? null,
    invite,
  };
  emit();
}

/** The numbers the site puts on every answer (X-Zixi-Limit, -Used, -Left, -Referrals). */
export function noteQuotaHeaders(headers: Headers): void {
  const limit = headers.get('X-Zixi-Limit');
  const used = count(headers.get('X-Zixi-Used'));
  if (limit === null || used === null) return;
  const unlimited = limit === 'none';
  const max = unlimited ? null : count(limit);
  if (!unlimited && max === null) return;
  noteQuota({
    ...(status ?? {}),
    used,
    limit: max,
    left: unlimited ? null : (count(headers.get('X-Zixi-Left')) ?? Math.max(0, (max ?? 0) - used)),
    referrals: count(headers.get('X-Zixi-Referrals')) ?? status?.referrals ?? 0,
  });
}

/** This person's invitation link, on this site. */
export const inviteLink = (code: string, origin: string = typeof location !== 'undefined' && /^https?:$/.test(location.protocol) ? location.origin : 'https://zixi.impf.ai'): string =>
  `${origin}/?invite=${encodeURIComponent(code)}`;

// ---------------------------------------------------------------- an invitation that arrived in the address

const INVITE_KEY = 'zixi.invite.v1';
/** an invitation not taken up within this long is forgotten (the account it is for must be new anyway) */
const KEEP_MS = 30 * 86_400_000;

export interface HeldInvite {
  code: string;
  at: number;
}

/** The invitation this browser holds, if any (one at a time: the latest link followed). */
export function heldInvite(storage: Pick<Storage, 'getItem' | 'removeItem'> = localStorage, now = Date.now()): HeldInvite | null {
  try {
    const held = JSON.parse(storage.getItem(INVITE_KEY) ?? 'null') as HeldInvite | null;
    if (held && typeof held.code === 'string' && /^[2-9a-hjkmnp-z]{8}$/.test(held.code) && Number.isFinite(held.at) && now - held.at < KEEP_MS) return held;
    if (held) storage.removeItem(INVITE_KEY);
  } catch {
    /* none */
  }
  return null;
}

export function dropInvite(storage: Pick<Storage, 'removeItem'> = localStorage): void {
  try {
    storage.removeItem(INVITE_KEY);
  } catch {
    /* nothing held */
  }
  emit();
}

const heldCode = (): string | null => {
  try {
    return heldInvite()?.code ?? null;
  } catch {
    return null;
  }
};
/** The code of the invitation this browser holds, for the page to show (it changes when one is kept or dropped). */
export const useHeldInvite = (): string | null => useSyncExternalStore(subscribe, heldCode, () => null);

/**
 * `?invite=<code>` in the address: kept for when the person has signed in, and taken out of the address (so that a
 * link copied from here is not someone else's invitation). Returns the code kept, or null.
 */
export function captureInvite(
  loc: Pick<Location, 'search' | 'pathname' | 'hash'> = location,
  storage: Pick<Storage, 'setItem'> = localStorage,
  replace: (url: string) => void = (url) => history.replaceState(history.state, '', url),
  now = Date.now(),
): string | null {
  const params = new URLSearchParams(loc.search);
  const raw = params.get('invite');
  if (raw === null) return null;
  params.delete('invite');
  const rest = params.toString();
  try {
    replace(`${loc.pathname}${rest ? `?${rest}` : ''}${loc.hash}`);
  } catch {
    /* the address stays as it is */
  }
  const code = raw.trim().toLowerCase();
  if (!/^[2-9a-hjkmnp-z]{8}$/.test(code)) return null;
  try {
    storage.setItem(INVITE_KEY, JSON.stringify({ code, at: now }));
  } catch {
    return null;
  }
  emit();
  return code;
}

// ---------------------------------------------------------------- what the page says

type Lang = 'en' | 'zh';

/** "2 of 3 questions left today" — the line under the message box. */
export function quotaLine(q: QuotaStatus, lang: Lang): string {
  if (q.limit === null) return lang === 'zh' ? '你的账户不限每日提问次数。' : 'Your account has no daily question limit.';
  return lang === 'zh' ? `今日剩余 ${q.left ?? 0}/${q.limit} 次提问` : `${q.left ?? 0} of ${q.limit} questions left today`;
}

/** The short form of the rule, for the line under the message box. */
export function quotaHint(q: Pick<QuotaStatus, 'perReferral'>, lang: Lang): string {
  return lang === 'zh' ? `每邀请一位新用户注册,本月每天 +${q.perReferral} 次` : `+${q.perReferral} a day this month for each new person you invite`;
}

/** What the person has this month from their invitations. */
export function quotaMonth(q: Pick<QuotaStatus, 'base' | 'perReferral' | 'referrals'>, lang: Lang): string {
  const daily = q.base + q.referrals * q.perReferral;
  return lang === 'zh'
    ? `本月已邀请 ${q.referrals} 位新用户,本月每天可提问 ${daily} 次。`
    : `${q.referrals} new ${q.referrals === 1 ? 'person has' : 'people have'} joined through your invitation this month: you can ask ${daily} questions a day this month.`;
}

/** Said to someone signed out: what signing in gives. */
export function quotaSignedOut(lang: Lang): string {
  return lang === 'zh'
    ? `登录后每天可免费提问 ${QUOTA_RULES.base} 次;每邀请一位新用户注册紫析,本月每天多 ${QUOTA_RULES.perReferral} 次。`
    : `Signed in, you can ask ${QUOTA_RULES.base} questions a day; each new person who joins ZiXi through your invitation adds ${QUOTA_RULES.perReferral} a day for the rest of the month.`;
}

/** Said to someone who followed a friend's invitation and has not signed in yet. */
export function inviteHeldSaid(lang: Lang): string {
  return lang === 'zh'
    ? `好友邀请你使用紫析。登录或注册后即可接受邀请,每天可免费提问 ${QUOTA_RULES.base} 次。`
    : `A friend invited you to ZiXi. Sign in or create an account to accept: you can ask ${QUOTA_RULES.base} questions a day.`;
}

/** The fine print of invitations. */
export function inviteTerms(lang: Lang): string {
  return lang === 'zh'
    ? '只有注册不满 7 天的新账户可以接受邀请,每个账户只能接受一次,不能邀请自己。次数按北京时间计算:每天 0 点恢复,每月 1 日起重新累计邀请。'
    : 'Only accounts made in the last 7 days can accept an invitation, each account only once, and not its own. Days and months are Beijing time: questions start again at midnight, and invitations count from the 1st of each month.';
}

/** What an invitation gives besides, while the New Year campaign is on: reading credits, once for each new person. */
export function newYearTerms(perReferral: number, lang: Lang): string {
  return lang === 'zh'
    ? `新年活动期间，每位受邀的新朋友另给你 ${perReferral} 次深度解读，可以留到下个月。只计活动开始后的邀请；活动结束后不再新增，已有的次数保留。`
    : `During the New Year campaign, each new person also gives you ${perReferral} in-depth reading credits, which carry over from month to month. Only invitations accepted after the campaign began count; when it ends, no more are added and the ones you have stay.`;
}

/** The rule, said every time it matters. */
export function quotaRule(q: Pick<QuotaStatus, 'base' | 'perReferral'>, lang: Lang): string {
  return lang === 'zh'
    ? `每天可免费提问 ${q.base} 次;每邀请一位新用户注册紫析,本月每天多 ${q.perReferral} 次。`
    : `You can ask ${q.base} questions a day. Each new person who joins ZiXi through your invitation adds ${q.perReferral} a day for the rest of this month.`;
}

/** Said when today's questions are used up: what happened, when it starts again, how to have more. */
export function quotaSpent(q: Pick<QuotaStatus, 'limit' | 'perReferral'> | null, lang: Lang): string {
  const limit = q?.limit ?? QUOTA_RULES.base;
  const per = q?.perReferral ?? QUOTA_RULES.perReferral;
  return lang === 'zh'
    ? `今天的 ${limit} 次提问已用完,北京时间明天 0 点恢复。每邀请一位新用户注册紫析,本月每天多 ${per} 次提问:在「我」→「邀请好友」复制你的邀请链接。`
    : `You have used today's ${limit} questions; they start again at midnight Beijing time. Each new person who joins ZiXi through your invitation adds ${per} questions a day for the rest of this month: copy your link under You → Invite friends.`;
}

/** The same, beside the button that opens the invitation link. */
export function quotaSpentShort(q: Pick<QuotaStatus, 'limit' | 'perReferral'>, lang: Lang): string {
  return lang === 'zh'
    ? `今天的 ${q.limit ?? QUOTA_RULES.base} 次提问已用完,北京时间明天 0 点恢复。每邀请一位新用户注册紫析,本月每天多 ${q.perReferral} 次。`
    : `Today's ${q.limit ?? QUOTA_RULES.base} questions are used up; they start again at midnight Beijing time. Each new person you invite adds ${q.perReferral} a day this month.`;
}

/** What became of an invitation the person followed, once the site was told. */
export function claimSaid(result: string, lang: Lang): string | null {
  const zh = lang === 'zh';
  switch (result) {
    case 'ok':
      return zh ? '已接受好友的邀请。欢迎来到紫析!' : 'Invitation accepted. Welcome to ZiXi!';
    case 'not_new':
      return zh ? '邀请只对新注册的账户有效,这个账户已经注册超过 7 天。' : 'Invitations are for new accounts; this one was made more than 7 days ago.';
    case 'already':
      return zh ? '这个账户已经接受过一次邀请。' : 'This account has already accepted an invitation.';
    case 'self':
      return zh ? '这是你自己的邀请链接:发给还没有注册紫析的朋友吧。' : 'That is your own invitation link: send it to friends who have not joined ZiXi yet.';
    case 'unknown_code':
      return zh ? '这个邀请链接无效。' : 'That invitation link is not valid.';
    default:
      return null;
  }
}
