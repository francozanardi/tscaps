import type { GraphicClip } from '@core/graphics/domain/GraphicClip';

/** A clip whoever opened it closes once no graphic plays it. */
export interface OwnedGraphicClip extends GraphicClip {
  /** Lets go of its decoder; a frame asked after is refused. Safe to call twice. */
  close(): void;
}
