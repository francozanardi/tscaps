import { describe, expect, it } from 'vitest';
import { TagConditionParser } from '@tscaps/engine';
import { ApplyTimeRuleRegistry } from '@core/apply-time-rules/services/ApplyTimeRuleRegistry';
import { OnApplyTemplateJsonContractRule } from '@core/templates/services/contract/OnApplyTemplateJsonContractRule';

const rule = new OnApplyTemplateJsonContractRule(new ApplyTimeRuleRegistry(new TagConditionParser()));

describe('OnApplyTemplateJsonContractRule', () => {
  it('accepts a template without rules and one with a well-formed cooldown', () => {
    expect(rule.check({ name: 'Plain' })).toEqual([]);
    expect(rule.check({ name: 'Spaced', onApply: [{ type: 'cooldown', tagCondition: 'isolated-word', minPlainBetween: 2, fill: { tag: 'loose', belowFraction: 0.15 } }] })).toEqual([]);
  });

  it('names the rule and what is wrong with it', () => {
    const violations = rule.check({ name: 'Broken', onApply: [{ type: 'cooldown', tagCondition: 'isolated-word' }, { type: 'nope' }, 3] });
    expect(violations.map((violation) => violation.message)).toEqual([
      expect.stringMatching(/^onApply\[0\]: .*minPlainBetween/),
      expect.stringMatching(/^onApply\[1\]: Unknown apply-time rule "nope"/),
      'onApply[2] must be an object naming its "type".',
    ]);
  });

  it('refuses rules that are not a list', () => {
    expect(rule.check({ name: 'Broken', onApply: { type: 'cooldown' } })).toEqual([
      { message: '"onApply" must be a list of rules, each naming its "type".' },
    ]);
  });
});
