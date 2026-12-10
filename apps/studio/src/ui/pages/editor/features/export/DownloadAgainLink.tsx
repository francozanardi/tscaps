import { useCallback, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import type { DownloadAgainPlacement } from '@core/export/actions/DownloadExportAgainAction';
import { useExport } from '@ui/_shared/contexts/modules/ExportContext';
import { SUPPORT_EMAIL } from '@ui/_shared/supportEmail';

/** How long a download handed to the browser is answered on the line before it offers the file again. */
const DOWNLOAD_ANSWER_MS = 2500;

interface DownloadAgainLinkProps {
  /** Which message it sits in, reported with the click. */
  readonly placement: DownloadAgainPlacement;
}

/**
 * The quiet last line of the message after an export, offering its video
 * once more to whoever did not get it. A download handed to the browser
 * is answered on the line for a moment, without claiming it is under
 * way, since nothing says whether the browser took it; the save dialog
 * answers for itself, and a copy saved through it is said so for good.
 * After the first request the line also gives the address to write for
 * help. Renders nothing once the project has changed since the export,
 * so the old video is never taken for a new export.
 */
export function DownloadAgainLink({ placement }: DownloadAgainLinkProps) {
  const exports = useExport();
  const offerService = exports.services.downloadAgainOffer;
  const subscribe = useCallback((listener: () => void) => offerService.subscribe(listener), [offerService]);
  const offer = useSyncExternalStore(subscribe, () => offerService.read());
  const [answeredAt, setAnsweredAt] = useState<number | null>(null);
  useEffect(() => {
    if (answeredAt === null) return undefined;
    const timer = window.setTimeout(() => setAnsweredAt(null), DOWNLOAD_ANSWER_MS);
    return () => window.clearTimeout(timer);
  }, [answeredAt]);
  const getItAgain = useCallback(() => {
    if (offer !== 'choose-location') setAnsweredAt(Date.now());
    void exports.actions.downloadAgain.execute(placement).then((outcome) => {
      if (offer === 'choose-location' && outcome === 'downloaded') setAnsweredAt(Date.now());
    });
  }, [exports, placement, offer]);

  if (offer === null) return null;
  if (offer === 'saved-where-chosen') return <Confirmation>Saved where you chose.</Confirmation>;
  if (answeredAt !== null) return <Confirmation>Check your downloads.</Confirmation>;
  return (
    <p className="m-0 text-2xs text-fg-faint leading-snug">
      {offer === 'first' ? 'Didn’t get the video?' : 'Still didn’t get the video?'}{' '}
      <button type="button" onClick={getItAgain} className={LINK}>
        {offer === 'choose-location' ? 'Choose where to save it' : 'Download again'}
      </button>
      {offer !== 'first' && (
        <>
          {' '}or write to{' '}
          <a href={`mailto:${SUPPORT_EMAIL}`} className={LINK}>{SUPPORT_EMAIL}</a>
          .
        </>
      )}
    </p>
  );
}

const LINK = 'p-0 bg-transparent border-0 text-fg-muted underline decoration-fg-faint underline-offset-2 cursor-pointer hover:text-fg-primary focus-visible:outline-none focus-visible:text-fg-primary';

function Confirmation({ children }: { readonly children: ReactNode }) {
  return (
    <p className="m-0 inline-flex items-center gap-1 text-2xs text-fg-muted leading-snug">
      <Check size={12} strokeWidth={2.5} aria-hidden className="shrink-0 text-accent" />
      {children}
    </p>
  );
}
