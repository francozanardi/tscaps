import type { GraphicAssets } from '@core/graphics/domain/GraphicAssets';
import type { GraphicMessage } from '@core/graphics/domain/GraphicMessage';

/** A graphic's files, read and ready to hand in, held until closed. */
export interface OpenedGraphicAssets {
  readonly assets: GraphicAssets;
  /** What kept a file out, one line each: missing from the project, or unreadable as the kind it is named. */
  readonly messages: ReadonlyArray<GraphicMessage>;
  /** Lets go what they hold: decoded pictures, clips' decoders. Safe to call twice. */
  close(): void;
}
