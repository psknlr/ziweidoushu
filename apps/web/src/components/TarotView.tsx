/**
 * Tarot: a card of the day and question spreads, as a practice for reflection. The cards are drawn on this device
 * by the Tarot engine (@ziwei/core); a spread is kept as its seed, so it comes back exactly as drawn. The card
 * faces are drawn here from the card's number and suit: no deck artwork is used. A reading by ZiXi goes through
 * the ordinary chat, which is given the spread as text together with the engine's fixed reading rules.
 */
import { useEffect, useMemo, useState } from 'react';
import { ELEMENT_NAMES, SUIT_NAMES, TAROT_SPREADS, describeDraw, drawSummary, getSpread, restoreDraw, type DrawnCard, type StoredDraw, type TarotCard, type TarotSpread } from '@ziwei/core';
import { tr, useLang, type Lang } from '../lib/i18n.js';
import { profileStore } from '../lib/nourish-store.js';
import { personalStore, setLens } from '../lib/personal-store.js';
import { dailyCard, drawDailyCard, eraseTarot, newSeed, readingsStore, removeReading, saveReading, tarotStore } from '../lib/tarot-store.js';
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

function CardFace({ drawn, lang, small = false }: { drawn: DrawnCard; lang: Lang; small?: boolean }) {
  const { card, reversed } = drawn;
  const mark = card.arcana === 'major' ? (ROMAN[card.number] ?? String(card.number)) : (RANK_MARK[card.number] ?? String(card.number));
  const label = `${tr(lang, card.name)}${reversed ? (lang === 'zh' ? '（逆位）' : ' (reversed)') : ''}`;
  return (
    <div className={['tarot-card', card.suit ?? 'major', reversed ? 'reversed' : '', small ? 'small' : ''].filter(Boolean).join(' ')} role="img" aria-label={label}>
      <div className="tarot-card-inner">
        <span className="tarot-card-mark">{mark}</span>
        <span className="tarot-card-emblem">
          <SuitMark card={card} />
        </span>
        <span className="tarot-card-name">{tr(lang, card.name)}</span>
      </div>
    </div>
  );
}

function CardBack({ small = false }: { small?: boolean }) {
  return (
    <div className={small ? 'tarot-card back small' : 'tarot-card back'} aria-hidden="true">
      <div className="tarot-card-inner" />
    </div>
  );
}

/** One drawn card with its position, keywords, the traditional reading and the question it invites. */
function Reading({ drawn, lang, index }: { drawn: DrawnCard; lang: Lang; index?: number }) {
  const { card, reversed, position } = drawn;
  const zh = lang === 'zh';
  const words = (reversed ? card.reversed : card.upright)[lang];
  const meaning = tr(lang, reversed ? card.meaning.reversed : card.meaning.upright);
  const family = card.arcana === 'major' ? (zh ? '大阿尔卡那' : 'Major arcana') : card.suit && card.element ? `${tr(lang, SUIT_NAMES[card.suit])} · ${tr(lang, ELEMENT_NAMES[card.element])}` : '';
  return (
    <li className="tarot-reading">
      <CardFace drawn={drawn} lang={lang} small={index !== undefined} />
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

const when = (iso: string, lang: Lang): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(lang === 'zh' ? 'zh-CN' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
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
  const spread = getSpread(spreadId) ?? QUESTION_SPREADS[0];
  const draw = useMemo(() => (open ? restoreDraw(open) : null), [open]);
  const summary = useMemo(() => (draw ? drawSummary(draw) : null), [draw]);
  const tarotInPlan = !personal.off.includes('tarot');

  const turnOver = () => {
    drawDailyCard(today);
  };

  const deal = () => {
    if (!spread) return;
    const stored: StoredDraw = { spread: spread.id, seed: newSeed(), reversals: settings.reversals, at: new Date().toISOString(), question: question.trim().slice(0, 300) };
    saveReading(stored);
    setOpen(stored);
    window.requestAnimationFrame(() => document.getElementById('tarot-spread-title')?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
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
              <Reading drawn={daily} lang={lang} />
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
        ) : (
          <div className="tarot-daily-empty">
            <CardBack />
            <div>
              <p className="settings-text">{t('One card as a theme to carry through the day.', '抽一张牌，作为今天随身带着的一个主题。')}</p>
              <button type="button" className="btn primary" onClick={turnOver}>
                {t('Turn over today’s card', '翻开今日一牌')}
              </button>
            </div>
          </div>
        )}
      </section>

      <section className="panel" aria-labelledby="tarot-ask-title">
        <h2 id="tarot-ask-title">{t('A spread for a question', '为一个问题起牌')}</h2>
        <div className="tarot-spreads" role="radiogroup" aria-label={t('Spread', '牌阵')}>
          {QUESTION_SPREADS.map((s) => (
            <button key={s.id} type="button" role="radio" aria-checked={s.id === spreadId} className={s.id === spreadId ? 'tarot-spread on' : 'tarot-spread'} onClick={() => setSpreadId(s.id)}>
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
        <div className="btn-row">
          <button type="button" className="btn primary" onClick={deal}>
            {t('Shuffle and draw', '洗牌并抽牌')}
          </button>
        </div>
      </section>

      {draw && open && (
        <section className="panel" aria-labelledby="tarot-spread-title">
          <h2 id="tarot-spread-title">{tr(lang, getSpread(draw.spread)?.name ?? { en: 'Spread', zh: '牌阵' })}</h2>
          {open.question && <p className="tarot-question">{open.question}</p>}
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
                    {r.question ? ` · ${r.question}` : ''}
                  </small>
                </div>
                <div className="tarot-saved-actions">
                  <button type="button" className="chip-btn" onClick={() => setOpen(r)}>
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
              toast(t('Your Tarot data was deleted from this device.', '已从这台设备上删除你的塔罗数据。'), { tone: 'success' });
            }}
          >
            {t('Delete all my Tarot data', '删除我的全部塔罗数据')}
          </button>
        </section>
      )}
    </div>
  );
}
