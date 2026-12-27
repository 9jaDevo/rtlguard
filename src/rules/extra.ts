import type { Diagnostic, RuleCategory, RuleId, Severity } from '../types.js';

function diag(ruleId: RuleId, category: RuleCategory, severity: Severity,
  file: string, content: string, index: number, message: string, suggestion: string): Diagnostic {
  const before = content.slice(0, index);
  const lines = before.split(/\r?\n/);
  const line = lines.length;
  const column = (lines[line - 1] ?? '').length + 1;
  const snippet = (content.split(/\r?\n/)[line - 1] ?? '').trim();
  return { ruleId, category, severity, file, line, column, message, snippet, suggestion };
}
function maskCssComments(content: string): string {
  return content.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\r\n]/g, ' '));
}

const SHORTHAND_PROPS = ['margin', 'padding', 'inset', 'border-width', 'border-style',
  'border-color', 'scroll-margin', 'scroll-padding'];

/**
 * Four-value box shorthands (`margin: 0 8px 0 16px`) encode physical
 * right/left, so they do not flip in RTL. Symmetric shorthands
 * (`margin: 0 16px`, or equal right/left) are fine and not reported.
 * Values using var()/calc() are skipped (cannot judge statically).
 */
export function checkPhysicalShorthand(
  filePath: string, content: string, severity: Severity,
): Diagnostic[] {
  const masked = maskCssComments(content);
  const diagnostics: Diagnostic[] = [];
  const re = new RegExp(`(^|[\\s{;])(${SHORTHAND_PROPS.join('|')}|border-radius)\\s*:\\s*([^;{}]+)`, 'gim');
  let m: RegExpExecArray | null;
  while ((m = re.exec(masked)) !== null) {
    const prop = (m[2] ?? '').toLowerCase();
    const rawValue = (m[3] ?? '').replace(/!important\s*$/i, '').trim();
    if (rawValue.includes('(') || rawValue.includes('/')) continue;
    const values = rawValue.split(/\s+/);
    if (values.length !== 4) continue;
    const asymmetric = prop === 'border-radius'
      ? values[0] !== values[1] || values[3] !== values[2]
      : values[1] !== values[3];
    if (!asymmetric) continue;
    const index = m.index + (m[1] ?? '').length;
    diagnostics.push(diag('logical/css-physical-shorthand', 'logical', severity,
      filePath, content, index,
      `Asymmetric four-value shorthand "${prop}: ${rawValue}" encodes physical left/right and will not flip in RTL.`,
      prop === 'border-radius'
        ? 'Use logical corner properties (border-start-start-radius, border-start-end-radius, …).'
        : `Split into logical properties (e.g. ${prop}-block / ${prop}-inline-start / ${prop}-inline-end).`));
  }
  return diagnostics;
}

const POSITION_PROPS = ['background-position', 'background-position-x', 'transform-origin',
  'object-position', 'perspective-origin'];

/**
 * `background-position: left center`, `transform-origin: right` and
 * friends pin content to a physical side; in RTL the visual anchor should
 * usually mirror. Logical equivalents exist for background positioning
 * (background-position-inline-start); origins need a [dir] override or a
 * CSS variable flipped under [dir="rtl"].
 */
export function checkPositionKeywords(
  filePath: string, content: string, severity: Severity,
): Diagnostic[] {
  const masked = maskCssComments(content);
  const diagnostics: Diagnostic[] = [];
  const re = new RegExp(`(^|[\\s{;])(${POSITION_PROPS.join('|')})\\s*:\\s*([^;{}]+)`, 'gim');
  let m: RegExpExecArray | null;
  while ((m = re.exec(masked)) !== null) {
    const prop = (m[2] ?? '').toLowerCase();
    const value = (m[3] ?? '').trim();
    const keyword = /\b(left|right)\b/i.exec(value)?.[1]?.toLowerCase();
    if (!keyword) continue;
    const index = m.index + (m[1] ?? '').length;
    diagnostics.push(diag('logical/css-position-keywords', 'logical', severity,
      filePath, content, index,
      `"${prop}: ${value}" anchors to the physical ${keyword} side and will not mirror in RTL.`,
      prop.startsWith('background-position')
        ? 'Use background-position-inline-start / -inline-end, or flip the value under [dir="rtl"].'
        : `Flip ${prop} under [dir="rtl"] (or drive it from a CSS variable that flips).`));
  }
  return diagnostics;
}

const RTL_LANGS = new Set(['ar', 'he', 'fa', 'ur', 'ps', 'ku', 'dv', 'yi']);

/**
 * An explicit `lang`/`dir` pair that disagrees (`lang="ar" dir="ltr"`, or
 * `lang="en" dir="rtl"` on a container) breaks shaping, punctuation and
 * screen-reader pronunciation. Only explicit mismatches are reported —
 * inherited direction is left alone.
 */
export function checkLangDirMismatch(
  filePath: string, content: string, severity: Severity,
): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const tagRe = /<(html|body|main|div|section|article|span|p)\b([^>]*)>/gi;
  let m: RegExpExecArray | null;
  while ((m = tagRe.exec(content)) !== null) {
    const attrs = m[2] ?? '';
    const lang = /\blang\s*=\s*["']([A-Za-z-]+)["']/.exec(attrs)?.[1]?.toLowerCase();
    const dir = /\bdir\s*=\s*["'](rtl|ltr)["']/.exec(attrs)?.[1]?.toLowerCase();
    if (!lang || !dir) continue;
    const primary = lang.split('-')[0] ?? lang;
    const langIsRtl = RTL_LANGS.has(primary);
    if ((langIsRtl && dir === 'ltr') || (!langIsRtl && dir === 'rtl' && m[1]?.toLowerCase() === 'html')) {
      diagnostics.push(diag('bidi/lang-dir-mismatch', 'bidi', severity,
        filePath, content, m.index,
        `<${m[1]}> declares lang="${lang}" with dir="${dir}", which disagree.`,
        langIsRtl ? `Use dir="rtl" for lang="${lang}" content.`
          : 'Bind dir to the active locale instead of hardcoding dir="rtl" for an LTR language.'));
    }
  }
  return diagnostics;
}
