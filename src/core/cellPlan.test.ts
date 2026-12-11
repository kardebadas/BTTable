import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import type { RowEntry } from '../hooks/rowModel';
import { mergeSpans, rowCells, sameMergeValue } from './cellPlan';
import type { Column } from './types';

type Row = Record<string, unknown>;

/** Entries for the given rows, ids and indexes by position. */
function entries(...rows: Row[]): RowEntry<Row>[] {
  return rows.map((row, index) => ({ row, id: index, index }));
}

/** Plain columns named by key; options merged into every one of them. */
function columns(keys: string[], options: Partial<Column<Row>> = {}): Column<Row>[] {
  return keys.map((key) => ({ key, header: key, ...options }));
}

const never = () => false;
const shape = (cells: ReturnType<typeof rowCells<Row>>) => cells.map((cell) => [cell.column.key, cell.colSpan, cell.rowSpan]);

describe('sameMergeValue', () => {
  it('compares present values as sorting does', () => {
    expect(sameMergeValue('a', 'A')).toBe(true);
    expect(sameMergeValue(1, '1')).toBe(true);
    expect(sameMergeValue(new Date(2026, 0, 2), new Date(2026, 0, 2))).toBe(true);
    expect(sameMergeValue(true, true)).toBe(true);
    expect(sameMergeValue('a', 'b')).toBe(false);
    expect(sameMergeValue(Infinity, Infinity)).toBe(true);
  });

  it('compares bigints by value', () => {
    expect(sameMergeValue(5n, 5n)).toBe(true);
    expect(sameMergeValue(5n, -5n)).toBe(false);
    expect(sameMergeValue(5n, 5)).toBe(false);
    expect(sameMergeValue(5n, '\uFF15')).toBe(false);
  });

  it('never merges blanks', () => {
    expect(sameMergeValue(null, null)).toBe(false);
    expect(sameMergeValue(undefined, undefined)).toBe(false);
    expect(sameMergeValue('', '')).toBe(false);
    expect(sameMergeValue('  ', '  ')).toBe(false);
    expect(sameMergeValue(NaN, NaN)).toBe(false);
    const invalid = new Date('nope');
    expect(sameMergeValue(invalid, invalid)).toBe(false);
  });

  it('never merges objects, arrays, elements or functions', () => {
    expect(sameMergeValue(createElement('b', null, 'x'), createElement('b', null, 'x'))).toBe(false);
    expect(sameMergeValue({}, {})).toBe(false);
    const list = ['x'];
    expect(sameMergeValue(list, list)).toBe(false);
    expect(sameMergeValue(never, never)).toBe(false);
  });
});

describe('mergeSpans', () => {
  const rows = entries({ a: 'x' }, { a: 'x' }, { a: 'x' }, { a: 'y' });
  const merged = columns(['a'], { mergeRows: true });

  it('spans a run on its first row and covers the rest', () => {
    expect(mergeSpans(rows, merged, never)).toEqual(['3', '0', '0', '1']);
  });

  it('breaks a run where breakBefore says so, never asking about position 0', () => {
    const asked: number[] = [];
    const breakBefore = (p: number) => {
      asked.push(p);
      return p === 2;
    };
    expect(mergeSpans(rows, merged, breakBefore)).toEqual(['2', '0', '1', '1']);
    expect(asked).toEqual([1, 2, 3]);
  });

  it('runs each merge column in column order, skipping plain columns', () => {
    const list = entries({ a: 'x', b: 1 }, { a: 'x', b: 1 }, { a: 'x', b: 2 });
    const cols = [...columns(['a'], { mergeRows: true }), ...columns(['p']), ...columns(['b'], { mergeRows: true })];
    expect(mergeSpans(list, cols, never)).toEqual(['3,2', '0,0', '0,1']);
  });

  it('breaks a column wherever a merge column further left breaks', () => {
    const list = entries({ a: 'x', b: 1 }, { a: 'x', b: 1 }, { a: 'y', b: 1 });
    const cols = columns(['a', 'b'], { mergeRows: true });
    expect(mergeSpans(list, cols, never)).toEqual(['2,2', '0,0', '1,1']);
  });

  it('reads values through the column accessor', () => {
    const cols: Column<Row>[] = [{ key: 'a', header: 'a', mergeRows: true, value: (row) => String(row.a).toLowerCase() }];
    expect(mergeSpans(entries({ a: 'X' }, { a: 'x' }), cols, never)).toEqual(['2', '0']);
  });

  it('gives empty plans without merge columns', () => {
    expect(mergeSpans(rows.slice(0, 2), columns(['a']), never)).toEqual(['', '']);
  });
});

