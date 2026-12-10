import type { RenderTimeMap } from '@tscaps/engine';
import type { PreviewShownFrame } from '@core/preview/domain/PreviewShownFrame';

/**
 * {@link PreviewShownFrame} of a `<video>` element, told by
 * `requestVideoFrameCallback`: the media time of each frame the element
 * presents, read as output time through the cuts as they stand when
 * read. Listeners run inside that callback, where drawing the element
 * draws the frame just presented.
 *
 * Knows no frame where the browser has no such callback, before
 * {@link start}, after {@link stop}, and from the moment the element
 * empties until it presents again.
 */
export class VideoFrameCallbackShownFrame implements PreviewShownFrame {
  private shownSourceSec: number | null = null;
  private callbackId: number | null = null;
  private readonly listeners = new Set<() => void>();

  constructor(
    private readonly element: HTMLVideoElement,
    private readonly readTimeMap: () => RenderTimeMap,
  ) {}

  /** Starts following the frames the element presents; a second call does nothing. */
  start(): void {
    if (this.callbackId !== null || typeof this.element.requestVideoFrameCallback !== 'function') return;
    this.element.addEventListener('emptied', this.forget);
    this.requestNext();
  }

  /** Stops following them, and forgets the last one. */
  stop(): void {
    if (this.callbackId !== null) this.element.cancelVideoFrameCallback(this.callbackId);
    this.callbackId = null;
    this.element.removeEventListener('emptied', this.forget);
    this.forget();
  }

  outputTimeSec(): number | null {
    return this.shownSourceSec === null ? null : this.readTimeMap().toOutputTime(this.shownSourceSec);
  }

  onShown(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private requestNext(): void {
    this.callbackId = this.element.requestVideoFrameCallback(this.onPresented);
  }

  private readonly onPresented = (_now: DOMHighResTimeStamp, metadata: VideoFrameCallbackMetadata): void => {
    this.requestNext();
    this.shownSourceSec = metadata.mediaTime;
    for (const listener of [...this.listeners]) listener();
  };

  private readonly forget = (): void => {
    this.shownSourceSec = null;
  };
}
