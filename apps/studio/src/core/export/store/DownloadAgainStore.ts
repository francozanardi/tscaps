import type { ExportDownload } from '@core/export/domain/ExportDownload';

/**
 * What came of asking for the file of the last finished export again:
 * how many times it was asked for, whether a copy was saved where the
 * person chose, and whether the save dialog failed. It keeps one file at
 * a time: anything recorded about another file starts over.
 */
export class DownloadAgainStore extends EventTarget {

  private trackedDownload: ExportDownload | null = null;
  private timesAsked = 0;
  private savedWhereChosen = false;
  private saveDialogFailed = false;

  /** How many times `download` was asked for again; 0 when never. */
  timesAskedFor(download: ExportDownload): number {
    return this.trackedDownload === download ? this.timesAsked : 0;
  }

  /** Whether a copy of `download` was saved where the person chose. */
  wasSavedWhereChosen(download: ExportDownload): boolean {
    return this.trackedDownload === download && this.savedWhereChosen;
  }

  /** Whether the save dialog failed for `download`, so it is not offered again. */
  didSaveDialogFail(download: ExportDownload): boolean {
    return this.trackedDownload === download && this.saveDialogFailed;
  }

  /** Counts one more request for `download`, and returns which time it is, from 1. */
  recordAsked(download: ExportDownload): number {
    this.track(download);
    this.timesAsked += 1;
    this.dispatchEvent(new Event('change'));
    return this.timesAsked;
  }

  recordSavedWhereChosen(download: ExportDownload): void {
    this.track(download);
    this.savedWhereChosen = true;
    this.dispatchEvent(new Event('change'));
  }

  recordSaveDialogFailed(download: ExportDownload): void {
    this.track(download);
    this.saveDialogFailed = true;
    this.dispatchEvent(new Event('change'));
  }

  private track(download: ExportDownload): void {
    if (this.trackedDownload === download) return;
    this.trackedDownload = download;
    this.timesAsked = 0;
    this.savedWhereChosen = false;
    this.saveDialogFailed = false;
  }
}
