/**
 * Tarot: a card of the day, question spreads and a card library, as a practice for reflection. The cards are drawn
 * on this device by the Tarot engine (@ziwei/core): the deck is shuffled, and either the person takes their own
 * cards from 35 laid face down, or the top cards are dealt at once. A spread is kept as its seed and the places
 * picked, so it comes back exactly as drawn. The card faces are drawn here from the card's number and suit: no deck
 * artwork is used. A reading by ZiXi goes through the ordinary chat, which is given the spread as text together
 * with the engine's fixed reading rules.
 */
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { ELEMENT_NAMES, SUIT_NAMES, TAROT_DECK, TAROT_SPREADS, TAROT_TABLE, dailySeed, describeDraw, drawSummary, getSpread, restoreDraw, tarotRng, type DrawnCard, type StoredDraw, type TarotCard, type TarotDraw, type TarotPosition, type TarotSpread, type TarotSuit } from '@ziwei/core';
import { copyText } from '../lib/clipboard.js';
import { tr, useLang, type Lang } from '../lib/i18n.js';
import { profileStore } from '../lib/nourish-store.js';
import { personalStore, setLens } from '../lib/personal-store.js';
import { SPREAD_LAYOUTS } from '../lib/tarot-layout.js';
import { dailyCard, drawDailyCard, eraseTarot, newSeed, readingsStore, removeReading, saveReading, tarotSettings, tarotStore, type DrawMode } from '../lib/tarot-store.js';
import { localDate } from '../lib/tasks.js';
import { toast } from '../lib/toast.js';
import '../tarot.css';

export interface TarotViewProps {
  /** the tab is on screen */
  active: boolean;
  /** hand a spread to the ZiXi chat for a reading */
  onAsk: (question: string) => void;
}

