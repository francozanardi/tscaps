import type { PreprocessingProgressStore } from '@core/preprocessing/store/PreprocessingProgressStore';
import type { PreprocessingRun } from '@core/preprocessing/services/PreprocessingRun';
import type { VideoConversionOffer } from '@core/preprocessing/domain/VideoConversionOffer';
import type {
  VideoConversionAnswer,
  VideoConversionOfferCoordinator,
} from '@core/preprocessing/services/VideoConversionOfferCoordinator';
import type {
  VideoConversionAttempt,
  VideoConversionTelemetryReporter,
} from '@core/preprocessing/services/VideoConversionTelemetryReporter';
import type { SourceEditListReader } from '@core/videos/domain/SourceEditListReader';
import type { VideoCompatibilityChecker } from '@core/videos/domain/VideoCompatibilityChecker';
import type { VideoConversionReason } from '@core/videos/domain/VideoConversionReason';
import type { VideoConverter } from '@core/videos/domain/VideoConverter';
import type { VideoSourceMetadata } from '@core/videos/domain/VideoSourceMetadata';
import type { UnsupportedVideoCodecError } from '@core/videos/domain/errors/UnsupportedVideoCodecError';
import { UnsupportedVideoEditListError } from '@core/videos/domain/errors/UnsupportedVideoEditListError';
import { VideoConversionFailedError } from '@core/videos/domain/errors/VideoConversionFailedError';
import type { VideoConversionAvailability } from '@core/videos/services/VideoConversionAvailability';
import type { VideoConversionMemoryRisk } from '@core/videos/services/VideoConversionMemoryRisk';

/** The file a preprocessing run works from. */
export interface AdmittedSource {
  readonly file: File;
  /** `true` when `file` is a conversion of the chosen video rather than the video itself. */
  readonly converted: boolean;
}

/** Why a source is offered a conversion, and the refusal a declined offer raises. */
type ConversionNeed =
  | { readonly reason: 'unreadable-codec'; readonly refusal: UnsupportedVideoCodecError }
  | { readonly reason: 'edit-list'; readonly refusal: UnsupportedVideoEditListError };

/**
 * Decides which file a preprocessing run works from: the run's video,
 * or a conversion of it the reader accepted. A conversion is offered
 * when this browser cannot decode the video and a conversion exists for
 * its codec, or when the video's edit lists leave stretches out of its
 * picture or its sound, which the editor would play anyway, drifting
 * the two apart. The offer says why, how long the conversion should
 * take, and whether it may need more memory than this browser's tab is
 * likely to get.
 *
 * A declined offer for a codec raises the compatibility checker's
 * refusal, as does a refusal no conversion applies to; a declined offer
 * for an edit list raises `UnsupportedVideoEditListError`. An accepted
 * conversion that does not finish, or whose result does not decode
 * either, raises `VideoConversionFailedError`. A conversion reports its progress to
 * the run's own progress, as the `converting` phase.
 *
 * The offer and the conversion belong to the run's editor session.
 * When the session leaves the editor before the reader answers, the
 * offer is taken back so no later screen shows it; when it leaves while
 * an accepted conversion runs, the conversion stops at its next frame.
 * Either way the run is admitted nothing.
 */
export class SourceVideoAdmission {
  constructor(
    private readonly compatibilityChecker: VideoCompatibilityChecker,
    private readonly conversionAvailability: VideoConversionAvailability,
    private readonly memoryRisk: VideoConversionMemoryRisk,
    private readonly converter: VideoConverter,
    private readonly offerCoordinator: VideoConversionOfferCoordinator,
    private readonly telemetryReporter: VideoConversionTelemetryReporter,
    private readonly editListReader: SourceEditListReader,
  ) {}

