import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { CodecPolicy, MediaBunnyTranscodeCoordinator, MediaBunnyTranscodeRequest } from '@tscaps/engine/advanced';
import { chromium, type Browser } from '@playwright/test';
import { build, type Plugin } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { EncodedFileOutputStrategy } from '@core/_shared/domain/EncodedFileOutputStrategy';
import type { EncodedFileOutputStrategyFactory } from '@core/_shared/domain/EncodedFileOutputStrategyFactory';
import { SourceEditLists } from '@core/videos/domain/SourceEditLists';
import type { SourceEditListReader } from '@core/videos/domain/SourceEditListReader';
import type { SoftwareHevcDecoder } from '@core/videos/domain/SoftwareHevcDecoder';
import { VideoConversionFailedError } from '@core/videos/domain/errors/VideoConversionFailedError';
import { ReencodingVideoConverter } from '@core/videos/infrastructure/mediabunny/ReencodingVideoConverter';

/**
 * A conversion can take minutes and most of a tab's memory. The first
 * promise covered here: it stops when its signal aborts, says so as a
 * stop and not as a failure, and leaves nothing of the partial output
 * behind.
 *
 * The second: the result plays the way the source's edit list says,
 * asked of a real browser decoding the result. The fixture holds six
 * seconds of video, one colour a second (red, green, blue, yellow,
 * magenta, cyan), whose edit list plays 0–1.5 s, 2.5–4.5 s and 5–6 s of
 * it, with 4.5 s of sound. Read without the list, as mediabunny reads
 * it, the picture runs six seconds and is green at 1.6 s.
 */

/** A transcode that runs until it is aborted or told to fail, as the engine's coordinator does. */
class HeldTranscode {
  request: MediaBunnyTranscodeRequest | null = null;
  private failWith: ((cause: Error) => void) | null = null;

  execute(request: MediaBunnyTranscodeRequest): Promise<never> {
    this.request = request;
    return new Promise<never>((_resolve, reject) => {
      this.failWith = reject;
      request.signal?.addEventListener('abort', () => {
        reject(new DOMException('The transcode was aborted.', 'AbortError'));
      }, { once: true });
    });
  }

  fail(cause: Error): void {
    this.failWith?.(cause);
  }
}

class DisposableOutput implements EncodedFileOutputStrategy {
  disposed = false;

  async open(): Promise<WritableStream> {
    return new WritableStream();
  }

  async collect(): Promise<Blob> {
    return new Blob(['converted']);
  }

  dispose(): void {
    this.disposed = true;
  }
}

