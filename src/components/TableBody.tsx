import { type HTMLAttributes, memo, type ReactNode, useMemo, useRef } from 'react';
import { mergeSpans as planMergeSpans, rowCells } from '../core/cellPlan';
import type { Column, GroupHeaderContext } from '../core/types';
import type { VirtualWindow } from '../core/virtual';
import type { RowEntry, RowId } from '../hooks/rowModel';
import type { BodyGrouping } from '../hooks/useGroupLayout';
import { type RowLifecycle, useRowEffects } from '../hooks/useRowLifecycle';
import { Cell } from './Cell';
import { cx } from './classNames';
import { leadingCount } from './ColGroup';
import { GroupRow } from './GroupRow';

/** Attributes for a body `<tr>`, including `data-*` attributes such as `data-testid`. */
export type RowAttributes = HTMLAttributes<HTMLTableRowElement> & {
  [attribute: `data-${string}`]: string | number | boolean | undefined;
};

/** Row-level callbacks; `index` is the row's index in the `rows` prop. */
export type RowCallbacks<R> = {
  /** Should be stable (memoized): rows are memoized on its identity, so a new function re-renders every row. */
  rowClassName?: (row: R, index: number) => string | undefined;
  /** Should be stable (memoized): rows are memoized on its identity, so a new function re-renders every row. */
  rowProps?: (row: R, index: number) => RowAttributes;
  /**
   * A tone for the row: class `btt-row--tone-<tone>`, coloured by the `--btt-tone-*`
   * variables. Should be stable (memoized), like `rowClassName`.
   */
  rowTone?: (row: R, index: number) => RowTone | undefined;
};

/** Row tones of `rowTone`. */
export type RowTone = 'danger' | 'warning' | 'success' | 'info';

const TONES: ReadonlySet<string> = new Set<RowTone>(['danger', 'warning', 'success', 'info']);

/** The tone class of a row; none for no tone or an unknown one. */
function toneClass(tone: string | undefined): string | undefined {
  return tone !== undefined && TONES.has(tone) ? `btt-row--tone-${tone}` : undefined;
}

/** Row checkboxes of the selection column. */
export type RowSelection = {
  isSelected: (id: RowId) => boolean;
  /** Should be stable: rows are memoized on its identity. */
  toggleRow: (id: RowId) => void;
  /** Accessible name of each row checkbox. */
  label: string;
};

type SelectCellProps = { id: RowId; selected: boolean; onToggle?: (id: RowId) => void; label?: string };

/** The selection cell; it swallows clicks so checking a row never fires the row's own `onClick`. */
function SelectCell({ id, selected, onToggle, label }: SelectCellProps) {
  return (
    <td className="btt-cell btt-cell--select" onClick={(event) => event.stopPropagation()}>
      {onToggle && (
        <input type="checkbox" className="btt-select" aria-label={label} checked={selected} onChange={() => onToggle(id)} />
      )}
    </td>
  );
}

/** What `renderDetail` receives. */
export type DetailContext<R> = { row: R; rowId: RowId };

/** Detail rows (`renderDetail`): the toggle column and the rows shown expanded. */
export type RowExpansion<R> = {
  isExpanded: (id: RowId) => boolean;
  /** Should be stable: rows are memoized on its identity. */
  toggleRow: (id: RowId) => void;
  /** Accessible name of each toggle button. */
  label: string;
  /** Should be stable: rows are memoized on its identity. */
  renderDetail: (ctx: DetailContext<R>) => ReactNode;
  /** Stable, unique per table: prefix of the detail row element ids. */
  idPrefix: string;
};

/** The element id of a row's detail row; the row id is encoded so it never holds a space. */
export function detailRowId(prefix: string, id: RowId): string {
  return `${prefix}-detail-${encodeURIComponent(String(id))}`;
}

type ExpandCellProps = { id: RowId; expanded: boolean; onToggle?: (id: RowId) => void; label?: string; detailId: string };

/**
 * The detail toggle cell: a real button with `aria-expanded`, pointing at the detail row
 * (`aria-controls`) while that row exists. It swallows clicks like the selection cell.
 */
