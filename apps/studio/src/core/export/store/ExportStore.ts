import type { ExportNotice } from '@core/export/domain/ExportNotice';
import type { ExportDownload } from '@core/export/domain/ExportDownload';
import type {
  ExportCancelReason,
  ExportPauseReason,
  ExportRun,
  ExportRunPhase,
} from '@core/export/domain/ExportRun';

/**
 * Observable container for an export's lifecycle state: whether one
 * is in flight (`run`), which phase it currently sits in, any pause
 * it is waiting on, the post-completion notice the user has yet
 * to dismiss (`notice`), the file the last run handed to a download
 * (`download`), and why the last run was abandoned (`cancellation`).
 *
 * Kept independent of the editor store so writes during an export do
 * not invalidate the editor snapshot. Per-frame progress lives on
 * `ExportProgressStore`; this store carries the lifecycle edges.
 */
export class ExportStore extends EventTarget {

  private _run: ExportRun | null = null;
  private _notice: ExportNotice | null = null;
  private _cancellation: ExportCancelReason | null = null;
  private _download: ExportDownload | null = null;

  get run(): ExportRun | null {
    return this._run;
  }

  get notice(): ExportNotice | null {
    return this._notice;
  }

  /**
   * The file the last finished run handed to a download, kept until the
   * next run starts or another video or project is loaded; `null` when
   * there is none to download again.
   */
  get download(): ExportDownload | null {
    return this._download;
  }

  /**
   * Why the last run ended without a file, or `null` when it did not
   * end that way. Kept until the next run starts, so a run that ended
   * with no notice and no error can be told apart from one that
   * finished.
   */
  get cancellation(): ExportCancelReason | null {
    return this._cancellation;
  }

  /** Marks an export as starting in the given phase. Clears any pending notice and the last run's download. */
  start(initialPhase: ExportRunPhase): void {
    this._run = { phase: initialPhase, pause: null };
    this._notice = null;
    this._cancellation = null;
    this._download = null;
    this.dispatchEvent(new Event('change'));
  }

  /**
   * Moves the active run on to `phase` once what the one before it
   * waited for has landed. No-op when no run is in flight or when it
   * is already there.
   */
  enterPhase(phase: ExportRunPhase): void {
    if (this._run === null) return;
    if (this._run.phase === phase) return;
    this._run = { phase, pause: this._run.pause };
    this.dispatchEvent(new Event('change'));
  }

  /**
   * Updates the active run's pause reason. No-op when no export is in
   * flight or when the reason already matches what is stored.
   */
  setPauseReason(reason: ExportPauseReason | null): void {
    if (this._run === null) return;
    if (this.samePause(this._run.pause, reason)) return;
    this._run = { phase: this._run.phase, pause: reason };
    this.dispatchEvent(new Event('change'));
  }

  /**
   * Clears the active run, optionally surfacing a post-export notice,
   * and keeps the file the run handed to a download, if it did.
   */
  finish(notice: ExportNotice | null, download: ExportDownload | null = null): void {
    if (this._run === null && this._notice === notice && this._download === download) return;
    this._run = null;
    this._notice = notice;
    this._download = download;
    this.dispatchEvent(new Event('change'));
  }

  /** Lets go of the last run's download, once its file can no longer be read. */
  forgetDownload(): void {
    if (this._download === null) return;
    this._download = null;
    this.dispatchEvent(new Event('change'));
  }

  /** Clears the active run as abandoned, recording why. */
  cancel(reason: ExportCancelReason): void {
    if (this._run === null && this._cancellation === reason) return;
    this._run = null;
    this._notice = null;
    this._cancellation = reason;
    this.dispatchEvent(new Event('change'));
  }

  dismissNotice(): void {
    if (this._notice === null) return;
    this._notice = null;
    this.dispatchEvent(new Event('change'));
  }

  /** Clears the run, the notice, the download and the cancellation. Used by full-state resets (project load). */
  reset(): void {
    if (this._run === null && this._notice === null && this._cancellation === null && this._download === null) return;
    this._run = null;
    this._notice = null;
    this._cancellation = null;
    this._download = null;
    this.dispatchEvent(new Event('change'));
  }

  private samePause(a: ExportPauseReason | null, b: ExportPauseReason | null): boolean {
    if (a === b) return true;
    if (a === null || b === null) return false;
    if (a.kind === 'fallback-decoder' && b.kind === 'fallback-decoder') return a.codec === b.codec;
    if (a.kind !== 'fallback-decoder' && b.kind !== 'fallback-decoder' && a.kind === b.kind) {
      return a.fileNames.length === b.fileNames.length && a.fileNames.every((name, i) => name === b.fileNames[i]);
    }
    return false;
  }
}
