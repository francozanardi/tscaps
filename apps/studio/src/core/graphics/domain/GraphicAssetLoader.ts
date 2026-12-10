import type { GraphicAssetReference } from '@core/graphics/domain/GraphicAssetReference';
import type { OpenedGraphicAssets } from '@core/graphics/domain/OpenedGraphicAssets';

/** Reads the files a graphic names, as its code is handed them. */
export interface GraphicAssetLoader {
  /**
   * The files `references` name, by the same names, in the same order.
   * One missing or unreadable as its kind is left out and said in
   * `messages`; this never rejects for one file.
   */
  open(references: Readonly<Record<string, GraphicAssetReference>>): Promise<OpenedGraphicAssets>;
}
