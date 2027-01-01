/** Row-major board. Tile IDs survive a move and gravity so the view can animate each piece. */
export const SIZE = 6;
export const TARGET = 12;
const KINDS = 5;
const CELLS = SIZE * SIZE;
const MAX_WAVES = 8;
export type Tile = { id: number; kind: number };
export type Board = Tile[];
export type Wave = { before: Board; removed: number[]; after: Board };
export type Move = { swapped: Board; waves: Wave[]; board: Board; cleared: number; reshuffled: boolean };
type Random = () => number;
const pick = (random: Random, n: number) => Math.min(n - 1, Math.max(0, Math.floor(random() * n) || 0));

/** All overlapping triples count as one simultaneous wave. A crossing is scored only once. */
function matches(board: Board): number[] {
  const found = new Set<number>();
  for (let i = 0; i < CELLS; i++) {
    for (const step of [1, SIZE]) {
      if (step === 1 ? i % SIZE >= SIZE - 2 : i >= CELLS - 2 * SIZE) continue;
      const kind = board[i]!.kind;
      if (kind === board[i + step]!.kind && kind === board[i + 2 * step]!.kind) {
        found.add(i);
        found.add(i + step);
        found.add(i + 2 * step);
      }
    }
  }
  return [...found].sort((a, b) => a - b);
}

function trial(board: Board, a: number, b: number) {
  const first = board[a], second = board[b];
  if (board.length !== CELLS || !Number.isInteger(a) || !Number.isInteger(b) || !first || !second) return null;
  const distance = Math.abs(a % SIZE - b % SIZE) + Math.abs(Math.floor(a / SIZE) - Math.floor(b / SIZE));
  if (distance !== 1 || first.kind === second.kind) return null;
  const swapped = board.slice();
  swapped[a] = second;
  swapped[b] = first;
  const removed = matches(swapped);
  return removed.includes(a) || removed.includes(b) ? { swapped, removed } : null;
}

export function hint(board: Board): [number, number] | null {
  for (let a = 0; a < CELLS; a++) {
    for (const b of [a + 1, a + SIZE]) if (trial(board, a, b)) return [a, b];
  }
  return null;
}

/** Avoid initial runs by construction, even with a constant random source. */
function deal(random: Random, nextId: number): Board {
  const board: Board = [];
  for (let i = 0; i < CELLS; i++) {
    const choices = [0, 1, 2, 3, 4];
    for (const stride of [1, SIZE]) {
      if (stride === 1 ? i % SIZE < 2 : i < 2 * SIZE) continue;
      const k = board[i - stride]!.kind;
      if (k === board[i - 2 * stride]!.kind && choices.includes(k)) choices.splice(choices.indexOf(k), 1);
    }
    board.push({ id: nextId++, kind: choices[pick(random, choices.length)]! });
  }
  if (hint(board)) return board;
  // The diagonal pattern has no triples. Swapping its middle two pieces makes a horizontal run.
  const fixed = board.map(({ id }, i) => ({ id, kind: (i % SIZE + Math.floor(i / SIZE)) % KINDS }));
  fixed[2]!.kind = fixed[SIZE + 1]!.kind = 0;
  return fixed;
}

export function createBoard(random: Random = Math.random): Board {
  return deal(random, 1);
}

export function swap(board: Board, a: number, b: number, random: Random = Math.random): Move | null {
  const move = trial(board, a, b);
  if (!move) return null;
  const waves: Wave[] = [];
  let { swapped: before, removed } = move;
  let nextId = Math.max(...board.map(t => t.id)) + 1;
  let cleared = 0;
  // Bound even a pathological refill sequence. A redeal never awards extra points.
  while (removed.length && waves.length < MAX_WAVES) {
    const gone = new Set(removed);
    const after: Board = [];
    for (let x = 0; x < SIZE; x++) {
      let dest = CELLS - SIZE + x;
      for (let i = dest; i >= 0; i -= SIZE) {
        if (gone.has(i)) continue;
        after[dest] = before[i]!;
        dest -= SIZE;
      }
      for (; dest >= 0; dest -= SIZE) after[dest] = { id: nextId++, kind: pick(random, KINDS) };
    }
    waves.push({ before, removed, after });
    cleared += removed.length;
    before = after;
    removed = matches(before);
  }
  const reshuffled = !!removed.length || !hint(before);
  return { swapped: move.swapped, waves, cleared, reshuffled, board: reshuffled ? deal(random, nextId) : before };
}
