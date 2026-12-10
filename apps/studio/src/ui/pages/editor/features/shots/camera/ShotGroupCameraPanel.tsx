import { memo, useMemo } from 'react';
import { Info } from 'lucide-react';
import { ElementAnimationScope } from '@core/elements/domain/ElementAnimationScope';
import { ShotVideoLayerId } from '@core/shots/domain/ShotVideoLayerId';
import { ShotLayerLabels } from '@presentation/shots/services/ShotLayerLabels';
import { useRenderTimeMap } from '@ui/_shared/contexts/modules/CutsContext';
import { useShots } from '@ui/_shared/contexts/modules/ShotsContext';
import { useEditorState } from '@ui/_shared/hooks/useEditorState';
import { CameraPanel } from '@ui/pages/editor/features/shots/camera/CameraPanel';
import { useShotCameraPicture } from '@ui/pages/editor/features/shots/hooks/useShotCameraPicture';
import { useShotFrame } from '@ui/pages/editor/features/shots/hooks/useShotFrame';
import { useShotMoment } from '@ui/pages/editor/features/shots/hooks/useShotMoment';
import { useVideoFrameSampler } from '@ui/pages/editor/features/shots/hooks/useVideoFrameSampler';

/** One of the shots edited together: where it starts and where its own video stops being drawn, in source time. */
interface GroupedShot {
  readonly shotId: string;
  readonly startSec: number;
  /** Null where the video's length is not known yet. */
  readonly videoEndSec: number | null;
}

interface ShotGroupCameraPanelProps {
  /** The shots picked together, in the panel's order. */
  shots: ReadonlyArray<GroupedShot>;
}

const LABELS = new ShotLayerLabels();
const NOTICE_CLASS = 'flex items-start gap-1.5 mb-2 rounded-sm bg-surface-2 px-2.5 py-2 text-xs text-fg-secondary';

/**
 * The camera of several shots, set on all of them at once. A preset
 * is picked on every shot; where, and how close, it looks, and how its
 * move goes, is written on each shot whose camera is on screen for it:
 * the shot's own, or that of a picked shot whose video runs over it. A
 * picked shot drawn by the video of a shot not picked gets a camera of
 * its own once one of these is set.
 *
 * Shown on a frame of the first of them, with its values. Where they do
 * not share a camera, a notice names the shots that have one of their
 * own, which a pick replaces. Following a person is each shot's own,
 * and so is not offered here.
 */
export const ShotGroupCameraPanel = memo(function ShotGroupCameraPanel({ shots: grouped }: ShotGroupCameraPanelProps) {
  const state = useEditorState();
  const { services } = useShots();
  const timeMap = useRenderTimeMap();
  const sampler = useVideoFrameSampler();
  const { picture, frameShare } = useShotCameraPicture();
  const partition = useMemo(() => services.materializer.materializeFrom(state), [services, state]);
  const pickedIds = useMemo(() => new Set(grouped.map(({ shotId }) => shotId)), [grouped]);
  // A picked shot whose video another picked shot draws is set through that one.
  const edited = useMemo(() => grouped.filter(({ shotId }) => {
    const owner = partition.videoShotOf(shotId);
    return owner === null || owner.id === shotId || !pickedIds.has(owner.id);
  }), [grouped, partition, pickedIds]);
  const shown = edited[0] ?? grouped[0]!;
  const shownEndSec = shown.videoEndSec ?? state.video.duration;
  const moment = useShotMoment(shown.startSec, shownEndSec);
  const poster = useShotFrame(sampler, state.video.preview?.file ?? state.video.file, moment);
  const targets = useMemo(() => edited.map(({ shotId }) => ({ kind: 'shot' as const, shotId })), [edited]);
  const styleIds = useMemo(() => edited.map(({ shotId }) => ShotVideoLayerId.of(shotId)), [edited]);
  const pickTargets = useMemo(() => grouped.map(({ shotId }) => ({ kind: 'shot' as const, shotId })), [grouped]);
  const notice = useMemo(() => {
    const presets = new Set(styleIds.map((id) => partition.layerStyles.animationOf(id, ElementAnimationScope.CAMERA)?.presetId ?? null));
    if (presets.size < 2) return null;
    const list = partition.list();
    const own = grouped
      .filter(({ shotId }) => partition.hasCamera(shotId) || list.some((shot) => shot.id === shotId && shot.follow !== undefined))
      .map(({ shotId }) => list.findIndex((shot) => shot.id === shotId) + 1);
    const which = LABELS.shotsOf(own);
    return (
      <p className={NOTICE_CLASS} role="status">
        <Info size={13} strokeWidth={2} className="shrink-0 mt-px text-fg-muted" aria-hidden />
        <span>{own.length === 1 ? `${which} has a camera of its own.` : `${which} have a camera of their own.`} Picking one here replaces it.</span>
      </p>
    );
  }, [styleIds, partition, grouped]);
  return (
    <CameraPanel
      targets={targets}
      styleIds={styleIds}
      pickTargets={pickTargets}
      origin="selection"
      notice={notice}
      soundAnchor={null}
      outputStartSec={timeMap.toOutputTime(shown.startSec)}
      outputEndSec={timeMap.toOutputTime(shownEndSec)}
      poster={poster.picture}
      posterReading={poster.reading}
      picture={picture}
      frameShare={frameShare}
    />
  );
});
