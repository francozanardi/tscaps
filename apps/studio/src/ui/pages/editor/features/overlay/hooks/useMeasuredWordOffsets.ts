import { useLayoutEffect, type RefObject } from 'react';
import { CAPTION_ELEMENT_ID_ATTRIBUTE } from '@presentation/editor/services/CaptionElementAttribute';
import { useEngine } from '@ui/_shared/contexts/modules/EngineContext';

/**
 * Publishes, on each word of a line, how far the word starts from the
 * start of the line, as a multiple of the font size the word renders
 * at, under `property`.
 *
 * A word moves whenever anything before it in the line, or the line
 * itself, changes size, and it can move without changing size itself;
 * so every word and the line are watched, and every word is published
 * again when any of them resizes or the line's words change.
 *
 * The offset is the one layout gave the box, before any transform,
 * read as the export reads it. A word split across embedding levels is
 * several elements, and each one carries its own offset.
 *
 * The preview's own answer to what the engine publishes for export.
 * `enabled` follows `useMeasuredWidth`'s.
 */
export function useMeasuredWordOffsets(
  ref: RefObject<HTMLElement | null>,
  property: string,
  enabled: boolean = true,
): void {
  const { layoutOffsetReader } = useEngine();
  useLayoutEffect(() => {
    if (!enabled) return;
    const line = ref.current;
    if (!line) return;

    const words = (): HTMLElement[] => [...line.querySelectorAll<HTMLElement>(`:scope > [${CAPTION_ELEMENT_ID_ATTRIBUTE}]`)];
    const publish = (): void => {
      for (const word of words()) {
        const value = String(layoutOffsetReader.offsetEm(word, line));
        if (word.style.getPropertyValue(property) !== value) word.style.setProperty(property, value);
      }
    };
    const resizes = new ResizeObserver(publish);
    const watch = (): void => {
      resizes.disconnect();
      resizes.observe(line, { box: 'border-box' });
      for (const word of words()) resizes.observe(word, { box: 'border-box' });
      publish();
    };
    const children = new MutationObserver(watch);

    watch();
    children.observe(line, { childList: true });
    return () => {
      children.disconnect();
      resizes.disconnect();
    };
  }, [ref, property, enabled, layoutOffsetReader]);
}
