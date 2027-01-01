import { useLang } from '../../lib/i18n.js';
import type { NavigateTarget } from '../TodayView.js';

export function CastleEntry({ onNavigate, compact = false }: { onNavigate: (t: NavigateTarget) => void; compact?: boolean }) {
  const zh = useLang() === 'zh';
  const label = zh ? '进入城堡' : 'Enter castle';
  const note = zh ? '消消乐 · 不扣次数' : 'Match 3 · No credits used';
  return (
    <button type="button" className="ny-enter" aria-haspopup="dialog" aria-label={label + ' · ' + note}
      onClick={() => onNavigate({ view: 'discover', discover: 'newyear', castle: true })}>
      <svg viewBox="0 0 36 36" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinejoin="round" aria-hidden="true">
        <path d="M2 31h32M5 31V18h6v4h3V13h8v9h3v-4h6v13M3 18l5-10 5 10zm20 0 5-10 5 10zM12 13l6-11 6 11zM15 31v-4q3-6 6 0v4" />
        <path d="M8 21v4m20-4v4m-10-9v3" strokeLinecap="round"/>
      </svg>
      <span>{label}{!compact && <small>{note}</small>}</span>
    </button>
  );
}
