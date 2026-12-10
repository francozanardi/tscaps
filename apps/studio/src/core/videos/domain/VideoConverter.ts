import type { VideoConversionReason } from '@core/videos/domain/VideoConversionReason';

/** What converting a source is expected to take, read from its container without decoding it. */
export interface VideoConversionEstimate {
  readonly seconds: number;
  /** Every frame's pixels added up: how much picture the conversion decodes. */
  readonly decodedPixels: number;
}

/**
 * Re-encodes a source into an H.264 MP4 this browser reads, at the
 * source's own size and frame rate, playing the way its container
 * says: whatever stretches its edit lists leave out of the picture or
 * the sound are left out of the result. The result is meant to replace
 * the source for everything after it: preview, transcription, storage
 * and export.
 */
export interface VideoConverter {
  /** `null` when the source's container cannot be read. */
  estimate(source: File): Promise<VideoConversionEstimate | null>;

  /**
   * Resolves to the converted file, named after the source. `reason`
   * says why it is converted: a source whose codec this browser cannot
   * decode is decoded in software. Reports progress in `[0, 1]`.
   * Rejects with `VideoConversionFailedError`.
   *
   * Stops once `signal` aborts, at the next frame, and rejects with
   * what stopped it rather than a failure: the caller that aborted knows
   * why. Nothing of the partial conversion is kept.
   */
  convert(
    source: File,
    reason: VideoConversionReason,
    onProgress: (fraction: number) => void,
    signal: AbortSignal,
  ): Promise<File>;
}
