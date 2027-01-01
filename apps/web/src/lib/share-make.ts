/**
 * Making a share picture in the page, and where it goes from there. Everything happens on the device: nothing of the
 * reading is sent anywhere, and nobody is told that a picture was made.
 */
import type { ReportLang } from '@ziwei/core';
import seal from '../components/newyear/art/seal.webp';
import '../components/newyear/share-fonts.css';
import { APP_MARK } from './app-shell.js';
import { canShareFiles, qrModules } from './qr-card.js';
import { PICTURE_H, PICTURE_W, groundOf, paintPicture, type PictureLook, type PictureSize, type PictureWords } from './share-picture.js';
import { SHARE_LINK } from './share-lines.js';

const pictures = new Map<string, Promise<HTMLImageElement | null>>();
function picture(src: string): Promise<HTMLImageElement | null> {
  const have = pictures.get(src);
  if (have) return have;
  const made = (async () => {
    try {
      const img = new Image();
      img.src = src;
      await img.decode();
      return img;
    } catch {
      pictures.delete(src); // offline: asked for again next time
      return null;
    }
  })();
  pictures.set(src, made);
  return made;
}

/** The pieces of the typefaces that these words need. No longer than `patience`: then the device's own serif is used. */
export async function typefaces(text: string, patience = 6000): Promise<void> {
  const fonts = typeof document === 'undefined' ? undefined : document.fonts;
  if (!fonts?.load) return;
  const all = ["40px 'ZiXi Kai'", "40px 'ZiXi Fell'", "italic 40px 'ZiXi Fell Italic'"].map((f) => fonts.load(f, text).catch(() => []));
  await Promise.race([Promise.all(all), new Promise((done) => setTimeout(done, patience))]);
}

/** Draw a picture on a canvas of its own. */
export async function makePicture({ words, lang, look, size, code }: { words: PictureWords; lang: ReportLang; look: PictureLook; size: PictureSize; code: boolean }): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  // the language picks the shapes of the characters and of their commas
  canvas.lang = lang === 'zh' ? 'zh-CN' : 'en';
  canvas.width = PICTURE_W;
  canvas.height = PICTURE_H[size];
  const [ground, stamp, modules] = await Promise.all([
    picture(`${import.meta.env.BASE_URL}share/${groundOf(look, size, lang)}`), picture(seal),
    code ? qrModules(SHARE_LINK).catch(() => null) : null,
    typefaces(`${Object.values(words).join('')}ZiXi 紫析`),
  ]);
  const g = canvas.getContext('2d');
  if (!g) throw new Error('share: no canvas');
  paintPicture(g, { size, look, lang, words, code: modules, art: { ground, seal: stamp } });
  return canvas;
}

export const asBlob = (canvas: HTMLCanvasElement, type: 'image/jpeg' | 'image/png'): Promise<Blob> =>
  new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('share: no picture'))), type, 0.93));

export type ShareWay = 'sheet' | 'download' | 'hold' | 'screenshot';
/**
 * How a picture leaves this page. 'sheet': the system's own share sheet, where the person picks the app or saves it.
 * 'hold': inside WeChat and its like, which take no file from a page and save no download, a picture is pressed and held.
 * 'screenshot': the installed app where its web view can do neither. 'download': a browser on a computer, or a phone's that
 * cannot share files.
 */
export function shareWay(where: { ua: string; inApp: boolean; shareFiles: boolean }): ShareWay {
  if (/MicroMessenger|QQ\/|Weibo|xhsdiscover|XiaoHongShu|aweme|FBAN|FBAV|Instagram|Line\//i.test(where.ua)) return 'hold';
  const phone = /Android|iPhone|iPad|iPod|HarmonyOS/i.test(where.ua);
  if (where.shareFiles && (where.inApp || phone)) return 'sheet';
  return where.inApp ? 'screenshot' : 'download';
}
export const wayHere = (): ShareWay => shareWay({ ua: navigator.userAgent, inApp: navigator.userAgent.includes(APP_MARK), shareFiles: canShareFiles() });

/** Whether this browser can put a picture on the clipboard. */
export const canCopyPicture = (): boolean => typeof ClipboardItem !== 'undefined' && typeof navigator.clipboard?.write === 'function';