const ROMAN = ['0', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI'];
const RANK_MARK: Record<number, string> = { 1: 'A', 11: 'P', 12: 'Kn', 13: 'Q', 14: 'K' };
const QUESTION_SPREADS = TAROT_SPREADS.filter((s) => s.id !== 'single');

/** The suit emblem, drawn with a few strokes. */
function SuitMark({ card }: { card: TarotCard }) {
  const common = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  return (
    <svg viewBox="0 0 48 48" width="48" height="48" aria-hidden="true" focusable="false">
      {card.suit === 'wands' && (
        <g {...common}>
          <path d="M24 6v36" />
          <path d="M24 14c-5-1-8-4-9-8M24 20c5-1 8-4 9-8M24 28c-4-1-7-3-8-6" />
        </g>
      )}
      {card.suit === 'cups' && (
        <g {...common}>
          <path d="M12 10h24c0 10-5 16-12 16S12 20 12 10z" />
          <path d="M24 26v10M16 40h16" />
        </g>
      )}
      {card.suit === 'swords' && (
        <g {...common}>
          <path d="M24 5l3 6v19h-6V11z" />
          <path d="M15 30h18M24 30v10M21 42h6" />
        </g>
      )}
      {card.suit === 'pentacles' && (
        <g {...common}>
          <circle cx="24" cy="24" r="17" />
          <path d="M24 10l8.2 25.3L10.7 19.7h26.6L15.8 35.3z" />
        </g>
      )}
      {card.suit === null && (
        <g {...common}>
          <circle cx="24" cy="24" r="7" />
          <path d="M24 5v7M24 36v7M5 24h7M36 24h7M10.6 10.6l5 5M32.4 32.4l5 5M37.4 10.6l-5 5M15.6 32.4l-5 5" />
        </g>
      )}
    </svg>
  );
}

type CardSize = 'full' | 'small' | 'mini';

const markOf = (card: TarotCard): string => (card.arcana === 'major' ? (ROMAN[card.number] ?? String(card.number)) : (RANK_MARK[card.number] ?? String(card.number)));
const nameOf = (card: TarotCard, reversed: boolean, lang: Lang): string => `${tr(lang, card.name)}${reversed ? (lang === 'zh' ? '（逆位）' : ' (reversed)') : ''}`;
const familyOf = (card: TarotCard, lang: Lang): string => (card.arcana === 'major' ? (lang === 'zh' ? '大阿尔卡那' : 'Major arcana') : card.suit && card.element ? `${tr(lang, SUIT_NAMES[card.suit])} · ${tr(lang, ELEMENT_NAMES[card.element])}` : '');

/** A card face. `inside` marks a face that sits in a button which already says what the card is. */
function CardFace({ card, reversed, lang, size = 'full', inside = false, turned = false }: { card: TarotCard; reversed: boolean; lang: Lang; size?: CardSize; inside?: boolean; turned?: boolean }) {
  const classes = ['tarot-card', card.suit ?? 'major', reversed ? 'reversed' : '', size === 'full' ? '' : size, turned ? 'turned' : ''].filter(Boolean).join(' ');
  const said = inside ? ({ 'aria-hidden': true } as const) : ({ role: 'img', 'aria-label': nameOf(card, reversed, lang) } as const);
  return (
    <div className={classes} {...said}>
      <div className="tarot-card-inner">
        <span className="tarot-card-mark">{markOf(card)}</span>
        <span className="tarot-card-emblem">
          <SuitMark card={card} />
        </span>
        {size !== 'mini' && <span className="tarot-card-name">{tr(lang, card.name)}</span>}
      </div>
    </div>
  );
}

function CardBack({ size = 'full' }: { size?: CardSize }) {
  return (
    <div className={size === 'full' ? 'tarot-card back' : `tarot-card back ${size}`} aria-hidden="true">
      <div className="tarot-card-inner" />
    </div>
  );
}

/** One drawn card with its position, keywords, the traditional reading and the question it invites. */
function Reading({ drawn, lang, index, turned = false }: { drawn: DrawnCard; lang: Lang; index?: number; turned?: boolean }) {
  const { card, reversed, position } = drawn;
  const zh = lang === 'zh';
  const words = (reversed ? card.reversed : card.upright)[lang];
  const meaning = tr(lang, reversed ? card.meaning.reversed : card.meaning.upright);
  const family = familyOf(card, lang);
  return (
    <li className="tarot-reading" id={index !== undefined ? `tarot-reading-${index}` : undefined} tabIndex={index !== undefined ? -1 : undefined}>
      <CardFace card={card} reversed={reversed} lang={lang} size={index !== undefined ? 'small' : 'full'} turned={turned} />
      <div className="tarot-reading-text">
        <p className="tarot-position">
          {index !== undefined ? `${index + 1}. ` : ''}
          {tr(lang, position.name)}
          <small>{tr(lang, position.about)}</small>
        </p>
        <h3>
          {tr(lang, card.name)} <span className={reversed ? 'tarot-way reversed' : 'tarot-way'}>{reversed ? (zh ? '逆位' : 'reversed') : zh ? '正位' : 'upright'}</span>
        </h3>
        {family && <p className="tarot-family">{family}</p>}
        <p className="tarot-words">{words.join(zh ? '、' : ' · ')}</p>
        <p className="tarot-meaning">{meaning}</p>
        <p className="tarot-prompt">{tr(lang, card.prompt)}</p>
      </div>
    </li>
  );
}

/** A custom property for the stylesheet (React sets these through the element's style object). */
const vars = (values: Record<string, string | number>): CSSProperties => values as CSSProperties;

/**
 * The table for a hand pick: 35 cards face down. A tap takes a card for the next open position; a tap on a card
 * already taken puts it back. Which card lies where is decided by the shuffle; nothing is shown before the turn.
 */
function PickTable({ lang, seed, positions, picks, onToggle }: { lang: Lang; seed: number; positions: readonly TarotPosition[]; picks: readonly (number | null)[]; onToggle: (place: number) => void }) {
  const zh = lang === 'zh';
  // how each card happens to lie on the table: a slight turn, the same for a given shuffle
  const tilts = useMemo(() => {
    const rng = tarotRng(seed ^ 0x5bd1e995);
    return Array.from({ length: TAROT_TABLE }, () => Math.round((rng() * 6 - 3) * 10) / 10);
  }, [seed]);
  const total = positions.length;
  const nextAt = picks.indexOf(null);
  const next = nextAt >= 0 ? positions[nextAt] : undefined;
  const full = nextAt < 0;
  return (
    <>
      {total > 1 && (
        <ol className="tarot-slots" aria-label={zh ? '各个位置' : 'The positions'}>
          {positions.map((position, i) => {
            const filled = picks[i] !== null && picks[i] !== undefined;
            return (
              <li key={position.id} className={filled ? 'on' : i === nextAt ? 'next' : undefined}>
                <b>{i + 1}</b>
                {tr(lang, position.name)}
                <span className="tarot-sr">{filled ? (zh ? '（已选）' : ' (picked)') : i === nextAt ? (zh ? '（下一张）' : ' (next)') : ''}</span>
              </li>
            );
          })}
        </ol>
      )}
      <p className="tarot-pick-now" role="status">
        {next ? (
          <>
            <b>{total > 1 ? (zh ? `第 ${nextAt + 1} 张（共 ${total} 张）：${tr(lang, next.name)}` : `Card ${nextAt + 1} of ${total}: ${tr(lang, next.name)}`) : tr(lang, next.name)}</b>
            <small>{tr(lang, next.about)}</small>
          </>
        ) : (
          <b>{total > 1 ? (zh ? `${total} 张牌都选好了，准备好就翻开吧。` : `All ${total} cards are picked. Turn them over when you are ready.`) : zh ? '选好了，准备好就翻开吧。' : 'Your card is picked. Turn it over when you are ready.'}</b>
        )}
      </p>
      <div key={seed} className="tarot-table" role="group" aria-label={zh ? `${TAROT_TABLE} 张牌，牌背朝上` : `${TAROT_TABLE} cards, face down`}>
        {tilts.map((tilt, place) => {
          const order = picks.indexOf(place);
          const picked = order >= 0;
          const position = picked ? positions[order] : undefined;
          const label = zh
            ? `第 ${place + 1} 张牌${position ? `，已选为${total > 1 ? ` ${order + 1}. ` : ''}${tr(lang, position.name)}` : ''}`
            : `Card ${place + 1}${position ? `, picked for ${total > 1 ? `${order + 1}. ` : ''}${tr(lang, position.name)}` : ''}`;
          return (
            <button key={place} type="button" className={picked ? 'tarot-pick on' : 'tarot-pick'} style={vars({ '--tilt': tilt, '--i': place })} aria-pressed={picked} aria-disabled={full && !picked ? true : undefined} aria-label={label} onClick={() => onToggle(place)}>
              <CardBack size="mini" />
              {picked && total > 1 && <span className="tarot-pick-n">{order + 1}</span>}
            </button>
          );
        })}
      </div>
    </>
  );
}

/** The spread as it lies on the table. A card leads to its reading below. */
function SpreadMap({ draw, lang, turned }: { draw: TarotDraw; lang: Lang; turned: boolean }) {
  const zh = lang === 'zh';
  const layout = SPREAD_LAYOUTS[draw.spread];
  const go = (index: number) => {
    const target = document.getElementById(`tarot-reading-${index}`);
    target?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    target?.focus({ preventScroll: true });
  };
  return (
    <div className="tarot-map" style={{ aspectRatio: `${layout.cols * 5} / ${layout.rows * 8}`, maxWidth: `${Math.round(layout.cols * 88)}px` }} role="group" aria-label={zh ? '牌阵的摆法' : 'The spread as it is laid out'}>
      {draw.cards.map((drawn, index) => {
        const place = layout.places[index];
        if (!place) return null;
        const label = `${index + 1}. ${tr(lang, drawn.position.name)}${zh ? '：' : ': '}${nameOf(drawn.card, drawn.reversed, lang)}`;
        return (
          <button
            key={drawn.position.id}
            type="button"
            className={place.across ? 'tarot-map-card across' : 'tarot-map-card'}
            style={{ left: `${(place.x / layout.cols) * 100}%`, top: `${(place.y / layout.rows) * 100}%`, width: `${100 / layout.cols}%`, height: `${100 / layout.rows}%`, ...vars({ '--i': index }) }}
            aria-label={label}
            title={label}
            onClick={() => go(index)}
          >
            <CardFace card={drawn.card} reversed={drawn.reversed} lang={lang} size="mini" inside turned={turned} />
            <span className="tarot-map-n" aria-hidden="true">
              {index + 1}
            </span>
          </button>
        );
      })}
    </div>
  );
}

type Family = 'major' | TarotSuit;
const FAMILIES: readonly { id: Family; name: { en: string; zh: string } }[] = [
  { id: 'major', name: { en: 'Major arcana', zh: '大阿尔卡那' } },
  ...(['wands', 'cups', 'swords', 'pentacles'] as const).map((suit) => ({ id: suit, name: SUIT_NAMES[suit] })),
];

/** The whole deck to look through: what each card is traditionally read as, upright and reversed. */
function Library({ lang }: { lang: Lang }) {
  const zh = lang === 'zh';
  const [family, setFamily] = useState<Family>('major');
  const [cardId, setCardId] = useState<string | null>(null);
  const cards = useMemo(() => TAROT_DECK.filter((c) => (family === 'major' ? c.arcana === 'major' : c.suit === family)), [family]);
  const card = cards.find((c) => c.id === cardId) ?? null;
  const sep = zh ? '、' : ' · ';
  return (
    <section className="panel" aria-labelledby="tarot-library-title">
      <h2 id="tarot-library-title">{zh ? '78 张牌' : 'The 78 cards'}</h2>
      <p className="settings-text">{zh ? '查阅任意一张牌：它在传统上被怎样解读，正位与逆位各是什么主题。' : 'Look up any card: what it is traditionally read as, upright and reversed.'}</p>
      <div className="tarot-families" role="radiogroup" aria-label={zh ? '牌组' : 'Part of the deck'}>
        {FAMILIES.map((f) => (
          <button key={f.id} type="button" role="radio" aria-checked={f.id === family} className={f.id === family ? 'chip-btn active' : 'chip-btn'} onClick={() => setFamily(f.id)}>
            {tr(lang, f.name)}
          </button>
        ))}
      </div>
      <ul className="tarot-shelf" aria-label={zh ? '这一组的牌' : 'The cards of this part'}>
        {cards.map((c) => (
          <li key={c.id}>
            <button type="button" aria-pressed={c.id === cardId} aria-label={tr(lang, c.name)} onClick={() => setCardId(c.id === cardId ? null : c.id)}>
              <CardFace card={c} reversed={false} lang={lang} size="small" inside />
            </button>
          </li>
        ))}
      </ul>
      {card ? (
        <div className="tarot-reading tarot-lookup" role="region" aria-live="polite" aria-label={tr(lang, card.name)}>
          <div className="tarot-reading-text">
            <h3>{tr(lang, card.name)}</h3>
            <p className="tarot-family">{familyOf(card, lang)}</p>
            <p className="tarot-position">{zh ? '正位' : 'Upright'}</p>
            <p className="tarot-words">{card.upright[lang].join(sep)}</p>
            <p className="tarot-meaning">{tr(lang, card.meaning.upright)}</p>
            <p className="tarot-position">{zh ? '逆位' : 'Reversed'}</p>
            <p className="tarot-words">{card.reversed[lang].join(sep)}</p>
            <p className="tarot-meaning">{tr(lang, card.meaning.reversed)}</p>
            <p className="tarot-prompt">{tr(lang, card.prompt)}</p>
          </div>
        </div>
      ) : (
        <p className="field-note">{zh ? '点一张牌查看它的牌义。' : 'Choose a card to read about it.'}</p>
      )}
    </section>
  );
}

const when = (iso: string, lang: Lang): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(lang === 'zh' ? 'zh-CN' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

/** A table that is out: the shuffle it came from and, for each position, the place taken so far. */
interface Laying {
  kind: 'daily' | 'spread';
  spread: TarotSpread['id'];
  seed: number;
  picks: (number | null)[];
}

const intoView = (id: string): void => {
  window.requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
};

export function TarotView({ active, onAsk }: TarotViewProps) {
  const lang = useLang();
  const zh = lang === 'zh';
  const t = (en: string, zhText: string) => (zh ? zhText : en);
  const settings = tarotStore.use();
  const readings = readingsStore.use();
  const personal = personalStore.use();
  const nourish = profileStore.use();
  const [today, setToday] = useState(() => localDate(new Date()));
  useEffect(() => {
    if (active) setToday(localDate(new Date()));
  }, [active]);

  const daily = useMemo(() => dailyCard(settings, today), [settings, today]);
  const [spreadId, setSpreadId] = useState<TarotSpread['id']>('three');
  const [question, setQuestion] = useState('');
  const [open, setOpen] = useState<StoredDraw | null>(null);
  const [laying, setLaying] = useState<Laying | null>(null);
  /** what was turned over a moment ago (a spread's time, or 'daily'), so that it is shown turning */
  const [turned, setTurned] = useState<string | null>(null);
  const spread = getSpread(spreadId) ?? QUESTION_SPREADS[0];
  const draw = useMemo(() => (open ? restoreDraw(open) : null), [open]);
  const summary = useMemo(() => (draw ? drawSummary(draw) : null), [draw]);
  const tarotInPlan = !personal.off.includes('tarot');
  const byHand = settings.mode === 'pick';
  const layingDaily = laying?.kind === 'daily' ? laying : null;
  const layingSpread = laying?.kind === 'spread' ? laying : null;
  const layingPositions = (laying && getSpread(laying.spread)?.positions) || [];
  const allPicked = laying !== null && laying.picks.every((place) => place !== null);

  // a table laid for one day's card is not the next day's
  useEffect(() => {
    setLaying((l) => (l?.kind === 'daily' ? null : l));
  }, [today]);

  const setMode = (mode: DrawMode) => {
    tarotStore.set({ ...settings, mode });
    if (mode === 'quick') setLaying(null);
  };

  const toggle = (place: number) =>
    setLaying((l) => {
      if (!l) return l;
      const held = l.picks.indexOf(place);
      if (held >= 0) return { ...l, picks: l.picks.map((p, i) => (i === held ? null : p)) };
      const free = l.picks.indexOf(null);
      return free < 0 ? l : { ...l, picks: l.picks.map((p, i) => (i === free ? place : p)) };
    });

  const layDaily = () => {
    const { salt } = tarotSettings();
    setLaying({ kind: 'daily', spread: 'single', seed: dailySeed(today, salt), picks: [null] });
  };

  const turnDaily = (pick?: number) => {
    drawDailyCard(today, pick);
    setLaying(null);
    setTurned('daily');
  };

  const show = (stored: StoredDraw) => {
    saveReading(stored);
    setOpen(stored);
    setTurned(stored.at);
    setLaying(null);
    intoView('tarot-spread-title');
  };

  /** quick draw: the top cards of a fresh shuffle */
  const deal = () => {
    if (!spread) return;
    show({ spread: spread.id, seed: newSeed(), reversals: settings.reversals, at: new Date().toISOString(), question: question.trim().slice(0, 300) });
  };

  /** by hand: a fresh shuffle, 35 cards face down */
  const layOut = () => {
    if (!spread) return;
    setLaying({ kind: 'spread', spread: spread.id, seed: newSeed(), picks: spread.positions.map(() => null) });
    intoView('tarot-table-title');
  };

  const turnSpread = () => {
    if (!layingSpread || !allPicked) return;
    show({ spread: layingSpread.spread, seed: layingSpread.seed, reversals: settings.reversals, picks: layingSpread.picks as number[], at: new Date().toISOString(), question: question.trim().slice(0, 300) });
  };

  const chooseSpread = (id: TarotSpread['id']) => {
    setSpreadId(id);
    // the table stays out for the other spread; the cards taken go back
    setLaying((l) => (l?.kind === 'spread' && l.spread !== id ? { ...l, spread: id, picks: (getSpread(id)?.positions ?? []).map(() => null) } : l));
  };

  const askDaily = () => {
    if (!daily) return;
    const line = describeDraw({ spread: 'single', seed: 0, reversals: settings.reversals, cards: [daily] }, lang);
    onAsk(t(`Please help me reflect on my tarot card of the day.\n\n${line}`, `请陪我想一想今天抽到的这张塔罗牌。\n\n${line}`));
  };

  const askSpread = () => {
    if (!draw || !open) return;
    const name = tr(lang, getSpread(draw.spread)?.name ?? { en: draw.spread, zh: draw.spread });
    const q = open.question ? t(`My question: ${open.question}\n\n`, `我的问题：${open.question}\n\n`) : '';
    onAsk(t(`Please read this tarot spread for me (${name}).\n\n${q}${describeDraw(draw, 'en')}`, `请为我解读这组塔罗牌（${name}）。\n\n${q}${describeDraw(draw, 'zh')}`));
  };

  const copySpread = async () => {
    if (!draw || !open) return;
    const name = tr(lang, getSpread(draw.spread)?.name ?? { en: draw.spread, zh: draw.spread });
    const head = [t(`Tarot: ${name}`, `塔罗：${name}`), when(open.at, lang), open.question].filter(Boolean).join('\n');
    const ok = await copyText(`${head}\n\n${describeDraw(draw, lang)}`);
    toast(ok ? t('Spread copied.', '已复制这组牌。') : t('Could not copy the spread.', '复制没有成功。'), { tone: ok ? 'success' : 'error' });
  };

  return (
    <div className="view-stack tarot-root">
      <section className="panel" aria-labelledby="tarot-title">
        <h2 id="tarot-title">{t('Tarot', '塔罗')}</h2>
        <p className="settings-text">
          {t(
            'Tarot here is a practice for reflection. The cards are shuffled at random on your device; they do not predict events, and they are no basis for a medical, legal or financial decision. Read a card as a question put to you, and keep what is useful.',
            '这里的塔罗是一种自我反思的练习。牌在你的设备上随机洗出；它不预言任何事件，也不能作为医疗、法律或财务决定的依据。把每张牌当作向你提出的一个问题，留下对你有用的部分。',
          )}
        </p>
        <div className="tarot-mode">
          <span id="tarot-mode-label">{t('How the cards are drawn', '抽牌方式')}</span>
          <div className="seg small" role="radiogroup" aria-labelledby="tarot-mode-label">
            <button type="button" role="radio" aria-checked={byHand} className={byHand ? 'seg-btn active' : 'seg-btn'} onClick={() => setMode('pick')}>
              {t('Pick by hand', '亲手选牌')}
            </button>
            <button type="button" role="radio" aria-checked={!byHand} className={byHand ? 'seg-btn' : 'seg-btn active'} onClick={() => setMode('quick')}>
              {t('Quick draw', '快速抽牌')}
            </button>
          </div>
        </div>
        <p className="field-note">
          {byHand
            ? t(`After the shuffle, ${TAROT_TABLE} cards are laid face down and you take your own, one for each position.`, `洗牌之后摊开 ${TAROT_TABLE} 张牌背，由你亲手为每个位置选一张。`)
            : t('After the shuffle, the top cards are dealt at once.', '洗牌之后，直接发出最上面的几张。')}
        </p>
        <label className="tarot-check">
          <input type="checkbox" checked={settings.reversals} onChange={(e) => tarotStore.set({ ...settings, reversals: e.target.checked })} />
          <span>{t('Use reversed cards', '使用逆位牌')}</span>
        </label>
      </section>

      <section className="panel" aria-labelledby="tarot-daily-title">
        <h2 id="tarot-daily-title">{t('Card of the day', '今日一牌')}</h2>
        {daily ? (
          <>
            <ul className="tarot-readings single">
              <Reading drawn={daily} lang={lang} turned={turned === 'daily'} />
            </ul>
            <div className="btn-row">
              <button type="button" className="btn primary" onClick={askDaily}>
                {t('Reflect on it with ZiXi', '和紫析聊聊这张牌')}
              </button>
            </div>
            {nourish && (
              <label className="tarot-check">
                <input type="checkbox" checked={tarotInPlan} onChange={(e) => setLens('tarot', e.target.checked)} />
                <span>
                  {t('Show this card as a theme in my personal plan', '在我的个人方案中把这张牌显示为今日主题')}
                  <small>{t('A theme to think about only: a card never chooses a food, a drink or an exercise.', '仅作为供思考的主题：牌不会替你选择任何食物、茶饮或运动。')}</small>
                </span>
              </label>
            )}
            <p className="field-note">{t('The card stays the same all day and changes tomorrow.', '这张牌全天不变，明天更换。')}</p>
          </>
        ) : layingDaily ? (
          <div className="tarot-lay">
            <p className="settings-text">{t(`Today's deck is shuffled and ${TAROT_TABLE} cards lie face down. Take the one that draws you; tap it again to put it back.`, `今天的牌已经洗好，摊开了 ${TAROT_TABLE} 张牌背。凭感觉选一张；再点一次可以放回。`)}</p>
            <PickTable lang={lang} seed={layingDaily.seed} positions={layingPositions} picks={layingDaily.picks} onToggle={toggle} />
            <div className="btn-row">
              <button type="button" className="btn primary" disabled={!allPicked} onClick={() => turnDaily(layingDaily.picks[0] ?? undefined)}>
                {t('Turn it over', '翻开这张牌')}
              </button>
              <button type="button" className="btn ghost" onClick={() => setLaying(null)}>
                {t('Not now', '先不选')}
              </button>
            </div>
          </div>
        ) : (
          <div className="tarot-daily-empty">
            <CardBack />
            <div>
              <p className="settings-text">{t('One card as a theme to carry through the day.', '抽一张牌，作为今天随身带着的一个主题。')}</p>
              <button type="button" className="btn primary" onClick={byHand ? layDaily : () => turnDaily()}>
                {byHand ? t('Pick today’s card', '挑选今日一牌') : t('Turn over today’s card', '翻开今日一牌')}
              </button>
            </div>
          </div>
        )}
      </section>

      <section className="panel" aria-labelledby="tarot-ask-title">
        <h2 id="tarot-ask-title">{t('A spread for a question', '为一个问题起牌')}</h2>
        <div className="tarot-spreads" role="radiogroup" aria-label={t('Spread', '牌阵')}>
          {QUESTION_SPREADS.map((s) => (
            <button key={s.id} type="button" role="radio" aria-checked={s.id === spreadId} className={s.id === spreadId ? 'tarot-spread on' : 'tarot-spread'} onClick={() => chooseSpread(s.id)}>
              <b>
                {tr(lang, s.name)} <small>{t(`${s.positions.length} cards`, `${s.positions.length} 张`)}</small>
              </b>
              <span>{tr(lang, s.about)}</span>
            </button>
          ))}
        </div>
        <label className="tarot-label">
          {t('Your question (optional)', '你的问题（可不填）')}
          <textarea rows={2} maxLength={300} value={question} placeholder={t('An open question works best, for example: what should I keep in mind about this change?', '开放式的问题最合适，例如：面对这次变动，我该留意什么？')} onChange={(e) => setQuestion(e.target.value)} />
        </label>
        <p className="field-note">{t('The question stays on this device with the spread. It goes to the AI service only if you ask ZiXi for a reading.', '问题与牌阵一起保存在本设备。只有当你请紫析解读时，它才会发送给 AI 服务。')}</p>
        {layingSpread ? (
          <div className="tarot-lay">
            <h3 id="tarot-table-title">{t(`Pick ${layingPositions.length} cards`, `请亲手选 ${layingPositions.length} 张牌`)}</h3>
            <p className="settings-text">
              {t(
                `The deck is shuffled and ${TAROT_TABLE} cards lie face down. Hold your question in mind and take the cards that draw you, in the order of the positions. Tap a card again to put it back.`,
                `牌已经洗好，摊开了 ${TAROT_TABLE} 张牌背。心里想着你的问题，凭感觉依次点选，顺序对应各个位置；再点一次可以放回。`,
              )}
            </p>
            <PickTable lang={lang} seed={layingSpread.seed} positions={layingPositions} picks={layingSpread.picks} onToggle={toggle} />
            <div className="btn-row">
              <button type="button" className="btn primary" disabled={!allPicked} onClick={turnSpread}>
                {t('Turn the cards over', '翻开这些牌')}
              </button>
              <button type="button" className="btn ghost" onClick={layOut}>
                {t('Shuffle again', '重新洗牌')}
              </button>
              <button type="button" className="btn ghost" onClick={() => setLaying(null)}>
                {t('Put the cards away', '收起牌')}
              </button>
            </div>
          </div>
        ) : (
          <div className="btn-row">
            <button type="button" className="btn primary" onClick={byHand ? layOut : deal}>
              {byHand ? t(`Shuffle and lay out ${TAROT_TABLE} cards`, `洗牌并摊开 ${TAROT_TABLE} 张`) : t('Shuffle and draw', '洗牌并抽牌')}
            </button>
          </div>
        )}
      </section>

      {draw && open && (
        <section className="panel" aria-labelledby="tarot-spread-title">
          <h2 id="tarot-spread-title">{tr(lang, getSpread(draw.spread)?.name ?? { en: 'Spread', zh: '牌阵' })}</h2>
          {open.question && <p className="tarot-question">{open.question}</p>}
          <SpreadMap key={open.at} draw={draw} lang={lang} turned={turned === open.at} />
          <ol className="tarot-readings">
            {draw.cards.map((drawn, index) => (
              <Reading key={drawn.position.id} drawn={drawn} lang={lang} index={index} />
            ))}
          </ol>
          {summary && draw.cards.length > 1 && (
            <p className="field-note">
              {t(
                `In this spread: ${summary.majors} major arcana, ${summary.reversed} reversed; fire ${summary.elements.fire}, water ${summary.elements.water}, air ${summary.elements.air}, earth ${summary.elements.earth}.`,
                `这组牌中：大阿尔卡那 ${summary.majors} 张，逆位 ${summary.reversed} 张；火 ${summary.elements.fire}、水 ${summary.elements.water}、风 ${summary.elements.air}、土 ${summary.elements.earth}。`,
              )}
            </p>
          )}
          <div className="btn-row">
            <button type="button" className="btn primary" onClick={askSpread}>
              {t('Ask ZiXi to read this spread', '请紫析解读这组牌')}
            </button>
            <button type="button" className="btn ghost" onClick={() => void copySpread()}>
              {t('Copy as text', '复制文字')}
            </button>
            <button type="button" className="btn ghost" onClick={() => setOpen(null)}>
              {t('Close', '收起')}
            </button>
          </div>
        </section>
      )}

      {readings.length > 0 && (
        <section className="panel" aria-labelledby="tarot-saved-title">
          <h2 id="tarot-saved-title">{t('Earlier spreads', '之前的牌阵')}</h2>
          <ul className="tarot-saved">
            {[...readings].reverse().map((r) => (
              <li key={`${r.at}-${r.seed}`}>
                <div>
                  <b>{tr(lang, getSpread(r.spread)?.name ?? { en: r.spread, zh: r.spread })}</b>
                  <small>
                    {when(r.at, lang)}
                    {r.picks ? t(' · picked by hand', ' · 亲手选牌') : ''}
                    {r.question ? ` · ${r.question}` : ''}
                  </small>
                </div>
                <div className="tarot-saved-actions">
                  <button
                    type="button"
                    className="chip-btn"
                    onClick={() => {
                      setOpen(r);
                      setTurned(null);
                      intoView('tarot-spread-title');
                    }}
                  >
                    {t('Open', '打开')}
                  </button>
                  <button
                    type="button"
                    className="chip-btn danger"
                    aria-label={t(`Delete the spread of ${when(r.at, lang)}`, `删除 ${when(r.at, lang)} 的牌阵`)}
                    onClick={() => {
                      removeReading(r.at);
                      if (open?.at === r.at) setOpen(null);
                      toast(t('Spread deleted.', '已删除这组牌。'), { tone: 'success' });
                    }}
                  >
                    {t('Delete', '删除')}
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <p className="field-note">{t('The last 20 spreads are kept on this device only.', '仅在本设备保留最近 20 组牌。')}</p>
          <button
            type="button"
            className="chip-btn danger"
            onClick={() => {
              eraseTarot();
              setOpen(null);
              setLaying(null);
              toast(t('Your Tarot data was deleted from this device.', '已从这台设备上删除你的塔罗数据。'), { tone: 'success' });
            }}
          >
            {t('Delete all my Tarot data', '删除我的全部塔罗数据')}
          </button>
        </section>
      )}

      <Library lang={lang} />
    </div>
  );
}
