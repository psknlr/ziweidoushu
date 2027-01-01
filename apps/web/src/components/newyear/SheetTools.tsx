/** Under a finished sheet: its look, and the ways to keep it. What is kept is the sheet itself, whole (lib/keepsake.ts). */
import { useRef, type ReactNode } from 'react';
import type { ReportLang } from '@ziwei/core';
import { LOOKS, canPrint, looks, printSheet, saveSheet, type Look } from '../../lib/keepsake.js';
import type { ShareSource } from '../../lib/share-lines.js';
import { Guide } from './Guide.js';
import { ShareButton, ShareEnd, ShareHost } from './Share.js';
import { T } from './words.js';

const LOOK_NAME = { parchment: T.lookParchment, bamboo: T.lookBamboo, night: T.lookNight };

export function LookChoice({ lang, look, onLook }: { lang: ReportLang; look: Look; onLook: (l: Look) => void }) {
  return (
    <div className="ny-looks" role="group" aria-label={T.look[lang]}>
      <span>{T.look[lang]}</span>
      {LOOKS.map((l) => <button key={l} type="button" className={`ny-look ${l}${look === l ? ' active' : ''}`} aria-pressed={look === l} onClick={() => onLook(l)}><i aria-hidden="true" />{LOOK_NAME[l][lang]}</button>)}
    </div>
  );
}

/** A sheet with the choice of its look above it and the ways to keep it below. `children` draws it in the look that is chosen. */
export function Kept({ lang, title, file, text, children, extra, share }: { lang: ReportLang; title: string; file: string; text?: (() => void) | undefined; children: (look: Look) => ReactNode; extra?: ReactNode; /** what may become a picture; absent: no share step */ share?: ShareSource | undefined }) {
  const look = looks.use()[lang];
  const at = useRef<HTMLDivElement>(null);
  const sheet = (): HTMLElement | null => at.current?.querySelector<HTMLElement>('.sc') ?? null;
  const body = (
    <>
      <LookChoice lang={lang} look={look} onLook={(l) => looks.set((s) => ({ ...s, [lang]: l }))} />
      {extra}
      <div ref={at}>{children(look)}</div>
      <Guide at={at} lang={lang} mark={`${title}:${look}`} />
      {share && <ShareEnd source={share} look={look} />}
      <div className="ny-row ny-tools">
        <ShareButton />
        <button type="button" className="chip-btn accent" onClick={() => { const s = sheet(); if (s) void saveSheet(s, file, { title, lang, look }); }}>{T.savePage[lang]}</button>
        {canPrint() && <button type="button" className="chip-btn" onClick={() => { const s = sheet(); if (s) printSheet(s); }}>{T.savePrint[lang]}</button>}
        {text && <button type="button" className="chip-btn" onClick={text}>{T.saveText[lang]}</button>}
      </div>
    </>
  );
  return share ? <ShareHost source={share} look={look}>{body}</ShareHost> : body;
}
