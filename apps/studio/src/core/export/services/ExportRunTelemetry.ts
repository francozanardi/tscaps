import type { AudioDiscardReason, AudioMixDropReason, VideoEncoderSelection, VideoFrameDecoderSelection } from '@tscaps/engine';
import type { EditorStore } from '@core/editor/store/EditorStore';
import type { Sheet } from '@core/sheets/domain/Sheet';
import type { SheetCustomizationDiff } from '@core/sheets/services/SheetCustomizationDiff';
import type { AppErrorTelemetryDescriber } from '@core/errors/services/AppErrorTelemetryDescriber';
import { AppError } from '@core/errors/domain/AppError';
import { ExportFailedError } from '@core/export/domain/ExportFailedError';
import type { Telemetry } from '@core/telemetry/domain/Telemetry';
import type { TelemetryEventProperties } from '@shared/telemetry';
import type { VisibilitySpan } from '@core/_shared/domain/VisibilityTracker';
import type { VideoBlobSource } from '@core/videos/domain/VideoBlobLookup';
import type { ExportCancelReason } from '@core/export/domain/ExportRun';
import type { ExportSourceRewrite } from '@core/export/domain/ExportSourceRewrite';
import type { VideoCompositionTelemetryDescriber } from '@core/export/services/VideoCompositionTelemetryDescriber';
import type { FailureReasonRule } from '@core/errors/domain/FailureReasonRule';
import type { StorageBreakdown } from '@core/export/domain/StorageBreakdown';
import type { StorageBreakdownReader } from '@core/export/domain/StorageBreakdownReader';
// Type-only, so the two files do not depend on each other at runtime.
import type { ExportResolution, ExportVideoOptions } from '@core/export/actions/ExportVideoAction';

/** What became of the soundtrack of a run that was meant to carry one. */
export interface ExportAudioMixOutcome {
  /** The sounds handed to the render. */
  readonly layerCount: number;
  /** The sound files left out because they could not be had. */
  readonly unavailableFileCount: number;
  /** The codec the mix was to be written with, as answered before the run; null when none could be. */
  readonly codec: string | null;
  /** Why the sounds were left out of the file, or null when they are in it. */
  readonly droppedReason: AudioMixDropReason | null;
  /**
   * The error WebCodecs failed with on the video's own sound, which was
   * then decoded through the Web Audio API to be mixed; null when
   * WebCodecs decoded it, or it was not mixed.
   */
  readonly inputFallbackError: string | null;
}

/**
 * Files the run asked to go on without: footage that could not be had,
 * sounds that could not be had, or sounds that could not be decoded.
 */
export type ExportUnavailableFilesKind = 'footage' | 'sounds' | 'undecodable-sounds';

/** What an export that reached the end has to say about how it went. */
export interface ExportRunOutcome {
  readonly options: ExportVideoOptions;
  readonly elapsedMs: number;
  readonly sheets: readonly Sheet[];
  readonly audioDiscardedReason: AudioDiscardReason | null;
  /** Null for a run that carried no soundtrack. */
  readonly audioMix: ExportAudioMixOutcome | null;
  readonly decoderSelection: VideoFrameDecoderSelection | null;
  readonly encoderSelection: VideoEncoderSelection | null;
  readonly videoSource: VideoBlobSource | null;
  /** Whether the page was hidden during the run and at its end; null where there is no window to hide. */
  readonly visibility: VisibilitySpan | null;
  /** The size of the file handed to a download; null when the file went somewhere else. */
  readonly outputBytes: number | null;
  /** How the source was rewritten after an earlier render of it was refused; null when it rendered as it came. */
  readonly sourceRewrite: ExportSourceRewrite | null;
}

/** What an export that was abandoned before it produced a file has to say. */
export interface ExportRunCancellation {
  readonly options: ExportVideoOptions;
  readonly elapsedMs: number;
  readonly reason: ExportCancelReason;
  /** How far the run had got, so an abandoned run can be told from one that never started. */
  readonly progressPercent: number;
}

/**
 * What an export that broke has to say. `visibility` is absent where
 * there is no window to hide: the fields still travel as `null` so a
 * run without them is not read as a run that stayed visible.
 */
