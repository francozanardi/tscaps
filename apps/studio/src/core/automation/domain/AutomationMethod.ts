import type { AutomationProgress } from '@core/automation/domain/AutomationProgress';

/**
 * One thing a program driving the editor from outside the page can ask
 * for, by `name`. `run` validates `params` itself and rejects with an
 * error whose name says what failed; the rejection becomes the call's
 * failed answer. A method that takes a while may say the step it is at
 * through `progress`.
 */
export interface AutomationMethod {
  readonly name: string;
  run(params: unknown, progress: AutomationProgress): Promise<unknown>;
}
