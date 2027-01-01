// The Rollout dot pattern: a grid of dots, some of them lit. It has no randomness of its own, so
// the same input always gives the same dots.

/** How far out the top field is, from 0 to 1, at `position` from left (0) to right (1). */
export function rollout(position) {
  if (position < 0.36) return 0.012;
  if (position < 0.52) return 0.08;
  if (position < 0.68) return 0.28;
  if (position < 0.84) return 0.62;
  return 1;
}

/**
 * The turn in which each dot lights, from 0 up to 1. Each turn draws 24 dots and keeps the one
 * furthest from all lit so far, which spreads them evenly without making rows.
 */
function lightingOrder(columns, rows) {
  const total = columns * rows;
  let seed = 7;
  const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const waiting = Array.from({ length: total }, (_, index) => index);
  const lit = [];
  const turns = [];
  for (let turn = 0; turn < total; turn += 1) {
    let best = { distance: -1 };
    for (let draw = 0; draw < 24; draw += 1) {
      const at = Math.floor(next() * waiting.length);
      const column = waiting[at] % columns;
      const row = Math.floor(waiting[at] / columns);
      let distance = Infinity;
      for (const dot of lit) {
        distance = Math.min(distance, (dot.column - column) ** 2 + (dot.row - row) ** 2);
      }
      if (distance > best.distance) best = { distance, at, column, row };
    }
    turns[waiting.splice(best.at, 1)[0]] = turn / total;
    lit.push(best);
  }
  return turns;
}

/**
 * A field of `columns` by `rows` dots, `spacing` apart. `share` is how many are lit, from 0 to 1,
 * or a function that gives it for a position from left to right. `bug` is the [column, row] of
 * one dot drawn apart, which keeps the dots around it unlit.
 */
export function dotField({ columns, rows, spacing, share, bug }) {
  const shareAt = typeof share === 'function' ? share : () => share;
  const turns = lightingOrder(columns, rows);
  const center = (index) => (index + 0.5) * spacing;
  let lit = '';
  let unlit = '';
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const toBug = bug ? Math.hypot(bug[0] - column, bug[1] - row) : Infinity;
      if (toBug === 0) continue;
      // A line of no length with round ends is a dot, and far shorter to write than a circle.
      const dot = `M${center(column)} ${center(row)}h0`;
      const isLit = toBug >= 2.3 && turns[row * columns + column] < shareAt(column / (columns - 1));
      if (isLit) lit += dot;
      else unlit += dot;
    }
  }
  return {
    width: columns * spacing,
    height: rows * spacing,
    dotSize: spacing * 0.627,
    lit,
    unlit,
    bug: bug && { cx: center(bug[0]), cy: center(bug[1]), r: spacing * 0.392 },
  };
}
