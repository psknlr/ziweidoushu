/**
 * The first screen (index.html #splash, styled by splash.css): faded out once the app has drawn itself, and taken
 * away at once when the page shows a message instead of the app (lib/app-enter.ts).
 */
const FADE_MS = 550;

export function dismissSplash(now = false, doc: Pick<Document, 'getElementById'> = document): void {
  const el = doc.getElementById('splash');
  if (!el || el.dataset.out) return;
  let still = false;
  try {
    still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    /* no media queries: fade */
  }
  if (now || still) {
    el.remove();
    return;
  }
  el.dataset.out = '1';
  el.classList.add('out');
  setTimeout(() => el.remove(), FADE_MS + 150);
}
