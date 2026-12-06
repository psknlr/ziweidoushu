/**
 * The 78-card tarot deck as plain data (Rider-Waite-Smith ordering: Strength = 8, Justice = 11).
 *
 * Every text is bilingual and written for this project. The cards are presented as themes for
 * reflection: a meaning says what a card is traditionally read as, never what is going to happen.
 */

export type TarotSuit = 'wands' | 'cups' | 'swords' | 'pentacles';
export type TarotElement = 'fire' | 'water' | 'air' | 'earth';
export type TarotArcana = 'major' | 'minor';
export type TarotRank =
  | 'ace' | 'two' | 'three' | 'four' | 'five' | 'six' | 'seven' | 'eight' | 'nine' | 'ten'
  | 'page' | 'knight' | 'queen' | 'king';

export interface TarotText {
  en: string;
  zh: string;
}

export interface TarotCard {
  /** stable id: 'major-00-fool' … 'major-21-world', 'wands-ace' … 'pentacles-king' */
  id: string;
  arcana: TarotArcana;
  /** 0–21 for the major arcana; 1–14 within a suit (ace = 1, page = 11, knight = 12, queen = 13, king = 14) */
  number: number;
  suit: TarotSuit | null;
  rank: TarotRank | null;
  /** the suit's element for minor cards; null for the major arcana */
  element: TarotElement | null;
  name: TarotText;
  /** 3–4 short keywords each way */
  upright: { en: string[]; zh: string[] };
  reversed: { en: string[]; zh: string[] };
  /** one or two plain sentences on what the card is traditionally read as, each way; a theme for reflection, not a prediction */
  meaning: { upright: TarotText; reversed: TarotText };
  /** one open question the card invites, for self-reflection */
  prompt: TarotText;
}

export const SUIT_ELEMENT: Record<TarotSuit, TarotElement> = {
  wands: 'fire',
  cups: 'water',
  swords: 'air',
  pentacles: 'earth',
};

export const SUIT_NAMES: Record<TarotSuit, TarotText> = {
  wands: { en: 'Wands', zh: '权杖' },
  cups: { en: 'Cups', zh: '圣杯' },
  swords: { en: 'Swords', zh: '宝剑' },
  pentacles: { en: 'Pentacles', zh: '星币' },
};

export const RANK_NAMES: Record<TarotRank, TarotText> = {
  ace: { en: 'Ace', zh: '王牌' },
  two: { en: 'Two', zh: '二' },
  three: { en: 'Three', zh: '三' },
  four: { en: 'Four', zh: '四' },
  five: { en: 'Five', zh: '五' },
  six: { en: 'Six', zh: '六' },
  seven: { en: 'Seven', zh: '七' },
  eight: { en: 'Eight', zh: '八' },
  nine: { en: 'Nine', zh: '九' },
  ten: { en: 'Ten', zh: '十' },
  page: { en: 'Page', zh: '侍从' },
  knight: { en: 'Knight', zh: '骑士' },
  queen: { en: 'Queen', zh: '王后' },
  king: { en: 'King', zh: '国王' },
};

export const ELEMENT_NAMES: Record<TarotElement, TarotText> = {
  fire: { en: 'Fire', zh: '火' },
  water: { en: 'Water', zh: '水' },
  air: { en: 'Air', zh: '风' },
  earth: { en: 'Earth', zh: '土' },
};

/** Deck order of the suits and of the ranks within a suit. */
const SUITS: readonly TarotSuit[] = ['wands', 'cups', 'swords', 'pentacles'];
const RANKS: readonly TarotRank[] = [
  'ace', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'page', 'knight', 'queen', 'king',
];

/** The written part of a card: everything except its identity. */
type CardText = Pick<TarotCard, 'upright' | 'reversed' | 'meaning' | 'prompt'>;

interface MajorSource extends CardText {
  slug: string;
  name: TarotText;
}

