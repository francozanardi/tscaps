import type { ProjectMigration } from '@core/projects/services/migrations/ProjectMigration';

/**
 * v40 → v41: word selection for `isolated-word` captions moves out of
 * `lineSplitterConfig` into a dedicated per-sheet/per-mode derived tagger
 * (`derivedTaggerConfigs`), leaving `{ type: 'isolated-word' }` as a
 * pure tag-driven line splitter.
 *
 * For every sheet (both top-level and inside `captionTracks`) and every
 * entry in `modeLayouts`, any `{ type: 'isolated-word', ...options }`
 * splitter config has its selection options moved into
 * `derivedTaggerConfigs` and is reduced to `{ type: 'isolated-word' }`.
 * Stored documents (top-level and per track) also receive `'isolated-word'`
 * on the sole word of any line already carrying `'isolated-line'`, so
 * `StructureTagger` preserves those isolated lines before the first retag.
 *
 * The splitter's `minPlainSegmentsBetween` is not carried over: spacing
 * the lifted words is an apply-time rule of the template now, decided
 * once rather than on every derivation. A project saved with it keeps the
 * captions it showed plain plain: every word of a caption with no
 * isolated line, in the sections of a sheet that spaced its lifted words,
 * gets the `rest` tag such a rule would have set, and the sheet's
 * isolated-word tagger rules out `rest` words, as the templates that
 * space their lifted words do.
 */
export class ProjectV40ToV41Migration implements ProjectMigration {
  readonly fromVersion = 40;

  migrate(data: Record<string, unknown>): Record<string, unknown> {
    const next: Record<string, unknown> = { ...data };
    const spacing = this.spacingSheetIds(data.sheets);
    if (Array.isArray(data.sheets)) {
      next.sheets = data.sheets.map((sheet) => this.migrateSheet(sheet));
    }
    if (this.isRecord(data.document)) {
      next.document = this.migrateDocument(data.document, spacing);
    }
    if (Array.isArray(data.captionTracks)) {
      next.captionTracks = data.captionTracks.map((track) => this.migrateCaptionTrack(track));
    }
    return next;
  }

  private migrateCaptionTrack(track: unknown): unknown {
    if (!this.isRecord(track)) return track;
    const next: Record<string, unknown> = { ...track };
    const spacing = this.spacingSheetIds(track.sheets);
    if (Array.isArray(track.sheets)) {
      next.sheets = track.sheets.map((sheet) => this.migrateSheet(sheet));
    }
    if (this.isRecord(track.document)) {
      next.document = this.migrateDocument(track.document, spacing);
    }
    return next;
  }

  /** The ids of the sheets whose body splitter kept plain captions between its isolated words. */
  private spacingSheetIds(sheets: unknown): ReadonlySet<string> {
    const ids = new Set<string>();
    if (!Array.isArray(sheets)) return ids;
    for (const sheet of sheets) {
      if (this.isRecord(sheet) && typeof sheet.id === 'string' && this.spacesLiftedWords(sheet)) ids.add(sheet.id);
    }
    return ids;
  }

  private spacesLiftedWords(sheet: Record<string, unknown>): boolean {
    const splitter = sheet.lineSplitterConfig;
    if (!this.isRecord(splitter) || splitter.type !== 'isolated-word') return false;
    return typeof splitter.minPlainSegmentsBetween === 'number' && splitter.minPlainSegmentsBetween > 0;
  }

  private migrateSheet(sheet: unknown): unknown {
    if (!this.isRecord(sheet)) return sheet;
    const { lineSplitterConfig, derivedTaggerConfigs } = this.splitLayout(
      sheet.lineSplitterConfig,
      sheet.derivedTaggerConfigs,
    );
    const taggers = this.spacesLiftedWords(sheet) ? derivedTaggerConfigs.map((entry) => this.exceptingRest(entry)) : derivedTaggerConfigs;
    const next: Record<string, unknown> = {
      ...sheet,
      lineSplitterConfig,
      ...(taggers.length > 0 ? { derivedTaggerConfigs: taggers } : {}),
    };
    if (Array.isArray(sheet.modeLayouts)) {
      next.modeLayouts = sheet.modeLayouts.map((layout) => this.migrateModeLayout(layout));
    }
    return next;
  }

