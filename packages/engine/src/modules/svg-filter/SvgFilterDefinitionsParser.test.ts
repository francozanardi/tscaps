import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resolve } from 'node:path';
import { chromium, type Browser, type Page } from '@playwright/test';
import { build, type Plugin } from 'vite';
import { SvgFilter } from '@modules/svg-filter/SvgFilter';
import { SvgFilterScope } from '@modules/svg-filter/SvgFilterScope';

const FIXTURE_ID = 'virtual:svg-filter-parser-fixture';
const FIXTURE_SOURCE = `
  export { SvgFilterDefinitionsParser } from '@modules/svg-filter/SvgFilterDefinitionsParser';
`;

let browser: Browser;
let page: Page;

function fixtureModulePlugin(): Plugin {
  const resolved = `\0${FIXTURE_ID}`;
  return {
    name: 'svg-filter-parser-fixture',
    resolveId: (id) => (id === FIXTURE_ID ? resolved : null),
    load: (id) => (id === resolved ? FIXTURE_SOURCE : null),
  };
}

async function bundleForThePage(): Promise<string> {
  const result = await build({
    configFile: false,
    logLevel: 'error',
    plugins: [fixtureModulePlugin()],
    resolve: { alias: { '@modules': resolve(import.meta.dirname, '..') } },
    build: {
      write: false,
      minify: false,
      rollupOptions: {
        input: FIXTURE_ID,
        preserveEntrySignatures: 'strict',
        output: { format: 'iife', name: 'fixture', entryFileNames: 'fixture.js' },
      },
    },
  });
  const output = Array.isArray(result) ? result[0]!.output : 'output' in result ? result.output : [];
  return (output as ReadonlyArray<{ type: string; code?: string }>)
    .filter((chunk) => chunk.type === 'chunk')
    .map((chunk) => chunk.code ?? '')
    .join('\n');
}

async function parseInBrowser(source: string): Promise<{ ok: true; ids: string[] } | { ok: false; message: string }> {
  return page.evaluate((svg) => {
    const parser = new (window as unknown as {
      fixture: { SvgFilterDefinitionsParser: new () => { parse(s: string): { ids: readonly string[] } } };
    }).fixture.SvgFilterDefinitionsParser();
    try {
      const defs = parser.parse(svg);
      return { ok: true as const, ids: [...defs.ids] };
    } catch (err) {
      return { ok: false as const, message: err instanceof Error ? err.message : String(err) };
    }
  }, source);
}

beforeAll(async () => {
  browser = await chromium.launch();
  const bundle = await bundleForThePage();
  page = await browser.newPage();
  await page.setContent('<!doctype html><html><head></head><body></body></html>');
  await page.addScriptTag({ content: bundle });
}, 120_000);

afterAll(async () => {
  await page?.close();
  await browser?.close();
});

describe('SvgFilterDefinitionsParser', () => {
  it('accepts standard SVG filter primitives and attributes', async () => {
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg">
        <defs>
          <filter id="glow" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB">
            <feMorphology in="SourceAlpha" operator="dilate" radius="2" result="thick"/>
            <feGaussianBlur in="thick" stdDeviation="var(--radius, 0.05)em" result="blur"/>
            <feFlood flood-color="var(--color, #000)" result="tint"/>
            <feComposite in="tint" in2="blur" operator="in" result="colored"/>
            <feMerge>
              <feMergeNode in="colored"/>
              <feMergeNode in="SourceGraphic"/>
            </feMerge>
          </filter>
        </defs>
      </svg>
    `;

    expect(await parseInBrowser(svg)).toEqual({ ok: true, ids: ['glow'] });
  });

  it('rejects scriptable elements, foreignObject, feImage, SMIL, and dangerous attributes', async () => {
    const attacks = [
      `<svg xmlns="http://www.w3.org/2000/svg"><filter id="a"><script>alert(1)</script></filter></svg>`,
      `<svg xmlns="http://www.w3.org/2000/svg"><filter id="b"><foreignObject><img xmlns="http://www.w3.org/1999/xhtml" src="x" onerror="alert(1)"/></foreignObject></filter></svg>`,
      `<svg xmlns="http://www.w3.org/2000/svg"><filter id="c"><feImage href="https://evil.example/a.png"/></filter></svg>`,
      `<svg xmlns="http://www.w3.org/2000/svg"><filter id="d" onload="alert(1)"><feGaussianBlur stdDeviation="2"/></filter></svg>`,
      `<svg xmlns="http://www.w3.org/2000/svg"><filter id="e"><feGaussianBlur stdDeviation="2" onerror="alert(1)"/></filter></svg>`,
      `<svg xmlns="http://www.w3.org/2000/svg"><filter id="f"><feGaussianBlur stdDeviation="2" style="background:url(https://evil.example)"/></filter></svg>`,
      `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><filter id="g"><feGaussianBlur stdDeviation="2" xlink:href="#x"/></filter></svg>`,
      `<svg xmlns="http://www.w3.org/2000/svg"><filter id="h"><feGaussianBlur stdDeviation="2"><animate attributeName="stdDeviation" from="1" to="5"/></feGaussianBlur></filter></svg>`,
    ];

    for (const payload of attacks) {
      const outcome = await parseInBrowser(payload);
      expect(outcome.ok, payload).toBe(false);
    }
  });
});

describe('SvgFilter.materialize', () => {
  it('XML-escapes resolved scope values so variables cannot break out of attributes', () => {
    const filter = new SvgFilter(
      'tint',
      new Map(),
      '<feFlood flood-color="var(--color, #000)"/>',
    );
    const maliciousScope = SvgFilterScope.fromEntries([
      ['--color', '"><img src=x onerror=alert(1)><feFlood x="'],
    ]);

    const rendered = filter.materialize(maliciousScope);
    expect(rendered).not.toContain('<img');
    expect(rendered).toContain('&quot;&gt;&lt;img');
  });
});