function ExpandCell({ id, expanded, onToggle, label, detailId }: ExpandCellProps) {
  return (
    <td className="btt-cell btt-cell--expand" onClick={(event) => event.stopPropagation()}>
      {onToggle && (
        <button
          type="button"
          className="btt-expand"
          aria-label={label}
          aria-expanded={expanded}
          aria-controls={expanded ? detailId : undefined}
          onClick={() => onToggle(id)}
        >
          <svg className="btt-expand-icon" viewBox="0 0 8 12" width="8" height="12" aria-hidden="true" focusable="false">
            <path d="M1 1l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2" />
          </svg>
        </button>
      )}
    </td>
  );
}

/** Per-row flags and callbacks of the detail rows, flat so the row memo compares each one. */
type RowDetailProps<R> = {
  expanded: boolean;
  onToggleExpand?: (id: RowId) => void;
  expandLabel?: string;
  renderDetail?: (ctx: DetailContext<R>) => ReactNode;
  detailIdPrefix?: string;
};

/** Per-row group heading props, flat and stable per layout so the row memo compares each one. */
type RowGroupProps<R> = {
  /** Whether a group heading opens right before this row. */
  groupStart?: boolean;
  /** Headings at positions up to and including this row's. */
  headingsUpTo?: number;
  /** Context of the heading; only on rows at a group start. */
  groupContext?: GroupHeaderContext<R>;
  renderGroupHeader?: (ctx: GroupHeaderContext<R>) => ReactNode;
  groupRowClassName?: string;
};

type RowProps<R> = RowCallbacks<R> &
  RowDetailProps<R> &
  RowGroupProps<R> & {
    entry: RowEntry<R>;
    columns: readonly Column<R>[];
    /** Index in the whole list, 0-based: drives the odd/even class and `aria-rowindex`. */
    position: number;
    /** Rows above the body counted by `aria-rowindex`: 1 with the header row, 0 without. */
    headerRows: number;
    selectable: boolean;
    expandable: boolean;
    selected: boolean;
    onToggleRow?: (id: RowId) => void;
    selectRowLabel?: string;
    /** Stable: where the row registers its `<tr>` and reports its mount. */
    lifecycle?: RowLifecycle<R>;
    /** This row's `rowSpan` plan of the `mergeRows` columns; undefined: no merging. */
    mergeSpans?: string;
    /**
     * The entry count while the last entry's detail row is closed, else -1: a merged cell whose run
     * reaches the body's last line gets `btt-cell--merged-last`.
     */
    lastLine?: number;
  };

function rowClasses<R>({ entry, position, rowClassName, rowTone }: RowProps<R>, extra: string | undefined): string {
  const parity = position % 2 === 0 ? 'btt-row--odd' : 'btt-row--even';
  return cx('btt-row', parity, toneClass(rowTone?.(entry.row, entry.index)), rowClassName?.(entry.row, entry.index), extra);
}

/** The data row `tr.btt-row`: toggle cell, selection cell, then one cell per column. */
function DataRow<R>(props: RowProps<R> & { detailId: string }) {
  const { entry, columns, position, headerRows, selectable, headingsUpTo = 0, ...select } = props;
  const rowRef = useRef<HTMLTableRowElement>(null);
  useRowEffects(entry, rowRef, props.lifecycle);
  const attributes = props.rowProps?.(entry.row, entry.index) ?? {};
  return (
    <tr {...attributes} ref={rowRef} className={rowClasses(props, attributes.className)} aria-rowindex={position + headingsUpTo + headerRows + 1}>
      {props.expandable && (
        <ExpandCell id={entry.id} expanded={props.expanded} onToggle={props.onToggleExpand} label={props.expandLabel} detailId={props.detailId} />
      )}
      {selectable && <SelectCell id={entry.id} selected={select.selected} onToggle={select.onToggleRow} label={select.selectRowLabel} />}
      {rowCells(columns, entry, props.mergeSpans).map(({ column, colSpan, rowSpan }) => (
        <Cell key={column.key} column={column} entry={entry} colSpan={colSpan} rowSpan={rowSpan} mergedLast={rowSpan > 1 && position + rowSpan === props.lastLine} />
      ))}
    </tr>
  );
}

/**
 * A data row, preceded by its group heading when it opens a group, and followed by its
 * `tr.btt-detail-row` while expanded: one cell spanning every column (toggle and selection
 * columns included). Neither is a `btt-row`, so they are never counted, striped or selected as data.
 */
