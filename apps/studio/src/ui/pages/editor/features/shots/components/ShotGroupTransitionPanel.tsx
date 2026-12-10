import { SHOT_TRANSITION_RECOMMENDED_DURATION_SEC, type ShotTransitionKind } from '@core/shots/domain/ShotTransition';
import { ShotTransitionSanitizer } from '@core/shots/domain/ShotTransitionSanitizer';
import { Slider } from '@ui/_shared/components/controls/fields/Slider';
import { useShots } from '@ui/_shared/contexts/modules/ShotsContext';
import { useEditorState } from '@ui/_shared/hooks/useEditorState';
import { ShotTransitionCards } from '@ui/pages/editor/features/shots/components/ShotTransitionCards';
import { SHOT_TRANSITION_PANEL_CLASS, SHOT_TRANSITION_TITLE_CLASS } from '@ui/pages/editor/features/shots/components/ShotTransitionPanel';
import { useShotTransitionReplay } from '@ui/pages/editor/features/shots/hooks/useShotTransitionReplay';

interface ShotGroupTransitionPanelProps {
  /** The shots whose opening cut is set, in order: never the video's first shot, which no cut opens. */
  shotIds: ReadonlyArray<string>;
}

const HINT_CLASS = 'm-0 text-2xs text-fg-faint leading-snug';

/**
 * How the picture passes into each of several shots, set on all their
 * cuts at once: the cards a single cut offers, then how long it takes.
 * Where the cuts do not share a kind, none reads as picked and the
 * length waits for one. A pick comes with its kind's sound on each cut,
 * except one whose sound was taken off; the sounds themselves are each
 * cut's own and are edited there. Picking plays the first cut again.
 */
export function ShotGroupTransitionPanel({ shotIds }: ShotGroupTransitionPanelProps) {
  const { actions } = useShots();
  const { shots } = useEditorState();
  const replay = useShotTransitionReplay(shotIds[0] ?? '');
  const transitions = shotIds.map((shotId) => shots.list().find((shot) => shot.id === shotId)?.transition ?? null);
  const kinds = new Set(transitions.map((transition) => transition?.kind ?? null));
  const shared = kinds.size === 1 ? transitions[0]! : undefined;
  const pick = (kind: ShotTransitionKind | null) => {
    if (kind === null) {
      actions.setTransition.executeOn(shotIds, null);
      return;
    }
    const durationSec = shared?.kind === kind ? shared.durationSec : SHOT_TRANSITION_RECOMMENDED_DURATION_SEC[kind];
    actions.setTransition.executeOn(shotIds, { kind, durationSec });
    replay();
  };
  return (
    <div className={SHOT_TRANSITION_PANEL_CLASS}>
      <p className={SHOT_TRANSITION_TITLE_CLASS}>Transition</p>
      <p className={HINT_CLASS}>
        {shotIds.length === 1 ? 'Into 1 shot.' : `Into ${shotIds.length} shots.`}
        {shared === undefined && ' They have different transitions.'}
      </p>
      <ShotTransitionCards selected={shared === undefined ? undefined : shared?.kind ?? null} onPick={pick} />
      {shared !== undefined && shared !== null && (
        <Slider
          label="Duration"
          value={shared.durationSec}
          min={ShotTransitionSanitizer.MIN_DURATION_SEC}
          max={ShotTransitionSanitizer.MAX_DURATION_SEC}
          step={0.05}
          unit="s"
          onChange={(durationSec) => actions.setTransition.executeOn(shotIds, { ...shared, durationSec })}
        />
      )}
    </div>
  );
}
