import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { BTTable } from './BTTable';
import type { BTTableClientProps } from './BTTableProps';
import type { Column, HeaderGroup } from './index';

type Row = { id: number; name: string; score: number };

const ROWS: Row[] = [{ id: 1, name: 'Zoe', score: 20 }, { id: 2, name: 'Ana', score: 10 }];
const COLUMNS: readonly Column<Row>[] = [
  { key: 'id', header: 'Id', sortable: false, headerClassName: 'identifier' },
  { key: 'name', header: 'Name', width: 120 },
  { key: 'score', header: <em>Score</em>, headerText: 'Points', align: 'right', headerClassName: 'points', width: 80 },
];
const GROUPS: readonly HeaderGroup[] = [{ key: 'profile', header: <strong>Profile</strong>, columns: ['name', 'score'], className: 'profile' }];

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function setup(props: Partial<BTTableClientProps<Row>> = {}) {
  return render(<BTTable columns={COLUMNS} rows={ROWS} headerGroups={GROUPS} pagination={false} {...props} />);
}

it('renders two indexed header rows, a band, and only grouped leaves in row two', () => {
  const { container } = setup({ theadClassName: 'custom-head' });
  const rows = container.querySelectorAll('thead tr');
  expect(rows).toHaveLength(2);
  expect(rows[0]).toHaveAttribute('aria-rowindex', '1');
  expect(rows[1]).toHaveAttribute('aria-rowindex', '2');
  expect(rows[0].children).toHaveLength(2);
  expect(within(rows[1] as HTMLElement).getAllByRole('columnheader')).toHaveLength(2);
  expect(within(rows[1] as HTMLElement).queryByText('Id')).toBeNull();
  const band = screen.getByRole('columnheader', { name: 'Profile' });
  expect(band).toHaveAttribute('scope', 'colgroup');
  expect(band).toHaveAttribute('colspan', '2');
  expect(band).toHaveClass('btt-th', 'btt-th--group', 'profile');
  expect(band.querySelector('strong')).toBeInTheDocument();
  expect(container.querySelector('thead')).toHaveClass('btt-thead', 'custom-head');
  expect(container.querySelector('thead')).toHaveStyle({ position: 'sticky', top: '0px' });
});

it('spans ungrouped and both leading headers over two rows', () => {
  const { container } = setup({ selectable: true, renderDetail: () => 'Detail' });
  expect(screen.getByRole('columnheader', { name: 'Id' })).toHaveAttribute('rowspan', '2');
  expect(screen.getByRole('columnheader', { name: 'Id' })).toHaveClass('identifier');
  expect(container.querySelector('.btt-th--expand')).toHaveAttribute('rowspan', '2');
  expect(container.querySelector('.btt-th--select')).toHaveAttribute('rowspan', '2');
  expect(container.querySelector('thead tr')?.children).toHaveLength(4);
  fireEvent.click(screen.getByRole('checkbox', { name: 'Select all' }));
  for (const box of screen.getAllByRole('checkbox', { name: 'Select row' })) expect(box).toBeChecked();
});

it('keeps hidden expansion toggles hidden with grouped headers', () => {
  const { container } = setup({ selectable: true, renderDetail: () => 'Detail', expandToggle: false, expandedIds: [1] });
  expect(container.querySelector('.btt-th--expand')).toBeNull();
  expect(container.querySelector('.btt-th--select')).toHaveAttribute('rowspan', '2');
  expect(screen.getByText('Detail')).toBeInTheDocument();
});

it('updates band spans from shown columns and keeps widths in colgroup', () => {
  const view = setup();
  const colgroup = view.container.querySelector('colgroup')?.innerHTML;
  view.rerender(<BTTable columns={COLUMNS} rows={ROWS} />);
  expect(view.container.querySelector('colgroup')?.innerHTML).toBe(colgroup);
  view.rerender(<BTTable columns={COLUMNS.slice(0, 2)} rows={ROWS} headerGroups={GROUPS} />);
  expect(screen.getByRole('columnheader', { name: 'Profile' })).toHaveAttribute('colspan', '1');
  expect(screen.queryByRole('button', { name: 'Points' })).toBeNull();
});

it('renders separate bands for non-consecutive members in column order', () => {
  const { container } = setup({ headerGroups: [{ key: 'ends', header: 'Ends', columns: ['score', 'id'] }] });
  const bands = screen.getAllByRole('columnheader', { name: 'Ends' });
  expect(bands).toHaveLength(2);
  for (const band of bands) expect(band).toHaveAttribute('colspan', '1');
  expect(container.querySelector('thead tr')?.textContent).toBe('EndsNameEnds');
  expect(container.querySelectorAll('thead tr')[1].textContent).toBe('IdScore');
  expect(screen.getByRole('columnheader', { name: 'Name' })).toHaveAttribute('rowspan', '2');
});

