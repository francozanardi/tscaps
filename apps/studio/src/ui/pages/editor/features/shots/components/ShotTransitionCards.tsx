import { Ban } from 'lucide-react';
import { SHOT_TRANSITION_KINDS, type ShotTransitionKind } from '@core/shots/domain/ShotTransition';
import { AnimationCardGrid } from '@ui/_shared/components/element-fields/AnimationCardGrid';
import { ElementAnimationCard } from '@ui/_shared/components/element-fields/ElementAnimationCard';
import { ShotTransitionIcon } from '@ui/pages/editor/features/shots/components/ShotTransitionIcon';

interface ShotTransitionCardsProps {
  /** The kind picked, null for a plain cut, or undefined where none reads as picked (cuts that differ). */
  selected: ShotTransitionKind | null | undefined;
  /** A kind, or null for a plain cut. */
  onPick: (kind: ShotTransitionKind | null) => void;
}

export const SHOT_TRANSITION_LABELS: Readonly<Record<ShotTransitionKind, string>> = {
  'flash': 'Flash',
  'fade-white': 'Dip to white',
  'fade-black': 'Dip to black',
  'blur': 'Blur',
  'whip': 'Whip',
  'whip-up': 'Whip up',
  'spin': 'Spin',
  'shake': 'Shake',
  'glitch': 'Glitch',
  'wipe': 'Wipe',
  'iris': 'Iris',
};

const GLYPH_SIZE = 22;
const ICON_SIZE = 48;

/** The kinds of transition as cards in the motion cards' language, *None* first. */
export function ShotTransitionCards({ selected, onPick }: ShotTransitionCardsProps) {
  return (
    <AnimationCardGrid label="Transition" fixedColumns>
      <ElementAnimationCard
        label="None"
        selected={selected === null}
        icon={<Ban size={GLYPH_SIZE} strokeWidth={1.5} />}
        onSelect={() => onPick(null)}
      />
      {SHOT_TRANSITION_KINDS.map((kind) => (
        <ElementAnimationCard
          key={kind}
          label={SHOT_TRANSITION_LABELS[kind]}
          selected={selected === kind}
          icon={<ShotTransitionIcon kind={kind} size={ICON_SIZE} />}
          onSelect={() => onPick(kind)}
        />
      ))}
    </AnimationCardGrid>
  );
}
