import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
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
const RUN_COLUMNS: readonly Column<Row>[] = [
  { key: 'a', header: 'A', width: 70, colClassName: 'col-a' },
  { key: 'b', header: 'B', width: '15%', colClassName: 'col-b' },
  { key: 'c', header: 'C', colClassName: 'col-c' },
  { key: 'd', header: 'D', width: 90, colClassName: 'col-d' },
  { key: 'e', header: 'E', width: '8rem', colClassName: 'col-e' },
];
const RUN_GROUPS: readonly HeaderGroup[] = [
  { key: 'left', header: 'Left', columns: ['a', 'b'] },
  { key: 'right', header: 'Right', columns: ['c', 'd'] },
];

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function setup(props: Partial<BTTableClientProps<Row>> = {}) {
  return render(<BTTable columns={COLUMNS} rows={ROWS} headerGroups={GROUPS} pagination={false} {...props} />);
}

function BandCounter({ name }: { name: string }) {
  const [count, setCount] = useState(0);
  return <button onClick={() => setCount(count + 1)}>{name}:{count}</button>;
}

function colgroupColumns(container: HTMLElement) {
  return Array.from(container.querySelectorAll('colgroup'), (group) => Array.from(group.children, (col) => col.className));
}

it.each([
  {
    name: 'a contiguous band loses its first member', before: ['a', 'b', 'c'], after: ['b', 'c'],
    groups: [{ key: 'g', columns: ['a', 'b'] }], drafts: ['draft'], want: ['draft'],
  },
  {
    name: 'contiguous members reorder from a,b,c to b,a,c', before: ['a', 'b', 'c'], after: ['b', 'a', 'c'],
    groups: [{ key: 'g', columns: ['a', 'b', 'c'] }], drafts: ['draft'], want: ['draft'],
  },
  {
    name: 'the first split run is hidden', before: ['a', 'x', 'c'], after: ['x', 'c'],
    groups: [{ key: 'g', columns: ['a', 'c'] }], drafts: ['a draft', 'c draft'], want: ['c draft'],
  },
  {
    name: 'an earlier overlapping group takes the first split run', before: ['a', 'x', 'c'], after: ['a', 'x', 'c'],
    groups: [{ key: 'g', columns: ['a', 'c'] }], drafts: ['a draft', 'c draft'], want: ['c draft'], takeFirst: true,
  },
  {
    name: 'split runs reorder from a,x,c to c,x,a', before: ['a', 'x', 'c'], after: ['c', 'x', 'a'],
    groups: [{ key: 'g', columns: ['a', 'c'] }], drafts: ['a draft', 'c draft'], want: ['c draft', 'a draft'],
  },
  {
    name: 'groups reorder from A,B to B,A', before: ['a', 'b'], after: ['b', 'a'],
    groups: [{ key: 'A', columns: ['a'] }, { key: 'B', columns: ['b'] }], drafts: ['A draft', 'B draft'], want: ['B draft', 'A draft'],
  },
  {
    name: 'an unrelated preceding column is hidden', before: ['x', 'a', 'b'], after: ['a', 'b'],
    groups: [{ key: 'g', columns: ['a', 'b'] }], drafts: ['draft'], want: ['draft'],
  },
])('keeps uncontrolled band drafts with their members when $name', (scenario) => {
  const columns = [...RUN_COLUMNS, { key: 'x', header: 'X' }];
  const shown = (keys: string[]) => keys.map((key) => columns.find((column) => column.key === key)!);
  const groups = scenario.groups.map((group) => ({ ...group, header: <input aria-label={`${group.key} draft`} /> }));
  const view = setup({ columns: shown(scenario.before), headerGroups: groups });
  const inputs = screen.getAllByRole('textbox', { name: / draft$/ });
  expect(inputs).toHaveLength(scenario.drafts.length);
  inputs.forEach((input, index) => {
    fireEvent.change(input, { target: { value: scenario.drafts[index] } });
    expect(input).toHaveValue(scenario.drafts[index]);
  });
  const nextGroups = 'takeFirst' in scenario ? [{ key: 'earlier', header: 'Earlier', columns: ['a'] }, ...groups] : groups;

  view.rerender(<BTTable columns={shown(scenario.after)} rows={ROWS} headerGroups={nextGroups} pagination={false} />);

  const updated = screen.getAllByRole('textbox', { name: / draft$/ });
  expect(updated).toHaveLength(scenario.want.length);
  scenario.want.forEach((draft, index) => expect.soft(updated[index]).toHaveValue(draft));
});

it('keeps stateful band content with its group when columns are reordered', () => {
  const groups = [
    { key: 'a', header: <BandCounter name="A" />, columns: ['name'] },
    { key: 'b', header: <BandCounter name="B" />, columns: ['score'] },
  ];
  const view = setup({ columns: COLUMNS.slice(1), headerGroups: groups });
  fireEvent.click(screen.getByRole('button', { name: 'A:0' }));
  view.rerender(<BTTable columns={[COLUMNS[2], COLUMNS[1]]} rows={ROWS} headerGroups={groups} />);
  const bands = view.container.querySelectorAll('.btt-th--group');
  expect(Array.from(bands, (band) => band.textContent)).toEqual(['B:0', 'A:1']);
});

