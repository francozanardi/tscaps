const RESTRICTED_SAVE_MESSAGE = 'This template cannot be saved as a custom template.';

/** Raised when a session tries to save or overwrite a user template derived from a restricted template. */
export class TemplateSaveRestrictedError extends Error {
  constructor() {
    super(RESTRICTED_SAVE_MESSAGE);
    this.name = 'TemplateSaveRestrictedError';
  }
}
