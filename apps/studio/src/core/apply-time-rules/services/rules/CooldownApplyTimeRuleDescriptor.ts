import type { TagConditionParser } from '@tscaps/engine';
import type { ApplyTimeRule } from '@core/apply-time-rules/domain/ApplyTimeRule';
import type { ApplyTimeRuleConfig } from '@core/apply-time-rules/domain/ApplyTimeRuleConfig';
import type { ApplyTimeRuleDescriptor } from '@core/apply-time-rules/domain/ApplyTimeRuleDescriptor';
import { APPLY_TIME_TAG_NAMES, REST_TAG_NAME } from '@core/apply-time-rules/domain/ApplyTimeTag';
import type { SpacedSelectionPlanner } from '@core/apply-time-rules/services/SpacedSelectionPlanner';
import {
  CooldownApplyTimeRule,
  type CooldownApplyTimeRuleConfig,
  type CooldownFillConfig,
} from '@core/apply-time-rules/services/rules/CooldownApplyTimeRule';

export class CooldownApplyTimeRuleDescriptor implements ApplyTimeRuleDescriptor {
  readonly type = 'cooldown' as const;

  constructor(
    private readonly tagConditionParser: TagConditionParser,
    private readonly planner: SpacedSelectionPlanner,
  ) {}

  build(config: ApplyTimeRuleConfig): ApplyTimeRule {
    const { tagCondition, minPlainBetween, fill } = config as Partial<CooldownApplyTimeRuleConfig>;
    if (typeof tagCondition !== 'string' || tagCondition.trim() === '') {
      throw new Error('A "cooldown" rule needs "tagCondition", a tag expression such as "isolated-word".');
    }
    if (typeof minPlainBetween !== 'number' || !Number.isInteger(minPlainBetween) || minPlainBetween < 0) {
      throw new Error('A "cooldown" rule needs "minPlainBetween", a whole number of captions, 0 or more.');
    }
    return new CooldownApplyTimeRule(
      this.tagConditionParser.parse(tagCondition),
      minPlainBetween,
      fill === undefined ? null : this.checkedFill(fill),
      this.planner,
    );
  }

  private checkedFill(fill: Partial<CooldownFillConfig>): CooldownFillConfig {
    const fillTags = [...APPLY_TIME_TAG_NAMES].filter((name) => name !== REST_TAG_NAME);
    if (typeof fill.tag !== 'string' || !fillTags.includes(fill.tag)) {
      throw new Error(`A "cooldown" rule's "fill" needs "tag", one of: ${fillTags.join(', ')}.`);
    }
    if (typeof fill.belowFraction !== 'number' || fill.belowFraction <= 0 || fill.belowFraction > 1) {
      throw new Error('A "cooldown" rule\'s "fill" needs "belowFraction", a fraction of the captions above 0 and up to 1.');
    }
    return { tag: fill.tag, belowFraction: fill.belowFraction };
  }
}