export interface ExportRunFailure {
  readonly error: unknown;
  readonly options: ExportVideoOptions;
  readonly elapsedMs: number;
  readonly progressPercent: number;
  readonly visibility: VisibilitySpan | null;
  readonly decoderSelection: VideoFrameDecoderSelection | null;
  readonly encoderSelection: VideoEncoderSelection | null;
  readonly videoSource: VideoBlobSource | null;
  /** How the source was rewritten after an earlier render of it was refused; null when it rendered as it came. */
  readonly sourceRewrite: ExportSourceRewrite | null;
}

/**
 * A render whose browser refused to decode the source, when whoever
 * runs it rewrites the source and renders again: a step of the run, not
 * its end.
 */
export interface ExportRunSourceRefusal {
  readonly error: unknown;
  readonly options: ExportVideoOptions;
  readonly elapsedMs: number;
}

/**
 * The export funnel, for whoever is running one.
 *
 * It lives apart from the action that renders in the editor because a
 * second caller renders the same picture on a machine the user does
 * not own, and a funnel written twice stops agreeing with itself the
 * first time one side gains a property. Which of the two ran an export
 * is answered by the entry point every event already carries, not by a
 * property here.
 *
 * Reads the run's shape off the editor state, which both callers fill
 * before rendering.
 */
export class ExportRunTelemetry {

  /** How long a failure for lack of space waits on the storage measurement before it is reported without it. */
  private static readonly STORAGE_MEASUREMENT_TIMEOUT_MS = 3000;

  constructor(
    private readonly telemetry: Telemetry,
    private readonly editorStore: EditorStore,
    private readonly customizationDiff: SheetCustomizationDiff,
    private readonly errorTelemetryDescriber: AppErrorTelemetryDescriber,
    private readonly compositionDescriber: VideoCompositionTelemetryDescriber,
    private readonly storageFull: FailureReasonRule,
    private readonly storageBreakdown: StorageBreakdownReader,
  ) {}

  /**
   * Opens the funnel, and describes how each sheet's template was
   * customized. The customization is captured here rather than at the
   * end so it reflects what is being rendered, not intermediate state
   * the user explored and reverted.
   */
  started(options: ExportVideoOptions, sheets: readonly Sheet[]): void {
    this.telemetry.capture('export_started', {
      ...this.optionProperties(options),
      ...this.compositionProperties(),
    });
    for (const sheet of sheets) {
      const customized = this.customizationDiff.diff(sheet);
      this.telemetry.capture('template_used_at_export', {
        template_id: sheet.template.metadata.id,
        template_category: sheet.template.metadata.category,
        customized_properties: [...customized],
        customized_count: customized.length,
      });
    }
  }

  completed(outcome: ExportRunOutcome): void {
    const { cuts, elementStyles } = this.editorStore.snapshot();
    this.telemetry.capture('export_completed', {
      ...this.optionProperties(outcome.options),
      elapsed_ms: outcome.elapsedMs,
      audio_discarded: outcome.audioDiscardedReason !== null,
      ...this.audioMixProperties(outcome.audioMix),
      ...this.sourceProperties(),
      ...this.decoderProperties(outcome.decoderSelection),
      ...this.encoderProperties(outcome.encoderSelection),
      video_source: outcome.videoSource,
      output_size_mb: outcome.outputBytes === null ? null : this.megabytes(outcome.outputBytes),
      source_rewritten: outcome.sourceRewrite,
      ...this.visibilityProperties(outcome.visibility),
      sheet_count: outcome.sheets.length,
      total_customized_count: this.totalCustomizedCount(outcome.sheets),
      has_cuts: !cuts.isEmpty(),
      has_element_styles: !elementStyles.isEmpty(),
      ...this.compositionProperties(),
    });
  }

  cancelled(cancellation: ExportRunCancellation): void {
    this.telemetry.capture('export_cancelled', {
      ...this.optionProperties(cancellation.options),
      elapsed_ms: cancellation.elapsedMs,
      reason: cancellation.reason,
      progress_percent: cancellation.progressPercent,
    });
  }

