import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Column } from '../core/types';
import { useClientTable, type UseClientTableOptions } from './useClientTable';

describe('groupBy', () => {
  type Item = { id: string; name: string; group: string };
  const ITEMS: Item[] = [
    { id: 'b1', name: 'b1', group: 'b' },
    { id: 'a1', name: 'a1', group: 'a' },
    { id: 'b2', name: 'b2', group: 'b' },
    { id: 'a2', name: 'a2', group: 'a' },
  ];
  const ITEM_COLUMNS: Column<Item>[] = [{ key: 'name', header: 'Name', filter: { type: 'text' } }, { key: 'group', header: 'Group', filter: { type: 'text' } }];
  const byGroup = (row: Item) => row.group;
  const ids = (entries: { row: Item }[]) => entries.map((entry) => entry.row.id);
  const setupItems = (options: Partial<UseClientTableOptions<Item>> = {}) =>
    renderHook(() => useClientTable<Item>({ rows: ITEMS, columns: ITEM_COLUMNS, groupBy: byGroup, ...options }));

  it('sorts inside groups, groups in first-appearance order of rows', () => {
    const { result } = setupItems();
    act(() => result.current.toggleSort('name'));
    act(() => result.current.toggleSort('name'));
    expect(ids(result.current.filteredRows)).toEqual(['b2', 'b1', 'a2', 'a1']);
  });

  it('keeps groups in rows order when the sort would interleave them', () => {
    const { result } = setupItems();
    act(() => result.current.toggleSort('name'));
    expect(ids(result.current.filteredRows)).toEqual(['b1', 'b2', 'a1', 'a2']);
  });

  it('keeps the plain sorted order without groupBy', () => {
    const { result } = setupItems({ groupBy: undefined });
    act(() => result.current.toggleSort('name'));
    expect(ids(result.current.filteredRows)).toEqual(['a1', 'a2', 'b1', 'b2']);
  });

  it('drops a group whose rows are all filtered out', () => {
    const { result } = setupItems();
    act(() => result.current.setFilter('group', 'b'));
    expect(ids(result.current.filteredRows)).toEqual(['b1', 'b2']);
  });

  it('orders the groups of an object map by key order', () => {
    const rows = { x: ITEMS[1], y: ITEMS[0], z: ITEMS[3], w: ITEMS[2] };
    const { result } = setupItems({ rows });
    expect(ids(result.current.filteredRows)).toEqual(['a1', 'a2', 'b1', 'b2']);
  });

  it('pages and reports the grouped order', () => {
    const onStateChange = vi.fn();
    const { result } = setupItems({ pageSize: 2, onStateChange });
    expect(ids(result.current.pageRows)).toEqual(['b1', 'b2']);
    expect(result.current.pageCount).toBe(2);
    act(() => result.current.setPage(2));
    expect(ids(result.current.pageRows)).toEqual(['a1', 'a2']);
    expect(ids(onStateChange.mock.lastCall?.[0].filteredRows.map((row: Item) => ({ row })))).toEqual(['b1', 'b2', 'a1', 'a2']);
  });

  it('keeps the page when groupBy switches to another function', () => {
    const rows = [...ITEMS, { id: 'c1', name: 'c1', group: 'c' }, { id: 'c2', name: 'c2', group: 'c' }];
    const byName = (row: Item) => row.name;
    const initialProps: UseClientTableOptions<Item> = { rows, columns: ITEM_COLUMNS, groupBy: byGroup, pageSize: 2 };
    const { result, rerender } = renderHook((props: UseClientTableOptions<Item>) => useClientTable(props), { initialProps });
    act(() => result.current.setPage(2));
    rerender({ ...initialProps, groupBy: byName });
    expect(result.current.page).toBe(2);
    expect(ids(result.current.pageRows)).toEqual(['b2', 'a2']);
  });
});
