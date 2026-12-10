import type { GraphicClip } from '@core/graphics/domain/GraphicClip';

/**
 * A file handed to a graphic before its code runs, ready to use: what the
 * graphic finds under the file's name in `tscaps.assets`, or runs.
 *
 * - `picture`: decoded, found as an `ImageBitmap` to draw on a canvas. It
 *   belongs to whoever handed it in, who closes it once no graphic is
 *   open with it; each graphic opened gets its own copy.
 * - `json`: found parsed, parsed inside the graphic's page: a parsed value
 *   is slower to hand over than its text.
 * - `text`: found as a string.
 * - `bytes`: found as an `ArrayBuffer`, a copy of its own.
 * - `script`: run before the graphic's own code, in the order handed in,
 *   and not found in `tscaps.assets`.
 * - `clip`: found as the clip's frame for the time drawn, once the code
 *   declares when it plays (`tscaps.clip(name, { from, loop })`); null
 *   before it starts or when the code never declared it.
 */
export type GraphicAsset =
  | { readonly kind: 'picture'; readonly picture: ImageBitmap }
  | { readonly kind: 'json'; readonly text: string }
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'bytes'; readonly bytes: ArrayBuffer }
  | { readonly kind: 'script'; readonly text: string }
  | { readonly kind: 'clip'; readonly clip: GraphicClip };
