/**
 * Tarot engine tests: the 78-card deck as data (order, names, bilingual text, tone guards),
 * the spreads, the seeded draw, the table and a hand pick from it, the daily seed, stored draws, and the
 * plain-text helpers.
 */
import { describe, expect, test } from 'vitest';
import {
  cardOfTheDay, dailySeed, describeDraw, drawSpread, drawSummary, ELEMENT_NAMES, getCard, getSpread, isTarotPicks, RANK_NAMES,
  restoreDraw, SUIT_ELEMENT, SUIT_NAMES, TAROT_DECK, TAROT_SPREADS, TAROT_TABLE, tarotRng, tarotRules, tarotTable,
  type StoredDraw, type TarotCard, type TarotDraw, type TarotRank, type TarotSpread, type TarotSuit, type TarotText,
} from '@ziwei/core';

const SUITS = Object.keys(SUIT_NAMES) as TarotSuit[];
const RANKS = Object.keys(RANK_NAMES) as TarotRank[];
const SPREAD_IDS = TAROT_SPREADS.map((s) => s.id);
const ids = (draw: TarotDraw) => draw.cards.map((c) => c.card.id);
const sum = (counts: Record<string, number>) => Object.values(counts).reduce((a, b) => a + b, 0);

/** Every sentence-level text of a card: both meanings and the prompt. */
const proseOf = (card: TarotCard): TarotText[] => [card.meaning.upright, card.meaning.reversed, card.prompt];

