import { describe, expect, it } from 'vitest';
import { scanContent } from '../src/index.js';
const only = (ds: ReturnType<typeof scanContent>, id: string) => ds.filter(d => d.ruleId === id);

describe('i18n/hardcoded-locale-format', () => {
  it('flags hardcoded English Intl/toLocale formatting in markup and scripts', () => {
    const tsx = "const s = new Intl.DateTimeFormat('en-US').format(d); const t = n.toLocaleString('en');";
    expect(only(scanContent('x.tsx', tsx), 'i18n/hardcoded-locale-format')).toHaveLength(2);
    expect(only(scanContent('x.ts', "new Intl.NumberFormat('en-GB')"),
      'i18n/hardcoded-locale-format')).toHaveLength(1);
  });
  it('passes dynamic and Arabic locales', () => {
    const ok = "new Intl.DateTimeFormat(locale); d.toLocaleDateString('ar-EG'); n.toLocaleString();";
    expect(only(scanContent('x.tsx', ok), 'i18n/hardcoded-locale-format')).toEqual([]);
  });
});
