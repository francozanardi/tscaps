import type { PreprocessingProgressStatus } from '@core/preprocessing/domain/PreprocessingProgressStatus';
import type { VideoConversionOffer } from '@core/preprocessing/domain/VideoConversionOffer';
import type { VideoConversionReason } from '@core/videos/domain/VideoConversionReason';

const OFFER_REASONS: Readonly<Record<VideoConversionReason, string>> = {
  'unreadable-codec': 'this browser cannot read its video format (HEVC, for example)',
  'edit-list': 'its file keeps parts cut out in another app, which would put the picture out of sync with the sound',
};

/**
 * Says, for an agent waiting on a video being prepared, the step the
 * editor is at: a conversion question waiting on the person, the model
 * download, the transcription and the rest, with how far along when it
 * is known. Null once nothing is under way.
 */
export class VideoPreparationStepWording {
  /** `model` names the Whisper model a download fetches. */
  step(status: PreprocessingProgressStatus, offer: VideoConversionOffer | null, model: string): string | null {
    if (offer !== null) {
      return `the editor is asking the person whether to convert the video, because ${OFFER_REASONS[offer.reason]}. `
        + 'It waits for their answer in the editor page: ask them to answer there';
    }
    if (!status.active || status.phase === null) return null;
    const done = this.percent(status.rawProgress);
    switch (status.phase) {
      case 'converting': return `converting the video in the browser so the editor can read it${done}`;
      case 'queued': return 'waiting for another transcription in this browser to finish';
      case 'audio-extract': return `extracting the audio${done}`;
      case 'model-download': return `downloading the Whisper model "${model}"${done}, which the browser does not have yet; transcribing starts after it`;
      case 'inferring': return `transcribing the speech${done}`;
      case 'preview-proxy': return `preparing the video for smooth playback in the editor${done}`;
      case 'complete': return null;
    }
  }

  /** ` (40%)`, or nothing while no progress is known. */
  private percent(raw: number): string {
    return raw > 0 ? ` (${Math.round(raw * 100)}%)` : '';
  }
}
