import type { Input, VideoSample, VideoSampleSink } from 'mediabunny';
import type { OwnedGraphicClip } from '@core/graphics/domain/OwnedGraphicClip';

// A time this far past the frame shown is reached by seeking rather than by decoding every frame on the way.
const READ_THROUGH_SEC = 1;
// The last time asked that still falls on the clip's last frame: its end itself is past it.
const BEFORE_END_SEC = 1e-3;

/**
 * A clip decoded by mediabunny, frame by frame as its times are asked:
 * read on in order while they move forward a little, which lets the
 * decoder work ahead, and sought afresh when they jump back or far ahead.
 */
export class MediabunnyGraphicClip implements OwnedGraphicClip {
  private shown: VideoSample | null = null;
  private following: AsyncGenerator<VideoSample, void, unknown> | null = null;
  // Read to its end: the frame shown is its last, held for any later time.
  private ranOut = false;
  private closed = false;

  constructor(
    private readonly input: Input,
    private readonly sink: VideoSampleSink,
    private readonly firstSec: number,
    readonly durationSec: number,
  ) {}

  async frameAt(sec: number): Promise<VideoFrame> {
    if (this.closed) throw new Error('The clip was closed');
    const at = this.firstSec + Math.min(Math.max(0, sec), Math.max(0, this.durationSec - BEFORE_END_SEC));
    if (!this.reachesInOrder(at)) await this.seek(at);
    await this.readOn(at);
    if (this.shown === null) throw new Error(`The clip has no frame at ${sec} s`);
    return this.shown.toVideoFrame();
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.shown?.close();
    this.shown = null;
    void this.following?.return();
    this.following = null;
    this.input.dispose();
  }

  private reachesInOrder(at: number): boolean {
    if (this.shown === null || at < this.shown.timestamp) return false;
    if (this.following === null) return this.ranOut;
    return at <= this.shown.timestamp + this.shown.duration + READ_THROUGH_SEC;
  }

  private async seek(at: number): Promise<void> {
    await this.following?.return();
    this.ranOut = false;
    this.show(await this.sink.getSample(at));
    this.following = this.shown === null ? null : this.sink.samples(this.shown.timestamp + this.shown.duration);
  }

  /** Reads on until the frame shown is the one at `at`, or the clip runs out, its last frame staying. */
  private async readOn(at: number): Promise<void> {
    while (this.shown !== null && this.following !== null && at >= this.shown.timestamp + this.shown.duration) {
      const next = await this.following.next();
      if (next.done) {
        this.following = null;
        this.ranOut = true;
        return;
      }
      this.show(next.value);
    }
  }

  private show(sample: VideoSample | null): void {
    if (sample === this.shown) return;
    this.shown?.close();
    this.shown = sample;
  }
}
