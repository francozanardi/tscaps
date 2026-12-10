import { forwardRef, useState } from 'react';
import { BookmarkPlus, Loader2, Save } from 'lucide-react';
import { Popover } from '@ui/_shared/components/Popover/Popover';
import { Tooltip } from '@ui/_shared/components/Tooltip/Tooltip';
import { usePopoverNav } from '@ui/_shared/components/Popover/usePopoverNav';

interface TemplateSaveMenuProps {
  /** The look on the sheet holds something its template does not; a dot on the button says so. */
  hasUnsavedChanges: boolean;
  /**
   * The sheet is on a template the user saved: the button opens a menu to
   * save into it or as a new one. Otherwise it saves a new one straight away.
   */
  canSaveChanges: boolean;
  /** A save into the current template is under way: the button spins and stays shut. */
  busy: boolean;
  onSaveChanges: () => void;
  onSaveAsNew: () => void;
}

// One icon in the chrome tone, as every tab header action is. What makes
// it findable is the dot, and the dot only shows when there is something
// to save: an invitation at the moment it applies, quieter than the
// project's Save in the top bar, which stays the editor's main one.
const TRIGGER_CLASS =
  'relative inline-flex items-center justify-center w-8 h-8 rounded-xs bg-transparent border-none text-fg-faint cursor-pointer ' +
  'transition-colors duration-quick ease-standard hover:text-fg-secondary data-[state=open]:text-fg-secondary ' +
  'focus-visible:outline-none focus-visible:text-fg-secondary disabled:cursor-default';
const UNSAVED_DOT =
  'absolute top-[7px] right-[6px] w-[6px] h-[6px] rounded-full bg-accent ring-2 ring-surface-1 pointer-events-none';

const MENU_SCREEN = 'p-1.5 flex flex-col gap-0.5 w-[200px] box-border';
const MENU_ITEM =
  'flex items-center gap-2 w-full text-left text-xs px-2 py-2 rounded-xs border-none bg-transparent cursor-pointer ' +
  'text-fg-secondary transition-colors duration-quick ease-standard ' +
  'hover:bg-surface-3 hover:text-fg-primary focus-visible:outline-none focus-visible:bg-surface-3 focus-visible:text-fg-primary';

/**
 * The Templates tab's save action. On a template the user saved it opens
 * a menu, since saving into it and saving a new one are both readings of
 * "save" there; anywhere else there is only one, and it runs on click.
 */
export function TemplateSaveMenu({
  hasUnsavedChanges,
  canSaveChanges,
  busy,
  onSaveChanges,
  onSaveAsNew,
}: TemplateSaveMenuProps) {
  const [open, setOpen] = useState(false);
  if (!canSaveChanges) {
    return (
      <Tooltip text="Save template">
        <SaveTrigger busy={busy} hasUnsavedChanges={hasUnsavedChanges} onClick={onSaveAsNew} />
      </Tooltip>
    );
  }
  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      trigger={<SaveTrigger busy={busy} hasUnsavedChanges={hasUnsavedChanges} />}
      triggerTooltip="Save template"
      screens={{ menu: <SaveMenu onSaveChanges={onSaveChanges} onSaveAsNew={onSaveAsNew} /> }}
      initialScreen="menu"
      align="end"
    />
  );
}

interface SaveTriggerProps {
  busy: boolean;
  hasUnsavedChanges: boolean;
  onClick?: () => void;
}

// Forwards its ref and the props it is handed, so it can stand as the
// trigger of a tooltip or a popover.
const SaveTrigger = forwardRef<HTMLButtonElement, SaveTriggerProps>(
  function SaveTrigger({ busy, hasUnsavedChanges, ...forwardedProps }, ref) {
    return (
      <button
        {...forwardedProps}
        ref={ref}
        type="button"
        disabled={busy}
        aria-label={hasUnsavedChanges ? 'Save template, the look has unsaved changes' : 'Save template'}
        className={TRIGGER_CLASS}
      >
        {busy
          ? <Loader2 size={15} strokeWidth={2} className="animate-spin" />
          : <Save size={15} strokeWidth={2} />}
        {hasUnsavedChanges && !busy && <span className={UNSAVED_DOT} />}
      </button>
    );
  },
);

interface SaveMenuProps {
  onSaveChanges: () => void;
  onSaveAsNew: () => void;
}

function SaveMenu({ onSaveChanges, onSaveAsNew }: SaveMenuProps) {
  const nav = usePopoverNav();
  return (
    <div className={MENU_SCREEN}>
      <button type="button" className={MENU_ITEM} onClick={() => { nav.close(); onSaveChanges(); }}>
        <Save size={14} />
        <span className="flex-1">Save changes</span>
      </button>
      <button type="button" className={MENU_ITEM} onClick={() => { nav.close(); onSaveAsNew(); }}>
        <BookmarkPlus size={14} />
        <span className="flex-1">Save as new template</span>
      </button>
    </div>
  );
}
