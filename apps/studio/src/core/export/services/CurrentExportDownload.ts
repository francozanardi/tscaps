import type { EditorStore } from '@core/editor/store/EditorStore';
import type { ExportDownload } from '@core/export/domain/ExportDownload';
import type { ExportStore } from '@core/export/store/ExportStore';

/**
 * The last export's file, when it is still the project on screen: no
 * export is running, and the edit history shows the checkpoint it showed
 * when the export finished. An edit after the export stops offering it,
 * so nobody downloads the old video thinking they exported the new one;
 * undoing that edit offers it again.
 */
export class CurrentExportDownload {

  constructor(
    private readonly exportStore: ExportStore,
    private readonly editorStore: EditorStore,
  ) {}

  /** The file, or null when there is none or it no longer shows the project. */
  read(): ExportDownload | null {
    const download = this.exportStore.download;
    if (download === null || this.exportStore.run !== null) return null;
    if (this.editorStore.history().headId !== download.checkpointId) return null;
    return download;
  }

  /** Calls `listener` whenever the answer of {@link read} may have changed; returns the unsubscribe. */
  subscribe(listener: () => void): () => void {
    this.exportStore.addEventListener('change', listener);
    this.editorStore.addEventListener('change', listener);
    return () => {
      this.exportStore.removeEventListener('change', listener);
      this.editorStore.removeEventListener('change', listener);
    };
  }
}
