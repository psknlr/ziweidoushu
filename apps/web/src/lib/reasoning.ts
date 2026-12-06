/**
 * 推理型模型输出分流(前端版,与网关 reasoning.ts 同一算法):
 * delta.reasoning_content / delta.reasoning / delta.reasoning_details 字段 → 思考;正文内 <think>…</think> → 思考。
 *
 * 流的三种写法都要读对(StreamReader):
 * - 逐段增量(多数服务);
 * - 每次给出「到目前为止的全文」(MiniMax 的 reasoning_details,以及它示例里的 content):只取新增的部分;
 * - 收尾事件里带整条 message:补上增量里没有出现过的正文。
 * 同时记下 finish_reason:回答是写完了(stop),还是在输出上限处被截断(length)。
 */
export interface StreamDelta {
  text?: string;
  reasoning?: string;
  /** 给界面的一句状态说明(例如「正在重新请求」);下一段内容到达时消失 */
  notice?: string;
}

const OPEN = '<think>';
const CLOSE = '</think>';

export class ThinkTagSplitter {
  private inThink = false;
  private buffer = '';

  push(chunk: string): StreamDelta[] {
    this.buffer += chunk;
    const out: StreamDelta[] = [];
    for (;;) {
      const tag = this.inThink ? CLOSE : OPEN;
      const at = this.buffer.indexOf(tag);
      if (at === -1) {
        const keep = partialSuffix(this.buffer, tag);
        const emit = this.buffer.slice(0, this.buffer.length - keep);
        if (emit) out.push(this.inThink ? { reasoning: emit } : { text: emit });
        this.buffer = this.buffer.slice(this.buffer.length - keep);
        return out;
      }
      const before = this.buffer.slice(0, at);
      if (before) out.push(this.inThink ? { reasoning: before } : { text: before });
      this.buffer = this.buffer.slice(at + tag.length);
      this.inThink = !this.inThink;
    }
  }

  flush(): StreamDelta[] {
    const rest = this.buffer;
    this.buffer = '';
    if (!rest) return [];
    return [this.inThink ? { reasoning: rest } : { text: rest }];
  }
}

function partialSuffix(buffer: string, tag: string): number {
  const max = Math.min(buffer.length, tag.length - 1);
  for (let n = max; n > 0; n--) if (buffer.endsWith(tag.slice(0, n))) return n;
  return 0;
}

/**
 * 一个字段的累积器:无论服务每次给的是增量,还是到目前为止的全文,push 都只返回新增的那一段。
 * 判定方式:新来的一段比已有的长、且以已有内容开头 → 全文式;否则 → 增量式,此后不再改判。
 */
export class Accum {
  text = '';
  private mode: 'delta' | 'cumulative' | null = null;

  push(piece: unknown): string {
    if (typeof piece !== 'string' || piece === '') return '';
    if (this.mode !== 'delta' && this.text && piece.length > this.text.length && piece.startsWith(this.text)) {
      const add = piece.slice(this.text.length);
      this.text = piece;
      if (this.text.length >= 12) this.mode = 'cumulative';
      return add;
    }
    if (this.mode === 'cumulative' && this.text.startsWith(piece)) return ''; // 重复已有内容
    if (this.text && !this.mode) this.mode = 'delta';
    this.text += piece;
    return piece;
  }
}

interface ChunkPart {
  content?: unknown;
  reasoning_content?: unknown;
  reasoning?: unknown;
  reasoning_details?: unknown;
}

interface Chunk {
  choices?: { index?: number; finish_reason?: unknown; delta?: ChunkPart | null; message?: ChunkPart | null }[];
}

/** 回答在输出上限处被截断时,服务给出的结束原因(OpenAI 兼容:length;Claude:max_tokens) */
export const CUT_REASONS: ReadonlySet<string> = new Set(['length', 'max_tokens']);

/** 读一条回答的流:逐条喂入 SSE 的 data JSON,得到 { text } / { reasoning } 增量。 */
export class StreamReader {
  private readonly splitter = new ThinkTagSplitter();
  private readonly content = new Accum();
  private readonly reasoning = new Accum();
  private readonly details = new Map<number, Accum>();
  private fromDetails = false;
  /** 收尾事件里的整条正文(有的服务会带) */
  private whole: string | null = null;
  /** 服务给出的结束原因;流没有正常收尾时为 null */
  finish: string | null = null;
  /** 到目前为止的正文(不含思考) */
  answer = '';

