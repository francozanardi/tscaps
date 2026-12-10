import type { DownloadAgainOffer } from '@core/export/domain/DownloadAgainOffer';
import type { FileSaveDialog } from '@core/export/domain/FileSaveDialog';
import type { CurrentExportDownload } from '@core/export/services/CurrentExportDownload';
import type { DownloadAgainStore } from '@core/export/store/DownloadAgainStore';

/**
 * What the message after an export offers about the file on offer (see
 * {@link CurrentExportDownload}). The first request downloads it again;
 * from the second on, a browser that has the save dialog asks where to
 * save it instead, since downloading has already failed the person
 * twice, unless the dialog failed for this file before.
 */
export class CurrentDownloadAgainOffer {

  constructor(
    private readonly currentDownload: CurrentExportDownload,
    private readonly downloadAgainStore: DownloadAgainStore,
    private readonly saveDialog: FileSaveDialog,
  ) {}

  /** The offer, or null when there is no file on offer. */
  read(): DownloadAgainOffer | null {
    const download = this.currentDownload.read();
    if (download === null) return null;
    if (this.downloadAgainStore.wasSavedWhereChosen(download)) return 'saved-where-chosen';
    if (this.downloadAgainStore.timesAskedFor(download) === 0) return 'first';
    if (this.saveDialog.available && !this.downloadAgainStore.didSaveDialogFail(download)) return 'choose-location';
    return 'again';
  }

  /** Calls `listener` whenever the answer of {@link read} may have changed; returns the unsubscribe. */
  subscribe(listener: () => void): () => void {
    const unsubscribeDownload = this.currentDownload.subscribe(listener);
    this.downloadAgainStore.addEventListener('change', listener);
    return () => {
      unsubscribeDownload();
      this.downloadAgainStore.removeEventListener('change', listener);
    };
  }
}