describe('tarot deck', () => {
  test('78 cards with unique ids', () => {
    expect(TAROT_DECK).toHaveLength(78);
    expect(new Set(TAROT_DECK.map((c) => c.id)).size).toBe(78);
    expect(new Set(TAROT_DECK.map((c) => c.name.en)).size).toBe(78);
    expect(new Set(TAROT_DECK.map((c) => c.name.zh)).size).toBe(78);
  });

  test('22 major arcana numbered 0–21 in Rider–Waite–Smith order', () => {
    const majors = TAROT_DECK.filter((c) => c.arcana === 'major');
    expect(majors).toHaveLength(22);
    expect(TAROT_DECK.slice(0, 22)).toEqual(majors);
    majors.forEach((card, i) => {
      expect(card.number).toBe(i);
      expect(card.id).toMatch(new RegExp(`^major-${String(i).padStart(2, '0')}-[a-z]+(-[a-z]+)*$`));
      expect(card.suit).toBeNull();
      expect(card.rank).toBeNull();
      expect(card.element).toBeNull();
    });
    expect(majors[0]).toMatchObject({ id: 'major-00-fool', name: { en: 'The Fool', zh: '愚者' } });
    expect(majors[21]).toMatchObject({ id: 'major-21-world', name: { en: 'The World', zh: '世界' } });
    expect(majors[8]!.name).toEqual({ en: 'Strength', zh: '力量' });
    expect(majors[11]!.name).toEqual({ en: 'Justice', zh: '正义' });
    expect(majors.map((c) => c.name.zh)).toEqual([
      '愚者', '魔术师', '女祭司', '皇后', '皇帝', '教皇', '恋人', '战车', '力量', '隐士', '命运之轮',
      '正义', '倒吊人', '死神', '节制', '恶魔', '高塔', '星星', '月亮', '太阳', '审判', '世界',
    ]);
  });

  test('14 cards per suit in rank order with the suit element', () => {
    expect(SUITS).toEqual(['wands', 'cups', 'swords', 'pentacles']);
    expect(RANKS).toEqual([
      'ace', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'page', 'knight', 'queen', 'king',
    ]);
    expect(SUIT_ELEMENT).toEqual({ wands: 'fire', cups: 'water', swords: 'air', pentacles: 'earth' });
    SUITS.forEach((suit, s) => {
      const cards = TAROT_DECK.slice(22 + 14 * s, 22 + 14 * (s + 1));
      expect(cards).toEqual(TAROT_DECK.filter((c) => c.suit === suit));
      expect(cards).toHaveLength(14);
      cards.forEach((card, i) => {
        const rank = RANKS[i]!;
        expect(card).toMatchObject({
          id: `${suit}-${rank}`,
          arcana: 'minor',
          number: i + 1,
          suit,
          rank,
          element: SUIT_ELEMENT[suit],
          name: {
            en: `${RANK_NAMES[rank].en} of ${SUIT_NAMES[suit].en}`,
            zh: `${SUIT_NAMES[suit].zh}${RANK_NAMES[rank].zh}`,
          },
        });
      });
    });
    expect(getCard('wands-ace')!.name).toEqual({ en: 'Ace of Wands', zh: '权杖王牌' });
    expect(getCard('cups-three')!.name).toEqual({ en: 'Three of Cups', zh: '圣杯三' });
    expect(getCard('swords-knight')!.name).toEqual({ en: 'Knight of Swords', zh: '宝剑骑士' });
    expect(getCard('pentacles-queen')!.name).toEqual({ en: 'Queen of Pentacles', zh: '星币王后' });
    expect(getCard('pentacles-king')).toBe(TAROT_DECK[77]);
    expect(getCard('pentacles-king')!.number).toBe(14);
  });

  test('name tables are bilingual', () => {
    expect(SUIT_NAMES.wands).toEqual({ en: 'Wands', zh: '权杖' });
    expect(SUIT_NAMES.pentacles).toEqual({ en: 'Pentacles', zh: '星币' });
    expect(RANK_NAMES.ace.zh).toBe('王牌');
    expect(RANK_NAMES.page.zh).toBe('侍从');
    expect(ELEMENT_NAMES).toEqual({
      fire: { en: 'Fire', zh: '火' },
      water: { en: 'Water', zh: '水' },
      air: { en: 'Air', zh: '风' },
      earth: { en: 'Earth', zh: '土' },
    });
  });

  test('getCard finds every card and nothing else', () => {
    for (const card of TAROT_DECK) expect(getCard(card.id)).toBe(card);
    expect(getCard('major-22-nothing')).toBeUndefined();
    expect(getCard('')).toBeUndefined();
  });

  test('every card has a name, keywords, meanings and a prompt in both languages', () => {
    for (const card of TAROT_DECK) {
      for (const text of [card.name, ...proseOf(card)]) {
        expect(text.en.trim(), card.id).not.toBe('');
        expect(text.zh.trim(), card.id).not.toBe('');
      }
      for (const keywords of [card.upright, card.reversed]) {
        expect(keywords.en.length, card.id).toBeGreaterThanOrEqual(3);
        expect(keywords.en.length, card.id).toBeLessThanOrEqual(4);
        expect(keywords.zh.length, card.id).toBe(keywords.en.length);
        for (const word of [...keywords.en, ...keywords.zh]) expect(word.trim(), card.id).not.toBe('');
        expect(new Set(keywords.en).size, card.id).toBe(keywords.en.length);
        expect(new Set(keywords.zh).size, card.id).toBe(keywords.zh.length);
      }
    }
  });

  test('no meaning or prompt uses predictive wording', () => {
    const forbidden = /\bwill die\b|\bdeath of\b|\byou will\b|必将|注定|一定会/;
    for (const card of TAROT_DECK) {
      for (const text of proseOf(card)) {
        expect(text.en, card.id).not.toMatch(forbidden);
        expect(text.zh, card.id).not.toMatch(forbidden);
      }
    }
  });

  test('texts keep to the house style', () => {
    for (const card of TAROT_DECK) {
      for (const text of proseOf(card)) {
        // no em or en dashes; each language in its own script and punctuation
        expect(text.en + text.zh, card.id).not.toMatch(/[—–]/);
        expect(text.en, card.id).not.toMatch(/[　-〿一-鿿＀-￯]/);
        expect(text.zh, card.id).toMatch(/[一-鿿]/);
        expect(text.zh, card.id).not.toMatch(/[A-Za-z,.;:?!()]/);
      }
      for (const meaning of [card.meaning.upright, card.meaning.reversed]) {
        // one or two sentences, each under about 30 words
        expect(meaning.en, card.id).toMatch(/\.$/);
        expect(meaning.zh, card.id).toMatch(/。$/);
        const sentences = meaning.en.split(/(?<=[.;])\s+/);
        expect(sentences.length, card.id).toBeLessThanOrEqual(2);
        for (const sentence of sentences) expect(sentence.split(/\s+/).length, card.id).toBeLessThanOrEqual(30);
        expect(meaning.zh.split('。').length - 1, card.id).toBeLessThanOrEqual(2);
      }
      // the prompt is one open question
      expect(card.prompt.en, card.id).toMatch(/\?$/);
      expect(card.prompt.zh, card.id).toMatch(/？$/);
    }
  });

  test('the hard cards read as themes, not threats', () => {
    const alarming = /\b(die|dies|dying|killed?|doom(ed)?|disaster|catastrophe|ruin(ed)?|curse[ds]?|fatal|illness|disease)\b|死亡|灾难|厄运|毁灭|疾病|诅咒/;
    for (const id of ['major-13-death', 'major-15-devil', 'major-16-tower', 'swords-ten']) {
      const card = getCard(id)!;
      const texts = [...proseOf(card), { en: [...card.upright.en, ...card.reversed.en].join(' '), zh: [...card.upright.zh, ...card.reversed.zh].join(' ') }];
      for (const text of texts) {
        expect(text.en, id).not.toMatch(alarming);
        expect(text.zh, id).not.toMatch(alarming);
      }
    }
    expect(getCard('major-13-death')!.meaning.upright.en).toMatch(/change/);
    expect(getCard('major-16-tower')!.meaning.upright.en).toMatch(/change/);
    expect(getCard('major-15-devil')!.meaning.upright.en).toMatch(/attachment/);
    expect(getCard('swords-ten')!.meaning.upright.en).toMatch(/exhaustion/);
  });
});

