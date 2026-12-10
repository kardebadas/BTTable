import type { Column, HeaderGroup } from './types';

/** A leaf header or one consecutive run of columns belonging to a band. */
export type HeaderRun<R> = { kind: 'leaf'; column: Column<R> } | { kind: 'band'; group: HeaderGroup; span: number; occurrence: number };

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
  const occurrences = new Map<string, number>();
  for (const column of columns) {
    const group = membership.get(column.key);
    const previous = runs[runs.length - 1];
    if (!group) {
      runs.push({ kind: 'leaf', column });
    } else if (previous?.kind === 'band' && previous.group === group) {
      previous.span += 1;
    } else {
      const occurrence = occurrences.get(group.key) ?? 0;
      runs.push({ kind: 'band', group, span: 1, occurrence });
      occurrences.set(group.key, occurrence + 1);
    }
  }
  return runs;
}

/** Whether any shown column belongs to a group, i.e. the band row has at least one band. */
export function hasBands<R>(columns: readonly Column<R>[], groups: readonly HeaderGroup[] | undefined): boolean {
  return headerRuns(columns, groups ?? []).some((run) => run.kind === 'band');
}
