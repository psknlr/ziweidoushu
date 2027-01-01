import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { createBoard, hint, SIZE, swap, TARGET, type Board } from '../../lib/castle-match.js';
import type { Lang } from '../../lib/i18n.js';
import { Gem, GemDefs } from './CastleGems.js';
import { drawPalace } from './palace.js';
import './castle.css';

const names = {
  zh: ['玫瑰心', '琥珀星', '绿晶', '蓝钻', '紫水滴'],
  en: ['Rose heart', 'Amber star', 'Green crystal', 'Blue diamond', 'Violet drop'],
};
const adjacent = (a: number, b: number) =>
  b >= 0 && b < SIZE * SIZE && Math.abs(a % SIZE - b % SIZE) + Math.abs(Math.floor(a / SIZE) - Math.floor(b / SIZE)) === 1;
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function Hall() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const el = canvas.current!;
    const c = el.getContext('2d');
    if (!c) return;
    let frame = 0, x = 0, y = 0, toX = 0, toY = 0;
    const paint = () => {
      frame = 0;
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || !h) return;
      const d = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(2500000 / (w * h)));
      const width = Math.round(w * d), height = Math.round(h * d);
      if (el.width !== width || el.height !== height) {
        el.width = width;
        el.height = height;
      }
      x += (toX - x) * .32;
      y += (toY - y) * .32;
      c.setTransform(d, 0, 0, d, 0, 0);
      drawPalace(c, w, h, x, y);
      if (Math.abs(x - toX) + Math.abs(y - toY) > .003) frame = requestAnimationFrame(paint);
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(paint); };
    const follow = (e: globalThis.PointerEvent) => {
      if (e.buttons || e.pointerType === 'touch' || still()) return;
      toX = (e.clientX / window.innerWidth - .5) * .48;
      toY = (e.clientY / window.innerHeight - .5) * .21;
      schedule();
    };
    const observer = new ResizeObserver(schedule);
    observer.observe(el);
    window.addEventListener('pointermove', follow);
    schedule();
    return () => {
      window.removeEventListener('pointermove', follow);
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);
  return <canvas ref={canvas} aria-hidden="true" />;
}

