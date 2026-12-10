import type { AudioMixDropReason } from '@tscaps/engine';
import { AudioMix } from '@core/audio-mix/domain/AudioMix';
import type { AudioMixEncodeSupport } from '@core/export/domain/AudioMixEncodeSupport';
import type { PlannedSoundtrack } from '@core/export/domain/PlannedSoundtrack';
import type { ExportVideoOptions } from '@core/export/actions/ExportVideoAction';
import type { ExportRenderPlan } from '@core/export/services/ExportRenderPlanner';
import type { ExportAudioMixOutcome } from '@core/export/services/ExportRunTelemetry';

/**
 * Settles, before a run starts, what becomes of a project's sound: the
 * soundtrack the render mixes and what it is written with, and what
 * becomes of the video's own sound. Every host that renders a project
 * asks this, so a file made on another machine carries the sound the
 * editor's own export would have.
 *
 * The project's soundtrack goes wherever the video's own sound goes. A
 * soundtrack no codec can be written with here is left out, and the
 * video's own sound is then written as it would be without one. The
 * video's own sound turned all the way down is left out of the file
 * rather than mixed to silence; any other level than its own, overall
 * or in a shot, is mixed, sounds added or not.
 */
export class ExportSoundtrackPlanner {

  constructor(private readonly encodeSupport: AudioMixEncodeSupport) {}

  /**
   * The soundtrack this run carries, or null when it is meant to carry
   * none: the project has no clip and leaves the video's own sound at
   * its level or all the way down, or the export leaves the sound out.
   *
   * A level alone that no codec can write is not worth saying anything
   * about: the video's own sound goes in at its own level, as it would
   * without a soundtrack.
   */
  async plan(options: ExportVideoOptions, audio: AudioMix): Promise<PlannedSoundtrack | null> {
    if (options.audio === 'discard' || !this.isMixed(audio)) return null;
    const hasSounds = audio.hasSounds();
    const codec = await this.encodeSupport.codecFor(options.format);
    if (codec === null) {
      return hasSounds ? { mix: AudioMix.empty(), hasSounds, codec, droppedReason: 'no-encodable-target-codec' } : null;
    }
    return { mix: audio, hasSounds, codec, droppedReason: null };
  }

  /** What becomes of the video's own sound: left out when the export or the soundtrack turns it off. */
  inputAudioOf(options: ExportVideoOptions, audio: AudioMix): 'keep' | 'discard' | undefined {
    return audio.sourceVolume === 0 ? 'discard' : options.audio;
  }

  /** What a finished run reports about its soundtrack, or null for a run that was meant to carry none. */
  outcomeOf(
    soundtrack: PlannedSoundtrack | null,
    plan: ExportRenderPlan,
    droppedReason: AudioMixDropReason | null,
    inputFallbackError: string | null,
  ): ExportAudioMixOutcome | null {
    if (soundtrack === null) return null;
    return {
      layerCount: plan.audioMix?.layers.length ?? 0,
      unavailableFileCount: plan.unavailableAudio.length,
      codec: soundtrack.codec,
      droppedReason,
      inputFallbackError,
    };
  }

  /**
   * Whether `audio` asks for a mix: sounds to add, or the video's own
   * sound above silence and off its own level, all along or in a shot.
   */
  private isMixed(audio: AudioMix): boolean {
    return audio.hasSounds() || (audio.sourceVolume > 0 && (audio.sourceVolume !== 1 || audio.hasShotVideoVolumes()));
  }
}
