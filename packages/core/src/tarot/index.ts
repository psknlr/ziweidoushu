/**
 * Tarot engine: the deck, the spreads, a seeded draw and plain-text descriptions.
 *
 * Deterministic and self-contained (no dependencies, no DOM, no network). A draw is fully described
 * by its spread id, seed and reversal setting, so a stored draw can always be dealt again.
 */
import {
  TAROT_DECK,
  type TarotCard, type TarotElement, type TarotSuit, type TarotText,
} from './deck.js';

export * from './deck.js';

export interface TarotPosition {
  id: string;
  name: TarotText;
  about: TarotText;
}

export interface TarotSpread {
  id: 'single' | 'three' | 'choice' | 'cross' | 'celtic';
  name: TarotText;
  about: TarotText;
  positions: readonly TarotPosition[];
}

export const TAROT_SPREADS: readonly TarotSpread[] = [
  {
    id: 'single',
    name: { en: "Today's card", zh: '今日一牌' },
    about: {
      en: 'One card as a theme to carry through the day.',
      zh: '抽一张牌，作为今天随身带着的一个主题。',
    },
    positions: [
      {
        id: 'theme',
        name: { en: "Today's theme", zh: '今日主题' },
        about: { en: 'A single theme to reflect on today.', zh: '今天值得想一想的一个主题。' },
      },
    ],
  },
  {
    id: 'three',
    name: { en: 'Three cards', zh: '三张牌' },
    about: {
      en: 'Situation, action and the direction to watch: a short reading for one question.',
      zh: '形势、行动与留意的走向：针对一个问题的简短牌阵。',
    },
    positions: [
      {
        id: 'situation',
        name: { en: 'Situation', zh: '形势' },
        about: { en: 'How things stand around the question right now.', zh: '围绕这个问题，眼下的局面是怎样的。' },
      },
      {
        id: 'action',
        name: { en: 'Action', zh: '行动' },
        about: { en: 'An approach or step worth considering.', zh: '值得考虑的一种做法或一步行动。' },
      },
      {
        id: 'watch',
        name: { en: 'Outcome to watch', zh: '留意的走向' },
        about: {
          en: 'A direction worth keeping an eye on, not a fixed result.',
          zh: '值得留意的发展方向，而不是既定的结果。',
        },
      },
    ],
  },
  {
    id: 'choice',
    name: { en: 'Two paths', zh: '二选一' },
    about: {
      en: 'Five cards for weighing two options side by side.',
      zh: '用五张牌，把两个选项并排放着看一看。',
    },
    positions: [
      {
        id: 'stand',
        name: { en: 'Where I stand', zh: '我的现状' },
        about: { en: 'Your starting point as you face this choice.', zh: '面对这个选择时，你所处的起点。' },
      },
      {
        id: 'path-a',
        name: { en: 'Path A', zh: '选项 A' },
        about: { en: 'Themes that come with the first option.', zh: '第一个选项带来的主题。' },
      },
      {
        id: 'path-b',
        name: { en: 'Path B', zh: '选项 B' },
        about: { en: 'Themes that come with the second option.', zh: '第二个选项带来的主题。' },
      },
      {
        id: 'helps',
        name: { en: 'What helps', zh: '助力' },
        about: {
          en: 'A resource or attitude that supports you either way.',
          zh: '无论选哪一边，都能支持你的资源或心态。',
        },
      },
      {
        id: 'mind',
        name: { en: 'What to keep in mind', zh: '需要留心的' },
        about: { en: 'Something easy to overlook while deciding.', zh: '做决定时容易忽略的一点。' },
      },
    ],
  },
  {
    id: 'cross',
    name: { en: 'Simple cross', zh: '十字牌阵' },
    about: {
      en: 'Five cards around one matter: what it is, what crosses it and where it comes from.',
      zh: '围绕一件事的五张牌：它是什么，什么与它交错，它从何而来。',
    },
    positions: [
      {
        id: 'matter',
        name: { en: 'The matter', zh: '事情本身' },
        about: { en: 'The heart of what you are asking about.', zh: '你所问之事的核心。' },
      },
      {
        id: 'crossing',
        name: { en: 'What crosses it', zh: '交错的力量' },
        about: {
          en: 'A tension or complication that sits across the matter.',
          zh: '横在这件事上的一股张力或一层复杂。',
        },
      },
      {
        id: 'root',
        name: { en: 'The root', zh: '根源' },
        about: { en: 'What lies underneath: an older cause or need.', zh: '藏在底下的东西：更早的起因或需要。' },
      },
      {
        id: 'recent-past',
        name: { en: 'The recent past', zh: '不久之前' },
        about: {
          en: 'What has just happened and still colours the present.',
          zh: '刚刚发生、仍在影响当下的事。',
        },
      },
      {
        id: 'emerging',
        name: { en: 'What is emerging', zh: '正在浮现的' },
        about: {
          en: 'A theme that is starting to take shape, to be watched rather than assumed.',
          zh: '一个开始成形的主题，适合留意，不必当成定论。',
        },
      },
    ],
  },
  {
    id: 'celtic',
    name: { en: 'Celtic Cross', zh: '凯尔特十字' },
    about: {
      en: 'The classic ten-card layout for looking at one question from many sides.',
      zh: '经典的十张牌阵，从多个角度看同一个问题。',
    },
    positions: [
      {
        id: 'present',
        name: { en: 'The present', zh: '现状' },
        about: { en: 'Where things stand at the heart of the question.', zh: '问题核心处，目前的状况。' },
      },
      {
        id: 'challenge',
        name: { en: 'The challenge', zh: '挑战' },
        about: {
          en: 'What crosses the present: a tension to work with.',
          zh: '横在现状之上的东西：需要面对的一股张力。',
        },
      },
      {
        id: 'foundation',
        name: { en: 'The foundation', zh: '根基' },
        about: { en: 'What lies beneath the question: its roots.', zh: '问题之下的东西：它的根源。' },
      },
      {
        id: 'recent-past',
        name: { en: 'The recent past', zh: '不久之前' },
        about: { en: 'What is passing but still has influence.', zh: '正在过去、却仍有影响的事。' },
      },
      {
        id: 'aims',
        name: { en: 'Aims and ideals', zh: '目标与理想' },
        about: {
          en: 'What you are consciously aiming for or thinking about.',
          zh: '你有意识地追求或思考的东西。',
        },
      },
      {
        id: 'approaching',
        name: { en: 'What is approaching', zh: '正在靠近的' },
        about: {
          en: 'A theme coming into view, to be watched rather than assumed.',
          zh: '逐渐进入视野的主题，适合留意，不必当成定论。',
        },
      },
      {
        id: 'self',
        name: { en: 'Yourself', zh: '你自己' },
        about: {
          en: 'How you see yourself and your stance in this matter.',
          zh: '在这件事里，你怎样看待自己、站在什么位置。',
        },
      },
      {
        id: 'surroundings',
        name: { en: 'Your surroundings', zh: '周围环境' },
        about: { en: 'The people and circumstances around you.', zh: '你身边的人与环境。' },
      },
      {
        id: 'hopes-fears',
        name: { en: 'Hopes and fears', zh: '希望与担忧' },
        about: {
          en: 'What you long for and what you worry about, often two sides of one thing.',
          zh: '你所期盼的与你所担心的，往往是同一件事的两面。',
        },
      },
      {
        id: 'heading',
        name: { en: 'Where this may be heading', zh: '可能的走向' },
        about: {
          en: 'The direction things are leaning if nothing changes: a tendency, not a verdict.',
          zh: '如果一切照旧，事情倾向的方向：是趋势，不是定论。',
        },
      },
    ],
  },
];

