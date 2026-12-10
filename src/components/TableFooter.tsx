import type { FooterCell } from '../core/types';
import { cx } from './classNames';

type TableFooterProps = {
  cells: readonly FooterCell[] | undefined;
  /** Leading toggle and selection columns, each given an empty cell. */
  leading: number;
  /** 1-based ARIA row index of the footer row. */
  rowIndex: number;
  className?: string;
};

/** The static footer row: empty lead cells, then the given cells keyed by position. Nothing without cells. */
export function TableFooter({ cells, leading, rowIndex, className }: TableFooterProps) {
  if (!cells?.length) return null;
  return (
    <tfoot className={cx('btt-tfoot', className)}>
      <tr className="btt-footer-row" aria-rowindex={rowIndex}>
        {Array.from({ length: leading }, (_, index) => <td key={`lead-${index}`} className="btt-cell btt-footer-lead" />)}
        {cells.map((cell, index) => (
          <td key={index} className={cx('btt-cell', 'btt-footer-cell', cell.className)} colSpan={cell.colSpan}>
            {cell.content}
          </td>
        ))}
      </tr>
    </tfoot>
  );
}
