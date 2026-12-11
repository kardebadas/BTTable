import type { RowEntry } from '../hooks/rowModel';
import { compareSortKeys, sortKey } from './compare';
import type { Column } from './types';
import { getColumnValue } from './values';

/** One cell to render in a row: its column and how far it spans. */
export type PlannedCell<R> = { column: Column<R>; colSpan: number; rowSpan: number };

/** True for a present string, number, boolean, bigint or valid `Date`: the values that can merge. */
function isMergeable(value: unknown): boolean {
  if (value instanceof Date) return !Number.isNaN(value.getTime());
  if (typeof value === 'string') return value.trim() !== '';
  if (typeof value === 'number') return !Number.isNaN(value);
  return typeof value === 'boolean' || typeof value === 'bigint';
}

/**
 * True when two column values share a merged cell: both mergeable and equal under the sort-key
 * comparison sorting uses. Blanks and other kinds (objects, arrays, elements) never merge.
 */
export function sameMergeValue(a: unknown, b: unknown): boolean {
  if (!isMergeable(a) || !isMergeable(b)) return false;
  if (a === b) return true;
  if (typeof a === 'bigint' || typeof b === 'bigint') return false;
  return compareSortKeys(sortKey(a), sortKey(b)) === 0;
}

/** Run lengths from run starts: `n` on a run's first position, `0` on the positions it covers. */
function runLengths(starts: readonly boolean[]): number[] {
  const lengths: number[] = new Array<number>(starts.length).fill(0);
  let length = 0;
  for (let p = starts.length - 1; p >= 0; p--) {
    length++;
    if (starts[p]) {
      lengths[p] = length;
      length = 0;
    }
  }
  return lengths;
}

/** Where a column's runs start: at an inherited break or where its value differs from the row above. */
function runStarts<R>(entries: readonly RowEntry<R>[], column: Column<R>, breaks: readonly boolean[]): boolean[] {
  const values = entries.map((entry) => getColumnValue(column, entry.row));
  return values.map((value, p) => breaks[p] || !sameMergeValue(values[p - 1], value));
}

/**
 * Per entry, the comma-joined `rowSpan` of each `mergeRows` column in column order: the run
 * length on its first row, `0` on covered rows. A run breaks at position 0, where
 * `breakBefore(p)` is true, on unequal values and wherever a merge column further left breaks.
 */
export function mergeSpans<R>(entries: readonly RowEntry<R>[], columns: readonly Column<R>[], breakBefore: (position: number) => boolean): string[] {
  let breaks = entries.map((_, p) => p === 0 || breakBefore(p));
  const plans: number[][] = entries.map(() => []);
  for (const column of columns) {
    if (!column.mergeRows) continue;
    breaks = runStarts(entries, column, breaks);
    runLengths(breaks).forEach((length, p) => plans[p].push(length));
  }
  return plans.map((plan) => plan.join(','));
}

/** The span a column asks for on this row: floored, and 1 when below 2 or not finite. */
function requestedSpan<R>(column: Column<R>, entry: RowEntry<R>): number {
  const span = Math.floor(column.colSpan?.(entry.row, entry.index) ?? 1);
  return Number.isFinite(span) && span >= 2 ? span : 1;
}

/** `requested` clamped so the cell at `start` stops at the last column and before a `mergeRows` column. */
function clampSpan<R>(columns: readonly Column<R>[], start: number, requested: number): number {
  let width = 1;
  while (width < requested && start + width < columns.length && !columns[start + width].mergeRows) width++;
  return width;
}

/**
 * The cells one row renders, from its `mergeSpans` plan (`undefined`: every `rowSpan` 1).
 * Merge cells covered by a run above and columns covered by a `colSpan` are omitted.
 */
export function rowCells<R>(columns: readonly Column<R>[], entry: RowEntry<R>, spans: string | undefined): PlannedCell<R>[] {
  const rowSpans = spans === undefined ? [] : spans.split(',').map(Number);
  const cells: PlannedCell<R>[] = [];
  let merged = 0;
  let i = 0;
  while (i < columns.length) {
    const column = columns[i];
    if (column.mergeRows) {
      const rowSpan = rowSpans[merged++] ?? 1;
      if (rowSpan > 0) cells.push({ column, colSpan: 1, rowSpan });
      i++;
      continue;
    }
    const colSpan = clampSpan(columns, i, requestedSpan(column, entry));
    cells.push({ column, colSpan, rowSpan: 1 });
    i += colSpan;
  }
  return cells;
}