const SPREAD_BY_ID: ReadonlyMap<string, TarotSpread> = new Map(TAROT_SPREADS.map((spread) => [spread.id, spread]));
const CARD_BY_ID: ReadonlyMap<string, TarotCard> = new Map(TAROT_DECK.map((card) => [card.id, card]));

export function getSpread(id: string): TarotSpread | undefined {
  return SPREAD_BY_ID.get(id);
}

export function getCard(id: string): TarotCard | undefined {
  return CARD_BY_ID.get(id);
}

export interface DrawnCard {
  position: TarotPosition;
  card: TarotCard;
  reversed: boolean;
}

export interface TarotDraw {
  spread: TarotSpread['id'];
  /** the seed as the generator uses it: an unsigned 32-bit integer */
  seed: number;
  reversals: boolean;
  cards: DrawnCard[];
}

/** Mulberry32, so a seed always gives the same shuffle. The seed is read as an unsigned 32-bit integer. */
export function tarotRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Fisher–Yates shuffle of the whole deck with the seeded generator, then the first N cards fill the
 * positions in order; with `reversals` each card is reversed with probability 1/2 from the same
 * generator. No card appears twice. The cards do not depend on `reversals`, only their orientation does.
 */
export function drawSpread(
  spreadId: TarotSpread['id'],
  seed: number,
  options: { reversals?: boolean } = {},
): TarotDraw {
  const spread = getSpread(spreadId);
  if (!spread) throw new RangeError(`Unknown tarot spread: ${String(spreadId)}`);
  const reversals = options.reversals ?? true;
  const rng = tarotRng(seed);

  const deck = [...TAROT_DECK];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const held = deck[i]!;
    deck[i] = deck[j]!;
    deck[j] = held;
  }

  const cards = spread.positions.map((position, index): DrawnCard => ({
    position,
    card: deck[index]!,
    reversed: reversals ? rng() < 0.5 : false,
  }));
  return { spread: spread.id, seed: seed >>> 0, reversals, cards };
}

/**
 * A seed from a calendar date (YYYY-MM-DD) and an optional personal salt, for a "card of the day"
 * that stays the same all day: a small string hash (FNV-1a 32-bit) of `${date}|${salt}`.
 */
