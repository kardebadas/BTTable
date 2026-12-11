import { createRef } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BTTable } from './BTTable';
import type { BTTableClientProps } from './BTTableProps';
import type { Column } from './core/types';
import type { BTTableHandle } from './hooks/useTableHandle';
import {
  COLUMNS,
  geometry,
  installFakeGeometry,
  MockResizeObserver,
  mountedIds,
  range,
  makeRows,
  type Row,
  rowElement,
  rowProps,
  ROWS_1000,
  scroller,
  scrollTo,
  spacers,
} from './testing/virtualFixture';

installFakeGeometry();

const byTen = (row: Row) => Math.floor(row.id / 10);
const heading = ({ groupKey }: { groupKey: string | number }) => `Group ${groupKey}`;

/** 1000 rows of 40 px in groups of 10, each group under a 30 px heading, virtualized. */
function setup(props: Partial<BTTableClientProps<Row>> = {}) {
  for (const id of range(0, 1000)) geometry.heights.set(id, 40);
  geometry.groupHeight = 30;
  const ref = createRef<BTTableHandle>();
  const view = render(
    <BTTable ref={ref} columns={COLUMNS} rows={ROWS_1000} pagination={false} rowProps={rowProps} groupBy={byTen} renderGroupHeader={heading} {...props} />,
  );
  return { ...view, handle: () => ref.current as BTTableHandle };
}

const TOTAL = 1000 * 40 + 100 * 30;
const unitOf = (id: number) => (id % 10 === 0 ? 70 : 40);

/** Gives one element a fixed box, over the fake geometry. */
function place(element: HTMLElement, top: number, height: number) {
  element.getBoundingClientRect = () => ({ top, bottom: top + height, height }) as DOMRect;
}

/** Content height: both spacers plus the measured units of the mounted rows. */
function contentHeight(container: HTMLElement): number {
  const { top, bottom } = spacers(container);
  const mounted = mountedIds(container).reduce((sum, id) => sum + unitOf(id), 0);
  return parseFloat(top ?? '0') + parseFloat(bottom ?? '0') + mounted;
}

/** Scrolls through the whole table, so every row has been mounted and measured, then back to the top. */
function measureAll(container: HTMLElement) {
  for (let top = 0; top <= TOTAL; top += 400) scrollTo(container, top);
  scrollTo(container, 0);
}

