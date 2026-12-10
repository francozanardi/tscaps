import { memo, useCallback, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Upload } from 'lucide-react';
import type { Template } from '@core/templates/domain/Template';
import type { TemplateLibraryView } from '@core/templates/store/TemplateLibraryStore';
import { MAX_USER_TEMPLATES } from '@core/user-templates/domain/UserTemplate';
import { TemplateSelector } from '@ui/pages/editor/components/template/TemplateSelector';
import { AiTagsMissingWarning } from '@ui/pages/editor/components/template/AiTagsMissingWarning';
import { TemplateSaveMenu } from '@ui/pages/editor/components/template/TemplateSaveMenu';
import { EditorTab, type SheetScope } from '@ui/pages/editor/components/sidebar/tabs/EditorTab';
import { Tooltip } from '@ui/_shared/components/Tooltip/Tooltip';
import { PromptDialog } from '@ui/_shared/components/Dialog/PromptDialog';
import { ConfirmDialog } from '@ui/_shared/components/Dialog/ConfirmDialog';
import { Toast, TOAST_AUTO_DISMISS_MS } from '@ui/_shared/components/Toast/Toast';
import { useSheets } from '@ui/_shared/contexts/modules/SheetsContext';
import { useUserTemplates } from '@ui/_shared/contexts/modules/UserTemplatesContext';
import { useTemplateAccess } from '@ui/_shared/hooks/useTemplateAccess';

const HEADER_BUTTON_CLASS =
  'inline-flex items-center justify-center w-8 h-8 rounded-xs bg-transparent border-none text-fg-faint cursor-pointer ' +
  'transition-colors duration-quick ease-standard hover:text-fg-secondary focus-visible:outline-none focus-visible:text-fg-secondary';

const MODERN_MISSING_TAGS_ADORNMENTS = { modern: <AiTagsMissingWarning /> } as const;

interface TemplatesTabProps {
  sheetScope: SheetScope;
  templates: Template[];
  library: TemplateLibraryView;
}


