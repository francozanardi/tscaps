import type { OutputFormat } from '@tscaps/engine';

/**
 * The file a finished export handed to a browser download, kept so the
 * person can download it again: a download that starts while they are
 * away, or that the browser holds back, is easy to miss.
 *
 * `file` can stop being readable before it is let go of, when the
 * storage behind it is cleared.
 */
export interface ExportDownload {
  readonly file: File;
  readonly fileName: string;
  readonly format: OutputFormat;
  /**
   * The edit history's checkpoint shown when the export finished: the file
   * shows the project as it was there, and no longer does once the
   * history moves to another checkpoint.
   */
  readonly checkpointId: string;
  /** When the export finished, as `Date.now()`. */
  readonly finishedAt: number;
  /** Whether the page was hidden when the export finished, so the download started with nobody looking. */
  readonly pageHiddenAtFinish: boolean;
}
