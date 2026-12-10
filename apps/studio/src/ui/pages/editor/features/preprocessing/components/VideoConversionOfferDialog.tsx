import type { VideoConversionOffer } from '@core/preprocessing/domain/VideoConversionOffer';
import type { VideoConversionReason } from '@core/videos/domain/VideoConversionReason';
import { AppDialog, AppDialogActions } from '@ui/_shared/components/Dialog/AppDialog';
import { BTN_PRIMARY_SM, BTN_SECONDARY_SM } from '@ui/_shared/styles/buttons';

interface VideoConversionOfferDialogProps {
  readonly offer: VideoConversionOffer;
  readonly onAccept: () => void;
  readonly onDecline: () => void;
}

/** What the dialog says about why the video is converted. */
const DESCRIPTION_BY_REASON: Readonly<Record<VideoConversionReason, string>> = {
  'unreadable-codec':
    'This browser cannot read the format of this video. Tscaps can convert it into a format this browser reads. The conversion runs on your device.',
  'edit-list':
    'This video was probably cut in another app. Its file has an edit list with more than one edit, which tscaps does not support yet. We can convert the video to a format tscaps supports. The conversion runs on your device.',
};

/**
 * Asks before converting a video, says why it is offered and how long
 * the conversion should take. Declining ends the run. Closing the
 * dialog declines; a click outside it does not, so a stray click does
 * not decide.
 *
 * A memory-heavy offer adds a warning that names Firefox: it is the one
 * browser that keeps every decoded frame until the conversion ends, and
 * the only one whose offers are marked that way.
 */
export function VideoConversionOfferDialog({ offer, onAccept, onDecline }: VideoConversionOfferDialogProps) {
  return (
    <AppDialog
      open
      onClose={onDecline}
      closeOnOutsideClick={false}
      size="md"
      title="Convert this video?"
      description={DESCRIPTION_BY_REASON[offer.reason]}
    >
      <div className="flex flex-col gap-2 text-sm text-fg-secondary">
        <p className="m-0">{durationSentence(offer.estimatedSeconds)} Keep this tab open until it finishes.</p>
        {offer.memoryHeavy && (
          <p className="m-0">
            Firefox can use several GB of memory to convert a video this long. If your computer runs out of memory,
            Firefox closes this tab. Chrome and Edge need much less memory for this.
          </p>
        )}
      </div>
      <AppDialogActions>
        <button type="button" className={BTN_SECONDARY_SM} onClick={onDecline}>
          Cancel
        </button>
        <button type="button" className={BTN_PRIMARY_SM} onClick={onAccept} autoFocus>
          Convert video
        </button>
      </AppDialogActions>
    </AppDialog>
  );
}

function durationSentence(estimatedSeconds: number | null): string {
  if (estimatedSeconds === null) return 'A long video can take several minutes to convert.';
  if (estimatedSeconds < 60) return 'The conversion should take less than a minute.';
  const minutes = Math.ceil(estimatedSeconds / 60);
  return `The conversion should take about ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`;
}
