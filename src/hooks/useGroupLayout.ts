import { type ReactNode, useMemo } from 'react';
import { type GroupKeyFn, type GroupLayout, groupLayout } from '../core/grouping';
import type { GroupHeaderContext } from '../core/types';
import type { RowEntry } from './rowModel';

/** What `useGroupLayout` reads: the rows on screen, the rows the headings cover, and the grouping props. */
export type GroupLayoutInput<R> = {
  entries: readonly RowEntry<R>[];
  /** Rows the heading contexts are drawn from; default `entries`. */
  groupScope?: readonly RowEntry<R>[];
  groupBy?: GroupKeyFn<R>;
  renderGroupHeader?: (ctx: GroupHeaderContext<R>) => ReactNode;
  groupRowClassName?: string;
};

/** The group heading rows of the body: layout, content and extra class. */
export type BodyGrouping<R> = { layout: GroupLayout<R>; render: (ctx: GroupHeaderContext<R>) => ReactNode; className?: string };

/** The group headings of the rows on screen; undefined unless both `groupBy` and `renderGroupHeader` are given. */
export function useGroupLayout<R>({ entries, groupScope, groupBy, renderGroupHeader, groupRowClassName }: GroupLayoutInput<R>): BodyGrouping<R> | undefined {
  const scope = groupScope ?? entries;
  const on = Boolean(renderGroupHeader);
  const layout = useMemo(() => (on && groupBy ? groupLayout(entries, scope, groupBy) : undefined), [on, groupBy, entries, scope]);
  if (!layout || !renderGroupHeader) return undefined;
  return { layout, render: renderGroupHeader, className: groupRowClassName };
}

/** Heading rows in the body: 0 without grouping. */
export function headingCount<R>(grouping: BodyGrouping<R> | undefined): number {
  return grouping ? grouping.layout.headings : 0;
}