it('keeps an uncontrolled band input value when an unrelated preceding column is hidden', () => {
  const groups = [{ key: 'profile', header: <input aria-label="Band draft" />, columns: ['name', 'score'] }];
  const view = setup({ headerGroups: groups });
  fireEvent.change(screen.getByRole('textbox', { name: 'Band draft' }), { target: { value: 'draft' } });
  view.rerender(<BTTable columns={COLUMNS.slice(1)} rows={ROWS} headerGroups={groups} />);
  expect(screen.getByRole('textbox', { name: 'Band draft' })).toHaveValue('draft');
});

it.each([
  { transition: 'its first member is hidden', columns: RUN_COLUMNS.slice(1, 3) },
  { transition: 'its members are reordered', columns: [RUN_COLUMNS[1], RUN_COLUMNS[0], RUN_COLUMNS[2]] },
])('keeps an uncontrolled band input and colgroup identity when $transition', ({ columns }) => {
  const groups = [{ key: 'g', header: <input aria-label="Band draft" />, columns: ['a', 'b'] }];
  const view = setup({ columns: RUN_COLUMNS.slice(0, 3), headerGroups: groups });
  const input = screen.getByRole('textbox', { name: 'Band draft' });
  const band = input.closest('th');
  const colgroup = view.container.querySelector('.col-b')?.closest('colgroup');
  expect(colgroup).toBeInTheDocument();
  fireEvent.change(input, { target: { value: 'draft' } });
  expect(input).toHaveValue('draft');

  view.rerender(<BTTable columns={columns} rows={ROWS} headerGroups={groups} pagination={false} />);

  const updatedInput = screen.getByRole('textbox', { name: 'Band draft' });
  expect.soft(updatedInput).toHaveValue('draft');
  expect.soft(updatedInput).toBe(input);
  expect.soft(updatedInput.closest('th')).toBe(band);
  expect.soft(view.container.querySelector('.col-b')?.closest('colgroup')).toBe(colgroup);
});

it('keeps a band counter and colgroup identity when an earlier overlapping group takes its first member', () => {
  const columns = RUN_COLUMNS.slice(0, 3);
  const groups = [{ key: 'g', header: <BandCounter name="G" />, columns: ['a', 'b'] }];
  const view = setup({ columns, headerGroups: groups });
  const counter = screen.getByRole('button', { name: 'G:0' });
  const band = counter.closest('th');
  const colgroup = view.container.querySelector('.col-b')?.closest('colgroup');
  expect(colgroup).toBeInTheDocument();
  fireEvent.click(counter);
  expect(counter).toHaveTextContent('G:1');

  const overlapping = [{ key: 'earlier', header: 'Earlier', columns: ['a'] }, ...groups];
  view.rerender(<BTTable columns={columns} rows={ROWS} headerGroups={overlapping} pagination={false} />);

  const updatedCounter = screen.getByRole('button', { name: /^G:/ });
  expect.soft(updatedCounter).toHaveTextContent('G:1');
  expect.soft(updatedCounter).toBe(counter);
  expect.soft(updatedCounter.closest('th')).toBe(band);
  expect.soft(view.container.querySelector('.col-b')?.closest('colgroup')).toBe(colgroup);
});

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

it('marks only the trailing ungrouped header as the last displayed column', () => {
  const { container } = setup({ columns: [COLUMNS[1], COLUMNS[2], COLUMNS[0]] });
  const trailing = screen.getByRole('columnheader', { name: 'Id' });
  expect(trailing).toHaveClass('btt-th--last');
  expect(trailing).toHaveAttribute('rowspan', '2');
  expect(container.querySelector('thead')).toHaveClass('btt-thead--grouped');
  expect(container.querySelectorAll('.btt-th--last')).toHaveLength(1);
  expect(container.querySelectorAll('thead tr')[1].lastElementChild).toBe(screen.getByRole('columnheader', { name: 'Score' }));
  expect(screen.getByRole('columnheader', { name: 'Score' })).not.toHaveClass('btt-th--last');
  expect(screen.getByRole('columnheader', { name: 'Profile' })).not.toHaveClass('btt-th--last');
});

it('marks the trailing grouped leaf and its band as the last displayed column', () => {
  const { container } = setup();
  expect(screen.getByRole('columnheader', { name: 'Score' })).toHaveClass('btt-th--last');
  expect(screen.getByRole('columnheader', { name: 'Profile' })).toHaveClass('btt-th--last');
  expect(container.querySelector('thead')).toHaveClass('btt-thead--grouped');
  expect(container.querySelectorAll('.btt-th--last')).toHaveLength(2);
  expect(screen.getByRole('columnheader', { name: 'Id' })).not.toHaveClass('btt-th--last');
  expect(screen.getByRole('columnheader', { name: 'Name' })).not.toHaveClass('btt-th--last');
});

