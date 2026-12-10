import { SvgFilter } from '@modules/svg-filter/SvgFilter';
import { SvgFilterDefinitions } from '@modules/svg-filter/SvgFilterDefinitions';

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
const ELEMENT_NODE = 1;
const TEXT_NODE = 3;

const SMIL_TAGS: ReadonlySet<string> = new Set([
  'animate',
  'animateTransform',
  'animateMotion',
  'set',
]);

// Complete closed set of W3C SVG Filter Effects primitive and helper
// elements, excluding `feImage` (which can reference external resources).
const ALLOWED_FILTER_PRIMITIVES: ReadonlySet<string> = new Set([
  'feBlend',
  'feColorMatrix',
  'feComponentTransfer',
  'feComposite',
  'feConvolveMatrix',
  'feDiffuseLighting',
  'feDisplacementMap',
  'feDistantLight',
  'feDropShadow',
  'feFlood',
  'feFuncA',
  'feFuncB',
  'feFuncG',
  'feFuncR',
  'feGaussianBlur',
  'feMerge',
  'feMergeNode',
  'feMorphology',
  'feOffset',
  'fePointLight',
  'feSpecularLighting',
  'feSpotLight',
  'feTile',
  'feTurbulence',
]);

const COMMENT_RE = /<!--[\s\S]*?-->/g;

/**
 * Reads an SVG source string and produces an `SvgFilterDefinitions`
 * containing one `SvgFilter` per `<filter id="…">` element found.
 *
 * Comments are stripped before parsing so authors may mention `--`
 * sequences (e.g. a `var(--name)` reference) inside `<!-- … -->`
 * without tripping the XML rule against `--` in comment bodies, and
 * so the parsed bodies don't carry comments into the rendered SVG
 * payload.
 *
 * Only standard SVG filter primitive elements are accepted inside a
 * `<filter>`, and event-handler (`on*`), link (`href` / `*:href`), and
 * inline `style` attributes are rejected everywhere in the filter
 * subtree. SMIL animation elements are rejected with a dedicated error
 * because they do not tick when an SVG is decoded as an image.
 */
export class SvgFilterDefinitionsParser {
  parse(source: string): SvgFilterDefinitions {
    const stripped = source.replace(COMMENT_RE, '');
    const doc = new DOMParser().parseFromString(stripped, 'image/svg+xml');
    const parseError = doc.querySelector('parsererror');
    if (parseError) {
      throw new Error(`SVG filter parse error: ${parseError.textContent ?? 'unknown'}`);
    }
    const serializer = new XMLSerializer();
    const filters = Array.from(doc.querySelectorAll('filter')).map((el) => {
      if (el.namespaceURI !== SVG_NAMESPACE) {
        throw new Error('Every <filter> must be in the SVG namespace');
      }
      const id = el.getAttribute('id');
      if (!id) {
        throw new Error('Every <filter> must have an id attribute');
      }
      this.assertSafeAttributes(el, id);
      this.assertSafeSubtree(el, id);
      const body = Array.from(el.childNodes).map((n) => serializer.serializeToString(n)).join('');
      return new SvgFilter(id, this.attributesExceptId(el), body);
    });
    return new SvgFilterDefinitions(filters);
  }

  private attributesExceptId(filterEl: Element): ReadonlyMap<string, string> {
    const attributes = new Map<string, string>();
    for (const attribute of Array.from(filterEl.attributes)) {
      if (attribute.name !== 'id') attributes.set(attribute.name, attribute.value);
    }
    return attributes;
  }

  private assertSafeSubtree(parent: Element, filterId: string): void {
    for (const node of Array.from(parent.childNodes)) {
      if (node.nodeType === TEXT_NODE) continue;
      if (node.nodeType !== ELEMENT_NODE) {
        throw new Error(`Unsupported XML node inside <filter id="${filterId}">.`);
      }
      const element = node as Element;
      if (SMIL_TAGS.has(element.localName)) {
        throw new Error(
          `<${element.localName}> is not supported inside <filter id="${filterId}">. ` +
          `SMIL animations don't tick in image-decoded SVG. ` +
          `Animate via CSS keyframes that swap between filter variants instead.`,
        );
      }
      if (element.namespaceURI !== SVG_NAMESPACE || !ALLOWED_FILTER_PRIMITIVES.has(element.localName)) {
        throw new Error(`<${element.tagName}> is not allowed inside <filter id="${filterId}">.`);
      }
      this.assertSafeAttributes(element, filterId);
      this.assertSafeSubtree(element, filterId);
    }
  }

  private assertSafeAttributes(element: Element, filterId: string): void {
    for (const attribute of Array.from(element.attributes)) {
      const local = attribute.localName.toLowerCase();
      const full = attribute.name.toLowerCase();
      if (local.startsWith('on') || local === 'href' || full.endsWith(':href') || local === 'style') {
        throw new Error(
          `Attribute "${attribute.name}" on <${element.tagName}> is not allowed inside <filter id="${filterId}">.`,
        );
      }
    }
  }
}
