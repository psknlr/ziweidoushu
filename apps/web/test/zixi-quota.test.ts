/**
 * Questions a day and invitations, as the page shows them: what it keeps of the site's word, the invitation that
 * arrived in the address, and what it says to the person. The rules themselves are the site's (cloud/zixi/test).
 */
import { beforeEach, describe, expect, test } from 'vitest';
import {
  QUOTA_RULES,
  captureInvite,
  claimSaid,
  dropInvite,
  getQuota,
  heldInvite,
  inviteLink,
  noteQuota,
  noteQuotaHeaders,
  quotaLine,
  quotaRule,
  quotaSpent,
  quotaSpentShort,
  resetQuota,
} from '../src/lib/zixi-quota.js';

function memory() {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (k: string) => items.get(k) ?? null,
    setItem: (k: string, v: string) => void items.set(k, v),
    removeItem: (k: string) => void items.delete(k),
  };
}

beforeEach(() => resetQuota());

describe("what the page keeps of the site's word", () => {
  test('the published rules until the site has said anything', () => {
    expect(getQuota()).toBeNull();
    expect(QUOTA_RULES).toEqual({ base: 3, perReferral: 2 });
  });

  test("the site's answer is kept; what does not look like a count is ignored", () => {
    noteQuota({ used: 2, limit: 7, left: 5, base: 3, perReferral: 2, referrals: 2, resetsAt: 123, invite: 'abcd2345', extra: 'x' });
    expect(getQuota()).toEqual({ used: 2, limit: 7, left: 5, base: 3, perReferral: 2, referrals: 2, resetsAt: 123, invite: 'abcd2345' });
    noteQuota({ used: 'many' });
    noteQuota(null);
    noteQuota('3');
    expect(getQuota()?.used).toBe(2);
  });

  test('left is worked out when not given, and never below nothing', () => {
    noteQuota({ used: 4, limit: 3 });
    expect(getQuota()).toMatchObject({ left: 0, base: 3, perReferral: 2, referrals: 0, invite: null });
  });

  test('a person without a limit (a super VIP) has no number left', () => {
    noteQuota({ used: 40, limit: null, left: null });
    expect(getQuota()).toMatchObject({ limit: null, left: null });
    expect(quotaLine(getQuota()!, 'en')).toBe('Your account has no daily question limit.');
  });

  test("an answer's headers update the day and keep the invitation code already known", () => {
    noteQuota({ used: 0, limit: 3, left: 3, invite: 'abcd2345', resetsAt: 99 });
    noteQuotaHeaders(new Headers({ 'X-Zixi-Limit': '5', 'X-Zixi-Used': '1', 'X-Zixi-Left': '4', 'X-Zixi-Referrals': '1' }));
    expect(getQuota()).toMatchObject({ used: 1, limit: 5, left: 4, referrals: 1, invite: 'abcd2345', resetsAt: 99 });
    noteQuotaHeaders(new Headers({ 'X-Zixi-Limit': 'none', 'X-Zixi-Used': '9' }));
    expect(getQuota()).toMatchObject({ used: 9, limit: null, left: null });
  });

  test('an answer without the headers (an older site, an error page) changes nothing', () => {
    noteQuota({ used: 1, limit: 3, left: 2 });
    noteQuotaHeaders(new Headers({ 'Content-Type': 'text/event-stream' }));
    noteQuotaHeaders(new Headers({ 'X-Zixi-Limit': 'lots', 'X-Zixi-Used': '1' }));
    expect(getQuota()).toMatchObject({ used: 1, left: 2 });
  });

  test('an invitation code that is not one of the site is not kept', () => {
    noteQuota({ used: 0, limit: 3, invite: 'ABCD<b>1' });
    expect(getQuota()?.invite).toBeNull();
  });
});

