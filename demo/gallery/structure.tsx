import { useState } from 'react';
import { BTTable, type Column, type FooterCell, type GroupHeaderContext, type HeaderGroup, type RowId } from '../../src';
import { type DemoRow, generateRows } from '../data';
import { type CardGroup, useDemoTheme } from './cardKit';
import source from './structure.tsx?raw';

const ROWS = generateRows(40, 7);
const CURRENCY = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

const COLUMNS: Column<DemoRow>[] = [
  { key: 'id', header: 'ID', width: 60, align: 'right' },
  { key: 'name', header: 'Name', width: 160 },
  { key: 'status', header: 'Status', width: 100 },
  { key: 'amount', header: 'Amount', width: 120, align: 'right', render: ({ value }) => CURRENCY.format(value as number) },
  { key: 'created', header: 'Created', width: 110 },
];

// #region header-groups
// One band above the leaf headers per consecutive run of a group's columns. Band content is a static label.
const GROUPS: HeaderGroup[] = [
  { key: 'person', header: 'Person', columns: ['id', 'name'] },
  { key: 'billing', header: 'Billing', columns: ['status', 'amount', 'created'] },
];

function HeaderGroupsTable() {
  const theme = useDemoTheme(); // demo theme
  return (
    <BTTable
      columns={COLUMNS}
      rows={ROWS}
      headerGroups={GROUPS}
      pageSize={10}
      className={theme} // demo theme
    />
  );
}
// #endregion

// #region footer
// The table passes no row data to the footer: compute totals yourself (works in server mode too).
const TOTAL = ROWS.reduce((sum, row) => sum + row.amount, 0);
const FOOTER: FooterCell[] = [
  { content: 'Total', colSpan: 3 },
  { content: CURRENCY.format(TOTAL), className: 'demo-right' },
  { content: '' },
];

function FooterTable() {
  const theme = useDemoTheme(); // demo theme
  return (
    <BTTable
      columns={COLUMNS}
      rows={ROWS}
      footer={FOOTER}
      pageSize={10}
      className={theme} // demo theme
    />
  );
}
// #endregion

// #region controlled-detail
// expandToggle={false}: no toggle column; the page opens detail rows itself, here for every Blocked row.
const BLOCKED: RowId[] = ROWS.filter((row) => row.status === 'Blocked').map((row) => row.id);

function renderNotes({ row }: { row: DemoRow }) {
  return <em>{row.notes}</em>;
}

function ControlledDetailTable() {
  const theme = useDemoTheme(); // demo theme
  const [expandedIds, setExpandedIds] = useState<RowId[]>(BLOCKED);
  return (
    <BTTable
      columns={COLUMNS}
      rows={ROWS}
      renderDetail={renderNotes}
      expandToggle={false}
      expandedIds={expandedIds}
      onExpandedChange={setExpandedIds}
      pageSize={10}
      className={theme} // demo theme
    />
  );
}
// #endregion

// #region group-headings
// Rows fall into sections, each opened by a full-width heading row. Groups keep the order they first appear in;
// sort and filter act inside each group. Client mode: ctx.rows is every filtered row of the group.
function groupByStatus(row: DemoRow) {
  return row.status;
}

function renderStatusHeading({ groupKey, rows }: GroupHeaderContext<DemoRow>) {
  return `${groupKey} (${rows.length})`;
}

function GroupHeadingsTable() {
  const theme = useDemoTheme(); // demo theme
  return (
    <BTTable
      columns={COLUMNS}
      rows={ROWS}
      groupBy={groupByStatus}
      renderGroupHeader={renderStatusHeading}
      pageSize={10}
      className={theme} // demo theme
    />
  );
}
// #endregion

// #region merged-cells
// mergeRows: adjacent rows with an equal value share one cell; rowHeader renders it as <th scope="row">.
// Runs nest left to right: a Region break also breaks Team. Ignored while the table virtualizes.
type Sale = { id: number; region: string; team: string; month: string; units: number };

const SALES: Sale[] = [
  { id: 1, region: 'North', team: 'Alpha', month: 'Jan', units: 12 },
  { id: 2, region: 'North', team: 'Alpha', month: 'Feb', units: 15 },
  { id: 3, region: 'North', team: 'Beta', month: 'Jan', units: 9 },
  { id: 4, region: 'South', team: 'Beta', month: 'Jan', units: 20 },
  { id: 5, region: 'South', team: 'Beta', month: 'Feb', units: 18 },
  { id: 6, region: 'South', team: 'Gamma', month: 'Jan', units: 7 },
];

const SALE_COLUMNS: Column<Sale>[] = [
  { key: 'region', header: 'Region', width: 110, rowHeader: true, mergeRows: true },
  { key: 'team', header: 'Team', width: 110, mergeRows: true },
  { key: 'month', header: 'Month', width: 90 },
  { key: 'units', header: 'Units', width: 90, align: 'right' },
];

function MergedCellsTable() {
  const theme = useDemoTheme(); // demo theme
  return (
    <BTTable
      columns={SALE_COLUMNS}
      rows={SALES}
      className={theme} // demo theme
    />
  );
}
// #endregion

// #region column-spans
// colSpan: a cell spans that many columns for one row (here a Blocked row's notes cover Status to Created).
function spanBlocked(row: DemoRow) {
  return row.status === 'Blocked' ? 3 : undefined;
}

const SPAN_COLUMNS: Column<DemoRow>[] = COLUMNS.map((column) => {
  if (column.key !== 'status') return column;
  return { ...column, colSpan: spanBlocked, render: ({ row }) => (row.status === 'Blocked' ? `Blocked: ${row.notes}` : row.status) };
});

function ColumnSpansTable() {
  const theme = useDemoTheme(); // demo theme
  return (
    <BTTable
      columns={SPAN_COLUMNS}
      rows={ROWS}
      pageSize={10}
      className={theme} // demo theme
    />
  );
}
// #endregion

export const STRUCTURE: CardGroup = {
  title: 'Header, footer and body structure',
  source,
  cards: [
    { id: 'header-groups', title: 'Grouped headers', when: 'Related columns under one label (headerGroups).', Demo: HeaderGroupsTable },
    { id: 'footer', title: 'Footer row', when: 'Totals or a form under the rows, with spans (footer).', Demo: FooterTable },
    { id: 'controlled-detail', title: 'Detail rows without a toggle', when: 'The page decides which rows show detail (expandToggle={false} + expandedIds).', Demo: ControlledDetailTable },
    { id: 'group-headings', title: 'Group headings', when: 'Sections inside the body, each with a heading row (groupBy + renderGroupHeader).', Demo: GroupHeadingsTable },
    { id: 'merged-cells', title: 'Merged row cells', when: 'A leading cell spanning the rows that share its value, a pivot (mergeRows + rowHeader).', Demo: MergedCellsTable },
    { id: 'column-spans', title: 'Column spans', when: 'One cell of a row covering the next columns (colSpan).', Demo: ColumnSpansTable },
  ],
};
