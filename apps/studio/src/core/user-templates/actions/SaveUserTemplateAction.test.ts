import { describe, expect, it } from 'vitest';
import { SvgFilterDefinitionsParser } from '@tscaps/engine';
import type { Sheet } from '@core/sheets/domain/Sheet';
import type { Template } from '@core/templates/domain/Template';
import type { TemplateAccessPolicy } from '@core/templates/domain/TemplateAccessPolicy';
import { ErrorNameTelemetryDescriber } from '@core/errors/services/ErrorNameTelemetryDescriber';
import type { Telemetry } from '@core/telemetry/domain/Telemetry';
import type { UserTemplate } from '@core/user-templates/domain/UserTemplate';
import type { UserTemplateRepository } from '@core/user-templates/domain/UserTemplateRepository';
import type { FileDownloader } from '@core/_shared/domain/FileDownloader';
import { TemplateSaveRestrictedError } from '@core/user-templates/domain/TemplateSaveRestrictedError';
import { TemplateExportRestrictedError } from '@core/user-templates/domain/TemplateExportRestrictedError';
import { SaveUserTemplateAction } from '@core/user-templates/actions/SaveUserTemplateAction';
import { OverwriteUserTemplateAction } from '@core/user-templates/actions/OverwriteUserTemplateAction';
import { ExportUserTemplateAction } from '@core/user-templates/actions/ExportUserTemplateAction';
import type { UserTemplateFileCodec } from '@core/user-templates/services/UserTemplateFileCodec';
import { TemplateFromSheetBuilder } from '@core/user-templates/services/TemplateFromSheetBuilder';
import { UserTemplateNameValidator } from '@core/user-templates/services/UserTemplateNameValidator';
import { UserTemplatesStore } from '@core/user-templates/store/UserTemplatesStore';
import { UnrestrictedTemplateAccessPolicy } from '@core/templates/services/UnrestrictedTemplateAccessPolicy';

class InMemoryUserTemplateRepository implements UserTemplateRepository {
  readonly saved: UserTemplate[] = [];

  async list(): Promise<readonly UserTemplate[]> {
    return [...this.saved];
  }

  async save(template: UserTemplate): Promise<void> {
    this.saved.push(template);
  }

  async delete(id: string): Promise<void> {
    const idx = this.saved.findIndex((entry) => entry.template.metadata.id === id);
    if (idx >= 0) this.saved.splice(idx, 1);
  }
}

const NOOP_TELEMETRY = { capture: () => undefined } as unknown as Telemetry;

function sheetUsing(templateId: string): Sheet {
  return { template: { metadata: { id: templateId, name: templateId } } as Template } as unknown as Sheet;
}

const RESTRICTED_POLICY: TemplateAccessPolicy = {
  isRestricted: (template) => template.metadata.id === 'locked-template',
  canAccessCode: (template) => template.metadata.id !== 'locked-template',
  canSaveCopy: (template) => template.metadata.id !== 'locked-template',
};

describe('SaveUserTemplateAction & OverwriteUserTemplateAction restrictions', () => {
  it('rejects saving a copy of a restricted template without touching storage or store', async () => {
    const repository = new InMemoryUserTemplateRepository();
    const store = new UserTemplatesStore([]);
    const action = new SaveUserTemplateAction(
      repository,
      new TemplateFromSheetBuilder(new SvgFilterDefinitionsParser()),
      store,
      new UserTemplateNameValidator(),
      NOOP_TELEMETRY,
      RESTRICTED_POLICY,
    );

    await expect(
      action.execute({ name: 'My Copy', sheet: sheetUsing('locked-template'), parentTemplateId: 'locked-template' }),
    ).rejects.toThrow(TemplateSaveRestrictedError);

    expect(repository.saved).toHaveLength(0);
    expect(store.snapshot()).toHaveLength(0);
  });

  it('rejects overwriting an existing user template from a sheet using a restricted template', async () => {
    const existing: UserTemplate = {
      template: { metadata: { id: 'user-1', name: 'Existing' } } as Template,
      parentTemplateId: 'mira',
      createdAt: new Date(0),
      updatedAt: new Date(0),
    };
    const repository = new InMemoryUserTemplateRepository();
    const store = new UserTemplatesStore([existing]);
    const action = new OverwriteUserTemplateAction(
      repository,
      new TemplateFromSheetBuilder(new SvgFilterDefinitionsParser()),
      store,
      NOOP_TELEMETRY,
      RESTRICTED_POLICY,
    );

    await expect(action.execute('user-1', sheetUsing('locked-template'))).rejects.toThrow(TemplateSaveRestrictedError);
    expect(repository.saved).toHaveLength(0);
    expect(store.snapshot()).toEqual([existing]);
  });

  it('preserves the root built-in parentTemplateId when saving a copy of a saved template', async () => {
    const firstCopy: UserTemplate = {
      template: { metadata: { id: 'copy-1', name: 'First Copy' } } as Template,
      parentTemplateId: 'soren',
      createdAt: new Date(0),
      updatedAt: new Date(0),
    };
    const repository = new InMemoryUserTemplateRepository();
    const store = new UserTemplatesStore([firstCopy]);
    const builder = {
      build: (_sheet: Sheet, metadata: { id: string; name: string }) => ({ metadata } as Template),
    } as unknown as TemplateFromSheetBuilder;
    const action = new SaveUserTemplateAction(
      repository,
      builder,
      store,
      new UserTemplateNameValidator(),
      NOOP_TELEMETRY,
      new UnrestrictedTemplateAccessPolicy(),
    );

    const saved = await action.execute({
      name: 'Second-Copy',
      sheet: sheetUsing('copy-1'),
      parentTemplateId: 'copy-1',
    });

    expect(saved.parentTemplateId).toBe('soren');
    expect(repository.saved[0]?.parentTemplateId).toBe('soren');
  });

  it('blocks exporting a saved user template file when its code is restricted', () => {
    const restrictedCopy: UserTemplate = {
      template: { metadata: { id: 'locked-template', name: 'Locked Copy' } } as Template,
      parentTemplateId: 'soren',
      createdAt: new Date(0),
      updatedAt: new Date(0),
    };
    const store = new UserTemplatesStore([restrictedCopy]);
    let downloaded = false;
    const downloader: FileDownloader = {
      download: () => {
        downloaded = true;
      },
    };
    const codec = { encode: () => ({ blob: new Blob(), fileName: 'x.tscaps-template' }) } as unknown as UserTemplateFileCodec;
    const captured: { name: string; properties: unknown }[] = [];
    const telemetry = { capture: (name: string, properties: unknown) => captured.push({ name, properties }) } as unknown as Telemetry;
    const action = new ExportUserTemplateAction(store, codec, downloader, RESTRICTED_POLICY, telemetry, new ErrorNameTelemetryDescriber());

    expect(() => action.execute('locked-template')).toThrow(TemplateExportRestrictedError);
    expect(downloaded).toBe(false);
    expect(captured).toEqual([
      { name: 'template_export_failed', properties: expect.objectContaining({ error_name: 'TemplateExportRestrictedError' }) },
    ]);
  });
});
