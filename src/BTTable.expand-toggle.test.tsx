import { act, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { expect, it, vi } from 'vitest';
import { BTTable } from './BTTable';
import type { BTTableClientProps } from './BTTableProps';
import type { BTTableHandle } from './hooks/useTableHandle';
import { COLUMNS, installFakeGeometry, makeRows, type Row, rowProps, ROWS_1000, scrollTo } from './testing/virtualFixture';

installFakeGeometry();

const ROWS = makeRows(2);
const detail = ({ row }: { row: Row }) => <p>{`Detail ${row.id}`}</p>;

function setup(props: Partial<BTTableClientProps<Row>> = {}) {
  const ref = createRef<BTTableHandle>();
  const view = render(
    <BTTable ref={ref} columns={COLUMNS} rows={ROWS} renderDetail={detail} expandedIds={[0]} expandToggle={false} {...props} />,
  );
  return { ...view, ref };
}

it.each([
  [false, 2, '140px'],
  [true, 3, '180px'],
] as const)('keeps details and data cells aligned with selectable=%s', (selectable, count, minWidth) => {
  const { container, ref } = setup({ selectable });
  expect(container.querySelector('.btt-th--expand')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Row details' })).toBeNull();
  expect(container.querySelector('col.btt-col-expand')).toBeNull();
  expect(container.querySelector('.btt-cell--expand')).toBeNull();
  expect(container.querySelectorAll('col')).toHaveLength(count);
  expect(container.querySelector('thead tr')?.children).toHaveLength(count);
  expect(container.querySelector('tbody tr.btt-row')?.children).toHaveLength(count);
  expect(container.querySelector<HTMLTableCellElement>('.btt-detail-cell')?.colSpan).toBe(count);
  expect(screen.getByText('Detail 0')).toBeInTheDocument();
  expect(container.querySelector('table')).toHaveStyle({ minWidth });
  expect(ref.current?.getCellElement(1, 'name')).toHaveTextContent('Row 1');
  act(() => { expect(ref.current?.focusCell(1, 'name')).toBe(true); });
  expect(ref.current?.getCellElement(1, 'name')).toHaveFocus();
});

it('updates details when controlled expandedIds change without showing toggles', () => {
  const { rerender } = setup();
  rerender(<BTTable columns={COLUMNS} rows={ROWS} renderDetail={detail} expandedIds={[1]} expandToggle={false} />);
  expect(screen.queryByText('Detail 0')).toBeNull();
  expect(screen.getByText('Detail 1')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Row details' })).toBeNull();
});

it('still supports defaultExpandedIds', () => {
  const { container } = setup({ expandedIds: undefined, defaultExpandedIds: [1] });
  expect(screen.getByText('Detail 1')).toBeInTheDocument();
  expect(container.querySelector<HTMLTableCellElement>('.btt-detail-cell')?.colSpan).toBe(2);
  expect(screen.queryByRole('button', { name: 'Row details' })).toBeNull();
});

it('keeps the toggle column by default', () => {
  const { container } = setup({ expandToggle: undefined });
  expect(container.querySelector('.btt-th--expand')).toBeInTheDocument();
  expect(container.querySelector('col.btt-col-expand')).toBeInTheDocument();
  expect(container.querySelectorAll('.btt-cell--expand')).toHaveLength(2);
  expect(screen.getAllByRole('button', { name: 'Row details' })).toHaveLength(2);
  expect(container.querySelector<HTMLTableCellElement>('.btt-detail-cell')?.colSpan).toBe(3);
});

it.each([[false, 2], [true, 3]] as const)('spans only shown columns in the empty row with selectable=%s', (selectable, count) => {
  const { container } = setup({ rows: [], selectable });
  expect(container.querySelector<HTMLTableCellElement>('.btt-empty')?.colSpan).toBe(count);
});

it.each([[false, 2], [true, 3]] as const)('spans only shown columns in the error row with selectable=%s', (selectable, count) => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const renderDetail = () => { throw new Error('detail failed'); };
  const { container } = setup({ selectable, renderDetail });
  expect(screen.getByRole('alert')).toBeInTheDocument();
  expect(container.querySelector<HTMLTableCellElement>('.btt-error')?.colSpan).toBe(count);
});

it.each([[false, 2], [true, 3]] as const)('uses only shown columns for loading skeletons with selectable=%s', (selectable, count) => {
  const { container } = setup({ rows: [], loading: true, selectable });
  const rows = container.querySelectorAll('.btt-skeleton-row');
  expect(rows.length).toBeGreaterThan(0);
  for (const row of rows) expect(row.children).toHaveLength(count);
});

it.each([[false, 2], [true, 3]] as const)('spans only shown columns in virtual spacers with selectable=%s', (selectable, count) => {
  const { container } = setup({ rows: ROWS_1000, pagination: false, virtualize: true, rowProps, selectable });
  expect(screen.getByText('Detail 0')).toBeInTheDocument();
  scrollTo(container, 20000);
  const cells = container.querySelectorAll<HTMLTableCellElement>('.btt-spacer td');
  expect(cells).toHaveLength(2);
  for (const cell of cells) expect(cell.colSpan).toBe(count);
});
