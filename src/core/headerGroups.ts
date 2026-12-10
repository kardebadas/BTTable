import type { Column, HeaderGroup } from './types';

/** A leaf header or one consecutive run of columns belonging to a band. */
export type HeaderRun<R> = { kind: 'leaf'; column: Column<R> } | { kind: 'band'; group: HeaderGroup; span: number; firstColumnKey: string };

/** First group owning each column key, including keys currently hidden. */
function columnGroups(groups: readonly HeaderGroup[]): Map<string, HeaderGroup> {
  const membership = new Map<string, HeaderGroup>();
  for (const group of groups) {
    for (const key of group.columns) {
      if (!membership.has(key)) membership.set(key, group);
    }
  }
  return membership;
}

/** Maximal band runs and ungrouped leaves in displayed column order; inputs stay unchanged. */
export function headerRuns<R>(columns: readonly Column<R>[], groups: readonly HeaderGroup[]): HeaderRun<R>[] {
  const membership = columnGroups(groups);
  const runs: HeaderRun<R>[] = [];
  for (const column of columns) {
    const group = membership.get(column.key);
    const previous = runs[runs.length - 1];
    if (!group) {
      runs.push({ kind: 'leaf', column });
    } else if (previous?.kind === 'band' && previous.group === group) {
      previous.span += 1;
    } else {
      runs.push({ kind: 'band', group, span: 1, firstColumnKey: column.key });
    }
  }
  return runs;
}
