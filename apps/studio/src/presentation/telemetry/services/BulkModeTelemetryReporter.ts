import type { Telemetry } from '@core/telemetry/domain/Telemetry';

/** What a selection mode picks: the transcript's scenes or words, the shots panel's shots or layers. */
export type BulkTelemetryTarget = 'scenes' | 'words' | 'shots' | 'layers';

export type BulkTelemetryAction =
  | 'tags' | 'style' | 'sheet' | 'behind-actor' | 'visibility' | 'delete'
  | 'camera' | 'graphic' | 'picture' | 'transition' | 'edit-together' | 'remove';

/**
 * Reports what a selection mode was used for, in the transcript or the
 * shots panel: one event on the way in, one the first time each kind of
 * action is applied, and one on the way out carrying how many kinds
 * that was.
 *
 * Each kind reports once per session because styling fans out on
 * every slider step, so a session spent on one colour would otherwise
 * drown out every other session. What the events answer is which
 * actions a selection gets used for, and that survives the cap.
 *
 * The exit event is what separates a session that did something from
 * one that was opened and abandoned, which the action events alone
 * cannot say. It reports when the visitor closes the session; one
 * left open when the tab goes away is not counted.
 */
export class BulkModeTelemetryReporter {

  private readonly reportedActions = new Set<BulkTelemetryAction>();

  constructor(private readonly telemetry: Telemetry) {}

  entered(target: BulkTelemetryTarget): void {
    this.reportedActions.clear();
    this.telemetry.capture('bulk_mode_entered', { target });
  }

  actionApplied(target: BulkTelemetryTarget, action: BulkTelemetryAction, itemCount: number): void {
    if (this.reportedActions.has(action)) return;
    this.reportedActions.add(action);
    this.telemetry.capture('bulk_action_applied', {
      target,
      action,
      item_count: itemCount,
    });
  }

  exited(target: BulkTelemetryTarget): void {
    this.telemetry.capture('bulk_mode_exited', {
      target,
      actions_applied: this.reportedActions.size,
    });
  }
}
