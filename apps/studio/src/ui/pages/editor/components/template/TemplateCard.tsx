import { memo, useCallback, useRef, useState, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import type { Template } from '@core/templates/domain/Template';
import { TemplatePreviewFrame } from '@ui/_shared/components/TemplatePreview/TemplatePreviewFrame';
import { TemplateActionsMenu } from '@ui/pages/editor/components/template/TemplateActionsMenu';
import { TemplateFavoriteButton } from '@ui/pages/editor/components/template/TemplateFavoriteButton';
import { TemplateNewBadge } from '@ui/pages/editor/components/template/TemplateNewBadge';

interface TemplateCardProps {
  template: Template;
  isSelected: boolean;
  isFavorite: boolean;
  /** Recently added to the gallery; the card carries a "New" mark. */
  isNew: boolean;
  /** Optional corner mark overlaid on the card. */
  badge?: ReactNode;
  onSelect: (template: Template) => void;
  onToggleFavorite: (templateId: string) => void;
  /**
   * Copies or opens a public share link for this user-saved template.
   * Provided only on surfaces that support shared links.
   */
  onShare?: (() => void) | undefined;
  /**
   * Downloads this template as a portable `.tscaps-template` file.
   * Provided only for user-saved entries.
   */
  onExport?: (() => void) | undefined;
  /**
   * Removes this template from the user library. Provide only for
   * user-saved templates surfaced in a management view; built-ins
   * leave it unset so no delete affordance appears.
   */
  onDelete?: (() => void) | undefined;
  /**
   * Opens a rename flow for this template. Surfaced with the same
   * gating as `onDelete` — user-saved entries only.
   */
  onRename?: (() => void) | undefined;
}

// Every card carries a scoped stylesheet, SVG filter defs, the template's
// full DOM tree, and two ResizeObservers. Rendering the whole gallery at
// once pushes low-memory mobile browsers past the borderline OOM. The
// browser skips render for cards outside the viewport; the intrinsic size
// keeps the scrollbar stable until each card is first painted.
const OFFSCREEN_RENDER_SKIP_CLASS = '[content-visibility:auto] [contain-intrinsic-size:auto_120px]';

// Selection reads the same here as it does on a clip card and in the
// asset picker: the accent edge plus a halo, and a mark that survives
// whatever the card is showing behind it.
const FRAME_BASE =
  'w-full bg-transparent border-[1.5px] rounded-md cursor-pointer flex flex-col overflow-hidden p-0 ' +
  'transition-colors duration-quick ease-standard focus-visible:outline-none';
const FRAME_SELECTED = 'border-accent';
const FRAME_IDLE =
  'border-edge-subtle hover:border-edge-strong focus-visible:border-accent ' +
  'focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/40';
const ACTIVE_BADGE =
  'absolute bottom-1 left-1 inline-flex items-center justify-center w-4 h-4 rounded-full ' +
  'bg-accent text-fg-on-accent pointer-events-none';


export const TemplateCard = memo(function TemplateCard({
  template,
  isSelected,
  isFavorite,
  isNew,
  badge,
  onSelect,
  onToggleFavorite,
  onShare,
  onExport,
  onDelete,
  onRename,
}: TemplateCardProps) {
  const [isHovered, setIsHovered] = useState(false);
  // Hover host on the wrapper (not the inner button) so the favorite overlay doesn't break hover.
  const hostRef = useRef<HTMLDivElement>(null);

  // Stable so the rAF effect inside TemplatePreviewAnimated doesn't reset
  // every render of the card.
  const onHoverLost = useCallback(() => setIsHovered(false), []);

  return (
    <div
      ref={hostRef}
      className={`relative group/card ${OFFSCREEN_RENDER_SKIP_CLASS}`}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <button
        className={isSelected ? `${FRAME_BASE} ${FRAME_SELECTED}` : `${FRAME_BASE} ${FRAME_IDLE}`}
        onClick={() => onSelect(template)}
        aria-label={template.metadata.name}
        aria-pressed={isSelected}
      >
        <TemplatePreviewFrame
          template={template}
          isHovered={isHovered}
          hostRef={hostRef}
          onHoverLost={onHoverLost}
          aspectClass="aspect-[4/2]"
        />
      </button>

      {isNew && <TemplateNewBadge />}

      {isSelected && (
        <span className={ACTIVE_BADGE}>
          <Check size={10} strokeWidth={3} />
        </span>
      )}

      {badge}

      <TemplateFavoriteButton
        isFavorite={isFavorite}
        onToggle={() => onToggleFavorite(template.metadata.id)}
      />

      {(onShare || onExport || onRename || onDelete) && (
        <div className="absolute top-1 left-1 flex">
          <TemplateActionsMenu
            onShare={onShare}
            onExport={onExport}
            onRename={onRename}
            onDelete={onDelete}
          />
        </div>
      )}
    </div>
  );
});