describe('an invitation that arrived in the address', () => {
  test('?invite= is kept and taken out of the address, other parts of the address stay', () => {
    const storage = memory();
    const replaced: string[] = [];
    const code = captureInvite({ search: '?a=1&invite=ABCD2345&b=2', pathname: '/', hash: '#chat' }, storage, (u) => replaced.push(u), 1000);
    expect(code).toBe('abcd2345');
    expect(replaced).toEqual(['/?a=1&b=2#chat']);
    expect(heldInvite(storage, 2000)).toEqual({ code: 'abcd2345', at: 1000 });
  });

  test('an address without an invitation is left alone', () => {
    const storage = memory();
    const replaced: string[] = [];
    expect(captureInvite({ search: '?a=1', pathname: '/', hash: '' }, storage, (u) => replaced.push(u))).toBeNull();
    expect(replaced).toEqual([]);
    expect(storage.items.size).toBe(0);
  });

  test('a code that cannot be one is taken out of the address but not kept', () => {
    const storage = memory();
    const replaced: string[] = [];
    expect(captureInvite({ search: '?invite=<script>', pathname: '/x', hash: '' }, storage, (u) => replaced.push(u))).toBeNull();
    expect(replaced).toEqual(['/x']);
    expect(storage.items.size).toBe(0);
  });

  test('the latest link followed wins; an invitation not taken up within 30 days is forgotten', () => {
    const storage = memory();
    captureInvite({ search: '?invite=abcd2345', pathname: '/', hash: '' }, storage, () => {}, 0);
    captureInvite({ search: '?invite=wxyz6789', pathname: '/', hash: '' }, storage, () => {}, 10);
    expect(heldInvite(storage, 20)?.code).toBe('wxyz6789');
    expect(heldInvite(storage, 10 + 30 * 86_400_000)).toBeNull();
    expect(storage.items.size).toBe(0);
  });

  test('dropping it, or a damaged entry, leaves nothing held', () => {
    const storage = memory();
    storage.setItem('zixi.invite.v1', '{not json');
    expect(heldInvite(storage)).toBeNull();
    captureInvite({ search: '?invite=abcd2345', pathname: '/', hash: '' }, storage, () => {}, Date.now());
    dropInvite(storage);
    expect(heldInvite(storage)).toBeNull();
  });

  test("the person's own link is on this site", () => {
    expect(inviteLink('abcd2345', 'https://zixi.impf.ai')).toBe('https://zixi.impf.ai/?invite=abcd2345');
  });
});

describe('what the page says', () => {
  const day = { used: 1, limit: 3, left: 2, base: 3, perReferral: 2, referrals: 0, resetsAt: null, invite: null };

  test('how many questions are left today', () => {
    expect(quotaLine(day, 'zh')).toBe('今日剩余 2/3 次提问');
    expect(quotaLine(day, 'en')).toBe('2 of 3 questions left today');
  });

  test('the rule, with the numbers the site gave', () => {
    expect(quotaRule(day, 'zh')).toBe('每天可免费提问 3 次;每邀请一位新用户注册紫析,本月每天多 2 次。');
    expect(quotaRule({ base: 5, perReferral: 1 }, 'en')).toMatch(/ask 5 questions a day.*adds 1 a day for the rest of this month/);
  });

  test('used up: what happened, when it starts again, and how to have more', () => {
    expect(quotaSpent({ limit: 5, perReferral: 2 }, 'zh')).toBe('今天的 5 次提问已用完,北京时间明天 0 点恢复。每邀请一位新用户注册紫析,本月每天多 2 次提问:在「我」→「邀请好友」复制你的邀请链接。');
    expect(quotaSpent(null, 'en')).toMatch(/today's 3 questions.*midnight Beijing time.*adds 2 questions a day.*You → Invite friends/);
    // beside the button that opens the link, the way there need not be said
    expect(quotaSpentShort({ limit: 3, perReferral: 2 }, 'zh')).toBe('今天的 3 次提问已用完,北京时间明天 0 点恢复。每邀请一位新用户注册紫析,本月每天多 2 次。');
  });

  test("what became of an invitation, in each case the site gives; nothing for what it does not", () => {
    for (const r of ['ok', 'not_new', 'already', 'self', 'unknown_code']) {
      expect(claimSaid(r, 'zh')).toBeTruthy();
      expect(claimSaid(r, 'en')).toBeTruthy();
    }
    expect(claimSaid('ok', 'zh')).toMatch(/已接受好友的邀请/);
    expect(claimSaid('code', 'en')).toBeNull();
  });
});
