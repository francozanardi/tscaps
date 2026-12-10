import type { Template } from '@core/templates/domain/Template';

/**
 * Decides what the current session may do with a template beyond applying
 * and previewing it: reading or editing its raw CSS and SVG filters, or
 * saving a copy to the user's library.
 */
export interface TemplateAccessPolicy {
  /** Whether the template carries restrictions on the current session (e.g. shows a badge in the gallery). */
  isRestricted(template: Template): boolean;
  /** Whether the session may view and edit the template's raw CSS and SVG filters. */
  canAccessCode(template: Template): boolean;
  /** Whether the session may save or overwrite a user template derived from this template. */
  canSaveCopy(template: Template): boolean;
}
