import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { dotField, rollout } from '../src/components/dots.mjs';

const count = (path) => path.match(/M/g)?.length ?? 0;
const places = (path) =>
  [...path.matchAll(/M([\d.]+) ([\d.]+)h0/g)].map((m) => m.slice(1).map(Number));

describe('dot field', () => {
  const hero = { columns: 48, rows: 16, spacing: 30, share: rollout, bug: [18, 5] };

  it('gives the same pattern for the same input', () => {
    assert.deepEqual(dotField(hero), dotField(hero));
  });

  it('draws every dot once', () => {
    const { lit, unlit, width, height } = dotField({
      columns: 20,
      rows: 17,
      spacing: 36,
      share: 0.3,
    });
    const all = [...places(lit), ...places(unlit)].map(String);
    assert.equal(new Set(all).size, 340);
    assert.equal(all.length, 340);
    assert.deepEqual([width, height], [720, 612]);
  });

  it('lights the share of dots it is given', () => {
    for (const share of [0, 0.03, 0.3, 0.5, 1]) {
      const { lit } = dotField({ columns: 20, rows: 17, spacing: 36, share });
      assert.equal(count(lit), Math.ceil(340 * share), `share ${share}`);
    }
  });

  it('rolls out from a few dots on the left to every dot on the right', () => {
    const lit = places(dotField(hero).lit);
    const shareBetween = (from, to) =>
      lit.filter(([x]) => x >= from * 1440 && x < to * 1440).length / (768 * (to - from));
    const quarters = [0, 0.25, 0.5, 0.75].map((from) => shareBetween(from, from + 0.25));
    assert.ok(quarters[0] < 0.05, String(quarters));
    assert.deepEqual(
      quarters,
      quarters.toSorted((a, b) => a - b),
    );
    assert.equal(shareBetween(0.875, 1), 1);
  });

  it('draws one bug where it is asked to, with no lit dot around it', () => {
    const { bug, lit, unlit } = dotField(hero);
    assert.deepEqual([bug.cx, bug.cy], [555, 165]);
    for (const [x, y] of places(lit)) assert.ok(Math.hypot(x - 555, y - 165) >= 60, `${x} ${y}`);
    assert.ok(!places(unlit).some(([x, y]) => x === 555 && y === 165));
    assert.equal(dotField({ ...hero, bug: undefined }).bug, undefined);
  });
});
