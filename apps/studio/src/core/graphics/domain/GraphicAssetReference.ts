import type { GraphicAsset } from '@core/graphics/domain/GraphicAsset';

/** How a file is handed to a graphic: as a picture, a clip, parsed JSON, text, bytes, or a script it runs. */
export type GraphicAssetKind = GraphicAsset['kind'];

/**
 * A file of the project a graphic is handed under a name, and how: a
 * `picture` is a picture of the project, a `clip` one of its videos, and
 * the other kinds a file read as data.
 */
export interface GraphicAssetReference {
  readonly mediaId: string;
  readonly kind: GraphicAssetKind;
}
