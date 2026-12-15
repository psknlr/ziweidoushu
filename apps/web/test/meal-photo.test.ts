import { describe, expect, test } from 'vitest';
import { photoPrompt } from '@ziwei/nutrition';
import type { ModelMessage, StreamDelta } from '../src/lib/ai-channel.js';
import type { DirectGrant } from '../src/lib/direct-model.js';
import { IOS_CAMERA_FROM, photoBlocked, photoMessages, photoReader, readMealPhoto, versionAtLeast } from '../src/lib/meal-photo.js';

const GRANT: DirectGrant = { base: 'https://api.minimax.io/v1', model: 'MiniMax-M3', label: 'MiniMax-M3', key: 'sk-test' };
const PHOTO = 'data:image/jpeg;base64,/9j/AAAA';
const REPLY = JSON.stringify({ items: [{ name: '叻沙', dish: 'laksa', portion: 1, confidence: 'high' }], food: true, note: '' });

async function* says(...parts: StreamDelta[]): AsyncGenerator<StreamDelta> {
  for (const p of parts) yield p;
}

describe('where photos can be read', () => {
  test('versions compare by their first three numbers', () => {
    expect(versionAtLeast('0.9.3', IOS_CAMERA_FROM)).toBe(true);
    expect(versionAtLeast('0.9.3.31', IOS_CAMERA_FROM)).toBe(true);
    expect(versionAtLeast('0.10.0.1', IOS_CAMERA_FROM)).toBe(true);
    expect(versionAtLeast('1.0', IOS_CAMERA_FROM)).toBe(true);
    expect(versionAtLeast('0.9.2.19', IOS_CAMERA_FROM)).toBe(false);
    expect(versionAtLeast('0.8.3', IOS_CAMERA_FROM)).toBe(false);
    expect(versionAtLeast(null, IOS_CAMERA_FROM)).toBe(false);
    expect(versionAtLeast('dev', IOS_CAMERA_FROM)).toBe(false);
  });

  test('a browser and the Android app read photos; an iOS app before 0.9.3 does not offer them, nor does the package copy', () => {
    expect(photoBlocked({ kind: 'web', shell: null, service: true })).toBeNull();
    expect(photoBlocked({ kind: 'hosted', shell: { platform: 'android', version: '0.9.2.30' }, service: true })).toBeNull();
    expect(photoBlocked({ kind: 'hosted', shell: { platform: 'ios', version: '0.9.3.20' }, service: true })).toBeNull();
    // iOS closes an app that opens the camera without saying why: older packages do not say
    expect(photoBlocked({ kind: 'hosted', shell: { platform: 'ios', version: '0.9.2.19' }, service: true })).toBe('old_ios');
    expect(photoBlocked({ kind: 'hosted', shell: { platform: 'ios', version: null }, service: true })).toBe('old_ios');
    expect(photoBlocked({ kind: 'local', shell: { platform: 'android', version: '0.9.3.31' }, service: true })).toBe('package');
    expect(photoBlocked({ kind: 'web', shell: null, service: false })).toBe('no_service');
  });

  test('the phone reads it when it holds the provider (not counted); otherwise Tao-R1', () => {
    expect(photoReader(GRANT)).toEqual({ by: 'phone', label: 'MiniMax-M3 · Direct' });
    expect(photoReader(null)).toEqual({ by: 'tao', label: 'TaoChronos · Tao-R1' });
  });
});

describe('reading a photo', () => {
  test('the task and the food data, then the photo with the person’s remark', () => {
    const [system, user] = photoMessages(PHOTO, '只吃了一半', 'zh');
    expect(system).toEqual({ role: 'system', content: photoPrompt('zh') });
    expect(user?.role).toBe('user');
    expect(user?.content).toEqual([
      { type: 'text', text: 'Here is the photo of my meal.\nMy remark (in Chinese): 只吃了一半' },
      { type: 'image_url', image_url: { url: PHOTO } },
    ]);
  });

  test('from the phone, with the provider: the reply’s text only, thinking left out', async () => {
    const asked: ModelMessage[][] = [];
    const { reading, reader } = await readMealPhoto(
      { photo: PHOTO, remark: '', lang: 'zh', turn: 't1' },
      {
        grant: () => GRANT,
        phone: (messages) => {
          asked.push([...messages]);
          return says({ reasoning: 'Looks like laksa…' }, { text: REPLY.slice(0, 20) }, { text: REPLY.slice(20) });
        },
        tao: () => {
          throw new Error('Tao-R1 must not be asked');
        },
      },
    );
    expect(reader.by).toBe('phone');
    expect(reading.items).toEqual([{ kind: 'recipe', name: '叻沙', ref: 'laksa', scale: 1, confidence: 'high' }]);
    expect(asked).toHaveLength(1);
  });

  test('through Tao-R1 without the provider, under the photo’s own question id', async () => {
    const turns: string[] = [];
    const { reader } = await readMealPhoto(
      { photo: PHOTO, remark: '', lang: 'en', turn: 'photo-turn-1' },
      {
        grant: () => null,
        phone: () => {
          throw new Error('the phone must not be asked');
        },
        tao: (_messages, _signal, _lang, turn) => {
          turns.push(turn);
          return says({ text: REPLY });
        },
      },
    );
    expect(reader.by).toBe('tao');
    expect(turns).toEqual(['photo-turn-1']);
  });

  test('a reply that is not the JSON asked for is an error the person can retry', async () => {
    const streams = { grant: () => null, phone: () => says(), tao: () => says({ text: 'I see noodles.' }) };
    await expect(readMealPhoto({ photo: PHOTO, remark: '', lang: 'zh', turn: 't' }, streams)).rejects.toThrow('模型没有按要求的格式回答');
    await expect(readMealPhoto({ photo: PHOTO, remark: '', lang: 'en', turn: 't' }, streams)).rejects.toThrow('Use Retry');
  });

  test('the model service’s own failure is passed on as it is', async () => {
    const failing = async function* (): AsyncGenerator<StreamDelta> {
      yield* [];
      throw new Error("Today's questions are used up.");
    };
    await expect(readMealPhoto({ photo: PHOTO, remark: '', lang: 'en', turn: 't' }, { grant: () => null, phone: () => says(), tao: () => failing() })).rejects.toThrow("Today's questions are used up.");
  });
});
