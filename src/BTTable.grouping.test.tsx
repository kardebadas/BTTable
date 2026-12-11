import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BTTable } from './BTTable';
import type { BTTableProps } from './BTTableProps';
import type { Column } from './core/types';

type Item = { id: number; group: string };
const ROWS: Item[] = [
  { id: 1, group: 'b' },
  { id: 2, group: 'a' },
  { id: 3, group: 'b' },
];
const cells = (container: HTMLElement) => [...container.querySelectorAll('tbody td')].map((td) => td.textContent);
const COLUMNS: Column<Item>[] = [{ key: 'group', header: 'Group' }];
const byGroup = (row: Item) => row.group;
const MESSAGE = 'BTTable: groupBy needs renderGroupHeader; no group headings are shown.';

afterEach(() => vi.restoreAllMocks());

describe('groupBy without renderGroupHeader', () => {
  it.each([
    ['client', { rows: ROWS }],
    ['server', { fetchRows: () => new Promise<never>(() => {}) }],
    ['manual', { mode: 'manual', rows: ROWS, onQueryChange: () => {}, totalRows: 3 }],
  ])('warns once in %s mode and keeps rows order', (mode, source) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const props = { columns: COLUMNS, groupBy: byGroup, ...source } as unknown as BTTableProps<Item>;
    const { rerender, container } = render(<BTTable<Item> {...props} />);
    rerender(<BTTable<Item> {...props} />);
    expect(warn.mock.calls.filter((call) => call[0] === MESSAGE)).toHaveLength(1);
    if (mode === 'client') expect(cells(container)).toEqual(['b', 'a', 'b']);
  });

  it('does not warn when renderGroupHeader is given, and groups the client rows', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { container } = render(<BTTable<Item> rows={ROWS} columns={COLUMNS} groupBy={byGroup} renderGroupHeader={({ groupKey }) => groupKey} />);
    expect(warn).not.toHaveBeenCalledWith(MESSAGE);
    expect(cells(container)).toEqual(['b', 'b', 'a']);
  });

  it('exports the client rows in grouped order', async () => {
    const onExport = vi.fn();
    render(<BTTable<Item> rows={ROWS} columns={COLUMNS} groupBy={byGroup} renderGroupHeader={({ groupKey }) => groupKey} exportFormats={['pdf']} onExport={onExport} />);
    fireEvent.click(screen.getByRole('button', { name: 'PDF' }));
    await waitFor(() => expect(onExport).toHaveBeenCalledWith('pdf', { headers: ['Group'], rows: [['b'], ['b'], ['a']] }));
  });
});