/** Lets queued work run until `condition` holds; fails when it never does. */
async function until(condition: () => boolean): Promise<void> {
  for (let tick = 0; tick < 200; tick++) {
    if (condition()) return;
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  throw new Error('The awaited condition never held');
}

describe('ReencodingVideoConverter', () => {
  const substitute = <T>(stub: object): T => stub as T;
  const source = new File(['hevc'], 'IMG_0042.MOV', { type: 'video/quicktime' });

  function converterOver(transcode: HeldTranscode, output: DisposableOutput): ReencodingVideoConverter {
    return new ReencodingVideoConverter(
      substitute<SoftwareHevcDecoder>({ install: async () => undefined }),
      substitute<MediaBunnyTranscodeCoordinator>({ execute: (request: MediaBunnyTranscodeRequest) => transcode.execute(request) }),
      substitute<CodecPolicy>({}),
      substitute<EncodedFileOutputStrategyFactory>({ create: () => output }),
      substitute<SourceEditListReader>({ read: async () => new SourceEditLists(null, null) }),
    );
  }

  it('stops when its signal aborts, rejecting with the stop rather than a failure, and drops the partial output', async () => {
    const transcode = new HeldTranscode();
    const output = new DisposableOutput();
    const stop = new AbortController();

    const converting = converterOver(transcode, output).convert(source, 'unreadable-codec', () => undefined, stop.signal);
    await until(() => transcode.request !== null);
    stop.abort();

    await expect(converting).rejects.toMatchObject({ name: 'AbortError' });
    expect(transcode.request?.signal).toBe(stop.signal);
    expect(output.disposed).toBe(true);
  });

  it('does not start a transcode once its signal has aborted', async () => {
    const transcode = new HeldTranscode();
    const stop = new AbortController();
    stop.abort();

    await expect(converterOver(transcode, new DisposableOutput()).convert(source, 'unreadable-codec', () => undefined, stop.signal))
      .rejects.toMatchObject({ name: 'AbortError' });
    expect(transcode.request).toBeNull();
  });

  it('fails as a conversion when the transcode fails on its own', async () => {
    const transcode = new HeldTranscode();
    const output = new DisposableOutput();

    const converting = converterOver(transcode, output).convert(source, 'unreadable-codec', () => undefined, new AbortController().signal);
    await until(() => transcode.request !== null);
    transcode.fail(new Error('decoder gave up'));

    await expect(converting).rejects.toBeInstanceOf(VideoConversionFailedError);
    expect(output.disposed).toBe(true);
  });
});

const STUDIO = resolve(import.meta.dirname, '../../../../..');
const PAGE_FIXTURE_ID = 'virtual:reencoding-video-converter-fixture';
const PAGE_FIXTURE_SOURCE = `
  import { AnyOriginCssResourceUrlPolicy, BrowserCssResourceEmbedder, GraphemeWordSplitter, MediaBunnyRenderers } from '@tscaps/engine';
  import { DefaultCodecPolicy } from '@tscaps/engine/advanced';
  import { ALL_FORMATS, BlobSource, Input, VideoSampleSink } from 'mediabunny';
  import { MemoryEncodedFileOutputStrategy } from '@core/_shared/infrastructure/MemoryEncodedFileOutputStrategy';
  import { ConvertedOriginalCodecPolicy } from '@core/videos/infrastructure/mediabunny/ConvertedOriginalCodecPolicy';
  import { ReencodingVideoConverter } from '@core/videos/infrastructure/mediabunny/ReencodingVideoConverter';
  import { Mp4SourceEditListReader } from '@core/videos/infrastructure/Mp4SourceEditListReader';

  export async function convertAndRead(base64, seconds) {
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    const renderers = new MediaBunnyRenderers({
      cssResourceEmbedder: new BrowserCssResourceEmbedder(new AnyOriginCssResourceUrlPolicy()),
      wordSplitter: new GraphemeWordSplitter(),
    });
    const converter = new ReencodingVideoConverter(
      { install: async () => { throw new Error('no software decoder for an H.264 source'); } },
      renderers.parts.transcodeCoordinator,
      new ConvertedOriginalCodecPolicy(new DefaultCodecPolicy()),
      { create: () => new MemoryEncodedFileOutputStrategy() },
      new Mp4SourceEditListReader(),
    );
    const source = new File([bytes], 'trimmed.mp4', { type: 'video/mp4' });
    const converted = await converter.convert(source, 'edit-list', () => undefined, new AbortController().signal);
    const input = new Input({ source: new BlobSource(converted), formats: ALL_FORMATS });
    const video = await input.getPrimaryVideoTrack();
    const audio = await input.getPrimaryAudioTrack();
    const sink = new VideoSampleSink(video);
    const canvas = new OffscreenCanvas(16, 16);
    const context = canvas.getContext('2d', { willReadFrequently: true });
    const colours = [];
    for (const second of seconds) {
      const sample = await sink.getSample(second);
      sample.draw(context, 0, 0, 16, 16);
      sample.close();
      const [red, green, blue] = context.getImageData(8, 8, 1, 1).data;
      colours.push([red, green, blue].map((channel) => (channel > 128 ? 1 : 0)).join(''));
    }
    return {
      name: converted.name,
      videoSeconds: await video.computeDuration(),
      audioSeconds: await audio.computeDuration(),
      colours,
    };
  }
`;

function pageFixturePlugin(): Plugin {
  const resolved = `\0${PAGE_FIXTURE_ID}`;
  return {
    name: 'reencoding-video-converter-fixture',
    resolveId: (id) => (id === PAGE_FIXTURE_ID ? resolved : null),
    load: (id) => (id === resolved ? PAGE_FIXTURE_SOURCE : null),
  };
}

async function bundleForThePage(): Promise<string> {
  const result = await build({
    configFile: false,
    logLevel: 'error',
    plugins: [pageFixturePlugin()],
    resolve: {
      alias: {
        '@tscaps/engine/advanced': resolve(STUDIO, '../../packages/engine/src/advanced.ts'),
        '@tscaps/engine': resolve(STUDIO, '../../packages/engine/src/index.ts'),
        '@modules': resolve(STUDIO, '../../packages/engine/src/modules'),
        '@core': resolve(STUDIO, 'src/core'),
      },
    },
    build: {
      write: false,
      minify: false,
      rollupOptions: {
        input: PAGE_FIXTURE_ID,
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

interface ConvertedReading {
  readonly name: string;
  readonly videoSeconds: number;
  readonly audioSeconds: number;
  /** One per second asked, as red, green and blue each on (`1`) or off (`0`). */
  readonly colours: ReadonlyArray<string>;
}

describe('ReencodingVideoConverter in a browser', () => {
  let browser: Browser;
  let bundle: string;

  beforeAll(async () => {
    browser = await chromium.launch();
    bundle = await bundleForThePage();
  }, 120_000);

  afterAll(async () => { await browser.close(); });

  /** Converts the fixture in a page served on `http://localhost`, since WebCodecs exists only in secure contexts. */
  async function convertFixture(seconds: ReadonlyArray<number>): Promise<ConvertedReading> {
    const bytes = await readFile(resolve(STUDIO, 'src/core/_shared/fixtures/avc-aac-edit-list-skips.mp4'));
    const page = await browser.newPage();
    await page.route('**/*', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><html><body></body></html>' }));
    await page.goto('http://localhost/reencoding-video-converter-test');
    await page.addScriptTag({ content: bundle });
    return page.evaluate(
      ({ base64, at }) => (window as never as {
        fixture: { convertAndRead(base64: string, seconds: ReadonlyArray<number>): Promise<ConvertedReading> };
      }).fixture.convertAndRead(base64, at),
      { base64: bytes.toString('base64'), at: seconds },
    );
  }

  it('leaves out of the picture what the edit list leaves out, keeping it in time with the sound', async () => {
    const reading = await convertFixture([0.5, 1.6, 3.4, 3.6, 4.4]);

    // red, blue (not green), magenta, cyan (not yellow), cyan
    expect(reading.colours).toEqual(['100', '001', '101', '011', '011']);
    expect(reading.videoSeconds).toBeCloseTo(4.5, 1);
    expect(reading.audioSeconds).toBeCloseTo(4.5, 1);
    expect(reading.name).toBe('trimmed.mp4');
  }, 60_000);
});
