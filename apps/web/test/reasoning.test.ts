/**
 * Reading a model's stream: thinking apart from the answer, whichever way the service writes its stream
 * (increments, "everything so far" each time as MiniMax does, or the whole message in a closing chunk),
 * and how the reply ended.
 */
import { describe, expect, test } from 'vitest';
import { Accum, CUT_REASONS, StreamReader, noAnswerMessage, type StreamDelta } from '../src/lib/reasoning.js';

const delta = (d: Record<string, unknown>, extra: Record<string, unknown> = {}) => JSON.stringify({ choices: [{ index: 0, delta: d, ...extra }] });
const detail = (text: string, index = 0) => ({ type: 'reasoning.text', id: 'r1', format: 'Tao-response-v1', index, text });

function read(events: string[]) {
  const reader = new StreamReader();
  const out: StreamDelta[] = [];
  for (const e of events) out.push(...reader.push(e));
  out.push(...reader.end());
  return { reader, text: out.map((d) => d.text ?? '').join(''), reasoning: out.map((d) => d.reasoning ?? '').join(''), out };
}

describe('Accum', () => {
  test('increments are added as they come', () => {
    const a = new Accum();
    expect(['紫', '微', '斗数'].map((p) => a.push(p))).toEqual(['紫', '微', '斗数']);
    expect(a.text).toBe('紫微斗数');
  });

  test('"everything so far" gives only what is new', () => {
    const a = new Accum();
    expect(['先看命宫', '先看命宫,再看', '先看命宫,再看三方四正。'].map((p) => a.push(p))).toEqual(['先看命宫', ',再看', '三方四正。']);
    expect(a.text).toBe('先看命宫,再看三方四正。');
    // a repeat of what is already there adds nothing
    expect(a.push('先看命宫,再看三方四正。')).toBe('');
    expect(a.push('先看命宫')).toBe('');
  });

  test('once a stream is known to send increments, a piece that starts like the text so far is still an increment', () => {
    const a = new Accum();
    a.push('ab');
    a.push('cd'); // not a continuation of "ab": increments
    expect(a.push('abcdef')).toBe('abcdef');
    expect(a.text).toBe('abcdabcdef');
  });

  test('nothing, and what is not text, adds nothing', () => {
    const a = new Accum();
    for (const p of ['', null, undefined, 3, {}]) expect(a.push(p)).toBe('');
    expect(a.text).toBe('');
  });
});

