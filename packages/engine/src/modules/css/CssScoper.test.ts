import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser } from '@playwright/test';
import { CssScoper } from '@modules/css/CssScoper';

describe('CssScoper', () => {
  const scoper = new CssScoper();

  it('drops @import statements while scoping regular rules and conditional blocks', () => {
    const css = [
      '@import url("https://evil.example/theme.css");',
      '@import "https://evil.example/other.css";',
      '.word { color: red; }',
      '@media (min-width: 1px) { .line { opacity: 1; } }',
    ].join('\n');

    const scoped = scoper.scope(css, '.host');

    expect(scoped).not.toContain('@import');
    expect(scoped).not.toContain('evil.example');
    expect(scoped).toContain('.host .word');
    expect(scoped).toContain('.host .line');
  });

  it('drops a trailing unterminated @import statement', () => {
    const scoped = scoper.scope('.word { color: blue; }\n@import "https://evil.example/x.css"', '.host');
    expect(scoped).not.toContain('@import');
    expect(scoped).toContain('.host .word');
  });
});

/**
 * Whether a scoped rule reaches an element is the browser's call, not
 * ours: the scoped CSS is rendered next to elements inside and outside
 * the scope, and the computed colour says which ones it reached.
 */
describe('CssScoper, as a browser applies the result', () => {
  const REACHED = 'rgb(255, 0, 0)';
  const DOCUMENT = `
    <div class="before"></div>
    <div class="host"><span class="word"></span><span class="next-word"></span></div>
    <div class="after"></div>
    <p class="after-paragraph"></p>
    <div class="transitioning" style="transition: color 100s linear"></div>
  `;
  let browser: Browser;

  beforeAll(async () => { browser = await chromium.launch(); }, 60_000);
  afterAll(async () => { await browser?.close(); });

  async function colours(css: string): Promise<Record<string, string>> {
    const page = await browser.newPage();
    try {
      await page.setContent(`<style>${new CssScoper().scope(css, '.host')}</style>${DOCUMENT}`);
      return await page.evaluate(() => Object.fromEntries(
        ['before', 'word', 'next-word', 'after', 'after-paragraph', 'transitioning'].map((name) => [
          name,
          getComputedStyle(document.querySelector(`.${name}`)!).color,
        ]),
      ));
    } finally {
      await page.close();
    }
  }

  it('keeps a selector starting with a sibling combinator off the elements beside the scope', async () => {
    const result = await colours([
      `~ * { color: ${REACHED}; }`,
      `+ div { color: ${REACHED}; }`,
      `/* note */ ~ p { color: ${REACHED}; }`,
      `@media (min-width: 1px) { ~ .after { color: ${REACHED}; } }`,
    ].join('\n'));

    expect(result.after).not.toBe(REACHED);
    expect(result['after-paragraph']).not.toBe(REACHED);
    expect(result.before).not.toBe(REACHED);
  });

  it('still applies the other selectors of a list that held one starting with a sibling combinator', async () => {
    const result = await colours(`.word, ~ .after { color: ${REACHED}; }`);

    expect(result.word).toBe(REACHED);
    expect(result.after).not.toBe(REACHED);
  });

  it('still applies sibling combinators between elements inside the scope', async () => {
    const result = await colours(`.word ~ .next-word { color: ${REACHED}; }`);

    expect(result['next-word']).toBe(REACHED);
  });

  // A starting style shows only on an element that transitions, so the
  // element outside the scope carries a transition of its own.
  it('keeps the rules inside @starting-style within the scope', async () => {
    const result = await colours(`@starting-style { .transitioning { color: ${REACHED}; } }`);

    expect(result.transitioning).not.toBe(REACHED);
  });
});
