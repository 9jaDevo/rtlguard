import { describe, expect, it } from 'vitest';
import { scanContent } from '../src/index.js';
const only = (ds: ReturnType<typeof scanContent>, id: string) => ds.filter(d => d.ruleId === id);

describe('logical/directional-icon-not-flipped', () => {
  it('flags unflipped directional icons (class and component forms)', () => {
    const tsx = '<button><ArrowLeft className="h-4" /> Back</button><i class="fa fa-chevron-right"></i>';
    expect(only(scanContent('x.tsx', tsx), 'logical/directional-icon-not-flipped')).toHaveLength(2);
  });
  it('passes icons with an rtl flip utility', () => {
    expect(only(scanContent('x.tsx', '<ArrowLeft className="h-4 rtl:-scale-x-100" />'),
      'logical/directional-icon-not-flipped')).toEqual([]);
    expect(only(scanContent('x.tsx', '<span className="icon-home" />'),
      'logical/directional-icon-not-flipped')).toEqual([]);
  });
});
