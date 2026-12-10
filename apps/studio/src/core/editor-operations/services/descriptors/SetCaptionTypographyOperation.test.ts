import { describe, expect, it } from 'vitest';
import type { EditorStore } from '@core/editor/store/EditorStore';
import { ActiveSheetEditRunner } from '@core/editor-operations/services/ActiveSheetEditRunner';
import { CaptionReflowDetector } from '@core/editor-operations/services/CaptionReflowDetector';
import { EditorRefParser } from '@core/editor-operations/services/EditorRefParser';
import { OperationFontResolver } from '@core/editor-operations/services/OperationFontResolver';
import { SheetRefResolver } from '@core/editor-operations/services/SheetRefResolver';
import { SetCaptionTypographyOperation } from '@core/editor-operations/services/descriptors/SetCaptionTypographyOperation';
import { CaptionOperationsTestProject } from '@core/editor-operations/testing/CaptionOperationsTestProject';
import { CaptionScripts } from '@core/fonts/domain/CaptionScripts';
import { FontScriptClassifier } from '@core/fonts/services/FontScriptClassifier';
import { ScriptRowResolver } from '@core/fonts/services/ScriptRowResolver';
import { SetActiveSheetAction } from '@core/sheets/actions/SetActiveSheetAction';
import { UpdateSheetVariantAction } from '@core/sheets/actions/style/UpdateSheetVariantAction';
import { UpdateTypographyAction } from '@core/sheets/actions/style/UpdateTypographyAction';
import { LinkedSheetsPropagationNotifier } from '@core/sheets/services/LinkedSheetsPropagationNotifier';
import { LinkedSheetsSync } from '@core/sheets/services/LinkedSheetsSync';
import type { FontUserBlob } from '@core/user-blobs/domain/UserBlob';
import { UserBlobsStore } from '@core/user-blobs/store/UserBlobsStore';

const project = new CaptionOperationsTestProject();
const plain = project.template({ id: 'plain' });

/** Captions on `main` (active) and on `hook`. */
function twoSheetProject(): EditorStore {
  return project.store([project.sheet('main', plain), project.sheet('hook', plain)]);
}

function uploadedFont(family: string): FontUserBlob {
  return { id: `font-${family}`, kind: 'font', mimeType: 'font/ttf', blob: new Blob([]), family, format: 'truetype' };
}

function operationOn(store: EditorStore, uploaded: ReadonlyArray<FontUserBlob> = []): SetCaptionTypographyOperation {
  const parser = new EditorRefParser();
  return new SetCaptionTypographyOperation(
    new SheetRefResolver(store, parser),
    store,
    parser,
    new OperationFontResolver(new UserBlobsStore(uploaded), new ScriptRowResolver(new FontScriptClassifier())),
    new ActiveSheetEditRunner(store, new SetActiveSheetAction(store)),
    new UpdateTypographyAction(store, project.inertRefresh(), new LinkedSheetsSync(new LinkedSheetsPropagationNotifier())),
    new UpdateSheetVariantAction(store, project.inertRefresh()),
    project.inertRefresh(),
    new CaptionReflowDetector(),
  );
}

describe('set_caption_typography', () => {
  it('sets the font and the size of the sheet named, leaving the other sheet and other script slots as they were', async () => {
    const store = twoSheetProject();
    const arabicBefore = store.sheet('hook')?.typographyConfig.fontStack.familyFor('arabic');

    const result = await operationOn(store).run({ sheet: 'sheet:hook', font: 'anton', sizeCqh: 6, case: 'uppercase' });

    expect(result.output).toEqual({ sheet: 'sheet:hook', changed: ['fontStack', 'fontSize', 'textCase'] });
    const hook = store.sheet('hook')?.typographyConfig;
    expect([hook?.fontStack.familyFor('latin'), hook?.fontStack.familyFor('arabic'), hook?.fontSize, hook?.textCase]).toEqual(['Anton', arabicBefore, 6, 'uppercase']);
    expect(store.sheet('main')?.typographyConfig).toEqual(plain.typography);
  });

  it('applies an uploaded font to the sheet\'s active scripts, or only the script named', async () => {
    const store = twoSheetProject();
    const bilingual = store.sheet('main')!.with({
      scripts: new CaptionScripts(null, new Set(['latin']), false, new Set([0x0d85])),
    });
    store.patch({ sheets: store.snapshot().sheets.map((sheet) => (sheet.id === 'main' ? bilingual : sheet)) });
    const latinBefore = bilingual.typographyConfig.fontStack.familyFor('latin');

    const onlySinhala = await operationOn(store, [uploadedFont('Gemunu Libre')]).run({ font: 'Gemunu Libre', script: 'other' });
    expect(onlySinhala.ok).toBe(true);
    expect(store.sheet('main')?.typographyConfig.fontStack.familyFor('other')).toBe('Gemunu Libre');
    expect(store.sheet('main')?.typographyConfig.fontStack.familyFor('latin')).toBe(latinBefore);

    const bothScripts = await operationOn(store, [uploadedFont('Gemunu Libre')]).run({ font: 'Gemunu Libre' });
    expect(bothScripts.ok).toBe(true);
    expect(store.sheet('main')?.typographyConfig.fontStack.familyFor('latin')).toBe('Gemunu Libre');
    expect(store.sheet('main')?.typographyConfig.fontStack.familyFor('other')).toBe('Gemunu Libre');
  });

  it('applies a non-Latin bundled font to its active script without script specified, and refuses when that script is absent', async () => {
    const store = twoSheetProject();
    const refused = await operationOn(store).run({ font: 'Amiri' });
    expect(refused.ok).toBe(false);

    const arabicSheet = store.sheet('main')!.with({ scripts: new CaptionScripts('arabic', new Set(['arabic', 'latin']), false, new Set()) });
    store.patch({ sheets: store.snapshot().sheets.map((sheet) => (sheet.id === 'main' ? arabicSheet : sheet)) });
    const latinBefore = arabicSheet.typographyConfig.fontStack.familyFor('latin');

    const applied = await operationOn(store).run({ font: 'Amiri' });
    expect(applied.ok).toBe(true);
    expect(store.sheet('main')?.typographyConfig.fontStack.familyFor('arabic')).toBe('Amiri');
    expect(store.sheet('main')?.typographyConfig.fontStack.familyFor('latin')).toBe(latinBefore);
  });

  it('refuses an inactive script, an incompatible bundled font, or an unknown font, changing nothing', async () => {
    const store = twoSheetProject();
    const before = store.snapshot();

    const unknown = await operationOn(store).run({ font: 'Comic Sans', sizeCqh: 6 });
    const inactive = await operationOn(store).run({ font: 'Inter Variable', script: 'greek' });
    const scriptAlone = await operationOn(store).run({ script: 'latin' });

    expect(unknown.ok).toBe(false);
    expect(unknown.problems[0]?.message).toContain('list_catalog');
    expect(inactive.ok).toBe(false);
    expect(inactive.problems[0]?.message).toContain('greek');
    expect(scriptAlone.ok).toBe(false);
    expect(store.snapshot()).toBe(before);
  });
});
