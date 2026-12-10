import { Tagger } from '@modules/tagging/Tagger';
import type { Document } from '@modules/document/Document';

/**
 * Runs a sequence of taggers over a Document in declared order, feeding
 * each tagger's output into the next.
 */
export class CompositeTagger extends Tagger {
  constructor(private readonly taggers: ReadonlyArray<Tagger>) {
    super();
  }

  tag(document: Document): Document {
    return this.taggers.reduce((doc, tagger) => tagger.tag(doc), document);
  }
}