export const TemplatesTab = memo(function TemplatesTab({ sheetScope, templates, library }: TemplatesTabProps) {
  const sheets = useSheets();
  const userTemplatesContext = useUserTemplates();
  const templateAccess = useTemplateAccess();
  const sectionAdornments = MODERN_MISSING_TAGS_ADORNMENTS;
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savingChanges, setSavingChanges] = useState(false);
  const [importing, setImporting] = useState(false);
  const importInputRef = useRef<HTMLInputElement>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [pendingRenameId, setPendingRenameId] = useState<string | null>(null);
  const [renameError, setRenameError] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [toastError, setToastError] = useState<string | null>(null);
  const dismissToastError = useCallback(() => setToastError(null), []);
  const [toastSuccess, setToastSuccess] = useState<string | null>(null);
  const dismissToastSuccess = useCallback(() => setToastSuccess(null), []);

  const userTemplateEntries = userTemplatesContext.userTemplates;

  // Newest edits float to the top — `updatedAt` covers both freshly
  // saved entries (createdAt === updatedAt) and ones the user just
  // overwrote via "Save changes". Sort is on the entry, then project
  // to `Template[]` for the picker.
  const userTemplates = useMemo<readonly Template[]>(
    () => {
      const sorted = [...userTemplateEntries].sort(
        (a, b) => b.updatedAt.getTime() - a.updatedAt.getTime(),
      );
      return sorted.map((entry) => entry.template);
    },
    [userTemplateEntries],
  );

  const onSelectTemplate = useCallback(
    (template: Template) => sheets.actions.style.setTemplate.execute(template),
    [sheets],
  );

  const onSaveConfirm = useCallback(
    async (name: string) => {
      setSaveError(null);
      setSaving(true);
      try {
        const saved = await userTemplatesContext.save({
          name,
          sheet: sheetScope.activeSheet,
          parentTemplateId: sheetScope.activeSheet.template.metadata.id,
        });
        setSaveDialogOpen(false);
        sheets.actions.style.setTemplate.execute(saved.template);
        setToastSuccess('Template saved');
      } catch (err) {
        setSaveError(err instanceof Error ? err.message : 'Could not save the template.');
      } finally {
        setSaving(false);
      }
    },
    [userTemplatesContext, sheetScope.activeSheet, sheets],
  );

  const onSaveCancel = useCallback(() => {
    setSaveDialogOpen(false);
    setSaveError(null);
  }, []);

  const onDeleteRequest = useCallback((id: string) => {
    setPendingDeleteId(id);
  }, []);

  const onDeleteConfirm = useCallback(async () => {
    const id = pendingDeleteId;
    if (!id) return;
    setPendingDeleteId(null);
    try {
      await userTemplatesContext.delete(id);
      setToastSuccess('Template deleted');
    } catch (err) {
      setToastError(err instanceof Error ? err.message : 'Could not delete the template.');
    }
  }, [pendingDeleteId, userTemplatesContext]);

  const pendingDeleteName = useMemo(() => {
    if (!pendingDeleteId) return '';
    const match = userTemplateEntries.find((entry) => entry.template.metadata.id === pendingDeleteId);
    return match?.template.metadata.name ?? 'this template';
  }, [pendingDeleteId, userTemplateEntries]);

  const pendingRenameCurrentName = useMemo(() => {
    if (!pendingRenameId) return '';
    const match = userTemplateEntries.find((entry) => entry.template.metadata.id === pendingRenameId);
    return match?.template.metadata.name ?? '';
  }, [pendingRenameId, userTemplateEntries]);

  const onRenameRequest = useCallback((id: string) => {
    setPendingRenameId(id);
  }, []);

  const onRenameConfirm = useCallback(
    async (newName: string) => {
      const id = pendingRenameId;
      if (!id) return;
      setRenameError(null);
      setRenaming(true);
      try {
        const renamed = await userTemplatesContext.rename(id, newName);
        setPendingRenameId(null);
        // Refresh the active sheet if its template just changed name,
        // so the header label and other surfaces update immediately.
        if (sheetScope.activeSheet.template.metadata.id === id) {
          sheets.actions.style.setTemplate.execute(renamed.template);
        }
      } catch (err) {
        setRenameError(err instanceof Error ? err.message : 'Could not rename the template.');
      } finally {
        setRenaming(false);
      }
    },
    [pendingRenameId, userTemplatesContext, sheetScope.activeSheet, sheets],
  );

  const onRenameCancel = useCallback(() => {
    setPendingRenameId(null);
    setRenameError(null);
  }, []);

  const activeSheetUserTemplateId = useMemo(() => {
    const id = sheetScope.activeSheet.template.metadata.id;
    return userTemplateEntries.some((entry) => entry.template.metadata.id === id) ? id : null;
  }, [sheetScope.activeSheet.template.metadata.id, userTemplateEntries]);

  const canSaveActiveTemplate = templateAccess.canSaveCopy(sheetScope.activeSheet.template);

  const onSaveChanges = useCallback(async () => {
    if (!activeSheetUserTemplateId) return;
    if (!canSaveActiveTemplate) {
      return;
    }
    setSavingChanges(true);
    try {
      const overwritten = await userTemplatesContext.overwrite(
        activeSheetUserTemplateId,
        sheetScope.activeSheet,
      );
      sheets.actions.style.setTemplate.execute(overwritten.template);
      setToastSuccess('Template saved');
    } catch (err) {
      setToastError(err instanceof Error ? err.message : 'Could not save changes to the template.');
    } finally {
      setSavingChanges(false);
    }
  }, [
    activeSheetUserTemplateId,
    canSaveActiveTemplate,
    userTemplatesContext,
    sheetScope.activeSheet,
    sheets,
  ]);

  const onExportUserTemplate = useCallback(
    (id: string) => {
      const match = userTemplateEntries.find((entry) => entry.template.metadata.id === id);
      if (match && !templateAccess.canAccessCode(match.template)) {
        return;
      }
      try {
        userTemplatesContext.exportTemplate(id);
      } catch {
        setToastError('Could not export the template.');
      }
    },
    [
      userTemplateEntries,
      templateAccess,
      userTemplatesContext,
    ],
  );


  const onImportButtonClick = useCallback(() => {
    importInputRef.current?.click();
  }, []);

  const onImportFileSelected = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file) return;
      setImporting(true);
      try {
        const imported = await userTemplatesContext.importTemplate(file);
        sheets.actions.style.setTemplate.execute(imported.template);
        setToastSuccess('Template imported');
      } catch (err) {
        setToastError(describeImportError(err));
      } finally {
        setImporting(false);
      }
    },
    [userTemplatesContext, sheets],
  );

  const onSaveButtonClick = useCallback(() => {
    if (!canSaveActiveTemplate) {
      return;
    }
    setSaveDialogOpen(true);
  }, [
    canSaveActiveTemplate,
  ]);

  const hasUnsavedChanges = useMemo(
    () => userTemplatesContext.hasUnsavedChanges(sheetScope.activeSheet),
    [userTemplatesContext, sheetScope.activeSheet],
  );

  const headerAction = (
    <>
      <Tooltip text="Import template file">
        <button
          type="button"
          onClick={onImportButtonClick}
          disabled={importing}
          aria-label="Import template file"
          className={HEADER_BUTTON_CLASS}
        >
          {importing
            ? <Loader2 size={15} strokeWidth={2} className="animate-spin" />
            : <Upload size={15} strokeWidth={2} />}
        </button>
      </Tooltip>
      <TemplateSaveMenu
        hasUnsavedChanges={hasUnsavedChanges}
        canSaveChanges={activeSheetUserTemplateId !== null}
        busy={savingChanges}
        onSaveChanges={onSaveChanges}
        onSaveAsNew={onSaveButtonClick}
      />
    </>
  );

  return (
    <EditorTab title="Templates" sheetScope={sheetScope} headerAction={headerAction}>
      <input
        ref={importInputRef}
        type="file"
        accept=".tscaps-template,.json,application/json"
        className="hidden"
        onChange={onImportFileSelected}
      />
      <TemplateSelector
        templates={templates}
        userTemplates={userTemplates}
        selectedTemplate={sheetScope.activeSheet.template}
        onSelect={onSelectTemplate}
        onExportUserTemplate={onExportUserTemplate}
        onDeleteUserTemplate={onDeleteRequest}
        onRenameUserTemplate={onRenameRequest}
        library={library}
        sectionAdornments={sectionAdornments}
      />

      <PromptDialog
        open={saveDialogOpen}
        label="Template name"
        defaultValue={sheetScope.activeSheet.template.metadata.name}
        confirmLabel="Save"
        validate={userTemplatesContext.validateName}
        maxLength={userTemplatesContext.nameMaxLength}
        errorMessage={saveError}
        loading={saving}
        onConfirm={onSaveConfirm}
        onCancel={onSaveCancel}
      />

      <PromptDialog
        open={pendingRenameId !== null}
        label="Rename template"
        defaultValue={pendingRenameCurrentName}
        confirmLabel="Rename"
        validate={userTemplatesContext.validateName}
        maxLength={userTemplatesContext.nameMaxLength}
        errorMessage={renameError}
        loading={renaming}
        onConfirm={onRenameConfirm}
        onCancel={onRenameCancel}
      />

      <ConfirmDialog
        open={pendingDeleteId !== null}
        message={`Delete “${pendingDeleteName}”? Projects that use this template will be switched to the default template. This cannot be undone.`}
        confirmLabel="Delete"
        danger
        onConfirm={onDeleteConfirm}
        onCancel={() => setPendingDeleteId(null)}
      />


      <Toast
        open={toastSuccess !== null}
        tone="success"
        icon={<CheckCircle2 size={16} strokeWidth={2.5} />}
        title={toastSuccess ?? ''}
        duration={TOAST_AUTO_DISMISS_MS}
        onDismiss={dismissToastSuccess}
      />

      <Toast
        open={toastError !== null}
        tone="error"
        icon={<AlertCircle size={16} strokeWidth={2.5} />}
        title={toastError ?? ''}
        onDismiss={dismissToastError}
      />
    </EditorTab>
  );
});


function describeImportError(error: unknown): string {
  if (!(error instanceof Error)) return 'Could not import the template.';
  if (error.name === 'UserTemplateQuotaError') {
    return `You can save up to ${MAX_USER_TEMPLATES} templates. Delete one before importing another.`;
  }
  if (error.name === 'InvalidTemplateFileError') {
    return 'This file is not a valid tscaps template.';
  }
  return 'Could not import the template.';
}
