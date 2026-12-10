import { expect, it } from 'vitest';
import { headerRuns, matchBandKeys, type BandKeyState } from './headerGroups';
import type { Column, HeaderGroup } from './types';

const COLUMNS: readonly Column<unknown>[] = [
  { key: 'id', header: 'Id' },
  { key: 'name', header: 'Name' },
  { key: 'score', header: 'Score' },
  { key: 'total', header: 'Total' },
];
const PROFILE: HeaderGroup = { key: 'profile', header: 'Profile', columns: ['score', 'name'] };

it('returns leaves in shown column order without groups', () => {
  expect(headerRuns(COLUMNS, [])).toEqual([
    { kind: 'leaf', column: COLUMNS[0] },
    { kind: 'leaf', column: COLUMNS[1] },
    { kind: 'leaf', column: COLUMNS[2] },
    { kind: 'leaf', column: COLUMNS[3] },
  ]);
});

it('collapses a maximal consecutive run into one band between leaves', () => {
  expect(headerRuns(COLUMNS, [PROFILE])).toEqual([
    { kind: 'leaf', column: COLUMNS[0] },
    { kind: 'band', group: PROFILE, span: 2, occurrence: 0 },
    { kind: 'leaf', column: COLUMNS[3] },
  ]);
});

it('counts only shown members, merging runs when an intervening column is hidden', () => {
  const group: HeaderGroup = { key: 'ends', header: 'Ends', columns: ['id', 'score', 'hidden'] };
  expect(headerRuns([COLUMNS[0], COLUMNS[2]], [group])).toEqual([{ kind: 'band', group, span: 2, occurrence: 0 }]);
  expect(headerRuns([COLUMNS[2]], [group])).toEqual([{ kind: 'band', group, span: 1, occurrence: 0 }]);
});

it.each([
  { transition: 'hidden', columns: [COLUMNS[2], COLUMNS[3]] },
  { transition: 'reordered', columns: [COLUMNS[2], COLUMNS[1], COLUMNS[3]] },
])('keeps occurrence zero when the first band member is $transition', ({ columns }) => {
  expect(headerRuns(columns, [PROFILE])).toEqual([
    { kind: 'band', group: PROFILE, span: columns.length - 1, occurrence: 0 },
    { kind: 'leaf', column: COLUMNS[3] },
  ]);
});

it('splits the same group around an ungrouped column', () => {
  const group: HeaderGroup = { key: 'ends', header: 'Ends', columns: ['id', 'score'] };
  expect(headerRuns(COLUMNS, [group])).toEqual([
    { kind: 'band', group, span: 1, occurrence: 0 },
    { kind: 'leaf', column: COLUMNS[1] },
    { kind: 'band', group, span: 1, occurrence: 1 },
    { kind: 'leaf', column: COLUMNS[3] },
  ]);
});

it('splits runs at another group and gives overlapping keys to the first group', () => {
  const first: HeaderGroup = { key: 'first', header: 'First', columns: ['id', 'score'] };
  const second: HeaderGroup = { key: 'second', header: 'Second', columns: ['id', 'name', 'total'] };
  expect(headerRuns(COLUMNS, [first, second])).toEqual([
    { kind: 'band', group: first, span: 1, occurrence: 0 },
    { kind: 'band', group: second, span: 1, occurrence: 0 },
    { kind: 'band', group: first, span: 1, occurrence: 1 },
    { kind: 'band', group: second, span: 1, occurrence: 1 },
  ]);
});

it('omits empty and absent groups and handles no shown columns', () => {
  const groups: readonly HeaderGroup[] = [
    { key: 'empty', header: 'Empty', columns: [] },
    { key: 'absent', header: 'Absent', columns: ['hidden'] },
  ];
  expect(headerRuns([COLUMNS[0]], groups)).toEqual([{ kind: 'leaf', column: COLUMNS[0] }]);
  expect(headerRuns([], [PROFILE])).toEqual([]);
});

it('does not count duplicate member keys twice or mutate its inputs', () => {
  const group = Object.freeze({ ...PROFILE, columns: Object.freeze(['name', 'name', 'score']) });
  const columns = Object.freeze(COLUMNS.map((column) => Object.freeze({ ...column })));
  const groups = Object.freeze([group]);
  const expected = [
    { kind: 'leaf', column: columns[0] },
    { kind: 'band', group, span: 2, occurrence: 0 },
    { kind: 'leaf', column: columns[3] },
  ];
  expect(headerRuns(columns, groups)).toEqual(expected);
  expect(headerRuns(columns, groups)).toEqual(expected);
});

function matchLayout(keys: readonly string[], previous: BandKeyState, groups: readonly HeaderGroup[] = [PROFILE]) {
  const columns = keys.map((key) => ({ key, header: key }));
  return matchBandKeys(headerRuns(columns, groups), columns, previous);
}

it('reuses a same-group overlapping key and records only current displayed members', () => {
  const previous = { bands: [{ key: 'kept', groupKey: 'profile', members: ['name', 'score'] }], nextKey: 3 };
  expect(matchLayout(['id', 'score', 'total'], previous)).toEqual({
    bands: [{ key: 'kept', groupKey: 'profile', members: ['score'] }], nextKey: 3,
  });
});

