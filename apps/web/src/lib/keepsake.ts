/**
 * A finished reading to keep: one page of HTML that needs nothing else, or a printed sheet. Both are the very element that
 * is on the screen (components/newyear/Scroll.tsx), so that what is kept is what was read, whole, however long it is.
 */
import css from '../components/newyear/scroll.css?inline';
import parchment from '../components/newyear/art/parchment.webp';
import edge from '../components/newyear/art/parchment-edge.webp';
import bamboo from '../components/newyear/art/bamboo.webp';
import roll from '../components/newyear/art/bamboo-roll.webp';
import cord from '../components/newyear/art/cord.webp';
import seal from '../components/newyear/art/seal.webp';
import { saveTextFile, type SaveResult } from './export-file.js';
import { localStore } from './local-store.js';
import { isNativeApp } from './sw-lifecycle.js';

export type Look = 'parchment' | 'bamboo' | 'night';
export const LOOKS: Look[] = ['parchment', 'bamboo', 'night'];
type Looks = { en: Look; zh: Look };
/** The look last chosen on this device, in each language: a letter on parchment in English, a bamboo scroll in Chinese. */
export const looks = localStore<Looks>('ziwei.newyear.look.v1', (raw) => {
  const d = (raw ? JSON.parse(raw) : {}) as Partial<Looks>;
  const one = (v: unknown, usual: Look): Look => (LOOKS.includes(v as Look) ? (v as Look) : usual);
  return { en: one(d.en, 'parchment'), zh: one(d.zh, 'bamboo') };
});

const ART: Record<Look, Record<string, string>> = {
  parchment: { '--sc-tile': parchment, '--sc-edge': edge, '--sc-stamp': seal },
  bamboo: { '--sc-tile': bamboo, '--sc-roll': roll, '--sc-cord': cord, '--sc-stamp': seal },
  night: { '--sc-stamp': seal },
};
const inline = async (url: string): Promise<string> => {
  if (url.startsWith('data:')) return url;
  const bytes = new Uint8Array(await (await fetch(url)).arrayBuffer());
  let raw = '';
  for (let i = 0; i < bytes.length; i += 0x8000) raw += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:image/webp;base64,${btoa(raw)}`;
};
const escaped = (t: string): string => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** The page itself, from the sheet's own HTML. Every picture is inside it; nothing is fetched when it is opened. */
export async function keepsake(sheet: string, { title, lang, look }: { title: string; lang: 'en' | 'zh'; look: Look }, get: (url: string) => Promise<string> = inline): Promise<string> {
  const art = (await Promise.all(Object.entries(ART[look]).map(async ([name, url]) => `${name}:url(${await get(url)})`))).join(';');
  const ground = { parchment: '#d9c7a0', bamboo: '#cdb17c', night: '#0c0d1f' }[look];
  return `<!doctype html>
<html lang="${lang === 'zh' ? 'zh-CN' : 'en'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${escaped(title)}</title>
<style>:root{${art}}body{margin:0;padding:clamp(0px,3vw,40px) clamp(0px,2vw,24px);background:${ground}}@media print{body{padding:0;background:none}@page{margin:12mm}}
${css}</style></head><body>${sheet}</body></html>
`;
}

/** A copy of the sheet without what only works on the page: its buttons and its mark for today. */
export function sheetAlone(sheet: HTMLElement): HTMLElement {
  const copy = sheet.cloneNode(true) as HTMLElement;
  copy.querySelectorAll('[data-page-only]').forEach((el) => el.remove());
  copy.querySelectorAll('.now').forEach((el) => el.classList.remove('now'));
  // what is folded on the page is open in what is kept
  copy.querySelectorAll('details.sc-more').forEach((el) => el.setAttribute('open', ''));
  return copy;
}

export async function saveSheet(sheet: HTMLElement, name: string, of: { title: string; lang: 'en' | 'zh'; look: Look }): Promise<SaveResult> {
  return saveTextFile(`${name}.html`, await keepsake(sheetAlone(sheet).outerHTML, of), 'text/html');
}

/** An app's own page cannot open the system's print window; a browser's can. */
export const canPrint = (): boolean => typeof window !== 'undefined' && typeof window.print === 'function' && !isNativeApp();
/** Print the sheet and nothing around it (scroll.css: html.sc-print). From there the system saves a PDF as well. */
export function printSheet(sheet: HTMLElement): void {
  const root = document.documentElement;
  const copy = sheetAlone(sheet);
  copy.classList.add('sc-printed');
  document.body.appendChild(copy);
  root.classList.add('sc-print');
  const done = (): void => {
    root.classList.remove('sc-print');
    copy.remove();
    window.removeEventListener('afterprint', done);
  };
  window.addEventListener('afterprint', done);
  window.print();
}
