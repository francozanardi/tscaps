import { afterEach, describe, expect, it, vi } from 'vitest';
import { NavigatorStorageBreakdownReader } from '@core/export/infrastructure/NavigatorStorageBreakdownReader';

const MB = 1024 * 1024;

/** A file of a given size, or one that refuses to be read, as a worker holding it open makes it. */
class FakeFileEntry {
  readonly kind = 'file';

  constructor(private readonly bytes: number | 'locked') {}

  async getFile(): Promise<{ size: number }> {
    if (this.bytes === 'locked') throw new DOMException('Locked', 'NoModificationAllowedError');
    return { size: this.bytes };
  }
}

class FakeDirectoryEntry {
  readonly kind = 'directory';

  constructor(private readonly children: Record<string, FakeFileEntry | FakeDirectoryEntry>) {}

  async *entries(): AsyncIterableIterator<[string, FakeFileEntry | FakeDirectoryEntry]> {
    for (const entry of Object.entries(this.children)) yield entry;
  }
}

function stubStorage(root: FakeDirectoryEntry, estimate: () => Promise<object>): void {
  vi.stubGlobal('navigator', {
    storage: {
      estimate,
      getDirectory: async () => root,
    },
  });
}

const KINDS = [
  { name: 'export', prefix: 'export-' },
  { name: 'preview_proxy', prefix: 'preview-proxy-' },
  { name: 'handoff', prefix: 'handoff' },
];

describe('NavigatorStorageBreakdownReader', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sums the private files by the kind their name starts with, directories included', async () => {
    stubStorage(
      new FakeDirectoryEntry({
        'export-1.mp4': new FakeFileEntry(50 * MB),
        'preview-proxy-a.mp4': new FakeFileEntry(120 * MB),
        'preview-proxy-b.mp4': new FakeFileEntry(80 * MB),
        handoff: new FakeDirectoryEntry({
          'video.bin': new FakeFileEntry(230 * MB),
          'video.meta': new FakeFileEntry(1),
        }),
        'something-else': new FakeFileEntry(5 * MB),
      }),
      async () => ({ quota: 1000 * MB, usage: 900 * MB, usageDetails: { indexedDB: 400 * MB, fileSystem: 485 * MB } }),
    );

    const breakdown = await new NavigatorStorageBreakdownReader(KINDS).read();

    expect(breakdown).toEqual({
      quotaBytes: 1000 * MB,
      usageBytes: 900 * MB,
      usageByApi: { indexedDbBytes: 400 * MB, cachesBytes: null, fileSystemBytes: 485 * MB },
      privateFiles: { export: 50 * MB, preview_proxy: 200 * MB, handoff: 230 * MB + 1, other: 5 * MB },
      unreadablePrivateFileCount: 0,
    });
  });

  it('counts a file it cannot read instead of calling it empty', async () => {
    stubStorage(
      new FakeDirectoryEntry({ 'export-1.mp4': new FakeFileEntry('locked') }),
      async () => ({ quota: 1000 * MB, usage: 900 * MB }),
    );

    const breakdown = await new NavigatorStorageBreakdownReader(KINDS).read();

    expect(breakdown.unreadablePrivateFileCount).toBe(1);
    expect(breakdown.usageByApi).toBeNull();
  });

  it('answers with what it could measure when the estimate fails', async () => {
    stubStorage(
      new FakeDirectoryEntry({ 'export-1.mp4': new FakeFileEntry(10 * MB) }),
      () => Promise.reject(new Error('estimate refused')),
    );

    const breakdown = await new NavigatorStorageBreakdownReader(KINDS).read();

    expect(breakdown.quotaBytes).toBeNull();
    expect(breakdown.usageBytes).toBeNull();
    expect(breakdown.privateFiles?.['export']).toBe(10 * MB);
  });
});
