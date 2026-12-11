import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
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

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('renderGroupHeader without groupBy', () => {
  it('warns once and shows no headings', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const message = 'BTTable: renderGroupHeader needs groupBy; no group headings are shown.';
    const element = <BTTable<Item> rows={ROWS} columns={COLUMNS} renderGroupHeader={({ groupKey }) => groupKey} />;
    const { rerender, container } = render(element);
    rerender(element);
    expect(warn.mock.calls.filter((call) => call[0] === message)).toHaveLength(1);
    expect(container.querySelector('.btt-group-row')).toBeNull();
  });
});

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

type Pet = { id: number; kind: string; name: string };
const PETS: Pet[] = [
  { id: 1, kind: 'cat', name: 'Tom' },
  { id: 2, kind: 'dog', name: 'Rex' },
  { id: 3, kind: 'cat', name: 'Kit' },
  { id: 4, kind: 'eel', name: 'Zap' },
];
const PET_COLUMNS: Column<Pet>[] = [
  { key: 'name', header: 'Name' },
  { key: 'kind', header: 'Kind' },
];
const byKind = (row: Pet) => row.kind;
const label = ({ groupKey, rows }: { groupKey: string | number; rows: readonly Pet[] }) => `${groupKey} (${rows.length})`;
const headings = (container: HTMLElement) => [...container.querySelectorAll('tbody tr.btt-group-row')].map((tr) => tr.textContent);
const bodyLines = (container: HTMLElement) =>
  [...container.querySelectorAll('tbody tr')].map((tr) => (tr.classList.contains('btt-group-row') ? `# ${tr.textContent}` : tr.querySelector('td:last-child')?.textContent));
const renderPets = (props: Partial<BTTableProps<Pet>> = {}) =>
  render(<BTTable<Pet> rows={PETS} columns={PET_COLUMNS} groupBy={byKind} renderGroupHeader={label} {...(props as object)} />);

describe('group heading rows: client mode', () => {
  it('renders a heading before each group, in order, with the group rows in context', () => {
    const { container } = renderPets();
    expect(bodyLines(container)).toEqual(['# cat (2)', 'cat', 'cat', '# dog (1)', 'dog', '# eel (1)', 'eel']);
  });

  it('heads with a th spanning every column, the toggle and selection columns included', () => {
    const { container } = renderPets({ selectable: true, renderDetail: () => 'detail', groupRowClassName: 'mine' });
    const row = container.querySelector('tbody tr.btt-group-row') as HTMLElement;
    expect(row.className).toBe('btt-group-row mine');
    const th = row.querySelector('th') as HTMLTableCellElement;
    expect(th.className).toBe('btt-group-cell');
    expect(th.getAttribute('scope')).toBe('rowgroup');
    expect(th.colSpan).toBe(4);
  });

  it('repeats the heading of a group continuing on the next page, with every row of the group', () => {
    const { container } = renderPets({ pageSize: 1 });
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(bodyLines(container)).toEqual(['# cat (2)', 'cat']);
    expect(container.querySelector('tbody tr.btt-row td')?.textContent).toBe('Kit');
  });

  it('drops the heading of a filtered-out group and counts only the filtered rows', async () => {
    const { container } = renderPets();
    fireEvent.change(screen.getByRole('textbox', { name: 'Search' }), { target: { value: 'Tom' } });
    await waitFor(() => expect(headings(container)).toEqual(['cat (1)']));
  });

  it('keeps the empty state when nothing matches', async () => {
    const { container } = renderPets();
    fireEvent.change(screen.getByRole('textbox', { name: 'Search' }), { target: { value: 'nothing' } });
    await waitFor(() => expect(container.querySelector('.btt-empty')?.textContent).toBe('No records found'));
    expect(headings(container)).toEqual([]);
  });

  it('numbers header, headings, rows and footer 1..n and counts them in aria-rowcount', () => {
    const { container } = renderPets({ footer: [{ content: 'Total' }] });
    const indices = [...container.querySelectorAll('tr')].map((tr) => Number(tr.getAttribute('aria-rowindex')));
    expect(indices).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(container.querySelector('table')?.getAttribute('aria-rowcount')).toBe('9');
  });

  it('never passes headings to the row callbacks', () => {
    const rowClassName = vi.fn(() => 'spy-class');
    const { container } = renderPets({ rowClassName });
    expect(new Set(rowClassName.mock.calls.map((call) => (call as unknown[])[0]))).toEqual(new Set(PETS));
    expect(container.querySelectorAll('tr.btt-group-row.spy-class')).toHaveLength(0);
    expect(container.querySelectorAll('tr.btt-row.spy-class')).toHaveLength(4);
  });

  it('never gives headings the row or stripe classes, and stripes rows by data position', () => {
    const { container } = renderPets();
    const heading = container.querySelector('tbody tr.btt-group-row') as HTMLElement;
    expect(heading.className).toBe('btt-group-row');
    const stripes = [...container.querySelectorAll('tbody tr.btt-row')].map((tr) => tr.classList.contains('btt-row--odd'));
    expect(stripes).toEqual([true, false, true, false]);
  });
});

describe('group heading rows: paged modes', () => {
  const PAGE: Pet[] = [
    { id: 3, kind: 'cat', name: 'Kit' },
    { id: 2, kind: 'dog', name: 'Rex' },
    { id: 5, kind: 'dog', name: 'Max' },
    { id: 1, kind: 'cat', name: 'Tom' },
  ];
  const expected = ['# cat (2)', 'cat', '# dog (2)', 'dog', 'dog', '# cat (2)', 'cat'];

  it('heads at the page top and wherever the key changes in server mode, over the page rows', async () => {
    const fetchRows = () => Promise.resolve({ rows: PAGE, totalRows: 10 });
    const { container } = render(<BTTable<Pet> fetchRows={fetchRows} columns={PET_COLUMNS} groupBy={byKind} renderGroupHeader={label} />);
    await waitFor(() => expect(bodyLines(container)).toEqual(expected));
  });

  it('does the same in manual mode', () => {
    const { container } = render(
      <BTTable<Pet> mode="manual" rows={PAGE} totalRows={10} onQueryChange={() => {}} columns={PET_COLUMNS} groupBy={byKind} renderGroupHeader={label} />,
    );
    expect(bodyLines(container)).toEqual(expected);
    const indices = [...container.querySelectorAll('tr')].map((tr) => Number(tr.getAttribute('aria-rowindex')));
    expect(indices).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(container.querySelector('table')?.getAttribute('aria-rowcount')).toBe('8');
  });

  it('shows no headings without renderGroupHeader', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { container } = render(<BTTable<Pet> mode="manual" rows={PAGE} totalRows={10} onQueryChange={() => {}} columns={PET_COLUMNS} groupBy={byKind} />);
    expect(headings(container)).toEqual([]);
  });
});
