export type InvalidTemplateFileReason =
  | 'invalid-json'
  | 'unrecognized-format'
  | 'unsupported-version'
  | 'invalid-template';

/**
 * Raised when a `.tscaps-template` file cannot be parsed or fails
 * envelope/payload validation on import.
 */
export class InvalidTemplateFileError extends Error {
  readonly reason: InvalidTemplateFileReason;

  constructor(reason: InvalidTemplateFileReason, message: string) {
    super(message);
    this.name = 'InvalidTemplateFileError';
    this.reason = reason;
  }
}