it('omits groups with no shown members while retaining two header rows', () => {
  const { container } = setup({ headerGroups: [{ key: 'missing', header: 'Missing', columns: ['hidden'] }] });
  expect(screen.queryByRole('columnheader', { name: 'Missing' })).toBeNull();
  expect(container.querySelectorAll('thead tr')).toHaveLength(2);
  expect(container.querySelectorAll('thead tr')[1].children).toHaveLength(0);
  for (const cell of screen.getAllByRole('columnheader')) expect(cell).toHaveAttribute('rowspan', '2');
});

it('gives a key listed in two groups to the first group', () => {
  setup({ headerGroups: [...GROUPS, { key: 'other', header: 'Other', columns: ['score'] }] });
  expect(screen.getByRole('columnheader', { name: 'Profile' })).toHaveAttribute('colspan', '2');
  expect(screen.queryByRole('columnheader', { name: 'Other' })).toBeNull();
});

it('keeps arbitrary leaf keys distinct from band keys', () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  setup({ columns: [COLUMNS[1], { key: 'band-0', header: 'Other', sortable: false }] });
  expect(screen.getByRole('columnheader', { name: 'Profile' })).toHaveAttribute('colspan', '1');
  expect(screen.getByRole('columnheader', { name: 'Other' })).toHaveAttribute('rowspan', '2');
  expect(error).not.toHaveBeenCalled();
});

it('keeps grouped leaf classes, accessible names, and the full sort cycle', () => {
  const { container } = setup();
  const button = screen.getByRole('button', { name: 'Points' });
  const header = button.closest('th');
  expect(header).toHaveClass('btt-th', 'btt-align-right', 'points');
  expect(header).toHaveAttribute('aria-sort', 'none');
  fireEvent.click(button);
  expect(header).toHaveAttribute('aria-sort', 'ascending');
  expect(container.querySelector('tbody tr.btt-row')).toHaveTextContent('2Ana10');
  fireEvent.click(button);
  expect(header).toHaveAttribute('aria-sort', 'descending');
  expect(container.querySelector('tbody tr.btt-row')).toHaveTextContent('1Zoe20');
  fireEvent.click(button);
  expect(header).toHaveAttribute('aria-sort', 'none');
});

it('counts two header rows for body row indices and total row count', () => {
  const { container } = setup();
  expect(screen.getByRole('table')).toHaveAttribute('aria-rowcount', '4');
  const rows = container.querySelectorAll('tbody tr.btt-row');
  expect(rows[0]).toHaveAttribute('aria-rowindex', '3');
  expect(rows[1]).toHaveAttribute('aria-rowindex', '4');
});

it('hides the entire header and counts no header rows when requested', () => {
  const { container } = setup({ showTableHeader: false });
  expect(container.querySelector('thead')).toBeNull();
  expect(screen.getByRole('table')).toHaveAttribute('aria-rowcount', '2');
  expect(container.querySelector('tbody tr.btt-row')).toHaveAttribute('aria-rowindex', '1');
});

it('keeps plain header markup byte-identical with omitted or empty groups', () => {
  const view = setup({ headerGroups: undefined });
  const before = view.container.querySelector('thead')?.innerHTML;
  expect(before).toMatchInlineSnapshot(
    `"<tr aria-rowindex="1"><th scope="col" class="btt-th identifier">Id</th><th scope="col" class="btt-th" aria-sort="none"><button type="button" class="btt-sort">Name<svg class="btt-sort-icon" viewBox="0 0 8 12" width="8" height="12" aria-hidden="true" focusable="false"><path class="btt-caret-up" d="M4 0l4 5H0z"></path><path class="btt-caret-down" d="M4 12l4-5H0z"></path></svg></button></th><th scope="col" class="btt-th btt-align-right points" aria-sort="none"><button type="button" class="btt-sort" aria-label="Points"><em>Score</em><svg class="btt-sort-icon" viewBox="0 0 8 12" width="8" height="12" aria-hidden="true" focusable="false"><path class="btt-caret-up" d="M4 0l4 5H0z"></path><path class="btt-caret-down" d="M4 12l4-5H0z"></path></svg></button></th></tr>"`,
  );
  view.rerender(<BTTable columns={COLUMNS} rows={ROWS} headerGroups={[]} />);
  expect(view.container.querySelector('thead')?.innerHTML).toBe(before);
  expect(view.container.querySelectorAll('thead tr')).toHaveLength(1);
  expect(screen.getByRole('table')).toHaveAttribute('aria-rowcount', '3');
});

it('keeps exports limited to leaf headers', async () => {
  const onExport = vi.fn();
  setup({ onExport, exportFormats: ['pdf'] });
  fireEvent.click(screen.getByRole('button', { name: 'PDF' }));
  await waitFor(() => expect(onExport).toHaveBeenCalledWith('pdf', { headers: ['Id', 'Name', 'Points'], rows: [[1, 'Zoe', 20], [2, 'Ana', 10]] }));
});
