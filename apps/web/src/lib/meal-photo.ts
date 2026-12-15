/**
 * A photo of a meal, read by ZiXi's model (MiniMax-M3, which sees images) into dishes and foods of the FoodGraph
 * and their amounts (@ziwei/nutrition photo.ts). The page shrinks the photo itself first: at most 1024 pixels on its
 * longest side, as a JPEG, drawn anew so that nothing of the original file — its location, the camera, the time —
 * goes with it. The photo is sent once, for this reading, and kept nowhere: not in the log, not in the history.
 *
 * Who reads it follows the chat's rule for everyday questions (lib/direct-model.ts): inside the installed app, with
 * the provider handed over, the phone asks the provider itself and nothing is counted; anywhere else Tao-R1 reads
 * it through /api/chat, and a photo counts as one question of the day (asking again about the same photo, the same
 * day, is not counted again). Only what the model says is on the plate comes back; every figure is the engine's.
 */
import { photoPrompt, photoRequest, readPhotoReply, type PhotoReading } from '@ziwei/nutrition';
import type { ModelMessage, StreamDelta } from './ai-channel.js';
import { appKind, appShell } from './app-enter.js';
import { directLabel, directNow, streamPhone, type DirectGrant } from './direct-model.js';
import { newTurnId, streamTao, TAO_LABEL, taoHere } from './taochronos.js';

/** The longest side of the photo as it is sent, in pixels: enough to tell dishes and portions apart. */
export const PHOTO_SIDE = 1024;
/** The JPEG quality it is sent at. */
export const PHOTO_QUALITY = 0.82;
/** A photo larger than this is not opened (a phone's own photos are a few megabytes). */
export const PHOTO_MOST_BYTES = 40 * 1024 * 1024;
/** The first version of the iOS app whose package says why it uses the camera (iOS closes an app that does not). */
export const IOS_CAMERA_FROM = '0.9.3';

/** Why a photo cannot be read here: the copy inside the package (offline, no account), an iOS app too old to open the camera, or a site without TaoChronos's service. */
export type PhotoBlock = 'package' | 'old_ios' | 'no_service';

/** Is `version` (0.9.3, 0.9.3.31) at least `least` (0.9.3)? Only the first three numbers count. */
export function versionAtLeast(version: string | null | undefined, least: string): boolean {
  if (!version) return false;
  const a = version.split('.').slice(0, 3).map((n) => Number.parseInt(n, 10));
  const b = least.split('.').slice(0, 3).map((n) => Number.parseInt(n, 10));
  if (a.some((n) => !Number.isFinite(n))) return false;
  for (let i = 0; i < 3; i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (x !== y) return x > y;
  }
  return true;
}

/**
 * Whether meal photos can be read on this page, and if not, why. An iOS app before IOS_CAMERA_FROM is left out
 * altogether: its web view offers the camera for any photo field, and iOS closes an app whose package does not say
 * why it uses the camera.
 */
export function photoBlocked(where: { kind: ReturnType<typeof appKind>; shell: ReturnType<typeof appShell>; service: boolean } = { kind: appKind(), shell: appShell(), service: taoHere() }): PhotoBlock | null {
  if (where.kind === 'local') return 'package';
  if (where.shell?.platform === 'ios' && !versionAtLeast(where.shell.version, IOS_CAMERA_FROM)) return 'old_ios';
  if (!where.service) return 'no_service';
  return null;
}

/** The photo decoded for drawing, upright as the camera meant it. */
async function decode(file: Blob): Promise<{ source: CanvasImageSource; width: number; height: number; done: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { source: bitmap, width: bitmap.width, height: bitmap.height, done: () => bitmap.close() };
    } catch {
      /* some formats only an <img> decodes: try that */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, done: () => URL.revokeObjectURL(url) };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

/**
 * The photo as it is sent: a JPEG data: URL at most PHOTO_SIDE pixels on its longest side, turned upright, on
 * white (a transparent PNG would otherwise turn black). Throws a sentence for the person when it cannot be read.
 */
