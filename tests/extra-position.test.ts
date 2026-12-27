import { describe, expect, it } from 'vitest';
import { scanContent } from '../src/index.js';
const only = (ds: ReturnType<typeof scanContent>, id: string) => ds.filter(d => d.ruleId === id);

describe('logical/css-position-keywords', () => {
  it('flags left/right in position and origin properties', () => {
    const css = '.a{background-position:left center} .b{transform-origin:right top} .c{object-position:100% 50%}';
    const ds = only(scanContent('x.css', css), 'logical/css-position-keywords');
    expect(ds).toHaveLength(2);
    expect(ds[0]?.suggestion).toContain('background-position-inline');
  });
  it('passes center/percentage values', () => {
    expect(only(scanContent('x.css', '.a{background-position:center}'),
      'logical/css-position-keywords')).toEqual([]);
  });
});
