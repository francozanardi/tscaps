import type { TemplateAccessPolicy } from '@core/templates/domain/TemplateAccessPolicy';
import { useTemplates } from '@ui/_shared/contexts/modules/TemplatesContext';

/**
 * Reactive read of the template access policy. Re-renders callers whenever the
 * session capabilities or saved-template library behind the policy change, so
 * badges, code locks, and save gates update immediately without a reload.
 */
export function useTemplateAccess(): TemplateAccessPolicy {
  const { accessPolicy } = useTemplates();
  return accessPolicy;
}
