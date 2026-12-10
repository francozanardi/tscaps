/**
 * The frame of the video the host's own picture shows, which is not
 * always the one the playhead is on: the picture changes once per frame
 * of the video, the playhead every animation frame, and a frame that
 * lands is decoded or presented after the playhead reached it.
 */
export interface PreviewShownFrame {
  /** The output time of the frame the host's picture shows; null while it shows none, or where that is not known. */
  outputTimeSec(): number | null;
  /**
   * Calls `listener` each time the host's picture changes to another
   * frame, right after it does and before it reaches the screen.
   * Returns what stops it.
   */
  onShown(listener: () => void): () => void;
}
