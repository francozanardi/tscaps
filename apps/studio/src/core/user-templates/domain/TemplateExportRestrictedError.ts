const RESTRICTED_EXPORT_MESSAGE = 'This template cannot be exported as a template file.';

/** Raised when a session tries to export a template file whose CSS is restricted. */
export class TemplateExportRestrictedError extends Error {
  constructor() {
    super(RESTRICTED_EXPORT_MESSAGE);
    this.name = 'TemplateExportRestrictedError';
  }
}
