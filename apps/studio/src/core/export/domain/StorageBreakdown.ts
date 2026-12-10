/**
 * Chromium's split of the origin's usage by the storage API that holds
 * it, in bytes.
 */
export interface StorageUsageByApi {
  readonly indexedDbBytes: number | null;
  readonly cachesBytes: number | null;
  readonly fileSystemBytes: number | null;
}

/**
 * How much room this site had when it was measured, and how much of it
 * the app's own files take. Sizes are in bytes; each is `null` when the
 * browser would not say or it could not be read.
 */
export interface StorageBreakdown {
  /** What the browser lets this origin store. */
  readonly quotaBytes: number | null;
  /** What this origin stores now, across every storage API. */
  readonly usageBytes: number | null;
  /** Usage by storage API, which only Chromium reports; null elsewhere. */
  readonly usageByApi: StorageUsageByApi | null;
  /**
   * Bytes in the origin private file system, by the kind of file the
   * app keeps there, plus `other` for whatever matches no kind. Null
   * when the file system could not be walked.
   */
  readonly privateFiles: Readonly<Record<string, number>> | null;
  /** Files in the private file system whose size could not be read, such as one still open for writing. */
  readonly unreadablePrivateFileCount: number;
}
