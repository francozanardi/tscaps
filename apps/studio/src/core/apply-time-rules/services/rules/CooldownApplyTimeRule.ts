import { Tag, type Segment, type TagCondition, type Word } from '@tscaps/engine';
import type { ApplyTimeRule, ApplyTimeRuleContext } from '@core/apply-time-rules/domain/ApplyTimeRule';
import type { ApplyTimeRuleConfig } from '@core/apply-time-rules/domain/ApplyTimeRuleConfig';
import { REST_TAG_NAME } from '@core/apply-time-rules/domain/ApplyTimeTag';
import type { SpacedSelectionPlanner, SpacedSelectionSlot } from '@core/apply-time-rules/services/SpacedSelectionPlanner';

/** Spaces out the captions a tag expression picks. */
export interface CooldownApplyTimeRuleConfig extends ApplyTimeRuleConfig {
  readonly type: 'cooldown';
  /**
   * Which captions stand out, as a tag expression read off each word: its
   * own tags, semantic and structure, together with its caption's. A
   * caption stands out when one of its words satisfies it.
   */
  readonly tagCondition: string;
  /** Fewest plain captions between two that stand out. */
  readonly minPlainBetween: number;
  /** A second look for sheets where too few captions stand out. Absent means none. */
  readonly fill?: CooldownFillConfig;
}

/**
 * When fewer than `belowFraction` of a section's captions stand out, the
 * plain captions with room around them get `tag` instead of `rest`, so the
 * template's derived taggers can pick them by looser rules declared for
 * that tag; the ones that then stand out are spaced out among themselves,
 * around the captions that stood out first.
 */
export interface CooldownFillConfig {
  readonly tag: string;
  readonly belowFraction: number;
}

/** A caption of a section, as the rule weighs it. */
interface WeighedCaption {
  readonly id: string;
  /** How long its longest standing-out word takes to say, or null when no word of it stands out. */
  readonly weight: number | null;
  readonly fixed: boolean;
  /** Whether it carries the fill tag: an earlier pass gave it another look. */
  readonly filling: boolean;
}

/**
 * Keeps at most so many of the captions that stand out that
 * `minPlainBetween` plain ones fall between any two, and sets every other
 * caption to rest. Which ones it keeps is decided over the whole section
 * at once: the set that keeps the distance and whose standing-out words
 * take longest to say in total. Captions the person shaped by hand stay as
 * they are and count as neighbours; hidden captions are skipped, neither
 * counted nor tagged.
 *
 * With `fill`, a section where too few stand out gets a second look over
 * two passes: the first gives the fill tag to the plain captions with room
 * around them, and the next, which reads them laid out by the looser rules
 * that tag asks for, keeps a spaced set of those that now stand out and
 * sets the rest to rest. Captions that stood out on their own always win.
 */
export class CooldownApplyTimeRule implements ApplyTimeRule {
  constructor(
    private readonly standsOut: TagCondition,
    private readonly minPlainBetween: number,
    private readonly fill: CooldownFillConfig | null,
    private readonly planner: SpacedSelectionPlanner,
  ) {}

  decide(captions: ReadonlyArray<Segment>, context: ApplyTimeRuleContext): ReadonlyMap<string, string> {
    const weighed = captions
      .filter((caption) => !caption.hidden && caption.getWords().length > 0 && !context.tagged.has(caption.id))
      .map((caption) => this.weigh(caption, context));
    const kept = this.keptOnTheirOwn(weighed);
    const tags = new Map<string, string>();
    for (const caption of weighed) {
      if (!caption.fixed && !kept.has(caption.id)) tags.set(caption.id, REST_TAG_NAME);
    }
    if (this.fill !== null && this.isSparse(weighed, kept, this.fill)) this.fillAround(weighed, kept, context.pass, this.fill, tags);
    return tags;
  }

  /** The captions that stand out under the template's own rules and keep their distance. */
  private keptOnTheirOwn(weighed: ReadonlyArray<WeighedCaption>): ReadonlySet<string> {
    const slots = weighed.map((caption): SpacedSelectionSlot => {
      if (caption.weight === null || caption.filling) return { kind: 'gap' };
      return caption.fixed ? { kind: 'fixed' } : { kind: 'candidate', weight: caption.weight };
    });
    return this.chosen(weighed, slots);
  }

  private isSparse(weighed: ReadonlyArray<WeighedCaption>, kept: ReadonlySet<string>, fill: CooldownFillConfig): boolean {
    const standing = weighed.filter((caption) => kept.has(caption.id) || (caption.fixed && caption.weight !== null)).length;
    return standing < fill.belowFraction * weighed.length;
  }

  /**
   * Gives the plain captions with room around the kept ones a second look:
   * the fill tag on the first pass; on a later one, the fill tag for those
   * that now stand out and keep their distance, `rest` for every other.
   */
  private fillAround(
    weighed: ReadonlyArray<WeighedCaption>,
    kept: ReadonlySet<string>,
    pass: number,
    fill: CooldownFillConfig,
    tags: Map<string, string>,
  ): void {
    const anchors = weighed.map((caption) => kept.has(caption.id) || (caption.fixed && caption.weight !== null));
    const roomy = weighed.map((caption, index) => !caption.fixed && !anchors[index] && this.hasRoom(anchors, index));
    if (pass === 1) {
      weighed.forEach((caption, index) => { if (roomy[index]) tags.set(caption.id, fill.tag); });
      return;
    }
    const slots = weighed.map((caption, index): SpacedSelectionSlot => {
      if (anchors[index]) return { kind: 'fixed' };
      if (roomy[index] && caption.filling && caption.weight !== null) return { kind: 'candidate', weight: caption.weight };
      return { kind: 'gap' };
    });
    for (const id of this.chosen(weighed, slots)) tags.set(id, fill.tag);
  }

  /** Whether no anchor falls within `minPlainBetween` captions of the one at `index`. */
  private hasRoom(anchors: ReadonlyArray<boolean>, index: number): boolean {
    const from = Math.max(0, index - this.minPlainBetween);
    const to = Math.min(anchors.length - 1, index + this.minPlainBetween);
    for (let other = from; other <= to; other++) {
      if (anchors[other]) return false;
    }
    return true;
  }

  private chosen(weighed: ReadonlyArray<WeighedCaption>, slots: ReadonlyArray<SpacedSelectionSlot>): ReadonlySet<string> {
    const plan = this.planner.plan(slots, this.minPlainBetween);
    return new Set(weighed.filter((_caption, index) => plan[index]).map((caption) => caption.id));
  }

  private weigh(caption: Segment, context: ApplyTimeRuleContext): WeighedCaption {
    return {
      id: caption.id,
      weight: this.standingOutWeight(caption),
      fixed: context.fixed.has(caption.id),
      filling: this.fill !== null && caption.getWords().some((word) => word.hasTagName(this.fill!.tag)),
    };
  }

  /** How long the caption's longest standing-out word takes to say, or null when no word of it stands out. */
  private standingOutWeight(caption: Segment): number | null {
    let longest: number | null = null;
    for (const word of caption.getWords()) {
      if (!this.standsOut.evaluate(this.tagsOf(word, caption))) continue;
      const said = word.time.end - word.time.start;
      if (longest === null || said > longest) longest = said;
    }
    return longest;
  }

  private tagsOf(word: Word, caption: Segment): ReadonlySet<Tag> {
    return new Set<Tag>([...word.getAllTags(), ...caption.structureTags]);
  }
}
