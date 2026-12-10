/**
 * How far an element's border box starts from the start of another
 * element's border box along the horizontal axis, as a multiple of the
 * font size the first element renders at: where layout put it, before
 * any transform paints it elsewhere.
 *
 * Transforms are left out for the reason `LayoutWidthReader` leaves
 * them out: they never move layout, and a position read through one
 * follows whatever the transform is doing at the moment it is read. A
 * word sliding in, or a line drawn slanted, is measured where it rests.
 *
 * Positive when the element starts to the right of `from`. Read in whole
 * pixels, as layout reports offsets. An element that generates no box,
 * or renders at no font size, reads zero.
 */
export class LayoutOffsetReader {
  offsetEm(element: HTMLElement, from: HTMLElement): number {
    const fontSizePx = parseFloat(window.getComputedStyle(element).fontSize) || 0;
    if (fontSizePx <= 0) return 0;
    return (this.leftPx(element) - this.leftPx(from)) / fontSizePx;
  }

  /**
   * The element's left border edge from the left edge of the page.
   * `offsetLeft` is measured from the offset parent's padding edge, so
   * each parent's left border is added on the way up.
   */
  private leftPx(element: HTMLElement): number {
    let left = element.offsetLeft;
    let parent = element.offsetParent;
    while (parent instanceof HTMLElement) {
      left += parent.clientLeft + parent.offsetLeft;
      parent = parent.offsetParent;
    }
    return left;
  }
}
