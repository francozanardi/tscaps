import type { TagConditionParser } from '@tscaps/engine';
import type { ApplyTimeRule } from '@core/apply-time-rules/domain/ApplyTimeRule';
import type { ApplyTimeRuleConfig } from '@core/apply-time-rules/domain/ApplyTimeRuleConfig';
import type { ApplyTimeRuleDescriptor } from '@core/apply-time-rules/domain/ApplyTimeRuleDescriptor';
import { SpacedSelectionPlanner } from '@core/apply-time-rules/services/SpacedSelectionPlanner';
import { CooldownApplyTimeRuleDescriptor } from '@core/apply-time-rules/services/rules/CooldownApplyTimeRuleDescriptor';

/**
 * Every kind of apply-time rule a template may name. A new kind is a
 * descriptor registered here.
 */
export class ApplyTimeRuleRegistry {
  private readonly byType = new Map<string, ApplyTimeRuleDescriptor>();

  constructor(tagConditionParser: TagConditionParser) {
    this.register(new CooldownApplyTimeRuleDescriptor(tagConditionParser, new SpacedSelectionPlanner()));
  }

  /** The rule `config` names. Throws, saying what is wrong, when it names no kind or is malformed. */
  build(config: ApplyTimeRuleConfig): ApplyTimeRule {
    const descriptor = this.byType.get(config.type);
    if (!descriptor) {
      throw new Error(`Unknown apply-time rule "${config.type}". Name one of: ${[...this.byType.keys()].join(', ')}.`);
    }
    return descriptor.build(config);
  }

  private register(descriptor: ApplyTimeRuleDescriptor): void {
    this.byType.set(descriptor.type, descriptor);
  }
}
