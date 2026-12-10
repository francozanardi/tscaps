import { ErrorNameTelemetryDescriber } from '@core/errors/services/ErrorNameTelemetryDescriber';
import { StructuralEquality } from '@core/_shared/services/StructuralEquality';
import type { TelemetryModule } from '@bootstrap/wiring/telemetry';
import type { FileDownloader } from '@core/_shared/domain/FileDownloader';
import type { IndexedDbClient } from '@core/_shared/infrastructure/IndexedDbClient';
import type { IndexedDbStoreDefinition } from '@core/_shared/infrastructure/IndexedDbStoreDefinition';
import { IndexedDbUserTemplateRepository } from '@core/user-templates/infrastructure/repositories/IndexedDbUserTemplateRepository';
import type { TemplateSerializer } from '@core/templates/services/TemplateSerializer';
import type { UserTemplateRepository } from '@core/user-templates/domain/UserTemplateRepository';
import { UserSavedTemplateRepository } from '@core/user-templates/infrastructure/repositories/UserSavedTemplateRepository';
import { UnsavedTemplateChangesDetector } from '@core/user-templates/services/UnsavedTemplateChangesDetector';
import { TemplateFromSheetBuilder } from '@core/user-templates/services/TemplateFromSheetBuilder';
import { ExternalTemplateCssValidator } from '@core/user-templates/services/ExternalTemplateCssValidator';
import { UserTemplateFileCodec } from '@core/user-templates/services/UserTemplateFileCodec';
import { UserTemplateLibraryHydrator } from '@core/user-templates/services/UserTemplateLibraryHydrator';
import { SaveUserTemplateAction } from '@core/user-templates/actions/SaveUserTemplateAction';
import { DeleteUserTemplateAction } from '@core/user-templates/actions/DeleteUserTemplateAction';
import { RenameUserTemplateAction } from '@core/user-templates/actions/RenameUserTemplateAction';
import { OverwriteUserTemplateAction } from '@core/user-templates/actions/OverwriteUserTemplateAction';
import { ExportUserTemplateAction } from '@core/user-templates/actions/ExportUserTemplateAction';
import { ImportUserTemplateAction } from '@core/user-templates/actions/ImportUserTemplateAction';
import type { UserTemplatesStore } from '@core/user-templates/store/UserTemplatesStore';
import { UserTemplateNameValidator } from '@core/user-templates/services/UserTemplateNameValidator';
import type { TemplateBrowserSupportChecker } from '@core/browser-support/services/TemplateBrowserSupportChecker';
import type { TemplatesModule } from '@bootstrap/wiring/templates';
import type { EngineModule } from '@bootstrap/wiring/engine';

export interface UserTemplatesDependencies {
  readonly indexedDb: IndexedDbClient;
  readonly fileDownloader: FileDownloader;
  readonly engine: EngineModule;
  readonly templates: TemplatesModule;
  readonly store: UserTemplatesStore;
  readonly templateSupportChecker: TemplateBrowserSupportChecker;
  readonly telemetry: TelemetryModule;
}

export type UserTemplatesModule = Awaited<ReturnType<typeof bootUserTemplates>>;

/**
 * Boots the user-templates feature. Hydrates the observable library
 * from the IndexedDB repository and wires every CRUD action plus the
 * rename, overwrite, export, and import variants. Returns the hydrator
 * alongside the store so project-lifecycle coordinators can refresh
 * the library whenever they need to.
 */
export async function bootUserTemplates(deps: UserTemplatesDependencies) {
  const templateSerializer = deps.templates.serializer;
  const repository = buildRepository(templateSerializer, deps);
  const templateRepository = new UserSavedTemplateRepository(repository);
  const store = deps.store;
  const libraryHydrator = new UserTemplateLibraryHydrator(repository, store);
  const templateFromSheetBuilder = new TemplateFromSheetBuilder(deps.engine.svgFilterDefinitionsParser);
  const nameValidator = new UserTemplateNameValidator();
  const externalCssValidator = new ExternalTemplateCssValidator();
  const fileCodec = new UserTemplateFileCodec(templateSerializer, externalCssValidator);
  const telemetry = deps.telemetry.telemetry;
  const errorNames = new ErrorNameTelemetryDescriber();
  return {
    repository,
    templateRepository,
    store,
    libraryHydrator,
    nameValidator,
    templateSupportChecker: deps.templateSupportChecker,
    unsavedChangesDetector: new UnsavedTemplateChangesDetector(new StructuralEquality()),
    actions: {
      save: new SaveUserTemplateAction(
        repository,
        templateFromSheetBuilder,
        store,
        nameValidator,
        telemetry,
        deps.templates.accessPolicy,
      ),
      delete: new DeleteUserTemplateAction(repository, store),
      rename: new RenameUserTemplateAction(repository, store, nameValidator),
      overwrite: new OverwriteUserTemplateAction(
        repository,
        templateFromSheetBuilder,
        store,
        telemetry,
        deps.templates.accessPolicy,
      ),
      exportTemplate: new ExportUserTemplateAction(
        store,
        fileCodec,
        deps.fileDownloader,
        deps.templates.accessPolicy,
        telemetry,
        errorNames,
      ),
      importTemplate: new ImportUserTemplateAction(repository, fileCodec, store, nameValidator, telemetry, errorNames),
    },
  };
}

function buildRepository(
  templateSerializer: TemplateSerializer,
  deps: UserTemplatesDependencies,
): UserTemplateRepository {
  return new IndexedDbUserTemplateRepository(deps.indexedDb, templateSerializer);
}

/**
 * Returns the user-templates store schema for the shared IndexedDB
 * connection. Registered with the shared client at bootstrap so the
 * store exists before the first read or write.
 */
export function buildUserTemplatesIndexedDbStoreDefinition(): IndexedDbStoreDefinition {
  return {
    name: 'user-templates',
    keyPath: 'id',
  };
}
