/**
 * How a template names one rule it runs when it is applied. Only `type`
 * is required; each kind of rule extends it with its parameters.
 */
export interface ApplyTimeRuleConfig {
  readonly type: string;
}
