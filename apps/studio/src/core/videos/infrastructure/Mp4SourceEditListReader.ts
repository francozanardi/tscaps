import type { TimeRange } from '@tscaps/engine';
import { SourceEditLists } from '@core/videos/domain/SourceEditLists';
import type { SourceEditListReader } from '@core/videos/domain/SourceEditListReader';
import { TrackEditList } from '@core/videos/domain/TrackEditList';

/** A box of an MP4 or QuickTime file: its four-letter type and where its contents sit. */
interface Mp4Box {
  readonly type: string;
  readonly contentStart: number;
  readonly end: number;
}

/** One entry of an `elst` box, its duration in the movie's timescale and its media time in the track's. */
interface EditListEntry {
  readonly segmentDuration: number;
  readonly mediaTime: number;
  readonly rateIsOne: boolean;
}

/**
 * Reads edit lists from an MP4 or QuickTime file's `moov` box, found by
 * walking the file's top-level boxes, so only the box headers and the
 * `moov` itself are read, however large the file.
 *
 * The played stretches are placed on the timestamps mediabunny reports
 * for the track: it applies the first edit whose media time is set as
 * an offset, after any empty edits before it, and ignores the rest. A
 * list with an empty edit after that one, a rate other than 1, or
 * stretches that go back or overlap reads as no list.
 */
export class Mp4SourceEditListReader implements SourceEditListReader {

  private static readonly BOX_HEADER_BYTES = 8;
  private static readonly LARGE_BOX_HEADER_BYTES = 16;
  /** Larger than any `moov` of a video a person edits here, which holds a few MB of sample tables at most. */
  private static readonly MAX_MOVIE_BOX_BYTES = 256 * 1024 * 1024;
  /** Edits that meet within this are taken to meet: their times are rounded to two timescales. */
  private static readonly OVERLAP_TOLERANCE_SEC = 0.001;
  private static readonly EMPTY_EDIT = -1;

  async read(source: Blob): Promise<SourceEditLists> {
    try {
      const movie = await this.readMovieBox(source);
      return movie ? this.editListsOf(movie) : new SourceEditLists(null, null);
    } catch (cause) {
      // An unreadable container is the compatibility check's to refuse;
      // read here, it only means there is no list to apply.
      console.warn('[edit-lists] could not read the edit lists', cause);
      return new SourceEditLists(null, null);
    }
  }

  private async readMovieBox(source: Blob): Promise<DataView | null> {
    let offset = 0;
    while (offset + Mp4SourceEditListReader.BOX_HEADER_BYTES <= source.size) {
      const header = new DataView(await source.slice(offset, offset + Mp4SourceEditListReader.LARGE_BOX_HEADER_BYTES).arrayBuffer());
      const type = this.boxType(header, 4);
      if (type === null) return null;
      const measured = this.boxSize(header, 0, source.size - offset);
      if (measured === null) return null;
      const { size, headerBytes } = measured;
      if (type === 'moov') {
        if (size > Mp4SourceEditListReader.MAX_MOVIE_BOX_BYTES) return null;
        return new DataView(await source.slice(offset + headerBytes, offset + size).arrayBuffer());
      }
      offset += size;
    }
    return null;
  }

  private editListsOf(movie: DataView): SourceEditLists {
    const boxes = this.childBoxes(movie, 0, movie.byteLength);
    const movieHeader = boxes.find((box) => box.type === 'mvhd');
    if (!movieHeader) return new SourceEditLists(null, null);
    const movieTimescale = this.timescaleOf(movie, movieHeader);
    const tracks = boxes.filter((box) => box.type === 'trak');
    return new SourceEditLists(
      this.firstTrackEditList(movie, tracks, 'vide', movieTimescale),
      this.firstTrackEditList(movie, tracks, 'soun', movieTimescale),
    );
  }

  private firstTrackEditList(
    movie: DataView,
    tracks: ReadonlyArray<Mp4Box>,
    handler: string,
    movieTimescale: number,
  ): TrackEditList | null {
    for (const track of tracks) {
      const trackBoxes = this.childBoxes(movie, track.contentStart, track.end);
      const media = trackBoxes.find((box) => box.type === 'mdia');
      if (!media) continue;
      const mediaBoxes = this.childBoxes(movie, media.contentStart, media.end);
      const handlerBox = mediaBoxes.find((box) => box.type === 'hdlr');
      const mediaHeader = mediaBoxes.find((box) => box.type === 'mdhd');
      if (!handlerBox || !mediaHeader || this.boxType(movie, handlerBox.contentStart + 8) !== handler) continue;
      const entries = this.editListEntries(movie, trackBoxes);
      return entries ? this.playedStretches(entries, movieTimescale, this.timescaleOf(movie, mediaHeader)) : null;
    }
    return null;
  }

