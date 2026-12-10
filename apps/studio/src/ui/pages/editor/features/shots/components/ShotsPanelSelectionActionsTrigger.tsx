import { forwardRef } from 'react';
import { ChevronUp } from 'lucide-react';

const TRIGGER_BUTTON_CLASS =
  'inline-flex items-center gap-1 h-7 pl-3 pr-2 shrink-0 rounded-xs border-none cursor-pointer whitespace-nowrap '
  + 'bg-accent text-fg-on-accent text-2xs font-medium hover:bg-accent-hover data-[state=open]:bg-accent-hover '
  + 'transition-colors duration-quick ease-standard '
  + 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:ring-offset-2';

/** The primary *Actions* button of the shots panel's selection bars, which opens their menu upwards. */
export const ShotsPanelSelectionActionsTrigger = forwardRef<HTMLButtonElement>(function ShotsPanelSelectionActionsTrigger(props, ref) {
  return (
    <button {...props} ref={ref} type="button" className={TRIGGER_BUTTON_CLASS}>
      Actions <ChevronUp size={13} aria-hidden />
    </button>
  );
});
