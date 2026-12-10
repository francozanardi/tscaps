import { useMemo } from 'react';
import { useEditorState } from '@ui/_shared/hooks/useEditorState';
import type { CameraPicture } from '@ui/pages/editor/features/shots/camera/CameraPanel';

/** What a shot's camera is placed on, as the output frame cuts the video. */
export interface ShotCameraPictureView {
  readonly picture: CameraPicture;
  /** Where a framing is placed until it is aimed: where the frame crops the video, or its middle. */
  readonly frameShare: { readonly x: number; readonly y: number };
  /** The axis the output frame crops the video along; null where it crops nothing. */
  readonly croppedAxis: 'x' | 'y' | null;
}

const CENTRED = { x: 0.5, y: 0.5 };

/**
 * The picture a shot's camera is picked on, the same for every shot:
 * the whole video where a filled output frame crops it, which a shot's
 * camera can look at all of along that axis; the frame as composed
 * otherwise.
 */
export function useShotCameraPicture(): ShotCameraPictureView {
  const { outputFrame, frameLayout, video } = useEditorState();
  const frameShare = useMemo(
    () => (outputFrame.fit === 'fill' && !outputFrame.isOriginal() ? outputFrame.position : CENTRED),
    [outputFrame],
  );
  const frameAspect = frameLayout !== null && frameLayout.height > 0 ? frameLayout.width / frameLayout.height : 16 / 9;
  const croppedAxis = outputFrame.croppedAxis(video.layout);
  const videoAspect = video.layout !== null && video.layout.height > 0 ? video.layout.width / video.layout.height : frameAspect;
  const picture = useMemo<CameraPicture>(() => {
    if (croppedAxis === null) {
      const fitted = outputFrame.fit === 'fit' && !outputFrame.isOriginal();
      const posterFit = !fitted ? 'cover' as const : outputFrame.backdrop === 'blur' ? 'contain-blur' as const : 'contain-black' as const;
      return { aspect: frameAspect, span: { x: 1, y: 1 }, posterFit };
    }
    const across = croppedAxis === 'x' ? videoAspect / frameAspect : frameAspect / videoAspect;
    return { aspect: videoAspect, span: croppedAxis === 'x' ? { x: across, y: 1 } : { x: 1, y: across }, posterFit: 'cover' };
  }, [croppedAxis, frameAspect, videoAspect, outputFrame]);
  return { picture, frameShare, croppedAxis };
}
