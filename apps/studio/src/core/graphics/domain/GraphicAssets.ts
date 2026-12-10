import type { GraphicAsset } from '@core/graphics/domain/GraphicAsset';

/** The files handed to one graphic, by the name its code reads them by; scripts run in the order listed. */
export type GraphicAssets = Readonly<Record<string, GraphicAsset>>;

/** No files: what a graphic that declares none is handed. */
export const NO_GRAPHIC_ASSETS: GraphicAssets = Object.freeze({});
