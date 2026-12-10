import type { ExportWriter } from '@core/export/domain/ExportWriter';
import type { ExportWriterFactory } from '@core/export/domain/ExportWriterFactory';
import type { WorkerErrorMonitor } from '@core/_shared/workers/WorkerErrorMonitor';
import { OpfsExportWriter } from '@core/export/infrastructure/OpfsExportWriter';
import { MemoryExportWriter } from '@core/export/infrastructure/MemoryExportWriter';

/**
 * Picks the best available {@link ExportWriter} for the current runtime
 * by asking each candidate's static `isSupported`. Only the chosen
 * writer is instantiated — the others are never constructed, so a
 * writer's constructor side effects (worker spawn, file handles) never
 * fire on environments that would not have used it anyway.
 *
 * Preference order: OPFS, which keeps the encoded file on disk until it
 * is handed to a download, then an in-memory buffer (always available,
 * and holding the whole file in the heap).
 */
export class DefaultExportWriterFactory implements ExportWriterFactory {

  constructor(private readonly workerErrorMonitor: WorkerErrorMonitor) {}

  create(): ExportWriter {
    if (OpfsExportWriter.isSupported()) return this.createOpfsWriter();
    return new MemoryExportWriter();
  }

  private createOpfsWriter(): OpfsExportWriter {
    const worker = new Worker(
      new URL('../../_shared/opfs/opfsWriterWorker.ts', import.meta.url),
      { type: 'module' },
    );
    this.workerErrorMonitor.monitor(worker, 'opfs-writer-worker');
    return new OpfsExportWriter(worker);
  }
}