export function dailySeed(date: string, salt = ''): number {
  const text = `${date}|${salt}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** The 'single' spread drawn with `dailySeed(date, salt)`. */
export function cardOfTheDay(date: string, salt?: string, options?: { reversals?: boolean }): DrawnCard {
  return drawSpread('single', dailySeed(date, salt), options).cards[0]!;
}

/** What a stored draw holds, small enough for localStorage, and how to get the cards back. */
export interface StoredDraw {
  spread: TarotSpread['id'];
  seed: number;
  reversals: boolean;
  /** when the draw was made, as the caller recorded it (an ISO timestamp is expected) */
  at: string;
  question: string;
}

export function restoreDraw(stored: Pick<StoredDraw, 'spread' | 'seed' | 'reversals'>): TarotDraw {
  return drawSpread(stored.spread, stored.seed, { reversals: stored.reversals });
}

/**
 * The spread as plain text for a language model or for copying: one line per position (position name,
 * card name, upright/reversed, keywords, the meaning sentence) in the requested language.
 */
export function describeDraw(draw: TarotDraw, lang: 'en' | 'zh'): string {
  return draw.cards
    .map(({ position, card, reversed }, index) => {
      const keywords = (reversed ? card.reversed : card.upright)[lang];
      const meaning = (reversed ? card.meaning.reversed : card.meaning.upright)[lang];
      const n = index + 1;
      if (lang === 'zh') {
        const way = reversed ? '逆位' : '正位';
        return `${n}. ${position.name.zh}：${card.name.zh}（${way}）。关键词：${keywords.join('、')}。${meaning}`;
      }
      const way = reversed ? 'reversed' : 'upright';
      return `${n}. ${position.name.en}: ${card.name.en} (${way}). Keywords: ${keywords.join(', ')}. ${meaning}`;
    })
    .join('\n');
}

/** Counts that a reading may mention: how many major arcana, how many reversed, cards per suit and per element. */
export function drawSummary(draw: TarotDraw): {
  majors: number;
  reversed: number;
  suits: Record<TarotSuit, number>;
  elements: Record<TarotElement, number>;
} {
  const suits: Record<TarotSuit, number> = { wands: 0, cups: 0, swords: 0, pentacles: 0 };
  const elements: Record<TarotElement, number> = { fire: 0, water: 0, air: 0, earth: 0 };
  let majors = 0;
  let reversed = 0;
  for (const drawn of draw.cards) {
    if (drawn.reversed) reversed += 1;
    if (drawn.card.arcana === 'major') majors += 1;
    if (drawn.card.suit) suits[drawn.card.suit] += 1;
    if (drawn.card.element) elements[drawn.card.element] += 1;
  }
  return { majors, reversed, suits, elements };
}

const TAROT_RULES: Record<'en' | 'zh', readonly string[]> = {
  en: [
    'Rules for reading this tarot spread:',
    '1. Interpret only the cards listed, in the positions given. Do not add, swap or invent cards.',
    '2. Treat each card as a prompt for reflection, not a prediction. Describe themes and possibilities, and never state what is going to happen.',
    '3. Make no claims about health, illness, pregnancy, death, or legal or financial outcomes.',
    '4. Do not tell the person what to decide. Offer questions and perspectives, and leave the choice with them.',
    '5. If the question concerns a medical, legal, financial or safety matter, say that tarot cannot answer it and suggest the right kind of professional, such as a doctor, a lawyer, a financial adviser or the emergency services.',
    '6. Be warm, calm and concise.',
    '7. Say plainly that a tarot reading is a cultural practice for self-reflection, not a source of facts about what lies ahead.',
  ],
  zh: [
    '解读这组塔罗牌时须遵守的规则：',
    '1. 只解读列出的牌，并按给定的位置解读；不要增添、替换或虚构任何牌。',
    '2. 把每张牌当作自我反思的引子，而不是预言；只谈主题与可能性，不要断言将会发生什么。',
    '3. 不对健康、疾病、怀孕、死亡，以及法律或财务上的结果作任何判断。',
    '4. 不要替对方做决定；提供问题和视角，把选择权留给对方。',
    '5. 如果问题涉及医疗、法律、财务或人身安全，请说明塔罗无法回答，并建议对方咨询相应的专业人士，例如医生、律师、理财顾问，或联系紧急救助服务。',
    '6. 语气温暖、平和，表达简洁。',
    '7. 明确说明：塔罗解读是一种用于自我反思的文化习俗，并不能提供关于未来的事实。',
  ],
};

/**
 * The fixed rules a model must follow when it reads a spread, in the given language: read only the
 * cards listed, as prompts for reflection and not predictions; no claims about health, illness,
 * pregnancy, death, legal or financial outcomes; no telling the person what to decide; point medical,
 * legal, financial and safety questions to the right professional; stay warm, calm and concise; say
 * plainly that a reading is a cultural practice for self-reflection.
 */
export function tarotRules(lang: 'en' | 'zh'): string {
  return TAROT_RULES[lang].join('\n');
}