  /**
   * Answers with the failure as it was reported. Anything thrown that
   * is not already one of ours becomes an `ExportFailedError`, so
   * `error_name` groups the same way whoever ran the export; a caller
   * that also has to store or show the failure should use what comes
   * back rather than wrap it a second time.
   *
   * A failure for lack of space also says how much room the site had
   * and what of it the app's own files take. Measuring walks storage,
   * so that event goes out once the measurement is in, at most a few
   * seconds later, while the failure itself comes back at once.
   */
  failed(failure: ExportRunFailure): AppError {
    const error = failure.error instanceof AppError
      ? failure.error
      : new ExportFailedError({ cause: failure.error });
    const properties: TelemetryEventProperties = {
      ...this.optionProperties(failure.options),
      elapsed_ms: failure.elapsedMs,
      progress_percent: failure.progressPercent,
      ...this.visibilityProperties(failure.visibility),
      ...this.sourceProperties(),
      ...this.decoderProperties(failure.decoderSelection),
      ...this.encoderProperties(failure.encoderSelection),
      video_source: failure.videoSource,
      source_rewritten: failure.sourceRewrite,
      ...this.compositionProperties(),
      ...this.errorTelemetryDescriber.describe(error),
    };
    if (this.storageFull.matches(error)) {
      void this.captureFailureWithStorage(properties);
    } else {
      this.telemetry.capture('export_failed', properties);
    }
    return error;
  }

  /**
   * The render's browser refused to decode the source, which is then
   * rewritten and rendered again. Reported apart from `export_failed`
   * because the run goes on: the render that follows closes the funnel
   * the first one opened, with `export_completed` or `export_failed`.
   * The error is described as a failure's would be, so the refusal's
   * cause (the codec it named) groups the same way.
   */
  sourceRefused(refusal: ExportRunSourceRefusal): void {
    const error = refusal.error instanceof AppError
      ? refusal.error
      : new ExportFailedError({ cause: refusal.error });
    this.telemetry.capture('export_source_refused', {
      ...this.optionProperties(refusal.options),
      elapsed_ms: refusal.elapsedMs,
      ...this.sourceProperties(),
      ...this.errorTelemetryDescriber.describe(error),
    });
  }

  /**
   * The run stopped to ask whether to go on without files it could not
   * use, and the reader answered. Counts only: the files' names are the
   * reader's.
   */
  unavailableFilesPrompted(kind: ExportUnavailableFilesKind, fileCount: number, accepted: boolean): void {
    this.telemetry.capture('export_files_unavailable_prompted', {
      kind,
      file_count: fileCount,
      accepted,
    });
  }

  /**
   * The run could not get readable bytes for the source. `reason` is
   * what the resolver said was missing.
   */
  originalVideoUnavailable(reason: string, hasRemoteCopy: boolean): void {
    this.telemetry.capture('original_video_unavailable', {
      context: 'export',
      reason,
      has_remote_copy: hasRemoteCopy,
      ...this.sourceProperties(),
    });
  }

  originalVideoRecovered(videoSource: VideoBlobSource): void {
    this.telemetry.capture('original_video_recovered', {
      context: 'export',
      video_source: videoSource,
      ...this.sourceProperties(),
    });
  }

  private async captureFailureWithStorage(properties: TelemetryEventProperties): Promise<void> {
    const breakdown = await this.readStorageBreakdown();
    this.telemetry.capture('export_failed', { ...properties, ...this.storageProperties(breakdown) });
  }