describe('rowCells', () => {
  const entry = entries({ a: 1 })[0];

  it('spans a cell across the next columns and omits them', () => {
    const cols = columns(['a', 'b', 'c', 'd']);
    cols[0].colSpan = () => 2;
    expect(shape(rowCells(cols, entry, undefined))).toEqual([['a', 2, 1], ['c', 1, 1], ['d', 1, 1]]);
  });

  it('passes the row and its index to colSpan', () => {
    const cols = columns(['a', 'b']);
    const seen: unknown[] = [];
    cols[0].colSpan = (row, index) => {
      seen.push(row, index);
      return undefined;
    };
    rowCells(cols, { row: { a: 1 }, id: 'r', index: 7 }, undefined);
    expect(seen).toEqual([{ a: 1 }, 7]);
  });

  it('clamps a span at the last column', () => {
    const cols = columns(['a', 'b', 'c', 'd']);
    cols[1].colSpan = () => 99;
    expect(shape(rowCells(cols, entry, undefined))).toEqual([['a', 1, 1], ['b', 3, 1]]);
  });

  it.each([NaN, -1, 1.9, Infinity, undefined])('treats a colSpan of %s as no span', (value) => {
    const cols = columns(['a', 'b']);
    cols[0].colSpan = () => value;
    expect(shape(rowCells(cols, entry, undefined))).toEqual([['a', 1, 1], ['b', 1, 1]]);
  });

  it('floors a fractional span', () => {
    const cols = columns(['a', 'b', 'c']);
    cols[0].colSpan = () => 2.9;
    expect(shape(rowCells(cols, entry, undefined))).toEqual([['a', 2, 1], ['c', 1, 1]]);
  });

  it('stops a span before a mergeRows column', () => {
    const cols = columns(['a', 'b', 'c', 'd']);
    cols[0].colSpan = () => 4;
    cols[2].mergeRows = true;
    expect(shape(rowCells(cols, entry, '1'))).toEqual([['a', 2, 1], ['c', 1, 1], ['d', 1, 1]]);
  });

  it('sets rowSpan from the plan and omits covered merge cells', () => {
    const cols = columns(['m', 'a', 'n']);
    cols[0].mergeRows = true;
    cols[2].mergeRows = true;
    expect(shape(rowCells(cols, entry, '3,0'))).toEqual([['m', 1, 3], ['a', 1, 1]]);
    expect(shape(rowCells(cols, entry, '0,2'))).toEqual([['a', 1, 1], ['n', 1, 2]]);
  });

  it('gives every merge cell rowSpan 1 without a plan', () => {
    const cols = columns(['m', 'a'], { mergeRows: true });
    expect(shape(rowCells(cols, entry, undefined))).toEqual([['m', 1, 1], ['a', 1, 1]]);
  });

  it('treats an empty plan as none', () => {
    const cols = columns(['m', 'a']);
    cols[0].mergeRows = true;
    expect(shape(rowCells(cols, entry, ''))).toEqual([['m', 1, 1], ['a', 1, 1]]);
  });

  it('ignores colSpan on a mergeRows column', () => {
    const cols = columns(['m', 'a', 'b']);
    cols[0].mergeRows = true;
    cols[0].colSpan = () => 3;
    expect(shape(rowCells(cols, entry, '1'))).toEqual([['m', 1, 1], ['a', 1, 1], ['b', 1, 1]]);
  });
});