/** The major arcana in order; the index is the card's number. */
const MAJOR_ARCANA: readonly MajorSource[] = [
  {
    slug: 'fool',
    name: { en: 'The Fool', zh: '愚者' },
    upright: { en: ['beginnings', 'openness', 'trust', 'spontaneity'], zh: ['开始', '敞开', '信任', '随性'] },
    reversed: { en: ['hesitation', 'carelessness', 'restlessness'], zh: ['迟疑', '轻率', '躁动'] },
    meaning: {
      upright: {
        en: 'A card of fresh starts, traditionally read as stepping forward with curiosity before the whole path is known.',
        zh: '一张关于新开始的牌，传统上解读为带着好奇迈出第一步，哪怕前路还未完全看清。',
      },
      reversed: {
        en: 'Reversed, it draws attention to hesitation at the threshold, or to a leap taken without looking at the ground.',
        zh: '逆位时，它提醒留意站在门槛前的迟疑，或是没看清脚下就急着起跳的冲动。',
      },
    },
    prompt: {
      en: 'Where could you begin before you feel fully ready?',
      zh: '有哪件事，其实不必等到万事俱备就可以开始？',
    },
  },
  {
    slug: 'magician',
    name: { en: 'The Magician', zh: '魔术师' },
    upright: { en: ['skill', 'focus', 'initiative', 'resourcefulness'], zh: ['技艺', '专注', '主动', '善用资源'] },
    reversed: { en: ['scattered effort', 'unused talent', 'pretence'], zh: ['精力分散', '才能闲置', '虚张声势'] },
    meaning: {
      upright: {
        en: 'Traditionally read as having the tools already at hand, and the focus to turn an idea into something real.',
        zh: '传统上解读为所需的工具已在手边，凭着专注把想法落到实处。',
      },
      reversed: {
        en: 'Reversed, it points to scattered effort, talent left unused, or saying more than one actually means.',
        zh: '逆位时，它指向精力分散、才能搁置，或是言过其实。',
      },
    },
    prompt: {
      en: 'What do you already have that you are not yet using?',
      zh: '你手里已经有、却还没用上的东西是什么？',
    },
  },
  {
    slug: 'high-priestess',
    name: { en: 'The High Priestess', zh: '女祭司' },
    upright: { en: ['intuition', 'stillness', 'inner knowing', 'patience'], zh: ['直觉', '静默', '内在的知晓', '耐心'] },
    reversed: { en: ['ignored instinct', 'surface noise', 'secrecy'], zh: ['忽视直觉', '浮于表面', '有所隐瞒'] },
    meaning: {
      upright: {
        en: 'A card of quiet knowing, traditionally read as listening inward and letting an answer surface in its own time.',
        zh: '一张关于静默与直觉的牌，传统上解读为向内倾听，让答案在合适的时候自己浮现。',
      },
      reversed: {
        en: 'Reversed, it draws attention to instincts being talked over, or to something left unsaid that wants acknowledging.',
        zh: '逆位时，它提醒留意被杂音盖过的直觉，或是某些没有说出口、却需要被正视的东西。',
      },
    },
    prompt: {
      en: 'What do you already sense but have not yet put into words?',
      zh: '有什么是你隐约感觉到、却还没有说出口的？',
    },
  },
  {
    slug: 'empress',
    name: { en: 'The Empress', zh: '皇后' },
    upright: { en: ['nurture', 'abundance', 'creativity', 'comfort'], zh: ['滋养', '丰盛', '创造力', '安适'] },
    reversed: { en: ['overgiving', 'neglected self', 'creative block'], zh: ['付出过度', '忽略自己', '创作停滞'] },
    meaning: {
      upright: {
        en: 'Traditionally read as care that helps things grow: comfort, creativity and enjoyment of what the senses offer.',
        zh: '传统上解读为让事物生长的照料：安适、创造力，以及对感官之美的享受。',
      },
      reversed: {
        en: "Reversed, it points to giving so much that one's own needs go untended, or to creativity that feels stalled.",
        zh: '逆位时，它指向付出太多而顾不上自己，或是创造力暂时停滞的状态。',
      },
    },
    prompt: {
      en: 'What in your life is asking to be tended rather than pushed?',
      zh: '生活里有什么需要的是照料，而不是催促？',
    },
  },
  {
    slug: 'emperor',
    name: { en: 'The Emperor', zh: '皇帝' },
    upright: { en: ['structure', 'authority', 'steadiness', 'responsibility'], zh: ['秩序', '权威', '稳定', '责任'] },
    reversed: { en: ['rigidity', 'control', 'lack of structure'], zh: ['僵化', '控制欲', '缺乏章法'] },
    meaning: {
      upright: {
        en: 'A card of order and responsibility, traditionally read as building a steady frame that others can rely on.',
        zh: '一张关于秩序与担当的牌，传统上解读为建立一个让人可以依靠的稳固框架。',
      },
      reversed: {
        en: 'Reversed, it draws attention to rules held too tightly, or to a situation that lacks any clear structure.',
        zh: '逆位时，它提醒留意规则是否抓得太紧，或者事情是否缺少清晰的章法。',
      },
    },
    prompt: {
      en: 'Where would a clear boundary or routine serve you now?',
      zh: '此刻，哪里需要一条清楚的界线或一套固定的节奏？',
    },
  },
  {
    slug: 'hierophant',
    name: { en: 'The Hierophant', zh: '教皇' },
    upright: { en: ['tradition', 'learning', 'guidance', 'shared values'], zh: ['传统', '学习', '指引', '共同的价值'] },
    reversed: { en: ['questioning convention', 'own path', 'empty ritual'], zh: ['质疑成规', '自己的路', '流于形式'] },
    meaning: {
      upright: {
        en: 'Traditionally read as learning from established wisdom: teachers, customs and the values a community holds in common.',
        zh: '传统上解读为向既有的智慧学习：师长、习俗，以及一个群体共同珍视的价值。',
      },
      reversed: {
        en: 'Reversed, it points to questioning convention and testing which inherited rules still fit.',
        zh: '逆位时，它指向对成规的质疑，看看哪些沿袭下来的规矩仍然适合自己。',
      },
    },
    prompt: {
      en: 'Which tradition supports you, and which have you outgrown?',
      zh: '哪些传统仍在支撑你，哪些你已经不再需要？',
    },
  },
  {
    slug: 'lovers',
    name: { en: 'The Lovers', zh: '恋人' },
    upright: { en: ['connection', 'choice', 'alignment', 'honesty'], zh: ['联结', '选择', '契合', '坦诚'] },
    reversed: { en: ['misalignment', 'avoiding a choice', 'divided values'], zh: ['不协调', '回避选择', '价值分歧'] },
    meaning: {
      upright: {
        en: 'A card of union and choice, traditionally read as relationships and decisions that reflect what one truly values.',
        zh: '一张关于结合与选择的牌，传统上解读为与内心真正看重之物相一致的关系与决定。',
      },
      reversed: {
        en: 'Reversed, it draws attention to a gap between values and actions, or to a choice being put off.',
        zh: '逆位时，它提醒留意价值与行动之间的落差，或是一个被一再推迟的选择。',
      },
    },
    prompt: {
      en: 'What choice would bring your actions closer to your values?',
      zh: '怎样的选择，能让你的行动更贴近你看重的东西？',
    },
  },
  {
    slug: 'chariot',
    name: { en: 'The Chariot', zh: '战车' },
    upright: { en: ['determination', 'direction', 'self-discipline', 'momentum'], zh: ['决心', '方向', '自律', '前进的势头'] },
    reversed: { en: ['lost direction', 'forcing', 'inner conflict'], zh: ['迷失方向', '用力过猛', '内心拉扯'] },
    meaning: {
      upright: {
        en: 'Traditionally read as moving forward by will and discipline, holding opposing pulls together towards one aim.',
        zh: '传统上解读为凭意志与自律前行，把相互拉扯的力量拢向同一个目标。',
      },
      reversed: {
        en: 'Reversed, it points to effort without a clear direction, or to pushing hard where steering is needed.',
        zh: '逆位时，它指向没有明确方向的用力，或是在需要调整方向时只顾猛冲。',
      },
    },
    prompt: {
      en: 'What are you steering towards, and what pulls you off course?',
      zh: '你正朝哪里前进，又是什么在把你拉离方向？',
    },
  },
  {
    slug: 'strength',
    name: { en: 'Strength', zh: '力量' },
    upright: { en: ['courage', 'patience', 'gentleness', 'inner steadiness'], zh: ['勇气', '耐心', '温柔', '内在的稳定'] },
    reversed: { en: ['self-doubt', 'harshness', 'depleted reserves'], zh: ['自我怀疑', '苛刻', '心力不足'] },
    meaning: {
      upright: {
        en: 'A card of quiet courage, traditionally read as meeting strong feelings with patience rather than force.',
        zh: '一张关于沉静勇气的牌，传统上解读为以耐心而非蛮力去面对强烈的情绪。',
      },
      reversed: {
        en: 'Reversed, it draws attention to self-doubt, or to being harder on oneself or others than the moment needs.',
        zh: '逆位时，它提醒留意自我怀疑，或是对自己、对他人过于苛刻。',
      },
    },
    prompt: {
      en: 'Where might gentleness achieve more than force?',
      zh: '在哪件事上，温柔比强硬更有力量？',
    },
  },
  {
    slug: 'hermit',
    name: { en: 'The Hermit', zh: '隐士' },
    upright: { en: ['solitude', 'reflection', 'inner guidance', 'perspective'], zh: ['独处', '省思', '内在的指引', '看清全貌'] },
    reversed: { en: ['isolation', 'withdrawal', 'avoiding reflection'], zh: ['孤立', '退缩', '回避自省'] },
    meaning: {
      upright: {
        en: "Traditionally read as stepping back from the noise to think, and carrying one's own small light.",
        zh: '传统上解读为从喧嚣中退后一步去思考，提着属于自己的那盏小灯。',
      },
      reversed: {
        en: 'Reversed, it points to solitude that has turned into isolation, or to staying busy to avoid reflection.',
        zh: '逆位时，它指向已经变成孤立的独处，或是用忙碌来回避自省。',
      },
    },
    prompt: {
      en: 'What becomes clearer when you give yourself quiet time?',
      zh: '给自己一段安静的时间，什么会变得更清楚？',
    },
  },
  {
    slug: 'wheel-of-fortune',
    name: { en: 'Wheel of Fortune', zh: '命运之轮' },
    upright: { en: ['cycles', 'change', 'turning points', 'adaptability'], zh: ['周期', '变化', '转折', '顺势调整'] },
    reversed: { en: ['resistance to change', 'feeling stuck', 'repeating patterns'], zh: ['抗拒变化', '停滞感', '重复的模式'] },
    meaning: {
      upright: {
        en: 'A card of cycles, traditionally read as a reminder that circumstances turn and that timing matters.',
        zh: '一张关于周期的牌，传统上解读为一种提醒：境遇有起有落，时机自有其分量。',
      },
      reversed: {
        en: 'Reversed, it draws attention to resisting change, or to a pattern that keeps coming round again.',
        zh: '逆位时，它提醒留意对变化的抗拒，或是一再重演的某种模式。',
      },
    },
    prompt: {
      en: 'What is changing around you, and what remains within your control?',
      zh: '身边有什么正在变化，其中哪些仍在你的掌握之中？',
    },
  },
  {
    slug: 'justice',
    name: { en: 'Justice', zh: '正义' },
    upright: { en: ['fairness', 'truth', 'accountability', 'balance'], zh: ['公平', '真相', '担责', '平衡'] },
    reversed: { en: ['bias', 'avoiding responsibility', 'imbalance'], zh: ['偏颇', '推卸责任', '失衡'] },
    meaning: {
      upright: {
        en: "Traditionally read as weighing things honestly: fairness, cause and effect, and owning one's part.",
        zh: '传统上解读为诚实地权衡：公平、因果，以及承担自己的那一份。',
      },
      reversed: {
        en: "Reversed, it points to a one-sided view, or to reluctance to look at one's own share in a situation.",
        zh: '逆位时，它指向片面的看法，或是不愿正视自己在其中的那部分责任。',
      },
    },
    prompt: {
      en: 'If you weighed this honestly, what would each side of the scale hold?',
      zh: '如果诚实地掂量这件事，天平两端各放着什么？',
    },
  },
  {
    slug: 'hanged-man',
    name: { en: 'The Hanged Man', zh: '倒吊人' },
    upright: { en: ['pause', 'surrender', 'new perspective', 'waiting'], zh: ['暂停', '放手', '换个角度', '等待'] },
    reversed: { en: ['stalling', 'resistance', 'needless sacrifice'], zh: ['拖延', '抗拒', '不必要的牺牲'] },
    meaning: {
      upright: {
        en: 'A card of suspension, traditionally read as pausing willingly and seeing a situation from another angle.',
        zh: '一张关于悬停的牌，传统上解读为心甘情愿地停一停，换一个角度看待处境。',
      },
      reversed: {
        en: 'Reversed, it draws attention to waiting that has become stalling, or to a sacrifice that no longer serves anyone.',
        zh: '逆位时，它提醒留意已经变成拖延的等待，或是对谁都不再有益的牺牲。',
      },
    },
    prompt: {
      en: 'What might you see if you stopped trying to move things along?',
      zh: '如果暂时不去推动它，你也许能看见什么？',
    },
  },
  {
    slug: 'death',
    name: { en: 'Death', zh: '死神' },
    upright: { en: ['endings', 'transition', 'release', 'renewal'], zh: ['结束', '过渡', '放下', '更新'] },
    reversed: { en: ['holding on', 'fear of change', 'slow transition'], zh: ['不肯放手', '害怕改变', '缓慢的过渡'] },
    meaning: {
      upright: {
        en: 'Traditionally read as a symbol of change, not of harm: a chapter closing so that something new has room.',
        zh: '传统上解读为变化的象征，而非伤害：一个阶段落幕，为新的事物腾出空间。',
      },
      reversed: {
        en: 'Reversed, it points to holding on to what has run its course, or to a change that is unfolding slowly.',
        zh: '逆位时，它指向对已经走完的阶段不肯放手，或是一场缓慢展开的转变。',
      },
    },
    prompt: {
      en: 'What has run its course, and what could its ending make room for?',
      zh: '什么已经走到尽头，它的结束又能给什么腾出位置？',
    },
  },
  {
    slug: 'temperance',
    name: { en: 'Temperance', zh: '节制' },
    upright: { en: ['balance', 'moderation', 'patience', 'blending'], zh: ['平衡', '适度', '耐心', '调和'] },
    reversed: { en: ['excess', 'impatience', 'imbalance'], zh: ['过度', '急躁', '失衡'] },
    meaning: {
      upright: {
        en: 'A card of moderation, traditionally read as blending opposites patiently until they find a workable mix.',
        zh: '一张关于适度的牌，传统上解读为耐心地调和两端，直到找到合用的比例。',
      },
      reversed: {
        en: 'Reversed, it draws attention to excess in one direction, or to rushing something that needs time.',
        zh: '逆位时，它提醒留意某一方面的过度，或是对需要时间的事操之过急。',
      },
    },
    prompt: {
      en: 'What two things in your life are asking to be brought into balance?',
      zh: '生活里有哪两样东西，需要重新找到平衡？',
    },
  },
  {
    slug: 'devil',
    name: { en: 'The Devil', zh: '恶魔' },
    upright: { en: ['attachment', 'habit', 'temptation', 'self-imposed limits'], zh: ['执着', '习惯', '诱惑', '自设的束缚'] },
    reversed: { en: ['loosening ties', 'awareness', 'reclaiming choice'], zh: ['松开束缚', '觉察', '找回选择'] },
    meaning: {
      upright: {
        en: 'Traditionally read as attachment and habit: the ties that feel binding yet are looser than they look.',
        zh: '传统上解读为执着与习惯：那些感觉牢牢捆住自己、其实比看上去松得多的束缚。',
      },
      reversed: {
        en: 'Reversed, it points to noticing a pattern clearly and beginning to loosen its hold.',
        zh: '逆位时，它指向看清某种模式，并开始松开它的牵制。',
      },
    },
    prompt: {
      en: 'Which habit or attachment holds you more than you would choose?',
      zh: '哪一种习惯或执着，对你的牵制超出了你的本意？',
    },
  },
  {
    slug: 'tower',
    name: { en: 'The Tower', zh: '高塔' },
    upright: { en: ['upheaval', 'revelation', 'sudden change', 'clearing away'], zh: ['剧变', '真相显露', '突然的变化', '破旧立新'] },
    reversed: { en: ['resisting change', 'gradual shift', 'aftermath'], zh: ['抗拒改变', '渐进的转变', '余波'] },
    meaning: {
      upright: {
        en: 'A card of sudden change, traditionally read as shaky structures giving way so that something truer can be built.',
        zh: '一张关于突变的牌，传统上解读为不稳固的结构松动瓦解，好让更真实的东西得以重建。',
      },
      reversed: {
        en: 'Reversed, it draws attention to change being held off, or to rebuilding steadily after a shake-up.',
        zh: '逆位时，它提醒留意被一再推迟的改变，或是震荡之后一步步的重建。',
      },
    },
    prompt: {
      en: 'What belief or structure no longer holds, and what would you build in its place?',
      zh: '哪种信念或结构已经站不住脚，你想在原处建起什么？',
    },
  },
  {
    slug: 'star',
    name: { en: 'The Star', zh: '星星' },
    upright: { en: ['hope', 'renewal', 'calm', 'openness'], zh: ['希望', '恢复', '宁静', '敞开'] },
    reversed: { en: ['discouragement', 'doubt', 'disconnection'], zh: ['气馁', '怀疑', '失去联结'] },
    meaning: {
      upright: {
        en: 'Traditionally read as hope after difficulty: a calm, open state in which trust slowly returns.',
        zh: '传统上解读为艰难之后的希望：一种平静而敞开的状态，信任在其中慢慢恢复。',
      },
      reversed: {
        en: "Reversed, it points to discouragement, or to losing sight of what usually restores one's spirits.",
        zh: '逆位时，它指向气馁，或是一时看不见平日里能让自己恢复元气的东西。',
      },
    },
    prompt: {
      en: 'What quietly restores your sense of hope?',
      zh: '什么能悄悄地让你重新感到希望？',
    },
  },
  {
    slug: 'moon',
    name: { en: 'The Moon', zh: '月亮' },
    upright: { en: ['uncertainty', 'imagination', 'dreams', 'intuition'], zh: ['不确定', '想象', '梦境', '直觉'] },
    reversed: { en: ['clarity returning', 'facing fears', 'confusion easing'], zh: ['渐渐明朗', '面对恐惧', '困惑消散'] },
    meaning: {
      upright: {
        en: 'A card of half-light, traditionally read as uncertainty, imagination and feelings that are hard to name.',
        zh: '一张关于朦胧的牌，传统上解读为不确定、想象，以及难以名状的感受。',
      },
      reversed: {
        en: 'Reversed, it draws attention to confusion beginning to lift, or to fears that shrink once looked at directly.',
        zh: '逆位时，它提醒留意正在散去的困惑，或是那些直视之后就显得小一些的恐惧。',
      },
    },
    prompt: {
      en: 'What are you imagining that you have not yet checked against the facts?',
      zh: '有哪些想象，你还没有拿事实去对照过？',
    },
  },
  {
    slug: 'sun',
    name: { en: 'The Sun', zh: '太阳' },
    upright: { en: ['joy', 'vitality', 'clarity', 'warmth'], zh: ['喜悦', '活力', '明朗', '温暖'] },
    reversed: { en: ['dimmed enthusiasm', 'overoptimism', 'delayed recognition'], zh: ['热情减退', '过分乐观', '迟来的肯定'] },
    meaning: {
      upright: {
        en: 'Traditionally read as warmth and clarity: simple joy, confidence and things being seen in plain daylight.',
        zh: '传统上解读为温暖与明朗：单纯的喜悦、自信，以及事情在阳光下被看得清清楚楚。',
      },
      reversed: {
        en: 'Reversed, it points to enthusiasm that feels dimmed, or to optimism that skips over the details.',
        zh: '逆位时，它指向暂时黯淡的热情，或是略过细节的乐观。',
      },
    },
    prompt: {
      en: 'What brings you uncomplicated joy, and how could you make room for it?',
      zh: '什么能带给你单纯的快乐，你可以怎样为它留出位置？',
    },
  },
  {
    slug: 'judgement',
    name: { en: 'Judgement', zh: '审判' },
    upright: { en: ['reflection', 'awakening', 'taking stock', 'renewal'], zh: ['回顾', '觉醒', '总结', '重新出发'] },
    reversed: { en: ['self-criticism', 'avoiding the call', 'unfinished business'], zh: ['自我苛责', '回避召唤', '未了之事'] },
    meaning: {
      upright: {
        en: 'A card of awakening, traditionally read as taking honest stock of the past and answering an inner call.',
        zh: '一张关于觉醒的牌，传统上解读为诚实地回顾过往，并回应内心的召唤。',
      },
      reversed: {
        en: 'Reversed, it draws attention to harsh self-judgement, or to a call that keeps being put aside.',
        zh: '逆位时，它提醒留意过于严厉的自我评判，或是一再被搁置的内心召唤。',
      },
    },
    prompt: {
      en: 'What from your past is ready to be reviewed kindly and set down?',
      zh: '过去的哪件事，可以温和地回顾一次，然后放下？',
    },
  },
  {
    slug: 'world',
    name: { en: 'The World', zh: '世界' },
    upright: { en: ['completion', 'wholeness', 'integration', 'fulfilment'], zh: ['完成', '圆满', '整合', '成就感'] },
    reversed: { en: ['loose ends', 'incompletion', 'delayed closure'], zh: ['尚待收尾', '未完成', '迟迟未结'] },
    meaning: {
      upright: {
        en: 'Traditionally read as a cycle completed: the parts coming together into a whole before the next journey begins.',
        zh: '传统上解读为一个周期的完成：各个部分汇成整体，然后才是下一段旅程。',
      },
      reversed: {
        en: 'Reversed, it points to loose ends, or to a finish line that is close but not yet crossed.',
        zh: '逆位时，它指向尚待收尾的细节，或是近在眼前却还没有跨过的终点。',
      },
    },
    prompt: {
      en: 'What are you close to completing, and what would mark it as finished?',
      zh: '有什么已经接近完成，怎样才算为它画上句号？',
    },
  },
];

