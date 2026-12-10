import type { ProjectMigration } from '@core/projects/services/migrations/ProjectMigration';

/**
 * v39 → v40: a graphic names the project's files its code is handed
 * (`assets`). A v39 graphic had none, and a graphic with no such field is
 * handed none, so the step only advances the version: what it buys is
 * that a build still on v39, which drops the field, refuses a v40 project
 * instead of saving it with its graphics' files unlinked.
 */
export class ProjectV39ToV40Migration implements ProjectMigration {
  readonly fromVersion = 39;

  migrate(data: Record<string, unknown>): Record<string, unknown> {
    return { ...data };
  }
}