interface Props { lang: Lang; onExit: () => void; onRead: () => void }
interface Drag { id: number; index: number; x: number; y: number }
export function CastleGame({ lang, onExit, onRead }: Props) {
  const zh = lang === 'zh';
  const dialog = useRef<HTMLDialogElement>(null);
  const [board, setBoard] = useState<Board>(() => createBoard());
  const [selected, select] = useState<number | null>(null);
  const [lit, light] = useState<number[]>([]);
  const [gone, remove] = useState<number[]>([]);
  const [count, score] = useState(0);
  const [moving, setMoving] = useState(false);
  const [note, say] = useState('');
  const won = count === TARGET;
  const drag = useRef<Drag | null>(null);
  const timer = useRef(0);
  const lock = useRef(false);

  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    const previous = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    return () => {
      window.clearTimeout(timer.current);
      document.documentElement.style.overflow = previous;
      el.close();
    };
  }, []);

  useEffect(() => {
    if (moving || selected !== null || lit.length || count) return;
    const id = window.setTimeout(() => light(hint(board) ?? []), 4500);
    return () => window.clearTimeout(id);
  }, [moving, selected, lit, count, board]);

  const move = (from: number, to: number) => {
    if (lock.current || !adjacent(from, to)) return;
    const result = swap(board, from, to);
    select(null);
    light([]);
    if (!result) {
      say(zh ? '这一步未连成三颗，试试提示' : 'No match here. Try a hint.');
      light(hint(board) ?? []);
      return;
    }
    lock.current = true;
    setMoving(true);
    say('');
    setBoard(result.swapped);
    let total = count;
    const pause = (callback: () => void, ms: number) => {
      timer.current = window.setTimeout(callback, still() ? 30 : ms);
    };
    const resolve = (index: number) => {
      const wave = result.waves[index];
      if (!wave) {
        setBoard(result.board);
        if (result.reshuffled) say(zh ? '已重新排列宝石' : 'Gems reshuffled');
        lock.current = false;
        setMoving(false);
        return;
      }
      remove(wave.removed);
      pause(() => {
        remove([]);
        setBoard(wave.after);
        total = Math.min(TARGET, total + wave.removed.length);
        score(total);
        if (total === TARGET) {
          timer.current = window.setTimeout(onRead, 1400);
        } else {
          pause(() => resolve(index + 1), 230);
        }
      }, 190);
    };
    pause(() => resolve(0), 200);
  };

  const pick = (i: number) => {
    if (lock.current) return;
    say('');
    if (selected !== null && adjacent(selected, i)) move(selected, i);
    else select(selected === i ? null : i);
  };
  const start = (e: PointerEvent<HTMLButtonElement>, index: number) => {
    if (!e.isPrimary || e.button !== 0 || lock.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, index };
  };
  const finish = (e: PointerEvent<HTMLButtonElement>) => {
    const p = drag.current;
    if (!p || p.id !== e.pointerId) return;
    drag.current = null;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < e.currentTarget.offsetWidth * .28) pick(p.index);
    else move(p.index, p.index + (Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : SIZE * Math.sign(dy)));
  };
  const arrow = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const steps: Record<string, number> = { ArrowUp: -SIZE, ArrowDown: SIZE, ArrowRight: 1, ArrowLeft: -1 };
    const step = steps[e.key];
    if (!step) return;
    e.preventDefault();
    if (adjacent(i, i + step)) e.currentTarget.parentElement?.querySelector<HTMLButtonElement>('[data-cell="' + (i + step) + '"]')?.focus();
  };
  const reset = () => {
    if (lock.current) return;
    drag.current = null;
    setBoard(createBoard());
    select(null);
    light([]);
    score(0);
    say('');
  };
  const tips = () => {
    if (lock.current) return;
    select(null);
    light(hint(board) ?? []);
    say(zh ? '交换发光的两颗宝石' : 'Swap the two glowing gems');
  };
  const directions = zh ? '交换相邻宝石，同色三连，集满 12 颗看年报' : 'Swap neighbors to match three in a row. Clear 12 to see your outlook.';
  const title = zh ? '星愿城堡' : 'Castle of Wishes';

  return (
    <dialog className="ny-castle" ref={dialog} aria-label={title} onCancel={e => { e.preventDefault(); onExit(); }}>
      <Hall />
      <GemDefs />
      <div className="ny-room">
        <div className="ny-room-nav">
          <button type="button" onClick={onExit}>
            <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7" /></svg>
            {zh ? '返回' : 'Back'}
          </button>
          <button type="button" onClick={onRead}>{zh ? '跳过游戏，直接解读' : 'Skip to outlook'} <span aria-hidden="true">›</span></button>
        </div>
        <div className="ny-table">
          <div className="ny-dedication">ZIXI <span>✦</span> 2027</div>
          <h1>{title}</h1>
          <p className="ny-rule" aria-live="polite">{won ? (zh ? '正在打开 2027 新年解读…' : 'Opening your 2027 outlook…') : note || directions}</p>
          <div className="ny-glass">
            <div className="ny-lights" aria-live="polite">
              <span aria-hidden="true">{Array.from({ length: TARGET }, (_, i) => <i key={i} className={count > i ? 'lit' : ''}>✦</i>)}</span>
              <b>{count} / {TARGET}</b>
            </div>
            <div className="ny-gems" role="group" aria-label={zh ? '宝石消消乐' : 'Match three gems'} aria-busy={moving}>
              {board.map((tile, i) => {
                const row = Math.floor(i / SIZE), col = i % SIZE;
                const spot = zh ? '第' + (row + 1) + '行第' + (col + 1) + '列' : 'Row ' + (row + 1) + ' column ' + (col + 1);
                const suggested = lit.includes(i);
                const state = gone.includes(i) ? 'gone' : suggested ? 'hint' : '';
                return (
                  <button type="button" key={tile.id} data-cell={i} className={state} aria-pressed={selected === i}
                    aria-label={spot + ' · ' + names[lang][tile.kind] + (suggested ? (zh ? ' · 提示' : ' · Hint') : '')}
                    style={{ transform: 'translate(' + col * 100 + '%, ' + row * 100 + '%)' }}
                    onPointerDown={e => start(e, i)} onPointerUp={finish} onPointerCancel={() => { drag.current = null; }}
                    onClick={e => { if (!e.detail) pick(i); }} onKeyDown={e => arrow(e, i)}>
                    <Gem kind={tile.kind} />
                  </button>
                );
              })}
              {won && <div className="ny-won" role="status">
                <span aria-hidden="true">✦</span>{zh ? '十二颗星，已为你点亮' : 'All twelve stars are lit'}
                <small>{zh ? '愿你的 2027 熠熠生辉' : 'May 2027 shine for you'}</small>
              </div>}
            </div>
            <div className="ny-game-actions">
              <button type="button" onClick={tips} disabled={moving}>
                <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 17v-1.5a7 7 0 1 1 6 0V17zM10 21h4" /></svg>
                {zh ? '提示' : 'Hint'}
              </button>
              <span>{zh ? '游戏不扣次数' : 'No credits used'}</span>
              <button type="button" onClick={reset} disabled={moving}>
                <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10a8 8 0 1 1 .8 6M4 4v6h6" /></svg>
                {zh ? '重来' : 'Reset'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </dialog>
  );
}
