import type { RenderTimeMap } from '@tscaps/engine';
import type { FramePainter } from '@core/preview/domain/FramePainter';
import type { PreviewShownFrame } from '@core/preview/domain/PreviewShownFrame';
import type { PreviewVideoFrame } from '@core/preview/domain/PreviewVideoFrame';

/**
 * {@link FramePainter} that paints through another and remembers the
 * frame it painted last, which is the frame its surface shows: the
 * {@link PreviewShownFrame} of a surface that paints its picture itself.
 *
 * The frame is kept in source time and read as output time through the
 * cuts as they stand when read. Listeners run after each paint, the new
 * frame already on the surface. Nothing is shown after {@link clear}.
 */
export class ShownFrameRecordingFramePainter implements FramePainter, PreviewShownFrame {
  private shownSourceSec: number | null = null;
  private readonly listeners = new Set<() => void>();

  constructor(
    private readonly painter: FramePainter,
    private readonly readTimeMap: () => RenderTimeMap,
  ) {}

  setIntrinsicSize(widthPx: number, heightPx: number): void {
    this.painter.setIntrinsicSize(widthPx, heightPx);
  }

  paint(frame: PreviewVideoFrame): void {
    this.painter.paint(frame);
    this.shownSourceSec = frame.timestampSec;
    for (const listener of [...this.listeners]) listener();
  }

  clear(): void {
    this.painter.clear();
    this.shownSourceSec = null;
  }

  outputTimeSec(): number | null {
    return this.shownSourceSec === null ? null : this.readTimeMap().toOutputTime(this.shownSourceSec);
  }

  onShown(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}
