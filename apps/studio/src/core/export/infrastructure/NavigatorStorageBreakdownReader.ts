import type { StorageBreakdown, StorageUsageByApi } from '@core/export/domain/StorageBreakdown';
import type { StorageBreakdownReader } from '@core/export/domain/StorageBreakdownReader';

/** A kind of file the app keeps at the root of the origin private file system, recognised by its name. */
export interface PrivateFileKind {
  /** The name the kind is reported under. */
  readonly name: string;
  /** What the names of its files, or of its directory, start with. */
  readonly prefix: string;
}

/** The part of a file system handle the walk reads; lib.dom does not declare `entries()` yet. */
interface PrivateEntry {
  readonly kind: 'file' | 'directory';
  getFile?(): Promise<File>;
  entries?(): AsyncIterableIterator<[string, PrivateEntry]>;
}

/** What `navigator.storage.estimate()` answers in Chromium, beyond the standard two numbers. */
interface ChromiumStorageEstimate extends StorageEstimate {
  readonly usageDetails?: {
    readonly indexedDB?: number;
    readonly caches?: number;
    readonly fileSystem?: number;
  };
}

/** The private file system's sizes by kind, and how many files could not be measured. */
interface PrivateFileTally {
  readonly bytesByKind: Record<string, number>;
  unreadable: number;
}

/**
 * {@link StorageBreakdownReader} over `navigator.storage`: the quota and
 * usage from `estimate()`, and the size of everything at the root of the
 * origin private file system, recursing into directories, summed by the
 * {@link PrivateFileKind} its name starts with.
 *
 * Only the private file system is broken down by file, because its
 * sizes come from file metadata. IndexedDB and Cache Storage would have
 * to be read value by value, so they are reported only as the totals
 * Chromium's `usageDetails` gives.
 */
export class NavigatorStorageBreakdownReader implements StorageBreakdownReader {

  private static readonly OTHER = 'other';

  constructor(private readonly kinds: readonly PrivateFileKind[]) {}

  async read(): Promise<StorageBreakdown> {
    const [estimate, files] = await Promise.all([this.estimate(), this.privateFiles()]);
    return {
      quotaBytes: estimate?.quota ?? null,
      usageBytes: estimate?.usage ?? null,
      usageByApi: this.usageByApi(estimate),
      privateFiles: files?.bytesByKind ?? null,
      unreadablePrivateFileCount: files?.unreadable ?? 0,
    };
  }

  private async estimate(): Promise<ChromiumStorageEstimate | null> {
    try {
      if (typeof navigator === 'undefined' || typeof navigator.storage?.estimate !== 'function') return null;
      return await navigator.storage.estimate();
    } catch {
      // Best-effort: a browser that will not estimate leaves the numbers unknown.
      return null;
    }
  }

  private usageByApi(estimate: ChromiumStorageEstimate | null): StorageUsageByApi | null {
    const details = estimate?.usageDetails;
    if (!details) return null;
    return {
      indexedDbBytes: details.indexedDB ?? null,
      cachesBytes: details.caches ?? null,
      fileSystemBytes: details.fileSystem ?? null,
    };
  }

  private async privateFiles(): Promise<PrivateFileTally | null> {
    try {
      if (typeof navigator === 'undefined' || typeof navigator.storage?.getDirectory !== 'function') return null;
      const root = await navigator.storage.getDirectory() as unknown as PrivateEntry;
      const tally: PrivateFileTally = { bytesByKind: { [NavigatorStorageBreakdownReader.OTHER]: 0 }, unreadable: 0 };
      for (const kind of this.kinds) tally.bytesByKind[kind.name] = 0;
      for await (const [name, entry] of this.entriesOf(root)) {
        const kind = this.kindOf(name);
        tally.bytesByKind[kind] = (tally.bytesByKind[kind] ?? 0) + await this.sizeOf(entry, tally);
      }
      return tally;
    } catch {
      // Best-effort: a file system that cannot be walked leaves the split unknown.
      return null;
    }
  }

  private kindOf(name: string): string {
    return this.kinds.find((kind) => name.startsWith(kind.prefix))?.name ?? NavigatorStorageBreakdownReader.OTHER;
  }

  /**
   * A file that cannot be read, such as one a worker still holds open
   * for writing, counts as unreadable rather than as zero bytes, so a
   * small total is not mistaken for an empty kind.
   */
  private async sizeOf(entry: PrivateEntry, tally: PrivateFileTally): Promise<number> {
    if (entry.kind === 'file') {
      try {
        return (await entry.getFile?.())?.size ?? 0;
      } catch {
        tally.unreadable += 1;
        return 0;
      }
    }
    let total = 0;
    for await (const [, child] of this.entriesOf(entry)) {
      total += await this.sizeOf(child, tally);
    }
    return total;
  }

  /** A handle without `entries()` is walked as an empty directory. */
  private async *entriesOf(directory: PrivateEntry): AsyncIterableIterator<[string, PrivateEntry]> {
    if (directory.entries) yield* directory.entries();
  }
}