it.each([
  { reason: 'members do not overlap', groupKey: 'profile', members: ['hidden'] },
  { reason: 'the group differs', groupKey: 'other', members: ['name'] },
])('mints a fresh key when $reason', ({ groupKey, members }) => {
  const previous = { bands: [{ key: 'old', groupKey, members }], nextKey: 7 };
  const current = matchLayout(['name'], previous);
  expect(current.bands).toEqual([{ key: expect.any(String), groupKey: 'profile', members: ['name'] }]);
  expect(current.bands[0].key).not.toBe('old');
  expect(current.nextKey).toBe(8);
});

it('uses the first previous overlapping run when split runs merge', () => {
  const previous = {
    bands: [
      { key: 'first', groupKey: 'profile', members: ['name'] },
      { key: 'second', groupKey: 'profile', members: ['score'] },
    ], nextKey: 2,
  };
  expect(matchLayout(['score', 'name'], previous)).toEqual({
    bands: [{ key: 'first', groupKey: 'profile', members: ['score', 'name'] }], nextKey: 2,
  });
});

it('claims each previous key once when a contiguous band splits', () => {
  const previous = { bands: [{ key: 'shared', groupKey: 'profile', members: ['name', 'score'] }], nextKey: 1 };
  const current = matchLayout(['score', 'id', 'name'], previous);
  expect(current.bands).toEqual([
    { key: 'shared', groupKey: 'profile', members: ['score'] },
    { key: expect.any(String), groupKey: 'profile', members: ['name'] },
  ]);
  expect(current.bands[1].key).not.toBe('shared');
  expect(current.nextKey).toBe(2);
});

it('continues searching unclaimed previous overlaps after the first candidate is claimed', () => {
  const previous = {
    bands: [
      { key: 'first', groupKey: 'profile', members: ['name', 'score'] },
      { key: 'second', groupKey: 'profile', members: ['total'] },
    ], nextKey: 2,
  };
  const groups = [{ ...PROFILE, columns: ['name', 'score', 'total'] }];
  expect(matchLayout(['name', 'id', 'score', 'total'], previous, groups)).toEqual({
    bands: [
      { key: 'first', groupKey: 'profile', members: ['name'] },
      { key: 'second', groupKey: 'profile', members: ['score', 'total'] },
    ], nextKey: 2,
  });
});

it('keeps split run keys with their own members after hiding or reordering runs', () => {
  const previous = {
    bands: [
      { key: 'name-key', groupKey: 'profile', members: ['name'] },
      { key: 'score-key', groupKey: 'profile', members: ['score'] },
    ], nextKey: 2,
  };
  expect(matchLayout(['id', 'score'], previous)).toEqual({
    bands: [{ key: 'score-key', groupKey: 'profile', members: ['score'] }], nextKey: 2,
  });
  expect(matchLayout(['score', 'id', 'name'], previous)).toEqual({
    bands: [
      { key: 'score-key', groupKey: 'profile', members: ['score'] },
      { key: 'name-key', groupKey: 'profile', members: ['name'] },
    ], nextKey: 2,
  });
});

it('matches deterministically without mutating frozen runs, columns, groups, or previous state', () => {
  const group = Object.freeze({ ...PROFILE, columns: Object.freeze(['name', 'score']) });
  const columns = Object.freeze(['name', 'id', 'score'].map((key) => Object.freeze({ key, header: key })));
  const runs = Object.freeze(headerRuns(columns, Object.freeze([group])).map((run) => Object.freeze(run)));
  const previous = Object.freeze({
    bands: Object.freeze([Object.freeze({ key: 'kept', groupKey: 'profile', members: Object.freeze(['score']) })]), nextKey: 4,
  });
  const before = JSON.stringify({ runs, columns, previous });
  const first = matchBandKeys(runs, columns, previous);
  expect(matchBandKeys(runs, columns, previous)).toEqual(first);
  expect(first.bands[1]).toEqual({ key: 'kept', groupKey: 'profile', members: ['score'] });
  expect(first.nextKey).toBe(5);
  expect(JSON.stringify({ runs, columns, previous })).toBe(before);
});

it('preserves the mint counter through empty layouts and never recycles removed keys', () => {
  const first = matchLayout(['name'], { bands: [], nextKey: 0 });
  expect(first.nextKey).toBe(1);
  const empty = matchLayout([], first);
  expect(empty).toEqual({ bands: [], nextKey: 1 });
  const leaves = matchLayout(['id'], empty);
  expect(leaves).toEqual({ bands: [], nextKey: 1 });
  const returned = matchLayout(['name'], leaves);
  expect(returned.nextKey).toBe(2);
  expect(returned.bands[0].key).not.toBe(first.bands[0].key);
  const replaced = matchLayout(['score'], returned);
  expect(replaced.nextKey).toBe(3);
  expect(new Set([first.bands[0].key, returned.bands[0].key, replaced.bands[0].key]).size).toBe(3);
});

it('mints distinct keys for multiple new runs of the same group', () => {
  const current = matchLayout(['name', 'id', 'score'], { bands: [], nextKey: 0 });
  expect(current.bands).toEqual([
    { key: expect.any(String), groupKey: 'profile', members: ['name'] },
    { key: expect.any(String), groupKey: 'profile', members: ['score'] },
  ]);
  expect(new Set(current.bands.map((band) => band.key)).size).toBe(2);
  expect(current.nextKey).toBe(2);
});
