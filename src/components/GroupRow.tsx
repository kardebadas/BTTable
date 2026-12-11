import type { ReactNode } from 'react';
import type { GroupHeaderContext } from '../core/types';
import { cx } from './classNames';

/** Props of `GroupRow`. */
export type GroupRowProps<R> = {
  context: GroupHeaderContext<R>;
  render: (ctx: GroupHeaderContext<R>) => ReactNode;
  className?: string;
  /** `aria-rowindex` of the heading: the index just before its first row. */
  rowIndex: number;
  /** Columns plus the leading toggle and selection columns. */
  colSpan: number;
};

/** A group heading row: one `th` spanning every column. Not a `btt-row`, so never counted, striped or selected. */
export function GroupRow<R>({ context, render, className, rowIndex, colSpan }: GroupRowProps<R>) {
  return (
    <tr className={cx('btt-group-row', className)} aria-rowindex={rowIndex}>
      <th className="btt-group-cell" scope="rowgroup" colSpan={colSpan}>
        {render(context)}
      </th>
    </tr>
  );
}