describe('tarot spreads', () => {
  test('seven spreads with 1, 3, 5, 5, 6, 7 and 10 positions', () => {
    expect(SPREAD_IDS).toEqual(['single', 'three', 'choice', 'cross', 'relationship', 'horseshoe', 'celtic']);
    expect(TAROT_SPREADS.map((s) => s.positions.length)).toEqual([1, 3, 5, 5, 6, 7, 10]);
  });

  test('the relationship spread speaks of the other person only as seen from this side', () => {
    const them = getSpread('relationship')!.positions.find((p) => p.id === 'them')!;
    expect(them.about.en).toMatch(/from your side/);
    expect(them.about.zh).toMatch(/从你这一侧/);
    expect(getSpread('horseshoe')!.positions.map((p) => p.id)).toEqual(['behind', 'present', 'unseen', 'obstacle', 'surroundings', 'approach', 'heading']);
  });

  test('position ids are unique within a spread and everything is bilingual', () => {
    for (const spread of TAROT_SPREADS) {
      expect(new Set(spread.positions.map((p) => p.id)).size, spread.id).toBe(spread.positions.length);
      for (const text of [spread.name, spread.about, ...spread.positions.flatMap((p) => [p.name, p.about])]) {
        expect(text.en.trim(), spread.id).not.toBe('');
        expect(text.zh.trim(), spread.id).not.toBe('');
        expect(text.en + text.zh, spread.id).not.toMatch(/[—–]/);
      }
    }
  });

  test('no position is labelled as the future or a final outcome', () => {
    for (const spread of TAROT_SPREADS) {
      for (const position of spread.positions) {
        expect(position.name.en, `${spread.id}/${position.id}`).not.toMatch(/\bfuture\b|\bfinal\b/i);
        expect(position.name.zh, `${spread.id}/${position.id}`).not.toMatch(/未来|结局|最终/);
      }
    }
    expect(getSpread('single')!.name).toEqual({ en: "Today's card", zh: '今日一牌' });
    expect(getSpread('three')!.positions.map((p) => p.name.zh)).toEqual(['形势', '行动', '留意的走向']);
    expect(getSpread('celtic')!.positions.map((p) => p.id)).toContain('hopes-fears');
  });

  test('getSpread', () => {
    for (const spread of TAROT_SPREADS) expect(getSpread(spread.id)).toBe(spread);
    expect(getSpread('pyramid')).toBeUndefined();
  });
});

