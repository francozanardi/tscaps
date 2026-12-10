import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser, type Page } from '@playwright/test';
import { build, type Plugin } from 'vite';

/**
 * A graphic's files read from the project's media, in Chromium: a picture
 * decoded, a clip opened and asked for its frames in and out of order,
 * data read as text and bytes; a file the project lacks, or one that is
 * not the kind it is named as, left out and said.
 */

const STUDIO_SRC = resolve(__dirname, '../../..');
const FIXTURE_ID = 'graphic-asset-loader-fixture';

interface Loaded {
  names: string[];
  messages: string[];
  pictureWidthPx: number;
  settings: string;
  firstByte: number;
  clipDurationSec: number;
  clipColors: string[];
  closedPictureWidthPx: number;
  closedClipRefused: boolean;
}

let browser: Browser;
let page: Page;

beforeAll(async () => {
  browser = await chromium.launch();
  const bundle = await bundleForThePage();
  page = await browser.newPage();
  // WebCodecs, which decodes the clip, needs a secure context: localhost is one.
  await page.route('http://localhost/**', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }));
  await page.goto('http://localhost/');
  await page.addScriptTag({ content: bundle });
}, 120_000);

afterAll(async () => { await browser.close(); });

// Encodes a two-second clip, red for its first second and blue for its second, makes the project's files, and
// reads them back through the loader.
const LOAD = `
(async () => {
  const canvas = new OffscreenCanvas(64, 64);
  const context = canvas.getContext('2d');
  const target = new fixture.BufferTarget();
  const output = new fixture.Output({ format: new fixture.Mp4OutputFormat(), target });
  const source = new fixture.CanvasSource(canvas, { codec: 'avc', bitrate: 500_000 });
  output.addVideoTrack(source);
  await output.start();
  for (let index = 0; index < 20; index += 1) {
    context.fillStyle = index < 10 ? '#ff0000' : '#0000ff';
    context.fillRect(0, 0, 64, 64);
    await source.add(index / 10, 1 / 10);
  }
  await output.finalize();
  const clip = new Blob([target.buffer], { type: 'video/mp4' });

  const pictureCanvas = new OffscreenCanvas(8, 4);
  pictureCanvas.getContext('2d').fillRect(0, 0, 8, 4);
  const files = new Map([
    ['photo-file', await pictureCanvas.convertToBlob({ type: 'image/png' })],
    ['take-file', clip],
    ['settings-file', new Blob(['{"x": 40}'], { type: 'application/json' })],
    ['data-file', new Blob([new Uint8Array([7, 8])])],
  ]);
  const bytes = { load: async (id) => files.get(id) ?? null, store: async () => {}, reassign: async () => {}, delete: async () => {} };
  const loader = new fixture.MediaLibraryGraphicAssetLoader(bytes, new fixture.MediabunnyGraphicClipOpener());
  const opened = await loader.open({
    photo: { mediaId: 'photo-file', kind: 'picture' },
    gone: { mediaId: 'nowhere', kind: 'picture' },
    take: { mediaId: 'take-file', kind: 'clip' },
    notAPicture: { mediaId: 'take-file', kind: 'picture' },
    settings: { mediaId: 'settings-file', kind: 'json' },
    data: { mediaId: 'data-file', kind: 'bytes' },
  });

  const colorOf = (frame) => {
    const reading = new OffscreenCanvas(frame.displayWidth ?? frame.width, frame.displayHeight ?? frame.height);
    const readingContext = reading.getContext('2d');
    readingContext.drawImage(frame, 0, 0);
    frame.close();
    const [red, , blue] = readingContext.getImageData(32, 32, 1, 1).data;
    return red > 200 && blue < 60 ? 'red' : blue > 200 && red < 60 ? 'blue' : 'other';
  };
  const { assets } = opened;
  const clipColors = [];
  for (const sec of [0.25, 1.55, 5, 0.15, 1.05]) clipColors.push(colorOf(await assets.take.clip.frameAt(sec)));
  const loaded = {
    names: Object.keys(assets),
    messages: opened.messages.map((message) => message.level + ': ' + message.text),
    pictureWidthPx: assets.photo.picture.width,
    settings: assets.settings.text,
    firstByte: new Uint8Array(assets.data.bytes)[0],
    clipDurationSec: Math.round(assets.take.clip.durationSec * 10) / 10,
    clipColors,
  };
  opened.close();
  opened.close();
  loaded.closedPictureWidthPx = assets.photo.picture.width;
  loaded.closedClipRefused = await assets.take.clip.frameAt(0.5).then(() => false, () => true);
  return loaded;
})()
`;

describe('a graphic\'s files read from the project\'s media', () => {
  let loaded: Loaded;

  beforeAll(async () => {
    loaded = await page.evaluate(LOAD) as Loaded;
  }, 60_000);

  it('reads each file as the kind it is named, in the order named, leaving out what it cannot read', () => {
    expect(loaded.names).toEqual(['photo', 'take', 'settings', 'data']);
    expect(loaded.pictureWidthPx).toBe(8);
    expect(loaded.settings).toBe('{"x": 40}');
    expect(loaded.firstByte).toBe(7);
  });

  it('says why a file was left out', () => {
    expect(loaded.messages).toHaveLength(2);
    expect(loaded.messages[0]).toBe("warn: The file 'gone' is not in the project, so the graphic was handed none under that name.");
    expect(loaded.messages[1]).toMatch(/^warn: The file 'notAPicture' could not be read as a picture/);
  });

  it('gives a clip\'s frame of each time asked, forward, past its end and back', () => {
    expect(loaded.clipDurationSec).toBe(2);
    expect(loaded.clipColors).toEqual(['red', 'blue', 'blue', 'red', 'blue']);
  });

  it('lets go of what it decoded once closed, however often closed', () => {
    expect(loaded.closedPictureWidthPx).toBe(0);
    expect(loaded.closedClipRefused).toBe(true);
  });
});

function fixturePlugin(): Plugin {
  const fixture = `\0${FIXTURE_ID}`;
  return {
    name: 'graphic-asset-loader-fixture',
    resolveId: (id) => (id === FIXTURE_ID ? fixture : null),
    load: (id) => (id === fixture
      ? `export { MediaLibraryGraphicAssetLoader } from '@core/graphics/infrastructure/MediaLibraryGraphicAssetLoader';
export { MediabunnyGraphicClipOpener } from '@core/graphics/infrastructure/MediabunnyGraphicClipOpener';
export { BufferTarget, CanvasSource, Mp4OutputFormat, Output } from 'mediabunny';`
      : null),
  };
}

async function bundleForThePage(): Promise<string> {
  const result = await build({
    configFile: false,
    logLevel: 'error',
    root: resolve(STUDIO_SRC, '..'),
    plugins: [fixturePlugin()],
    resolve: { alias: { '@core': resolve(STUDIO_SRC, 'core') } },
    build: {
      write: false,
      minify: false,
      rollupOptions: {
        input: FIXTURE_ID,
        preserveEntrySignatures: 'strict',
        output: { format: 'iife', name: 'fixture', entryFileNames: 'fixture.js', inlineDynamicImports: true },
      },
    },
  });
  const output = Array.isArray(result) ? result[0]!.output : 'output' in result ? result.output : [];
  return (output as ReadonlyArray<{ type: string; code?: string }>)
    .filter((chunk) => chunk.type === 'chunk')
    .map((chunk) => chunk.code ?? '')
    .join('\n');
}
