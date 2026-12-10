import type { OwnedGraphicClip } from '@core/graphics/domain/OwnedGraphicClip';

/** Opens a video file as a clip a graphic is handed. */
export interface GraphicClipOpener {
  /** `file` as a clip, its time counted from its first frame. Rejects when it holds no video this browser decodes. */
  open(file: Blob): Promise<OwnedGraphicClip>;
}
