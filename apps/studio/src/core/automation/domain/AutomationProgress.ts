/**
 * Where a call that takes a while says the step it is at, for the
 * program waiting on it: a short sentence an agent can read, such as
 * "downloading the Whisper model (40%)". Saying the same step twice
 * sends it once; nothing said here changes the call's answer.
 */
export interface AutomationProgress {
  report(step: string): void;
}
