import { expect, it } from 'vitest';
import { headerRuns } from './headerGroups';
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
