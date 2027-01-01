import { deepStrictEqual, equal, ok } from 'node:assert/strict';
import { test } from 'vitest';
import { createBoard, hint, SIZE, swap, TARGET, type Board } from '../src/lib/castle-match.js';

const seeded = (seed: number) => () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32;
const from = (text: string): Board => Array.from(text, (v, id) => ({ kind: Number(v), id }));

function playable(board: Board) {
  equal(board.length, SIZE * SIZE);
  equal(new Set(board.map(t => t.id)).size, board.length);
  for (const t of board) ok(Number.isInteger(t.kind) && t.kind >= 0 && t.kind < 5);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE - 2; x++) {
      for (const [at, step] of [[y * SIZE + x, 1], [x * SIZE + y, SIZE]] as const) {
        ok(new Set([0, 1, 2].map(k => board[at + k * step]!.kind)).size > 1);
      }
    }
  }
  ok(hint(board));
}

test('every suggested move works and a short round needs at most four successful swaps', () => {
  equal(SIZE, 6);
  equal(TARGET, 12);
  for (let seed = 0; seed < 60; seed++) {
    const random = seeded(seed);
    let board = createBoard(random);
    let score = 0;
    playable(board);
    for (let i = 0; i < 4 && score < TARGET; i++) {
      const move = swap(board, ...hint(board)!, random);
      ok(move && move.cleared >= 3);
      equal(move.cleared, move.waves.reduce((n, w) => n + w.removed.length, 0));
      score += move.cleared;
      board = move.board;
      playable(board);
    }
    ok(score >= TARGET);
  }
});

test('do not wrap edges, swap diagonally, accept out-of-range indices or refill failed swaps', () => {
  const board = from('012340123401234012340123401234012340');
  const initial = structuredClone(board);
  equal(hint(board), null);
  for (const [a, b] of [[5, 6], [0, 7], [0, 2], [-1, 0], [35, 36], [0.5, 1], [1, 1], [0, 1]] as const) {
    equal(swap(board, a, b, () => { throw new Error('Unexpected refill'); }), null);
  }
  deepStrictEqual(board, initial);
});

test('duplicate intersections are removed once; the input and survivors keep their identities', () => {
  const board = from('113301320312241441321002033114401412');
  const initial = structuredClone(board);
  const move = swap(board, 26, 32, seeded(10));
  ok(move);
  deepStrictEqual(board, initial);
  equal(move.swapped[26], board[32]);
  equal(move.swapped[32], board[26]);
  deepStrictEqual(move.waves[0]!.removed, [14, 20, 26, 27, 28]);
  for (const { before, removed, after } of move.waves) {
    for (let col = 0; col < SIZE; col++) {
      const survivors = before.filter((_, i) => i % SIZE === col && !removed.includes(i));
      const column = after.filter((_, i) => i % SIZE === col);
      deepStrictEqual(column.slice(SIZE - survivors.length), survivors);
    }
  }
});

test('gravity can trigger a second wave without another gesture', () => {
  const random = seeded(2);
  const move = swap(createBoard(random), 1, 2, random);
  ok(move);
  deepStrictEqual(move.waves.map(w => w.removed), [[2, 8, 14], [2, 3, 4]]);
  equal(move.waves[0]!.after, move.waves[1]!.before);
  equal(move.cleared, 6);
});

test('automatically deal a playable board after a dead end or a pathological refill loop', () => {
  const dead = swap(from('122430010042003322414103023021131443'), 6, 7, seeded(0));
  ok(dead?.reshuffled);
  equal(hint(dead.waves.at(-1)!.after), null);
  playable(dead.board);
  const constant = () => 0;
  const board = createBoard(constant);
  const endless = swap(board, ...hint(board)!, constant);
  ok(endless?.reshuffled);
  playable(endless.board);
});
