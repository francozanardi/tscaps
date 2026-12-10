import type { Template } from '@core/templates/domain/Template';
import type { TemplateAccessPolicy } from '@core/templates/domain/TemplateAccessPolicy';

/** Grants unrestricted code and save access to every template. */
export class UnrestrictedTemplateAccessPolicy implements TemplateAccessPolicy {
  isRestricted(_template: Template): boolean {
    return false;
  }

  canAccessCode(_template: Template): boolean {
    return true;
  }

  canSaveCopy(_template: Template): boolean {
    return true;
  }
}
