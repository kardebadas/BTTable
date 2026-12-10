import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { BTTable } from './BTTable';
import type { BTTableClientProps } from './BTTableProps';
import type { Column, FetchRows, FooterCell } from './index';

type Row = { id: number; name: string; score: number };

const ROWS: Row[] = [{ id: 1, name: 'Zoe', score: 20 }, { id: 2, name: 'Ana', score: 10 }];
const COLUMNS: readonly Column<Row>[] = [
  { key: 'id', header: 'Id' },
  { key: 'name', header: 'Name' },
  { key: 'score', header: 'Score' },
];
const FOOTER: readonly FooterCell[] = [{ content: 'Total', colSpan: 2, className: 'label' }, { content: 30 }];

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function setup(props: Partial<BTTableClientProps<Row>> = {}) {
  return render(<BTTable columns={COLUMNS} rows={ROWS} footer={FOOTER} pagination={false} {...props} />);
}

function footerCells(container: HTMLElement) {
  return [...container.querySelectorAll('tfoot td')];
}

it.each([undefined, []])('renders no tfoot without footer cells (%j)', (footer) => {
  const { container } = setup({ footer });
  expect(container.querySelector('tfoot')).toBeNull();
  expect(container.querySelector('table')?.getAttribute('aria-rowcount')).toBe('3');
});

it('renders one footer row after the body with spans, classes and ARIA indices', () => {
  const { container } = setup({ tfootClassName: 'totals' });
  const tfoot = container.querySelector('tfoot');
  expect(tfoot?.className).toBe('btt-tfoot totals');
  expect(tfoot?.previousElementSibling?.tagName).toBe('TBODY');
  const cells = footerCells(container);
  expect(cells.map((cell) => cell.textContent)).toEqual(['Total', '30']);
  expect(cells[0].getAttribute('colspan')).toBe('2');
  expect(cells[0].className).toBe('btt-cell btt-footer-cell label');
  expect(cells[1].hasAttribute('colspan')).toBe(false);
  expect(container.querySelector('table')?.getAttribute('aria-rowcount')).toBe('4');
  expect(container.querySelector('tfoot tr')?.getAttribute('aria-rowindex')).toBe('4');
});

it.each([
  { name: 'selection and toggle', props: { selectable: true, renderDetail: () => 'detail' }, leads: 2 },
  { name: 'selection with a hidden toggle', props: { selectable: true, renderDetail: () => 'detail', expandToggle: false }, leads: 1 },
  { name: 'no leading columns', props: {}, leads: 0 },
])('adds one empty lead cell per leading column: $name', ({ props, leads }) => {
  const { container } = setup(props);
  const lead = container.querySelectorAll('tfoot td.btt-footer-lead');
  expect(lead).toHaveLength(leads);
  lead.forEach((cell) => expect(cell.textContent).toBe(''));
  expect(footerCells(container)).toHaveLength(leads + FOOTER.length);
});

it('stays visible when the body is empty or loading', () => {
  const { container, rerender } = setup({ rows: [] });
  expect(screen.getByText('No records found')).toBeTruthy();
  expect(footerCells(container).map((cell) => cell.textContent)).toEqual(['Total', '30']);
  rerender(<BTTable columns={COLUMNS} rows={ROWS} footer={FOOTER} pagination={false} loading />);
  expect(container.querySelector('tfoot')).not.toBeNull();
});

it('stays visible when rendering the body fails', () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const broken: readonly Column<Row>[] = [{ key: 'name', header: 'Name', render: () => { throw new Error('boom'); } }];
  const { container } = render(<BTTable columns={broken} rows={ROWS} footer={[{ content: 'Footer' }]} pagination={false} />);
  expect(container.querySelector('.btt-error')).not.toBeNull();
  expect(footerCells(container).map((cell) => cell.textContent)).toEqual(['Footer']);
});

function AddForm() {
  const [value, setValue] = useState('');
  return <input aria-label="new name" value={value} onChange={(event) => setValue(event.target.value)} />;
}

it('keeps the state of interactive footer content across row changes', () => {
  const footer = [{ content: <AddForm />, colSpan: 3 }];
  const { rerender } = setup({ footer });
  fireEvent.change(screen.getByLabelText('new name'), { target: { value: 'Bea' } });
  rerender(<BTTable columns={COLUMNS} rows={ROWS.slice(1)} footer={[{ content: <AddForm />, colSpan: 3 }]} pagination={false} />);
  expect((screen.getByLabelText('new name') as HTMLInputElement).value).toBe('Bea');
});

it('renders the footer in server mode without passing row data', async () => {
  const fetchRows: FetchRows<Row> = vi.fn(async () => ({ rows: ROWS, totalRows: 2 }));
  const { container } = render(<BTTable columns={COLUMNS} fetchRows={fetchRows} footer={[{ content: 'Server total' }]} />);
  await waitFor(() => expect(screen.getByText('Zoe')).toBeTruthy());
  expect(footerCells(container).map((cell) => cell.textContent)).toEqual(['Server total']);
  expect(container.querySelector('tfoot tr')?.getAttribute('aria-rowindex')).toBe('4');
});
