import { describe, expect, it } from 'vitest';
import type { RowEntry } from '../hooks/rowModel';
import { groupLayout, groupOrder } from './grouping';

type Row = { id: string; key: unknown };

/** Entries for rows given as `id:key` pairs, in that order. */
function entries(...pairs: [string, unknown][]): RowEntry<Row>[] {
  return pairs.map(([id, key], index) => ({ row: { id, key }, id, index }));
}

const byKey = (row: Row) => row.key as string | number;
const ids = (list: readonly RowEntry<Row>[]) => list.map((entry) => entry.id);

describe('groupOrder', () => {
  it('orders groups by first appearance in all, rows by sorted order', () => {
    const all = entries(['b1', 'b'], ['a1', 'a'], ['b2', 'b'], ['a2', 'a']);
    const sorted = [all[3], all[0], all[1], all[2]];
    expect(ids(groupOrder(sorted, all, byKey))).toEqual(['b1', 'b2', 'a2', 'a1']);
  });

  it('treats 1 and "1" as one group and groups undefined and null by their names', () => {
    const all = entries(['n', 1], ['u', undefined], ['s', '1'], ['z', null], ['u2', 'undefined']);
    expect(ids(groupOrder(all, all, byKey))).toEqual(['n', 's', 'u', 'u2', 'z']);
  });

  it('places groups missing from all after the known ones, in sorted order', () => {
    const all = entries(['z1', 'z'], ['a1', 'a']);
    const sorted = entries(['c1', 'c'], ['a1', 'a'], ['c2', 'c']);
    expect(ids(groupOrder(sorted, all, byKey))).toEqual(['a1', 'c1', 'c2']);
  });
});

describe('groupLayout', () => {
  const scope = entries(['a1', 'a'], ['a2', 'a'], ['b1', 'b'], ['a3', 'a'], ['b2', 'b']);
  const displayed = [scope[0], scope[1], scope[2], scope[3]];

  it('opens a heading at 0 and wherever the key changes', () => {
    const layout = groupLayout(displayed, scope, byKey);
    expect([...layout.starts]).toEqual([0, 2, 3]);
    expect([...layout.headingsUpTo]).toEqual([1, 1, 2, 3]);
    expect(layout.headings).toBe(3);
  });

  it('returns the raw key and every scope row of the group, same array each call', () => {
    const layout = groupLayout(displayed, scope, byKey);
    const first = layout.heading(2);
    expect(first.groupKey).toBe('b');
    expect(first.rows).toEqual([scope[2].row, scope[4].row]);
    expect(layout.heading(2)).toBe(first);
    expect(layout.heading(2).rows).toBe(first.rows);
    expect(layout.heading(0).rows).toEqual([scope[0].row, scope[1].row, scope[3].row]);
  });

  it('keeps the raw numeric key while matching its string form', () => {
    const numeric = entries(['x', 1], ['y', '1']);
    const layout = groupLayout(numeric, numeric, byKey);
    expect(layout.headings).toBe(1);
    expect(layout.heading(0).groupKey).toBe(1);
    expect(layout.heading(1)).toEqual({ groupKey: '1', rows: [numeric[0].row, numeric[1].row] });
  });

  it('has no starts and no headings for an empty list', () => {
    const layout = groupLayout([], scope, byKey);
    expect(layout.starts.size).toBe(0);
    expect(layout.headings).toBe(0);
    expect(layout.headingsUpTo.length).toBe(0);
  });

  it('gives a stable empty group for a displayed key missing from the scope', () => {
    const displayed = entries(['q', 'q']);
    const layout = groupLayout(displayed, [], byKey);
    expect(layout.heading(0).rows).toEqual([]);
    expect(layout.heading(0).rows).toBe(layout.heading(0).rows);
  });
});
