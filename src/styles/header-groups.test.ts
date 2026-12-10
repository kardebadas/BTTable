/** @vitest-environment node */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const table = readFileSync(new URL('./table.css', import.meta.url), 'utf8');

it('keeps layout qualifiers at zero specificity in the plain and grouped last-cell divider rule', () => {
  const rule = table.match(/([^{}]+)\{\s*box-shadow:\s*none;\s*\}/);
  expect(rule).not.toBeNull();
  expect(rule?.[1].trim().split(/,\s*/)).toEqual([
    ':where(.btt-thead:not(.btt-thead--grouped)) .btt-th:last-child',
    ':where(.btt-thead--grouped) .btt-th--last',
  ]);
});
