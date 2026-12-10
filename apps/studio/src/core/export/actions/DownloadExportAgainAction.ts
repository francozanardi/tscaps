import type { FileDownloader } from '@core/_shared/domain/FileDownloader';
import type { ExportDownload } from '@core/export/domain/ExportDownload';
import type { FileSaveDialog } from '@core/export/domain/FileSaveDialog';
import type { ExportStore } from '@core/export/store/ExportStore';
import type { DownloadAgainStore } from '@core/export/store/DownloadAgainStore';
import type { CurrentExportDownload } from '@core/export/services/CurrentExportDownload';
import type { CurrentDownloadAgainOffer } from '@core/export/services/CurrentDownloadAgainOffer';
import type { Telemetry } from '@core/telemetry/domain/Telemetry';

/**
 * What came of asking for the last export's file again: handed to a
 * browser download, saved where the person chose, the save dialog
 * closed without saving, the file gone, or no file on offer.
 */
export type DownloadExportAgainOutcome = 'downloaded' | 'saved' | 'save-cancelled' | 'unavailable' | 'nothing-to-download';

/** Which message after the export offered the file: the success notice, or a card asking something of the person. */
export type DownloadAgainPlacement = 'notice' | 'ask-card' | 'feedback-card';

/**
 * Gets the file of the last finished export to the person once more,
 * for whoever missed the download that started when it finished: it
 * started while they were away, the browser held it back, or they could
 * not find it.
 *
 * Does what {@link CurrentDownloadAgainOffer} offers: a browser download,
 * or the save dialog once a download has already been asked for again.
 * A save dialog that fails falls back to a download, and is not offered
 * for that file again. Only the file that still shows the project on
 * screen is offered (see {@link CurrentExportDownload}); one that can no
 * longer be read, because its storage was cleared meanwhile, is let go
 * of rather than handed on, so it is not offered again. Every request is
 * counted on the {@link DownloadAgainStore}, whatever came of it.
 */
export class DownloadExportAgainAction {

  constructor(
    private readonly currentDownload: CurrentExportDownload,
    private readonly offer: CurrentDownloadAgainOffer,
    private readonly exportStore: ExportStore,
    private readonly downloadAgainStore: DownloadAgainStore,
    private readonly fileDownloader: FileDownloader,
    private readonly saveDialog: FileSaveDialog,
    private readonly telemetry: Telemetry,
  ) {}

  async execute(placement: DownloadAgainPlacement): Promise<DownloadExportAgainOutcome> {
    const download = this.currentDownload.read();
    if (download === null) return 'nothing-to-download';
    const offered = this.offer.read();
    const report = { download, placement, repeat: this.downloadAgainStore.recordAsked(download) };
    if (!(await this.isReadable(download.file))) {
      this.exportStore.forgetDownload();
      this.report({ ...report, outcome: 'unavailable', saveDialogError: null });
      return 'unavailable';
    }
    if (offered === 'choose-location') return this.saveWhereChosen(report);
    this.fileDownloader.download(download.file, download.fileName);
    this.report({ ...report, outcome: 'downloaded', saveDialogError: null });
    return 'downloaded';
  }

  private async saveWhereChosen(report: RequestReport): Promise<DownloadExportAgainOutcome> {
    const { download } = report;
    try {
      const saved = await this.saveDialog.save(download.file, download.fileName, download.format) === 'saved';
      if (saved) this.downloadAgainStore.recordSavedWhereChosen(download);
      const outcome = saved ? 'saved' : 'save-cancelled';
      this.report({ ...report, outcome, saveDialogError: null });
      return outcome;
    } catch (error) {
      this.downloadAgainStore.recordSaveDialogFailed(download);
      this.fileDownloader.download(download.file, download.fileName);
      this.report({ ...report, outcome: 'downloaded', saveDialogError: error instanceof Error ? error.name : 'unknown' });
      return 'downloaded';
    }
  }

  private async isReadable(file: File): Promise<boolean> {
    try {
      await file.slice(0, 1).arrayBuffer();
      return true;
    } catch {
      // A file backed by storage that was cleared rejects on read; that
      // is the answer, not a failure to report.
      return false;
    }
  }

  private report(report: RequestReport & { readonly outcome: DownloadExportAgainOutcome; readonly saveDialogError: string | null }): void {
    this.telemetry.capture('export_downloaded_again', {
      outcome: report.outcome,
      placement: report.placement,
      format: report.download.format,
      repeat: report.repeat,
      seconds_since_finish: Math.round((Date.now() - report.download.finishedAt) / 1000),
      hidden_at_finish: report.download.pageHiddenAtFinish,
      save_dialog_error: report.saveDialogError,
    });
  }
}

/** One request for the file, as it is reported. */
interface RequestReport {
  readonly download: ExportDownload;
  readonly placement: DownloadAgainPlacement;
  /** Which time the same file is asked for again, from 1. */
  readonly repeat: number;
}
