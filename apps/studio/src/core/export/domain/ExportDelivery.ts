/**
 * Where a finished export's file is once its writer is done with it.
 *
 * - `saved`: the writer already put the file where it belongs (a
 *   program's channel); nothing is left to do.
 * - `download`: the file is held by the app and the caller hands it to a
 *   browser download.
 */
export type ExportDelivery =
  | { readonly kind: 'saved' }
  | { readonly kind: 'download'; readonly file: File };
