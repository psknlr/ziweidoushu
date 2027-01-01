/**
 * Finding one's way in a long sheet: a bar that stays at the foot of the window while the sheet is read, with how far one
 * has come, the part one is in, a list of all of them, and the way to the share step. The parts are read off the sheet
 * itself, so that the list can never name one that is not there.
 */
import { useEffect, useRef, useState, type RefObject } from 'react';
import type { ReportLang } from '@ziwei/core';
import { ShareButton } from './Share.js';
import { S } from './share-words.js';
import './share.css';

interface Stop { id: string; title: string }
/** The parts of a sheet, in order: every section with an id and a heading. */
export function stopsOf(sheet: ParentNode): Stop[] {
  return [...sheet.querySelectorAll<HTMLElement>('.sc-stop[id]')].map((el) => ({ id: el.id, title: el.dataset.title || el.querySelector('h2')?.textContent || '' })).filter((s) => s.title);
}
const still = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
/** To a part of the sheet, without an entry in the browser's history for each. */
export function goTo(root: ParentNode | null, id: string): void {
  const el = root?.querySelector<HTMLElement>(`#${CSS.escape(id)}`);
  if (!el) return;
  el.scrollIntoView({ behavior: still() ? 'auto' : 'smooth', block: 'start' });
  el.tabIndex = -1;
  el.focus({ preventScroll: true });
}

export function Guide({ at, lang, mark }: { at: RefObject<HTMLElement | null>; lang: ReportLang; /** changes when the sheet is drawn anew */ mark: string }) {
  const [stops, setStops] = useState<Stop[]>([]);
  const [here, setHere] = useState(0);
  const [far, setFar] = useState(0);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    const sheet = at.current;
    if (!sheet) return;
    const list = stopsOf(sheet);
    setStops(list);
    let waiting = 0;
    const look = () => {
      waiting = 0;
      const r = sheet.getBoundingClientRect();
      const tall = window.innerHeight;
      setFar(Math.min(1, Math.max(0, (tall * 0.6 - r.top) / Math.max(1, r.height))));
      let n = 0;
      list.forEach((s, i) => { if ((sheet.querySelector(`#${CSS.escape(s.id)}`)?.getBoundingClientRect().top ?? Infinity) < tall * 0.4) n = i; });
      setHere(n);
    };
    const later = () => { waiting ||= requestAnimationFrame(look); };
    look();
    window.addEventListener('scroll', later, { passive: true });
    window.addEventListener('resize', later);
    return () => { cancelAnimationFrame(waiting); window.removeEventListener('scroll', later); window.removeEventListener('resize', later); };
  }, [at, mark]);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', away);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', away); };
  }, [open]);
  if (stops.length < 2) return null;
  return (
    <nav ref={box} className="ny-guide" aria-label={S.menu[lang]}>
      {open && <ol>{stops.map((s, i) => <li key={s.id}><button type="button" aria-current={i === here ? 'true' : undefined} onClick={() => { setOpen(false); goTo(at.current, s.id); }}>{s.title}</button></li>)}</ol>}
      <i aria-hidden="true"><b style={{ width: `${Math.round(far * 100)}%` }} /></i>
      <button type="button" className="ny-guide-here" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" /></svg>
        <span>{stops[here]?.title}</span>
      </button>
      <ShareButton className="ny-guide-share" />
    </nav>
  );
}
