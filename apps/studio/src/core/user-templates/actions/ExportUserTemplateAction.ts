import type { FileDownloader } from '@core/_shared/domain/FileDownloader';
import type { ErrorNameTelemetryDescriber } from '@core/errors/services/ErrorNameTelemetryDescriber';
import type { Telemetry } from '@core/telemetry/domain/Telemetry';
import type { TemplateAccessPolicy } from '@core/templates/domain/TemplateAccessPolicy';
import { TemplateExportRestrictedError } from '@core/user-templates/domain/TemplateExportRestrictedError';
import type { UserTemplateFileCodec } from '@core/user-templates/services/UserTemplateFileCodec';
import type { UserTemplatesStore } from '@core/user-templates/store/UserTemplatesStore';

/**
 * Encodes a user-saved template as a `.tscaps-template` file and hands
 * it to the browser download helper. Throws if no saved template with
 * `id` exists in the current library, or if its code is restricted by the
 * active template access policy. Reports `template_exported`, or
 * `template_export_failed` with the error's name before rethrowing.
 */
export class ExportUserTemplateAction {
  constructor(
    private readonly store: UserTemplatesStore,
    private readonly codec: UserTemplateFileCodec,
    private readonly fileDownloader: FileDownloader,
    private readonly templateAccessPolicy: TemplateAccessPolicy,
    private readonly telemetry: Telemetry,
    private readonly errorNames: ErrorNameTelemetryDescriber,
  ) {}

  execute(id: string): void {
    try {
      this.download(id);
    } catch (err) {
      this.telemetry.capture('template_export_failed', this.errorNames.describe(err));
      throw err;
    }
  }

  private download(id: string): void {
    const entry = this.store.snapshot().find((item) => item.template.metadata.id === id);
    if (!entry) {
      throw new Error(`User template not found: ${id}`);
    }
    if (!this.templateAccessPolicy.canAccessCode(entry.template)) {
      throw new TemplateExportRestrictedError();
    }
    const encoded = this.codec.encode(entry);
    this.fileDownloader.download(encoded.blob, encoded.fileName);
    this.telemetry.capture('template_exported', { from_template: entry.parentTemplateId !== null });
  }
}