  /** The measurement, or null when it failed or did not answer in time. */
  private readStorageBreakdown(): Promise<StorageBreakdown | null> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve(null), ExportRunTelemetry.STORAGE_MEASUREMENT_TIMEOUT_MS);
      this.storageBreakdown.read().then(
        (breakdown) => { clearTimeout(timer); resolve(breakdown); },
        () => { clearTimeout(timer); resolve(null); },
      );
    });
  }

  /**
   * `storage_measured` is false when the measurement did not come back
   * in time; every size is then absent rather than zero. The private
   * file system's sizes go out one property per kind of file the app
   * keeps there (`opfs_<kind>_mb`), `other` included.
   */
  private storageProperties(breakdown: StorageBreakdown | null): TelemetryEventProperties {
    if (breakdown === null) return { storage_measured: false };
    const privateFiles: TelemetryEventProperties = {};
    for (const [kind, bytes] of Object.entries(breakdown.privateFiles ?? {})) {
      privateFiles[`opfs_${kind}_mb`] = this.megabytes(bytes);
    }
    return {
      storage_measured: true,
      storage_quota_mb: this.megabytesOrNull(breakdown.quotaBytes),
      storage_usage_mb: this.megabytesOrNull(breakdown.usageBytes),
      storage_indexeddb_mb: this.megabytesOrNull(breakdown.usageByApi?.indexedDbBytes ?? null),
      storage_caches_mb: this.megabytesOrNull(breakdown.usageByApi?.cachesBytes ?? null),
      storage_opfs_mb: this.megabytesOrNull(breakdown.usageByApi?.fileSystemBytes ?? null),
      ...privateFiles,
      opfs_unreadable_files: breakdown.unreadablePrivateFileCount,
    };
  }

  private megabytesOrNull(bytes: number | null): number | null {
    return bytes === null ? null : this.megabytes(bytes);
  }

  private optionProperties(options: ExportVideoOptions): TelemetryEventProperties {
    return {
      format: options.format,
      quality: options.quality,
      resolution: this.describeResolution(options.resolution),
      background: options.background?.kind ?? 'video',
      audio: options.audio ?? 'keep',
    };
  }

  private compositionProperties(): TelemetryEventProperties {
    const { shots, audio, outputFrame, colorGrade } = this.editorStore.snapshot();
    return this.compositionDescriber.describe({ shots, audio, outputFrame, colorGrade });
  }

  private audioMixProperties(audioMix: ExportAudioMixOutcome | null): TelemetryEventProperties {
    return {
      audio_mix_layers: audioMix?.layerCount ?? 0,
      audio_mix_files_unavailable: audioMix?.unavailableFileCount ?? 0,
      audio_mix_codec: audioMix?.codec ?? null,
      audio_mix_dropped: audioMix?.droppedReason ?? null,
      audio_mix_input_fallback: audioMix?.inputFallbackError ?? null,
    };
  }

  /**
   * Describes the decoder the render ran through. Both fields are
   * `null` when the run ended before a decoder was chosen, which is
   * what tells an early failure apart from a decode-time one.
   */
  private decoderProperties(selection: VideoFrameDecoderSelection | null): TelemetryEventProperties {
    return {
      video_decoder: selection?.kind ?? null,
      video_codec: selection?.inputCodec ?? null,
    };
  }

  /**
   * Describes the encoder the render ran through. `video_encoder_fallback`
   * is `software` when the default encoder refused its probe frame and
   * the run moved to software, `unavailable` when software refused it
   * too, `none` when the default took it. All `null` when the run ended
   * before an encoder was chosen.
   */
  private encoderProperties(selection: VideoEncoderSelection | null): TelemetryEventProperties {
    return {
      video_encoder_acceleration: selection?.acceleration ?? null,
      video_encoder_fallback: selection === null ? null : this.describeEncoderFallback(selection),
    };
  }

  private describeEncoderFallback(selection: VideoEncoderSelection): 'none' | 'software' | 'unavailable' {
    if (selection.defaultEncoderFailure === null) return 'none';
    return selection.softwareEncoderFailure === null ? 'software' : 'unavailable';
  }

  /**
   * Whether the page was hidden at some point of the run, and whether it
   * was when the run ended: a download that starts on a hidden page is
   * the one most easily missed.
   */
  private visibilityProperties(visibility: VisibilitySpan | null): TelemetryEventProperties {
    return {
      was_hidden: visibility?.wasHidden ?? null,
      visibility_state: visibility?.currentState ?? null,
    };
  }

  private sourceProperties(): TelemetryEventProperties {
    const { video } = this.editorStore.snapshot();
    return {
      source_width: video.layout?.width ?? null,
      source_height: video.layout?.height ?? null,
      source_duration_s: video.duration,
      // Read off the committed identity rather than the file, which a
      // project mid-download does not have and a rotted pick no longer
      // describes.
      source_size_mb: video.size === null ? null : this.megabytes(video.size),
    };
  }

  private megabytes(bytes: number): number {
    return Math.round((bytes / (1024 * 1024)) * 10) / 10;
  }

  private totalCustomizedCount(sheets: readonly Sheet[]): number {
    let count = 0;
    for (const sheet of sheets) count += this.customizationDiff.diff(sheet).length;
    return count;
  }

  private describeResolution(resolution: ExportResolution): string {
    if (resolution === 'original') return 'original';
    return `${resolution.width}x${resolution.height}`;
  }
}