  /**
   * Resolves to the file `run` works from, or to `null` when the reader
   * left the run's session before answering the offer to convert it, or
   * while the conversion they accepted ran.
   */
  async admit(run: PreprocessingRun, metadata: VideoSourceMetadata | null): Promise<AdmittedSource | null> {
    const source = run.videoFile;
    const need = await this.conversionNeed(source);
    if (need === null) return { file: source, converted: false };
    const attempt: VideoConversionAttempt = {
      source,
      codec: need.reason === 'unreadable-codec' ? need.refusal.codec : metadata?.videoCodec ?? 'unknown',
      metadata,
      offer: await this.offerFor(source, need.reason),
    };
    const answer = await this.askReader(attempt, run);
    if (answer === 'withdrawn') return null;
    if (answer === 'declined') throw need.refusal;
    const converted = await this.convertForSession(attempt, run);
    return converted ? { file: converted, converted: true } : null;
  }

  /**
   * Why `source` should be converted, or `null` when it plays as it is.
   * Raises a refusal of the compatibility checker that no conversion
   * applies to.
   */
  private async conversionNeed(source: File): Promise<ConversionNeed | null> {
    try {
      await this.compatibilityChecker.check(source);
    } catch (refusal) {
      if (!this.conversionAvailability.canConvert(refusal)) throw refusal;
      return { reason: 'unreadable-codec', refusal };
    }
    const editLists = await this.editListReader.read(source);
    return editLists.skipsInside() ? { reason: 'edit-list', refusal: new UnsupportedVideoEditListError() } : null;
  }

  private async offerFor(source: File, reason: VideoConversionReason): Promise<VideoConversionOffer> {
    const estimate = await this.converter.estimate(source);
    return {
      reason,
      estimatedSeconds: estimate?.seconds ?? null,
      memoryHeavy: estimate !== null && this.memoryRisk.isHigh(estimate),
    };
  }

  /**
   * Puts the offer to the reader while the editor shows the run's
   * session, and takes it back if the session leaves the editor first.
   * A withdrawn offer is not reported: nobody declined it.
   */
  private async askReader(attempt: VideoConversionAttempt, run: PreprocessingRun): Promise<VideoConversionAnswer> {
    if (!run.ownsEditor()) return 'withdrawn';
    this.telemetryReporter.reportOffered(attempt);
    const offeredAt = performance.now();
    const answering = this.offerCoordinator.offerAndAwait(attempt.offer);
    run.onSessionEnd(() => this.offerCoordinator.withdraw(attempt.offer));
    const answer = await answering;
    const decisionMs = performance.now() - offeredAt;
    if (answer === 'accepted') this.telemetryReporter.reportAccepted(attempt, decisionMs);
    if (answer === 'declined') this.telemetryReporter.reportDeclined(attempt, decisionMs);
    return answer;
  }

  /** Converts while the run's session lasts: leaving it stops the conversion. */
  private convertForSession(attempt: VideoConversionAttempt, run: PreprocessingRun): Promise<File | null> {
    const sessionEnded = new AbortController();
    run.onSessionEnd(() => sessionEnded.abort());
    return this.convert(attempt, run.progress, sessionEnded.signal);
  }

  /**
   * Resolves to the conversion, or to `null` when `stopped` aborted
   * before it was done. Only a conversion that failed on its own raises.
   */
  private async convert(
    attempt: VideoConversionAttempt,
    progress: PreprocessingProgressStore,
    stopped: AbortSignal,
  ): Promise<File | null> {
    progress.start('converting');
    const startedAt = performance.now();
    let reached = 0;
    try {
      const converted = await this.converter.convert(
        attempt.source,
        attempt.offer.reason,
        (fraction) => {
          reached = fraction;
          progress.setConversionProgress(fraction);
        },
        stopped,
      );
      await this.compatibilityChecker.check(converted);
      this.telemetryReporter.reportCompleted(attempt, converted, performance.now() - startedAt);
      return converted;
    } catch (cause) {
      progress.cancel();
      if (stopped.aborted) {
        this.telemetryReporter.reportAbandoned(attempt, reached, performance.now() - startedAt);
        return null;
      }
      const failure = cause instanceof VideoConversionFailedError ? cause : new VideoConversionFailedError({ cause });
      this.telemetryReporter.reportFailed(attempt, failure, performance.now() - startedAt);
      throw failure;
    }
  }
}