function Row<R>(props: RowProps<R>) {
  const { entry, renderDetail, groupContext, renderGroupHeader } = props;
  const detailId = detailRowId(props.detailIdPrefix ?? '', entry.id);
  const colSpan = props.columns.length + leadingCount(props);
  const headingIndex = props.position + (props.headingsUpTo ?? 0) + props.headerRows;
  return (
    <>
      {props.groupStart && groupContext && renderGroupHeader && (
        <GroupRow context={groupContext} render={renderGroupHeader} className={props.groupRowClassName} rowIndex={headingIndex} colSpan={colSpan} />
      )}
      <DataRow {...props} detailId={detailId} />
      {renderDetail && props.expanded && (
        <tr className="btt-detail-row" id={detailId}>
          <td className="btt-detail-cell" colSpan={colSpan}>
            {renderDetail({ row: entry.row, rowId: entry.id })}
          </td>
        </tr>
      )}
    </>
  );
}

/** A row re-renders only when its entry, position, columns or callbacks change identity. */
const MemoRow = memo(Row) as typeof Row;

/** Props of `TableBody`. */
export type TableBodyProps<R> = RowCallbacks<R> & {
  entries: readonly RowEntry<R>[];
  columns: readonly Column<R>[];
  selectable: boolean;
  loading: boolean;
  emptyMessage: ReactNode;
  /** The entries to mount, `[start, end)`, and the spacer heights around them. Default: every entry. */
  range?: VirtualWindow;
  /** Row checkboxes of the selection column; without it the cells stay empty. */
  selection?: RowSelection;
  /** Rows above the body counted by `aria-rowindex`. Default 1 (the header row). */
  headerRows?: number;
  /** Extra class on the `<tbody>`. */
  className?: string;
  /** Placeholder rows drawn while loading with no rows to show. Default 0. */
  skeletonRows?: number;
  /** Stable: where the rows register their `<tr>` and report their mounts. */
  lifecycle?: RowLifecycle<R>;
  /** Detail rows: a leading toggle column and, under each expanded row, its detail row. */
  expansion?: RowExpansion<R>;
  /** Whether the leading detail toggle column is shown. Default: present with expansion. */
  expandable?: boolean;
  /** Group heading rows: where they sit, their content and their extra class. */
  grouping?: BodyGrouping<R>;
  /** Merge equal values of the `mergeRows` columns into one cell. Only when not virtualized. */
  mergeRows?: boolean;
};

type MergePlanInput<R> = Pick<TableBodyProps<R>, 'entries' | 'columns' | 'grouping' | 'expansion' | 'mergeRows'>;

/**
 * The `rowSpan` plan of each entry; undefined unless `mergeRows`. Runs break where a group
 * starts and after a row whose detail row is open.
 */
function useMergePlan<R>({ entries, columns, grouping, expansion, mergeRows }: MergePlanInput<R>): string[] | undefined {
  const starts = grouping?.layout.starts;
  const isExpanded = expansion?.isExpanded;
  return useMemo(() => {
    if (!mergeRows) return undefined;
    const breakBefore = (p: number) => Boolean(starts?.has(p) || isExpanded?.(entries[p - 1].id));
    return planMergeSpans(entries, columns, breakBefore);
  }, [mergeRows, entries, columns, starts, isExpanded]);
}

/** The group heading props of the row at `position`; a context only where a group starts. */
function groupProps<R>(grouping: TableBodyProps<R>['grouping'], position: number): RowGroupProps<R> {
  if (!grouping) return {};
  const { layout, render, className } = grouping;
  const groupStart = layout.starts.has(position);
  const groupContext = groupStart ? layout.heading(position) : undefined;
  return { groupStart, headingsUpTo: layout.headingsUpTo[position], groupContext, renderGroupHeader: render, groupRowClassName: className };
}

/** The detail props of one row, each one compared by the row memo. */
function detailProps<R>(expansion: RowExpansion<R> | undefined, id: RowId): RowDetailProps<R> {
  if (!expansion) return { expanded: false };
  const { isExpanded, toggleRow, label, renderDetail, idPrefix } = expansion;
  return { expanded: isExpanded(id), onToggleExpand: toggleRow, expandLabel: label, renderDetail, detailIdPrefix: idPrefix };
}