/** The minor arcana texts, keyed by suit and rank so that a missing card is a compile error. */
const MINOR_ARCANA: Record<TarotSuit, Record<TarotRank, CardText>> = {
  // Wands (fire): drive, creativity, enterprise.
  wands: {
    ace: {
      upright: { en: ['spark', 'inspiration', 'new venture', 'enthusiasm'], zh: ['火花', '灵感', '新的尝试', '热情'] },
      reversed: { en: ['delay', 'lack of direction', 'fading spark'], zh: ['延宕', '缺少方向', '热情消退'] },
      meaning: {
        upright: {
          en: 'A card of the first spark, traditionally read as fresh energy for a new venture or creative idea.',
          zh: '一张关于最初火花的牌，传统上解读为投入新尝试或新创意的鲜活能量。',
        },
        reversed: {
          en: 'Reversed, it draws attention to enthusiasm without an outlet, or to an idea still waiting for its moment.',
          zh: '逆位时，它提醒留意无处安放的热情，或是一个还在等待时机的想法。',
        },
      },
      prompt: {
        en: 'What idea keeps returning to you, asking to be tried?',
        zh: '哪个想法一再回到你心里，等着你去试一试？',
      },
    },
    two: {
      upright: { en: ['planning', 'foresight', 'options', 'first decisions'], zh: ['规划', '远见', '可能性', '初步决定'] },
      reversed: { en: ['fear of the unknown', 'staying put', 'narrow plans'], zh: ['害怕未知', '原地不动', '计划过窄'] },
      meaning: {
        upright: {
          en: 'Traditionally read as standing at a vantage point, weighing options and planning beyond familiar ground.',
          zh: '传统上解读为站在高处眺望，权衡各种可能，把规划延伸到熟悉的范围之外。',
        },
        reversed: {
          en: 'Reversed, it points to staying with the familiar out of caution, or to plans too small for the wish behind them.',
          zh: '逆位时，它指向因谨慎而守着熟悉的地方，或是配不上背后那份心愿的小计划。',
        },
      },
      prompt: {
        en: 'What lies beyond your familiar ground that you would like to explore?',
        zh: '熟悉的范围之外，有什么是你想去探索的？',
      },
    },
    three: {
      upright: { en: ['expansion', 'progress', 'looking ahead', 'patience'], zh: ['拓展', '进展', '放眼前方', '耐心等候'] },
      reversed: { en: ['delays', 'frustration', 'limited view'], zh: ['延迟', '挫折感', '视野受限'] },
      meaning: {
        upright: {
          en: 'A card of expansion, traditionally read as early efforts under way while one watches the horizon for results.',
          zh: '一张关于拓展的牌，传统上解读为最初的努力已经启程，自己正望向远方等待回音。',
        },
        reversed: {
          en: 'Reversed, it draws attention to progress slower than hoped, or to a view that needs widening.',
          zh: '逆位时，它提醒留意比预期更慢的进展，或是需要再放宽一些的视野。',
        },
      },
      prompt: {
        en: 'What have you set in motion, and what does patience look like now?',
        zh: '你已经启动了什么，此刻的耐心又该是什么样子？',
      },
    },
    four: {
      upright: { en: ['celebration', 'home', 'belonging', 'milestones'], zh: ['庆祝', '家', '归属', '阶段成果'] },
      reversed: { en: ['home in flux', 'transition', 'muted celebration'], zh: ['家里有变动', '过渡期', '庆祝从简'] },
      meaning: {
        upright: {
          en: 'Traditionally read as a milestone worth marking: a stable base, shared joy and a sense of belonging.',
          zh: '传统上解读为值得纪念的阶段成果：安稳的根基、共享的喜悦和归属感。',
        },
        reversed: {
          en: 'Reversed, it points to a home or community in transition, or to an achievement that has gone unmarked.',
          zh: '逆位时，它指向正处在过渡中的家或群体，或是一份还没来得及庆祝的成果。',
        },
      },
      prompt: {
        en: 'What recent milestone deserves to be acknowledged?',
        zh: '最近有哪个阶段成果，值得好好肯定一下？',
      },
    },
    five: {
      upright: { en: ['competition', 'friction', 'differing views', 'lively debate'], zh: ['竞争', '摩擦', '意见不一', '热烈的争论'] },
      reversed: { en: ['avoiding conflict', 'easing tension', 'inner disagreement'], zh: ['回避冲突', '紧张缓和', '内心的分歧'] },
      meaning: {
        upright: {
          en: 'A card of friction, traditionally read as many voices competing, which can be tiring or usefully testing.',
          zh: '一张关于摩擦的牌，传统上解读为众声竞逐，可能令人疲惫，也可能是有益的磨炼。',
        },
        reversed: {
          en: 'Reversed, it draws attention to conflict being sidestepped, or to tension that is starting to ease.',
          zh: '逆位时，它提醒留意被绕开的冲突，或是正在缓和的紧张。',
        },
      },
      prompt: {
        en: 'Which disagreement is worth engaging with, and which can you leave alone?',
        zh: '哪一场分歧值得投入，哪一场可以不去理会？',
      },
    },
    six: {
      upright: { en: ['recognition', 'confidence', 'progress', 'encouragement'], zh: ['认可', '自信', '进展', '鼓舞'] },
      reversed: { en: ['self-doubt', 'need for approval', 'quiet achievement'], zh: ['自我怀疑', '渴望认可', '不被看见的成就'] },
      meaning: {
        upright: {
          en: 'Traditionally read as effort being seen: recognition, confidence and the encouragement of others.',
          zh: '传统上解读为努力被看见：认可、自信，以及来自他人的鼓励。',
        },
        reversed: {
          en: 'Reversed, it points to leaning heavily on approval, or to an achievement that only you know about.',
          zh: '逆位时，它指向对认可的过度依赖，或是只有自己知道的成就。',
        },
      },
      prompt: {
        en: 'What have you done well that you have not yet given yourself credit for?',
        zh: '有哪件事你做得很好，却还没有肯定过自己？',
      },
    },
    seven: {
      upright: { en: ['standing firm', 'conviction', 'defending a position', 'perseverance'], zh: ['坚守立场', '信念', '守住阵地', '坚持'] },
      reversed: { en: ['feeling overwhelmed', 'giving ground', 'defensiveness'], zh: ['不堪重负', '退让', '防备心重'] },
      meaning: {
        upright: {
          en: "A card of holding one's ground, traditionally read as defending a position one believes in under pressure.",
          zh: '一张关于坚守的牌，传统上解读为在压力之下，捍卫自己认定的立场。',
        },
        reversed: {
          en: 'Reversed, it draws attention to feeling outnumbered, or to defending out of habit rather than conviction.',
          zh: '逆位时，它提醒留意寡不敌众的感受，或是出于习惯而非信念的防守。',
        },
      },
      prompt: {
        en: 'What is worth standing up for, even when it is tiring?',
        zh: '什么值得你站出来维护，哪怕这很累？',
      },
    },
    eight: {
      upright: { en: ['swiftness', 'movement', 'messages', 'momentum'], zh: ['迅速', '行动', '消息', '势头'] },
      reversed: { en: ['delays', 'haste', 'scattered energy'], zh: ['耽搁', '仓促', '精力分散'] },
      meaning: {
        upright: {
          en: 'Traditionally read as things moving quickly: messages, travel and energy all pointing the same way.',
          zh: '传统上解读为事情快速推进：消息、行程与精力都朝着同一个方向。',
        },
        reversed: {
          en: 'Reversed, it points to a slower pace than wanted, or to haste that scatters effort.',
          zh: '逆位时，它指向比期望更慢的节奏，或是让力气分散的仓促。',
        },
      },
      prompt: {
        en: 'Where is momentum building, and how do you want to direct it?',
        zh: '势头正在哪里积聚，你想把它引向何处？',
      },
    },
    nine: {
      upright: { en: ['resilience', 'persistence', 'boundaries', 'watchfulness'], zh: ['韧性', '坚持', '界线', '警觉'] },
      reversed: { en: ['weariness', 'guardedness', 'reluctance to ask for help'], zh: ['疲惫', '戒备过度', '不愿求助'] },
      meaning: {
        upright: {
          en: "A card of resilience, traditionally read as carrying on, tired but experienced, with one's guard up.",
          zh: '一张关于韧性的牌，传统上解读为带着疲惫与经验继续前行，同时保持戒备。',
        },
        reversed: {
          en: 'Reversed, it draws attention to weariness, or to defences that keep out help as well as harm.',
          zh: '逆位时，它提醒留意疲惫，或是把帮助和伤害一并挡在外面的防线。',
        },
      },
      prompt: {
        en: 'What has past experience taught you, and where could you lower your guard a little?',
        zh: '过去的经历教会了你什么，又有哪里可以稍稍放下戒备？',
      },
    },
    ten: {
      upright: { en: ['burden', 'responsibility', 'hard work', 'overcommitment'], zh: ['重担', '责任', '辛劳', '承担过多'] },
      reversed: { en: ['setting down', 'delegating', 'release'], zh: ['卸下', '分担', '释放'] },
      meaning: {
        upright: {
          en: 'Traditionally read as carrying a great deal at once: duty, effort and the weight of saying yes too often.',
          zh: '传统上解读为一次扛起太多：责任、辛劳，以及答应得太多带来的重量。',
        },
        reversed: {
          en: 'Reversed, it points to setting some of the load down, sharing it, or seeing which parts were never yours.',
          zh: '逆位时，它指向放下一部分担子、与人分担，或是看清哪些本就不属于自己。',
        },
      },
      prompt: {
        en: 'Which of the things you carry could be shared or set down?',
        zh: '你扛着的事情里，哪些可以分担出去，或者干脆放下？',
      },
    },
    page: {
      upright: { en: ['curiosity', 'enthusiasm', 'exploration', 'fresh ideas'], zh: ['好奇', '热忱', '探索', '新点子'] },
      reversed: { en: ['short-lived interest', 'hesitation', 'impatience'], zh: ['三分钟热度', '犹豫', '缺乏耐心'] },
      meaning: {
        upright: {
          en: "A card of eager curiosity, traditionally read as exploring a new interest with a beginner's enthusiasm.",
          zh: '一张关于好奇心的牌，传统上解读为带着初学者的热忱去探索新的兴趣。',
        },
        reversed: {
          en: 'Reversed, it draws attention to interest that fades quickly, or to ideas that stay talk.',
          zh: '逆位时，它提醒留意来得快去得也快的兴趣，或是停留在口头上的想法。',
        },
      },
      prompt: {
        en: 'What would you explore if you allowed yourself to be a beginner?',
        zh: '如果允许自己当一回初学者，你想去探索什么？',
      },
    },
    knight: {
      upright: { en: ['action', 'adventure', 'passion', 'boldness'], zh: ['行动', '冒险', '激情', '大胆'] },
      reversed: { en: ['impulsiveness', 'restlessness', 'unfinished starts'], zh: ['冲动', '坐不住', '有始无终'] },
      meaning: {
        upright: {
          en: 'Traditionally read as charging ahead with passion: bold, adventurous and quick to act.',
          zh: '传统上解读为带着激情向前冲：大胆、爱冒险，行动迅速。',
        },
        reversed: {
          en: 'Reversed, it points to impulsiveness, or to many things started and few seen through.',
          zh: '逆位时，它指向冲动，或是开了很多头、却少有坚持到底。',
        },
      },
      prompt: {
        en: 'Where does your energy want to go, and what would help you see it through?',
        zh: '你的劲头想往哪里使，什么能帮你把它坚持到底？',
      },
    },
    queen: {
      upright: { en: ['confidence', 'warmth', 'independence', 'vitality'], zh: ['自信', '热情', '独立', '活力'] },
      reversed: { en: ['self-doubt', 'jealousy', 'burnt-out warmth'], zh: ['自我怀疑', '嫉妒', '热情耗尽'] },
      meaning: {
        upright: {
          en: 'A card of warm confidence, traditionally read as self-assurance that encourages others as well.',
          zh: '一张关于温暖自信的牌，传统上解读为一种也能感染和鼓舞他人的笃定。',
        },
        reversed: {
          en: 'Reversed, it draws attention to confidence that has dipped, or to comparing oneself with others.',
          zh: '逆位时，它提醒留意一时低落的自信，或是拿自己与别人比较的心思。',
        },
      },
      prompt: {
        en: 'When do you feel most like yourself, and how could you bring that forward?',
        zh: '什么时候你最像自己，怎样把那个状态带到眼前的事里？',
      },
    },
    king: {
      upright: { en: ['vision', 'leadership', 'boldness', 'enterprise'], zh: ['远见', '领导力', '魄力', '开创'] },
      reversed: { en: ['overbearing manner', 'impatience', 'vision without follow-through'], zh: ['专断', '急躁', '有愿景缺执行'] },
      meaning: {
        upright: {
          en: 'Traditionally read as leading with vision: turning inspiration into direction that others can follow.',
          zh: '传统上解读为以远见引领：把灵感化为他人愿意跟随的方向。',
        },
        reversed: {
          en: 'Reversed, it points to a forceful style that leaves others behind, or to big plans with little follow-through.',
          zh: '逆位时，它指向把别人甩在身后的强势，或是宏大却缺少落实的计划。',
        },
      },
      prompt: {
        en: 'What vision are you holding, and who needs to hear it clearly?',
        zh: '你心里有怎样的愿景，谁需要清楚地听到它？',
      },
    },
  },

  // Cups (water): feeling, relationship, imagination.
  cups: {
    ace: {
      upright: { en: ['openness', 'new feeling', 'compassion', 'emotional renewal'], zh: ['敞开心扉', '新的情感', '慈悲', '情感更新'] },
      reversed: { en: ['guardedness', 'blocked feeling', 'emotional fatigue'], zh: ['心门紧闭', '情感受阻', '情感疲惫'] },
      meaning: {
        upright: {
          en: 'A card of the open heart, traditionally read as a fresh wave of feeling, kindness or connection.',
          zh: '一张关于敞开心扉的牌，传统上解读为一股新鲜的情感、善意或联结。',
        },
        reversed: {
          en: 'Reversed, it draws attention to feelings held back, or to a cup that needs refilling before it can give.',
          zh: '逆位时，它提醒留意被压住的情感，或是需要先斟满才能再付出的那只杯子。',
        },
      },
      prompt: {
        en: 'What feeling is asking for room in your life just now?',
        zh: '此刻，哪一种情感希望在你的生活里得到一席之地？',
      },
    },
    two: {
      upright: { en: ['partnership', 'mutual respect', 'connection', 'reciprocity'], zh: ['伙伴关系', '相互尊重', '联结', '有来有往'] },
      reversed: { en: ['imbalance', 'miscommunication', 'distance'], zh: ['失衡', '沟通不畅', '疏远'] },
      meaning: {
        upright: {
          en: 'Traditionally read as a meeting of equals: mutual respect and feelings that are offered and returned.',
          zh: '传统上解读为平等的相遇：彼此尊重，情感有去有回。',
        },
        reversed: {
          en: 'Reversed, it points to a bond out of balance, or to something between two people that needs saying.',
          zh: '逆位时，它指向一段失衡的关系，或是两人之间需要说开的话。',
        },
      },
      prompt: {
        en: 'In which relationship could you offer or ask for more honesty?',
        zh: '在哪一段关系里，你可以多给一些坦诚，或多要一些坦诚？',
      },
    },
    three: {
      upright: { en: ['friendship', 'celebration', 'community', 'shared joy'], zh: ['友谊', '欢聚', '社群', '共享的喜悦'] },
      reversed: { en: ['overindulgence', 'feeling left out', 'social fatigue'], zh: ['过度放纵', '被冷落感', '社交疲惫'] },
      meaning: {
        upright: {
          en: 'A card of friendship, traditionally read as celebrating together and the support of a close circle.',
          zh: '一张关于友谊的牌，传统上解读为一同庆祝，以及来自亲近圈子的支持。',
        },
        reversed: {
          en: 'Reversed, it draws attention to feeling outside the circle, or to socialising that drains more than it gives.',
          zh: '逆位时，它提醒留意置身圈外的感受，或是消耗多于滋养的社交。',
        },
      },
      prompt: {
        en: 'Who are the people you can celebrate with, and when did you last reach out?',
        zh: '谁是能和你一起庆祝的人，你上一次联系他们是什么时候？',
      },
    },
    four: {
      upright: { en: ['contemplation', 'apathy', 'reassessment', 'withdrawal'], zh: ['沉思', '提不起劲', '重新审视', '抽离'] },
      reversed: { en: ['renewed interest', 'awareness', 'accepting an offer'], zh: ['重燃兴趣', '觉察', '接受机会'] },
      meaning: {
        upright: {
          en: 'Traditionally read as turning inward and feeling unmoved by what is on offer, perhaps missing something nearby.',
          zh: '传统上解读为转向内心，对眼前的一切提不起兴趣，也许因此忽略了身边的东西。',
        },
        reversed: {
          en: 'Reversed, it points to interest stirring again, and to noticing what had been overlooked.',
          zh: '逆位时，它指向重新萌动的兴趣，以及注意到先前被忽略的东西。',
        },
      },
      prompt: {
        en: 'What is being offered to you that you have not really looked at?',
        zh: '有什么已经递到你面前，你却还没有认真看过？',
      },
    },
    five: {
      upright: { en: ['loss', 'regret', 'grief', 'dwelling on the past'], zh: ['失落', '遗憾', '哀伤', '沉湎过去'] },
      reversed: { en: ['acceptance', 'moving on', 'finding what remains'], zh: ['接纳', '向前走', '看见仍在的'] },
      meaning: {
        upright: {
          en: 'A card of sorrow, traditionally read as mourning what has been spilt while other cups still stand behind.',
          zh: '一张关于哀伤的牌，传统上解读为对着打翻的杯子难过，而身后还有杯子立着。',
        },
        reversed: {
          en: 'Reversed, it draws attention to acceptance, and to turning towards what remains.',
          zh: '逆位时，它提醒留意接纳，以及转过身去看看仍然留下的东西。',
        },
      },
      prompt: {
        en: 'Alongside what has been lost, what is still standing?',
        zh: '在失去的东西之外，还有什么依然在那里？',
      },
    },
    six: {
      upright: { en: ['nostalgia', 'memory', 'kindness', 'innocence'], zh: ['怀旧', '回忆', '善意', '纯真'] },
      reversed: { en: ['living in the past', 'outgrowing the past', 'rose-tinted memory'], zh: ['活在过去', '告别旧日', '美化的记忆'] },
      meaning: {
        upright: {
          en: 'Traditionally read as fond memory and simple kindness: gifts given freely and ties to earlier days.',
          zh: '传统上解读为温暖的回忆与朴素的善意：不求回报的馈赠，以及与往日的牵系。',
        },
        reversed: {
          en: 'Reversed, it points to the past being held too tightly, or remembered as rosier than it was.',
          zh: '逆位时，它指向把过去抓得太紧，或是把它记得比实际更美好。',
        },
      },
      prompt: {
        en: 'Which memory still nourishes you, and which one keeps you looking backwards?',
        zh: '哪段回忆仍在滋养你，哪一段却让你总是回头？',
      },
    },
    seven: {
      upright: { en: ['choices', 'imagination', 'daydreams', 'possibilities'], zh: ['选择', '想象', '白日梦', '种种可能'] },
      reversed: { en: ['clarity', 'prioritising', 'seeing through illusion'], zh: ['清晰', '分清主次', '看穿幻象'] },
      meaning: {
        upright: {
          en: 'A card of many possibilities, traditionally read as imagination running ahead and options that need sorting.',
          zh: '一张关于众多可能的牌，传统上解读为想象跑在了前面，眼前的选项需要梳理。',
        },
        reversed: {
          en: 'Reversed, it draws attention to clarity returning, and to choosing one thing over many.',
          zh: '逆位时，它提醒留意逐渐回来的清晰，以及在众多选项里选定一个。',
        },
      },
      prompt: {
        en: 'Of all the options before you, which one still appeals when you look closely?',
        zh: '摆在面前的所有选项里，仔细看过之后仍然吸引你的是哪一个？',
      },
    },
    eight: {
      upright: { en: ['walking away', 'searching', 'letting go', 'deeper need'], zh: ['转身离开', '寻找', '放下', '更深的需要'] },
      reversed: { en: ['indecision', 'fear of leaving', 'drifting'], zh: ['举棋不定', '害怕离开', '随波逐流'] },
      meaning: {
        upright: {
          en: 'Traditionally read as leaving something that once mattered in order to look for deeper meaning.',
          zh: '传统上解读为离开曾经重要的东西，去寻找更深的意义。',
        },
        reversed: {
          en: 'Reversed, it points to wavering between staying and going, or to drifting without deciding.',
          zh: '逆位时，它指向去留之间的摇摆，或是不作决定的随波逐流。',
        },
      },
      prompt: {
        en: 'What have you outgrown, even though it once mattered a great deal?',
        zh: '有什么曾经对你很重要，如今你已经不再需要？',
      },
    },
    nine: {
      upright: { en: ['contentment', 'satisfaction', 'gratitude', 'enjoyment'], zh: ['满足', '称心', '感恩', '享受'] },
      reversed: { en: ['complacency', 'hollow satisfaction', 'wanting more'], zh: ['自满', '空洞的满足', '总想更多'] },
      meaning: {
        upright: {
          en: 'A card of contentment, traditionally read as enjoying what one has and feeling grateful for it.',
          zh: '一张关于满足的牌，传统上解读为享受已经拥有的一切，并心怀感激。',
        },
        reversed: {
          en: 'Reversed, it draws attention to satisfaction that feels thin, or to always wanting a little more.',
          zh: '逆位时，它提醒留意略显单薄的满足，或是总想再多要一点的心。',
        },
      },
      prompt: {
        en: 'What do you already have that you once wished for?',
        zh: '你现在拥有的东西里，哪些是你曾经期盼过的？',
      },
    },
    ten: {
      upright: { en: ['harmony', 'belonging', 'shared happiness', 'emotional fulfilment'], zh: ['和睦', '归属', '共享的幸福', '情感圆满'] },
      reversed: { en: ['strained harmony', 'idealised picture', 'disconnection'], zh: ['和睦受扰', '过于理想化', '彼此疏离'] },
      meaning: {
        upright: {
          en: 'Traditionally read as emotional fulfilment shared with others: harmony at home and a sense of belonging.',
          zh: '传统上解读为与人共享的情感圆满：家中和睦，心有所归。',
        },
        reversed: {
          en: 'Reversed, it points to a gap between the ideal picture and daily life, or to closeness that needs tending.',
          zh: '逆位时，它指向理想画面与日常之间的落差，或是需要用心维护的亲近。',
        },
      },
      prompt: {
        en: 'What does harmony with the people close to you actually look like, day to day?',
        zh: '与亲近的人和睦相处，落到每一天里究竟是什么样子？',
      },
    },
    page: {
      upright: { en: ['sensitivity', 'imagination', 'gentle messages', 'emotional curiosity'], zh: ['敏感', '想象力', '温柔的讯息', '对情感的好奇'] },
      reversed: { en: ['moodiness', 'escapism', 'creative block'], zh: ['情绪起伏', '逃避现实', '创作受阻'] },
      meaning: {
        upright: {
          en: 'A card of tender imagination, traditionally read as meeting feelings with curiosity and a playful heart.',
          zh: '一张关于柔软想象的牌，传统上解读为带着好奇与童心去迎接自己的感受。',
        },
        reversed: {
          en: 'Reversed, it draws attention to moods that take over, or to retreating into daydreams.',
          zh: '逆位时，它提醒留意反客为主的情绪，或是躲进白日梦里的倾向。',
        },
      },
      prompt: {
        en: 'What feeling surprised you recently, and what might it be telling you?',
        zh: '最近有哪种感受让你意外，它也许想告诉你什么？',
      },
    },
    knight: {
      upright: { en: ['romance', 'idealism', 'invitation', 'following the heart'], zh: ['浪漫', '理想主义', '邀请', '追随内心'] },
      reversed: { en: ['moodiness', 'unrealistic hopes', 'empty promises'], zh: ['情绪化', '不切实际', '空头承诺'] },
      meaning: {
        upright: {
          en: 'Traditionally read as following the heart: a graceful, idealistic approach that offers feeling openly.',
          zh: '传统上解读为追随内心：一种优雅而理想主义的姿态，坦然地献出情感。',
        },
        reversed: {
          en: 'Reversed, it points to ideals that outrun reality, or to charm without follow-through.',
          zh: '逆位时，它指向跑在现实前面的理想，或是缺少行动支撑的动人言辞。',
        },
      },
      prompt: {
        en: 'What is your heart inviting you towards, and what would make it practical?',
        zh: '你的心正邀请你走向什么，怎样才能让它落到实处？',
      },
    },
    queen: {
      upright: { en: ['empathy', 'intuition', 'emotional depth', 'calm care'], zh: ['共情', '直觉', '情感深度', '沉静的关怀'] },
      reversed: { en: ["absorbing others' moods", 'overwhelm', 'neglected boundaries'], zh: ['被他人情绪淹没', '不堪负荷', '界线模糊'] },
      meaning: {
        upright: {
          en: "A card of empathy, traditionally read as holding feelings, one's own and others', with calm attention.",
          zh: '一张关于共情的牌，传统上解读为以沉静的关注，安放自己与他人的感受。',
        },
        reversed: {
          en: "Reversed, it draws attention to taking on others' moods, or to care given without a boundary.",
          zh: '逆位时，它提醒留意把别人的情绪揽到自己身上，或是没有界线的付出。',
        },
      },
      prompt: {
        en: 'Whose feelings are you carrying that are not yours to carry?',
        zh: '你正背着谁的情绪，而那本不该由你来背？',
      },
    },
    king: {
      upright: { en: ['emotional balance', 'composure', 'compassion', 'tact'], zh: ['情绪平衡', '沉着', '慈悲', '得体'] },
      reversed: { en: ['suppressed feeling', 'moodiness', 'emotional distance'], zh: ['压抑情感', '喜怒无常', '情感疏离'] },
      meaning: {
        upright: {
          en: 'Traditionally read as emotional maturity: staying steady in rough water while still feeling deeply.',
          zh: '传统上解读为情感上的成熟：风浪中保持稳定，同时依然感受深刻。',
        },
        reversed: {
          en: 'Reversed, it points to feelings kept under the surface, or to calm that has become distance.',
          zh: '逆位时，它指向压在水面之下的情感，或是已经变成疏离的平静。',
        },
      },
      prompt: {
        en: 'How do you stay steady without shutting your feelings out?',
        zh: '怎样才能保持稳定，又不把自己的感受关在门外？',
      },
    },
  },

  // Swords (air): thought, speech, conflict, clarity.
  swords: {
    ace: {
      upright: { en: ['clarity', 'truth', 'new insight', 'mental focus'], zh: ['清晰', '真相', '新见解', '专注思考'] },
      reversed: { en: ['confusion', 'muddled thinking', 'harsh words'], zh: ['困惑', '思绪混乱', '言辞尖刻'] },
      meaning: {
        upright: {
          en: 'A card of clear thought, traditionally read as a moment of insight that cuts through confusion.',
          zh: '一张关于清晰思考的牌，传统上解读为一个穿透困惑的洞见时刻。',
        },
        reversed: {
          en: 'Reversed, it draws attention to muddled thinking, or to words sharper than they need to be.',
          zh: '逆位时，它提醒留意混乱的思绪，或是比必要更锋利的话语。',
        },
      },
      prompt: {
        en: 'What is the plainest, truest way to state what is going on?',
        zh: '用最简单、最真实的话来说，眼下究竟是怎么回事？',
      },
    },
    two: {
      upright: { en: ['indecision', 'stalemate', 'weighing options', 'guardedness'], zh: ['犹豫不决', '僵持', '权衡', '自我防备'] },
      reversed: { en: ['information surfacing', 'decision time', 'easing stalemate'], zh: ['信息浮现', '该做决定', '僵局松动'] },
      meaning: {
        upright: {
          en: 'Traditionally read as a stalemate: two options held in balance while one avoids looking at either.',
          zh: '传统上解读为僵持：两个选项势均力敌，而自己哪一个都不愿细看。',
        },
        reversed: {
          en: 'Reversed, it points to the blindfold coming off, and to a decision that can no longer be postponed.',
          zh: '逆位时，它指向蒙眼布被摘下，以及一个不能再拖的决定。',
        },
      },
      prompt: {
        en: 'What would you need to know or admit in order to choose?',
        zh: '要做出选择，你还需要知道什么，或者承认什么？',
      },
    },
    three: {
      upright: { en: ['heartache', 'sorrow', 'painful truth', 'grief'], zh: ['心痛', '悲伤', '刺痛的真相', '哀恸'] },
      reversed: { en: ['mending', 'releasing pain', 'forgiveness'], zh: ['平复', '释放伤痛', '宽恕'] },
      meaning: {
        upright: {
          en: 'A card of heartache, traditionally read as a painful truth being felt honestly rather than pushed away.',
          zh: '一张关于心痛的牌，传统上解读为诚实地感受一个刺痛的真相，而不是把它推开。',
        },
        reversed: {
          en: 'Reversed, it draws attention to hurt beginning to ease, or to pain kept longer than it needs to be.',
          zh: '逆位时，它提醒留意开始缓解的伤痛，或是被留得太久的痛楚。',
        },
      },
      prompt: {
        en: 'What hurt needs to be acknowledged before it can ease?',
        zh: '哪一份伤痛，需要先被承认，才有机会缓解？',
      },
    },
    four: {
      upright: { en: ['rest', 'restoration', 'stillness', 'contemplation'], zh: ['休息', '休整', '安静', '沉思'] },
      reversed: { en: ['restlessness', 'running on empty', 'returning to activity'], zh: ['静不下来', '透支', '重新投入'] },
      meaning: {
        upright: {
          en: 'Traditionally read as a deliberate pause: rest and quiet so that the mind can settle.',
          zh: '传统上解读为有意的停顿：用休息和安静让头脑沉淀下来。',
        },
        reversed: {
          en: 'Reversed, it points to rest being postponed, or to stirring again after a quiet spell.',
          zh: '逆位时，它指向被一再推迟的休息，或是沉寂一阵之后的重新活动。',
        },
      },
      prompt: {
        en: 'What kind of rest do you actually need, and what keeps you from taking it?',
        zh: '你真正需要的是哪一种休息，是什么让你迟迟没有去休息？',
      },
    },
    five: {
      upright: { en: ['conflict', 'winning at a cost', 'tension', 'pride'], zh: ['冲突', '得不偿失', '紧张', '好胜'] },
      reversed: { en: ['reconciliation', 'letting it go', 'lingering resentment'], zh: ['和解', '不再计较', '余怨未消'] },
      meaning: {
        upright: {
          en: 'A card of hollow victory, traditionally read as a conflict in which winning costs more than it gains.',
          zh: '一张关于空洞胜利的牌，传统上解读为一场赢了却得不偿失的冲突。',
        },
        reversed: {
          en: 'Reversed, it draws attention to wanting to make peace, or to resentment left over from an old dispute.',
          zh: '逆位时，它提醒留意想要和解的心意，或是旧日争执留下的怨气。',
        },
      },
      prompt: {
        en: 'In this disagreement, what matters more to you than being right?',
        zh: '在这场分歧里，有什么比争个对错更重要？',
      },
    },
    six: {
      upright: { en: ['transition', 'moving on', 'calmer waters', 'gradual change'], zh: ['过渡', '向前走', '渐趋平静', '缓慢的改变'] },
      reversed: { en: ['unfinished business', 'resisting transition', 'carrying baggage'], zh: ['未了之事', '抗拒过渡', '背着旧包袱'] },
      meaning: {
        upright: {
          en: 'Traditionally read as a quiet passage away from difficulty towards calmer water, carrying what was learnt.',
          zh: '传统上解读为安静地驶离困境，去往更平静的水域，并带上学到的东西。',
        },
        reversed: {
          en: 'Reversed, it points to a crossing delayed, or to old baggage brought along for the journey.',
          zh: '逆位时，它指向被耽搁的渡程，或是一路带着的旧包袱。',
        },
      },
      prompt: {
        en: 'What are you moving away from, and what do you want to take with you?',
        zh: '你正在离开什么，又想带走什么？',
      },
    },
    seven: {
      upright: { en: ['strategy', 'evasion', 'acting alone', 'discretion'], zh: ['策略', '回避', '独自行动', '谨慎行事'] },
      reversed: { en: ['coming clean', 'rethinking a plan', 'self-deception'], zh: ['坦白', '重新考虑', '自我欺骗'] },
      meaning: {
        upright: {
          en: "A card of strategy and evasion, traditionally read as going one's own way quietly, not always openly.",
          zh: '一张关于策略与回避的牌，传统上解读为悄悄走自己的路，却未必光明磊落。',
        },
        reversed: {
          en: 'Reversed, it draws attention to coming clean, or to noticing where one has been fooling oneself.',
          zh: '逆位时，它提醒留意坦白的时机，或是察觉自己在哪里骗了自己。',
        },
      },
      prompt: {
        en: 'Where are you being less than straightforward, with others or with yourself?',
        zh: '对别人或对自己，你在哪里没有做到坦率？',
      },
    },
    eight: {
      upright: { en: ['feeling trapped', 'self-doubt', 'restriction', 'limiting beliefs'], zh: ['受困感', '自我怀疑', '受限', '自我设限'] },
      reversed: { en: ['new perspective', 'loosening', 'self-acceptance'], zh: ['新的视角', '松绑', '接纳自己'] },
      meaning: {
        upright: {
          en: 'Traditionally read as feeling hemmed in by thoughts: the bindings feel real, yet are looser than they seem.',
          zh: '传统上解读为被念头困住：束缚感觉很真实，其实比看上去松得多。',
        },
        reversed: {
          en: 'Reversed, it points to seeing a way out, and to loosening a belief that kept one still.',
          zh: '逆位时，它指向看见出路，并松开那个让自己动弹不得的想法。',
        },
      },
      prompt: {
        en: 'Which of your limits are facts, and which are assumptions?',
        zh: '你的种种限制里，哪些是事实，哪些只是假设？',
      },
    },
    nine: {
      upright: { en: ['worry', 'anxiety', 'night thoughts', 'rumination'], zh: ['忧虑', '焦虑', '深夜思绪', '反复思虑'] },
      reversed: { en: ['easing worry', 'reaching out', 'perspective'], zh: ['忧虑缓解', '向人倾诉', '看开一些'] },
      meaning: {
        upright: {
          en: 'A card of night-time worry, traditionally read as anxious thoughts that loom larger in the dark than by day.',
          zh: '一张关于深夜忧思的牌，传统上解读为在黑暗中显得比白天更大的焦虑念头。',
        },
        reversed: {
          en: 'Reversed, it draws attention to worry starting to ease, often once it is spoken aloud to someone.',
          zh: '逆位时，它提醒留意开始松动的忧虑，往往是在向人说出口之后。',
        },
      },
      prompt: {
        en: 'Which worry would look smaller if you wrote it down or shared it?',
        zh: '哪一桩心事，写下来或说出来之后会显得小一些？',
      },
    },
    ten: {
      upright: { en: ['exhaustion', 'an ending', 'rock bottom', 'letting go'], zh: ['精疲力竭', '告一段落', '跌到谷底', '放手'] },
      reversed: { en: ['getting back up', 'turning point', 'replaying the past'], zh: ['重新站起', '转折点', '反复回想'] },
      meaning: {
        upright: {
          en: 'Traditionally read as exhaustion at the end of a hard stretch; the dawn in the image hints that a low point is also a turning point.',
          zh: '传统上解读为一段艰难路程走到尽头时的精疲力竭；画面远处的曙光暗示，低谷也是转折之处。',
        },
        reversed: {
          en: 'Reversed, it points to getting up slowly after a low, or to replaying a painful ending.',
          zh: '逆位时，它指向低谷之后慢慢起身，或是一遍遍重温一个痛苦的结局。',
        },
      },
      prompt: {
        en: 'What are you too tired to keep carrying, and what would it mean to lay it down?',
        zh: '有什么是你已经累得扛不动的，把它放下对你意味着什么？',
      },
    },
    page: {
      upright: { en: ['curiosity', 'alertness', 'questions', 'new ideas'], zh: ['求知欲', '机敏', '发问', '新想法'] },
      reversed: { en: ['gossip', 'hasty words', 'all talk'], zh: ['闲言碎语', '出言草率', '光说不做'] },
      meaning: {
        upright: {
          en: 'A card of the keen mind, traditionally read as asking questions and watching closely before speaking.',
          zh: '一张关于敏锐头脑的牌，传统上解读为多问、细看，然后再开口。',
        },
        reversed: {
          en: 'Reversed, it draws attention to words that outpace thought, or to curiosity that turns into prying.',
          zh: '逆位时，它提醒留意快过思考的话语，或是变成打探的好奇。',
        },
      },
      prompt: {
        en: 'What question are you most curious about, and who could you ask?',
        zh: '你最想弄明白的问题是什么，可以去问谁？',
      },
    },
    knight: {
      upright: { en: ['directness', 'drive', 'quick thinking', 'ambition'], zh: ['直率', '冲劲', '思维敏捷', '进取'] },
      reversed: { en: ['recklessness', 'impatience', 'bluntness'], zh: ['鲁莽', '急躁', '言语生硬'] },
      meaning: {
        upright: {
          en: 'Traditionally read as charging ahead with an idea: quick, direct and determined to make a point.',
          zh: '传统上解读为带着想法向前冲：敏捷、直接，一心要把观点说透。',
        },
        reversed: {
          en: 'Reversed, it points to speed without care, or to bluntness that overlooks how words land.',
          zh: '逆位时，它指向只求快而不顾周全，或是不顾听者感受的直言。',
        },
      },
      prompt: {
        en: 'Where would slowing down make your point land better?',
        zh: '在哪件事上，放慢一点反而能让你的意思更好地传达？',
      },
    },
    queen: {
      upright: { en: ['clear thinking', 'honesty', 'independence', 'boundaries'], zh: ['头脑清晰', '诚实', '独立', '界线分明'] },
      reversed: { en: ['coldness', 'harsh judgement', 'guardedness'], zh: ['冷淡', '评判严苛', '心防过重'] },
      meaning: {
        upright: {
          en: 'A card of clear sight, traditionally read as honesty with kindness and boundaries drawn from experience.',
          zh: '一张关于清明洞察的牌，传统上解读为带着善意的诚实，以及由经验划出的界线。',
        },
        reversed: {
          en: 'Reversed, it draws attention to sharpness that wounds, or to distance kept for protection.',
          zh: '逆位时，它提醒留意伤人的锋利，或是为了自保而保持的距离。',
        },
      },
      prompt: {
        en: 'What truth could you tell more kindly, or hear more openly?',
        zh: '哪一句真话，你可以说得更温和，或者听得更敞开？',
      },
    },
    king: {
      upright: { en: ['intellect', 'fairness', 'clear judgement', 'principle'], zh: ['理智', '公正', '判断清晰', '原则'] },
      reversed: { en: ['rigidity', 'coldness', 'misused authority'], zh: ['僵硬', '冷漠', '滥用权威'] },
      meaning: {
        upright: {
          en: 'Traditionally read as reasoned authority: thinking clearly, speaking plainly and judging by principle.',
          zh: '传统上解读为讲理的权威：想得清楚，说得明白，依原则作判断。',
        },
        reversed: {
          en: 'Reversed, it points to logic used without warmth, or to rules applied too rigidly.',
          zh: '逆位时，它指向缺少温度的逻辑，或是执行得过于死板的规则。',
        },
      },
      prompt: {
        en: 'What would a fair and clear-headed view of this situation be?',
        zh: '对眼前这件事，一个公正而清醒的看法会是什么？',
      },
    },
  },

  // Pentacles (earth): work, resources, craft, daily life.
  pentacles: {
    ace: {
      upright: { en: ['opportunity', 'grounding', 'new foundation', 'practical start'], zh: ['机会', '踏实', '新的根基', '务实的开端'] },
      reversed: { en: ['missed opening', 'thin planning', 'shaky footing'], zh: ['错过时机', '规划不足', '根基不稳'] },
      meaning: {
        upright: {
          en: 'A card of the planted seed, traditionally read as a tangible opening that invites patient groundwork.',
          zh: '一张关于播种的牌，传统上解读为一个看得见摸得着的开端，需要耐心打好基础。',
        },
        reversed: {
          en: 'Reversed, it draws attention to an opening not yet taken up, or to plans that need firmer footing.',
          zh: '逆位时，它提醒留意尚未把握的机会，或是需要更稳固根基的计划。',
        },
      },
      prompt: {
        en: 'What small, practical seed could you plant today?',
        zh: '今天可以种下哪一颗小而实在的种子？',
      },
    },
    two: {
      upright: { en: ['juggling', 'adaptability', 'priorities', 'flexibility'], zh: ['兼顾', '灵活应变', '轻重缓急', '弹性'] },
      reversed: { en: ['overextension', 'disorganisation', 'dropped balls'], zh: ['摊子太大', '杂乱无章', '顾此失彼'] },
      meaning: {
        upright: {
          en: 'Traditionally read as keeping several things in motion at once, with a light touch and flexible timing.',
          zh: '传统上解读为同时照应好几件事，手法轻巧，节奏灵活。',
        },
        reversed: {
          en: 'Reversed, it points to juggling more than is manageable, and to the need to choose priorities.',
          zh: '逆位时，它指向手上的事已经多到接不住，需要分出轻重缓急。',
        },
      },
      prompt: {
        en: 'What are you juggling, and which item could wait?',
        zh: '你正同时兼顾哪些事，其中哪一件可以先放一放？',
      },
    },
    three: {
      upright: { en: ['teamwork', 'craft', 'learning', 'collaboration'], zh: ['团队协作', '手艺', '学习', '合作'] },
      reversed: { en: ['cross purposes', 'lack of recognition', 'isolated effort'], zh: ['各行其是', '缺少认可', '单打独斗'] },
      meaning: {
        upright: {
          en: 'A card of skilled collaboration, traditionally read as good work built by combining different abilities.',
          zh: '一张关于协作的牌，传统上解读为不同专长相互配合，共同把事情做好。',
        },
        reversed: {
          en: 'Reversed, it draws attention to people pulling in different directions, or to skill going unnoticed.',
          zh: '逆位时，它提醒留意各人朝不同方向使劲，或是没有被看见的手艺。',
        },
      },
      prompt: {
        en: 'Whose skills complement yours, and how could you work together better?',
        zh: '谁的长处能与你互补，你们可以怎样配合得更好？',
      },
    },
    four: {
      upright: { en: ['security', 'holding on', 'saving', 'caution'], zh: ['安全感', '守住', '积蓄', '谨慎'] },
      reversed: { en: ['loosening grip', 'generosity', 'fear of scarcity'], zh: ['松开手', '慷慨', '匮乏感'] },
      meaning: {
        upright: {
          en: 'Traditionally read as holding tightly to what one has: a wish for security that can turn into guarding.',
          zh: '传统上解读为紧紧握住已有的东西：对安全感的渴望，有时会变成处处设防。',
        },
        reversed: {
          en: "Reversed, it points to loosening the grip, or to noticing how fear of scarcity shapes one's choices.",
          zh: '逆位时，它指向松开紧握的手，或是察觉匮乏感怎样左右着自己的选择。',
        },
      },
      prompt: {
        en: 'What are you holding on to tightly, and what is that costing you?',
        zh: '你正紧紧抓着什么不放，这又让你付出了什么？',
      },
    },
    five: {
      upright: { en: ['hardship', 'feeling left out', 'scarcity', 'need for support'], zh: ['艰难', '被排除在外', '匮乏', '需要支持'] },
      reversed: { en: ['accepting help', 'easing hardship', 'renewed belonging'], zh: ['接受帮助', '困境缓解', '重获归属'] },
      meaning: {
        upright: {
          en: 'A card of lean times, traditionally read as feeling out in the cold while help may be nearer than it looks.',
          zh: '一张关于困顿的牌，传统上解读为感觉自己被留在寒风里，而援手也许比想象中更近。',
        },
        reversed: {
          en: 'Reversed, it draws attention to accepting support, and to a sense of belonging returning.',
          zh: '逆位时，它提醒留意接受帮助这件事，以及慢慢回来的归属感。',
        },
      },
      prompt: {
        en: 'Where could you ask for support that you have been doing without?',
        zh: '有哪些一直独自硬撑的地方，其实可以开口求助？',
      },
    },
    six: {
      upright: { en: ['generosity', 'giving and receiving', 'sharing', 'fairness'], zh: ['慷慨', '施与受', '分享', '公平'] },
      reversed: { en: ['strings attached', 'unequal exchange', 'one-sided giving'], zh: ['附带条件', '交换不对等', '单方面付出'] },
      meaning: {
        upright: {
          en: 'Traditionally read as the flow of giving and receiving, and the balance of power that sits within it.',
          zh: '传统上解读为施与受之间的流动，以及其中隐含的强弱平衡。',
        },
        reversed: {
          en: 'Reversed, it points to help that comes with conditions, or to an exchange that runs only one way.',
          zh: '逆位时，它指向带着条件的帮助，或是只朝一个方向流动的往来。',
        },
      },
      prompt: {
        en: 'Where do you give freely, and where do you find it hard to receive?',
        zh: '你在哪里能坦然付出，又在哪里难以坦然接受？',
      },
    },
    seven: {
      upright: { en: ['patience', 'assessment', 'long-term effort', 'tending growth'], zh: ['耐心', '评估', '长期投入', '照看成长'] },
      reversed: { en: ['impatience', 'misplaced effort', 'doubt about results'], zh: ['缺乏耐心', '用力不当', '怀疑成果'] },
      meaning: {
        upright: {
          en: 'A card of the patient gardener, traditionally read as pausing mid-task to assess what the effort is growing.',
          zh: '一张关于耐心耕耘的牌，传统上解读为在劳作途中停下来，看看付出正在长成什么。',
        },
        reversed: {
          en: 'Reversed, it draws attention to impatience with slow growth, or to effort that might be better placed elsewhere.',
          zh: '逆位时，它提醒留意对缓慢成长的不耐烦，或是也许该换个地方使的力气。',
        },
      },
      prompt: {
        en: 'Looking at what you have been tending, what is worth continuing?',
        zh: '回看你一直在照料的事，哪些值得继续下去？',
      },
    },
    eight: {
      upright: { en: ['diligence', 'practice', 'craftsmanship', 'attention to detail'], zh: ['勤勉', '练习', '匠心', '注重细节'] },
      reversed: { en: ['perfectionism', 'going through the motions', 'lack of focus'], zh: ['完美主义', '敷衍了事', '难以专注'] },
      meaning: {
        upright: {
          en: 'Traditionally read as steady practice: improving a skill through repeated, careful work.',
          zh: '传统上解读为踏实的练习：在一遍遍细致的重复里，把手艺磨得更好。',
        },
        reversed: {
          en: 'Reversed, it points to perfectionism, or to work done by rote with the interest gone out of it.',
          zh: '逆位时，它指向完美主义，或是失了兴致、只剩机械重复的劳作。',
        },
      },
      prompt: {
        en: 'Which skill would you like to deepen through regular practice?',
        zh: '你想通过日常练习，把哪一项本领练得更深？',
      },
    },
    nine: {
      upright: { en: ['self-reliance', 'comfort', 'enjoying results', 'refinement'], zh: ['自立', '舒适', '享受成果', '品味'] },
      reversed: { en: ['overwork', 'dependence', 'undervaluing oneself'], zh: ['过度操劳', '依赖', '低估自己'] },
      meaning: {
        upright: {
          en: "A card of earned ease, traditionally read as enjoying the results of one's own effort with quiet independence.",
          zh: '一张关于自足与从容的牌，传统上解读为独立而安然地享受自己努力得来的成果。',
        },
        reversed: {
          en: "Reversed, it draws attention to working without pause to enjoy, or to measuring one's worth by output alone.",
          zh: '逆位时，它提醒留意只顾劳作而不曾停下来享受，或是只用产出来衡量自己的价值。',
        },
      },
      prompt: {
        en: 'What have you built for yourself that you could take time to enjoy?',
        zh: '你为自己建立起来的东西里，有什么值得花时间好好享受？',
      },
    },
    ten: {
      upright: { en: ['legacy', 'family', 'lasting foundations', 'continuity'], zh: ['传承', '家族', '长久的根基', '延续'] },
      reversed: { en: ['family tension', 'short-term thinking', 'questioning tradition'], zh: ['家庭摩擦', '只看眼前', '质疑传统'] },
      meaning: {
        upright: {
          en: 'Traditionally read as what lasts across generations: family, shared resources and foundations built over time.',
          zh: '传统上解读为跨越世代而留存的东西：家人、共有的资源，以及日积月累打下的根基。',
        },
        reversed: {
          en: 'Reversed, it points to strain around family expectations, or to short-term thinking about long-term matters.',
          zh: '逆位时，它指向围绕家庭期待的紧张，或是用短期眼光看待长远的事。',
        },
      },
      prompt: {
        en: 'What would you like to build that outlasts the present moment?',
        zh: '你想建立些什么，能比眼下这一刻留得更久？',
      },
    },
    page: {
      upright: { en: ['study', 'diligence', 'new skill', 'practical curiosity'], zh: ['学习', '用功', '新技能', '务实的好奇心'] },
      reversed: { en: ['procrastination', 'lack of focus', 'unrealistic goals'], zh: ['拖延', '难以专注', '目标不切实际'] },
      meaning: {
        upright: {
          en: 'A card of the willing student, traditionally read as approaching a practical goal with care and patience.',
          zh: '一张关于好学的牌，传统上解读为以认真和耐心，着手一个务实的目标。',
        },
        reversed: {
          en: 'Reversed, it draws attention to plans that stay on paper, or to attention drifting from the task.',
          zh: '逆位时，它提醒留意停留在纸面上的计划，或是从手头的事上飘走的注意力。',
        },
      },
      prompt: {
        en: 'What would you like to learn, and what is the first lesson?',
        zh: '你想学会什么，第一课又该从哪里开始？',
      },
    },
    knight: {
      upright: { en: ['reliability', 'routine', 'persistence', 'thoroughness'], zh: ['可靠', '规律', '持之以恒', '周全'] },
      reversed: { en: ['stagnation', 'boredom', 'excessive caution'], zh: ['停滞', '乏味', '过于谨慎'] },
      meaning: {
        upright: {
          en: 'Traditionally read as steady, methodical progress: doing the work reliably, one careful step at a time.',
          zh: '传统上解读为稳健而有条理的推进：一步一个脚印，把该做的事可靠地做完。',
        },
        reversed: {
          en: 'Reversed, it points to routine that has become a rut, or to caution that keeps things from moving.',
          zh: '逆位时，它指向已经变成窠臼的例行公事，或是让事情停滞不前的谨慎。',
        },
      },
      prompt: {
        en: 'Which steady habit serves you well, and which has become a rut?',
        zh: '哪一种稳定的习惯对你有益，哪一种已经成了窠臼？',
      },
    },
    queen: {
      upright: { en: ['nurture', 'practicality', 'comfort', 'resourcefulness'], zh: ['照料', '务实', '安适', '持家有方'] },
      reversed: { en: ['self-neglect', 'overstretching', 'work and home imbalance'], zh: ['忽略自己', '操持过度', '工作与家失衡'] },
      meaning: {
        upright: {
          en: 'A card of practical care, traditionally read as creating comfort and looking after daily needs with warmth.',
          zh: '一张关于务实关怀的牌，传统上解读为营造安适，带着温度照料日常所需。',
        },
        reversed: {
          en: 'Reversed, it draws attention to caring for everyone but oneself, or to home and work out of balance.',
          zh: '逆位时，它提醒留意照顾了所有人却漏了自己，或是家与工作之间的失衡。',
        },
      },
      prompt: {
        en: 'How could you offer yourself the same practical care you give others?',
        zh: '怎样把你给别人的那份实实在在的照顾，也给自己一份？',
      },
    },
    king: {
      upright: { en: ['stewardship', 'steadiness', 'generosity', 'practical wisdom'], zh: ['经营有道', '稳重', '慷慨', '务实的智慧'] },
      reversed: { en: ['materialism', 'stubbornness', 'overwork'], zh: ['看重物质', '固执', '过度操劳'] },
      meaning: {
        upright: {
          en: 'Traditionally read as steady stewardship: managing resources wisely and offering security with generosity.',
          zh: '传统上解读为稳健的经营：善用资源，以慷慨之心给人安稳。',
        },
        reversed: {
          en: 'Reversed, it points to measuring everything in material terms, or to holding stubbornly to one way of doing things.',
          zh: '逆位时，它指向凡事都用物质来衡量，或是固执地守着一种做法。',
        },
      },
      prompt: {
        en: 'What does being a good steward of your time and resources mean to you?',
        zh: '对你来说，好好经营自己的时间和资源意味着什么？',
      },
    },
  },
};

function majorCards(): TarotCard[] {
  return MAJOR_ARCANA.map(({ slug, ...rest }, number) => ({
    id: `major-${String(number).padStart(2, '0')}-${slug}`,
    arcana: 'major',
    number,
    suit: null,
    rank: null,
    element: null,
    ...rest,
  }));
}

function minorCards(suit: TarotSuit): TarotCard[] {
  return RANKS.map((rank, index) => ({
    id: `${suit}-${rank}`,
    arcana: 'minor',
    number: index + 1,
    suit,
    rank,
    element: SUIT_ELEMENT[suit],
    name: {
      en: `${RANK_NAMES[rank].en} of ${SUIT_NAMES[suit].en}`,
      zh: `${SUIT_NAMES[suit].zh}${RANK_NAMES[rank].zh}`,
    },
    ...MINOR_ARCANA[suit][rank],
  }));
}

/** All 78 cards: the major arcana 0–21, then wands, cups, swords and pentacles, each ace to king. */
export const TAROT_DECK: readonly TarotCard[] = [...majorCards(), ...SUITS.flatMap(minorCards)];