it('keeps hidden expansion toggles hidden with grouped headers', () => {
  const { container } = setup({ selectable: true, renderDetail: () => 'Detail', expandToggle: false, expandedIds: [1] });
  expect(container.querySelector('.btt-th--expand')).toBeNull();
  expect(container.querySelector('.btt-th--select')).toHaveAttribute('rowspan', '2');
  expect(screen.getByText('Detail')).toBeInTheDocument();
});

it('updates band spans from shown columns and keeps widths in colgroup', () => {
  const view = setup();
  const widths = Array.from(view.container.querySelectorAll('col'), (col) => col.style.width);
  view.rerender(<BTTable columns={COLUMNS} rows={ROWS} />);
  expect(Array.from(view.container.querySelectorAll('col'), (col) => col.style.width)).toEqual(widths);
  view.rerender(<BTTable columns={COLUMNS.slice(0, 2)} rows={ROWS} headerGroups={GROUPS} />);
  expect(screen.getByRole('columnheader', { name: 'Profile' })).toHaveAttribute('colspan', '1');
  expect(screen.queryByRole('button', { name: 'Points' })).toBeNull();
});

it('separates selectable leading columns, band runs, and ungrouped leaves into colgroups', () => {
  const { container } = setup({ columns: RUN_COLUMNS, headerGroups: RUN_GROUPS, selectable: true });
  expect(colgroupColumns(container)).toEqual([['btt-col-select'], ['col-a', 'col-b'], ['col-c', 'col-d'], ['col-e']]);
  expect(Array.from(container.querySelectorAll('col'), (col) => col.style.width)).toEqual(['40px', '70px', '15%', '', '90px', '8rem']);
  const groups = container.querySelectorAll('colgroup');
  expect(groups[1].children).toHaveLength(Number(screen.getByRole('columnheader', { name: 'Left' }).getAttribute('colspan')));
  expect(groups[2].children).toHaveLength(Number(screen.getByRole('columnheader', { name: 'Right' }).getAttribute('colspan')));
  expect(screen.getByRole('columnheader', { name: 'Left' })).toHaveAttribute('scope', 'colgroup');
  expect(screen.getByRole('columnheader', { name: 'Right' })).toHaveAttribute('scope', 'colgroup');
});

it('keeps colgroup sizes aligned with split band spans after hiding and reordering columns', () => {
  const view = setup({ columns: RUN_COLUMNS, headerGroups: RUN_GROUPS });
  const columns = [RUN_COLUMNS[3], RUN_COLUMNS[0], RUN_COLUMNS[4], RUN_COLUMNS[1]];
  view.rerender(<BTTable columns={columns} rows={ROWS} headerGroups={RUN_GROUPS} />);
  expect(colgroupColumns(view.container)).toEqual([['col-d'], ['col-a'], ['col-e'], ['col-b']]);
  expect(screen.getAllByRole('columnheader', { name: 'Left' })).toHaveLength(2);
  const headers = view.container.querySelectorAll('thead tr:first-child th');
  const groups = view.container.querySelectorAll('colgroup');
  expect(groups).toHaveLength(headers.length);
  for (const [index, header] of Array.from(headers).entries()) {
    expect(groups[index].children).toHaveLength(Number(header.getAttribute('colspan') ?? 1));
  }
});

it('keeps both leading columns in a separate colgroup and omits hidden toggles', () => {
  const view = setup({ selectable: true, renderDetail: () => 'Detail' });
  expect(colgroupColumns(view.container)).toEqual([['btt-col-expand', 'btt-col-select'], [''], ['', '']]);
  view.rerender(<BTTable columns={COLUMNS} rows={ROWS} headerGroups={GROUPS} selectable renderDetail={() => 'Detail'} expandToggle={false} />);
  expect(colgroupColumns(view.container)).toEqual([['btt-col-select'], [''], ['', '']]);
});

it('keeps plain colgroup markup byte-identical with omitted or empty groups', () => {
  const view = setup({ headerGroups: undefined, selectable: true, renderDetail: () => 'Detail' });
  const before = view.container.querySelector('colgroup')?.outerHTML;
  expect(before).toBe('<colgroup><col class="btt-col-expand" style="width: 40px;"><col class="btt-col-select" style="width: 40px;"><col><col style="width: 120px;"><col style="width: 80px;"></colgroup>');
  view.rerender(<BTTable columns={COLUMNS} rows={ROWS} headerGroups={[]} selectable renderDetail={() => 'Detail'} />);
  expect(view.container.querySelectorAll('colgroup')).toHaveLength(1);
  expect(view.container.querySelector('colgroup')?.outerHTML).toBe(before);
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