/**
 * Placeholder rows while the first rows load: same cells as a data row, so the layout does
 * not jump, but no `btt-row` class and hidden from assistive technology.
 */
function SkeletonRows({ count, colSpan }: { count: number; colSpan: number }) {
  const cells = Array.from({ length: colSpan }, (_, cell) => (
    <td key={cell} className="btt-cell btt-skeleton-cell">
      <span className="btt-skeleton" />
    </td>
  ));
  return Array.from({ length: count }, (_, row) => (
    <tr key={row} className="btt-skeleton-row" aria-hidden="true">
      {cells}
    </tr>
  ));
}

type EmptyBodyProps = { loading: boolean; colSpan: number; skeletonRows: number; emptyMessage: ReactNode; className?: string };

/** The body without rows: skeleton rows while loading, else the empty message. */
function EmptyBody({ loading, colSpan, skeletonRows, emptyMessage, className }: EmptyBodyProps) {
  return (
    <tbody className={className}>
      {loading ? (
        <SkeletonRows count={skeletonRows} colSpan={colSpan} />
      ) : (
        <tr className="btt-empty-row">
          <td className="btt-empty" colSpan={colSpan}>
            {emptyMessage}
          </td>
        </tr>
      )}
    </tbody>
  );
}

/** The entry count, or -1 while the last entry's detail row is open (it is then the last line). */
function lastLineOf<R>(entries: readonly RowEntry<R>[], expansion: RowExpansion<R> | undefined): number {
  const last = entries[entries.length - 1];
  return expansion?.isExpanded(last.id) ? -1 : entries.length;
}

/** Stands in for unmounted rows: one cell spanning every column, no widths, hidden from assistive technology. */
function Spacer({ height, colSpan }: { height: number; colSpan: number }) {
  if (height <= 0) return null;
  return (
    <tr className="btt-spacer" aria-hidden="true" style={{ height }}>
      <td colSpan={colSpan} style={{ padding: 0, border: 0 }} />
    </tr>
  );
}

/**
 * The `<tbody>`: one memoized row per mounted entry, keyed by row id, between the spacers
 * of `range`, or the empty message. An expanded row brings its detail row right after it, and a row
 * opening a group (`grouping`) its heading row right before it. Driven by a list of
 * `RowEntry`, whatever the data source. While loading with no rows it draws
 * `skeletonRows` placeholder rows instead of the empty message.
 */
export function TableBody<R>(props: TableBodyProps<R>) {
  const { entries, columns, selectable, loading, emptyMessage, range, selection, headerRows = 1, className, skeletonRows = 0, expansion, expandable = expansion !== undefined, grouping, mergeRows, ...callbacks } = props;
  const plan = useMergePlan({ entries, columns, grouping, expansion, mergeRows });
  const colSpan = columns.length + leadingCount({ selectable, expandable });
  if (entries.length === 0) {
    return <EmptyBody loading={loading} colSpan={colSpan} skeletonRows={skeletonRows} emptyMessage={emptyMessage} className={className} />;
  }
  const { start = 0, end = entries.length, padTop = 0, padBottom = 0 } = range ?? {};
  /** Only merged cells read it: without a plan it would re-render every row on each last-row toggle. */
  const lastLine = lastLineOf(entries, expansion);
  return (
    <tbody className={className}>
      <Spacer height={padTop} colSpan={colSpan} />
      {entries.slice(start, end).map((entry, offset) => (
        <MemoRow
          key={entry.id}
          entry={entry}
          columns={columns}
          position={start + offset}
          headerRows={headerRows}
          selectable={selectable}
          expandable={expandable}
          selected={selection?.isSelected(entry.id) ?? false}
          onToggleRow={selection?.toggleRow}
          selectRowLabel={selection?.label}
          {...detailProps(expansion, entry.id)}
          {...groupProps(grouping, start + offset)}
          mergeSpans={plan?.[start + offset]}
          lastLine={plan ? lastLine : undefined}
          {...callbacks}
        />
      ))}
      <Spacer height={padBottom} colSpan={colSpan} />
    </tbody>
  );
}
