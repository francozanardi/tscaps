/**
 * What the message after an export offers about its file:
 * - `first`: to download it again; nobody asked yet.
 * - `again`: to download it again, and to write for help; asked before.
 * - `choose-location`: to save it where the person chooses, and to write
 *   for help; asked before, and the save dialog can open here.
 * - `saved-where-chosen`: nothing more; a copy was saved where the person chose.
 */
export type DownloadAgainOffer = 'first' | 'again' | 'choose-location' | 'saved-where-chosen';
