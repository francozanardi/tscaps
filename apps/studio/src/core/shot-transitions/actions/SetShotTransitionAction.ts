import type { AudioClipDefaults } from '@core/audio-mix/domain/AudioClipDefaults';
import type { AudioMix } from '@core/audio-mix/domain/AudioMix';
import type { EditorStore } from '@core/editor/store/EditorStore';
import type { ShotEditTelemetryReporter } from '@core/shots/services/ShotEditTelemetryReporter';
import type { ShotPartition } from '@core/shots/domain/ShotPartition';
import type { ShotTransition } from '@core/shots/domain/ShotTransition';
import type { ShotPartitionMaterializer } from '@core/shots/services/ShotPartitionMaterializer';
import type { ShotTransitionSoundSuggestions } from '@core/shot-transitions/domain/ShotTransitionSoundSuggestions';

/**
 * Sets how the picture passes into a shot from the one before it, and
 * whether the transition's suggested sound plays on the cut, as one
 * undo step. A drag of the duration on one shot is one step.
 *
 * The suggested sound is an ordinary effect on the transition (its
 * cut). It is added when asked for, not there yet, and the kind suggests
 * one; it is taken off when the kind changes or the sound is no longer
 * asked for. A plain cut takes every sound on the transition with it.
 * No other sound is touched.
 *
 * Several cuts can be set at once, one undo step for all of them: each
 * keeps or takes its suggested sound as a pick on it alone would.
 */

/** What one cut was, and what it is once written. */
interface WrittenCut {
  readonly shots: ShotPartition;
  readonly audio: AudioMix;
  readonly held: ShotTransition | null;
  readonly kept: ShotTransition | null;
}

const MIXED = 'mixed';

export class SetShotTransitionAction {
  constructor(
    private readonly store: EditorStore,
    private readonly materializer: ShotPartitionMaterializer,
    private readonly suggestions: ShotTransitionSoundSuggestions,
    private readonly defaults: AudioClipDefaults,
    private readonly telemetry: ShotEditTelemetryReporter,
  ) {}

  /** `transition` null makes the cut a plain one, and takes every sound on the transition with it. */
  execute(shotId: string, transition: ShotTransition | null, withSound: boolean): void {
    const state = this.store.snapshot();
    const current = this.materializer.materializeFrom(state);
    const cut = this.written(current, state.audio, shotId, transition, withSound);
    if (cut.shots === current && cut.audio === state.audio) return;
    this.store.commit(transition === null ? 'Remove transition' : 'Change transition', this.lengthOnly([cut], state.audio) ? `shotTransitionLength:${shotId}` : undefined);
    this.store.patch({ shots: cut.shots, audio: cut.audio });
    // A new length or a sound turned on or off is not a pick of a kind, and a length moves with a slider.
    if ((cut.held?.kind ?? null) !== (cut.kept?.kind ?? null)) {
      this.telemetry.transitionSet(cut.kept?.kind ?? null, cut.held?.kind ?? null, withSound, 'shot', 1);
    }
  }

  /**
   * Sets `transition` into each of the shots `shotIds`, as one undo
   * step; the video's first shot, which no cut opens, is left out. Each
   * cut comes with its kind's suggested sound unless the one it holds
   * was taken off (`ShotTransitionSoundSuggestions.keepsSound`). A run of
   * changes to the length alone, on the same shots, is one step.
   */
  executeOn(shotIds: ReadonlyArray<string>, transition: ShotTransition | null): void {
    const state = this.store.snapshot();
    const current = this.materializer.materializeFrom(state);
    const opening = current.list()[0]?.id;
    const targets = shotIds.filter((shotId) => shotId !== opening && current.list().some((shot) => shot.id === shotId));
    let shots = current;
    let audio = state.audio;
    const cuts: WrittenCut[] = [];
    for (const shotId of targets) {
      const held = shots.list().find((shot) => shot.id === shotId)?.transition ?? null;
      const withSound = transition !== null && this.suggestions.keepsSound(audio, shotId, held);
      const cut = this.written(shots, audio, shotId, transition, withSound);
      ({ shots, audio } = cut);
      cuts.push(cut);
    }
    if (shots === current && audio === state.audio) return;
    const key = this.lengthOnly(cuts, state.audio) ? `shotTransitionLength:${targets.join(',')}` : undefined;
    this.store.commit(transition === null ? 'Remove transition' : 'Change transitions', key);
    this.store.patch({ shots, audio });
    const changed = cuts.filter((cut) => (cut.held?.kind ?? null) !== (cut.kept?.kind ?? null));
    if (changed.length === 0) return;
    const previous = new Set(cuts.map((cut) => cut.held?.kind ?? null));
    const previousKind = previous.size === 1 ? [...previous][0]! : MIXED;
    const withSound = transition !== null && targets.some((shotId) => this.suggestions.clipIn(audio, shotId, transition.kind) !== null);
    this.telemetry.transitionSet(transition?.kind ?? null, previousKind, withSound, 'selection', cuts.length);
  }

  /** `shots` and `audio` once the cut into `shotId` is `transition`, with what it was and what it is. */
  private written(shots: ShotPartition, audio: AudioMix, shotId: string, transition: ShotTransition | null, withSound: boolean): WrittenCut {
    const held = shots.list().find((shot) => shot.id === shotId)?.transition ?? null;
    const next = shots.withTransition(shotId, transition);
    const kept = next === shots ? held : transition;
    return {
      shots: next,
      audio: this.withSuggestedSound(this.withoutSuggestedSound(audio, shotId, held, kept, withSound), shotId, kept, withSound),
      held,
      kept,
    };
  }

  /** Whether `cuts` changed only how long their kind lasts, so a drag of the length is one step. */
  private lengthOnly(cuts: ReadonlyArray<WrittenCut>, audio: AudioMix): boolean {
    const last = cuts[cuts.length - 1];
    return last !== undefined && last.audio === audio
      && cuts.every(({ held, kept }) => held !== null && kept !== null && held.kind === kept.kind);
  }

  /**
   * `audio` without the suggested sound of the transition held, unless it
   * stays (same kind, sound still asked for); without every sound on the
   * transition where it goes.
   */
  private withoutSuggestedSound(
    audio: AudioMix,
    shotId: string,
    held: ShotTransition | null,
    transition: ShotTransition | null,
    withSound: boolean,
  ): AudioMix {
    if (held === null) return audio;
    if (transition === null) return audio.withoutClips(this.suggestions.clipsOn(audio, shotId).map((clip) => clip.id));
    if (transition !== null && transition.kind === held.kind && withSound) return audio;
    const clip = this.suggestions.clipIn(audio, shotId, held.kind);
    return clip === null ? audio : audio.withoutClips([clip.id]);
  }

  private withSuggestedSound(audio: AudioMix, shotId: string, transition: ShotTransition | null, withSound: boolean): AudioMix {
    if (transition === null || !withSound || this.suggestions.clipIn(audio, shotId, transition.kind) !== null) return audio;
    const draft = this.suggestions.draftFor(shotId, transition.kind);
    return draft === null ? audio : audio.withClipAdded(this.defaults.clipFrom(crypto.randomUUID(), draft));
  }
}
