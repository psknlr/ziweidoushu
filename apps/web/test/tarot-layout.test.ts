/** The spread maps: every spread has a place for each of its positions, inside the layout, and no two cards cover each other. */
import { describe, expect, test } from 'vitest';
import { TAROT_SPREADS } from '@ziwei/core';
import { SPREAD_LAYOUTS } from '../src/lib/tarot-layout.js';

describe('spread layouts', () => {
  test('one place per position, inside the layout', () => {
    expect(Object.keys(SPREAD_LAYOUTS).sort()).toEqual(TAROT_SPREADS.map((s) => s.id).sort());
    for (const spread of TAROT_SPREADS) {
      const layout = SPREAD_LAYOUTS[spread.id];
      expect(layout.places, spread.id).toHaveLength(spread.positions.length);
      for (const place of layout.places) {
        expect(place.x, spread.id).toBeGreaterThanOrEqual(0);
        expect(place.y, spread.id).toBeGreaterThanOrEqual(0);
        expect(place.x + 1, spread.id).toBeLessThanOrEqual(layout.cols);
        expect(place.y + 1, spread.id).toBeLessThanOrEqual(layout.rows);
      }
      // nothing is wasted: some card touches the right edge and some card the bottom edge
      expect(Math.max(...layout.places.map((p) => p.x + 1)), spread.id).toBe(layout.cols);
      expect(Math.max(...layout.places.map((p) => p.y + 1)), spread.id).toBe(layout.rows);
    }
  });

  test('cards do not cover each other, except a card laid across the one before it', () => {
    for (const spread of TAROT_SPREADS) {
      const { places } = SPREAD_LAYOUTS[spread.id];
      places.forEach((a, i) => {
        if (a.across) {
          expect(i, spread.id).toBeGreaterThan(0);
          expect({ x: a.x, y: a.y }, spread.id).toEqual({ x: places[i - 1]!.x, y: places[i - 1]!.y });
          return;
        }
        places.forEach((b, j) => {
          if (j <= i || b.across) return;
          const apart = Math.abs(a.x - b.x) >= 1 || Math.abs(a.y - b.y) >= 1;
          expect(apart, `${spread.id}: ${i + 1} and ${j + 1}`).toBe(true);
        });
      });
    }
    expect(SPREAD_LAYOUTS.celtic.places.filter((p) => p.across)).toHaveLength(1);
    expect(SPREAD_LAYOUTS.cross.places[1]?.across).toBe(true);
  });
});
