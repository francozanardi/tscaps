import type { ErrorNameTelemetryDescriber } from '@core/errors/services/ErrorNameTelemetryDescriber';
import type { Telemetry } from '@core/telemetry/domain/Telemetry';
import type { UserTemplate } from '@core/user-templates/domain/UserTemplate';
import { MAX_USER_TEMPLATES } from '@core/user-templates/domain/UserTemplate';
import { UserTemplateQuotaError } from '@core/user-templates/domain/UserTemplateQuotaError';
import type { UserTemplateRepository } from '@core/user-templates/domain/UserTemplateRepository';
import type { UserTemplateFileCodec } from '@core/user-templates/services/UserTemplateFileCodec';
import type { UserTemplateNameValidator } from '@core/user-templates/services/UserTemplateNameValidator';
import type { UserTemplatesStore } from '@core/user-templates/store/UserTemplatesStore';

const FALLBACK_IMPORTED_NAME = 'Imported';

/**
 * Reads a `.tscaps-template` file, validates the library quota and
 * template payload, persists a brand-new `UserTemplate` under a fresh
 * id, and adds it to the observable library. Normalises an empty or
 * over-long template name so valid files from outside never fail solely
 * on display-name length. A failure is reported as `template_import_failed`
 * by the error's name only (a file's name can appear in its message) and
 * rethrown.
 */
export class ImportUserTemplateAction {
  constructor(
    private readonly repository: UserTemplateRepository,
    private readonly codec: UserTemplateFileCodec,
    private readonly store: UserTemplatesStore,
    private readonly nameValidator: UserTemplateNameValidator,
    private readonly telemetry: Telemetry,
    private readonly errorNames: ErrorNameTelemetryDescriber,
  ) {}

  async execute(file: File): Promise<UserTemplate> {
    try {
      return await this.importFile(file);
    } catch (err) {
      this.telemetry.capture('template_import_failed', { mode: 'import', ...this.errorNames.describe(err) });
      throw err;
    }
  }

  private async importFile(file: File): Promise<UserTemplate> {
    const current = this.store.snapshot().length;
    if (current >= MAX_USER_TEMPLATES) {
      throw new UserTemplateQuotaError(current, MAX_USER_TEMPLATES);
    }
    const text = await file.text();
    const decoded = this.codec.decode(text);
    const safeName = this.normaliseName(decoded.template.metadata.name);
    const template = decoded.template.withMetadata({
      ...decoded.template.metadata,
      name: safeName,
    });
    const now = new Date();
    const userTemplate: UserTemplate = {
      template,
      parentTemplateId: decoded.parentTemplateId,
      createdAt: now,
      updatedAt: now,
    };
    await this.repository.save(userTemplate);
    this.store.setUserTemplates([...this.store.snapshot(), userTemplate]);
    this.telemetry.capture('template_saved', {
      mode: 'import',
      from_template: decoded.parentTemplateId !== null,
      library_size: this.store.snapshot().length,
    });
    return userTemplate;
  }

  private normaliseName(rawName: string): string {
    const candidate = rawName
      .trim()
      .replace(/[^A-Za-z0-9_-]+/g, '-')
      .replace(/^[^A-Za-z0-9]+/, '')
      .replace(/-+$/, '')
      .slice(0, this.nameValidator.maxLength);
    if (candidate.length === 0 || this.nameValidator.validate(candidate) !== null) {
      return FALLBACK_IMPORTED_NAME;
    }
    return candidate;
  }
}
