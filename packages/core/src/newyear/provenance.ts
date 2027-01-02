/**
 * Where a line comes from, in two tiers that are never mixed.
 *
 *  - `classical_canon`: words that stand in a book. It always names the book, its edition and the chapter, and the day the
 *    wording was last compared with the copy at the address given.
 *  - `folk_almanac`: what almanacs and families say, without a book to point to. It names the convention it rests on and
 *    says that it is one. No classical source is ever put beside it to make it look older.
 */
import { BOOKS, PASSAGES, type Passage } from './classics.js';
import type { Bi } from './names.js';

export type Provenance =
  | { tier: 'classical_canon'; book: Bi; edition: Bi; copy: Bi; chapter: Bi; url: string; seen: string }
  | { tier: 'folk_almanac'; convention: Bi };
export const TIER_NAME: Record<Provenance['tier'], Bi> = {
  classical_canon: { zh: '古籍原文', en: 'From a classical text' },
  folk_almanac: { zh: '民间历书说法', en: 'Folk almanac convention' },
};
export const canonOf = (p: Passage): Provenance => ({ tier: 'classical_canon', book: BOOKS[p.book].title, edition: BOOKS[p.book].by, copy: BOOKS[p.book].copy, chapter: p.chapter, url: p.url, seen: p.seen });
/** What every line on a sign rests on. */
export const ALMANAC: Provenance = {
  tier: 'folk_almanac',
  convention: {
    zh: '属相与流年地支的关系（冲、合、刑、害、破）是通行的历书算法；每个属相的文字由紫析自己写成，没有古籍出处。',
    en: 'How a sign and the year’s branch relate is the common almanac rule. The text for each sign is ZiXi’s own, and no old book is claimed for it.',
  },
};
/** Every line on which a text may call itself classical, for a check over the whole library. */
export const CANON = (): { id: string; of: Provenance }[] => PASSAGES.map((p) => ({ id: p.id, of: canonOf(p) }));
