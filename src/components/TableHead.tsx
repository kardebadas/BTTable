import { type ChangeEvent, type CSSProperties, useRef } from 'react';
import { headerText } from '../core/export';
import { headerRuns } from '../core/headerGroups';
import type { Column, HeaderGroup, SortState } from '../core/types';
import { useBandKeys } from '../hooks/useBandKeys';
import { useBrowserLayoutEffect } from '../hooks/useBrowserLayoutEffect';
import { alignClass, cx } from './classNames';

const STICKY: CSSProperties = { position: 'sticky', top: 0, zIndex: 1 };

type AriaSort = 'ascending' | 'descending' | 'none';

function ariaSort(key: string, sort: SortState): AriaSort {
  if (sort?.key !== key) return 'none';
  return sort.direction === 'asc' ? 'ascending' : 'descending';
}

/** Up and down carets; the stylesheet highlights one from the header's `aria-sort`. */
function SortCaret() {
  return (
    <svg className="btt-sort-icon" viewBox="0 0 8 12" width="8" height="12" aria-hidden="true" focusable="false">
      <path className="btt-caret-up" d="M4 0l4 5H0z" />
      <path className="btt-caret-down" d="M4 12l4-5H0z" />
    </svg>
  );
}

type HeaderCellProps<R> = { column: Column<R>; sort: SortState; onSort: (key: string) => void; rowSpan?: number; last?: boolean };

/** Accessible name for a node header (`headerText`, else the key); a string header names itself. */
function ariaLabel<R>(column: Column<R>): string | undefined {
  return typeof column.header === 'string' ? undefined : headerText(column);
}

function HeaderCell<R>({ column, sort, onSort, rowSpan, last }: HeaderCellProps<R>) {
  const className = cx('btt-th', alignClass(column.align), column.headerClassName, last && 'btt-th--last');
  if (column.sortable === false) {
    return (
      <th scope="col" className={className} aria-label={ariaLabel(column)} rowSpan={rowSpan}>
        {column.header}
      </th>
    );
  }
  return (
    <th scope="col" className={className} aria-sort={ariaSort(column.key, sort)} rowSpan={rowSpan}>
      <button type="button" className="btt-sort" aria-label={ariaLabel(column)} onClick={() => onSort(column.key)}>
        {column.header}
        <SortCaret />
      </button>
    </th>
  );
}

/** State of the header "select all" checkbox. */
export type SelectAllState = { checked: boolean; indeterminate: boolean; onToggle: () => void; label: string };

/**
 * The header checkbox. `indeterminate` is a DOM property only, so it is synced after every
 * render, and restored right after a click (which clears it natively) in case the owner
 * of a controlled selection rejects the change and nothing re-renders.
 */
function SelectAllBox({ checked, indeterminate, onToggle, label }: SelectAllState) {
  const ref = useRef<HTMLInputElement>(null);
  useBrowserLayoutEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  });
  const change = (event: ChangeEvent<HTMLInputElement>) => {
    event.currentTarget.indeterminate = indeterminate;
    onToggle();
  };
  return <input ref={ref} type="checkbox" className="btt-select" aria-label={label} checked={checked} onChange={change} />;
}

/** Props of `TableHead`. */
export type TableHeadProps<R> = {
  columns: readonly Column<R>[];
  /** Non-empty groups add a band row above their leaves. */
  headerGroups?: readonly HeaderGroup[];
  sort: SortState;
  onSort: (key: string) => void;
  selectable: boolean;
  /** The select-all checkbox of the selection column; without it the slot stays empty. */
  selectAll?: SelectAllState;
  /** Extra class on the `<thead>`. */
  className?: string;
  /** Accessible name of the leading detail toggle column; without it there is no such column. */
  expandLabel?: string;
};

/** Leading column headers, spanning both header rows when bands are enabled. */
function LeadingHeaders({ expandLabel, selectable, selectAll, rowSpan }: Pick<TableHeadProps<unknown>, 'expandLabel' | 'selectable' | 'selectAll'> & { rowSpan?: number }) {
  return (
    <>
      {expandLabel !== undefined && (
        <th scope="col" className="btt-th btt-th--expand" rowSpan={rowSpan}>
          <span className="btt-sr-only">{expandLabel}</span>
        </th>
      )}
      {selectable && (
        <th scope="col" className="btt-th btt-th--select" rowSpan={rowSpan}>
          {selectAll && <SelectAllBox {...selectAll} />}
        </th>
      )}
    </>
  );
}

/**
 * The sticky `<thead>` with optional bands over grouped leaves. Ungrouped leaves and
 * leading columns span both rows; every leaf retains its sort control and classes.
 */
export function TableHead<R>(props: TableHeadProps<R>) {
  const { columns, headerGroups = [], sort, onSort, className } = props;
  const grouped = headerGroups.length > 0;
  const lastKey = grouped ? columns.at(-1)?.key : undefined;
  const rowSpan = grouped ? 2 : undefined;
  const runs = headerRuns(columns, headerGroups);
  const bandKeys = useBandKeys(runs, columns);
  const ungrouped = new Set(runs.flatMap((run) => run.kind === 'leaf' ? [run.column.key] : []));
  return (
    <thead className={cx('btt-thead', className, grouped && 'btt-thead--grouped')} style={STICKY}>
      <tr aria-rowindex={1}>
        <LeadingHeaders {...props} rowSpan={rowSpan} />
        {runs.map((run, index) => run.kind === 'leaf' ? (
          <HeaderCell key={`leaf-${run.column.key}`} column={run.column} sort={sort} onSort={onSort} rowSpan={rowSpan} last={run.column.key === lastKey} />
        ) : (
          <th key={bandKeys.get(run)} scope="colgroup" colSpan={run.span} className={cx('btt-th', 'btt-th--group', run.group.className, index === runs.length - 1 && 'btt-th--last')}>
            {run.group.header}
          </th>
        ))}
      </tr>
      {grouped && (
        <tr aria-rowindex={2}>
          {columns.filter((column) => !ungrouped.has(column.key)).map((column) => (
            <HeaderCell key={column.key} column={column} sort={sort} onSort={onSort} last={column.key === lastKey} />
          ))}
        </tr>
      )}
    </thead>
  );
}
