import { useState } from 'react';
import { BTTable, type Column, type FooterCell, type HeaderGroup, type RowId } from '../../src';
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

export const STRUCTURE: CardGroup = {
  title: 'Header and footer',
  source,
  cards: [
    { id: 'header-groups', title: 'Grouped headers', when: 'Related columns under one label (headerGroups).', Demo: HeaderGroupsTable },
    { id: 'footer', title: 'Footer row', when: 'Totals or a form under the rows, with spans (footer).', Demo: FooterTable },
    { id: 'controlled-detail', title: 'Detail rows without a toggle', when: 'The page decides which rows show detail (expandToggle={false} + expandedIds).', Demo: ControlledDetailTable },
  ],
};
