import type { OutputFormat, RenderOutputChunk } from '@tscaps/engine';
import type { ExportDelivery } from '@core/export/domain/ExportDelivery';

/**
 * Destination for the encoded bytes of an export. The consumer hands
 * {@link stream} to the renderer; the writer routes those bytes to its
 * underlying medium (OPFS, memory, a program's channel).
 *
 * Lifecycle is single-shot: {@link open} once, render, then either
 * {@link finalize} or {@link abort}, then {@link dispose}.
 */
export interface ExportWriter {
  open(format: OutputFormat): Promise<void>;
  stream(): WritableStream<RenderOutputChunk>;
  /**
   * Finishes the file and says where it is: already where it belongs,
   * or held by the app for the caller to hand to a browser download
   * (e.g. staged on OPFS). Rejects only when no file could be had at all.
   */
  finalize(): Promise<ExportDelivery>;
  abort(): Promise<void>;
  dispose(): void;
}