describe('seeded draw', () => {
  test('tarotRng is Mulberry32: deterministic, in [0, 1), seed read as unsigned 32-bit', () => {
    expect(tarotRng(1)()).toBe(0.6270739405881613);
    const a = tarotRng(123456);
    const b = tarotRng(123456);
    for (let i = 0; i < 500; i++) {
      const value = a();
      expect(value).toBe(b());
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
    expect(tarotRng(-1)()).toBe(tarotRng(0xffffffff)());
    expect(tarotRng(7 + 2 ** 32)()).toBe(tarotRng(7)());
  });

  test('the same seed gives the same draw, another seed a different one', () => {
    for (const id of SPREAD_IDS) {
      const draw = drawSpread(id, 20261206);
      expect(drawSpread(id, 20261206)).toEqual(draw);
      expect(draw).toMatchObject({ spread: id, seed: 20261206, reversals: true });
      expect(draw.cards.map((c) => c.position)).toEqual(getSpread(id)!.positions);
    }
    expect(ids(drawSpread('celtic', 1))).not.toEqual(ids(drawSpread('celtic', 2)));
    expect(ids(drawSpread('three', 1))).not.toEqual(ids(drawSpread('three', 2)));
  });

  test('a stored seed keeps meaning the same cards (pinned)', () => {
    const draw = drawSpread('three', 42);
    expect(draw.cards.map((c) => `${c.card.id}${c.reversed ? ':R' : ''}`)).toEqual([
      'pentacles-queen', 'wands-nine:R', 'major-13-death',
    ]);
  });

  test('no card appears twice within a draw', () => {
    for (const id of SPREAD_IDS) {
      for (let seed = 0; seed < 300; seed++) {
        const drawn = ids(drawSpread(id, seed));
        expect(new Set(drawn).size, `${id}/${seed}`).toBe(drawn.length);
      }
    }
  });

  test('reversals: false gives the same cards, all upright', () => {
    let reversedSeen = 0;
    for (let seed = 0; seed < 100; seed++) {
      const withReversals = drawSpread('celtic', seed);
      const upright = drawSpread('celtic', seed, { reversals: false });
      expect(upright.reversals).toBe(false);
      expect(upright.cards.every((c) => !c.reversed)).toBe(true);
      expect(ids(upright)).toEqual(ids(withReversals));
      reversedSeen += withReversals.cards.filter((c) => c.reversed).length;
    }
    expect(reversedSeen).toBeGreaterThan(0);
    expect(drawSpread('three', 5, {}).reversals).toBe(true);
  });

  test('over 2,000 seeds every card turns up and about half are reversed', () => {
    const seen = new Set<string>();
    let reversed = 0;
    const seeds = 2000;
    for (let seed = 0; seed < seeds; seed++) {
      const [drawn] = drawSpread('single', seed).cards;
      seen.add(drawn!.card.id);
      if (drawn!.reversed) reversed += 1;
    }
    expect(seen.size).toBe(78);
    expect(reversed / seeds).toBeGreaterThan(0.45);
    expect(reversed / seeds).toBeLessThan(0.55);
  });

  test('an unknown spread id throws RangeError', () => {
    expect(() => drawSpread('pyramid' as TarotSpread['id'], 1)).toThrow(RangeError);
    expect(() => restoreDraw({ spread: '' as TarotSpread['id'], seed: 1, reversals: true })).toThrow(RangeError);
  });
});

describe('the table and a hand pick', () => {
  const face = (c: { card: TarotCard; reversed: boolean }) => `${c.card.id}${c.reversed ? ':R' : ''}`;

  test('35 different cards, the same for a seed, each lying one way', () => {
    expect(TAROT_TABLE).toBe(35);
    for (let seed = 0; seed < 200; seed++) {
      const table = tarotTable(seed);
      expect(table).toHaveLength(35);
      expect(new Set(table.map((c) => c.card.id)).size, String(seed)).toBe(35);
      expect(tarotTable(seed)).toEqual(table);
      const upright = tarotTable(seed, { reversals: false });
      expect(upright.map((c) => c.card.id)).toEqual(table.map((c) => c.card.id));
      expect(upright.every((c) => !c.reversed)).toBe(true);
    }
    expect(tarotTable(42).slice(0, 5).map(face)).toEqual(['pentacles-queen', 'wands-nine:R', 'major-13-death', 'swords-king:R', 'major-04-emperor']);
  });

  test('over many shuffles every card reaches the table and about half lie reversed', () => {
    const seen = new Set<string>();
    let reversed = 0;
    const seeds = 300;
    for (let seed = 0; seed < seeds; seed++) {
      for (const c of tarotTable(seed)) {
        seen.add(c.card.id);
        if (c.reversed) reversed += 1;
      }
    }
    expect(seen.size).toBe(78);
    expect(reversed / (seeds * 35)).toBeGreaterThan(0.47);
    expect(reversed / (seeds * 35)).toBeLessThan(0.53);
  });

  test('a quick draw is the first cards of the table, so draws stored before the table existed are unchanged', () => {
    for (const id of SPREAD_IDS) {
      for (const seed of [0, 1, 42, 20261206, 0xffffffff]) {
        const draw = drawSpread(id, seed);
        expect(draw.picks).toBeUndefined();
        expect(draw.cards.map(face)).toEqual(tarotTable(seed).slice(0, draw.cards.length).map(face));
        const first = draw.cards.map((_, i) => i);
        expect(drawSpread(id, seed, { picks: first }).cards).toEqual(draw.cards);
      }
    }
  });

  test('a hand pick takes the card lying at each place picked, the way it lies there', () => {
    const table = tarotTable(42);
    const draw = drawSpread('three', 42, { picks: [34, 7, 20] });
    expect(draw.picks).toEqual([34, 7, 20]);
    expect(draw.cards.map(face)).toEqual([table[34]!, table[7]!, table[20]!].map(face));
    expect(draw.cards.map(face)).toEqual(['major-10-wheel-of-fortune:R', 'major-15-devil:R', 'pentacles-six']);
    expect(draw.cards.map((c) => c.position)).toEqual(getSpread('three')!.positions);
    // the order of the picks is the order of the positions
    expect(drawSpread('three', 42, { picks: [20, 7, 34] }).cards.map(face)).toEqual([table[20]!, table[7]!, table[34]!].map(face));
    // without reversed cards: the same cards, upright
    const upright = drawSpread('three', 42, { picks: [34, 7, 20], reversals: false });
    expect(upright.cards.map((c) => c.card.id)).toEqual(draw.cards.map((c) => c.card.id));
    expect(upright.cards.every((c) => !c.reversed)).toBe(true);
  });

  test('the picks handed in are copied, and no card can be taken twice', () => {
    const picks = [3, 9, 27];
    const draw = drawSpread('three', 7, { picks });
    picks[0] = 30;
    expect(draw.picks).toEqual([3, 9, 27]);
    for (let seed = 0; seed < 50; seed++) {
      const all = Array.from({ length: 10 }, (_, i) => (i * 3 + seed) % 35);
      const drawn = drawSpread('celtic', seed, { picks: all });
      expect(new Set(ids(drawn)).size).toBe(10);
    }
  });

  test('picks that do not fit the spread are refused', () => {
    expect(isTarotPicks([0, 1, 2], 3)).toBe(true);
    expect(isTarotPicks([34, 0, 17], 3)).toBe(true);
    expect(isTarotPicks([], 0)).toBe(true);
    for (const bad of [[0, 1], [0, 1, 2, 3], [0, 0, 1], [0, 1, 35], [-1, 1, 2], [0.5, 1, 2], [0, 1, Number.NaN], ['0', 1, 2], null, undefined, '012', { length: 3 }]) {
      expect(isTarotPicks(bad, 3), JSON.stringify(bad)).toBe(false);
      if (Array.isArray(bad)) expect(() => drawSpread('three', 1, { picks: bad as number[] }), JSON.stringify(bad)).toThrow(RangeError);
    }
    expect(() => drawSpread('single', 1, { picks: [] })).toThrow(RangeError);
    expect(() => drawSpread('pyramid' as TarotSpread['id'], 1, { picks: [0] })).toThrow(RangeError);
  });
});

describe('daily seed and card of the day', () => {
  test('stable for a date, different for the next date and for another salt', () => {
    const seed = dailySeed('2026-12-06');
    expect(seed).toBe(dailySeed('2026-12-06'));
    expect(seed).toBe(dailySeed('2026-12-06', ''));
    expect(seed).not.toBe(dailySeed('2026-12-07'));
    expect(seed).not.toBe(dailySeed('2026-12-06', 'someone'));
    expect(dailySeed('2026-12-06', 'someone')).toBe(dailySeed('2026-12-06', 'someone'));
    expect(dailySeed('2026-12-06', 'someone')).not.toBe(dailySeed('2026-12-06', 'someone else'));
    expect(dailySeed('2026-12-06', '小明')).not.toBe(dailySeed('2026-12-06', '小红'));
  });

  test('is FNV-1a 32-bit of `${date}|${salt}`', () => {
    expect(dailySeed('2026-12-06')).toBe(2827536286);
    expect(dailySeed('2026-12-06', 'me')).toBe(1414163588);
    for (const seed of [dailySeed('1999-01-01'), dailySeed('2026-12-06', 'x'), dailySeed('', '')]) {
      expect(Number.isInteger(seed)).toBe(true);
      expect(seed).toBeGreaterThanOrEqual(0);
      expect(seed).toBeLessThanOrEqual(0xffffffff);
    }
  });

  test('cardOfTheDay is the single spread drawn with the daily seed', () => {
    const today = cardOfTheDay('2026-12-06', 'someone');
    expect(today).toEqual(drawSpread('single', dailySeed('2026-12-06', 'someone')).cards[0]);
    expect(cardOfTheDay('2026-12-06', 'someone')).toEqual(today);
    expect(today.position).toBe(getSpread('single')!.positions[0]);
    const upright = cardOfTheDay('2026-12-06', 'someone', { reversals: false });
    expect(upright.card).toBe(today.card);
    expect(upright.reversed).toBe(false);
  });

  test('with a pick, the card of the day is the one taken from that place on the day’s table', () => {
    const table = tarotTable(dailySeed('2026-12-06', 'someone'));
    expect(cardOfTheDay('2026-12-06', 'someone', { pick: 0 })).toEqual(cardOfTheDay('2026-12-06', 'someone'));
    for (const pick of [0, 12, 34]) {
      const drawn = cardOfTheDay('2026-12-06', 'someone', { pick });
      expect(drawn.card).toBe(table[pick]!.card);
      expect(drawn.reversed).toBe(table[pick]!.reversed);
      expect(drawn.position).toBe(getSpread('single')!.positions[0]);
      expect(cardOfTheDay('2026-12-06', 'someone', { pick, reversals: false })).toMatchObject({ card: drawn.card, reversed: false });
    }
    expect(cardOfTheDay('2026-12-06', 'someone', { pick: 12 }).card.id).toBe('wands-ten');
    expect(() => cardOfTheDay('2026-12-06', 'someone', { pick: 35 })).toThrow(RangeError);
    expect(() => cardOfTheDay('2026-12-06', 'someone', { pick: -1 })).toThrow(RangeError);
  });

  test('a year of consecutive days moves through most of the deck', () => {
    const seen = new Set<string>();
    const day = new Date(Date.UTC(2026, 0, 1));
    for (let i = 0; i < 365; i++) {
      seen.add(cardOfTheDay(day.toISOString().slice(0, 10)).card.id);
      day.setUTCDate(day.getUTCDate() + 1);
    }
    expect(seen.size).toBeGreaterThan(60);
  });
});

describe('stored draws', () => {
  test('restoreDraw gives back the original cards, also after a JSON round trip', () => {
    for (const id of SPREAD_IDS) {
      for (const reversals of [true, false]) {
        const original = drawSpread(id, 987654321, { reversals });
        const stored: StoredDraw = {
          spread: original.spread,
          seed: original.seed,
          reversals: original.reversals,
          at: '2026-12-06T09:30:00.000Z',
          question: 'What deserves my attention this week?',
        };
        const restored = restoreDraw(JSON.parse(JSON.stringify(stored)) as StoredDraw);
        expect(restored).toEqual(original);
      }
    }
  });

  test('a hand-picked draw is restored from its seed and picks, also after a JSON round trip', () => {
    for (const id of SPREAD_IDS) {
      const count = getSpread(id)!.positions.length;
      const picks = Array.from({ length: count }, (_, i) => 34 - i * 3);
      for (const reversals of [true, false]) {
        const original = drawSpread(id, 987654321, { reversals, picks });
        const stored: StoredDraw = { spread: original.spread, seed: original.seed, reversals: original.reversals, picks: original.picks!, at: '2026-12-06T09:30:00.000Z', question: '' };
        const restored = restoreDraw(JSON.parse(JSON.stringify(stored)) as StoredDraw);
        expect(restored).toEqual(original);
        expect(restored.picks).toEqual(picks);
      }
      // the same seed without the picks is another draw: the picks are part of what was drawn
      expect(ids(restoreDraw({ spread: id, seed: 987654321, reversals: true }))).not.toEqual(ids(restoreDraw({ spread: id, seed: 987654321, reversals: true, picks })));
    }
    expect(() => restoreDraw({ spread: 'three', seed: 1, reversals: true, picks: [1, 1, 2] })).toThrow(RangeError);
  });

  test('the stored seed is the unsigned 32-bit seed the generator used', () => {
    const big = drawSpread('three', 1765012345678);
    expect(big.seed).toBe(1765012345678 % 2 ** 32);
    expect(restoreDraw(big)).toEqual(big);
    expect(ids(restoreDraw(big))).toEqual(ids(drawSpread('three', 1765012345678)));
  });
});

describe('describeDraw and drawSummary', () => {
  // a Celtic Cross with both upright and reversed cards
  const draw = drawSpread('celtic', 7);

  test('the sample draw has both orientations', () => {
    expect(draw.cards.some((c) => c.reversed)).toBe(true);
    expect(draw.cards.some((c) => !c.reversed)).toBe(true);
  });

  test('one English line per position: position, card, orientation, keywords, meaning', () => {
    const lines = describeDraw(draw, 'en').split('\n');
    expect(lines).toHaveLength(10);
    draw.cards.forEach(({ position, card, reversed }, i) => {
      const line = lines[i]!;
      expect(line.startsWith(`${i + 1}. ${position.name.en}: ${card.name.en} `)).toBe(true);
      expect(line).toContain(reversed ? '(reversed)' : '(upright)');
      expect(line).not.toContain(reversed ? '(upright)' : '(reversed)');
      for (const keyword of (reversed ? card.reversed : card.upright).en) expect(line).toContain(keyword);
      expect(line).toContain((reversed ? card.meaning.reversed : card.meaning.upright).en);
      expect(line).not.toMatch(/[一-鿿]/);
    });
  });

  test('one Chinese line per position, marked 正位 or 逆位', () => {
    const lines = describeDraw(draw, 'zh').split('\n');
    expect(lines).toHaveLength(10);
    draw.cards.forEach(({ position, card, reversed }, i) => {
      const line = lines[i]!;
      expect(line.startsWith(`${i + 1}. ${position.name.zh}：${card.name.zh}`)).toBe(true);
      expect(line).toContain(reversed ? '（逆位）' : '（正位）');
      expect(line).not.toContain(reversed ? '正位' : '（逆位）');
      for (const keyword of (reversed ? card.reversed : card.upright).zh) expect(line).toContain(keyword);
      expect(line).toContain((reversed ? card.meaning.reversed : card.meaning.upright).zh);
    });
  });

  test('every spread is described in both languages', () => {
    for (const spread of TAROT_SPREADS) {
      const drawn = drawSpread(spread.id, 99);
      for (const lang of ['en', 'zh'] as const) {
        const lines = describeDraw(drawn, lang).split('\n');
        expect(lines).toHaveLength(spread.positions.length);
        spread.positions.forEach((position, i) => expect(lines[i]).toContain(position.name[lang]));
      }
    }
  });

  test('drawSummary counts add up', () => {
    for (const id of SPREAD_IDS) {
      for (let seed = 0; seed < 50; seed++) {
        const drawn = drawSpread(id, seed);
        const summary = drawSummary(drawn);
        expect(summary.majors + sum(summary.suits)).toBe(drawn.cards.length);
        expect(sum(summary.elements)).toBe(sum(summary.suits));
        expect(summary.majors).toBe(drawn.cards.filter((c) => c.card.arcana === 'major').length);
        expect(summary.reversed).toBe(drawn.cards.filter((c) => c.reversed).length);
        for (const suit of SUITS) {
          expect(summary.suits[suit]).toBe(drawn.cards.filter((c) => c.card.suit === suit).length);
          expect(summary.elements[SUIT_ELEMENT[suit]]).toBe(summary.suits[suit]);
        }
        expect(drawSummary(drawSpread(id, seed, { reversals: false })).reversed).toBe(0);
      }
    }
    expect(drawSummary(draw)).toEqual({
      majors: 2,
      reversed: 3,
      suits: { wands: 2, cups: 2, swords: 4, pentacles: 0 },
      elements: { fire: 2, water: 2, air: 4, earth: 0 },
    });
  });
});

describe('tarotRules', () => {
  test('English rules: reflection, not a prediction, and the limits of a reading', () => {
    const rules = tarotRules('en');
    expect(rules).toMatch(/reflection/);
    expect(rules).toMatch(/not a prediction/);
    expect(rules).toMatch(/only the cards listed/);
    expect(rules).toMatch(/health, illness, pregnancy, death/);
    expect(rules).toMatch(/legal or financial outcomes/);
    expect(rules).toMatch(/medical, legal, financial or safety/);
    expect(rules).toMatch(/professional/);
    expect(rules).toMatch(/cultural practice for self-reflection/);
    expect(rules).not.toMatch(/[一-鿿—–]/);
  });

  test('Chinese rules say the same', () => {
    const rules = tarotRules('zh');
    expect(rules).toMatch(/反思/);
    expect(rules).toMatch(/不是预言/);
    expect(rules).toMatch(/只解读列出的牌/);
    expect(rules).toMatch(/健康、疾病、怀孕、死亡/);
    expect(rules).toMatch(/医疗、法律、财务或人身安全/);
    expect(rules).toMatch(/专业人士/);
    expect(rules).toMatch(/文化习俗/);
    expect(rules).not.toMatch(/[A-Za-z—–]/);
    expect(rules.split('\n')).toHaveLength(tarotRules('en').split('\n').length);
  });
});
