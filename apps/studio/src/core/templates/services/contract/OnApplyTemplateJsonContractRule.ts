import type { ApplyTimeRuleRegistry } from '@core/apply-time-rules/services/ApplyTimeRuleRegistry';
import type { TemplateJsonContractRule } from '@core/templates/domain/contract/TemplateJsonContractRule';
import type { ContractViolation } from '@core/templates/domain/contract/ContractViolation';

/**
 * Checks a template's apply-time rules (`onApply`). The loader throws on a
 * rule it cannot build, so a malformed one would fail when a person picks
 * the template; it is refused here instead, saying which rule and why.
 */
export class OnApplyTemplateJsonContractRule implements TemplateJsonContractRule {

  constructor(private readonly rules: ApplyTimeRuleRegistry) {}

  check(templateJson: unknown): ContractViolation[] {
    const declared = this.rulesOf(templateJson);
    if (declared === undefined) return [];
    if (!Array.isArray(declared)) return [{ message: '"onApply" must be a list of rules, each naming its "type".' }];
    return declared.flatMap((rule, index) => this.violationsOf(rule, index));
  }

  private violationsOf(rule: unknown, index: number): ContractViolation[] {
    if (!this.isRecord(rule) || typeof rule['type'] !== 'string') {
      return [{ message: `onApply[${index}] must be an object naming its "type".` }];
    }
    try {
      this.rules.build(rule as { type: string });
      return [];
    } catch (error) {
      return [{ message: `onApply[${index}]: ${error instanceof Error ? error.message : String(error)}` }];
    }
  }

  private rulesOf(templateJson: unknown): unknown {
    return this.isRecord(templateJson) ? templateJson['onApply'] : undefined;
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }
}
