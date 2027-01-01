/**
 * The ways into the share step, and what holds it: a button beside a line that can be a picture, one at the end of the
 * sheet, and the step itself, loaded the first time it is opened. Where nothing may be shared there is no button at all.
 */
import { Suspense, createContext, lazy, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { ReportLang } from '@ziwei/core';
import type { Look } from '../../lib/keepsake.js';
import type { PictureLook } from '../../lib/share-picture.js';
import type { ShareSource } from '../../lib/share-lines.js';
import { S } from './share-words.js';

const Step = lazy(() => import('./SharePicture.js'));
const PeekRow = lazy(() => import('./SharePicture.js').then((m) => ({ default: m.SharePeek })));

interface Sharing { lang: ReportLang; can: ReadonlySet<string>; open: (id?: string) => void }
const At = createContext<Sharing | null>(null);
const pictureLook = (look: Look, lang: ReportLang): PictureLook => (look === 'night' ? (lang === 'zh' ? 'bamboo' : 'parchment') : look);

const Mark = () => <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 15V4M8 7.5L12 3.5l4 4M5 12.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-6.5" /></svg>;

export function ShareHost({ source, look, children }: { source: ShareSource; look: Look; children: ReactNode }) {
  const [open, setOpen] = useState<{ id?: string } | null>(null);
  const sharing = useMemo<Sharing | null>(() => {
    const can = new Set(source.lines([]).map((l) => l.id));
    return can.size ? { lang: source.lang, can, open: (id) => setOpen(id ? { id } : {}) } : null;
  }, [source]);
  return (
    <At.Provider value={sharing}>
      {children}
      {open && sharing && <Suspense fallback={null}><Step source={source} start={open.id} look={pictureLook(look, source.lang)} onClose={() => setOpen(null)} /></Suspense>}
    </At.Provider>
  );
}

/** Beside a line of the sheet. Not in what is saved or printed (lib/keepsake.ts takes out [data-page-only]). */
export function ShareSpot({ id }: { id: string }) {
  const s = useContext(At);
  return s?.can.has(id) ? <p className="sc-spot" data-page-only=""><button type="button" onClick={() => s.open(id)}><Mark />{S.spot[s.lang]}</button></p> : null;
}

export function ShareButton({ className = 'chip-btn' }: { className?: string }) {
  const s = useContext(At);
  return s ? <button type="button" className={className} onClick={() => s.open()}><Mark />{S.open[s.lang]}</button> : null;
}

/** After the last line of the sheet. Its pictures are drawn once it comes into view. */
export function ShareEnd({ source, look }: { source: ShareSource; look: Look }) {
  const s = useContext(At);
  const at = useRef<HTMLElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (!at.current || near || typeof IntersectionObserver === 'undefined') return;
    const see = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && setNear(true), { rootMargin: '300px' });
    see.observe(at.current);
    return () => see.disconnect();
  }, [near]);
  if (!s) return null;
  return (
    <section ref={at} className="ny-box sh-end">
      <div><h3>{S.end[s.lang]}</h3><p>{S.endSub[s.lang]}</p><ShareButton className="ny-gold" /></div>
      {near && <Suspense fallback={null}><PeekRow source={source} look={pictureLook(look, s.lang)} onOpen={s.open} /></Suspense>}
    </section>
  );
}
