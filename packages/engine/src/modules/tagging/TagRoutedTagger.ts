import { Tagger } from '@modules/tagging/Tagger';
import type { Document } from '@modules/document/Document';
import type { Section } from '@modules/document/Section';
import type { Segment } from '@modules/document/Segment';
import type { TagCondition } from '@modules/tags/TagCondition';

/**
 * Where a segment goes when a tag condition holds over it: the `tagger`
 * that annotates the segments the `condition` picks.
 */
export interface TaggerRoute {
  readonly condition: TagCondition;
  readonly tagger: Tagger;
}

/**
 * Tags each segment of a Document with the tagger of the first route
 * whose condition holds over it, or with `fallback` when none does.
 * A condition is read over the tags of the whole segment, its own and
 * its words'. Consecutive segments within a section going the same way
 * are handed over together so a tagger that weighs neighbours still
 * sees them; segments keep their order.
 */
export class TagRoutedTagger extends Tagger {
  constructor(
    private readonly routes: ReadonlyArray<TaggerRoute>,
    private readonly fallback: Tagger,
  ) {
    super();
  }

  tag(document: Document): Document {
    return document.with({
      sections: document.sections.map((section) => this.tagSection(document, section)),
    });
  }

  private tagSection(document: Document, section: Section): Section {
    const segments = this.groupsOf(section.segments).flatMap((group) => {
      const slice = document.with({ sections: [section.with({ segments: group.segments })] });
      return group.tagger.tag(slice).sections[0]?.segments ?? group.segments;
    });
    return section.with({ segments });
  }

  private groupsOf(segments: ReadonlyArray<Segment>): Array<{ tagger: Tagger; segments: Segment[] }> {
    const groups: Array<{ tagger: Tagger; segments: Segment[] }> = [];
    for (const segment of segments) {
      const tagger = this.taggerFor(segment);
      const last = groups[groups.length - 1];
      if (last && last.tagger === tagger) last.segments.push(segment);
      else groups.push({ tagger, segments: [segment] });
    }
    return groups;
  }

  private taggerFor(segment: Segment): Tagger {
    const tags = segment.getAllTags();
    return this.routes.find((route) => route.condition.evaluate(tags))?.tagger ?? this.fallback;
  }
}
