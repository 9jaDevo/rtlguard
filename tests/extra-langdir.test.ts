import { describe, expect, it } from 'vitest';
import { scanContent } from '../src/index.js';
const only = (ds: ReturnType<typeof scanContent>, id: string) => ds.filter(d => d.ruleId === id);

describe('bidi/lang-dir-mismatch', () => {
  it('flags explicit lang/dir disagreement', () => {
    expect(only(scanContent('x.html', '<html lang="ar" dir="ltr"><body></body></html>'),
      'bidi/lang-dir-mismatch')).toHaveLength(1);
    expect(only(scanContent('x.html', '<html lang="en" dir="rtl"></html>'),
      'bidi/lang-dir-mismatch')).toHaveLength(1);
    expect(only(scanContent('x.tsx', '<div lang="he" dir="ltr">שלום</div>'),
      'bidi/lang-dir-mismatch')).toHaveLength(1);
  });
  it('passes agreeing pairs and inherited direction', () => {
    expect(only(scanContent('x.html', '<html lang="ar-EG" dir="rtl"></html>'),
      'bidi/lang-dir-mismatch')).toEqual([]);
    expect(only(scanContent('x.tsx', '<div lang="ar">مرحبا</div>'),
      'bidi/lang-dir-mismatch')).toEqual([]);
    // LTR quote inside an RTL page is legitimate
    expect(only(scanContent('x.tsx', '<div lang="en" dir="rtl">quote</div>'),
      'bidi/lang-dir-mismatch')).toEqual([]);
  });
});
