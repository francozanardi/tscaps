import type { AutomationChannel } from '@core/automation/domain/AutomationChannel';
import type { AutomationProgress } from '@core/automation/domain/AutomationProgress';

/**
 * The steps of one call, sent over the channel under the call's id as
 * they change. Sending does not hold the call up: a step that could not
 * be delivered is dropped, since the next one, or the answer, replaces it.
 */
export class ChannelAutomationProgress implements AutomationProgress {
  private last: string | null = null;

  constructor(
    private readonly channel: AutomationChannel,
    private readonly callId: number,
  ) {}

  report(step: string): void {
    if (step === this.last) return;
    this.last = step;
    this.channel.reportStep(this.callId, step).catch((error: unknown) => {
      // The program went away, or missed one step; the call goes on either way.
      console.warn('Could not deliver an automation step', error);
    });
  }
}