describe('StreamReader', () => {
  test('increments: thinking in reasoning_details, then the answer', () => {
    const { text, reasoning, reader } = read([
      delta({ role: 'assistant' }),
      delta({ reasoning_details: [detail('命宫')] }),
      delta({ reasoning_details: [detail('在子')] }),
      delta({ content: '紫微' }),
      delta({ content: '坐命。' }),
      delta({}, { finish_reason: 'stop' }),
    ]);
    expect(reasoning).toBe('命宫在子');
    expect(text).toBe('紫微坐命。');
    expect(reader.answer).toBe('紫微坐命。');
    expect(reader.finish).toBe('stop');
  });

  test('MiniMax-style: thinking and answer arrive as everything so far, and nothing is shown twice', () => {
    const thinking = '先看命宫主星,再看三方四正的会照,最后看大限。';
    const answer = '你的命宫由紫微坐守,事业上宜稳中求进。';
    const events: string[] = [];
    for (const cut of [4, 9, 16, thinking.length]) events.push(delta({ reasoning_details: [detail(thinking.slice(0, cut))] }));
    for (const cut of [3, 8, 14, answer.length]) events.push(delta({ content: answer.slice(0, cut) }));
    events.push(delta({}, { finish_reason: 'stop' }));
    const { text, reasoning } = read(events);
    expect(reasoning).toBe(thinking);
    expect(text).toBe(answer);
  });

  test('the same thinking in reasoning_content and reasoning_details of one chunk is read once', () => {
    const { reasoning } = read([
      delta({ reasoning_content: '想', reasoning_details: [detail('想')] }),
      delta({ reasoning_content: '一想', reasoning_details: [detail('一想')] }),
      delta({ content: '答' }),
    ]);
    expect(reasoning).toBe('想一想');
  });

  test('reasoning_content and reasoning are read where there are no details', () => {
    expect(read([delta({ reasoning_content: '推' }), delta({ reasoning_content: '理' }), delta({ content: '文' })])).toMatchObject({ reasoning: '推理', text: '文' });
    expect(read([delta({ reasoning: '推理' }), delta({ content: '文' })])).toMatchObject({ reasoning: '推理', text: '文' });
    expect(read([delta({ reasoning_details: [], reasoning_content: '推理' })])).toMatchObject({ reasoning: '推理', text: '' });
  });

  test('several reasoning blocks are kept apart by their index', () => {
    const { reasoning } = read([delta({ reasoning_details: [detail('甲', 0)] }), delta({ reasoning_details: [detail('甲乙', 0), detail('丙', 1)] }), delta({ reasoning_details: [detail('丙丁', 1)] })]);
    expect(reasoning).toBe('甲乙丙丁');
  });

  test('<think> tags inside the content are thinking, also when the content comes as everything so far', () => {
    const whole = '<think>掂量一下</think>叻沙,少汤。';
    const pieces = read([delta({ content: '<thi' }), delta({ content: 'nk>掂量' }), delta({ content: '一下</think>叻沙' }), delta({ content: ',少汤。' })]);
    expect(pieces).toMatchObject({ reasoning: '掂量一下', text: '叻沙,少汤。' });
    const soFar = read([5, 12, 20, whole.length].map((cut) => delta({ content: whole.slice(0, cut) })));
    expect(soFar).toMatchObject({ reasoning: '掂量一下', text: '叻沙,少汤。' });
  });

  test('a closing chunk that carries the whole message supplies an answer the increments did not bring', () => {
    const onlyAtTheEnd = read([delta({ reasoning_details: [detail('想')] }), JSON.stringify({ choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: '完整的回答。' } }] })]);
    expect(onlyAtTheEnd).toMatchObject({ reasoning: '想', text: '完整的回答。' });
    expect(onlyAtTheEnd.reader.finish).toBe('stop');
    const rest = read([delta({ content: '完整的' }), JSON.stringify({ choices: [{ index: 0, finish_reason: 'stop', delta: {}, message: { content: '完整的回答。' } }] })]);
    expect(rest.text).toBe('完整的回答。');
    // a closing message that says the same again adds nothing
    const same = read([delta({ content: '完整的回答。' }), JSON.stringify({ choices: [{ index: 0, finish_reason: 'stop', message: { content: '完整的回答。' } }] })]);
    expect(same.text).toBe('完整的回答。');
  });

  test('a reply that is all thinking has no answer, and says how it ended', () => {
    const { reader, text, reasoning } = read([delta({ reasoning_details: [detail('想了很久')] }), delta({}, { finish_reason: 'length' })]);
    expect(reasoning).toBe('想了很久');
    expect(text).toBe('');
    expect(reader.answer).toBe('');
    expect(reader.finish).toBe('length');
    expect(CUT_REASONS.has(reader.finish ?? '')).toBe(true);
  });

  test('a stream that stops without a finish reason has none', () => {
    expect(read([delta({ content: '写到一半' })]).reader.finish).toBeNull();
  });

  test('chunks without a choice (usage, keep-alives) are passed over; what is not JSON throws for the caller to skip', () => {
    const reader = new StreamReader();
    expect(reader.push(JSON.stringify({ usage: { prompt_tokens: 3, completion_tokens: 2 }, choices: [] }))).toEqual([]);
    expect(reader.push({ choices: [{ delta: { content: '好' } }] })).toEqual([{ text: '好' }]);
    expect(reader.push(null)).toEqual([]);
    expect(() => reader.push('not json')).toThrow();
  });
});

describe('what a reply without an answer says', () => {
  test('a reply cut at its limit says the thinking used it up, in both languages', () => {
    for (const finish of ['length', 'max_tokens']) {
      expect(noAnswerMessage(finish, 'en')).toMatch(/whole reply on thinking/);
      expect(noAnswerMessage(finish, 'zh')).toMatch(/都用在了思考上/);
    }
  });
  test('a filtered reply and any other empty reply say what they are', () => {
    expect(noAnswerMessage('content_filter', 'en')).toMatch(/content filter/);
    expect(noAnswerMessage('content_filter', 'zh')).toMatch(/内容安全/);
    expect(noAnswerMessage('stop', 'en')).toMatch(/without writing an answer/);
    expect(noAnswerMessage(null, 'zh')).toMatch(/没有写出正文/);
  });
});
