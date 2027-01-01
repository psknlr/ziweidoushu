/**
 * The way into the New Year edition. It is the first thing on an empty chat and at the top of Today; over an open
 * conversation it is one line, which can be closed and comes back when there is something new to open. In Today, someone
 * who has a report sees this month of it. Nothing is shown where the edition is off and there is nothing of theirs to open.
 */
import { useEffect, useMemo, useState } from 'react';
import { tr, useLang } from '../../lib/i18n.js';
import { useTaoAccount } from '../../lib/taochronos.js';
import { readOffer, useNewYear } from '../../lib/newyear-status.js';
import { shelf, shelfOf } from '../../lib/newyear.js';
import { webReadingShop } from './ReadingPrices.js';
import { CastleEntry } from './CastleEntry.js';
import { IconClose } from '../Icons.js';
import type { NavigateTarget } from '../TodayView.js';
import { T, monthName } from './words.js';
import './newyear.css';

let asked = false;

/** What the line over a conversation was closed on: a report being written, or a new one, shows it again. */
const CLOSED = 'zixi.newyear.line.v1';
const closedOn = (): string | null => {
  try {
    return localStorage.getItem(CLOSED);
  } catch {
    return null;
  }
};

export function NewYearCard({ place, onNavigate }: { place: 'chat' | 'today' | 'line'; onNavigate: (target: NavigateTarget) => void }) {
  const lang = useLang();
  const { state, me } = useTaoAccount();
  const { balance, offer } = useNewYear();
  const all = shelf.use();
  const [closed, setClosed] = useState(closedOn);
  const mine = useMemo(() => shelfOf(all, state === 'in' ? (me?.user ?? null) : null), [all, state, me]);
  useEffect(() => {
    if (asked || state !== 'out') return;
    asked = true;
    void readOffer();
  }, [state]);
  const report = mine.reports[0];
  const writing = mine.waiting.some((w) => w.kind === 'report' && !w.ended);
  const on = (balance ?? offer)?.generationOn ?? false;
  if (!report && !writing && !on) return null;
  if (!report && !writing && balance?.gift === 'used' && !balance.report) return null; // used and deleted: nothing to open
  const open = () => onNavigate({ view: 'discover', discover: 'newyear' });

  const purchasable = webReadingShop() && state === 'in' && balance?.hasReport && !balance.unlimited && on && !writing;
  const shop = purchasable && <button type="button" className="ny-gold ny-shop-shortcut"
    onClick={() => onNavigate({ view: 'discover', discover: 'newyear', anchor: 'ny-shop' })}>
    {lang === 'zh' ? '购买深度解读 · ¥9.9 起' : 'Buy readings from ¥9.9'}
  </button>;
  const today = new Date();
  const month = report && place === 'today' && today.getFullYear() === 2027 ? report.report.months.find((m) => m.month === today.getMonth() + 1) : undefined;
  if (report && month) {
    return (
      <article className="ny-card month">
        <span className="ny-kicker">{tr(report.lang, T.name)} · {monthName(month.month, report.lang)}</span>
        <h3>{month.observation}</h3>
        <p>{month.action}</p>
        {shop}
        <button type="button" className="ny-text gold" onClick={open}>{tr(report.lang, T.view)} ›</button>
        <CastleEntry onNavigate={onNavigate} />
      </article>
    );
  }
  const title = writing ? tr(lang, T.cardWaiting) : report ? report.report.title : tr(lang, T.cardNew);
  if (place === 'line') {
    const now = writing ? 'writing' : report ? report.id : 'new';
    if (closed === now) return null;
    const close = () => {
      setClosed(now);
      try {
        localStorage.setItem(CLOSED, now);
      } catch {
        /* no room: it is closed until the page is opened again */
      }
    };
    return (
      <div className="ny-line">
        <button type="button" onClick={open}>
          <span className="ny-moon" aria-hidden="true" />
          <b>{title}</b>
          <i>{purchasable ? (lang === 'zh' ? '深度解读 ¥9.9 起' : 'Readings ¥9.9+') : tr(lang, T.cardOpen)} ›</i>
        </button>
        <CastleEntry compact onNavigate={onNavigate} />
        <button type="button" className="icon-btn sm" onClick={close} aria-label={tr(lang, T.cardClose)} title={tr(lang, T.cardClose)}>
          <IconClose size={16} />
        </button>
      </div>
    );
  }
  return (
    <article className="ny-card lead">
      <span className="ny-moon" aria-hidden="true" />
      <span className="ny-card-words">
        <span className="ny-kicker">{tr(lang, T.cardKicker)}</span>
        <b>{title}</b>
        {!report && <small>{tr(lang, writing ? T.cardWaitingSub : T.cardNewSub)}</small>}
      </span>
      {shop}
      <div className="ny-choices">
        <button type="button" className="ny-gold" onClick={open}>{writing || report ? tr(lang, writing ? T.cardOpen : T.view) : lang === 'zh' ? '直接解读' : 'Open outlook'}</button>
        <CastleEntry onNavigate={onNavigate} />
      </div>
    </article>
  );
}
