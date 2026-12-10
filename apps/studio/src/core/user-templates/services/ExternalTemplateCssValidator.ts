import { TemplateCssRefusedError } from '@core/user-templates/domain/TemplateCssRefusedError';

// Fragment references (`#id`), bounded inline `data:`, built-in `asset:`
// tokens, and single-slash same-origin paths (`/app/assets/...`) never
// reach third-party origins. A slash followed by another slash or by a
// backslash is excluded: URL parsers read both as the start of a host.
const SAFE_LOCAL_URL = /^(#|data:|asset:|\/(?![/\\]))/i;
const URL_FUNCTION = /\burl\(/gi;
const URL_TAKING_FUNCTION = /\b(image-set|src)\(/gi;
const IMPORT_RULE = /@import\b/i;
// A custom property can hold a quoted address that only becomes an image
// once `var()` drops it into `image-set()`, out of reach of a text check.
const CUSTOM_PROPERTY_REFERENCE = /\bvar\(/i;
// CSS escapes: a hex code point with one optional trailing whitespace, an
// escaped newline (a line continuation inside a string), or any other
// escaped character standing for itself.
const CSS_ESCAPE = /\\(?:([0-9a-fA-F]{1,6})[ \t\n\r\f]?|(\r\n|[\n\r\f])|([\s\S]))/g;
// WHATWG URL parsing removes these anywhere in the input.
const URL_IGNORED_CHARACTERS = /[\t\n\r]/g;
// WHATWG URL parsing trims C0 controls and spaces (up to U+0020) from both ends.
const HIGHEST_TRIMMED_CODE_UNIT = 0x20;
const MAX_INLINE_DATA_CHARS = 400_000;
const MAX_CODE_POINT = 0x10ffff;
const REPLACEMENT_CHARACTER = String.fromCodePoint(0xfffd);

/**
 * Guards CSS arriving from an external template (an imported file or a
 * shared link) against loading remote stylesheets or reaching third-party
 * hosts when it is rendered in the browser.
 *
 * Checks run on the CSS as a browser reads it: comments are removed only
 * outside strings, and CSS escapes are decoded before any pattern is
 * matched, so `u\72l(…)` and `"/\\host"` are read as `url(…)` and `//host`.
 * Only resource references are checked: properties, selectors and string
 * contents such as `content: "https://…"` are left alone, so CSS that loads
 * nothing from outside is never refused.
 */
export class ExternalTemplateCssValidator {
  /**
   * Throws `TemplateCssRefusedError` if `css` contains `@import`, references
   * an external resource, or hands `image-set()` or `src()` an address
   * through `var()`, which this check cannot follow.
   */
  assertSafe(css: string): void {
    const code = this.decodeEscapes(this.stripComments(css));

    if (IMPORT_RULE.test(code)) {
      throw new TemplateCssRefusedError('Template CSS must not contain @import rules.');
    }
    for (const match of code.matchAll(URL_FUNCTION)) {
      this.assertSafeTarget(this.urlTargetAt(code, match.index + match[0].length));
    }
    for (const match of code.matchAll(URL_TAKING_FUNCTION)) {
      const args = this.argumentsAt(code, match.index + match[0].length);
      if (CUSTOM_PROPERTY_REFERENCE.test(args)) {
        throw new TemplateCssRefusedError(`Template CSS ${match[1]}() must not take its address from var().`);
      }
      for (const literal of this.quotedLiteralsIn(args)) {
        this.assertSafeTarget(literal);
      }
    }
  }

  private assertSafeTarget(rawTarget: string): void {
    const target = this.normaliseUrl(rawTarget);
    if (!SAFE_LOCAL_URL.test(target)) {
      throw new TemplateCssRefusedError(`Template CSS url("${target.slice(0, 60)}") points to an external origin.`);
    }
    if (target.toLowerCase().startsWith('data:') && target.length > MAX_INLINE_DATA_CHARS) {
      throw new TemplateCssRefusedError(`Template CSS inline data: URL exceeds ${MAX_INLINE_DATA_CHARS} characters.`);
    }
  }

  /**
   * Removes comments, leaving strings whole. A `/*` inside a string is
   * text, not a comment, so it cannot hide the rules that follow it.
   */
  private stripComments(css: string): string {
    let code = '';
    let i = 0;
    while (i < css.length) {
      const ch = css[i]!;
      if (ch === '/' && css[i + 1] === '*') {
        const close = css.indexOf('*/', i + 2);
        i = close === -1 ? css.length : close + 2;
        code += ' ';
        continue;
      }
      if (ch === '"' || ch === "'") {
        const end = this.stringEnd(css, i);
        code += css.slice(i, end);
        i = end;
        continue;
      }
      if (ch === '\\' && i + 1 < css.length) {
        code += css.slice(i, i + 2);
        i += 2;
        continue;
      }
      code += ch;
      i++;
    }
    return code;
  }

  /**
   * Index just past the string literal that opens at `start`. A literal
   * that never closes runs to the first unescaped newline or to the end.
   */
  private stringEnd(css: string, start: number): number {
    const quote = css[start]!;
    let i = start + 1;
    while (i < css.length) {
      const ch = css[i]!;
      if (ch === '\\') { i += 2; continue; }
      if (ch === quote) return i + 1;
      // An unescaped newline ends a string in CSS (a bad-string token).
      if (ch === '\n' || ch === '\r' || ch === '\f') return i;
      i++;
    }
    return css.length;
  }

  private decodeEscapes(text: string): string {
    return text.replace(CSS_ESCAPE, (_match, hex: string | undefined, newline: string | undefined, literal: string | undefined) => {
      if (hex !== undefined) return this.codePointToString(parseInt(hex, 16));
      if (newline !== undefined) return '';
      return literal ?? '';
    });
  }

  private codePointToString(codePoint: number): string {
    const isSurrogate = codePoint >= 0xd800 && codePoint <= 0xdfff;
    if (codePoint === 0 || isSurrogate || codePoint > MAX_CODE_POINT) return REPLACEMENT_CHARACTER;
    return String.fromCodePoint(codePoint);
  }

  /**
   * What `url(` resolves to, read from just after the parenthesis. Only
   * the start of the target decides whether it is safe, so a target cut
   * short by a quote or parenthesis it contained is still judged right.
   */
  private urlTargetAt(code: string, start: number): string {
    let i = start;
    while (i < code.length && /\s/.test(code[i]!)) i++;
    const quote = code[i];
    if (quote === '"' || quote === "'") {
      const close = code.indexOf(quote, i + 1);
      return code.slice(i + 1, close === -1 ? code.length : close);
    }
    const close = code.indexOf(')', i);
    return code.slice(i, close === -1 ? code.length : close);
  }

  /** The text between the parenthesis just before `start` and the one that closes it. */
  private argumentsAt(code: string, start: number): string {
    let depth = 1;
    let i = start;
    while (i < code.length) {
      const ch = code[i]!;
      if (ch === '(') depth++;
      if (ch === ')') {
        depth--;
        if (depth === 0) return code.slice(start, i);
      }
      i++;
    }
    return code.slice(start);
  }

  private quotedLiteralsIn(text: string): string[] {
    return Array.from(text.matchAll(/(['"])(.*?)\1/g), (match) => match[2] ?? '');
  }

  private normaliseUrl(value: string): string {
    const withoutIgnored = value.replace(URL_IGNORED_CHARACTERS, '');
    let start = 0;
    let end = withoutIgnored.length;
    while (start < end && withoutIgnored.charCodeAt(start) <= HIGHEST_TRIMMED_CODE_UNIT) start++;
    while (end > start && withoutIgnored.charCodeAt(end - 1) <= HIGHEST_TRIMMED_CODE_UNIT) end--;
    return withoutIgnored.slice(start, end);
  }
}
