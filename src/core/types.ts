import type { ComponentType, FocusEvent, FormEvent, MouseEvent, ReactNode } from 'react';

/** One choice of a `select` or `multiselect` filter. */
export type Option = { value: string; label: ReactNode };

/** One header band over its consecutive runs of shown column keys. First group wins overlapping keys. */
export type HeaderGroup = {
  key: string;
  /**
   * Band content should be a static label. A band whose run changes (split, merged or
   * reordered against another run of the same group) may remount, so stateful content
   * inside a band is not preserved.
   */
  header: ReactNode;
  columns: readonly string[];
  className?: string;
};

/** One cell of the static footer row; `colSpan` merges it across that many columns. */
export type FooterCell = {
  content: ReactNode;
  colSpan?: number;
  className?: string;
};

/** Text filter operators; the default is `contains`. */
export type TextOp = 'contains' | 'equals' | 'startsWith' | 'endsWith';

/** Number filter operators; the default is `eq`. `range` takes `[min, max]`, inclusive. */
export type NumberOp = 'eq' | 'gt' | 'gte' | 'lt' | 'lte' | 'range';

/**
 * Date and date-time filter operators; the default is `on`. Dates compare as local calendar
 * days, date-times as local wall-clock minutes.
 */
export type DateOp = 'on' | 'before' | 'after' | 'range';

/**
 * Per-column filter configuration. Dates are ISO `yyyy-mm-dd` strings, date-times local
 * `yyyy-mm-ddThh:mm` strings (the value of `<input type="datetime-local">`).
 */
export type FilterSpec =
  | { type: 'text'; op?: TextOp; placeholder?: string; defaultValue?: string }
  | { type: 'number'; op?: NumberOp; defaultValue?: number | [number | null, number | null] }
  | { type: 'date'; op?: DateOp; defaultValue?: string | [string | null, string | null] }
  | { type: 'datetime'; op?: DateOp; defaultValue?: string | [string | null, string | null] }
  | { type: 'select'; options: Option[]; defaultValue?: string }
  | { type: 'multiselect'; options: Option[]; defaultValue?: string[] }
  | { type: 'notEmpty' };

/** The name of a filter type, as `FilterSpec['type']`. */
export type FilterType = FilterSpec['type'];

/**
 * The current value of one column filter. Empty values (`''`, `null`, `[]`, an all-null
 * range, `false` for `notEmpty`) mean the filter is inactive.
 */
export type FilterValue =
  | string
  | number
  | boolean
  | readonly string[]
  | readonly [number | null, number | null]
  | readonly [string | null, string | null]
  | null
  | undefined;

/** Filter values keyed by column key. */
export type FilterState = Record<string, FilterValue>;

/** Active sort, or `null` when unsorted. */
export type SortState = { key: string; direction: 'asc' | 'desc' } | null;

/** What a custom cell `render` and the cell handlers receive. `rowId` is the row's id (see `getRowId`). */
export type CellContext<R> = { row: R; value: unknown; rowIndex: number; rowId: string | number; column: Column<R> };

/** A per-cell event handler of a column, attached to the body `<td>`. */
export type CellHandler<R, E> = (event: E, ctx: CellContext<R>) => void;

/** One table column. `key` is unique and is also the default accessor (`row[key]`). */
export type Column<R> = {
  key: string;
  header: ReactNode;
  headerText?: string;
  width?: number | string;
  minWidth?: number;
  align?: 'left' | 'center' | 'right';
  value?: (row: R) => unknown;
  render?: (ctx: CellContext<R>) => ReactNode;
  /**
   * Cell content as a real component (hooks, `memo` and `forwardRef` work), rendered with
   * `cellProps` and the `CellContext` as its props. Wins over `render`. Keep it stable:
   * a new component type remounts every cell.
   */
  cell?: ComponentType<CellContext<R>>;
  /** Extra props of `cell`, or a function of the row; the `CellContext` props win on a clash; `key` and `ref` are dropped. */
  cellProps?: object | ((row: R) => object);
  sortable?: boolean;
  sortValue?: (row: R) => unknown;
  searchable?: boolean;
  searchValue?: (row: R) => string;
  exportValue?: (row: R) => unknown;
  filter?: FilterSpec;
  cellClassName?: string | ((row: R) => string | undefined);
  headerClassName?: string;
  /** Class on the column's `<col>`: a styling hook only, widths still come from `width`. */
  colClassName?: string;
  /** Click on a body cell of this column. Keep columns stable: rows are memoized on them. */
  onCellClick?: CellHandler<R, MouseEvent<HTMLTableCellElement>>;
  /** Change event bubbling from an input inside a body cell of this column. */
  onCellChange?: CellHandler<R, FormEvent<HTMLTableCellElement>>;
  /** Blur event bubbling from an element inside a body cell of this column. */
  onCellBlur?: CellHandler<R, FocusEvent<HTMLTableCellElement>>;
  /** Body cells of this column render as `<th scope="row">`, merged or not. */
  rowHeader?: boolean;
  /**
   * Consecutive rows with an equal column value share one cell (`rowSpan`). Runs restart on
   * each page, at group headings, after open detail rows and wherever a merged column further
   * left breaks. Blank values never merge. Ignored while the table virtualizes.
   */
  mergeRows?: boolean;
  /**
   * How many columns this row's cell spans; `index` is the row's index in `rows`. Floored;
   * below 2, non-finite or `undefined` means no span. Stops at the last column and before
   * any `mergeRows` column. Ignored on a `mergeRows` column.
   */
  colSpan?: (row: R, index: number) => number | undefined;
};

/** Server-mode request built by the table for `fetchRows`. */
export type Query = {
  page: number;
  pageSize: number;
  search: string;
  sort: SortState;
  filters: Record<string, { type: FilterSpec['type']; op?: string; value: unknown }>;
};

/** Server-mode response. `totalFilteredRows` defaults to `totalRows`. */
export type FetchResult<R> = { rows: R[]; totalRows: number; totalFilteredRows?: number };

/** Server-mode data source; must honour `signal` so stale requests can be aborted. */
export type FetchRows<R> = (query: Query, ctx: { signal: AbortSignal }) => Promise<FetchResult<R>>;

/** A `Query` without paging: search, sort and filters, for loading every matching row. */
export type ExportQuery = Omit<Query, 'page' | 'pageSize'>;

/**
 * Server and manual mode: loads every row matching `query` (no paging) for CSV and
 * `onExport`. Should honour `signal`: a second click on the busy export button aborts it.
 */
export type FetchAllRows<R> = (query: ExportQuery, ctx: { signal: AbortSignal }) => Promise<R[]>;

/** Export payload: one text header per column and one row of cell values per data row. */
export type ExportData = { headers: string[]; rows: (string | number)[][] };

/** What `renderGroupHeader` receives: the group key and every filtered row of the group. */
export type GroupHeaderContext<R> = { groupKey: string | number; rows: readonly R[] };