  /** 一条 data 行里的 JSON(文本或已解析的对象);文本解析不了(心跳行等)时抛出,由调用方忽略 */
  push(data: string | object | null): StreamDelta[] {
    const parsed = (typeof data === 'string' ? JSON.parse(data) : data) as Chunk | null;
    const choice = parsed?.choices?.[0];
    if (!choice) return [];
    if (typeof choice.finish_reason === 'string' && choice.finish_reason) this.finish = choice.finish_reason;
    if (choice.message && typeof choice.message.content === 'string') this.whole = choice.message.content;
    const d = choice.delta;
    if (!d) return [];
    const out: StreamDelta[] = [];
    const thought = this.thought(d);
    if (thought) out.push({ reasoning: thought });
    if (typeof d.content === 'string') this.write(this.content.push(d.content), out);
    return out;
  }

  /** 流结束:冲出缓冲,并补上只在收尾事件里出现的正文 */
  end(): StreamDelta[] {
    const out: StreamDelta[] = [];
    if (this.whole !== null && this.whole.length > this.content.text.length && this.whole.startsWith(this.content.text)) {
      const rest = this.whole.slice(this.content.text.length);
      this.content.text = this.whole;
      this.write(rest, out);
    }
    for (const d of this.splitter.flush()) this.keep(d, out);
    return out;
  }

  /**
   * 这一段里新增的思考。reasoning_details 一旦带来过文字,这条流的思考就只从它读:
   * 同一段里的 reasoning_content 常是同一内容的另一份,两处都读会重复。
   */
  private thought(d: ChunkPart): string {
    let added = '';
    if (Array.isArray(d.reasoning_details)) {
      d.reasoning_details.forEach((item: unknown, k: number) => {
        if (!item || typeof item !== 'object') return;
        const det = item as { index?: unknown; text?: unknown; summary?: unknown };
        const index = typeof det.index === 'number' ? det.index : k;
        let slot = this.details.get(index);
        if (!slot) {
          slot = new Accum();
          this.details.set(index, slot);
        }
        added += slot.push(typeof det.text === 'string' ? det.text : det.summary);
      });
    }
    if (added) this.fromDetails = true;
    if (this.fromDetails) return added;
    return this.reasoning.push(typeof d.reasoning_content === 'string' ? d.reasoning_content : d.reasoning);
  }

  private write(piece: string, out: StreamDelta[]): void {
    if (!piece) return;
    for (const d of this.splitter.push(piece)) this.keep(d, out);
  }

  private keep(d: StreamDelta, out: StreamDelta[]): void {
    if (d.text) this.answer += d.text;
    out.push(d);
  }
}

/** 兼容旧接口:无状态地解析一条 data JSON(只适用于逐段增量的流;新代码用 StreamReader) */
export function deltasFromJson(data: string, splitter: ThinkTagSplitter): StreamDelta[] {
  const parsed = JSON.parse(data) as Chunk;
  const d = parsed.choices?.[0]?.delta;
  if (!d) return [];
  const out: StreamDelta[] = [];
  let reasoning = typeof d.reasoning_content === 'string' ? d.reasoning_content : typeof d.reasoning === 'string' ? d.reasoning : '';
  if (!reasoning && Array.isArray(d.reasoning_details)) {
    reasoning = d.reasoning_details.map((item: unknown) => (item && typeof item === 'object' && typeof (item as { text?: unknown }).text === 'string' ? (item as { text: string }).text : '')).join('');
  }
  if (reasoning) out.push({ reasoning });
  if (typeof d.content === 'string' && d.content) out.push(...splitter.push(d.content));
  return out;
}

/**
 * 一条回答结束时没有任何正文,该对用户说什么。finish 是服务给出的结束原因:
 * length / max_tokens → 输出上限全用在了思考上;content_filter → 被内容安全拦下;其余 → 只说没有正文。
 */
export function noAnswerMessage(finish: string | null, lang: 'en' | 'zh'): string {
  const say = (en: string, zh: string) => (lang === 'zh' ? zh : en);
  if (finish && CUT_REASONS.has(finish)) {
    return say(
      'The model used up its whole reply on thinking and wrote no answer. Please ask again; a shorter or more specific question leaves it more room to answer.',
      '模型把这次回复的输出额度都用在了思考上,没有写出正文。请再问一次;问题更短、更具体时,留给回答的空间会更多。',
    );
  }
  if (finish === 'content_filter') {
    return say('The model service withheld this answer (its content filter stopped it). Try rephrasing the question.', '模型服务没有给出这次回答(被它的内容安全策略拦下)。请换一种问法再试。');
  }
  return say('The model ended its reply without writing an answer. Please ask again.', '模型结束了回复,但没有写出正文。请再问一次。');
}
