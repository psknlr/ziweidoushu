/**
 * The first screen: index.html draws it before any script (styled by splash.css, which the site's CSP allows as a
 * stylesheet of the site's own), with the same words as the rest of the app; lib/splash.ts takes it away.
 */
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { APP_NAME, APP_PUBLISHER_SHORT, APP_SLOGAN } from '../src/lib/brand.js';
import { dismissSplash } from '../src/lib/splash.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf-8');
const css = readFileSync(new URL('../src/splash.css', import.meta.url), 'utf-8');
const text = (cls: string): string | undefined => new RegExp(`class="${cls}"[^>]*>([^<]*)<`).exec(html)?.[1];

describe('the first screen in index.html', () => {
  test('says the name, the slogan in both languages and the publisher, as brand.ts does', () => {
    expect(html).toMatch(/<div id="splash" class="splash" role="status"/);
    expect(text('splash-name')).toBe(APP_NAME);
    expect(text('splash-slogan')).toBe(APP_SLOGAN.zh);
    // shown in capitals by the stylesheet, a centred dot between the two halves
    expect(text('splash-en')).toBe(APP_SLOGAN.en.replace('. ', ' · ').replace(/\.$/, ''));
    expect(text('splash-foot')).toBe(APP_PUBLISHER_SHORT);
  });

  test('comes before the app, with its own stylesheet and its own logo, and nothing inline that the CSP refuses', () => {
    expect(html.indexOf('id="splash"')).toBeLessThan(html.indexOf('id="root"'));
    expect(html).toContain('<link rel="stylesheet" href="/src/splash.css" />');
    expect(html).toContain('src="/src/assets/logo-splash.webp"');
    const markup = html.replace(/<!--[\s\S]*?-->/g, '');
    expect(markup).not.toMatch(/<style[\s>]/);
    expect(markup).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>/);
  });

  test('keeps still for those who ask for less motion, and shows its line of light only when loading takes a moment', () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{[^}]*animation: none/);
    expect(css).toMatch(/\.splash-load \{[^}]*opacity: 0;[^}]*animation: splash-show [\d.]+s ease 0\.7s forwards/);
  });
});

describe('dismissSplash', () => {
  afterEach(() => vi.useRealTimers());

  const fake = () => {
    const el = { dataset: {} as Record<string, string>, classes: new Set<string>(), removed: 0, classList: { add: (c: string) => el.classes.add(c) }, remove: () => void el.removed++ };
    return { el, doc: { getElementById: (id: string) => (id === 'splash' && el.removed === 0 ? el : null) } as unknown as Pick<Document, 'getElementById'> };
  };

  test('fades the screen out, then takes it away; asked twice, does it once', () => {
    vi.useFakeTimers();
    const { el, doc } = fake();
    dismissSplash(false, doc);
    dismissSplash(false, doc);
    expect(el.classes.has('out')).toBe(true);
    expect(el.removed).toBe(0);
    vi.advanceTimersByTime(1000);
    expect(el.removed).toBe(1);
  });

  test('takes it away at once when the page shows a message instead', () => {
    const { el, doc } = fake();
    dismissSplash(true, doc);
    expect(el.removed).toBe(1);
    expect(el.classes.size).toBe(0);
  });

  test('does nothing when there is no first screen', () => {
    expect(() => dismissSplash(false, { getElementById: () => null })).not.toThrow();
  });
});
