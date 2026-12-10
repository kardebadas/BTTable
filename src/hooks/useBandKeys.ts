import { useRef } from 'react';
import { type BandKeyState, type HeaderRun, matchBandKeys } from '../core/headerGroups';
import type { Column } from '../core/types';
import { useBrowserLayoutEffect } from './useBrowserLayoutEffect';

/** Band keys follow overlapping members from the last committed render, never an abandoned render. */
export function useBandKeys<R>(runs: readonly HeaderRun<R>[], columns: readonly Column<R>[]): ReadonlyMap<HeaderRun<R>, string> {
  const committed = useRef<BandKeyState>({ bands: [], nextKey: 0 });
  /** Matching against committed identity is deterministic; only the layout effect writes the cache. */
  /* eslint-disable-next-line react-hooks/refs */
  const next = matchBandKeys(runs, columns, committed.current);
  useBrowserLayoutEffect(() => {
    committed.current = next;
  });
  const bands = runs.filter((run) => run.kind === 'band');
  return new Map(bands.map((run, index) => [run, next.bands[index].key]));
}
