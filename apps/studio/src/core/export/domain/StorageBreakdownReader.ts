import type { StorageBreakdown } from '@core/export/domain/StorageBreakdown';

/**
 * Measures the room this site has in the browser's storage and what of
 * it the app's own files take.
 *
 * Walks storage, so it costs more than a property read: ask it when
 * the answer explains something, not on every event.
 */
export interface StorageBreakdownReader {
  /**
   * Never rejects: a measurement that fails comes back as `null`
   * fields, so a caller reporting something else is never stopped by
   * it.
   */
  read(): Promise<StorageBreakdown>;
}
