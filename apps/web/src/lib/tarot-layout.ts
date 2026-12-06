/**
 * Where the cards of each spread lie on the table, for the small map shown above a reading. A place is measured in
 * card widths (x) and card heights (y) from the top left and may be fractional; `across` marks a card laid
 * sideways over the one before it. `cols` and `rows` are the size of the whole layout in the same units.
 */
import type { TarotSpread } from '@ziwei/core';

export interface SpreadPlace {
  x: number;
  y: number;
  across?: boolean;
}

export interface SpreadLayout {
  cols: number;
  rows: number;
  places: readonly SpreadPlace[];
}

const at = (x: number, y: number): SpreadPlace => ({ x, y });
const across = (x: number, y: number): SpreadPlace => ({ x, y, across: true });

export const SPREAD_LAYOUTS: Record<TarotSpread['id'], SpreadLayout> = {
  single: { cols: 1, rows: 1, places: [at(0, 0)] },
  three: { cols: 3, rows: 1, places: [at(0, 0), at(1, 0), at(2, 0)] },
  // the two paths side by side above; where I stand, what helps and what to keep in mind in a row below
  choice: { cols: 3, rows: 2, places: [at(0, 1), at(0.5, 0), at(1.5, 0), at(1, 1), at(2, 1)] },
  // the matter with its crossing card in the middle, the recent past to the left, what is emerging to the right, the root below
  cross: { cols: 3, rows: 2, places: [at(1, 0), across(1, 0), at(1, 1), at(0, 0), at(2, 0)] },
  // the two people left and right, what connects them above and what stands between below; help and direction to the side
  relationship: { cols: 4, rows: 2, places: [at(0, 0.5), at(2, 0.5), at(1, 0), at(1, 1), at(3, 0), at(3, 1)] },
  // an arc from left to right
  horseshoe: { cols: 7, rows: 2.5, places: [at(0, 1.5), at(1, 0.75), at(2, 0.25), at(3, 0), at(4, 0.25), at(5, 0.75), at(6, 1.5)] },
  // the cross on the left (centre, crossing, below, left, above, right) and the staff on the right, read upwards
  celtic: {
    cols: 4.25,
    rows: 4,
    places: [at(1, 1.5), across(1, 1.5), at(1, 2.5), at(0, 1.5), at(1, 0.5), at(2, 1.5), at(3.25, 3), at(3.25, 2), at(3.25, 1), at(3.25, 0)],
  },
};
