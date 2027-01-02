/**
 * The share step: choose a line, see the very picture that will be seen, then save it or hand it to the system's share
 * sheet. Loaded when it is first opened (Share.tsx), with the typefaces and grounds its pictures need.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { MemberKey } from '@ziwei/core';
import { copyText } from '../../lib/clipboard.js';
import { downloadBlob } from '../../lib/qr-card.js';
import { asBlob, canCopyPicture, makePicture, wayHere } from '../../lib/share-make.js';
import { PICTURE_H, PICTURE_SIZES, PICTURE_W, type PictureLook, type PictureSize } from '../../lib/share-picture.js';
import { SHARE_HOST, SHARE_LINK, pictureWords, whoLine, type LineKind, type ShareLine, type ShareSource } from '../../lib/share-lines.js';
import { toast } from '../../lib/toast.js';
import { S } from './share-words.js';
import { T } from './words.js';
import './share.css';

const kindOf = (k: LineKind, ours: boolean) => (k === 'old' ? S.kindOld : k === 'sign' ? S.kindSign : k === 'day' ? S.kindDay : k === 'title' ? (ours ? S.kindOurs : S.kindTitle) : ours ? S.kindAgree : S.kindTry);
const SIZE = { portrait: [S.portrait, S.portraitFor], story: [S.story, S.storyFor], square: [S.square, S.squareFor] } as const;

interface Made { url: string; file: File; canvas: HTMLCanvasElement }

export interface ShareFormProps {
  source: ShareSource; lines: ShareLine[]; line: ShareLine; onLine: (id: string) => void;
  look: PictureLook; onLook: (l: PictureLook) => void; size: PictureSize; onSize: (s: PictureSize) => void;
  name: string; onName: (n: string) => void; agreed: MemberKey[]; onAgreed: (a: MemberKey[]) => void;
  code: boolean; onCode: (on: boolean) => void; seen: boolean; onSeen: (on: boolean) => void;
}
/** What can be chosen: first what has to be read, then the look and the shape, then another line. Drawn from what it is given, so that a test can look at it. */
export function ShareForm(p: ShareFormProps) {
  const { lang } = p.source;
  const ours = !!p.source.members;
  const [all, setAll] = useState(false);
  // the title, the three old lines that stand alone best and two things to try; the rest when asked for
  const count: Partial<Record<LineKind, number>> = {};
  const shown = all ? p.lines : p.lines.filter((l) => (count[l.kind] = (count[l.kind] ?? 0) + 1) <= (l.kind === 'old' ? 3 : 2) || l.id === p.line.id);
  return (
    <div className="sh-form">
      {p.line.look && (
        <label className="ny-check sh-seen"><input type="checkbox" checked={p.seen} onChange={(e) => p.onSeen(e.target.checked)} />{(p.line.look === 'told' ? S.told : ours ? S.unknownUs : S.unknown)[lang]}</label>
      )}
      <fieldset>
        <legend>{S.look[lang]}</legend>
        <div className="ny-looks">
          {(['parchment', 'bamboo'] as const).map((l) => <button key={l} type="button" className={`ny-look ${l}${p.look === l ? ' active' : ''}`} aria-pressed={p.look === l} onClick={() => p.onLook(l)}><i aria-hidden="true" />{(l === 'bamboo' ? T.lookBamboo : T.lookParchment)[lang]}</button>)}
        </div>
      </fieldset>
      <fieldset>
        <legend>{S.size[lang]}</legend>
        <div className="sh-sizes">
          {PICTURE_SIZES.map((s) => (
            <button key={s} type="button" className={p.size === s ? 'on' : undefined} aria-pressed={p.size === s} onClick={() => p.onSize(s)}>
              <i aria-hidden="true" style={{ aspectRatio: `${PICTURE_W} / ${PICTURE_H[s]}` }} /><span><b>{SIZE[s][0][lang]}</b><small>{SIZE[s][1][lang]}</small></span>
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>{S.which[lang]}</legend>
        <div className="sh-lines">
          {shown.map((l) => (
            <label key={l.id} className={l.id === p.line.id ? 'on' : undefined}>
              <input type="radio" name="share-line" checked={l.id === p.line.id} onChange={() => p.onLine(l.id)} />
              <span><small>{kindOf(l.kind, ours)[lang]}</small>{l.words.line}</span>
            </label>
          ))}
        </div>
        {shown.length < p.lines.length && <button type="button" className="ny-text" onClick={() => setAll(true)}>{S.more[lang]}</button>}
      </fieldset>
      {p.source.noNames ? <p className="ny-fine">{S.noNames[lang]}</p> : p.source.members ? (
        <fieldset>
          <legend>{S.names[lang]}</legend>
          <div className="ny-chips">{p.source.members.map((m) => <label key={m.key} className="ny-check"><input type="checkbox" checked={p.agreed.includes(m.key)} onChange={(e) => p.onAgreed(e.target.checked ? [...p.agreed, m.key].sort() : p.agreed.filter((k) => k !== m.key))} />{m.name}</label>)}</div>
          <small>{S.namesNote[lang]}</small>
        </fieldset>
      ) : (
        <label className="sh-name">{S.name[lang]}<input type="text" maxLength={16} value={p.name} autoComplete="off" onChange={(e) => p.onName(e.target.value)} /><small>{S.nameNote[lang]}</small></label>
      )}
      <label className="ny-check"><input type="checkbox" checked={p.code} onChange={(e) => p.onCode(e.target.checked)} /><span>{S.code[lang]}<small>{S.codeNote[lang]}</small></span></label>
    </div>
  );
}

export default function SharePicture({ source, start, look: first, onClose }: { source: ShareSource; /** the line that was pressed */ start?: string | undefined; look: PictureLook; onClose: () => void }) {
  const { lang } = source;
  const [agreed, setAgreed] = useState<MemberKey[]>([]);
  const lines = useMemo(() => source.lines(agreed), [source, agreed]);
  const [id, setId] = useState(start);
  const line = lines.find((l) => l.id === id) ?? lines[0];
  const [look, setLook] = useState<PictureLook>(first);
  const [size, setSize] = useState<PictureSize>('portrait');
  const [name, setName] = useState('');
  const [code, setCode] = useState(true);
  const [seen, setSeen] = useState<string[]>([]);
  const [made, setMade] = useState<Made | null>(null);
  const [state, setState] = useState<'making' | 'ready' | 'failed'>('making');
  const [again, setAgain] = useState(0);
  const way = useMemo(wayHere, []);
  const head = useRef<HTMLHeadingElement>(null);
  const before = useRef<Element | null>(null);
  useEffect(() => {
    before.current = document.activeElement;
    head.current?.focus();
    const was = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = was;
      if (before.current instanceof HTMLElement) before.current.focus();
    };
  }, []);

  const who = source.members ? whoLine(source.members.filter((m) => agreed.includes(m.key)).map((m) => m.name), lang) : whoLine([name], lang);
  // the picture is made ahead of the press: a phone hands over a file only within the press that asked for it
  useEffect(() => {
    if (!line) return;
    let live = true;
    let url = '';
    setState('making');
    const wait = setTimeout(async () => {
      try {
        const canvas = await makePicture({ words: pictureWords(line, lang, { who, code, host: SHARE_HOST, ...(source.sample ? { sample: true } : {}) }), lang, look, size, code });
        const blob = await asBlob(canvas, 'image/jpeg');
        if (!live) return;
        // a picture that is pressed and held has to carry its own data: those browsers save nothing from a blob's address
        url = way === 'hold' ? canvas.toDataURL('image/jpeg', 0.93) : URL.createObjectURL(blob);
        setMade({ url, canvas, file: new File([blob], `zixi-2027-${size}.jpg`, { type: 'image/jpeg' }) });
        setState('ready');
      } catch {
        if (live) setState('failed');
      }
    }, 120);
    return () => {
      live = false;
      clearTimeout(wait);
      if (url.startsWith('blob:')) setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
  }, [line?.id, line?.words.line, lang, look, size, who, code, way, source.sample, again]);

  if (!line) return null;
  const cleared = !line.look || seen.includes(line.id);
  const ready = state === 'ready' && !!made && cleared;
  const save = () => {
    if (!ready) return;
    downloadBlob(made.file, made.file.name);
    toast(S.saved[lang], { tone: 'success' });
  };
  const share = async () => {
    if (!ready) return;
    try {
      // the picture alone: several apps drop the picture when words come with it
      await navigator.share({ files: [made.file] });
    } catch (error) {
      if ((error as Error).name !== 'AbortError') save();
    }
  };
  const copy = async () => {
    if (!ready) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': asBlob(made.canvas, 'image/png') })]);
      toast(S.copied[lang], { tone: 'success' });
    } catch {
      toast(S.copyFailed[lang], { tone: 'error' });
    }
  };
  const link = async () => {
    const ok = await copyText(SHARE_LINK);
    if (ok) toast(S.linkCopied[lang], { tone: 'success' });
  };
  return createPortal(
    <div className="modal-mask sh-mask" role="dialog" aria-modal="true" aria-labelledby="share-title" lang={lang === 'zh' ? 'zh-CN' : 'en'} onMouseDown={(e) => e.target === e.currentTarget && onClose()} onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <div className="modal panel sh">
        <header><h2 id="share-title" ref={head} tabIndex={-1}>{S.title[lang]}</h2><button type="button" className="ny-text" onClick={onClose}>{S.close[lang]}</button></header>
        <div className="sh-see">
          <div className={`sh-frame ${size}${state === 'making' ? ' busy' : ''}${cleared ? '' : ' held'}`} style={{ aspectRatio: `${PICTURE_W} / ${PICTURE_H[size]}` }}>
            {made && <img src={made.url} alt={[line.words.line, line.words.source?.replace('\n', lang === 'zh' ? '，' : ', '), who].filter(Boolean).join(' · ')} />}
          </div>
          <p className="ny-fine" role="status">{state === 'making' ? S.making[lang] : state === 'failed' ? S.failed[lang] : (line.kind === 'day' ? S.exactDay : S.exact)[lang]}{state === 'failed' && <button type="button" className="ny-text" onClick={() => setAgain((n) => n + 1)}>{S.retry[lang]}</button>}</p>
        </div>
        <ShareForm
          source={source} lines={lines} line={line} onLine={setId} look={look} onLook={setLook} size={size} onSize={setSize} name={name} onName={setName} agreed={agreed} onAgreed={setAgreed}
          code={code} onCode={setCode} seen={cleared} onSeen={(on) => setSeen((s) => (on ? [...s, line.id] : s.filter((x) => x !== line.id)))}
        />
        <footer>
          {way === 'hold' || way === 'screenshot' ? <p>{cleared ? S[way][lang] : ''}</p>
            : way === 'sheet' ? <button type="button" className="ny-gold" disabled={!ready} onClick={() => void share()}>{S.share[lang]}</button>
            : <button type="button" className="ny-gold" disabled={!ready} onClick={save}>{S.save[lang]}</button>}
          {way === 'download' && canCopyPicture() && <button type="button" className="chip-btn" disabled={!ready} onClick={() => void copy()}>{S.copy[lang]}</button>}
          <button type="button" className="ny-text" onClick={() => void link()}>{S.link[lang]}</button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}

/** Three small pictures at the end of a reading: what the lines look like, before anything is pressed. */
export function SharePeek({ source, look, onOpen }: { source: ShareSource; look: PictureLook; onOpen: (id: string) => void }) {
  const { lang } = source;
  const some = useMemo(() => {
    const all = source.lines([]);
    return (['title', 'day', 'sign', 'old', 'try'] as const).flatMap((k) => all.find((l) => l.kind === k) ?? []).slice(0, 3);
  }, [source]);
  return <div className="sh-peek">{some.map((l) => <Peek key={`${l.id}:${look}`} line={l} lang={lang} look={look} ours={!!source.members} sample={!!source.sample} onOpen={() => onOpen(l.id)} />)}</div>;
}
function Peek({ line, lang, look, ours, sample, onOpen }: { line: ShareLine; lang: ShareSource['lang']; look: PictureLook; ours: boolean; sample: boolean; onOpen: () => void }) {
  const at = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let live = true;
    void makePicture({ words: pictureWords(line, lang, { code: true, host: SHARE_HOST, sample }), lang, look, size: 'portrait', code: true }).then((c) => {
      if (!live || !at.current) return;
      c.setAttribute('aria-hidden', 'true');
      at.current.replaceChildren(c);
    }, () => undefined);
    return () => { live = false; };
  }, [line, lang, look, sample]);
  return <button type="button" onClick={onOpen}><span ref={at} /><small>{kindOf(line.kind, ours)[lang]}</small></button>;
}
