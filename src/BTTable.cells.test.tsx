import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BTTable } from './BTTable';
import type { BTTableProps } from './BTTableProps';
import type { Column } from './core/types';
import type { BTTableHandle } from './hooks/useTableHandle';

type Item = { id: number; region: string; city: string; name: string };
const ROWS: Item[] = [
  { id: 1, region: 'north', city: 'a', name: 'one' },
  { id: 2, region: 'north', city: 'a', name: 'two' },
  { id: 3, region: 'north', city: 'b', name: 'three' },
  { id: 4, region: 'south', city: 'b', name: 'four' },
];
const REGION: Column<Item> = { key: 'region', header: 'Region', mergeRows: true };
const NAME: Column<Item> = { key: 'name', header: 'Name' };

afterEach(cleanup);

/** Per body data row, its cells as `text:rowSpan:colSpan`. */
function layout(container: HTMLElement): string[][] {
  return [...container.querySelectorAll('tbody tr.btt-row')].map((tr) =>
    [...tr.querySelectorAll('td.btt-cell:not(.btt-cell--expand), th')].map((cell) => {
      const td = cell as HTMLTableCellElement;
      return `${td.textContent}:${td.rowSpan}:${td.colSpan}`;
    }),
  );
}

describe('mergeRows', () => {
  it('merges equal consecutive values into one cell with a rowSpan', () => {
    const { container } = render(<BTTable<Item> rows={ROWS} columns={[REGION, NAME]} />);
    expect(layout(container)).toEqual([['north:3:1', 'one:1:1'], ['two:1:1'], ['three:1:1'], ['south:1:1', 'four:1:1']]);
    const merged = container.querySelector('td.btt-cell--merged') as HTMLTableCellElement;
    expect(merged.textContent).toBe('north');
    expect(merged.hasAttribute('colspan')).toBe(false);
    expect(container.querySelectorAll('td.btt-cell--merged')).toHaveLength(1);
    expect(container.querySelector('td[rowspan="1"]')).toBeNull();
  });

  it('restarts the runs on page 2', () => {
    const { container, getByRole } = render(<BTTable<Item> rows={ROWS} columns={[REGION, NAME]} pagination pageSize={2} />);
    expect(layout(container)).toEqual([['north:2:1', 'one:1:1'], ['two:1:1']]);
    fireEvent.click(getByRole('button', { name: /next/i }));
    expect(layout(container)).toEqual([['north:1:1', 'three:1:1'], ['south:1:1', 'four:1:1']]);
  });

  it('breaks a run at a group heading', () => {
    const { container } = render(
      <BTTable<Item> rows={ROWS} columns={[REGION, NAME]} groupBy={(row) => row.city} renderGroupHeader={({ groupKey }) => String(groupKey)} />,
    );
    expect(layout(container)).toEqual([['north:2:1', 'one:1:1'], ['two:1:1'], ['north:1:1', 'three:1:1'], ['south:1:1', 'four:1:1']]);
  });

  it('breaks a run after an open detail row', () => {
    const { container } = render(<BTTable<Item> rows={ROWS} columns={[REGION, NAME]} renderDetail={() => 'more'} defaultExpandedIds={[1]} />);
    expect(layout(container)).toEqual([['north:1:1', 'one:1:1'], ['north:2:1', 'two:1:1'], ['three:1:1'], ['south:1:1', 'four:1:1']]);
  });

  it('splits and rejoins a run when the detail row above is toggled', () => {
    const { container, getAllByRole } = render(<BTTable<Item> rows={ROWS} columns={[REGION, NAME]} renderDetail={() => 'more'} />);
    const regions = () => layout(container).map((row) => row[0]).filter((cell) => cell.startsWith('north'));
    expect(regions()).toEqual(['north:3:1']);
    fireEvent.click(getAllByRole('button', { name: 'Row details' })[0]);
    expect(regions()).toEqual(['north:1:1', 'north:2:1']);
    fireEvent.click(getAllByRole('button', { name: 'Row details' })[0]);
    expect(regions()).toEqual(['north:3:1']);
  });

  it('marks only the merged run that reaches the last row as merged-last', () => {
    const rows = [...ROWS, { id: 5, region: 'south', city: 'c', name: 'five' }];
    const { container } = render(<BTTable<Item> rows={rows} columns={[{ ...REGION, rowHeader: true }, NAME]} />);
    const merged = [...container.querySelectorAll('.btt-cell--merged')];
    expect(merged.map((cell) => [cell.textContent, cell.classList.contains('btt-cell--merged-last')])).toEqual([
      ['north', false],
      ['south', true],
    ]);
    const lastRow = [...container.querySelectorAll('tbody tr.btt-row')].at(-1) as HTMLElement;
    expect(lastRow.contains(merged[1])).toBe(false);
    expect(merged[1].tagName).toBe('TH');
  });

  it('keeps the merged cell border above an open last detail row', () => {
    const rows = [...ROWS, { id: 5, region: 'south', city: 'c', name: 'five' }];
    const { container } = render(<BTTable<Item> rows={rows} columns={[REGION, NAME]} renderDetail={() => 'more'} defaultExpandedIds={[5]} />);
    expect(container.querySelectorAll('.btt-cell--merged')).toHaveLength(2);
    expect(container.querySelector('.btt-cell--merged-last')).toBeNull();
  });

  it('nests a second merged column inside the runs of the first', () => {
    const city: Column<Item> = { key: 'city', header: 'City', mergeRows: true };
    const { container } = render(<BTTable<Item> rows={ROWS} columns={[REGION, city, NAME]} />);
    expect(layout(container)).toEqual([
      ['north:3:1', 'a:2:1', 'one:1:1'],
      ['two:1:1'],
      ['b:1:1', 'three:1:1'],
      ['south:1:1', 'b:1:1', 'four:1:1'],
    ]);
  });

  it('is ignored while virtualized: every row has its own cell', () => {
    const { container } = render(<BTTable<Item> rows={ROWS} columns={[REGION, NAME]} virtualize maxHeight={300} />);
    expect(container.querySelector('.btt-scroll')?.getAttribute('style')).toContain('overflow-anchor: none');
    expect(layout(container)).toEqual([
      ['north:1:1', 'one:1:1'],
      ['north:1:1', 'two:1:1'],
      ['north:1:1', 'three:1:1'],
      ['south:1:1', 'four:1:1'],
    ]);
    expect(container.querySelector('.btt-cell--merged')).toBeNull();
  });

  it('keeps cellClassName and the cell handlers on a merged cell, with its first row as context', () => {
    const onCellClick = vi.fn();
    const column: Column<Item> = { ...REGION, cellClassName: 'custom', onCellClick };
    const { container } = render(<BTTable<Item> rows={ROWS} columns={[column, NAME]} />);
    const merged = container.querySelector('td.btt-cell--merged') as HTMLElement;
    expect(merged.className).toContain('custom');
    fireEvent.click(merged);
    expect(onCellClick).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ rowId: 1, rowIndex: 0, value: 'north' }));
  });
});

