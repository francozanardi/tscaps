// The menu behind the *Actions* button of the shots panel's selection bars, for layers and for shots.

export const SCREEN_CLASS = 'p-1 flex flex-col gap-0.5 w-[200px] box-border';
export const SUB_SCREEN_CLASS = 'p-1 pt-2 flex flex-col gap-0.5 w-[200px] box-border';

const ITEM_BASE_CLASS =
  'flex items-center gap-2 w-full text-left text-2xs px-2 py-[7px] rounded-xs border-none bg-transparent cursor-pointer whitespace-nowrap '
  + 'transition-colors duration-quick ease-standard focus-visible:outline-none '
  + 'disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent';
export const ITEM_CLASS =
  `${ITEM_BASE_CLASS} text-fg-secondary hover:bg-surface-3 hover:text-fg-primary `
  + 'focus-visible:bg-surface-3 focus-visible:text-fg-primary disabled:hover:text-fg-secondary';
export const DANGER_ITEM_CLASS =
  `${ITEM_BASE_CLASS} text-danger/75 hover:bg-danger/10 hover:text-danger `
  + 'focus-visible:bg-danger/10 focus-visible:text-danger disabled:hover:text-danger/75';
