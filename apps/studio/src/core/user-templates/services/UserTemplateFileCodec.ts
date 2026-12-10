import type { Template } from '@core/templates/domain/Template';
import type { SerializedTemplate, TemplateSerializer } from '@core/templates/services/TemplateSerializer';
import { InvalidTemplateFileError } from '@core/user-templates/domain/InvalidTemplateFileError';
import type { UserTemplate } from '@core/user-templates/domain/UserTemplate';
import { ExternalTemplateCssValidator } from '@core/user-templates/services/ExternalTemplateCssValidator';

const FILE_KIND = 'tscaps-template';
const ENVELOPE_VERSION = 1;
const FILE_EXTENSION = '.tscaps-template';

interface TscapsTemplateFile {
  readonly kind: typeof FILE_KIND;
  readonly exportVersion: number;
  readonly parentTemplateId: string | null;
  readonly template: SerializedTemplate;
}

/** A user template written as a portable `.tscaps-template` file, with a suggested filename. */
export interface EncodedTemplateFile {
  readonly blob: Blob;
  readonly fileName: string;
}

/** A decoded template payload ready to be persisted under a fresh identity. */
export interface DecodedTemplateFile {
  readonly template: Template;
  readonly parentTemplateId: string | null;
}

/**
 * Encodes and decodes `.tscaps-template` files. Wraps `SerializedTemplate`
 * in an explicit kind/version envelope so incompatible files are rejected
 * cleanly, while inner template schema evolution stays handled by
 * `TemplateSerializer`.
 */
export class UserTemplateFileCodec {
  constructor(
    private readonly serializer: TemplateSerializer,
    private readonly cssValidator: ExternalTemplateCssValidator,
  ) {}

  encode(userTemplate: UserTemplate): EncodedTemplateFile {
    const file: TscapsTemplateFile = {
      kind: FILE_KIND,
      exportVersion: ENVELOPE_VERSION,
      parentTemplateId: userTemplate.parentTemplateId,
      template: this.serializer.serialize(userTemplate.template),
    };
    const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' });
    return {
      blob,
      fileName: this.fileNameFor(userTemplate.template.metadata.name),
    };
  }

  /**
   * Parses a `.tscaps-template` JSON string and deserializes the embedded
   * template with a freshly generated `metadata.id` so importing never
   * collides with an existing entry. Throws `InvalidTemplateFileError` on
   * malformed JSON, unrecognized envelope, unsupported version, unsafe
   * CSS/SVG filters, or unreadable template payload.
   */
  decode(text: string): DecodedTemplateFile {
    const envelope = this.parseEnvelope(text);
    const parentTemplateId = typeof envelope.parentTemplateId === 'string' && envelope.parentTemplateId.length > 0
      ? envelope.parentTemplateId
      : null;
    try {
      const deserialized = this.serializer.deserialize(envelope.template);
      this.cssValidator.assertSafe(deserialized.getCss());
      const reidentified = deserialized.withMetadata({
        ...deserialized.metadata,
        id: crypto.randomUUID(),
      });
      return { template: reidentified, parentTemplateId };
    } catch (cause) {
      const detail = cause instanceof Error ? cause.message : String(cause);
      throw new InvalidTemplateFileError('invalid-template', `Template payload could not be decoded: ${detail}`);
    }
  }

  private parseEnvelope(text: string): TscapsTemplateFile {
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      throw new InvalidTemplateFileError('invalid-json', 'Template file is not valid JSON.');
    }
    if (!this.hasEnvelopeShape(raw)) {
      throw new InvalidTemplateFileError('unrecognized-format', 'File does not look like a tscaps template export.');
    }
    if (raw.exportVersion !== ENVELOPE_VERSION) {
      throw new InvalidTemplateFileError(
        'unsupported-version',
        `Unsupported tscaps template file version: ${raw.exportVersion}.`,
      );
    }
    return raw;
  }

  private hasEnvelopeShape(value: unknown): value is TscapsTemplateFile {
    if (typeof value !== 'object' || value === null) return false;
    const candidate = value as Record<string, unknown>;
    return candidate.kind === FILE_KIND
      && typeof candidate.exportVersion === 'number'
      && typeof candidate.template === 'object'
      && candidate.template !== null;
  }

  private fileNameFor(templateName: string): string {
    const slug = templateName.trim().replace(/[^a-z0-9-_ ]/gi, '').replace(/\s+/g, '-');
    const safe = slug.length > 0 ? slug : 'template';
    return `${safe}${FILE_EXTENSION}`;
  }
}
