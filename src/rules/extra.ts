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

const DIRECTIONAL_ICON_RE =
  /\b(?:arrow|chevron|caret|angle|long-arrow|move|corner)-(?:left|right)\b|\b(?:Arrow|Chevron|Caret|Move)(?:Left|Right)\b/g;

/**
 * Directional icons (back arrows, chevrons) must mirror in RTL — a
 * "back" arrow pointing left in LTR points right in RTL. Flags icon
 * class/component names with no rtl: flip utility nearby in the same
 * class string / tag.
 */
export function checkDirectionalIcons(
  filePath: string, content: string, severity: Severity,
): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  let m: RegExpExecArray | null;
  DIRECTIONAL_ICON_RE.lastIndex = 0;
  while ((m = DIRECTIONAL_ICON_RE.exec(content)) !== null) {
    // Look at the surrounding tag (or quoted string) for an RTL flip.
    const lt = content.lastIndexOf('<', m.index);
    const gt = content.indexOf('>', m.index);
    let around: string;
    if (lt !== -1 && gt !== -1 && !content.slice(lt, m.index).includes('>')) {
      around = content.slice(lt, gt + 1);
    } else {
      const qStart = Math.max(content.lastIndexOf('"', m.index),
        content.lastIndexOf("'", m.index), content.lastIndexOf('`', m.index));
      const ends = [content.indexOf('"', m.index), content.indexOf("'", m.index),
        content.indexOf('`', m.index)].filter((i) => i !== -1);
      around = content.slice(Math.max(0, qStart), ends.length ? Math.min(...ends) : content.length);
    }
    if (/rtl:|scale-x-\[-1\]|-scale-x|dir=/.test(around)) continue;
    diagnostics.push(diag('logical/directional-icon-not-flipped', 'logical', severity,
      filePath, content, m.index,
      `Directional icon "${m[0]}" has no RTL flip; it will point the wrong way in RTL layouts.`,
      'Add an RTL mirror such as `rtl:-scale-x-100` (Tailwind) or `[dir="rtl"] & { transform: scaleX(-1) }`.'));
  }
  return diagnostics;
}

/**
 * Hardcoded English locales in Intl / toLocale* formatting
 * (`new Intl.DateTimeFormat('en-US')`, `date.toLocaleDateString('en')`)
 * render Latin digits and Gregorian month names inside Arabic UIs.
 * Pass the active locale (or `undefined` for the runtime default).
 */
export function checkHardcodedLocaleFormat(
  filePath: string, content: string, severity: Severity,
): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const re = /(?:Intl\.(?:DateTimeFormat|NumberFormat|ListFormat|RelativeTimeFormat|PluralRules|Collator)|\.toLocale(?:Date|Time)?String)\s*\(\s*['"`](en(?:-[A-Za-z]{2,4})?)['"`]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(content)) !== null) {
    diagnostics.push(diag('i18n/hardcoded-locale-format', 'i18n', severity,
      filePath, content, m.index,
      `Hardcoded locale "${m[1]}" in formatting call; Arabic users will see English formatting.`,
      'Pass the active locale variable (e.g. `locale` from your i18n context) instead of a literal.'));
  }
  return diagnostics;
}

/**
 * `direction: ltr|rtl` in a stylesheet hardcodes paragraph direction for
 * every locale. Legitimate only inside a [dir="…"] / :dir(…) scoped rule
 * (or for inherently-LTR content such as code, which should be scoped
 * and commented). Inline `direction: 'ltr'` styles are flagged too.
 */
export function checkHardcodedDirectionCss(
  filePath: string, content: string, severity: Severity, isStylesheet: boolean,
): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  if (!isStylesheet) {
    const inlineRe = /\bdirection\s*:\s*['"](ltr|rtl)['"]/g;
    let m: RegExpExecArray | null;
    while ((m = inlineRe.exec(content)) !== null) {
      diagnostics.push(diag('bidi/hardcoded-direction-css', 'bidi', severity,
        filePath, content, m.index,
        `Hardcoded inline direction: '${m[1]}' applies to every locale.`,
        'Derive direction from the active locale, or use dir="auto" for user content.'));
    }
    return diagnostics;
  }
  const masked = maskCssComments(content);
  const blockRe = /([^{}]+)\{([^{}]*?)\}/g;
  let block: RegExpExecArray | null;
  while ((block = blockRe.exec(masked)) !== null) {
    const selector = block[1] ?? '';
    const body = block[2] ?? '';
    if (/\[dir\s*=|:dir\(/i.test(selector)) continue;
    const decl = /\bdirection\s*:\s*(ltr|rtl)\b/i.exec(body);
    if (!decl) continue;
    const bodyStart = block.index + (block[0].indexOf(body));
    diagnostics.push(diag('bidi/hardcoded-direction-css', 'bidi', severity,
      filePath, content, bodyStart + decl.index,
      `"direction: ${decl[1]?.toLowerCase()}" in "${selector.trim().slice(0, 60)}" hardcodes direction for every locale.`,
      'Scope it under [dir="rtl"]/[dir="ltr"], or set direction from the locale at the root only.'));
  }
  return diagnostics;
}
