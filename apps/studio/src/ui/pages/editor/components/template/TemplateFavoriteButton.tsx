interface TemplateFavoriteButtonProps {
  isFavorite: boolean;
  onToggle: () => void;
}

const BASE_CLASS =
  'absolute top-1 right-1 inline-flex items-center justify-center w-5 h-5 rounded-full ' +
  'border-0 p-0 cursor-pointer shadow-sm ' +
  'transition-[opacity,background-color,color] duration-quick ease-standard ' +
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent';

const FAVORITE_CLASS =
  `${BASE_CLASS} bg-accent text-fg-on-accent hover:bg-accent-hover`;

const IDLE_CLASS =
  `${BASE_CLASS} bg-black/60 backdrop-blur-sm text-white/80 ` +
  '[@media(hover:hover)]:opacity-0 group-hover/card:opacity-100 focus-visible:opacity-100 ' +
  'hover:bg-black/85 hover:text-white';

/**
 * Corner favourite toggle on a gallery card. Shares the borderless circle
 * silhouette of the selection mark: translucent obsidian on hover when idle,
 * solid accent with a filled star once favourited.
 */
export function TemplateFavoriteButton({ isFavorite, onToggle }: TemplateFavoriteButtonProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={isFavorite}
      aria-label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
      className={isFavorite ? FAVORITE_CLASS : IDLE_CLASS}
    >
      <svg width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden="true">
        <path
          d="M6 1.35L7.32 4.38L10.66 4.69L8.14 6.9L8.88 10.16L6 8.45L3.12 10.16L3.86 6.9L1.34 4.69L4.68 4.38L6 1.35Z"
          fill={isFavorite ? 'currentColor' : 'none'}
          stroke="currentColor"
          strokeWidth={isFavorite ? '0.9' : '1.35'}
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}
