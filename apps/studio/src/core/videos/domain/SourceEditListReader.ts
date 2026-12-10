import type { SourceEditLists } from '@core/videos/domain/SourceEditLists';

/**
 * Reads the edit lists a video file carries for its first video and
 * first audio track. Never rejects: a file it cannot read, or one in a
 * container without edit lists, reads as having none.
 */
export interface SourceEditListReader {
  read(source: Blob): Promise<SourceEditLists>;
}
