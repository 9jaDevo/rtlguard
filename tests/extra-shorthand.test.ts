import { describe, expect, it } from 'vitest';
import { scanContent } from '../src/index.js';
const only = (ds: ReturnType<typeof scanContent>, id: string) => ds.filter(d => d.ruleId === id);

describe('logical/css-physical-shorthand', () => {
  it('flags asymmetric margin/padding/inset and border-radius', () => {
    const css = '.a{margin:0 8px 0 16px} .b{padding:1px 2px 3px 4px} .c{border-radius:8px 0 0 8px}';
    expect(only(scanContent('x.css', css), 'logical/css-physical-shorthand')).toHaveLength(3);
  });
  it('passes symmetric shorthands, var()/calc() and comments', () => {
    const css = '.a{margin:0 16px} .b{margin:0 8px 0 8px} .c{margin:0 var(--x) 0 4px} /* margin:0 1px 0 2px */';
    expect(only(scanContent('x.css', css), 'logical/css-physical-shorthand')).toEqual([]);
  });
  it('can be turned off in config', () => {
    const ds = scanContent('x.css', '.a{inset:0 1px 0 2px}',
      { rules: { 'logical/css-physical-shorthand': 'off' } });
    expect(only(ds, 'logical/css-physical-shorthand')).toEqual([]);
  });
});
