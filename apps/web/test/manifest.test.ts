/**
 * Web App Manifest 与它引用的文件保持一致:文件存在、声明的尺寸就是图片的真实尺寸、
 * 快捷方式指向应用认得的页面、路径都是相对的(GitHub Pages 这类子路径部署才能用)。
 */
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { parseLaunchView } from '../src/lib/pwa.js';

const PUBLIC = new URL('../public/', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, PUBLIC));

interface ImageEntry {
  src: string;
  sizes: string;
  type: string;
  purpose?: string;
  form_factor?: string;
  label?: string;
}
interface Manifest {
  id: string;
  name: string;
  short_name: string;
  start_url: string;
  scope: string;
  display: string;
  theme_color: string;
  background_color: string;
  icons: ImageEntry[];
  screenshots: ImageEntry[];
  shortcuts: { name: string; url: string; icons: ImageEntry[] }[];
}
const manifest = JSON.parse(read('manifest.webmanifest').toString('utf-8')) as Manifest;
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf-8');

/** 读出 PNG / JPEG 的像素尺寸 */
function dimensions(file: Buffer): string {
  if (file.readUInt32BE(0) === 0x89504e47) return `${file.readUInt32BE(16)}x${file.readUInt32BE(20)}`;
  if (file.readUInt16BE(0) !== 0xffd8) throw new Error('not a PNG or JPEG');
  let offset = 2;
  while (offset < file.length) {
    const marker = file.readUInt16BE(offset);
    // SOF0..SOF15(除去 DHT / JPG / DAC)带有图像尺寸
    if (marker >= 0xffc0 && marker <= 0xffcf && marker !== 0xffc4 && marker !== 0xffc8 && marker !== 0xffcc) {
      return `${file.readUInt16BE(offset + 7)}x${file.readUInt16BE(offset + 5)}`;
    }
    offset += 2 + file.readUInt16BE(offset + 2);
  }
  throw new Error('JPEG without a frame header');
}

const images: ImageEntry[] = [...manifest.icons, ...manifest.screenshots, ...manifest.shortcuts.flatMap((s) => s.icons)];

describe('manifest.webmanifest', () => {
  test('可安装所需的基本字段', () => {
    expect(manifest.name).toBe('紫析');
    expect(manifest.short_name).toBe('紫析');
    expect(manifest.display).toBe('standalone');
    expect(manifest.id).toBeTruthy();
  });

  test('入口与作用域是相对路径:部署在子路径下同样成立', () => {
    for (const url of [manifest.id, manifest.start_url, manifest.scope, ...manifest.shortcuts.map((s) => s.url), ...images.map((i) => i.src)]) {
      expect(url, url).not.toMatch(/^([a-z]+:)?\//i);
    }
    const base = 'https://example.org/some/sub/path/manifest.webmanifest';
    expect(new URL(manifest.start_url, base).pathname).toBe('/some/sub/path/');
    expect(new URL(manifest.scope, base).pathname).toBe('/some/sub/path/');
  });

  test('引用的图片都在 public/ 里,声明的尺寸与格式就是文件的真实尺寸与格式', () => {
    expect(images.length).toBeGreaterThan(0);
    for (const image of images) {
      expect(existsSync(new URL(image.src, PUBLIC)), image.src).toBe(true);
      expect(dimensions(read(image.src)), image.src).toBe(image.sizes);
      expect(image.type, image.src).toBe(image.src.endsWith('.png') ? 'image/png' : 'image/jpeg');
    }
  });

  test('图标:192 与 512 两种尺寸,普通与 maskable 各一套(不混用同一张图)', () => {
    for (const purpose of ['any', 'maskable']) {
      for (const sizes of ['192x192', '512x512']) {
        expect(manifest.icons.filter((i) => i.purpose === purpose && i.sizes === sizes), `${purpose} ${sizes}`).toHaveLength(1);
      }
    }
    expect(new Set(manifest.icons.map((i) => i.src)).size).toBe(manifest.icons.length);
  });

  test('截图:手机与桌面各至少一张;同一形态的比例一致,尺寸在浏览器接受的范围内', () => {
    const ratios = new Map<string, Set<string>>();
    for (const shot of manifest.screenshots) {
      const [width = 0, height = 0] = shot.sizes.split('x').map(Number);
      expect(Math.min(width, height), shot.src).toBeGreaterThanOrEqual(320);
      expect(Math.max(width, height), shot.src).toBeLessThanOrEqual(3840);
      expect(Math.max(width, height) / Math.min(width, height), shot.src).toBeLessThanOrEqual(2.3);
      expect(shot.label, shot.src).toBeTruthy();
      const factor = shot.form_factor ?? 'narrow';
      ratios.set(factor, (ratios.get(factor) ?? new Set()).add((width / height).toFixed(3)));
    }
    expect([...ratios.keys()].sort()).toEqual(['narrow', 'wide']);
    for (const [factor, set] of ratios) expect(set.size, factor).toBe(1);
  });

  test('快捷方式指向应用认得的页面', () => {
    expect(manifest.shortcuts.map((s) => parseLaunchView(s.url))).toEqual(['chat', 'today', 'nourish', 'discover']);
  });
});

describe('index.html', () => {
  test('链接到 manifest,主题色与 manifest 一致', () => {
    expect(html).toContain('<link rel="manifest" href="manifest.webmanifest" />');
    expect(html).toContain(`<meta name="theme-color" content="${manifest.theme_color}" />`);
  });

  test('页面引用的图标存在,且同样使用相对路径', () => {
    const hrefs = [...html.matchAll(/<link rel="(?:icon|apple-touch-icon)"[^>]* href="([^"]+)"/g)].map((m) => m[1] ?? '');
    expect(hrefs.length).toBeGreaterThanOrEqual(3);
    for (const href of hrefs) {
      expect(href, href).not.toMatch(/^([a-z]+:)?\//i);
      expect(existsSync(new URL(href, PUBLIC)), href).toBe(true);
    }
  });

  test('声明的图标尺寸与文件一致', () => {
    for (const [, sizes, href] of html.matchAll(/<link rel="(?:icon|apple-touch-icon)"[^>]* sizes="([^"]+)" href="([^"]+)"/g)) {
      expect(dimensions(read(href ?? '')), href).toBe(sizes);
    }
  });
});