export async function shrinkPhoto(file: Blob, lang: 'en' | 'zh', side = PHOTO_SIDE, quality = PHOTO_QUALITY): Promise<string> {
  const say = (en: string, zh: string) => (lang === 'zh' ? zh : en);
  if (file.size > PHOTO_MOST_BYTES) throw new Error(say('This photo is too large to open. Choose a smaller one.', '这张照片太大,打不开。请换一张小一些的。'));
  if (file.type && !file.type.startsWith('image/')) throw new Error(say('That file is not a photo.', '这个文件不是照片。'));
  let image: Awaited<ReturnType<typeof decode>>;
  try {
    image = await decode(file);
  } catch {
    throw new Error(say('This photo could not be opened. Try a JPG or PNG photo.', '这张照片打不开。请换一张 JPG 或 PNG 格式的照片。'));
  }
  try {
    const scale = Math.min(1, side / Math.max(image.width, image.height, 1));
    const width = Math.max(1, Math.round(image.width * scale));
    const height = Math.max(1, Math.round(image.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no canvas');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image.source, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', quality);
  } catch {
    throw new Error(say('This photo could not be prepared. Try another one.', '这张照片无法处理,请换一张试试。'));
  } finally {
    image.done();
  }
}

/** What reads the photo: the phone itself (and the provider's name), or Tao-R1 (counted). */
export interface PhotoReader {
  by: 'phone' | 'tao';
  label: string;
}

/** Who will read the next photo, as things stand: shown before it is sent, so the person knows whether it counts. */
export function photoReader(grant: DirectGrant | null = directNow()): PhotoReader {
  return grant ? { by: 'phone', label: directLabel(grant) } : { by: 'tao', label: TAO_LABEL };
}

export interface PhotoAsk {
  /** the photo, as shrinkPhoto gave it */
  photo: string;
  /** what the person added (how much of it they ate, what is in it); may be empty */
  remark: string;
  lang: 'en' | 'zh';
  /** the photo's question id for Tao-R1: the same for every reading of this photo, so it is counted once a day */
  turn: string;
  signal?: AbortSignal;
}

type Streams = {
  grant: () => DirectGrant | null;
  phone: (messages: readonly ModelMessage[], signal: AbortSignal | undefined, lang: 'en' | 'zh') => AsyncGenerator<StreamDelta>;
  tao: (messages: ModelMessage[], signal: AbortSignal | undefined, lang: 'en' | 'zh', turn: string) => AsyncGenerator<StreamDelta>;
};
const STREAMS: Streams = { grant: directNow, phone: streamPhone, tao: streamTao };

/** A new photo's question id. */
export const newPhotoTurn = newTurnId;

/** The messages for one photo: the task and the FoodGraph, then the photo with the person's remark. */
export function photoMessages(photo: string, remark: string, lang: 'en' | 'zh'): ModelMessage[] {
  return [
    { role: 'system', content: photoPrompt(lang) },
    {
      role: 'user',
      content: [
        { type: 'text', text: photoRequest(remark, lang) },
        { type: 'image_url', image_url: { url: photo } },
      ],
    },
  ];
}

/**
 * The photo, read. Throws the model service's own sentence when it fails (signed out, today's questions used up,
 * the provider unreachable: Retry then goes to Tao-R1), and one of its own when the reply cannot be read.
 */
export async function readMealPhoto(ask: PhotoAsk, streams: Streams = STREAMS): Promise<{ reading: PhotoReading; reader: PhotoReader }> {
  const grant = streams.grant();
  const reader = photoReader(grant);
  const messages = photoMessages(ask.photo, ask.remark, ask.lang);
  const stream = grant ? streams.phone(messages, ask.signal, ask.lang) : streams.tao(messages, ask.signal, ask.lang, ask.turn);
  let reply = '';
  for await (const delta of stream) if (delta.text) reply += delta.text;
  const reading = readPhotoReply(reply);
  if (!reading) {
    throw new Error(ask.lang === 'zh' ? '模型没有按要求的格式回答,无法读出照片里的食物。请点「重试」。' : 'The model did not answer in the form asked for, so the food could not be read. Use Retry.');
  }
  return { reading, reader };
}
