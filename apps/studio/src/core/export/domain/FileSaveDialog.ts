import type { OutputFormat } from '@tscaps/engine';

/** What came of asking where to save a file. */
export type FileSaveDialogOutcome = 'saved' | 'cancelled';

/** The browser's own dialog for saving a file where the person chooses. */
export interface FileSaveDialog {

  /** Whether this browser can open the dialog here; false where it would put the page at risk. */
  readonly available: boolean;

  /**
   * Asks where to save `file`, offering `fileName`, and writes it there.
   * Resolves `saved` once the file is whole where it was saved, and
   * `cancelled` when the person closes the dialog. Rejects when the
   * dialog cannot open or the write fails; a file the person picked to
   * replace may be left empty then. Must be called while the page still
   * holds the person's click.
   */
  save(file: Blob, fileName: string, format: OutputFormat): Promise<FileSaveDialogOutcome>;
}
