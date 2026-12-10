import type { Column, HeaderGroup } from './types';

/** A leaf header or one consecutive run of columns belonging to a band. */
export type HeaderRun<R> = { kind: 'leaf'; column: Column<R> } | { kind: 'band'; group: HeaderGroup; span: number; occurrence: number };

/** Identity and displayed members of one committed band run. */
export type BandKey = Readonly<{ key: string; groupKey: string; members: readonly string[] }>;

/** Previous band identities and the next unused counter for this component's lifetime. */
export type BandKeyState = Readonly<{ bands: readonly BandKey[]; nextKey: number }>;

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

/** Match displayed runs to the first unclaimed same-group overlap from the last commit. */
export function matchBandKeys<R>(runs: readonly HeaderRun<R>[], columns: readonly Column<R>[], previous: BandKeyState): BandKeyState {
  const bands: BandKey[] = [];
  const claimed = new Set<string>();
  let nextKey = previous.nextKey;
  let offset = 0;
  for (const run of runs) {
    if (run.kind === 'leaf') {
      offset += 1;
      continue;
    }
    const members = columns.slice(offset, offset + run.span).map((column) => column.key);
    offset += run.span;
    const memberKeys = new Set(members);
    const before = previous.bands.find((band) => band.groupKey === run.group.key && !claimed.has(band.key) && band.members.some((member) => memberKeys.has(member)));
    const key = before?.key ?? JSON.stringify(['band', run.group.key, nextKey++]);
    claimed.add(key);
    bands.push({ key, groupKey: run.group.key, members });
  }
  return { bands, nextKey };
}
