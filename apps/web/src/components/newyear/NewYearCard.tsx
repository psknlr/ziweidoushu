/**
 * The way into the New Year edition from Chat and Today. In Today, someone who has a report sees this month of it.
 * Nothing is shown where the edition is off and there is nothing of theirs to open.
 */
import { useEffect, useMemo } from 'react';
import { tr, useLang } from '../../lib/i18n.js';
import { useTaoAccount } from '../../lib/taochronos.js';
import { readOffer, useNewYear } from '../../lib/newyear-status.js';
import { shelf, shelfOf } from '../../lib/newyear.js';
import type { NavigateTarget } from '../TodayView.js';
import { T, monthName } from './words.js';
import './newyear.css';

let asked = false;

export function NewYearCard({ place, onNavigate }: { place: 'chat' | 'today'; onNavigate: (target: NavigateTarget) => void }) {
  const lang = useLang();
  const { state, me } = useTaoAccount();
  const { balance, offer } = useNewYear();
  const all = shelf.use();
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

  const today = new Date();
  const month = report && place === 'today' && today.getFullYear() === 2027 ? report.report.months.find((m) => m.month === today.getMonth() + 1) : undefined;
  if (report && month) {
    return (
      <article className="ny-card month">
        <span className="ny-kicker">{tr(report.lang, T.name)} · {monthName(month.month, report.lang)}</span>
        <h3>{month.observation}</h3>
        <p>{month.action}</p>
        <button type="button" className="ny-text gold" onClick={open}>{tr(report.lang, T.view)} ›</button>
      </article>
    );
  }
  return (
    <button type="button" className="ny-card" onClick={open}>
      <span className="ny-moon" aria-hidden="true" />
      <span>
        <b>{writing ? tr(lang, T.cardWaiting) : report ? report.report.title : tr(lang, T.cardNew)}</b>
        <small>{writing ? tr(lang, T.cardWaitingSub) : report ? tr(lang, T.view) : tr(lang, T.cardNewSub)}</small>
      </span>
      <i aria-hidden="true">›</i>
    </button>
  );
}
