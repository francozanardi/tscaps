import { DocumentEditor, Tag } from '@tscaps/engine';
import type { EditorStore } from '@core/editor/store/EditorStore';
import type { DocumentDeriver } from '@core/editor/services/DocumentDeriver';
import type { RefreshDocumentAction } from '@core/editor/actions/RefreshDocumentAction';
import { TEMPLATE_TAG_NAMES } from '@core/tagging/domain/TagName';
import type { WordTagEditTelemetryReporter } from '@core/captions/services/WordTagEditTelemetryReporter';

const docEditor = new DocumentEditor();

/**
 * Replaces a word's semantic tags with the given set of tag names.
 * The structure tags and every other word field are preserved — only
 * `semanticTags` changes. Coalesces successive toggles on the same
 * word into one undo entry so flipping a couple of tags in a row
 * does not flood the history stack. Effects are reapplied so time-
 * shaping passes (e.g. gap-free padding) re-stamp against the post-
 * edit segment. A change to a template tag moves the word into or out of
 * one of the template's modes, so the captions are laid out again.
 */
export class EditWordTagsAction {
  constructor(
    private readonly store: EditorStore,
    private readonly deriver: DocumentDeriver,
    private readonly telemetryReporter: WordTagEditTelemetryReporter,
    private readonly refresh: RefreshDocumentAction,
  ) {}

  execute(wordId: string, tagNames: ReadonlySet<string>): void {
    const snap = this.store.snapshot();
    const document = snap.document;
    if (!document) return;

    const pos = docEditor.findWordById(document, wordId);
    if (!pos) return;

    const original = document.getSegments()[pos.segIdx]!.lines[pos.lineIdx]!.words[pos.wordIdx]!;
    const nextSemanticTags = this.buildSemanticTagSet(tagNames);
    if (this.tagSetsAreEqual(original.semanticTags, nextSemanticTags)) return;

    const replacement = original.with({ semanticTags: nextSemanticTags });
    const edited = docEditor.replaceWordAt(
      document,
      pos.segIdx,
      pos.lineIdx,
      pos.wordIdx,
      [replacement],
    );
    const withEffects = this.deriver.reapplyEffects(edited, snap.sheets, snap.video.duration, snap.decorationOverrides);
    const geometry = snap.frameLayout ? { videoWidth: snap.frameLayout.width, videoHeight: snap.frameLayout.height } : null;
    const nextDocument = this.deriver.retag(withEffects, snap.sheets, geometry);

    this.store.commit('Change word tags', 'word-tags:' + wordId);
    this.store.patch({ document: nextDocument });
    if (this.changesTemplateTag(original.semanticTags, nextSemanticTags)) this.refresh.execute();
    this.reportEdit(original.semanticTags, nextSemanticTags);
  }

  private reportEdit(before: ReadonlySet<Tag>, after: ReadonlySet<Tag>): void {
    const beforeNames = this.tagNames(before);
    const afterNames = this.tagNames(after);
    for (const name of afterNames) {
      if (beforeNames.has(name)) continue;
      this.telemetryReporter.report({ tagName: name, enabled: true, source: 'word', wordCount: 1 });
    }
    for (const name of beforeNames) {
      if (afterNames.has(name)) continue;
      this.telemetryReporter.report({ tagName: name, enabled: false, source: 'word', wordCount: 1 });
    }
  }

  private changesTemplateTag(before: ReadonlySet<Tag>, after: ReadonlySet<Tag>): boolean {
    const beforeNames = this.tagNames(before);
    const afterNames = this.tagNames(after);
    return TEMPLATE_TAG_NAMES.some((name) => beforeNames.has(name) !== afterNames.has(name));
  }

  private buildSemanticTagSet(tagNames: ReadonlySet<string>): ReadonlySet<Tag> {
    const tags = new Set<Tag>();
    for (const name of tagNames) tags.add(Tag.of(name));
    return tags;
  }

  private tagSetsAreEqual(left: ReadonlySet<Tag>, right: ReadonlySet<Tag>): boolean {
    if (left.size !== right.size) return false;
    const rightNames = this.tagNames(right);
    for (const tag of left) {
      if (!rightNames.has(tag.name)) return false;
    }
    return true;
  }

  private tagNames(tags: ReadonlySet<Tag>): ReadonlySet<string> {
    const names = new Set<string>();
    for (const tag of tags) names.add(tag.name);
    return names;
  }
}
