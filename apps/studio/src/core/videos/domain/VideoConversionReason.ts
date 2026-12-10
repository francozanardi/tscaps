/**
 * Why a video is converted before the editor works from it:
 *
 * - `unreadable-codec`: this browser cannot decode its video, which the
 *   conversion decodes in software;
 * - `edit-list`: its container cuts stretches out of the video or the
 *   sound that the editor's decoders would play, so picture and sound
 *   drift apart; the conversion leaves them out.
 */
export type VideoConversionReason = 'unreadable-codec' | 'edit-list';