describe('virtualized group headings', () => {
  it('count each heading in its first row unit: the total height has every heading', () => {
    const { container } = setup();
    measureAll(container);
    expect(contentHeight(container)).toBe(TOTAL);
  });

  it('mount the rows of the middle with each heading right before its first row', () => {
    const { container } = setup();
    measureAll(container);
    scrollTo(container, 500 * 40 + 50 * 30);
    const ids = mountedIds(container);
    expect(ids[0]).toBe(492);
    expect(ids).toContain(500);
    expect(contentHeight(container)).toBe(TOTAL);
    for (const id of ids) {
      const previous = rowElement(container, id).previousElementSibling;
      expect(previous?.classList.contains('btt-group-row')).toBe(id % 10 === 0);
      if (id % 10 === 0) expect(previous).toHaveTextContent(`Group ${id / 10}`);
    }
  });

  it('observe the heading and re-measure the unit when it resizes', () => {
    const { container } = setup();
    const group = scroller(container).querySelector('tr.btt-group-row') as HTMLElement;
    const observer = MockResizeObserver.instances.at(-1) as MockResizeObserver;
    expect(observer.observed.has(group)).toBe(true);
    expect(mountedIds(container)).toEqual(range(0, 13));
    geometry.groupHeight = 130;
    observer.trigger([group]);
    // Row 0 alone is now 170 px: row 1 reaches the viewport bottom, 8 rows of overscan below it.
    expect(mountedIds(container)).toEqual(range(0, 10));
    // Below: rows 10-999 at 40 px each, plus row 10's heading (30 px), measured when it was mounted.
    expect(spacers(container).bottom).toBe(`${990 * 40 + 30}px`);
  });

  it('scrollToRow of a group-start row lands on its heading', () => {
    const { container, handle } = setup();
    measureAll(container);
    act(() => {
      handle().scrollToRow(500);
    });
    expect(geometry.scrollTops.get(scroller(container))).toBe(500 * 40 + 50 * 30);
  });

  it('scrollToRow of a mounted group-start row aligns its heading with the top', () => {
    const { container, handle } = setup();
    const row = rowElement(container, 10);
    const group = row.previousElementSibling as HTMLElement;
    place(group, 400, 30);
    place(row, 430, 40);
    handle().scrollToRow(10);
    expect(geometry.scrollTops.get(scroller(container))).toBe(400);
  });

  it.each([
    ['start', 'heading'],
    ['end', 'row'],
  ] as const)('scrollToRow without virtualization, page scroll, align %s brings the %s into view', (align, target) => {
    const { container, handle } = setup({ rows: ROWS_1000.slice(0, 30), maxHeight: 'none' });
    const row = rowElement(container, 10);
    const into = vi.fn();
    row.scrollIntoView = into;
    (row.previousElementSibling as HTMLElement).scrollIntoView = into;
    handle().scrollToRow(10, { align });
    expect(into).toHaveBeenCalledWith({ block: align });
    expect(into.mock.contexts[0]).toBe(target === 'heading' ? row.previousElementSibling : row);
  });

  it.each(['end', 'center', 'nearest'] as const)('scrollToRow, page scroll, align %s widens the row to its heading and open detail row', (align) => {
    geometry.detailHeight = 50;
    try {
      const marginRow = (row: Row) => ({ ...rowProps(row), style: { scrollMarginTop: '64px' } });
      const props = { rows: ROWS_1000.slice(0, 30), maxHeight: 'none', renderDetail: () => 'more', defaultExpandedIds: [10], rowProps: marginRow } as const;
      const { container, handle } = setup(props);
      const row = rowElement(container, 10);
      const margins: string[] = [];
      row.scrollIntoView = vi.fn(() => margins.push(row.style.scrollMarginTop, row.style.scrollMarginBottom));
      handle().scrollToRow(10, { align });
      expect(row.scrollIntoView).toHaveBeenCalledWith({ block: align });
      expect(margins).toEqual(['calc(94px)', 'calc(50px)']);
      expect([row.style.scrollMarginTop, row.style.scrollMarginBottom]).toEqual(['64px', '']);
    } finally {
      geometry.detailHeight = 0;
    }
  });

  it('scrollToRow, page scroll, keeps the row scroll margin of a plain row', () => {
    const plainRow = (row: Row) => ({ ...rowProps(row), style: { scrollMarginTop: '64px' } });
    const { container, handle } = setup({ rows: ROWS_1000.slice(0, 30), maxHeight: 'none', groupBy: undefined, renderGroupHeader: undefined, rowProps: plainRow });
    const row = rowElement(container, 10);
    const margins: string[] = [];
    row.scrollIntoView = vi.fn(() => margins.push(row.style.scrollMarginTop, row.style.scrollMarginBottom));
    handle().scrollToRow(10, { align: 'end' });
    expect(margins).toEqual(['64px', '']);
    expect(row.style.scrollMarginTop).toBe('64px');
  });

  it('scrollToRow with virtualization off aligns the heading with the top', () => {
    const { container, handle } = setup({ virtualize: false });
    const row = rowElement(container, 10);
    place(row.previousElementSibling as HTMLElement, 400, 30);
    place(row, 430, 40);
    handle().scrollToRow(10);
    expect(geometry.scrollTops.get(scroller(container))).toBe(400);
  });

  it('drop the cached heights of rows that stop or start a group after a re-sort', () => {
    const { container } = setup();
    scrollTo(container, 500 * 40);
    const button = within(screen.getByRole('columnheader', { name: 'Id' })).getByRole('button');
    fireEvent.click(button);
    fireEvent.click(button);
    const ids = mountedIds(container);
    expect(ids.slice(0, 3)).toEqual([9, 8, 7]);
    expect(ids).not.toContain(500);
    expect(parseFloat(spacers(container).bottom ?? '0')).toBe((1000 - ids.length) * 40);
  });

  it('keep following the bottom when appended rows open a new group', () => {
    const { container, rerender } = setup();
    scrollTo(container, TOTAL);
    expect(mountedIds(container).at(-1)).toBe(999);
    const more = makeRows(1100);
    for (const id of range(1000, 1100)) geometry.heights.set(id, 40);
    rerender(<BTTable columns={COLUMNS} rows={more} pagination={false} rowProps={rowProps} groupBy={byTen} renderGroupHeader={heading} />);
    expect(mountedIds(container).at(-1)).toBe(1099);
    expect(spacers(container).bottom).toBeNull();
  });

  it('do not merge cells while virtualized', () => {
    const merged: Column<Row>[] = [COLUMNS[0], { ...COLUMNS[1], mergeRows: true }];
    const { container } = setup({ rows: ROWS_1000.map((row) => ({ ...row, name: `Name ${byTen(row)}` })), columns: merged });
    expect(mountedIds(container).length).toBeGreaterThan(1);
    expect(container.querySelector('td.btt-cell--merged')).toBeNull();
    expect(container.querySelectorAll('td[rowspan]')).toHaveLength(0);
  });
});
