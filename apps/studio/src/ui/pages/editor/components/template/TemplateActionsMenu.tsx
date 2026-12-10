import { forwardRef, useState } from 'react';
import { Download, Pencil, Share2, Trash2 } from 'lucide-react';
import { Popover } from '@ui/_shared/components/Popover/Popover';
import { usePopoverNav } from '@ui/_shared/components/Popover/usePopoverNav';

interface TemplateActionsMenuProps {
  onShare?: (() => void) | undefined;
  onExport?: (() => void) | undefined;
  onRename?: (() => void) | undefined;
  onDelete?: (() => void) | undefined;
}

const TRIGGER_CLASS =
  'inline-flex items-center justify-center w-5 h-5 rounded-full border-0 p-0 shadow-sm ' +
  'bg-black/60 backdrop-blur-sm text-white/80 cursor-pointer ' +
  '[@media(hover:hover)]:opacity-0 group-hover/card:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 ' +
  'transition-[opacity,background-color,color] duration-quick ease-standard ' +
  'hover:bg-black/85 hover:text-white data-[state=open]:bg-black/85 data-[state=open]:text-white ' +
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent';

const MENU_SCREEN = 'p-1.5 flex flex-col gap-0.5 w-[160px] box-border';

const MENU_ITEM_BASE =
  'flex items-center gap-2 w-full text-left text-xs px-2 py-2 rounded-xs border-none bg-transparent cursor-pointer ' +
  'transition-colors duration-quick ease-standard focus-visible:outline-none';

const MENU_ITEM = `${MENU_ITEM_BASE} text-fg-secondary hover:bg-surface-3 hover:text-fg-primary focus-visible:bg-surface-3 focus-visible:text-fg-primary`;
const MENU_ITEM_DANGER = `${MENU_ITEM_BASE} text-fg-secondary hover:bg-danger/15 hover:text-danger focus-visible:bg-danger/15 focus-visible:text-danger`;

/**
 * Kebab menu attached to a user-saved template card in the gallery.
 * Groups management actions (Share link, Export, Rename, Delete) under
 * one compact trigger so the card preview stays legible at narrow widths.
 */
export function TemplateActionsMenu({
  onShare,
  onExport,
  onRename,
  onDelete,
}: TemplateActionsMenuProps) {
  const [open, setOpen] = useState(false);

  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      trigger={<MenuTriggerButton />}
      screens={{
        menu: (
          <MenuScreen
            onShare={onShare}
            onExport={onExport}
            onRename={onRename}
            onDelete={onDelete}
          />
        ),
      }}
      initialScreen="menu"
      align="start"
    />
  );
}

const MenuTriggerButton = forwardRef<HTMLButtonElement>(
  function MenuTriggerButton(props, ref) {
    return (
      <button
        {...props}
        ref={ref}
        type="button"
        className={TRIGGER_CLASS}
        aria-label="Saved template actions"
        title="Saved template actions"
      >
        <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
          <circle cx="2.5" cy="6" r="1.15" fill="currentColor" />
          <circle cx="6" cy="6" r="1.15" fill="currentColor" />
          <circle cx="9.5" cy="6" r="1.15" fill="currentColor" />
        </svg>
      </button>
    );
  },
);

function MenuScreen({
  onShare,
  onExport,
  onRename,
  onDelete,
}: TemplateActionsMenuProps) {
  const nav = usePopoverNav();
  return (
    <div className={MENU_SCREEN}>
      {onShare && (
        <button
          type="button"
          className={MENU_ITEM}
          onClick={() => { nav.close(); onShare(); }}
        >
          <Share2 size={14} />
          <span className="flex-1">Share link</span>
        </button>
      )}
      {onExport && (
        <button
          type="button"
          className={MENU_ITEM}
          onClick={() => { nav.close(); onExport(); }}
        >
          <Download size={14} />
          <span className="flex-1">Export</span>
        </button>
      )}
      {onRename && (
        <button
          type="button"
          className={MENU_ITEM}
          onClick={() => { nav.close(); onRename(); }}
        >
          <Pencil size={14} />
          <span className="flex-1">Rename</span>
        </button>
      )}
      {onDelete && (
        <button
          type="button"
          className={MENU_ITEM_DANGER}
          onClick={() => { nav.close(); onDelete(); }}
        >
          <Trash2 size={14} />
          <span className="flex-1">Delete</span>
        </button>
      )}
    </div>
  );
}