  private editListEntries(movie: DataView, trackBoxes: ReadonlyArray<Mp4Box>): ReadonlyArray<EditListEntry> | null {
    const edits = trackBoxes.find((box) => box.type === 'edts');
    if (!edits) return null;
    const list = this.childBoxes(movie, edits.contentStart, edits.end).find((box) => box.type === 'elst');
    if (!list) return null;
    const version = movie.getUint8(list.contentStart);
    const count = movie.getUint32(list.contentStart + 4);
    const entryBytes = version === 1 ? 20 : 12;
    const entries: EditListEntry[] = [];
    for (let index = 0; index < count; index++) {
      const at = list.contentStart + 8 + index * entryBytes;
      if (at + entryBytes > list.end) return null;
      entries.push(version === 1
        ? {
          segmentDuration: Number(movie.getBigUint64(at)),
          mediaTime: Number(movie.getBigInt64(at + 8)),
          rateIsOne: movie.getInt16(at + 16) === 1 && movie.getInt16(at + 18) === 0,
        }
        : {
          segmentDuration: movie.getUint32(at),
          mediaTime: movie.getInt32(at + 4),
          rateIsOne: movie.getInt16(at + 8) === 1 && movie.getInt16(at + 10) === 0,
        });
    }
    return entries;
  }

  /**
   * Places each edit on the track's decoded timestamps, as mediabunny
   * offsets them, or `null` when the list is not one of plain forward
   * cuts.
   */
  private playedStretches(
    entries: ReadonlyArray<EditListEntry>,
    movieTimescale: number,
    mediaTimescale: number,
  ): TrackEditList | null {
    let emptyBefore = 0;
    let offset: number | null = null;
    const played: TimeRange[] = [];
    for (const entry of entries) {
      if (entry.mediaTime === Mp4SourceEditListReader.EMPTY_EDIT) {
        if (offset !== null) return null;
        emptyBefore += entry.segmentDuration;
        continue;
      }
      if (!entry.rateIsOne) return null;
      offset ??= entry.mediaTime - Math.round((emptyBefore / movieTimescale) * mediaTimescale);
      if (entry.segmentDuration === 0) continue;
      const startSec = (entry.mediaTime - offset) / mediaTimescale;
      const previous = played.at(-1);
      if (previous && startSec < previous.endSec - Mp4SourceEditListReader.OVERLAP_TOLERANCE_SEC) return null;
      played.push({ startSec, endSec: startSec + entry.segmentDuration / movieTimescale });
    }
    return played.length > 0 ? new TrackEditList(played) : null;
  }

  /** `mvhd` and `mdhd` share their layout up to the timescale. */
  private timescaleOf(movie: DataView, header: Mp4Box): number {
    const version = movie.getUint8(header.contentStart);
    return movie.getUint32(header.contentStart + (version === 1 ? 20 : 12));
  }

  private childBoxes(view: DataView, start: number, end: number): ReadonlyArray<Mp4Box> {
    const boxes: Mp4Box[] = [];
    let offset = start;
    while (offset + Mp4SourceEditListReader.BOX_HEADER_BYTES <= end) {
      const type = this.boxType(view, offset + 4);
      const measured = this.boxSize(view, offset, end - offset);
      if (type === null || measured === null || offset + measured.size > end) break;
      boxes.push({ type, contentStart: offset + measured.headerBytes, end: offset + measured.size });
      offset += measured.size;
    }
    return boxes;
  }

  /**
   * A box's size and header length, or `null` when they cannot be read
   * or the size cannot hold the header. A size of 1 means a 64-bit size
   * follows the type; 0 means the box runs to the end of what holds it.
   */
  private boxSize(view: DataView, offset: number, remaining: number): { size: number; headerBytes: number } | null {
    const declared = view.getUint32(offset);
    if (declared === 0) return { size: remaining, headerBytes: Mp4SourceEditListReader.BOX_HEADER_BYTES };
    if (declared !== 1) {
      return declared < Mp4SourceEditListReader.BOX_HEADER_BYTES
        ? null
        : { size: declared, headerBytes: Mp4SourceEditListReader.BOX_HEADER_BYTES };
    }
    if (view.byteLength < offset + Mp4SourceEditListReader.LARGE_BOX_HEADER_BYTES) return null;
    const size = Number(view.getBigUint64(offset + 8));
    return size < Mp4SourceEditListReader.LARGE_BOX_HEADER_BYTES
      ? null
      : { size, headerBytes: Mp4SourceEditListReader.LARGE_BOX_HEADER_BYTES };
  }

  /** The four characters at `offset`, or `null` when they are not printable, as no box type is. */
  private boxType(view: DataView, offset: number): string | null {
    if (offset + 4 > view.byteLength) return null;
    let type = '';
    for (let index = 0; index < 4; index++) {
      const code = view.getUint8(offset + index);
      if (code < 0x20 || code > 0x7e) return null;
      type += String.fromCharCode(code);
    }
    return type;
  }
}