describe('rowHeader', () => {
  it('renders th scope=row, merged and unmerged', () => {
    const region: Column<Item> = { ...REGION, rowHeader: true };
    const name: Column<Item> = { ...NAME, rowHeader: true };
    const { container } = render(<BTTable<Item> rows={ROWS} columns={[region, name]} />);
    const headers = [...container.querySelectorAll('tbody th')] as HTMLTableCellElement[];
    expect(headers.map((th) => [th.textContent, th.scope, th.rowSpan])).toEqual([
      ['north', 'row', 3],
      ['one', 'row', 1],
      ['two', 'row', 1],
      ['three', 'row', 1],
      ['south', 'row', 1],
      ['four', 'row', 1],
    ]);
    expect(headers[0].className).toContain('btt-cell--merged');
    expect(headers.every((th) => th.classList.contains('btt-cell--row-header') && th.classList.contains('btt-cell'))).toBe(true);
    expect(container.querySelector('tbody td.btt-cell--row-header')).toBeNull();
  });
});

describe('colSpan', () => {
  const wide: Column<Item> = { key: 'city', header: 'City', colSpan: (row) => (row.id === 2 ? 2 : undefined) };

  it('spans the cell and omits the covered cells', () => {
    const { container } = render(<BTTable<Item> rows={ROWS} columns={[wide, NAME]} />);
    expect(layout(container)).toEqual([['a:1:1', 'one:1:1'], ['a:1:2'], ['b:1:1', 'three:1:1'], ['b:1:1', 'four:1:1']]);
    expect(container.querySelector('td[colspan="1"]')).toBeNull();
  });

  it('spans while virtualized', () => {
    const { container } = render(<BTTable<Item> rows={ROWS} columns={[wide, NAME]} virtualize maxHeight={300} />);
    expect(container.querySelector('.btt-scroll')?.getAttribute('style')).toContain('overflow-anchor: none');
    expect(layout(container)[1]).toEqual(['a:1:2']);
  });
});

describe('focusCell and getCellElement by column key', () => {
  const CITY: Column<Item> = { key: 'city', header: 'City' };

  /** Renders with a handle; `focused(id, key)` focuses the cell and returns the focused element's text. */
  function setup(props: Partial<BTTableProps<Item>>) {
    const ref = createRef<BTTableHandle>();
    render(<BTTable<Item> ref={ref} rows={ROWS} columns={[REGION, NAME, CITY]} {...(props as object)} />);
    const handle = () => ref.current as BTTableHandle;
    const focused = (id: number, key: string) => {
      act(() => {
        expect(handle().focusCell(id, key)).toBe(true);
      });
      return document.activeElement?.textContent;
    };
    return { handle, focused };
  }

  it('finds the cells after a merged one, and the merged cell for a covered row', () => {
    const { handle, focused } = setup({});
    expect(focused(2, 'name')).toBe('two');
    expect(focused(2, 'city')).toBe('a');
    expect(focused(3, 'region')).toBe('north');
    expect(handle().getCellElement(2, 'region')).toBe(handle().getCellElement(1, 'region'));
  });

  it('finds the cells after a spanning one, and the spanning cell for a covered column', () => {
    const region: Column<Item> = { key: 'region', header: 'Region', colSpan: () => 2 };
    const { handle, focused } = setup({ columns: [region, NAME, CITY] });
    expect(focused(1, 'city')).toBe('a');
    expect(focused(1, 'name')).toBe('north');
    expect(handle().getCellElement(1, 'name')?.colSpan).toBe(2);
  });

  it('keeps a plain table as it was, after the toggle and selection cells', () => {
    const { handle, focused } = setup({ columns: [NAME, CITY], selectable: true, renderDetail: () => 'more' });
    expect(focused(2, 'city')).toBe('a');
    expect(handle().getCellElement(2, 'name')?.textContent).toBe('two');
  });
});

describe('row memo with a detail row', () => {
  it('does not re-render the other rows when the last row toggles and no column merges', () => {
    const render1 = vi.fn(({ row }: { row: Item }) => row.name);
    const name: Column<Item> = { ...NAME, render: render1 };
    const { getAllByRole } = render(<BTTable<Item> rows={ROWS} columns={[name]} renderDetail={() => 'more'} />);
    render1.mockClear();
    fireEvent.click(getAllByRole('button', { name: 'Row details' })[3]);
    expect(render1.mock.calls.map((call) => call[0].row.id)).toEqual([4]);
  });
});
