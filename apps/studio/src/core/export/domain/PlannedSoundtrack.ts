import type { AudioMixDropReason } from '@tscaps/engine';
import type { AudioMix } from '@core/audio-mix/domain/AudioMix';

/** The soundtrack a run is meant to carry, as settled before it starts. */
export interface PlannedSoundtrack {
  /** What the render mixes: the project's, or the empty mix when it cannot be written here. */
  readonly mix: AudioMix;
  /** Whether the project's soundtrack adds sounds (clips, a layer's own sound), rather than only changing the video's own. */
  readonly hasSounds: boolean;
  /** The codec it is to be written with; null when none can be. */
  readonly codec: string | null;
  /** Why it is left out before the run, or null when it goes in. */
  readonly droppedReason: AudioMixDropReason | null;
}
