import type { RowEntry } from '../hooks/rowModel';

/** Group key of a row; `1` and `'1'` name the same group. */
export type GroupKeyFn<R> = (row: R) => string | number;

/** Where group headings sit in a displayed row list, and what each heading covers. */
export type GroupLayout<R> = {
  starts: ReadonlySet<number>;
  headingsUpTo: Int32Array;
  headings: number;
  heading: (position: number) => { groupKey: string | number; rows: readonly R[] };
};

/** Shared empty group, so a key missing from the scope still yields one stable array. */
const NO_ROWS: readonly never[] = [];

/** Entries bucketed by `String(groupBy(row))`, buckets in first-appearance order. */
function bucketByKey<R, T>(entries: readonly RowEntry<R>[], groupBy: GroupKeyFn<R>, pick: (entry: RowEntry<R>) => T): Map<string, T[]> {
  const buckets = new Map<string, T[]>();
  for (const entry of entries) {
    const key = String(groupBy(entry.row));
    const bucket = buckets.get(key);
    if (bucket) bucket.push(pick(entry));
    else buckets.set(key, [pick(entry)]);
  }
  return buckets;
}

/**
 * Stable partition of `sorted` by group: groups follow their first appearance in `all`
 * (unknown groups after, in `sorted` order), rows inside a group keep `sorted` order.
 */
export function groupOrder<R>(sorted: readonly RowEntry<R>[], all: readonly RowEntry<R>[], groupBy: GroupKeyFn<R>): RowEntry<R>[] {
  const buckets = bucketByKey(sorted, groupBy, (entry) => entry);
  const order = new Set<string>();
  for (const entry of all) {
    const key = String(groupBy(entry.row));
    if (buckets.has(key)) order.add(key);
  }
  for (const key of buckets.keys()) order.add(key);
  return [...order].flatMap((key) => buckets.get(key) as RowEntry<R>[]);
}

/** Display positions that open a group: 0 and wherever the key differs from the row before. */
function groupStarts<R>(displayed: readonly RowEntry<R>[], groupBy: GroupKeyFn<R>): Set<number> {
  const starts = new Set<number>();
  let previous: string | undefined;
  displayed.forEach((entry, position) => {
    const key = String(groupBy(entry.row));
    if (key !== previous) starts.add(position);
    previous = key;
  });
  return starts;
}

/** Heading positions and per-group rows for `displayed`; group rows come from `scope`. `heading(p)` returns one object per position, so a row memo can compare it. */
export function groupLayout<R>(displayed: readonly RowEntry<R>[], scope: readonly RowEntry<R>[], groupBy: GroupKeyFn<R>): GroupLayout<R> {
  const starts = groupStarts(displayed, groupBy);
  const headingsUpTo = new Int32Array(displayed.length);
  let count = 0;
  for (let position = 0; position < displayed.length; position += 1) {
    if (starts.has(position)) count += 1;
    headingsUpTo[position] = count;
  }
  const rowsByKey = bucketByKey(scope, groupBy, (entry) => entry.row);
  const cache = new Map<number, { groupKey: string | number; rows: readonly R[] }>();
  const heading = (position: number) => {
    const cached = cache.get(position);
    if (cached) return cached;
    const groupKey = groupBy(displayed[position].row);
    const context = { groupKey, rows: rowsByKey.get(String(groupKey)) ?? NO_ROWS };
    cache.set(position, context);
    return context;
  };
  return { starts, headingsUpTo, headings: count, heading };
}
