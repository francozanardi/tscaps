import type { EditorStore } from '@core/editor/store/EditorStore';
import type { ShotGraphicTelemetryReporter } from '@core/shots/services/ShotGraphicTelemetryReporter';
import type { GraphicPreset } from '@core/graphics/domain/GraphicPreset';
import type { Shot } from '@core/shots/domain/Shot';
import type { ShotGraphicLayer } from '@core/shots/domain/ShotLayer';
import type { ShotGraphicPresetApplier } from '@core/shots/services/ShotGraphicPresetApplier';
import type { ShotPartitionMaterializer } from '@core/shots/services/ShotPartitionMaterializer';

/**
 * Puts `preset`'s graphic on top of everything a shot draws, as the
 * preset ships (`ShotGraphicPresetApplier`): its box, the motion it
 * recommends and the sounds it brings. Over shots picked together, one
 * graphic shows over each stretch of consecutive picked shots, from the
 * first through the last, entering once.
 *
 * Materialises the proposal first where the partition is still one,
 * and commits the previous state so each call is one undo step.
 */
export class AddShotGraphicAction {
  constructor(
    private readonly store: EditorStore,
    private readonly materializer: ShotPartitionMaterializer,
    private readonly presets: ShotGraphicPresetApplier,
    private readonly telemetry: ShotGraphicTelemetryReporter,
  ) {}

  /** Adds the graphic to the shot `shotId`. Answers the new layer's id, or null where the shot is gone. */
  execute(shotId: string, preset: GraphicPreset): string | null {
    const current = this.materializer.materializeFrom(this.store.snapshot());
    const layer: ShotGraphicLayer = { id: crypto.randomUUID(), graphic: preset.graphic };
    const added = current.withLayerAdded(shotId, layer);
    if (added.findLayer(layer.id) === null) return null;
    const applied = this.presets.applied(added, this.store.snapshot().audio, layer, preset);
    this.store.commit('Add graphic');
    this.store.patch({ shots: applied.shots, audio: applied.audio });
    this.telemetry.graphicAdded(preset, current.list()[0]?.id === shotId, 'shot', 1);
    return layer.id;
  }

  /**
   * Adds the graphic over the shots `shotIds`, one per stretch of them
   * that follow each other. Answers the new layers' ids in the order of
   * their shots; empty where the partition holds none of the shots.
   */
  overShots(shotIds: ReadonlyArray<string>, preset: GraphicPreset): ReadonlyArray<string> {
    const current = this.materializer.materializeFrom(this.store.snapshot());
    let shots = current;
    let audio = this.store.snapshot().audio;
    const added: Array<{ readonly layerId: string; readonly stretch: ReadonlyArray<Shot> }> = [];
    for (const stretch of current.stretchesOf(shotIds)) {
      const layer: ShotGraphicLayer = { id: crypto.randomUUID(), graphic: preset.graphic };
      const applied = this.presets.applied(shots.withLayerAdded(stretch[0]!.id, layer), audio, layer, preset);
      shots = stretch.length > 1 ? applied.shots.withLayerThrough(layer.id, stretch[stretch.length - 1]!.id) : applied.shots;
      audio = applied.audio;
      added.push({ layerId: layer.id, stretch });
    }
    if (added.length === 0) return [];
    this.store.commit('Add graphic');
    this.store.patch({ shots, audio });
    const firstShotId = current.list()[0]?.id;
    for (const { stretch } of added) this.telemetry.graphicAdded(preset, stretch[0]!.id === firstShotId, 'selection', stretch.length);
    return added.map(({ layerId }) => layerId);
  }
}
