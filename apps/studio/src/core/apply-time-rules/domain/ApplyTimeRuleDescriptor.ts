import type { ApplyTimeRule } from '@core/apply-time-rules/domain/ApplyTimeRule';
import type { ApplyTimeRuleConfig } from '@core/apply-time-rules/domain/ApplyTimeRuleConfig';

/** One kind of apply-time rule: its `type` discriminator and how to build the rule a config names. */
export interface ApplyTimeRuleDescriptor {
  readonly type: string;
  /** The rule `config` names. Throws, saying what is wrong, when `config` is malformed. */
  build(config: ApplyTimeRuleConfig): ApplyTimeRule;
}
