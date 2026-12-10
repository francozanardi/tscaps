/**
 * Raised when CSS from a template someone else wrote would load a resource
 * from outside tscaps, which such CSS is not allowed to do. The message
 * names the offending part, for support; it is not user-facing copy.
 */
export class TemplateCssRefusedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TemplateCssRefusedError';
  }
}
