import type { Sheet } from '@core/sheets/domain/Sheet';
import type { UserTemplate } from '@core/user-templates/domain/UserTemplate';
import { MAX_USER_TEMPLATES } from '@core/user-templates/domain/UserTemplate';
import { UserTemplateQuotaError } from '@core/user-templates/domain/UserTemplateQuotaError';
import { TemplateSaveRestrictedError } from '@core/user-templates/domain/TemplateSaveRestrictedError';
import type { UserTemplateRepository } from '@core/user-templates/domain/UserTemplateRepository';
import type { UserTemplateNameValidator } from '@core/user-templates/services/UserTemplateNameValidator';
import type { TemplateFromSheetBuilder } from '@core/user-templates/services/TemplateFromSheetBuilder';
import type { UserTemplatesStore } from '@core/user-templates/store/UserTemplatesStore';
import type { Telemetry } from '@core/telemetry/domain/Telemetry';
import type { TemplateAccessPolicy } from '@core/templates/domain/TemplateAccessPolicy';

export interface SaveUserTemplateInput {
  readonly name: string;
  readonly sheet: Sheet;
  readonly parentTemplateId: string | null;
}

/**
 * Snapshots a sheet's current styling as a new `UserTemplate`,
 * persists it, and pushes the new entry into the observable library
 * so the picker reflects it on the next render. Validates `name`
 * defensively — a UI that skipped validation surfaces an error
 * rather than persisting an invalid entity.
 */
export class SaveUserTemplateAction {

  constructor(
    private readonly repository: UserTemplateRepository,
    private readonly templateBuilder: TemplateFromSheetBuilder,
    private readonly store: UserTemplatesStore,
    private readonly nameValidator: UserTemplateNameValidator,
    private readonly telemetry: Telemetry,
    private readonly templateAccessPolicy: TemplateAccessPolicy,
  ) {}

  async execute(input: SaveUserTemplateInput): Promise<UserTemplate> {
    if (!this.templateAccessPolicy.canSaveCopy(input.sheet.template)) {
      throw new TemplateSaveRestrictedError();
    }
    const current = this.store.snapshot().length;
    if (current >= MAX_USER_TEMPLATES) {
      throw new UserTemplateQuotaError(current, MAX_USER_TEMPLATES);
    }
    const nameError = this.nameValidator.validate(input.name);
    if (nameError) throw new Error(nameError);
    const now = new Date();
    const template = this.templateBuilder.build(input.sheet, {
      id: crypto.randomUUID(),
      name: input.name,
    });
    const rootParentId = this.resolveRootParentId(input.parentTemplateId);
    const userTemplate: UserTemplate = {
      template,
      parentTemplateId: rootParentId,
      createdAt: now,
      updatedAt: now,
    };
    await this.repository.save(userTemplate);
    this.store.setUserTemplates([...this.store.snapshot(), userTemplate]);
    this.telemetry.capture('template_saved', {
      mode: 'create',
      from_template: rootParentId !== null,
      library_size: this.store.snapshot().length,
    });
    return userTemplate;
  }

  /**
   * Walks saved-template ancestors to preserve the originating built-in id
   * when a user saves a copy of an existing saved template.
   */
  private resolveRootParentId(parentTemplateId: string | null): string | null {
    if (parentTemplateId === null) return null;
    const entries = this.store.snapshot();
    const visited = new Set<string>();
    let current: string | null = parentTemplateId;
    while (current !== null && !visited.has(current)) {
      visited.add(current);
      const entry = entries.find((item) => item.template.metadata.id === current);
      if (!entry) return current;
      current = entry.parentTemplateId;
    }
    return null;
  }
}
