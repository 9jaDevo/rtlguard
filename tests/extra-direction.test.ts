import { describe, expect, it } from 'vitest';
import { scanContent } from '../src/index.js';
const only = (ds: ReturnType<typeof scanContent>, id: string) => ds.filter(d => d.ruleId === id);

describe('bidi/hardcoded-direction-css', () => {
  it('flags unscoped direction declarations in stylesheets', () => {
    expect(only(scanContent('x.css', '.card{direction:ltr}'),
      'bidi/hardcoded-direction-css')).toHaveLength(1);
    expect(only(scanContent('x.css', 'body{direction:rtl;color:red}'),
      'bidi/hardcoded-direction-css')).toHaveLength(1);
  });
  it('passes dir-scoped rules and other properties', () => {
    expect(only(scanContent('x.css', '[dir="rtl"] .card{direction:rtl}'),
      'bidi/hardcoded-direction-css')).toEqual([]);
    expect(only(scanContent('x.css', '.a{unicode-bidi:isolate}'),
      'bidi/hardcoded-direction-css')).toEqual([]);
  });
  it('flags hardcoded inline direction in markup', () => {
    expect(only(scanContent('x.tsx', "<div style={{ direction: 'ltr' }}>x</div>"),
      'bidi/hardcoded-direction-css')).toHaveLength(1);
  });
});