  /** An `isolated-word` tagger config that never lifts a word the rules keep plain. */
  private exceptingRest(entry: unknown): unknown {
    if (!this.isRecord(entry) || entry.type !== 'isolated-word' || entry.except !== undefined) return entry;
    return { ...entry, except: 'rest' };
  }

  private migrateModeLayout(layout: unknown): unknown {
    if (!this.isRecord(layout)) return layout;
    const { lineSplitterConfig, derivedTaggerConfigs } = this.splitLayout(
      layout.lineSplitterConfig,
      layout.derivedTaggerConfigs,
    );
    return {
      ...layout,
      lineSplitterConfig,
      derivedTaggerConfigs,
    };
  }

  private splitLayout(
    lineSplitterConfig: unknown,
    existingTaggers: unknown,
  ): { lineSplitterConfig: unknown; derivedTaggerConfigs: unknown[] } {
    const taggers = Array.isArray(existingTaggers) ? [...existingTaggers] : [];
    if (!this.isRecord(lineSplitterConfig) || lineSplitterConfig.type !== 'isolated-word') {
      return { lineSplitterConfig, derivedTaggerConfigs: taggers };
    }
    const { type: _type, minPlainSegmentsBetween: _dropped, ...options } = lineSplitterConfig;
    const hasIsolatedTagger = taggers.some((entry) => this.isRecord(entry) && entry.type === 'isolated-word');
    if (!hasIsolatedTagger) {
      taggers.push({
        type: 'isolated-word',
        minLetters: 4,
        minSecondsOnScreen: 0.8,
        ...options,
      });
    }
    return {
      lineSplitterConfig: { type: 'isolated-word' },
      derivedTaggerConfigs: taggers,
    };
  }

  private migrateDocument(doc: Record<string, unknown>, spacing: ReadonlySet<string>): Record<string, unknown> {
    if (!Array.isArray(doc.sections)) return doc;
    return {
      ...doc,
      sections: doc.sections.map((section) => this.migrateSection(section, spacing)),
    };
  }

  private migrateSection(section: unknown, spacing: ReadonlySet<string>): unknown {
    if (!this.isRecord(section) || !Array.isArray(section.segments)) return section;
    const spaced = typeof section.kind === 'string' && spacing.has(section.kind);
    return {
      ...section,
      segments: section.segments.map((segment) => this.migrateSegment(segment, spaced)),
    };
  }

  private migrateSegment(segment: unknown, spaced: boolean): unknown {
    if (!this.isRecord(segment) || !Array.isArray(segment.lines)) return segment;
    const lines = segment.lines.map((line) => this.migrateLine(line));
    const keptPlain = spaced && !segment.lines.some((line) => this.isIsolatedLine(line));
    return {
      ...segment,
      lines: keptPlain ? lines.map((line) => this.restLine(line)) : lines,
    };
  }

  private isIsolatedLine(line: unknown): boolean {
    return this.isRecord(line) && Array.isArray(line.structureTags) && line.structureTags.includes('isolated-line');
  }

  private restLine(line: unknown): unknown {
    if (!this.isRecord(line) || !Array.isArray(line.words)) return line;
    return { ...line, words: line.words.map((word) => this.restWord(word)) };
  }

  private restWord(word: unknown): unknown {
    if (!this.isRecord(word)) return word;
    const tags = Array.isArray(word.semanticTags) ? word.semanticTags : [];
    if (tags.includes('rest')) return word;
    return { ...word, semanticTags: [...tags, 'rest'] };
  }

  private migrateLine(line: unknown): unknown {
    if (!this.isRecord(line) || !Array.isArray(line.words) || line.words.length !== 1) return line;
    const lineTags = Array.isArray(line.structureTags) ? line.structureTags : [];
    if (!lineTags.includes('isolated-line')) return line;
    const soleWord = line.words[0];
    if (!this.isRecord(soleWord)) return line;
    const wordTags = Array.isArray(soleWord.structureTags) ? [...soleWord.structureTags] : [];
    if (wordTags.includes('isolated-word')) return line;
    wordTags.push('isolated-word');
    return {
      ...line,
      words: [{ ...soleWord, structureTags: wordTags }],
    };
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }
}
